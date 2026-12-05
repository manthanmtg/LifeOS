"""Credential resolution and auth commands.

Credentials bind to a profile **and** the selected canonical origin; the
OS-backed credential store (keyring) is the only secret storage — there is
no plaintext fallback. Headless users can run entirely from the environment:
``LIFEOS_TOKEN`` paired with ``LIFEOS_SERVER``.
"""

from __future__ import annotations

import contextlib
import os
import sys
from dataclasses import dataclass

from . import config
from .errors import LocalError, ServerError

KEYRING_SERVICE = "lifeos"
TOKEN_ENV = "LIFEOS_TOKEN"
SERVER_ENV = "LIFEOS_SERVER"
PROFILE_ENV = "LIFEOS_PROFILE"


@dataclass(frozen=True)
class Credentials:
    """A resolved credential for one invocation."""

    profile: str
    origin: config.Origin
    token: str
    source: str  # "env" | "keyring"

    @property
    def is_headless(self) -> bool:
        return self.source == "env"


class CredentialStore:
    """Thin wrapper over keyring with an injectable backend for tests.

    Keyring calls run in a daemon thread with a bounded timeout so a locked
    or unacknowledged OS credential store (e.g. a macOS Keychain prompt that
    can never be answered) fails fast with a clear message instead of
    hanging the CLI forever.
    """

    timeout_seconds: float = 10.0

    def __init__(self, backend: object | None = None) -> None:
        self._backend = backend

    def _keyring(self):
        if self._backend is not None:
            return self._backend
        import keyring

        return keyring

    def _call(self, method_name: str, *args: object):
        """Run one keyring operation with a bounded timeout."""
        import threading

        outcome: dict[str, object] = {}

        def worker() -> None:
            try:
                outcome["value"] = ("ok", getattr(self._keyring(), method_name)(*args))
            except Exception as error:  # noqa: BLE001 - backend failures are user-facing
                outcome["value"] = ("error", error)

        thread = threading.Thread(target=worker, daemon=True)
        thread.start()
        thread.join(self.timeout_seconds)
        if thread.is_alive():
            raise LocalError(
                3,
                "The OS credential store is not responding.",
                hint=(
                    "Authorize access to the keychain/keyring (a prompt may "
                    "be pending), or run headless with LIFEOS_SERVER + "
                    "LIFEOS_TOKEN."
                ),
            )
        status, value = outcome["value"]  # type: ignore[misc]
        if status == "error":
            raise value
        return value

    def get(self, profile: str, origin: config.Origin) -> str | None:
        try:
            value = self._call("get_password", KEYRING_SERVICE, f"{profile}@{origin}")
        except LocalError:
            # The bounded timeout must surface, not look like "no token".
            raise
        except Exception:  # noqa: BLE001 - keyring can raise on locked stores
            return None
        return value or None

    def set(self, profile: str, origin: config.Origin, token: str) -> None:
        try:
            self._call("set_password", KEYRING_SERVICE, f"{profile}@{origin}", token)
        except Exception as error:  # noqa: BLE001 - any backend failure is user-facing
            raise LocalError(
                3,
                f"Could not store the credential in the OS keyring: {error}",
                hint=(
                    "Enable/authorize an OS credential store, or run headless "
                    "with LIFEOS_SERVER + LIFEOS_TOKEN instead."
                ),
            ) from error

    def delete(self, profile: str, origin: config.Origin) -> None:
        with contextlib.suppress(Exception):
            self._call("delete_password", KEYRING_SERVICE, f"{profile}@{origin}")


def select_profile(explicit: str | None) -> str:
    """--profile, then LIFEOS_PROFILE, then the default profile."""
    if explicit:
        return explicit
    env_profile = os.environ.get(PROFILE_ENV)
    if env_profile:
        return env_profile
    return config.DEFAULT_PROFILE


def _validate_token_shape(token: str) -> str:
    token = token.strip()
    if not token:
        raise LocalError(2, "The token must not be empty.")
    if any(ord(ch) < 0x20 for ch in token):
        raise LocalError(2, "The token must not contain control characters.")
    return token


