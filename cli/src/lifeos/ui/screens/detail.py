"""Detail screen: one record, its fields, edit and delete entry points."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from rich.text import Text
from textual import work
from textual.app import ComposeResult
from textual.screen import Screen
from textual.widgets import DataTable, Footer, Header, Label

from ..widgets import StatusBar

DETAIL_CSS = """
#resourcetitle {
    text-style: bold;
    padding: 0 1;
}
#expense-hero {
    height: auto;
    min-height: 5;
    padding: 1 2;
    background: $panel;
}
#fields {
    height: 1fr;
}
"""


class DetailScreen(Screen):
    BINDINGS = [
        ("e", "edit", "Edit"),
        ("d", "delete", "Delete"),
        ("escape", "back", "Back"),
    ]

    CSS = DETAIL_CSS

    def __init__(
        self, resource: str, entry: dict[str, Any], record: dict[str, Any]
    ) -> None:
        super().__init__()
        self.resource = resource
        self.entry = entry
        self.record = record

    def compose(self) -> ComposeResult:
        yield Header()
        record_id = str(self.record.get("id", ""))
        if self.resource == "expenses":
            title = f"EXPENSES  /  {record_id or 'detail'}"
        else:
            title = f" {self.resource} · {record_id} "
        yield Label(
            Text(title, style="bold"),
            id="resourcetitle",
        )
        if self.resource == "expenses":
            yield Label("", id="expense-hero")
        yield DataTable(id="fields", cursor_type="row")
        yield StatusBar(self.app.ctx)  # type: ignore[attr-defined]
        yield Footer()

    def on_mount(self) -> None:
        table = self.query_one("#fields", DataTable)
        table.add_columns("field", "value")
        self._fill_fields(self.record)

    def _fill_fields(self, record: dict[str, Any]) -> None:
        import json

        table = self.query_one("#fields", DataTable)
        table.clear()
        if self.resource == "expenses":
            self.query_one("#expense-hero", Label).update(_expense_hero(record))
            payload = record.get("payload")
            if isinstance(payload, dict):
                record = {
                    **payload,
                    **{k: v for k, v in record.items() if k != "payload"},
                }
        for key, value in record.items():
            if isinstance(value, (dict, list)):
                value = json.dumps(value, default=str)
            table.add_row(str(key), "" if value is None else str(value))

    def reload(self) -> None:
        """Re-fetch this record (used after edits and the refresh binding)."""
        record_id = str(self.record.get("id") or "")
        if not record_id:
            return
        self._refetch(record_id)

    @work(thread=True, group="detail-reload", exclusive=True)
    def _refetch(self, record_id: str) -> None:
        from ..data import get_record

        try:
            envelope = get_record(self.app.ctx, self.resource, record_id)
        except Exception as error:  # screens already show such errors
            self.app.call_from_thread(self.app.notify_error, error)
            return
        self.app.call_from_thread(self._refetched, envelope)

    def _refetched(self, envelope: dict[str, Any]) -> None:
        data = envelope.get("data")
        if isinstance(data, dict):
            self.record = data
            self._fill_fields(data)

    def action_back(self) -> None:
        self.app.pop_screen()

    def action_edit(self) -> None:
        from .form import FormScreen

        update_action = None
        for action in self.entry.get("actions", []):
            if action.get("name") == "update" and action.get("state") == "available":
                update_action = action
                break
        if update_action is None:
            self.app.notify("Update is not available for this resource.", severity="warning")
            return
        self.app.push_screen(
            FormScreen(self.resource, self.entry, update_action, record=self.record)
        )

    def action_delete(self) -> None:
        from .form import DeleteModal

        delete_action = None
        for action in self.entry.get("actions", []):
            if action.get("name") == "delete" and action.get("state") == "available":
                delete_action = action
                break
        if delete_action is None:
            self.app.notify("Delete is not available for this resource.", severity="warning")
            return
        self.app.push_screen(
            DeleteModal(self.resource, self.record), self._delete_confirmed
        )

    def _delete_confirmed(self, confirmed: bool | None) -> None:
        if not confirmed:
            return
        self._execute_delete()

    @work(thread=True, group="delete", exclusive=True)
    def _execute_delete(self) -> None:
        from ..data import mutate

        record_id = str(self.record.get("id") or "")
        version = self.record.get("version")
        if not record_id or not version:
            self.app.call_from_thread(
                self.app.notify_error,
                ValueError("This record has no id/version; it cannot be deleted."),
            )
            return
        try:
            mutate(self.app.ctx, self.resource, "delete", {"id": record_id, "version": version})
        except Exception as error:
            self.app.call_from_thread(self._delete_failed, error)
            return
        self.app.call_from_thread(self._delete_done)

    def _delete_failed(self, error: BaseException) -> None:
        if isinstance(error, Exception):
            self.app.notify_error(error)
        else:
            self.app.notify(str(error), severity="error")

    def _delete_done(self) -> None:
        self.app.notify("Record deleted.", title="delete", timeout=6)
        self.app.pop_screen()
        reload = getattr(self.app.screen, "reload", None)
        if callable(reload):
            reload()


def _format_date(value: Any) -> str:
    """`2026-12-05` → `5 Dec 2026`; anything else passes through verbatim."""
    try:
        parsed = datetime.strptime(str(value), "%Y-%m-%d")
    except (TypeError, ValueError):
        return str(value or "No date")
    return parsed.strftime("%d %b %Y").lstrip("0")


def _expense_hero(record: dict[str, Any]) -> Text:
    """Human summary card for an expense record: amount, kind, meta, date."""
    payload = record.get("payload")
    if not isinstance(payload, dict):
        return Text("No transaction payload.", style="dim")
    try:
        amount = f"{Decimal(str(payload.get('amount'))):,.2f}"
    except (InvalidOperation, ValueError):
        amount = str(payload.get("amount") or "—")
    kind = str(payload.get("type") or "expense")
    hero = Text(f"{payload.get('currency') or '—'} {amount}", style="bold")
    hero.append(
        f"  ·  {kind.title()}",
        style="green" if kind == "income" else "",
    )
    if payload.get("recurring_source_id"):
        hero.append("  ·  Scheduled", style="cyan")
    hero.append("\n")
    hero.append(
        f"{payload.get('description') or 'Untitled transaction'}"
        f"  ·  {payload.get('category') or 'Uncategorized'}",
        style="bold",
    )
    hero.append(f"\n{_format_date(payload.get('date'))}", style="dim")
    return hero
