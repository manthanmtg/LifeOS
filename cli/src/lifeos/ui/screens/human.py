"""Human presentation helpers shared by the TUI screens.

Catalog identifiers (`payload.date`, `monthly_budget`, ISO timestamps, raw
booleans) are for machines. These helpers turn them into the labels, dates
and one-line previews the interactive screens show. Classic output
(``--format json``) is untouched — presentation only, never a second
grammar.
"""

from __future__ import annotations

import json
from datetime import datetime
from typing import Any

_DATE_FORMATS = (
    "%Y-%m-%dT%H:%M:%S.%fZ",
    "%Y-%m-%dT%H:%M:%SZ",
    "%Y-%m-%dT%H:%M:%S",
    "%Y-%m-%d",
)


def human_date(value: Any) -> str:
    """`2026-12-05` → `5 Dec 2026`; ISO timestamps add `HH:MM` unless midnight.

    Anything unparseable passes through verbatim; empty values read `No date`.
    """
    text = str(value or "").strip()
    parsed: datetime | None = None
    for fmt in _DATE_FORMATS:
        try:
            parsed = datetime.strptime(text, fmt)
            break
        except ValueError:
            continue
    if parsed is None:
        return text or "No date"
    day = parsed.strftime("%d %b %Y").lstrip("0")
    if (parsed.hour, parsed.minute) == (0, 0):
        return day
    return f"{day}, {parsed.strftime('%H:%M')}"


def human_label(column: str) -> str:
    """`payload.category` → `Category`; `monthStartDay` → `Monthstartday`.

    Takes the last segment of a dotted catalog path, humanizes underscores.
    """
    tail = column.split(".")[-1]
    return tail.replace("_", " ").capitalize()


def human_value(key: str, value: Any) -> str:
    """One detail-table value as display text: dates humanized, booleans
    as Yes/No, everything else stringified."""
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if key in ("created_at", "updated_at", "date") or key.endswith("_at"):
        return human_date(value)
    return str(value)


_TITLE_KEYS = ("title", "name", "description", "summary", "headline")


def payload_preview(payload: dict[str, Any]) -> str:
    """One-line human preview of a content payload for a table cell.

    Prefers a human title field; otherwise joins up to three scalar
    `Label: value` pairs. Never emits raw JSON in a cell.
    """
    for key in _TITLE_KEYS:
        value = payload.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    parts: list[str] = []
    for key, value in payload.items():
        if isinstance(value, bool):
            parts.append(f"{human_label(key)}: {'Yes' if value else 'No'}")
        elif isinstance(value, (str, int, float)) and value != "":
            parts.append(f"{human_label(key)}: {value}")
        if len(parts) == 3:
            break
    return " · ".join(parts) if parts else "—"


def detail_rows(record: dict[str, Any]) -> list[tuple[str, Any]]:
    """Flatten a record for the detail table: `payload` dicts become one
    row per field (`payload.title`), empty values are skipped, and nested
    structures stay as JSON."""
    rows: list[tuple[str, Any]] = []
    for key, value in record.items():
        if value in (None, ""):
            continue
        if key == "payload" and isinstance(value, dict):
            for payload_key, payload_value in value.items():
                if payload_value in (None, ""):
                    continue
                if isinstance(payload_value, (dict, list)):
                    payload_value = json.dumps(payload_value, default=str)
                rows.append((f"payload.{payload_key}", payload_value))
            continue
        if isinstance(value, (dict, list)):
            value = json.dumps(value, default=str)
        rows.append((key, value))
    return rows
