"""System screens: the keybinding help and the token-rejected state."""

from __future__ import annotations

from rich.text import Text
from textual.app import ComposeResult
from textual.screen import ModalScreen
from textual.widgets import Footer, Static

from ..theme import DANGER_STYLE

_HELP_SECTIONS: list[tuple[str, list[tuple[str, str]]]] = [
    (
        "Global",
        [
            ("q", "quit the app"),
            ("?", "show this keybinding help"),
            ("ctrl+r", "refresh catalog or current view"),
        ],
    ),
    (
        "Dashboard",
        [
            ("↑/↓ or j/k", "move between modules"),
            ("enter", "open the highlighted module"),
        ],
    ),
    (
        "Records",
        [
            ("/", "focus the search box (filters loaded rows)"),
            ("esc", "leave the search box / go back"),
            ("f", "open server-side filters"),
            ("n / p", "next / previous page"),
            ("enter", "inspect the highlighted record"),
            ("c", "create a new record"),
            ("x", "run an available module action"),
        ],
    ),
    (
        "Detail & Forms",
        [
            ("e", "edit the current record"),
            ("d", "delete the current record (requires typed confirmation)"),
            ("tab / shift+tab", "move between form fields"),
            ("ctrl+s", "submit form"),
        ],
    ),
]


def _build_help_text() -> Text:
    text = Text()
    text.append("LifeOS TUI — Keybindings\n", style="bold cyan")
    for heading, bindings in _HELP_SECTIONS:
        text.append(f"\n{heading}\n", style="bold yellow")
        for key, desc in bindings:
            text.append(f"  {key:<18}", style="bold")
            text.append(f"{desc}\n")
    text.append(
        "\nNothing destructive happens without typed confirmation and the "
        "record's observed version — the same optimistic-concurrency rules "
        "the CLI grammar enforces.",
        style="dim",
    )
    return text


class HelpScreen(ModalScreen):
    BINDINGS = [("escape", "dismiss", "Close"), ("q", "dismiss", "Close")]

    CSS = """
    HelpScreen {
        align: center middle;
    }
    #help {
        width: 72;
        max-width: 90%;
        height: auto;
        background: $surface;
        border: round $primary;
        padding: 1 2;
    }
    """

    def compose(self) -> ComposeResult:
        yield Static(_build_help_text(), id="help")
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
    #token-rejected {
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
