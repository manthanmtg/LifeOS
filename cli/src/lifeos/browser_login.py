"""`lifeos auth login --browser` — one-shot local device approval.

Starts a temporary HTTP server bound to 127.0.0.1 on a random port and
opens the server's approval page (`/admin/cli/link?callback=…`) in the
default browser. The admin, already signed in, picks the token name,
mode and lifetime, clicks Approve, and the page mints a fresh named
token and delivers the plaintext straight to the CLI's loopback
receiver. The user never sees or copies the token.

Guardrails: loopback-only bind, one-time random path, five-minute
timeout, tokens never logged or echoed, the receiver 404s after
completion, and the browser always gets an answer. Requires browser and
CLI on the same machine (loopback delivery).
"""

from __future__ import annotations

import html
import secrets
import threading
import time
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import commands
from .auth import select_profile, validate_and_store
from .config import canonical_origin
from .errors import LocalError

TIMEOUT_SECONDS = 300

_PAGE_STYLE = """
  body { font-family: ui-sans-serif, system-ui, sans-serif; background: #09090b;
         color: #e4e4e7; display: flex; align-items: center; justify-content: center;
         min-height: 100vh; margin: 0; }
  main { width: min(560px, 92vw); }
  h1 { font-size: 1.25rem; margin: 0 0 .5rem; }
  p  { color: #a1a1aa; font-size: .875rem; line-height: 1.5; }
  .ok { color: #4ade80; } .bad { color: #f87171; }
  code { background: #18181b; border-radius: .375rem; padding: .125rem .375rem; }
"""


def status_page(profile: str) -> bytes:
    """What the CLI serves while waiting for the approval click."""
    page = (
        "<!doctype html><html><head><meta charset=\"utf-8\">"
        "<title>lifeos — waiting for approval</title>"
        f"<style>{_PAGE_STYLE}</style></head><body><main>"
        "<h1>lifeos login</h1>"
        "<p>Waiting for approval in your other browser tab.</p>"
        f"<p>Profile <code>{html.escape(profile)}</code> — approve the device "
        "there and this page confirms automatically when the CLI finishes.</p>"
        "</main></body></html>"
    )
    return page.encode("utf-8")


def result_page(success: bool, message: str, profile: str, storage: str = "") -> bytes:
    """The response page after the token has been delivered and saved."""
    if success:
        where = (
            f' saved in the <code>{html.escape(storage)}</code> credential store'
            if storage
            else ""
        )
        verdict = (
            f"<p class=\"ok\">Token delivered and verified{where}. "
            "You can close this tab.</p>"
        )
    else:
        verdict = f"<p class=\"bad\">{html.escape(message)}</p>"
    page = (
        "<!doctype html><html><head><meta charset=\"utf-8\">"
        "<title>lifeos login result</title>"
        f"<style>{_PAGE_STYLE}</style></head><body><main>"
        f"<h1>lifeos login</h1>{verdict}"
        "</main></body></html>"
    )
    return page.encode("utf-8")


def parse_post_token(body: bytes) -> str:
    """Extract and trim the delivered token; empty input is an error."""
    fields = urllib.parse.parse_qs(body.decode("utf-8", "replace"))
    token = (fields.get("token") or [""])[0].strip()
    if not token:
        raise LocalError(2, "The delivery arrived without a token.")
    return token


def approval_url(origin: str, callback: str, name: str) -> str:
    """The server-side approval page URL with the loopback callback."""
    query = urllib.parse.urlencode({"callback": callback, "name": name})
    return f"{origin}/admin/cli/link?{query}"


class _LoginState:
    """What the receiver is waiting for and what it received."""

    def __init__(self) -> None:
        self.received: str | None = None
        self.error: str | None = None
        self.finished = False


def _make_handler(state: _LoginState, path: str, origin: str, profile: str):
    cors = [
        ("Access-Control-Allow-Origin", "*"),
        ("Access-Control-Allow-Methods", "POST, GET, OPTIONS"),
        ("Access-Control-Allow-Headers", "Content-Type"),
    ]

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args, **_kwargs) -> None:  # tokens never logged
            return

        def _respond(self, payload: bytes, status: int = 200) -> None:
            self.send_response(status)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            for key, value in cors:
                self.send_header(key, value)
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_OPTIONS(self) -> None:
            self._respond(b"", 204)

        def do_GET(self) -> None:
            if self.path != path or state.finished:
                self._respond(
                    result_page(False, "This login page is no longer valid.", profile),
                    404,
                )
                return
            self._respond(status_page(profile))

        def do_POST(self) -> None:
            if self.path != path or state.finished:
                self._respond(
                    result_page(False, "This login page is no longer valid.", profile),
                    404,
                )
                return
            length = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(min(length, 8192))
            try:
                token = parse_post_token(body)
                storage = validate_and_store(origin, profile, token)
            except Exception as error:  # noqa: BLE001 - the browser must always
                # get an answer, whatever the failure (invalid token,
                # transport, storage); the CLI surfaces the same error.
                state.error = str(error) or "The login failed."
                # Respond before flagging completion: the accept loop closes
                # the server as soon as finished flips, and the approval page
                # must already have its answer in flight.
                self._respond(result_page(False, state.error, profile), 200)
                state.finished = True
                threading.Thread(target=self.server.shutdown, daemon=True).start()
                return
            self._respond(result_page(True, "", profile, storage))
            state.received = token
            state.finished = True
            threading.Thread(target=self.server.shutdown, daemon=True).start()

    return Handler


def run_browser_login(args) -> int:
    """Entry point for `lifeos auth login --browser` (device approval)."""
    if commands.is_headless():
        raise LocalError(
            2,
            "browser login is interactive and needs a terminal to start from.",
            hint="Run it in a terminal; scripts should use --token-stdin.",
        )

    import sys

    server_url = getattr(args, "server", None) or __import__("os").environ.get("LIFEOS_SERVER")
    if not server_url:
        raise LocalError(2, "auth login requires --server or LIFEOS_SERVER.")
    origin = canonical_origin(server_url)
    profile = select_profile(getattr(args, "profile", None))

    secret = secrets.token_hex(16)
    state = _LoginState()
    server = ThreadingHTTPServer(
        ("127.0.0.1", 0), _make_handler(state, f"/{secret}", str(origin), profile)
    )
    callback = f"http://127.0.0.1:{server.server_address[1]}/{secret}"
    url = approval_url(str(origin), callback, profile)

    sys.stderr.write(
        "Opening the approval page in your browser…\n"
        "If it does not open, paste this into a browser on the same machine:\n"
        f"  {url}\n"
        "Waiting for approval (Ctrl+C to cancel)…\n"
    )
    webbrowser.open(url)

    deadline = time.monotonic() + TIMEOUT_SECONDS
    try:
        server.timeout = 1  # seconds; lets the loop check the deadline
        while not state.finished and time.monotonic() < deadline:
            server.handle_request()
    except KeyboardInterrupt:
        raise LocalError(130, "Interrupted.") from None
    finally:
        server.server_close()

    if state.received is None:
        if state.error:
            raise LocalError(3, state.error)
        raise LocalError(2, "Timed out waiting for device approval (5 minutes).")

    return 0
