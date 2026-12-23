"""Read-only insurance reports returned by the guarded CLI actions."""

from typing import Any

from rich.text import Text
from textual.app import ComposeResult
from textual.screen import Screen
from textual.widgets import DataTable, Footer, Header, Label

from .human import human_label, human_value


class InsuranceReport(Screen[str | None]):
    BINDINGS = [("escape", "back", "Back to filters"), ("n", "next", "Next page")]

    def __init__(self, action: dict[str, Any], envelope: dict[str, Any]) -> None:
        super().__init__()
        self.action = action
        self.data = envelope["data"]
        if action["name"] in ("timeline", "view-document", "download-document"):
            self.data = [
                {"field": human_label(key), "value": human_value(key, value)}
                for key, value in self.data.items()
                if value != ""
            ]
        self.cursor = (envelope.get("meta") or {}).get("nextCursor")

    def compose(self) -> ComposeResult:
        yield Header()
        yield Label(Text(" Insurance · " + human_label(self.action["name"]), style="bold"))
        if isinstance(self.data, dict):
            for key, value in self.data.items():
                if not isinstance(value, list):
                    yield Label(Text(f" {human_label(key)}  {human_value(key, value)}"))
        yield DataTable(cursor_type="row")
        yield Footer()

    def on_mount(self) -> None:
        table = self.query_one(DataTable)
        rows = self.data
        if isinstance(rows, dict):
            rows = rows.get("currencies", rows.get("channels", []))
        if not rows:
            table.add_column("No matching entries")
            return
        keys = list(dict.fromkeys(key for row in rows for key in row))
        columns = self.action.get("tableColumns", [])
        keys = [*columns, *(key for key in keys if key not in columns)]
        table.add_columns(*(human_label(key) for key in keys))
        for row in rows:
            table.add_row(*(Text(human_value(key, row.get(key, ""))) for key in keys))

    def action_back(self) -> None:
        self.dismiss(None)

    def action_next(self) -> None:
        if self.cursor:
            self.dismiss(self.cursor)
        else:
            self.notify("Last page")
