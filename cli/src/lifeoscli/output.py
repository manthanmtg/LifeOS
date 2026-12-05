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
    return not sys.stdout.isatty()


def emit_json_success(payload: Any) -> None:
    json.dump(payload, sys.stdout, indent=2, default=str)
    sys.stdout.write("\n")


def emit_json_error(envelope: dict[str, Any]) -> None:
    json.dump(envelope, sys.stderr, indent=2, default=str)
    sys.stderr.write("\n")


def render_table(
    rows: list[dict[str, Any]],
    columns: list[str],
    footer: str | None = None,
    stream=None,
) -> None:
    stream = stream or sys.stdout
    if not rows:
        stream.write("(no results)\n")
        if footer:
            stream.write(footer + "\n")
        return

    def cell(row: dict[str, Any], column: str) -> str:
        if column.startswith("payload."):
            value = row.get("payload") or {}
            key = column.split(".", 1)[1]
            value = value.get(key) if isinstance(value, dict) else None
        else:
            value = row.get(column)
        if isinstance(value, (dict, list)):
            value = json.dumps(value)
        text = escape_text("" if value is None else str(value))
        if len(text) > 40:
            text = text[:37] + "..."
        return text

    widths = [len(c) for c in columns]
    cells = []
    for row in rows:
        line = [cell(row, c) for c in columns]
        cells.append(line)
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
    render_table(rows, columns, footer)


def print_record_result(
    envelope: dict[str, Any],
    format_hint: str | None,
) -> None:
    require_envelope_success(envelope)
    if is_machine_output(format_hint):
        emit_json_success(envelope)
        return
    data = envelope.get("data")
    if isinstance(data, dict):
        columns = [
            key for key in ("id", "version", "updated_at", "created_at") if key in data
        ]
        render_table([data], columns or ["id"])
        payload = data.get("payload")
        if isinstance(payload, dict) and payload:
            sys.stdout.write("\npayload:\n")
            for key, value in payload.items():
                text = json.dumps(value) if isinstance(value, (dict, list)) else str(value)
                sys.stdout.write(f"  {key}: {escape_text(text)}\n")
    elif isinstance(data, list):
        render_table(data, ["id"])
    else:
        sys.stdout.write(f"{json.dumps(data, default=str)}\n")
