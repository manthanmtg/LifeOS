"""Named profiles and origin validation.

Nonsecret profile metadata lives under the OS configuration directory.
Secrets are resolved separately by :mod:`lifeoscli.auth` through the OS
credential store — there is deliberately no plaintext fallback.
"""

from __future__ import annotations

import contextlib
import json
import os
import tempfile
from dataclasses import dataclass
from urllib.parse import urlsplit

from .errors import LocalError

DEFAULT_PROFILE = "default"
CONFIG_DIR_ENV = "LIFEOSCLI_CONFIG_DIR"


def config_dir() -> str:
    """Directory holding profile metadata (overridable for tests)."""
    override = os.environ.get(CONFIG_DIR_ENV)
    if override:
        return os.path.join(override, "profiles")
    from platformdirs import user_config_dir

    return os.path.join(user_config_dir("lifeoscli"), "profiles")


def profile_path(profile: str) -> str:
    return os.path.join(config_dir(), f"{profile}.json")


@dataclass(frozen=True)
class Origin:
    """A canonical server origin: scheme, hostname, effective port."""

    scheme: str
    host: str
    port: int

    def __str__(self) -> str:
        if (self.scheme == "https" and self.port == 443) or (
            self.scheme == "http" and self.port == 80
        ):
            return f"{self.scheme}://{self.host}"
        return f"{self.scheme}://{self.host}:{self.port}"


def is_loopback(host: str) -> bool:
    return host in {"localhost", "127.0.0.1", "[::1]", "::1"}


def canonical_origin(server_url: str) -> Origin:
    """Bind a credential to a canonical origin.

    Rejects userinfo, paths other than root, queries and fragments, and
    remote HTTP. HTTP is permitted only on literal loopback or localhost.
    """
    if not isinstance(server_url, str) or not server_url.strip():
        raise LocalError(2, "A server URL is required.")
    parts = urlsplit(server_url.strip())
    if parts.username or parts.password:
        raise LocalError(2, "Server URLs must not contain userinfo.")
    if parts.query or parts.fragment:
        raise LocalError(2, "Server URLs must not contain a query or fragment.")
    if parts.path not in ("", "/"):
        raise LocalError(2, "Server URLs must not include a path.")
    scheme = (parts.scheme or "").lower()
    if scheme not in ("http", "https"):
        raise LocalError(2, "Server URL must use http or https.")
    host = (parts.hostname or "").lower()
    if not host:
        raise LocalError(2, "Server URL must include a host.")
    if scheme == "https":
        port = parts.port or 443
    else:
        # Remote HTTP is refused; loopback HTTP is allowed for local dev.
        if not is_loopback(host):
            raise LocalError(
                2, "Remote servers must use HTTPS; HTTP is allowed only on localhost."
            )
        port = parts.port or 80
    return Origin(scheme=scheme, host=host, port=port)


def save_profile(profile: str, origin: Origin) -> None:
    """Atomically persist nonsecret profile metadata."""
    path = profile_path(profile)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = {"server": str(origin), "created_at": _now_iso()}
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path), prefix=f".{profile}.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(data, handle, indent=2)
        os.replace(tmp, path)
    except OSError:
        with contextlib.suppress(OSError):
            os.unlink(tmp)
        raise


def load_profile(profile: str) -> dict | None:
    path = profile_path(profile)
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError:
        return None


def delete_profile(profile: str) -> bool:
    path = profile_path(profile)
    try:
        os.unlink(path)
        return True
    except FileNotFoundError:
        return False


def list_profiles() -> list[str]:
    directory = config_dir()
    try:
        return sorted(
            name[:-5] for name in os.listdir(directory) if name.endswith(".json")
        )
    except FileNotFoundError:
        return []


def _now_iso() -> str:
    import datetime

    return datetime.datetime.now(datetime.UTC).isoformat()
