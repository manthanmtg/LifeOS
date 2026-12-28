"""Create / edit / run forms and the delete confirmation modal.

Field layouts come from the client's typed-flag map for known resources
(the same mapping the classic grammar uses); everything else is a JSON
editor, matching the generic ``--input FILE|-`` path. Mutations send the
same bodies ``cmd_mutate`` builds — including the observed ``version``
for update/delete — so the wire contract has exactly one producer.
"""

from __future__ import annotations

import json
from typing import Any

from rich.text import Text
from textual import work
from textual.app import ComposeResult
from textual.containers import VerticalScroll
from textual.screen import ModalScreen, Screen
from textual.widgets import Footer, Header, Input, Label, Static, TextArea

from ... import bca
from ...commands import (
    flag_map_for,
    parse_bca_field,
    parse_bool_flag,
    parse_decimal_amount,
    parse_nonneg_int,
    parse_nonneg_number,
    parse_pos_int,
)
from ...errors import CompatibilityError, ServerError, TransportError
from ...errors import LocalError as LocalCliError
from ..data import mutate, run_action
from .detail import short_id
from .human import human_label, human_resource_label, humanize_server_error

FORM_CSS = """
#form-fields {
    height: 1fr;
    max-width: 80;
    width: 100%;
    padding: 1 2;
}
#form-fields Label {
    color: $text-muted;
    text-style: bold;
}
#form-title {
    text-style: bold;
    margin-bottom: 1;
}
#form-fields Input {
    margin-bottom: 1;
}
#form-json {
    height: 14;
}
#field-body, #field-text {
    height: 8;
    margin-bottom: 1;
}
#form-error {
    color: $error;
    margin-bottom: 1;
}
#form-schema {
    color: $warning;
    margin-bottom: 1;
}
#form-status {
    color: $text-muted;
}
"""

def _enum_values(prop: Any) -> list[Any] | None:
    if not isinstance(prop, dict):
        return None
    enum_vals = prop.get("enum")
    if isinstance(enum_vals, list) and enum_vals:
        return enum_vals
    any_of = prop.get("anyOf")
    if isinstance(any_of, list):
        candidates = [
            branch.get("enum")
            for branch in any_of
            if isinstance(branch, dict) and isinstance(branch.get("enum"), list) and branch["enum"]
        ]
        if len(candidates) == 1:
            return candidates[0]
    return None


def _is_multiline_field(resource: str, field: str) -> bool:
    return (resource, field) in {
        ("blog", "content"),
        ("journal", "body"),
        ("notes", "body"),
        ("notes", "text"),
    }


DELETE_CSS = """
DeleteModal {
    align: center middle;
}
#delete-box {
    width: 50%;
    max-width: 60;
    height: auto;
    background: $surface;
    border: round $error;
    padding: 1 2;
}
"""


