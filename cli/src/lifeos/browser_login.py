"""`lifeos auth login --browser` — one-shot local browser login.

Starts a temporary HTTP server bound to 127.0.0.1 on a random port,
opens the default browser at a one-time random URL, and shows a minimal
page with a token box and a submit button. On submit the token is
validated against the real LifeOS server (exactly like --token-stdin)
and saved to the OS keyring; the page reports the result and the CLI
exits with the usual codes.

Guardrails: loopback-only bind, one-time path, five-minute timeout,
tokens never logged or echoed, and the server stops as soon as the
login completes (or fails, or times out).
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
  textarea { width: 100%; box-sizing: border-box; min-height: 5.5rem;
             background: #18181b; color: #e4e4e7; border: 1px solid #3f3f46;
             border-radius: .75rem; padding: .75rem; font-family: ui-monospace, monospace;
             font-size: .8rem; resize: vertical; }
  button { margin-top: .75rem; background: #e4e4e7; color: #09090b; border: 0;
           border-radius: .75rem; padding: .625rem 1.25rem; font-weight: 600;
           font-size: .875rem; cursor: pointer; }
  .ok { color: #4ade80; } .bad { color: #f87171; }
  code { background: #18181b; border-radius: .375rem; padding: .125rem .375rem; }
"""


def form_page(path: str, origin: str, profile: str) -> bytes:
    """The login page served at the one-time path."""
    body = (
        "<textarea name=\"token\" placeholder=\"lifeos_pat_…\" autofocus></textarea>"
        "<button type=\"submit\">Submit</button>"
    )
    page = (
        "<!doctype html><html><head><meta charset=\"utf-8\">"
        f"<title>lifeos login — {html.escape(profile)}</title>"
        f"<style>{_PAGE_STYLE}</style></head><body><main>"
        "<h1>lifeos login</h1>"
        "<p>Paste the personal access token from "
        f"<a style=\"color:#a1a1aa\" href=\"{html.escape(origin)}/admin\" target=\"_blank\" rel=\"noreferrer\">"
        "Settings → CLI Access</a>, then press Submit.</p>"
        f"<form method=\"post\" action=\"{html.escape(path)}\">{body}</form>"
        f"<p style=\"margin-top:1rem\">This page is served locally by the "
        f"<code>lifeos</code> CLI for profile <code>{html.escape(profile)}</code> "
        "and disappears as soon as the login finishes.</p>"
        "</main></body></html>"
    )
    return page.encode("utf-8")


def result_page(
    success: bool, message: str, profile: str, guidance: str = ""
) -> bytes:
    """The response page after submitting a token.

    ``guidance`` is the ready-to-paste export block for keyring-less
    machines; the page is served locally with no-store and disappears
    with the login, so this is the token's one-time reveal.
    """
    if success:
        verdict = (
            "<p class=\"ok\">Saved credential for profile "
            f"<code>{html.escape(profile)}</code>. You can close this tab.</p>"
        )
    elif guidance:
        verdict = (
            f"<p class=\"bad\">{html.escape(message)}</p>"
            "<p>This machine has no working OS keyring. To use this token, run:</p>"
            f"<pre style=\"background:#18181b;border:1px solid #3f3f46;"
            f"border-radius:.5rem;padding:.75rem;overflow-x:auto;"
            f"white-space:pre-wrap\">{html.escape(guidance)}</pre>"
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


def parse_post_token(content_type: str, body: bytes) -> str:
    """Extract and trim the submitted token; empty input is an error."""
    fields = urllib.parse.parse_qs(body.decode("utf-8", "replace"))
    token = (fields.get("token") or [""])[0].strip()
    if not token:
        raise LocalError(2, "The form arrived without a token.")
    return token


class _LoginState:
    """What the one-shot server is waiting for and what it received."""

    def __init__(self) -> None:
        self.submitted: str | None = None
        self.error: str | None = None
        self.guidance: str = ""
        self.finished = False


def _make_handler(state: _LoginState, path: str, origin: str, profile: str):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args, **_kwargs) -> None:  # tokens never logged
            return

        def _respond(self, payload: bytes, status: int = 200) -> None:
            self.send_response(status)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self) -> None:
            if self.path != path or state.finished:
                self._respond(
                    result_page(False, "This login page is no longer valid.", profile),
                    404,
                )
                return
            self._respond(form_page(path, origin, profile))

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
                token = parse_post_token(self.headers.get("Content-Type", ""), body)
                validate_and_store(origin, profile, token)
            except Exception as error:  # noqa: BLE001 - the browser must always
                # get an answer, whatever the failure (invalid token,
                # transport, storage); the CLI surfaces the same error.
                guidance = getattr(error, "guidance", "")
                state.error = str(error) or "The login failed."
                state.guidance = guidance
                # Respond before flagging completion: the accept loop closes
                # the server as soon as finished flips, and the browser must
                # already have the page in flight. The guidance block (with
                # the validated token) is the one-time reveal for
                # keyring-less machines.
                self._respond(
                    result_page(False, state.error, profile, guidance), 200
                )
                state.finished = True
                threading.Thread(target=self.server.shutdown, daemon=True).start()
                return
            self._respond(result_page(True, "", profile))
            state.submitted = token
            state.finished = True
            threading.Thread(target=self.server.shutdown, daemon=True).start()

    return Handler


def run_browser_login(args) -> int:
    """Entry point for `lifeos auth login --browser`."""
    if commands.is_headless():
        raise LocalError(
            2,
            "browser login is interactive and needs a terminal to start from.",
            hint="Run it in a terminal; scripts should use --token-stdin.",
        )

    server_url = getattr(args, "server", None) or __import__("os").environ.get("LIFEOS_SERVER")
    if not server_url:
        raise LocalError(2, "auth login requires --server or LIFEOS_SERVER.")
    origin = canonical_origin(server_url)
    profile = select_profile(getattr(args, "profile", None))

    secret = secrets.token_hex(16)
    state = _LoginState()
    server = ThreadingHTTPServer(("127.0.0.1", 0), _make_handler(state, f"/{secret}", str(origin), profile))
    url = f"http://127.0.0.1:{server.server_address[1]}/{secret}"

    import sys

    sys.stderr.write(
        "Opening your browser to a local login page…\n"
        f"If it does not open, paste this into a browser: {url}\n"
        "Waiting for the token (Ctrl+C to cancel)…\n"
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

    if state.submitted is None:
        if state.error:
            if state.guidance:
                from .errors import StorageGuidanceError

                raise StorageGuidanceError(
                    exit_code=3,
                    message=state.error,
                    hint="This machine has no working OS keyring; set the environment instead.",
                    guidance=state.guidance,
                )
            raise LocalError(3, state.error)
        raise LocalError(2, "Timed out waiting for the browser login (5 minutes).")

    sys.stderr.write(
        f"Saved credential for profile '{profile}' at {origin}.\n"
        "Server-side management lives in Settings -> CLI Access.\n"
    )
    return 0
