"""System screens: the keybinding help and the token-rejected state."""

from __future__ import annotations

from rich.text import Text
from textual.app import ComposeResult
from textual.screen import ModalScreen
from textual.widgets import Footer, Static

from ..theme import DANGER_STYLE

KEYS_HELP = """\
Global
  q                quit the app
  ?                this help
  ctrl+r           refresh (re-fetch catalog / current data)

Dashboard
  ↑/↓ or j/k       move between modules
  enter            open the highlighted module

Records
  /                focus the search box (filters loaded rows)
  esc              leave the search box
  f                open the filter bar (server-side filters)
  n / p            next / previous page
  enter            open the highlighted record
  c                create a new record
  x                run an available run-action on this resource

Detail
  e                edit this record
  d                delete this record (type confirmation)

Forms
  tab / shift+tab  move between fields
  ctrl+s           submit
  esc              cancel

Nothing destructive happens without the typed confirmation and the
record's observed version — the same optimistic-concurrency rules the
classic grammar enforces.
"""


class HelpScreen(ModalScreen):
    BINDINGS = [("escape", "dismiss", "Close"), ("q", "dismiss", "Close")]

    def compose(self) -> ComposeResult:
        yield Static(Text(KEYS_HELP, no_wrap=False), id="help")
        yield Footer()


class TokenRejectedScreen(ModalScreen):
    """A dedicated dead-end for auth/version/disabled failures: one human
    sentence per cause, an actionable command with the real server, and the
    raw code only as a dim tail for bug reports."""

    BINDINGS = [
        ("q", "quit", "Quit"),
        ("escape", "quit", "Quit"),
        ("l", "login_hint", "How to log in"),
    ]

    CSS = """
    #help, #token-rejected {
        padding: 1 2;
    }
    """

    def __init__(self, error: BaseException) -> None:
        super().__init__()
        self._error = error

    def compose(self) -> ComposeResult:
        code = getattr(self._error, "code", "INVALID_TOKEN")
        origin = getattr(getattr(self.app, "ctx", None), "origin", "<server URL>")
        if code == "INCOMPATIBLE_VERSION":
            headline = "Your CLI is out of date"
            guidance = (
                "This server speaks a newer protocol. Update the client,\n"
                "then start `lifeos tui` again:"
            )
            command = "lifeos update-self"
        elif code == "CLI_DISABLED":
            headline = "The CLI is disabled on this server"
            guidance = "Ask the server administrator to enable CLI access."
            command = ""
        else:
            headline = "Token rejected"
            guidance = "Log in again to refresh your credential, then start\n`lifeos tui` again (same machine):"
            command = f"lifeos auth login --browser --server {origin}"
        body = Text()
        body.append(f"{headline}\n\n", style=DANGER_STYLE)
        body.append(f"{guidance}\n", style="")
        if command:
            body.append(f"{command}\n", style="bold")
        if code != "INVALID_TOKEN":
            detail = getattr(self._error, "message", None) or str(self._error)
            body.append(f"\n{detail}", style="dim")
        body.append(f"\n(server code: {code})", style="dim")
        yield Static(body, id="token-rejected")
        yield Footer()

    def action_login_hint(self) -> None:
        origin = getattr(getattr(self.app, "ctx", None), "origin", "<server URL>")
        self.app.notify(
            f"same machine: lifeos auth login --browser --server {origin}\n"
            f"remote machine: lifeos auth login --device --server {origin}\n"
            "(scripts only: --token-stdin)",
            title="login",
            timeout=10,
        )

    def action_quit(self) -> None:
        self.app.exit()
