"""Human presentation helpers shared by the TUI screens.

Catalog identifiers (`payload.date`, `monthly_budget`, ISO timestamps, raw
booleans) are for machines. These helpers turn them into the labels, dates
and one-line previews the interactive screens show. Classic output
(``--format json``) is untouched — presentation only, never a second
grammar.
"""

from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any

_DATE_FORMATS = (
    "%Y-%m-%dT%H:%M:%S.%fZ",
    "%Y-%m-%dT%H:%M:%SZ",
    "%Y-%m-%dT%H:%M:%S",
    "%Y-%m-%d",
)

_BASE64_RE = re.compile(r"^[A-Za-z0-9+/=\s]+$")

# Machine-only record fields that never help an end user in a table.
MACHINE_KEYS = {"version", "module_type", "recurring_source_id"}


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
        try:
            parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            parsed = None
    if parsed is None:
        return text or "No date"
    day = parsed.strftime("%d %b %Y").lstrip("0")
    if (parsed.hour, parsed.minute) == (0, 0):
        return day
    return f"{day}, {parsed.strftime('%H:%M')}"


def human_label(column: str) -> str:
    """`payload.category` → `Category`; `monthlyBudget` → `Monthly budget`;
    `crop-history` → `Crop history`."""
    tail = column.split(".")[-1]
    spaced = re.sub(r"(?<!^)(?=[A-Z])", " ", tail).replace("_", " ").replace("-", " ")
    return spaced.capitalize()


def human_resource_label(resource: str) -> str:
    """`rain-tracker` → `Rain tracker`; `rain-tracker.entries` → `Rain tracker / Entries`."""
    parts = [human_label(part) for part in resource.split(".") if part]
    return " / ".join(parts) if parts else resource


def human_value(key: str, value: Any) -> str:
    """One detail-table value as display text: dates humanized, booleans
    as Yes/No, everything else stringified."""
    if isinstance(value, bool):
        return "Yes" if value else "No"
    tail = key.split(".")[-1].lower()
    if tail.startswith("date") or tail.endswith(("_date", "_at")):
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


def _embedded_text(value: str) -> str | None:
    """Detect embedded binary data (data URIs / base64 blobs) and summarize
    them instead of dumping megabytes of base64 into a table cell."""
    text = value.strip()
    if not text:
        return None
    if text.startswith("data:"):
        separator = text.find(",")
        b64 = text[separator + 1 :] if separator != -1 else ""
    elif len(text) > 200 and len(text) % 4 == 0 and _BASE64_RE.fullmatch(text):
        b64 = text
    else:
        return None
    kb = len(b64) * 3 / 4 / 1024
    return f"(embedded file, {kb:,.1f} KB)"


def _entry_summary(item: dict[str, Any]) -> str:
    """One human line for a nested payload object (a vaccination, a visit,
    a lab result): name/title first, then the labeled scalar fields with
    humanized dates. Ids and blobs never appear."""
    parts: list[str] = []
    for key in ("name", "title", "description", "summary", "type"):
        value = item.get(key)
        if isinstance(value, str) and value.strip():
            parts.append(value.strip())
            break
    for key, value in item.items():
        if key in ("name", "title", "description", "summary", "type", "id"):
            continue
        if isinstance(value, bool):
            parts.append(f"{human_label(key)}: {'Yes' if value else 'No'}")
        elif isinstance(value, str) and (
            key.lower().startswith("date") or key.lower().endswith("_date")
        ):
            parts.append(human_date(value))
        elif isinstance(value, (str, int, float)) and str(value).strip():
            text = str(value)
            if _embedded_text(text) is None and len(text) < 60:
                parts.append(f"{human_label(key)}: {text}")
    return " · ".join(parts) or "—"


def field_rows(key: str, value: Any) -> list[tuple[str, str]]:
    """Display-ready rows for one record field: embedded data summarized,
    empty values dropped, nested dicts flattened with dotted keys, lists of
    objects expanded into numbered human lines, scalars humanized."""
    if value in (None, ""):
        return []
    if isinstance(value, dict):
        data = value.get("data")
        if isinstance(data, str) and (embedded := _embedded_text(data)):
            return [(key, embedded)]
        rows: list[tuple[str, str]] = []
        for sub_key, sub_value in value.items():
            rows.extend(field_rows(f"{key}.{sub_key}", sub_value))
        return rows
    if isinstance(value, list):
        if not value:
            return []
        if all(isinstance(item, dict) for item in value):
            return [
                (f"{key}_{index}", _entry_summary(item))
                for index, item in enumerate(value, 1)
            ]
        return [(key, ", ".join(_scalar_text(item) for item in value))]
    if isinstance(value, str) and (embedded := _embedded_text(value)):
        return [(key, embedded)]
    return [(key, human_value(key, value))]


def _scalar_text(value: Any) -> str:
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if isinstance(value, (str, int, float)):
        return str(value)
    return json.dumps(value, default=str)


def humanize_server_error(error: Any) -> str:
    """A server error as a user would want to read it: message and hint in
    human vocabulary, `{field, message}` validation details rendered as
    lines — never raw JSON — with the raw code kept as a dim tail for bug
    reports."""
    code = getattr(error, "code", "")
    message = getattr(error, "message", None) or str(error)
    lines = [message]
    hint = getattr(error, "hint", None)
    if hint:
        lines.append(str(hint))
    details = getattr(error, "details", None)
    field_lines = _field_lines(details)
    if field_lines:
        lines.extend(field_lines[:8])
    text = "\n".join(lines)
    if code:
        text = f"{text}\n(server code: {code})"
    return text


def _field_lines(details: Any) -> list[str]:
    """`{field, message|problem}` validation details — list or single dict —
    as `field: message` lines. Fields keep their raw names so they map back
    to the form the user was filling in."""
    items: list[Any] = (
        details
        if isinstance(details, list)
        else [details]
        if isinstance(details, dict)
        else []
    )
    out: list[str] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        message = item.get("message") or item.get("problem")
        if not message:
            continue
        field = str(item.get("field") or item.get("path") or "")
        out.append(f"{field}: {message}" if field else str(message))
    return out


def detail_rows(record: dict[str, Any]) -> list[tuple[str, str]]:
    """Display-ready ``(label key, text)`` rows for the detail table:
    `payload` dicts flatten to one row per field (`payload.title`), embedded
    files and lists render as human summaries, empty values and
    machine-only fields are skipped — never a raw JSON blob."""
    rows: list[tuple[str, str]] = []
    for key, value in record.items():
        if key in MACHINE_KEYS:
            continue
        if isinstance(value, dict):
            for sub_key, sub_value in value.items():
                rows.extend(field_rows(f"{key}.{sub_key}", sub_value))
            continue
        rows.extend(field_rows(key, value))
    return rows
