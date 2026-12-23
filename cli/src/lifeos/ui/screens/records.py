"""Records screen: one resource as a live, searchable table.

Columns come from the catalog's ``tableColumns`` — rendered with human
labels (dotted paths like ``settings.monthlyBudget`` become "Monthly
budget"), human dates, and a one-line payload preview instead of a
truncated JSON blob. Expenses go further: a fully curated column set
(date, description, category, merchant, amount). The same cells feed the
search box. Server filters map onto the same ``--filter KEY VALUE`` pairs
the grammar accepts, and pagination uses the server's keyset
``nextCursor``.
"""

from __future__ import annotations

from typing import Any

from rich.text import Text
from textual import work
from textual.app import ComposeResult
from textual.containers import Vertical
from textual.screen import ModalScreen, Screen
from textual.widgets import DataTable, Footer, Header, Input, Label, ListItem, ListView

from ...errors import CompatibilityError, ServerError, TransportError
from ...output import cell_text
from ..data import find_action, get_record, is_token_error, list_records
from ..widgets import StatusBar
from .expense import EXPENSE_COLUMNS, expense_cells, expense_summary
from .human import (
    human_date,
    human_label,
    human_resource_label,
    human_value,
    payload_preview,
    resource_summary,
    rich_cell,
    table_header_label,
)

RECORDS_CSS = """
#resourcetitle {
    padding: 0 2;
    height: 2;
    text-style: bold;
    color: $primary;
}
#expense-summary, #record-summary {
    height: auto;
    min-height: 3;
    padding: 1 2;
    background: $panel;
    border-left: tall $primary;
    color: $text;
    margin-bottom: 1;
}
#search {
    margin: 0 2;
    width: 1fr;
}
#pageinfo {
    padding: 0 2;
    height: 1;
    width: auto;
    color: $text-muted;
}
#toolbar {
    height: 3;
    padding: 0 1;
}
#records-table {
    height: 1fr;
}
#empty-state {
    display: none;
    padding: 1 2;
    color: $text-muted;
}
"""


class RecordTable(DataTable):
    """DataTable whose Enter opens the highlighted record."""

    BINDINGS = [
        ("j", "cursor_down", "Down"),
        ("k", "cursor_up", "Up"),
    ]

    def action_select_cursor(self) -> None:
        screen = self.app.screen
        opener = getattr(screen, "action_open_detail", None)
        if callable(opener):
            opener()


