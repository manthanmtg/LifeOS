"""Dashboard: the module grid the TUI opens on.

Lists every catalog module with its CLI status and reason. Only
`available` resources open; planned/ineligible entries show the server's
reason instead, so nothing fails invisibly.
"""

from __future__ import annotations

from typing import Any

from rich.text import Text
from textual.app import ComposeResult
from textual.screen import Screen
from textual.widgets import Footer, Header, Label, ListItem, ListView

from ...errors import CompatibilityError, TransportError
from ..widgets import ModuleCard, StatusBar
from .human import human_resource_label


class ModuleList(ListView):
    """ListView whose Enter opens the module (and j/k navigate)."""

    BINDINGS = [
        ("j", "cursor_down", "Down"),
        ("k", "cursor_up", "Up"),
    ]

    def action_select_cursor(self) -> None:
        screen = self.app.screen
        opener = getattr(screen, "action_open", None)
        if callable(opener):
            opener()

DASHBOARD_CSS = """
#title {
    padding: 1 2;
    background: $panel;
    text-style: bold;
}
#loading {
    padding: 1 2;
    color: $text-muted;
}
#modules {
    padding: 0 1;
}
#modules ListItem {
    padding: 0 1;
}
"""


class DashboardScreen(Screen):
    BINDINGS = [
        ("enter", "open", "Open module"),
    ]

    CSS = DASHBOARD_CSS

    def __init__(self) -> None:
        super().__init__()
        self._resources: dict[str, dict[str, Any]] = {}

    def compose(self) -> ComposeResult:
        yield Header()
        yield Label(Text("LifeOS  —  Modules", style="bold cyan"), id="title")
        yield Label("Loading capabilities…", id="loading")
        yield ModuleList(id="modules")
        yield StatusBar(self.app.ctx)  # type: ignore[attr-defined]
        yield Footer()

    # ------------------------------------------------------------------

    def populate(
        self, catalog: dict[str, Any] | None, error: BaseException | None
    ) -> None:
        title = self.query_one("#title", Label)
        loading = self.query_one("#loading", Label)
        modules = self.query_one("#modules", ModuleList)
        if error is not None:
            title.update(Text("LifeOS  —  Modules", style="bold cyan"))
            modules.clear()
            loading.update(
                "Could not load the catalog. Press ctrl+r to retry."
                if isinstance(error, TransportError | CompatibilityError)
                else "The catalog request failed. Press ctrl+r to retry."
            )
            return
        if not catalog:
            title.update(Text("LifeOS  —  Modules", style="bold cyan"))
            loading.update("Loading capabilities…")
            return
        loading.update("")
        self._resources = {
            entry.get("name", ""): entry for entry in catalog.get("resources", [])
        }
        statuses = {
            module.get("slug"): module.get("status", "unknown")
            for module in catalog.get("modules", [])
        }
        modules.clear()
        ready_count = 0
        planned_count = 0
        for name, entry in self._resources.items():
            actions = [
                action for action in entry.get("actions", []) if action.get("name")
            ]
            owner = str(entry.get("owner") or name)
            status = statuses.get(name) or statuses.get(owner, "unknown")
            if status == "unknown" and actions:
                status = (
                    "available"
                    if any(action.get("state") == "available" for action in actions)
                    else "planned"
                )
            if status == "available":
                ready_count += 1
            else:
                planned_count += 1
            item = ListItem(
                ModuleCard(
                    name,
                    status,
                    entry.get("summary", ""),
                    first_unavailable_reason(actions),
                )
            )
            item.data = {"resource": name, "status": status}  # type: ignore[attr-defined]
            modules.append(item)
        banner = Text("LifeOS  —  Modules", style="bold cyan")
        banner.append(f"   {ready_count} ready", style="bold green")
        banner.append("  ·  ", style="dim")
        banner.append(f"{planned_count} planned", style="yellow")
        title.update(banner)
        if not modules.children:
            loading.update(
                "No modules are exposed by the CLI on this server.",
            )
            return
        if modules.children:

            def _highlight() -> None:
                if modules.children:
                    modules.index = 0  # highlight the first module
                    modules.focus()

            self.call_after_refresh(_highlight)

    # ------------------------------------------------------------------

    def action_open(self) -> None:
        modules = self.query_one("#modules", ModuleList)
        item = modules.highlighted_child
        if item is None and modules.children:
            modules.index = 0  # nothing highlighted yet: take the first module
            item = modules.highlighted_child
        info = getattr(item, "data", None) if item else None
        if not info:
            self.app.notify("Nothing selected.", severity="warning", timeout=3)
            return
        if info["status"] != "available":
            reason = first_unavailable_reason(
                [
                    action
                    for action in self._resources.get(info["resource"], {}).get(
                        "actions", []
                    )
                    if action.get("name")
                ]
            )
            body = f"{human_resource_label(info['resource'])} is not available from the CLI."
            if reason:
                body += f"\n{reason}"
            self.app.notify(
                body,
                title="Not available",
                severity="warning",
                timeout=6,
            )
            return
        entry = self._resources.get(info["resource"])
        if entry is None:
            return
        self.app.open_records(info["resource"], entry)


_PLANNED_PHRASES = {
    "planned": "This action is planned for a future release.",
    "ineligible": "This action needs a different surface.",
    "disabled": "This action is turned off on this server.",
    "blocked": "This action is currently blocked.",
}


def first_unavailable_reason(actions: list[dict[str, Any]]) -> str | None:
    for action in actions:
        state = action.get("state")
        if state not in ("available", None):
            reason = action.get("reason")
            if reason:
                return str(reason)
            return _PLANNED_PHRASES.get(str(state), str(state))
    return None
