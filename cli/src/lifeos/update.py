"""`lifeos update` — self-update from the configured server.

Fetches the server's public install metadata, compares versions, downloads
the wheel, verifies its SHA-256 against the server-published checksum, and
reinstalls in place with the running interpreter's pip.

Dependencies added by a newer wheel are synced before the wheel itself is
installed: requirements are read from the wheel's METADATA, checked against
the current environment, and any missing or stale ones are installed first
from the configured pip index (normally PyPI). A failed dependency install
aborts before the wheel is touched, so the previous install stays intact.
The wheel itself is always verified and installed with --no-deps; nothing
external can replace or tamper with it.
"""

from __future__ import annotations

import hashlib
import importlib.metadata
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from email.parser import Parser
from urllib.parse import urlparse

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
    """Stream the wheel into a temp dir, keeping the server's wheel filename.

    pip validates wheel filenames strictly (`name-version-pytag-abitag-plattag
    .whl`), so a random `mkstemp` name would be rejected on install. The
    caller removes the returned temp directory after installing.
    """
    if not sha256:
        raise LocalError(
            8,
            "The server did not publish a checksum for this wheel; "
            "refusing to install unverified bytes.",
        )
    wheel_name = os.path.basename(urlparse(url).path)
    if not wheel_name.endswith(".whl"):
        raise LocalError(
            8,
            "The server does not publish a .whl artifact; refusing to install.",
            hint=f"wheelUrl points at {wheel_name!r}",
        )
    tmpdir = tempfile.mkdtemp(prefix="lifeos-update-")
    path = os.path.join(tmpdir, wheel_name)
    digest = hashlib.sha256()
    try:
        with httpx.Client(
            timeout=DOWNLOAD_TIMEOUT, follow_redirects=True, transport=transport
        ) as client, client.stream("GET", url) as response:
            response.raise_for_status()
            with open(path, "wb") as handle:
                for chunk in response.iter_bytes():
                    digest.update(chunk)
                    handle.write(chunk)
    except httpx.HTTPError as error:
        shutil.rmtree(tmpdir, ignore_errors=True)
        raise TransportError(f"Wheel download failed: {error}") from error

    actual = digest.hexdigest()
    if actual != sha256:
        shutil.rmtree(tmpdir, ignore_errors=True)
        raise LocalError(
            8,
            "Wheel checksum mismatch; refusing to install.",
            hint=f"expected {sha256}, got {actual}",
        )
    return path