def resolve_origin(
    profile: str, explicit_server: str | None
) -> config.Origin:
    """Resolve just the server origin (no token required).

    Precedence: explicit --server, then LIFEOS_SERVER, then the saved
    profile server. Explicit and env origins must not conflict.
    """
    profile_meta = config.load_profile(profile)
    saved_server = profile_meta.get("server") if profile_meta else None
    env_server = os.environ.get(SERVER_ENV)

    if explicit_server:
        origin = config.canonical_origin(explicit_server)
        if env_server:
            env_origin = config.canonical_origin(env_server)
            if env_origin != origin:
                raise LocalError(
                    2,
                    "The explicit --server conflicts with LIFEOS_SERVER; "
                    "remove one of them.",
                )
        return origin
    if env_server:
        origin = config.canonical_origin(env_server)
        if saved_server:
            saved_origin = config.canonical_origin(saved_server)
            if saved_origin != origin:
                raise LocalError(
                    2,
                    "LIFEOS_SERVER conflicts with the profile's saved server.",
                )
        return origin
    if saved_server:
        return config.canonical_origin(saved_server)
    raise LocalError(
        3,
        "No server is configured for this profile.",
        hint="Run `lifeos auth login --server <url>` or set LIFEOS_SERVER.",
    )


def resolve_credentials(
    profile: str,
    explicit_server: str | None,
    store: CredentialStore | None = None,
) -> Credentials:
    """Resolve the credential for this invocation."""
    store = store or CredentialStore()

    origin = resolve_origin(profile, explicit_server)

    env_token = os.environ.get(TOKEN_ENV)
    if env_token:
        token = _validate_token_shape(env_token)
        return Credentials(
            profile=profile, origin=origin, token=token, source="env"
        )

    saved_token = store.get(profile, origin) if origin else None
    if saved_token:
        return Credentials(
            profile=profile, origin=origin, token=saved_token, source="keyring"
        )

    raise LocalError(
        3,
        "No personal access token found for this profile and server.",
        hint=(
            "Run `lifeos auth login`, or set both LIFEOS_SERVER and "
            "LIFEOS_TOKEN for headless use."
        ),
    )


def read_token_from_stdin() -> str:
    """Read one line from an explicitly chosen pipe (--token-stdin)."""
    if sys.stdin.isatty():
        raise LocalError(2, "--token-stdin requires a pipe, not a terminal.")
    line = sys.stdin.readline()
    if not line:
        raise LocalError(2, "No token was provided on stdin.")
    return _validate_token_shape(line)


def validate_and_store(origin, profile: str, token: str) -> None:
    """Validate a token against the server, then save it to the OS keyring.

    Shared by the classic login and the --browser flow: the plaintext is
    sent once to /session for validation and then stored; it is never
    logged or echoed.
    """
    from .http import CliHttpClient
    from .output import require_envelope_success

    client = CliHttpClient(str(origin), token)
    try:
        envelope = client.request("GET", "/session")
    except ServerError:
        # The client raises typed errors for failed envelopes; the login
        # flow's contract is a friendly refusal, nothing saved.
        raise LocalError(3, "The server rejected this token; nothing was saved.") from None
    finally:
        client.close()
    if not isinstance(envelope, dict) or envelope.get("success") is not True:
        raise LocalError(3, "The server rejected this token; nothing was saved.")
    require_envelope_success(envelope)

    try:
        CredentialStore().set(profile, origin, token)
        config.save_profile(profile, origin)
    except LocalError as error:
        # A validated token must not be thrown away on a keyring-less
        # machine: hand back exact export lines instead. The guidance
        # carries the token and is only rendered on interactive surfaces.
        from .errors import StorageGuidanceError

        raise StorageGuidanceError(
            exit_code=3,
            message=str(error),
            hint="This machine has no working OS keyring; set the environment instead.",
            guidance=(
                f'export LIFEOS_SERVER="{origin}"\n'
                f'export LIFEOS_TOKEN="{token}"\n'
                "LifeOS reads these on every run — paste them into your shell "
                "profile (or a secrets file your jobs source) to keep the "
                "login permanent."
            ),
        ) from error