class RecordsScreen(Screen):
    BINDINGS = [
        ("enter", "open_detail", "Open record"),
        ("f", "filter", "Filters"),
        ("n", "next_page", "Next page"),
        ("p", "prev_page", "Previous page"),
        ("c", "create", "Create"),
        ("x", "actions", "Run action"),
        ("slash", "focus_search", "Search"),
        ("escape", "back", "Back"),
    ]

    CSS = RECORDS_CSS

    def __init__(self, resource: str, entry: dict[str, Any]) -> None:
        super().__init__()
        self.resource = resource
        self.entry = entry
        self.list_action = find_action(entry, "list")
        self.columns: list[str] = (
            self.list_action.get("tableColumns") or ["id", "payload"]
            if self.list_action
            else ["id", "payload"]
        )
        self.display_columns: list[str] = [
            col for col in self.columns if col != "id"
        ] or list(self.columns)
        self.declared_filters: list[dict[str, Any]] = (
            (self.list_action.get("filters") or []) if self.list_action else []
        )
        self.filters: dict[str, str] = {}
        self.records: list[dict[str, Any]] = []
        self.shown: list[dict[str, Any]] = []
        self.next_cursor: str | None = None
        self.cursor_stack: list[str | None] = []
        self.loading = False

    # ------------------------------------------------------------------
    # Layout

    def compose(self) -> ComposeResult:
        yield Header()
        yield Label(
            Text(
                "EXPENSES  /  Ledger"
                if self.resource == "expenses"
                else f"{human_resource_label(self.resource)}  ·  Records",
                style="bold cyan",
            ),
            id="resourcetitle",
        )
        if self.resource == "expenses":
            yield Label("Loading transactions…", id="expense-summary")
        else:
            yield Label(
                f"Loading {human_resource_label(self.resource).lower()}…",
                id="record-summary",
            )
        yield Input(placeholder="search loaded rows…", id="search")
        yield Label("", id="pageinfo")
        yield Label("", id="empty-state")
        yield RecordTable(id="records-table", cursor_type="row", zebra_stripes=True)
        yield StatusBar(self.app.ctx)  # type: ignore[attr-defined]
        yield Footer()

    def on_mount(self) -> None:
        table = self.query_one("#records-table", RecordTable)
        # Expenses get curated columns; every other resource keeps the
        # catalog's domain columns (without internal id) with human headers.
        table.add_columns(
            *(
                EXPENSE_COLUMNS
                if self.resource == "expenses"
                else map(table_header_label, self.display_columns)
            )
        )
        self.reload()

    def reload(self) -> None:
        """Reload the current page (used by the global refresh binding)."""
        self._load_page(self._page_query())

    def _page_query(self, cursor: str | None = None) -> dict[str, str]:
        query: dict[str, str] = {**self.filters}
        if cursor:
            query["cursor"] = cursor
        return query

    # ------------------------------------------------------------------
    # Data loading

    @work(thread=True, group="records", exclusive=True)
    def _load_page(self, query: dict[str, str]) -> None:
        try:
            envelope = list_records(self.app.ctx, self.resource, query)
        except (ServerError, TransportError, CompatibilityError) as error:
            self.app.call_from_thread(self._load_failed, error)
        except Exception as error:
            self.app.call_from_thread(self._load_failed, error)
        else:
            self.app.call_from_thread(self._load_done, envelope)

    def _load_failed(self, error: BaseException) -> None:
        self.loading = False
        if isinstance(error, TransportError):
            self.app.set_offline(True)
            self.app.notify("Connection failed. Press ctrl+r to retry.", severity="warning")
            return
        if is_token_error(error):
            from .system import TokenRejectedScreen

            self.app.push_screen(TokenRejectedScreen(error))
            return
        self.app.notify_error(error)

    def _load_done(self, envelope: dict[str, Any]) -> None:
        self.loading = False
        self.app.set_offline(False)
        data = envelope.get("data")
        self.records = list(data) if isinstance(data, list) else []
        meta = envelope.get("meta") or {}
        self.next_cursor = meta.get("nextCursor")
        self._refilter()

    def _refilter(self) -> None:
        needle = self.query_one("#search", Input).value.strip().lower()
        if not needle:
            self.shown = list(self.records)
        else:
            self.shown = [
                record
                for record in self.records
                if needle in self._search_text(record)
            ]
        self._populate_table()
        if self.resource == "expenses":
            self.query_one("#expense-summary", Label).update(
                expense_summary(self.shown)
            )
        else:
            self.query_one("#record-summary", Label).update(
                resource_summary(self.resource, self.shown, self.filters)
            )

    def _row_cells(self, record: dict[str, Any]) -> list[Any]:
        if self.resource == "expenses":
            return expense_cells(record)
        return rich_generic_cells(record, self.display_columns, resource=self.resource)

    def _search_text(self, record: dict[str, Any]) -> str:
        cells = [str(cell) for cell in self._row_cells(record)]
        if self.resource != "expenses":
            # Generic cells collapse payloads into a preview; keep the raw
            # cell text searchable so nothing the classic table shows is lost.
            cells += [cell_text(record, column) for column in self.columns]
        # Curated tables hide the id; keep it searchable anyway.
        cells.append(str(record.get("id") or ""))
        return " ".join(cells).lower()

    def _populate_table(self) -> None:
        table = self.query_one("#records-table", RecordTable)
        table.clear()
        for record in self.shown:
            table.add_row(*self._row_cells(record))
        empty = self.query_one("#empty-state", Label)
        if self.shown:
            empty.display = False
        elif self.records:
            empty.update(
                "No rows match your filters — press f to edit them, or clear the search."
            )
            empty.display = True
        else:
            create_hint = (
                "press c to create" if find_action(self.entry, "create") else ""
            )
            empty.update(
                "No records yet." + (f" {create_hint.capitalize()}." if create_hint else "")
            )
            empty.display = True
        if not table.has_focus:
            table.focus()
        page = "page: current"
        if self.next_cursor:
            page = "more pages: n"
        if self.cursor_stack:
            page += " · p back"
        self.query_one("#pageinfo", Label).update(
            f"{len(self.shown)} shown of {len(self.records)} loaded · {page}"
        )

    # ------------------------------------------------------------------
    # Inputs

    def on_input_changed(self, event: Input.Changed) -> None:
        if event.input.id == "search":
            self._refilter()

    def action_focus_search(self) -> None:
        self.query_one("#search", Input).focus()

    # ------------------------------------------------------------------
    # Bindings

    def action_back(self) -> None:
        search = self.query_one("#search", Input)
        if search.has_focus:
            self.set_focus(None)
            return
        self.app.pop_screen()

    def action_next_page(self) -> None:
        if not self.next_cursor:
            self.app.notify("No further page.", timeout=3)
            return
        self.cursor_stack.append(self._current_cursor)
        self._load_page(self._page_query(self.next_cursor))

    def action_prev_page(self) -> None:
        if not self.cursor_stack:
            self.app.notify("Already on the first page.", timeout=3)
            return
        previous = self.cursor_stack.pop()
        self._load_page(self._page_query(previous))

    @property
    def _current_cursor(self) -> str | None:
        # The cursor that produced the current page: the last stacked one,
        # or None for the first page.
        return self.cursor_stack[-1] if self.cursor_stack else None

    def _selected_record(self) -> dict[str, Any] | None:
        table = self.query_one("#records-table", RecordTable)
        index = table.cursor_row
        if 0 <= index < len(self.shown):
            return self.shown[index]
        return None

    def action_open_detail(self) -> None:
        record = self._selected_record()
        if record is None:
            self.app.notify("Nothing selected.", severity="warning", timeout=3)
            return
        record_id = str(record.get("id") or "")
        if not record_id:
            self.app.notify("This row has no id.", severity="warning", timeout=3)
            return
        self._open_detail(record_id)

    @work(thread=True, group="detail", exclusive=True)
    def _open_detail(self, record_id: str) -> None:
        try:
            envelope = get_record(self.app.ctx, self.resource, record_id)
        except (ServerError, TransportError, CompatibilityError) as error:
            self.app.call_from_thread(self._load_failed, error)
            return
        except Exception as error:
            self.app.call_from_thread(self._load_failed, error)
            return
        self.app.call_from_thread(self._detail_done, envelope)

    def _detail_done(self, envelope: dict[str, Any]) -> None:
        from .detail import DetailScreen

        data = envelope.get("data")
        if not isinstance(data, dict):
            self.app.notify("The server returned no record.", severity="warning")
            return
        self.app.push_screen(DetailScreen(self.resource, self.entry, data))

    def action_create(self) -> None:
        from .form import FormScreen

        create_action = find_action(self.entry, "create")
        if create_action is None or create_action.get("state") != "available":
            self.app.notify("Create is not available for this resource.", severity="warning")
            return
        self.app.push_screen(FormScreen(self.resource, self.entry, create_action))

    def action_filter(self) -> None:
        self.app.push_screen(
            FilterModal(self.declared_filters), self._filter_modal_closed
        )

    def _filter_modal_closed(self, filters: dict[str, str] | None) -> None:
        if not filters:
            return
        self.filters = filters
        self.cursor_stack = []
        self.next_cursor = None
        self.reload()
        summary = (
            " ".join(
                f"{human_label(key)}={value}" for key, value in sorted(filters.items())
            )
            or "no filters"
        )
        self.app.notify(f"Filters applied: {summary}", timeout=4)

    def action_actions(self) -> None:
        run_actions = [
            action
            for action in self.entry.get("actions", [])
            if action.get("verb") == "run" and action.get("state") == "available"
        ]
        if not run_actions:
            self.app.notify(
                "No run actions are available for this resource.", severity="warning"
            )
            return
        selected = self._selected_record()
        self.app.push_screen(
            ActionsModal(self.resource, run_actions, selected),
            self._actions_modal_closed,
        )

    def _actions_modal_closed(self, result: tuple[dict[str, Any], Any] | None) -> None:
        if not result:
            return
        action, record = result
        if action.get("method") == "GET" and action.get("filters"):
            payload = (record or {}).get("payload") or {}
            initial = {
                field["name"]: str(payload[field["name"]])
                for field in action["filters"]
                if payload.get(field["name"]) is not None
            }
            self.app.push_screen(
                FilterModal(action["filters"], initial),
                lambda filters: self._execute_run_action(action, record, filters)
                if filters is not None else None,
            )
            return
        if _action_needs_form(action) or (self.resource == "insurance" and action.get("name") == "document-categories"):
            from .form import FormScreen

            self.app.push_screen(
                FormScreen(self.resource, self.entry, action, record=record)
            )
            return
        if action.get("requiresId") and record is None:
            self.app.notify(
                "This action needs a record — open the table first.", severity="warning"
            )
            return
        self._execute_run_action(action, record)

    @work(thread=True, group="run-action", exclusive=True)
    def _execute_run_action(
        self,
        action: dict[str, Any],
        record: dict[str, Any] | None,
        query: dict[str, str] | None = None,
    ) -> None:
        from ..data import run_action

        body: dict[str, Any] = {}
        record_id = str(record.get("id")) if record and record.get("id") else None
        version = record.get("version") if record else None
        if record_id:
            body["id"] = record_id
        if action.get("requiresVersion"):
            if not version:
                self.app.call_from_thread(
                    self.app.notify_error,
                    ServerError(
                        code="VALIDATION_FAILED",
                        message="This action requires a record with an observed version.",
                        status=422,
                    ),
                )
                return
            body["version"] = version
        try:
            envelope = run_action(
                self.app.ctx,
                self.resource,
                str(action.get("name")),
                str(action.get("method", "POST")),
                body or None,
                query=query,
            )
        except (ServerError, TransportError, CompatibilityError) as error:
            self.app.call_from_thread(self._load_failed, error)
            return
        except Exception as error:
            self.app.call_from_thread(self._load_failed, error)
            return
        self.app.call_from_thread(self._run_done, action, envelope)

    def _run_done(self, action: dict[str, Any], envelope: dict[str, Any]) -> None:
        data = envelope.get("data")
        summary = "done"
        if isinstance(data, dict):
            parts = []
            for key, value in list(data.items())[:3]:
                if value in (None, "") or key == "id" or key.endswith("_id"):
                    continue
                if isinstance(value, list):
                    text = f"{len(value)} item(s)"
                elif isinstance(value, dict):
                    text = payload_preview(value)
                else:
                    text = human_value(key, value)
                parts.append(f"{human_label(key)}: {text[:40]}")
            summary = "; ".join(parts) or "done"
        self.app.notify(
            f"{action.get('name')}: {summary}", title="result", timeout=8
        )
        if action.get("mode") == "write":
            self.reload()


