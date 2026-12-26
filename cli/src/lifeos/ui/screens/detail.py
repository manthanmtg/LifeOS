"""Detail screen: one record, Rich hero card, styled fields, edit/delete."""

from __future__ import annotations

import re
from typing import Any

from rich.text import Text
from textual import work
from textual.app import ComposeResult
from textual.containers import VerticalScroll
from textual.screen import Screen
from textual.widgets import DataTable, Footer, Header, Label, Markdown

from ..widgets import StatusBar
from .expense import expense_field_rows, expense_hero
from .human import (
    detail_field_label,
    detail_rows,
    human_resource_label,
    record_hero,
    rich_cell,
)


def short_id(record_id: str) -> str:
    """`665f2a…92007a` → `…92007a`: enough to recognize, not enough to leak."""
    if len(record_id) > 8:
        return f"…{record_id[-6:]}"
    return record_id


DETAIL_CSS = """
#resourcetitle {
    text-style: bold;
    padding: 0 2;
    height: 2;
    color: $primary;
}
#expense-hero, #detail-hero {
    height: auto;
    min-height: 4;
    padding: 1 2;
    background: $panel;
    border-left: tall $primary;
    margin-bottom: 1;
}
#fields {
    height: 1fr;
}
#blog-markdown, #note-markdown {
    height: 1fr;
    padding: 0 2;
}
"""


_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]")


def _markdown_panel(resource: str) -> tuple[str, str, str] | None:
    if resource == "blog":
        return ("content", "blog-markdown", "blog-body")
    if resource == "notes":
        return ("body", "note-markdown", "note-body")
    return None


def _raw_value(record: dict[str, Any], key: str) -> Any:
    current: Any = record
    for part in key.split("."):
        if isinstance(current, dict):
            current = current.get(part)
        else:
            return None
    return current


class DetailScreen(Screen):
    BINDINGS = [
        ("e", "edit", "Edit"),
        ("d", "delete", "Delete"),
        ("escape", "back", "Back"),
    ]

    CSS = DETAIL_CSS

    def __init__(self, resource: str, entry: dict[str, Any], record: dict[str, Any]) -> None:
        super().__init__()
        self.resource = resource
        self.entry = entry
        self.record = record

    def compose(self) -> ComposeResult:
        yield Header()
        record_id = str(self.record.get("id", ""))
        if self.resource == "expenses":
            title = f"EXPENSES  /  {short_id(record_id) or 'detail'}"
        else:
            title = f"{human_resource_label(self.resource)}  ·  {short_id(record_id) or 'detail'}"
        yield Label(
            Text(title, style="bold cyan"),
            id="resourcetitle",
        )
        if self.resource == "expenses":
            yield Label("", id="expense-hero")
        else:
            yield Label("", id="detail-hero")
        yield DataTable(id="fields", cursor_type="row", zebra_stripes=True)
        markdown_panel = _markdown_panel(self.resource)
        if markdown_panel is not None:
            _, scroll_id, body_id = markdown_panel
            with VerticalScroll(id=scroll_id):
                yield Markdown("", id=body_id)
        yield StatusBar(self.app.ctx)  # type: ignore[attr-defined]
        yield Footer()

    def on_mount(self) -> None:
        table = self.query_one("#fields", DataTable)
        table.add_columns("Field", "Value")
        self._fill_fields(self.record)

    def _fill_fields(self, record: dict[str, Any]) -> None:
        table = self.query_one("#fields", DataTable)
        table.clear()
        if self.resource == "expenses":
            self.query_one("#expense-hero", Label).update(expense_hero(record))
            rows = expense_field_rows(record)
        else:
            self.query_one("#detail-hero", Label).update(record_hero(self.resource, record))
            # Generic resources: flatten `payload` into one row per field,
            # skip empty values — never a raw JSON blob in the table.
            rows = detail_rows(record)
        markdown_panel = _markdown_panel(self.resource)
        if markdown_panel is not None:
            field_name, _, body_id = markdown_panel
            content = str((record.get("payload") or {}).get(field_name) or "")
            content = _CONTROL_CHARS_RE.sub("", content)
            self.query_one(f"#{body_id}", Markdown).update(content)
            rows = [(key, value) for key, value in rows if key != f"payload.{field_name}"]
        for key, value in rows:
            raw = _raw_value(record, key)
            label_text = Text(detail_field_label(key), style="bold cyan")
            if key == "is_public":
                value_text = Text(
                    str(value),
                    style="green" if str(value) == "Yes" else "dim",
                )
            else:
                value_text = rich_cell(key, raw, str(value), resource=self.resource)
            table.add_row(label_text, value_text)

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
        self.app.push_screen(DeleteModal(self.resource, self.record), self._delete_confirmed)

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
            self.app.call_from_thread(self.app.notify_error, error)
            return
        self.app.call_from_thread(self._delete_done)

    def _delete_done(self) -> None:
        self.app.notify("Record deleted.", title="delete", timeout=6)
        self.app.pop_screen()
        reload = getattr(self.app.screen, "reload", None)
        if callable(reload):
            reload()