class FormScreen(Screen):
    BINDINGS = [
        ("ctrl+s", "submit", "Submit"),
        ("ctrl+r", "review_latest", "Review latest"),
        ("escape", "cancel", "Cancel"),
    ]

    CSS = FORM_CSS

    def __init__(
        self,
        resource: str,
        entry: dict[str, Any],
        action: dict[str, Any],
        record: dict[str, Any] | None = None,
    ) -> None:
        super().__init__()
        self.resource = resource
        self.entry = entry
        self.action = action
        self.mode = str(action.get("name", "run"))
        self.report = resource == "insurance" and action.get("mode") == "read"
        self.selected_policy = record.get("id") if record and action.get("requiresId") else None
        if self.report:
            record = None  # Reports default to the portfolio, irrespective of the highlighted row.
        self.record = record
        self.flag_map = flag_map_for(resource, self.mode)
        self.version = record.get("version") if record else None
        self._has_conflict = False
        self._original: dict[str, Any] = dict(record.get("payload", {})) if record else {}

    def compose(self) -> ComposeResult:
        yield Header()
        title = (
            f" EXPENSES  /  {'New transaction' if self.mode == 'create' else 'Edit transaction'} "
            if self.resource == "expenses" and self.mode in ("create", "update")
            else f" {human_resource_label(self.resource)} · {human_label(self.mode)} "
        )
        if self.record and self.record.get("id"):
            title += f"· {short_id(str(self.record['id']))}"
        yield Label(Text(title, style="bold"), id="form-title")
        yield Label("", id="form-error")
        if self.flag_map is not None:
            schema_props = (
                self.action.get("inputSchema", {}).get("properties", {})
                if isinstance(self.action.get("inputSchema"), dict)
                else {}
            )
            with VerticalScroll(id="form-fields"):
                if self.report and self.mode != "destinations":
                    label = "Policy ID" if self.action.get("requiresId") else "Policy ID (leave blank for all policies)"
                    yield Label(label)
                    yield Input(value=self.selected_policy or "", id="report-policy")
                for _spec_flag, (field, kind) in self.flag_map.items():
                    if kind == "markdown-file":
                        continue
                    prop = schema_props.get(field) if isinstance(schema_props, dict) else None
                    enum_vals = _enum_values(prop)
                    if enum_vals:
                        hint = f"({'|'.join(str(v) for v in enum_vals)})"
                    elif kind == "bca-report":
                        hint = "(PDF, JPEG, PNG or WebP path, up to 5 MiB)"
                    elif kind == "bca-json":
                        hint = bca.EXAMPLES[field]
                    elif kind == "signed-number":
                        hint = "(signed kg, e.g. -2.5)"
                    elif kind in ("number", "nonneg-number"):
                        hint = "(number)"
                    elif kind in ("pos-int", "nonneg-int"):
                        minimum = prop.get("minimum") if isinstance(prop, dict) else None
                        maximum = prop.get("maximum") if isinstance(prop, dict) else None
                        if minimum is not None and maximum is not None:
                            hint = f"({minimum}–{maximum})"
                        else:
                            hint = "(integer)"
                    elif kind == "boolean":
                        hint = "(true/false)"
                    elif kind == "repeat-nominee":
                        hint = '(JSON array of name, relation and share objects, [] to clear)'
                    elif kind == "repeat-string":
                        hint = "(comma separated)"
                    elif kind == "repeat-nonneg-int":
                        hint = "(minutes before, e.g. 10, 0 for early and at due time)"
                    elif self.resource == "reminders" and field in ("due_at", "until"):
                        hint = "(ISO timestamp with Z or offset)"
                    elif (
                        field
                        in (
                            "date",
                            "target_date",
                            "due_date",
                            "date_of_birth",
                            "birthday",
                            "last_contacted",
                            "last_completed",
                            "next_due",
                        )
                        or field.startswith("date_")
                        or field.endswith(("_date", "_at"))
                    ):
                        hint = "(YYYY-MM-DD)"
                    else:
                        hint = ""
                    label = human_label(field)
                    if self.resource == "fitness.bca":
                        if field in ("date", "weight_kg") and self.mode == "create":
                            label += " (required)"
                        elif kind == "bca-report":
                            label = "Report file" if self.mode == "create" else "Report file (blank keeps current)"
                        elif kind == "bca-json":
                            label += " (JSON)"
                    yield Label(label, id=f"label-{field}")
                    if _is_multiline_field(self.resource, field):
                        yield TextArea(id=f"field-{field}")
                    else:
                        yield Input(
                            id=f"field-{field}", placeholder=f"{human_label(field)} {hint}".strip()
                        )
        else:
            required = (self.action.get("inputSchema") or {}).get("required")
            if isinstance(required, list) and required:
                names = ", ".join(human_label(str(name)) for name in required)
                yield Label(f"Required: {names}", id="form-schema")
            yield TextArea(id="form-json")
        if self.action.get("requiresConfirmation"):
            yield Label("Type 'yes' to confirm this change")
            yield Input(id="form-confirm")
        yield Label("ctrl+s submit · esc cancel", id="form-status")
        yield Footer()

    def on_mount(self) -> None:
        if self.flag_map and (
            self.mode in ("update", "set-nominees") or (self.action.get("requiresConfirmation") and self.mode != "delete-category")
        ):
            payload = self._payload()
            for _flag, (field, _kind) in self.flag_map.items():
                if _kind in ("markdown-file", "bca-report"):
                    continue
                if _is_multiline_field(self.resource, field):
                    self.query_one(f"#field-{field}", TextArea).text = str(payload.get(field) or "")
                    continue
                widget = self.query_one(f"#field-{field}", Input)
                value = payload.get(field)
                if value is None:
                    continue
                if _kind in ("repeat-nominee", "bca-json"):
                    widget.value = json.dumps(value, ensure_ascii=False)
                elif isinstance(value, list):
                    widget.value = ", ".join(str(item) for item in value)
                else:
                    widget.value = str(value)
        elif (
            self.flag_map
            and self.resource == "blog"
            and self.mode == "set-visibility"
            and self.record
        ):
            is_public = self.record.get("is_public")
            if isinstance(is_public, bool):
                self.query_one("#field-public", Input).value = "true" if is_public else "false"
        elif not self.flag_map and self.mode == "update":
            # Generic resources edit as JSON: start from the current payload
            # so the user edits instead of retyping from memory.
            payload = self._payload()
            if payload:
                self.query_one("#form-json", TextArea).text = json.dumps(
                    payload, indent=2, default=str
                )

        elif not self.flag_map and self.action.get("requiresConfirmation"):
            fields = (self.action.get("inputSchema") or {}).get("required", [])
            selected = {field: self._original[field] for field in fields if field in self._original}
            if selected:
                self.query_one("#form-json", TextArea).text = json.dumps(selected, indent=2)

    # ------------------------------------------------------------------
    # Field layout

    def _payload(self) -> dict[str, Any]:
        if not self.record:
            return {}
        if isinstance(self.record.get("payload"), dict):
            return dict(self.record["payload"])
        return dict(self.record)

    def _unchanged(self, field: str, kind: str, text: str) -> bool:
        """True when the field matches the record's current value."""
        original = self._original.get(field)
        if kind in ("repeat-string", "repeat-nonneg-int"):
            if original is None:
                return False
            joined = (
                ", ".join(str(item) for item in original)
                if isinstance(original, list)
                else str(original)
            )
            return text == joined
        if original is None:
            return False
        if kind == "number":
            try:
                return parse_decimal_amount(text) == float(original)
            except (ValueError, TypeError, LocalCliError):
                return False
        if kind == "nonneg-number":
            try:
                return parse_nonneg_number(text) == float(original)
            except (ValueError, TypeError, LocalCliError):
                return False
        if kind == "pos-int":
            try:
                return parse_pos_int(text) == int(original)
            except (ValueError, TypeError, LocalCliError):
                return False
        if kind == "nonneg-int":
            try:
                return parse_nonneg_int(text) == int(original)
            except (ValueError, TypeError, LocalCliError):
                return False
        if kind == "boolean":
            try:
                return parse_bool_flag(text) is bool(original)
            except LocalCliError:
                return False
        return text == str(original)

    # ------------------------------------------------------------------
    # Submission

    def action_cancel(self) -> None:
        self.app.pop_screen()

    def action_review_latest(self) -> None:
        """Inspect the latest record without discarding this form's local edits."""
        if self.resource != "blog" or not self._has_conflict or not self.record:
            return
        from .detail import DetailScreen

        screen = DetailScreen(self.resource, self.entry, self.record)
        self.app.push_screen(screen)
        screen.call_after_refresh(screen.reload)

    def action_submit(self) -> None:
        error_label = self.query_one("#form-error", Label)
        try:
            body = self._build_body()
            if self.action.get("requiresConfirmation"):
                if self.query_one("#form-confirm", Input).value.strip().lower() != "yes":
                    raise LocalFormError("Type 'yes' to confirm this change.")
                body["confirmed"] = True
        except (ValueError, LocalFormError, LocalCliError) as error:
            error_label.update(str(error))
            return
        error_label.update("")
        self._submit(body)

    def _build_body(self) -> dict[str, Any]:
        body: dict[str, Any] = {}
        needs_version = self.action.get("requiresVersion") or self.version
        if self.record and (self.mode in ("update", "delete") or needs_version):
            record_id = str(self.record.get("id") or "")
            if record_id:
                body["id"] = record_id
            if needs_version:
                if not self.version:
                    raise LocalFormError("This record has no observed version; re-open it first.")
                body["version"] = self.version
        if self.report and self.mode != "destinations":
            policy_id = self.query_one("#report-policy", Input).value.strip()
            if policy_id:
                body["id"] = policy_id
        input_obj = self._build_input()
        if input_obj is not None:
            body["input"] = input_obj
        return body

    def _build_input(self) -> dict[str, Any] | None:
        if self.flag_map is not None:
            values: dict[str, Any] = {}
            for _flag, (field, kind) in self.flag_map.items():
                if kind == "markdown-file":
                    continue
                if _is_multiline_field(self.resource, field):
                    text = self.query_one(f"#field-{field}", TextArea).text
                else:
                    widget = self.query_one(f"#field-{field}", Input)
                    text = widget.value.strip()
                if not text:
                    if (
                        self.resource == "insurance" and self.mode == "update"
                        and kind == "string" and self._original.get(field)
                    ):
                        values[field] = ""
                    if self.resource == "reminders" and self.mode == "update" and self._original.get(field):
                        if field in ("alert_offsets_minutes", "repeat_alert_minutes"):
                            values[field] = None
                        elif field == "notes":
                            values[field] = ""
                        elif field == "channel_ids":
                            raise LocalFormError("Use JSON input to explicitly restore all permitted channels.")
                    if (
                        self.resource == "notes"
                        and self.mode == "update"
                        and field == "body"
                        and self._original.get(field)
                    ):
                        values[field] = ""
                    if (
                        self.resource == "blog"
                        and self.mode == "update"
                        and field in ("excerpt", "cover_image_alt")
                        and self._original.get(field)
                    ):
                        values[field] = ""
                    if (
                        self.resource == "journal"
                        and self.mode == "update"
                        and self._original.get(field)
                    ):
                        if field in ("title", "place"):
                            values[field] = ""
                        elif field == "mood":
                            values[field] = None
                    continue
                if self.resource == "fitness.bca":
                    value = parse_bca_field(field, kind, text)
                    if self.mode != "update" or value != self._original.get(field):
                        values[field] = value
                    continue
                if self.mode == "update" and self._unchanged(field, kind, text):
                    # Optimistic editing: only send what the user changed.
                    continue
                if kind == "repeat-nominee":
                    nominees = json.loads(text)
                    if not isinstance(nominees, list):
                        raise LocalFormError("Enter nominees as a JSON array.")
                    if self.mode != "update" or nominees != self._original.get(field):
                        values[field] = nominees
                elif kind == "repeat-string":
                    values[field] = [part.strip() for part in text.split(",") if part.strip()]
                elif kind == "repeat-nonneg-int":
                    values[field] = [parse_nonneg_int(part.strip()) for part in text.split(",")]
                elif kind == "number":
                    values[field] = parse_decimal_amount(text)
                elif kind == "nonneg-number":
                    values[field] = parse_nonneg_number(text)
                elif kind == "pos-int":
                    values[field] = parse_pos_int(text)
                elif kind == "nonneg-int":
                    values[field] = parse_nonneg_int(text)
                elif kind == "boolean":
                    values[field] = parse_bool_flag(text)
                else:
                    values[field] = text
            if self.mode == "update" and not values:
                raise LocalFormError("No changes — nothing to update.")
            if not values and isinstance(self.action.get("inputSchema"), dict):
                required = self.action["inputSchema"].get("required")
                if isinstance(required, list) and required:
                    raise LocalFormError(
                        "Required: " + ", ".join(human_label(str(f)) for f in required)
                    )
            return values or None
        raw = self.query_one("#form-json", TextArea).text.strip()
        if not raw:
            if self.action.get("inputSchema"):
                raise LocalFormError("Enter a JSON object for the input.")
            return None
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError as error:
            raise LocalFormError(f"Invalid JSON: {error}") from error
        if not isinstance(parsed, dict):
            raise LocalFormError("Input must be a JSON object.")
        if self.version:
            # A stale `version` inside the input mirrors the CLI behavior:
            # pop it and send it as the body version.
            parsed.pop("version", None)
        return parsed

    @work(thread=True, group="form", exclusive=True)
    def _submit(self, body: dict[str, Any]) -> None:
        try:
            if self.mode in ("create", "update", "delete"):
                envelope = mutate(self.app.ctx, self.resource, self.mode, body)
            else:
                from ... import insurance_files

                destination = None
                if self.resource == "insurance":
                    destination = insurance_files.prepare(self.mode, body.get("input", {}), typed=True)

                def submit(request_body):
                    return run_action(
                        self.app.ctx,
                        self.resource,
                        self.mode,
                        str(self.action.get("method", "POST")),
                        request_body or None,
                    )

                if self.resource == "insurance" and self.mode == "upload-document":
                    envelope = insurance_files.send_upload(self.action, body, submit)
                else:
                    envelope = submit(body)
                if destination is not None:
                    insurance_files.save_download(envelope, destination)
        except (ServerError, TransportError, CompatibilityError) as error:
            self.app.call_from_thread(self._failed, error)
            return
        except Exception as error:
            self.app.call_from_thread(self._failed, error)
            return
        self.app.call_from_thread(self._succeeded, envelope)

    def _failed(self, error: BaseException) -> None:
        message = str(error)
        if isinstance(error, ServerError):
            message = humanize_server_error(error)
            if self.resource == "blog" and error.code == "CONFLICT" and self.record:
                self._has_conflict = True
                message += " Press Ctrl+R to review the latest record; your edits remain here."
        self.query_one("#form-error", Label).update(message)

    def _succeeded(self, envelope: dict[str, Any]) -> None:
        if self.report:
            from .insurance import InsuranceReport

            self.app.push_screen(InsuranceReport(self.action, envelope), self._next_page)
            return
        self.app.notify(f"{self.mode} succeeded.", title=self.resource, timeout=6)
        self.app.pop_screen()
        below = self.app.screen
        reload = getattr(below, "reload", None)
        if callable(reload):
            reload()

    def _next_page(self, cursor: str | None) -> None:
        if cursor:
            self.query_one("#field-cursor", Input).value = cursor
            self.action_submit()