class FilterModal(ModalScreen):
    """One input per declared server filter (the --filter KEY VALUE set)."""

    BINDINGS = [
        ("ctrl+s", "apply", "Apply"),
        ("escape", "cancel", "Cancel"),
    ]

    CSS = """
    FilterModal {
        align: center middle;
    }
    #filter-box {
        width: 60%;
        max-width: 80;
        height: auto;
        background: $surface;
        border: round $primary;
        padding: 1 2;
    }
    #filter-box Input {
        margin-bottom: 1;
    }
    """

    def __init__(
        self,
        declared: list[dict[str, Any]],
        initial: dict[str, str] | None = None,
    ) -> None:
        super().__init__()
        self._declared = declared
        self._initial = initial or {}

    def compose(self) -> ComposeResult:
        with Vertical(id="filter-box"):
            yield Label(Text(" Server filters ", style="bold"))
            for spec in self._declared:
                values = spec.get("values")
                placeholder = spec.get("description") or ""
                if values:
                    placeholder += f" ({'|'.join(str(v) for v in values)})"
                yield Input(
                    id=f"filter-{spec.get('name')}",
                    value=self._initial.get(spec["name"], ""),
                    placeholder=f"{human_label(str(spec.get('name')))}: {placeholder}",
                )
            yield Label("ctrl+s apply · esc cancel", id="filter-hint")

    def on_input_submitted(self, event: Input.Submitted) -> None:
        if event.input.id and event.input.id.startswith("filter-"):
            self.action_apply()

    def action_apply(self) -> None:
        filters: dict[str, str] = {}
        for spec in self._declared:
            name = str(spec.get("name"))
            value = self.query_one(f"#filter-{name}", Input).value.strip()
            if not value:
                continue
            values = spec.get("values")
            if values and value not in [str(v) for v in values]:
                self.app.notify(
                    f"{name} must be one of: {', '.join(str(v) for v in values)}",
                    severity="error",
                )
                return
            filters[name] = value
        self.dismiss(filters)

    def action_cancel(self) -> None:
        self.dismiss(None)


