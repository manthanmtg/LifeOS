"""`lifeos auth login --device` — cross-browser device login.

For machines where the browser is not on the same host as the CLI: the
CLI generates a private high-entropy deviceCode (kept locally, sent only
over HTTPS, stored server-side as a digest) plus a short human userCode,
prints the verification URL, and polls the server every few seconds
until the admin approves or denies it inside LifeOS. On approval the
minted token arrives over HTTPS, is validated against /session, and is
saved (keyring → file fallback). The token is never displayed.
"""

from __future__ import annotations

import secrets
import sys
import time
from typing import Any

from . import commands
from .auth import select_profile, validate_and_store
from .config import canonical_origin
from .errors import CompatibilityError, LocalError, TransportError

DEVICE_TIMEOUT_SECONDS = 10 * 60

# Unambiguous alphabet for the human code.
_USER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _generate_device_code() -> str:
    """43 base64url characters — the same shape as a PAT secret."""
    return secrets.token_urlsafe(32).replace("-", "b").replace("_", "c")[:43]


def _generate_user_code() -> str:
    letters = "".join(secrets.choice(_USER_CODE_ALPHABET) for _ in range(3))
    digits = "".join(secrets.choice(_USER_CODE_ALPHABET) for _ in range(3))
    return f"{letters}-{digits}"


def run_device_login(args) -> int:
    """Entry point for `lifeos auth login --device`."""
    if commands.is_headless():
        raise LocalError(
            2,
            "device login is interactive and needs a terminal.",
            hint="Run it in a terminal; scripts should use --token-stdin.",
        )

    server_url = getattr(args, "server", None) or __import__("os").environ.get("LIFEOS_SERVER")
    if not server_url:
        raise LocalError(2, "auth login requires --server or LIFEOS_SERVER.")
    origin = canonical_origin(server_url)
    profile = select_profile(getattr(args, "profile", None))

    device_code = _generate_device_code()
    user_code = _generate_user_code()

    # No bearer credential exists yet: the client omits Authorization
    # entirely (no empty `Bearer` header that strict middlewares refuse).
    from .http import CliHttpClient

    client = CliHttpClient(str(origin))
    try:
        start_data = _start(client, str(origin), device_code, user_code)
        token = _poll_until_done(client, device_code, start_data)
    finally:
        client.close()

    layer = validate_and_store(origin, profile, token)
    where = (
        "the OS keyring"
        if layer == "keyring"
        else "the local credential file (keyring unavailable on this machine)"
    )
    sys.stderr.write(
        f"Approved. Saved credential for profile '{profile}' at {origin} in {where}.\n"
        f"Token name: {start_data['userCode']} — manage it in Settings -> CLI Access.\n"
    )
    return 0


def _start(
    client: Any, origin: str, device_code: str, user_code: str
) -> dict:
    try:
        envelope = client.request(
            "POST",
            "/device/start",
            json_body={"deviceCode": device_code, "userCode": user_code},
        )
    except (TransportError, CompatibilityError) as error:
        raise LocalError(
            9 if isinstance(error, TransportError) else 8, str(error)
        ) from error
    except LocalError:
        raise
    if not isinstance(envelope, dict) or envelope.get("success") is not True:
        raise LocalError(9, "The device login could not be started.")

    data = envelope.get("data") or {}
    verification_url = f"{origin}{data.get('verificationPath', '/admin/cli/device')}"
    server_user_code = data.get("userCode") or user_code

    sys.stderr.write(
        "Open this URL in any browser, sign in as admin, and approve:\n"
        f"  {verification_url}\n"
        f"Device code: {server_user_code}\n"
        f"Waiting for approval ({DEVICE_TIMEOUT_SECONDS // 60} minutes, "
        "Ctrl+C to cancel)…\n"
    )
    _open_browser(verification_url)

    return {
        "userCode": server_user_code,
        "interval": int(data.get("intervalSeconds", 3)) or 3,
    }


def _open_browser(url: str) -> None:
    try:
        import webbrowser

        webbrowser.open(url)
    except Exception:  # noqa: BLE001 - headless boxes: the URL is printed above
        pass


def _poll_until_done(client: Any, device_code: str, started: dict) -> str:
    deadline = time.monotonic() + DEVICE_TIMEOUT_SECONDS
    interval = max(1, started.get("interval", 3))
    denied = False
    try:
        while time.monotonic() < deadline:
            time.sleep(interval)
            try:
                envelope = client.request(
                    "POST", "/device/poll", json_body={"deviceCode": device_code}
                )
            except (TransportError, CompatibilityError) as error:
                # Transient connectivity: keep polling until the deadline.
                sys.stderr.write(f"poll failed ({error}); retrying…\n")
                continue
            if not isinstance(envelope, dict) or envelope.get("success") is not True:
                raise LocalError(9, "The device login poll failed unexpectedly.")
            data = envelope.get("data") or {}
            status = data.get("status")
            if status == "pending":
                continue
            if status == "denied":
                denied = True
                break
            if status == "approved":
                token = data.get("token")
                if not token:
                    raise LocalError(9, "The approval did not include a token.")
                return token
    except KeyboardInterrupt:
        raise LocalError(130, "Interrupted.") from None

    if denied:
        raise LocalError(
            5,
            "The device login was denied in the web UI.",
            hint="Run `lifeos auth login --device` again to request a new one.",
        )
    raise LocalError(2, "Timed out waiting for device approval (10 minutes).")