class LocalFormError(Exception):
    """A client-side form validation failure."""


class DeleteModal(ModalScreen):
    """Destructive confirmation: type `delete`; version is carried along."""

    BINDINGS = [
        ("escape", "cancel", "Cancel"),
        ("enter", "confirm", "Confirm"),
    ]

    CSS = DELETE_CSS

    def __init__(self, resource: str, record: dict[str, Any]) -> None:
        super().__init__()
        self._resource = resource
        self._record = record

    def compose(self) -> ComposeResult:
        with Static(id="delete-box"):
            record = self._record.get("payload")
            what = (
                record.get("description") or record.get("title") or record.get("name")
                if isinstance(record, dict)
                else None
            )
            subject = (
                f" '{what}'"
                if what
                else f" {self._resource} {short_id(str(self._record.get('id', '')))}"
            )
            yield Label(
                Text(
                    f" Delete{subject}? This cannot be undone.",
                    style="bold red",
                )
            )
            yield Input(placeholder="type 'delete' to confirm", id="delete-input")
            yield Label("enter confirm · esc cancel", id="delete-hint")

    def on_input_submitted(self, event: Input.Submitted) -> None:
        # The Input consumes Enter itself, so the submit event is the path.
        if event.input.id == "delete-input":
            self.action_confirm()

    def action_confirm(self) -> None:
        answer = self.query_one("#delete-input", Input).value.strip().lower()
        if answer != "delete":
            self.app.notify(
                "Type 'delete' to confirm. Nothing was changed.",
                severity="warning",
                timeout=6,
            )
            return
        self.dismiss(True)

    def action_cancel(self) -> None:
        self.dismiss(None)
