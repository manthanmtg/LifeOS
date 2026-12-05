"""System screens: the keybinding help and the token-rejected state."""

from __future__ import annotations

from rich.text import Text
from textual.app import ComposeResult
from textual.screen import ModalScreen
from textual.widgets import Footer, Static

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
    """A dedicated dead-end for auth failures: no raw 401, no token shown."""

    BINDINGS = [
        ("q", "quit", "Quit"),
        ("escape", "quit", "Quit"),
        ("l", "login_hint", "How to log in"),
    ]

    def __init__(self, error: BaseException) -> None:
        super().__init__()
        self._error = error

    def compose(self) -> ComposeResult:
        code = getattr(self._error, "code", "authentication")
        body = Text()
        body.append("Token rejected\n", style="bold red")
        body.append(
            f"{code}: {self._error}\n\n",
            style="",
        )
        body.append("Run `lifeos auth login --server <URL>` to refresh your\n", style="")
        body.append("credential, then start `lifeos tui` again.\n", style="dim")
        yield Static(body, id="token-rejected")
        yield Footer()

    def action_login_hint(self) -> None:
        self.app.notify(
            "echo <token> | lifeos auth login --token-stdin --server <URL>",
            title="login",
            timeout=10,
        )

    def action_quit(self) -> None:
        self.app.exit()
