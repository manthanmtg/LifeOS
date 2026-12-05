"""File-backed credential store for machines without an OS keyring.

Opt-in by circumstance, not by choice: `CredentialStore` tries the OS
keyring first and falls back here when the keyring is unavailable (many
cloud/headless boxes). The file lives in the platformdirs user config
directory with restrictive permissions and mirrors the keyring's
`profile@origin` addressing. Tokens are never logged by this module.
"""

from __future__ import annotations

import contextlib
import json
import os
import tempfile

import platformdirs

FILE_STORE_FILENAME = "credentials.json"
_FILE_VERSION = 1


def file_store_path() -> str:
    """The credentials file path (created on first write)."""
    return os.path.join(platformdirs.user_config_dir("lifeos"), FILE_STORE_FILENAME)


def _ensure_dir(path: str) -> None:
    directory = os.path.dirname(path)
    os.makedirs(directory, mode=0o700, exist_ok=True)
    with contextlib.suppress(OSError):
        os.chmod(directory, 0o700)  # best-effort on filesystems that ignore modes


def _read_map(path: str) -> dict[str, str]:
    try:
        with open(path, encoding="utf-8") as handle:
            payload = json.load(handle)
    except (OSError, json.JSONDecodeError):
        return {}
    if not isinstance(payload, dict) or payload.get("version") != _FILE_VERSION:
        return {}
    credentials = payload.get("credentials")
    if not isinstance(credentials, dict):
        return {}
    return {
        key: value
        for key, value in credentials.items()
        if isinstance(key, str) and isinstance(value, str)
    }


def _write_map(path: str, credentials: dict[str, str]) -> None:
    """Atomic write with 0600 permissions (create or tighten existing)."""
    _ensure_dir(path)
    directory = os.path.dirname(path)
    descriptor, temporary = tempfile.mkstemp(prefix=".credentials-", dir=directory)
    try:
        os.fchmod(descriptor, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            json.dump(
                {"version": _FILE_VERSION, "credentials": credentials},
                handle,
                indent=2,
                sort_keys=True,
            )
        os.chmod(temporary, 0o600)
        os.replace(temporary, path)
    except OSError:
        with contextlib.suppress(OSError):
            os.unlink(temporary)
        raise


def file_get(account: str) -> str | None:
    """`account` is `profile@origin`, mirroring the keyring lookup."""
    return _read_map(file_store_path()).get(account)


def file_set(account: str, token: str) -> None:
    path = file_store_path()
    credentials = _read_map(path)
    credentials[account] = token
    _write_map(path, credentials)
    # Defend against a pre-existing looser file created by anything else.
    with contextlib.suppress(OSError):
        os.chmod(path, 0o600)


def file_delete(account: str) -> None:
    path = file_store_path()
    credentials = _read_map(path)
    if account in credentials:
        del credentials[account]
        _write_map(path, credentials)
