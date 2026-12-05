"""`lifeoscli update` — self-update from the configured server.

Fetches the server's public install metadata, compares versions, downloads
the wheel, verifies its SHA-256 against the server-published checksum, and
reinstalls in place with the running interpreter's pip. Nothing external is
involved; a missing or mismatched checksum is a hard refusal.
"""

from __future__ import annotations

import contextlib
import hashlib
import os
import subprocess
import sys
import tempfile

import httpx

from . import __version__
from .auth import resolve_origin, select_profile
from .errors import CompatibilityError, LocalError, TransportError
from .output import is_machine_output

INSTALL_INFO_TIMEOUT = 15.0
DOWNLOAD_TIMEOUT = 120.0


def fetch_install_info(
    origin: str, transport: httpx.BaseTransport | None = None
) -> dict:
    """GET /api/cli/install-info (public; no Authorization header sent)."""
    try:
        with httpx.Client(
            timeout=INSTALL_INFO_TIMEOUT,
            follow_redirects=False,
            transport=transport,
        ) as client:
            response = client.get(
                f"{origin}/api/cli/install-info",
                headers={"Accept": "application/json"},
            )
    except httpx.HTTPError as error:
        raise TransportError(f"Connection to {origin} failed: {error}") from error

    if response.is_redirect:
        raise CompatibilityError(
            "The server redirected the update request; refusing.",
            hint="Verify the server URL.",
        )
    try:
        payload = response.json()
    except ValueError as error:
        raise CompatibilityError(
            "The server did not return the CLI install metadata.",
            hint="The deployment may predate the CLI feature.",
        ) from error
    if response.status_code == 404 or payload.get("error", {}).get("code") == "CLI_DISABLED":
        raise CompatibilityError(
            "The CLI feature is disabled on this server.",
            hint="Set LIFEOS_CLI_ENABLED=false to disable; remove it to re-enable.",
        )
    if response.status_code != 200 or payload.get("success") is not True:
        raise CompatibilityError(
            "The server returned an unreadable install metadata response.",
        )
    return payload["data"]


def download_verified(
    url: str, sha256: str | None, transport: httpx.BaseTransport | None = None
) -> str:
    """Stream the wheel into a temp file, verifying the published digest."""
    if not sha256:
        raise LocalError(
            8,
            "The server did not publish a checksum for this wheel; "
            "refusing to install unverified bytes.",
        )
    digest = hashlib.sha256()
    try:
        with httpx.Client(
            timeout=DOWNLOAD_TIMEOUT, follow_redirects=True, transport=transport
        ) as client, client.stream("GET", url) as response:
            response.raise_for_status()
            fd, path = tempfile.mkstemp(suffix=".whl")
            with os.fdopen(fd, "wb") as handle:
                for chunk in response.iter_bytes():
                    digest.update(chunk)
                    handle.write(chunk)
    except httpx.HTTPError as error:
        raise TransportError(f"Wheel download failed: {error}") from error

    actual = digest.hexdigest()
    if actual != sha256:
        os.unlink(path)
        raise LocalError(
            8,
            "Wheel checksum mismatch; refusing to install.",
            hint=f"expected {sha256}, got {actual}",
        )
    return path


def installer_command(wheel_path: str) -> list[str]:
    """Reinstall in place using the running interpreter's pip.

    Works under pipx (its venvs ship pip) and plain venv/pip installs alike.
    """
    return [sys.executable, "-m", "pip", "install", "--force-reinstall", "--no-deps", wheel_path]


def run_installer(command: list[str], runner=None) -> None:
    runner = runner or subprocess.run
    result = runner(command, check=False)
    if getattr(result, "returncode", 0) != 0:
        raise LocalError(
            9,
            "The installer command failed; your previous install is intact.",
            hint="Run the printed command manually to see the full error.",
        )


def cmd_update_self(args) -> int:
    origin = resolve_origin(
        select_profile(getattr(args, "profile", None)), getattr(args, "server", None)
    )
    info = fetch_install_info(str(origin))
    server_version = str(info.get("version", ""))
    installed = __version__
    machine = is_machine_output(getattr(args, "format", None))

    if installed == server_version:
        if machine:
            from . import output

            output.emit_json_success(
                {
                    "success": True,
                    "data": {
                        "installedVersion": installed,
                        "serverVersion": server_version,
                        "upToDate": True,
                    },
                }
            )
        else:
            print(f"lifeoscli {installed} is already up to date with {origin}.")
        return 0

    if getattr(args, "check", False):
        if machine:
            from . import output

            output.emit_json_success(
                {
                    "success": True,
                    "data": {
                        "installedVersion": installed,
                        "serverVersion": server_version,
                        "upToDate": False,
                        "wheelUrl": info.get("wheelUrl"),
                        "wheelSha256": info.get("wheelSha256"),
                    },
                }
            )
        else:
            print(f"Update available: server has {server_version}, installed {installed}.")
            print("Run `lifeoscli update` (without --check) to install it, or:")
            print(f"  pipx install --force {info.get('wheelUrl')}")
        return 0

    if not machine:
        print(f"Updating {installed} -> {server_version} (verified download)…")

    wheel = download_verified(str(info["wheelUrl"]), info.get("wheelSha256"))
    try:
        command = installer_command(wheel)
        run_installer(command)
    finally:
        with contextlib.suppress(OSError):
            os.unlink(wheel)

    if machine:
        from . import output

        output.emit_json_success(
            {
                "success": True,
                "data": {
                    "installedVersion": installed,
                    "serverVersion": server_version,
                    "upToDate": True,
                    "command": command,
                },
            }
        )
    else:
        print(f"Updated to lifeoscli {server_version}. Restart running shells/CI jobs.")
        print("Tokens are unaffected: credentials live in the OS keyring and on the server.")
    return 0