class ActionList(ListView):
    """ListView whose Enter selects the highlighted action."""

    def action_select_cursor(self) -> None:
        screen = self.app.screen
        select = getattr(screen, "action_select", None)
        if callable(select):
            select()


class ActionsModal(ModalScreen):
    """Pick an available run-action for the current resource."""

    BINDINGS = [
        ("enter", "select", "Run"),
        ("escape", "cancel", "Cancel"),
    ]

    CSS = """
    ActionsModal {
        align: center middle;
    }
    #actions-list {
        width: 60%;
        max-width: 80;
        height: auto;
        max-height: 70%;
        background: $surface;
        border: round $primary;
        padding: 0 1;
    }
    """

    def __init__(
        self,
        resource: str,
        actions: list[dict[str, Any]],
        record: dict[str, Any] | None,
    ) -> None:
        super().__init__()
        self._resource = resource
        self._actions = actions
        self._record = record

    def compose(self) -> ComposeResult:
        yield Label(Text(f" {self._resource}: run actions ", style="bold"))
        yield ActionList(id="actions-list")
        yield Label("enter run · esc cancel", id="actions-hint")

    def on_mount(self) -> None:
        listing = self.query_one("#actions-list", ActionList)
        for action in self._actions:
            item = ListItem(Label(_action_label(action)))
            item.data = action  # type: ignore[attr-defined]
            listing.append(item)

        def _highlight() -> None:
            if listing.children:
                listing.index = 0
                listing.focus()

        self.call_after_refresh(_highlight)

    def action_select(self) -> None:
        listing = self.query_one("#actions-list", ListView)
        item = listing.highlighted_child
        action = getattr(item, "data", None)
        if action is None:
            return
        self.dismiss((action, self._record))