def ensure_pip_available() -> None:
    """Bootstrap pip with ensurepip when the running environment lacks it.

    Modern pipx creates venvs without pip, so `sys.executable -m pip` may
    not exist; ensurepip restores it without touching anything external.
    """
    probe = subprocess.run(
        [sys.executable, "-m", "pip", "--version"],
        check=False,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if probe.returncode == 0:
        return
    bootstrapped = subprocess.run(
        [sys.executable, "-m", "ensurepip", "--upgrade"],
        check=False,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if bootstrapped.returncode != 0:
        raise LocalError(
            10,
            "No pip is available in this environment and ensurepip failed.",
            hint="Reinstall manually: pipx reinstall lifeos",
        )


def installer_command(wheel_path: str) -> list[str]:
    """Reinstall in place using the running interpreter's pip.

    Works under pipx (after `ensure_pip_available()`) and plain venv/pip
    installs alike.
    """
    return [sys.executable, "-m", "pip", "install", "--force-reinstall", "--no-deps", wheel_path]


# ---------------------------------------------------------------------------
# Dependency sync (new wheels may declare requirements the environment lacks)


def wheel_requires(wheel_path: str) -> list[str]:
    """Read the wheel's Requires-Dist entries without installing it."""
    try:
        with zipfile.ZipFile(wheel_path) as archive:
            for name in archive.namelist():
                if name.endswith(".dist-info/METADATA"):
                    metadata = Parser().parsestr(
                        archive.read(name).decode("utf-8", "replace")
                    )
                    return [str(value) for value in metadata.get_all("Requires-Dist") or []]
    except (OSError, zipfile.BadZipFile):
        return []  # unreadable wheel: the checksum install still applies
    return []


_REQUIREMENT_RE = re.compile(
    r"^\s*([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:\[[^\]]*\])?\s*([^;]*?)\s*(?:;.*)?$"
)


def _split_requirement(requirement: str) -> tuple[str, str] | None:
    match = _REQUIREMENT_RE.match(requirement)
    if match is None:
        return None
    return match.group(1), (match.group(2) or "").strip()


def _version_key(version: str) -> tuple[tuple[int, str], ...]:
    parts = re.findall(r"\d+|[A-Za-z]+", version)
    return tuple((int(part), "") if part.isdigit() else (-1, part) for part in parts)


def _compare_versions(left: str, right: str) -> int:
    key_left, key_right = _version_key(left), _version_key(right)
    width = max(len(key_left), len(key_right))
    key_left += ((0, ""),) * (width - len(key_left))
    key_right += ((0, ""),) * (width - len(key_right))
    if key_left < key_right:
        return -1
    if key_left > key_right:
        return 1
    return 0


def _satisfies(installed_version: str, spec: str) -> bool:
    """Check one version against a comma-separated PEP 440-style spec.

    Deliberately conservative: anything unparseable counts as unsatisfied,
    and pip no-ops for already-satisfied requirements anyway.
    """
    try:
        for clause in spec.split(","):
            clause = clause.strip()
            if not clause:
                continue
            match = re.match(r"^(~=|==|!=|<=|>=|<|>)\s*(.+)$", clause)
            if match is None:
                return False
            operator, bound = match.group(1), match.group(2).strip()
            comparison = _compare_versions(installed_version, bound)
            if operator == ">=" and comparison < 0:
                return False
            if operator == "<=" and comparison > 0:
                return False
            if operator == ">" and comparison <= 0:
                return False
            if operator == "<" and comparison >= 0:
                return False
            if operator == "==" and comparison != 0:
                return False
            if operator == "!=" and comparison == 0:
                return False
            if operator == "~=":
                release = bound.split(".")
                if comparison < 0 or _version_key(installed_version)[: len(release) - 1] != _version_key(bound)[: len(release) - 1]:
                    return False
    except (ValueError, TypeError):
        return False
    return True


def missing_requirements(requires: list[str]) -> list[str]:
    """Requirements that the current environment lacks (or fails) today.

    Uncertainty is treated as missing: pip resolves already-satisfied
    requirements to a no-op, so over-inclusion is harmless.
    """
    missing: list[str] = []
    for requirement in requires:
        split = _split_requirement(requirement)
        if split is None:
            missing.append(requirement)
            continue
        name, spec = split
        try:
            installed_version = importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError:
            missing.append(requirement)
            continue
        except Exception:  # noqa: BLE001 - broken metadata: let pip decide
            missing.append(requirement)
            continue
        if spec and not _satisfies(installed_version, spec):
            missing.append(requirement)
    return missing


def dependency_install_command(requirements: list[str]) -> list[str]:
    """Install declared dependencies from the configured pip index."""
    return [sys.executable, "-m", "pip", "install", *requirements]


def run_installer(command: list[str], runner=None, *, quiet: bool = False) -> None:
    runner = runner or subprocess.run
    # Keep both streams reserved for the CLI envelope in machine mode.
    stream = subprocess.DEVNULL if quiet else None
    result = runner(command, check=False, stdout=stream, stderr=stream)
    if getattr(result, "returncode", 0) != 0:
        raise LocalError(
            9,
            "The installer command failed; your previous install is intact.",
            hint="Re-run manually to see the full error: " + " ".join(command),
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
            print(f"lifeos {installed} is already up to date with {origin}.")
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
            print("Run `lifeos update-self` (without --check) to install it, or:")
            print(f"  pipx install --force {info.get('wheelUrl')}")
        return 0

    if not machine:
        print(f"Updating {installed} -> {server_version} (verified download)…")

    wheel = download_verified(str(info["wheelUrl"]), info.get("wheelSha256"))
    try:
        ensure_pip_available()
        # Sync dependencies the new wheel declares before replacing the
        # package, so the upgraded CLI can import immediately. A failure
        # here aborts before the wheel install: the old version is intact.
        requirements = wheel_requires(wheel)
        missing = missing_requirements(requirements)
        if missing:
            if not machine:
                print(
                    "Installing missing dependencies (from your pip index): "
                    + ", ".join(missing)
                )
            run_installer(dependency_install_command(missing), quiet=machine)
        command = installer_command(wheel)
        run_installer(command, quiet=machine)
    finally:
        shutil.rmtree(os.path.dirname(wheel), ignore_errors=True)

    if machine:
        from . import output

        output.emit_json_success(
            {
                "success": True,
                "data": {
                    "installedVersion": installed,
                    "serverVersion": server_version,
                    "upToDate": True,
                    "installedDependencies": missing if missing else [],
                    "command": command,
                },
            }
        )
    else:
        print(f"Updated to lifeos {server_version}. Restart running shells/CI jobs.")
        if missing:
            print(
                "Dependencies installed: "
                + ", ".join(missing)
                + ". They came from your pip index (PyPI)."
            )
        print("Tokens are unaffected: credentials live in the OS keyring and on the server.")
    return 0
