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
from .errors import LocalError

KEYRING_SERVICE = "lifeoscli"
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
    """Thin wrapper over keyring with an injectable backend for tests."""

    def __init__(self, backend: object | None = None) -> None:
        self._backend = backend

    def _keyring(self):
        if self._backend is not None:
            return self._backend
        import keyring

        return keyring

    def get(self, profile: str, origin: config.Origin) -> str | None:
        try:
            value = self._keyring().get_password(
                KEYRING_SERVICE, f"{profile}@{origin}"
            )
        except Exception:  # noqa: BLE001 - keyring can raise on locked stores
            return None
        return value or None

    def set(self, profile: str, origin: config.Origin, token: str) -> None:
        self._keyring().set_password(KEYRING_SERVICE, f"{profile}@{origin}", token)

    def delete(self, profile: str, origin: config.Origin) -> None:
        with contextlib.suppress(Exception):
            self._keyring().delete_password(KEYRING_SERVICE, f"{profile}@{origin}")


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
        hint="Run `lifeoscli auth login --server <url>` or set LIFEOS_SERVER.",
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
            "Run `lifeoscli auth login`, or set both LIFEOS_SERVER and "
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