_TIMESTAMP_COLUMNS = {
    "updated_at",
    "created_at",
    "date",
    "target_date",
    "due_date",
    "purchased_at",
    "started_at",
    "finished_at",
    "completed_at",
    "published_at",
    "last_completed",
    "next_due",
    "birthday",
    "last_contacted",
}


def _is_timestamp_column(tail: str) -> bool:
    return (
        tail in _TIMESTAMP_COLUMNS
        or tail.startswith("date_")
        or tail.endswith(("_date", "_at"))
    )


def _raw_cell(record: dict[str, Any], column: str) -> Any:
    value: Any = record
    if "." in column:
        for part in column.split("."):
            value = value.get(part) if isinstance(value, dict) else None
            if value is None:
                return None
        return value
    value = record.get(column)
    if value is None and isinstance(record.get("payload"), dict):
        return record["payload"].get(column)
    return value


def _generic_cells(record: dict[str, Any], columns: list[str]) -> list[str]:
    """Cells for a generic catalog table: human dates, Yes/No booleans,
    and a one-line payload preview instead of a truncated JSON blob."""
    cells: list[str] = []
    for column in columns:
        tail = column.split(".")[-1]
        if column == "payload" and isinstance(record.get("payload"), dict):
            cells.append(payload_preview(record["payload"]))
            continue
        raw = _raw_cell(record, column)
        if isinstance(raw, bool):
            cells.append("Yes" if raw else "No")
        elif _is_timestamp_column(tail):
            text = cell_text(record, column)
            cells.append(
                human_date(text)
                if text or tail in ("updated_at", "created_at", "date")
                else "—"
            )
        else:
            cells.append(cell_text(record, column))
    return cells


def rich_generic_cells(
    record: dict[str, Any], columns: list[str], *, resource: str | None = None
) -> list[Text]:
    """Rich-styled cells for TUI tables: colored statuses/priorities/booleans,
    bold titles, dim timestamps."""
    plain = _generic_cells(record, columns)
    return [
        rich_cell(column, _raw_cell(record, column), text, resource=resource)
        for column, text in zip(columns, plain, strict=True)
    ]


def _action_needs_form(action: dict[str, Any]) -> bool:
    if action.get("requiresConfirmation"):
        return True
    schema = action.get("inputSchema")
    if not isinstance(schema, dict):
        return False
    if (
        schema.get("additionalProperties") is False
        and not schema.get("properties")
        and not schema.get("required")
    ):
        return False
    return bool(schema)


def _action_label(action: dict[str, Any]) -> Text:
    """One ActionsModal row: the action name plus its catalog example title
    (when the catalog ships one) instead of a bare machine name."""
    label = Text()
    label.append(f" {action.get('name')} ", style="bold")
    summary = ""
    examples = action.get("examples")
    if isinstance(examples, list) and examples:
        summary = str(examples[0].get("title") or "")
    if summary:
        label.append(f"\n    {summary}", style="dim")
    elif _action_needs_form(action):
        label.append(" (needs a form)", style="dim")
    return label
