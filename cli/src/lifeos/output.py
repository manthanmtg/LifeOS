"""Output rendering: human tables and machine JSON.

- Tables render for interactive humans; JSON is used when piped or when
  ``--format json`` is selected.
- JSON success goes to stdout; the JSON error envelope goes to stderr with
  empty stdout.
- Prompts, progress and diagnostics always go to stderr; no colour or
  progress in machine mode.
- Unknown server fields are tolerated; a missing required field or an
  incompatible major version exits 8.
- An empty list is a success. ``meta.nextCursor`` is shown as a table
  footer; machine callers read it directly.
"""

from __future__ import annotations

import json
import sys
from typing import Any

from .errors import CompatibilityError

CONTROL_CHARS = dict.fromkeys(range(0x20), "\u2401")
CONTROL_CHARS[0x7F] = "\u2400"


def escape_text(value: str) -> str:
    """Escape terminal control characters in remote content and errors."""
    return value.translate(CONTROL_CHARS)


def is_machine_output(format_hint: str | None) -> bool:
    if format_hint == "json":
        return True
    if format_hint == "table":
        # An explicit --format table always renders a table, even piped.
        return False
    return not sys.stdout.isatty()


def emit_json_success(payload: Any) -> None:
    json.dump(payload, sys.stdout, indent=2, default=str)
    sys.stdout.write("\n")


def emit_json_error(envelope: dict[str, Any]) -> None:
    json.dump(envelope, sys.stderr, indent=2, default=str)
    sys.stderr.write("\n")


def spinner(message: str):
    """A Rich spinner on stderr while a network call runs.

    A no-op context manager when stderr is not a terminal; machine mode
    and pipes are never touched.
    """
    from . import render

    return render.spinner(message)


def render_table(
    rows: list[dict[str, Any]],
    columns: list[str],
    footer: str | None = None,
    stream=None,
    resource: str | None = None,
) -> None:
    stream = stream or sys.stdout
    if _rich_enabled(stream):
        # Rich path (interactive terminals only): same pre-computed cells,
        # themed presentation.
        from . import render

        render.rich_table(
            [_row_cells(row, columns) for row in rows],
            columns,
            footer,
            stream=stream,
            resource=resource,
        )
        return
    _render_table_plain(rows, columns, footer, stream)


def _rich_enabled(stream) -> bool:
    try:
        import rich  # noqa: F401

        from . import render

        return render.wants_rich(stream)
    except ImportError:  # pragma: no cover - rich is a hard dependency
        return False


def _row_cells(row: dict[str, Any], columns: list[str]) -> list[str]:
    return [cell_text(row, column) for column in columns]


def cell_text(row: dict[str, Any], column: str) -> str:
    """One table cell as display text (shared by plain and Rich output
    and the TUI tables, so all surfaces show identical content)."""
    value: Any = row
    if "." in column:
        # Dotted columns walk into nested dicts (payload.date,
        # settings.monthlyBudget, …).
        for part in column.split("."):
            value = value.get(part) if isinstance(value, dict) else None
            if value is None:
                break
    else:
        value = row.get(column)
        if value is None and isinstance(row.get("payload"), dict):
            # Bare column names fall back to the record payload so
            # older catalogs without dotted paths still render.
            value = row["payload"].get(column)
    if isinstance(value, (dict, list)):
        value = json.dumps(value)
    text = escape_text("" if value is None else str(value))
    if len(text) > 40:
        text = text[:37] + "..."
    return text


def _render_table_plain(
    rows: list[dict[str, Any]],
    columns: list[str],
    footer: str | None,
    stream,
) -> None:
    if not rows:
        stream.write("(no results)\n")
        if footer:
            stream.write(footer + "\n")
        return

    cells = [_row_cells(row, columns) for row in rows]

    widths = [len(c) for c in columns]
    for line in cells:
        for index, text in enumerate(line):
            widths[index] = max(widths[index], len(text))

    def rule() -> str:
        return "+" + "+".join("-" * (w + 2) for w in widths) + "+"

    def fmt(line: list[str]) -> str:
        return "|" + "|".join(f" {t.ljust(w)} " for t, w in zip(line, widths, strict=True)) + "|"

    stream.write(rule() + "\n")
    stream.write(fmt(columns) + "\n")
    stream.write(rule() + "\n")
    for line in cells:
        stream.write(fmt(line) + "\n")
    stream.write(rule() + "\n")
    if footer:
        stream.write(footer + "\n")


def require_envelope_success(envelope: dict[str, Any]) -> None:
    """Fail with exit 8 when a required envelope field is missing."""
    if not isinstance(envelope.get("meta"), dict):
        raise CompatibilityError(
            "The server envelope is missing the meta section.",
            hint="Upgrade the LifeOS server to a CLI-API-compatible version.",
        )
    api_version = envelope["meta"].get("apiVersion")
    if api_version != 1:
        raise CompatibilityError(
            f"The server speaks CLI API version {api_version!r}; "
            "this client understands major version 1.",
        )


def print_list_result(
    envelope: dict[str, Any],
    columns: list[str],
    format_hint: str | None,
    resource: str | None = None,
) -> None:
    require_envelope_success(envelope)
    if is_machine_output(format_hint):
        emit_json_success(envelope)
        return
    data = envelope.get("data")
    rows = data if isinstance(data, list) else []
    next_cursor = (envelope.get("meta") or {}).get("nextCursor")
    footer = None
    if next_cursor:
        footer = f"next page: --cursor {next_cursor}"
    render_table(rows, columns, footer, resource=resource)


def print_record_result(
    envelope: dict[str, Any],
    format_hint: str | None,
) -> None:
    require_envelope_success(envelope)
    if is_machine_output(format_hint):
        emit_json_success(envelope)
        return
    data = envelope.get("data")
    if isinstance(data, list):
        render_table(data, ["id"])
        return
    if not isinstance(data, dict):
        sys.stdout.write(f"{json.dumps(data, default=str)}\n")
        return

    from . import render

    if render.wants_rich():
        render.rich_record(data)
        return
    _print_record_plain(data)


def _print_record_plain(data: dict[str, Any]) -> None:
    # Render every scalar top-level field as a column so records without
    # id/version (defaults, summary, settings-get) still show real values;
    # nested dicts and lists become labeled sections underneath.
    scalar_columns = [
        key for key, value in data.items() if not isinstance(value, (dict, list))
    ]
    render_table([data], scalar_columns or ["id"])
    for key, value in data.items():
        if isinstance(value, dict):
            sys.stdout.write(f"\n{key}:\n")
            for nested_key, nested_value in value.items():
                if (
                    key == "payload"
                    and nested_key == "attachment"
                    and isinstance(nested_value, dict)
                    and {"filename", "content_type", "data"} <= nested_value.keys()
                ):
                    nested_value = {k: v for k, v in nested_value.items() if k != "data"}
                text = (
                    json.dumps(nested_value, default=str)
                    if isinstance(nested_value, (dict, list))
                    else escape_text(str(nested_value))
                )
                sys.stdout.write(f"  {key}.{nested_key}: {text}\n")
        elif isinstance(value, list):
            sys.stdout.write(f"\n{key}:\n")
            for item in value:
                text = (
                    json.dumps(item, default=str)
                    if isinstance(item, dict)
                    else escape_text(str(item))
                )
                sys.stdout.write(f"  - {text}\n")
