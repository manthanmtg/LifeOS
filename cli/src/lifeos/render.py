"""Rich rendering for the classic command surface.

Rich is engaged only when the target stream is a real terminal; piped
output keeps today's byte-identical plain text (golden tests enforce
this) and ``--format json`` never passes through this module.

Status words are colored from one style map and always keep their text
label, so meaning never depends on color alone.
"""

from __future__ import annotations

import contextlib
import re
import sys
from collections.abc import Iterator
from typing import IO, Any

from rich import box
from rich.console import Console
from rich.json import JSON
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

from .ui.screens.human import (
    _embedded_text,
    _is_numeric_text,
    detail_field_label,
    detail_rows,
    format_paise,
    human_date,
    human_enum,
    is_dateish_key,
    record_hero,
    rich_cell,
    table_header_label,
)
from .ui.theme import DOMAIN_STATUS_STYLE, MOOD_STYLE, PRIORITY_STYLE

STATUS_STYLE: dict[str, str] = {
    "available": "bold green",
    "allowed": "bold green",
    "planned": "bold yellow",
    "ineligible": "bold red",
    "disabled": "bold red",
    "blocked": "bold red",
}

FOOTER_STYLE = "dim"
HEADER_STYLE = "bold cyan"

_ISO_TS_RE = re.compile(r"^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}|$)")


def wants_rich(stream: IO[str] | None = None) -> bool:
    """True when the stream is an interactive terminal."""
    stream = stream if stream is not None else sys.stdout
    try:
        return bool(stream.isatty())
    except (AttributeError, ValueError):
        return False


def _console(stream: IO[str] | None = None) -> Console:
    return Console(file=stream or sys.stdout, highlight=False, emoji=False)


def style_for_status(value: str | None) -> str:
    return STATUS_STYLE.get((value or "").strip().lower(), "")


def _rich_table_cell(
    column: str, value: str, *, resource: str | None = None
) -> Text:
    """Format one terminal table cell with Rich styling and readable dates/booleans."""
    tail = column.split(".")[-1].lower()
    cleaned = value.strip()
    if not cleaned:
        return Text("—", style="dim")

    if tail == "status" or tail == "effective_status":
        style = style_for_status(cleaned) or DOMAIN_STATUS_STYLE.get(cleaned.lower(), "")
        return Text(cleaned, style=style)

    if tail == "ownership_status":
        style = DOMAIN_STATUS_STYLE.get(cleaned.lower(), "")
        return Text(human_enum(cleaned), style=style)

    if tail == "priority":
        return Text(cleaned, style=PRIORITY_STYLE.get(cleaned.lower(), ""))

    if tail == "activity":
        return Text(human_enum(cleaned), style="cyan")

    if tail == "kind":
        return Text(cleaned, style="cyan")

    if tail == "mood":
        return Text(cleaned, style=MOOD_STYLE.get(cleaned.lower(), ""))

    if tail == "starred" and cleaned in ("True", "False"):
        return Text("★ Yes", style="yellow") if cleaned == "True" else Text("No", style="dim")

    if tail == "frequency":
        return Text(human_enum(cleaned), style="cyan")

    if tail == "number_format":
        return Text(human_enum(cleaned), style="cyan")

    if tail == "estimated_reading_time" and cleaned.isdigit():
        return Text(f"{cleaned} min", style="cyan")

    if tail == "duration_minutes" and _is_numeric_text(cleaned):
        return Text(f"{cleaned} min", style="cyan")

    if tail == "distance_km" and _is_numeric_text(cleaned):
        return Text(f"{cleaned} km", style="cyan")

    if tail == "weight_kg" and _is_numeric_text(cleaned):
        return Text(f"{cleaned} kg", style="bold")

    if tail == "skeletal_muscle_mass_kg" and _is_numeric_text(cleaned):
        return Text(f"{cleaned} kg", style="cyan")

    if tail == "body_fat_percent" and _is_numeric_text(cleaned):
        return Text(f"{cleaned}%", style="cyan")

    if resource == "lending" and tail == "principal" and _is_numeric_text(cleaned):
        formatted = format_paise(cleaned)
        if formatted is not None:
            return Text(formatted, style="cyan")

    if tail == "rating" and cleaned.isdigit():
        score = int(cleaned)
        if resource == "binge" or 6 <= score <= 10:
            return Text(f"★ {score}/10", style="yellow")
        if 1 <= score <= 5:
            return Text("★" * score + "☆" * (5 - score), style="yellow")

    if tail == "is_public" and cleaned in ("True", "False"):
        return Text("Public", style="green") if cleaned == "True" else Text("Private", style="dim")

    if tail == "archived" and cleaned in ("True", "False"):
        return Text("Yes", style="yellow") if cleaned == "True" else Text("No", style="dim")

    if cleaned in ("True", "False") and (
        tail.startswith("is_")
        or tail
        in {
            "completed",
            "promoted_to_portfolio",
            "rewatched",
            "pinned",
            "dashboard",
            "synced",
        }
    ):
        return Text("Yes", style="green") if cleaned == "True" else Text("No", style="dim")

    if is_dateish_key(tail) and _ISO_TS_RE.match(cleaned):
        return Text(human_date(cleaned), style="dim")

    if tail in {"title", "name", "crop_id"}:
        return Text(cleaned, style="bold")

    return Text(value)


def rich_table(
    rows: list[list[str]],
    columns: list[str],
    footer: str | None = None,
    title: str | None = None,
    stream: IO[str] | None = None,
    resource: str | None = None,
) -> None:
    """Render a computed cell grid as a themed Rich table.

    ``rows`` are pre-escaped, pre-truncated strings computed by
    ``output.render_table`` so tty and piped modes always show the same
    content.
    """
    console = _console(stream)
    if not rows:
        console.print(Text("(no results)", style=FOOTER_STYLE))
        if footer:
            console.print(Text(footer, style=FOOTER_STYLE))
        return

    table = Table(
        box=box.ROUNDED,
        border_style="dim",
        title=title,
        header_style=HEADER_STYLE,
        pad_edge=True,
        expand=False,
    )
    for column in columns:
        table.add_column(table_header_label(column))
    for line in rows:
        cells = [
            _rich_table_cell(columns[i], value, resource=resource)
            for i, value in enumerate(line)
        ]
        table.add_row(*cells)
    console.print(table)
    if footer:
        console.print(Text(footer, style=FOOTER_STYLE))


def _raw_field_value(record: dict[str, Any], key: str) -> Any:
    current: Any = record
    for part in key.split("."):
        if isinstance(current, dict):
            current = current.get(part)
        else:
            return None
    return current


def rich_record(data: dict[str, Any], stream: IO[str] | None = None) -> None:
    """Render one record cleanly for humans: LifeOS records flatten ``payload``
    with a Rich hero panel (never dumping raw ``payload`` JSON); non-record
    responses (settings/summaries) render scalars and nested sections."""
    console = _console(stream)
    if isinstance(data.get("payload"), dict):
        module_type = data.get("module_type")
        resource = (
            "binge"
            if module_type == "binge_item"
            else "lending"
            if module_type == "lending_loan"
            else None
        )
        hero_resource = resource if resource == "lending" else str(module_type or "Record")
        console.print(
            Panel(
                record_hero(hero_resource, data),
                box=box.ROUNDED,
                border_style="cyan",
            )
        )
        rows = [
            (key, value)
            for key, value in detail_rows(data)
            if key not in {"id", "is_public", "created_at", "updated_at"}
        ]
        if rows:
            table = Table(
                box=box.ROUNDED,
                border_style="dim",
                pad_edge=True,
                show_header=False,
            )
            table.add_column("Field", style="bold cyan", ratio=1)
            table.add_column("Value", ratio=3)
            for key, value in rows:
                raw = _raw_field_value(data, key)
                table.add_row(
                    detail_field_label(key, table=True),
                    rich_cell(key, raw, value, resource=resource),
                )
            console.print(table)
        meta_parts: list[str] = []
        if data.get("id"):
            meta_parts.append(f"ID: {data['id']}")
        if data.get("version"):
            meta_parts.append(f"Version: {data['version']}")
        if meta_parts:
            console.print(Text("  ·  ".join(meta_parts), style=FOOTER_STYLE))
        return

    scalars = {key: value for key, value in data.items() if not isinstance(value, (dict, list))}
    if scalars:
        table = Table(
            box=box.ROUNDED,
            border_style="dim",
            header_style=HEADER_STYLE,
            pad_edge=True,
            show_header=False,
        )
        table.add_column("field", style="bold cyan", ratio=1)
        table.add_column("value", ratio=3)
        is_base64_payload = str(scalars.get("encoding") or "").lower() == "base64"
        for key, value in scalars.items():
            if key == "data" and is_base64_payload and isinstance(value, str):
                size_val = scalars.get("size")
                kb = (
                    size_val / 1024
                    if isinstance(size_val, (int, float))
                    and not isinstance(size_val, bool)
                    else len(value.strip()) * 3 / 4 / 1024
                )
                text = Text(f"(embedded file, {kb:,.1f} KB)", style="dim")
            elif isinstance(value, str) and (embedded := _embedded_text(value)):
                text = Text(embedded, style="dim")
            else:
                text = Text(str(value))
                if key == "status":
                    style = style_for_status(str(value))
                    if style:
                        text = Text(str(value), style=style)
            table.add_row(key, text)
        console.print(table)
    for key, value in data.items():
        if isinstance(value, (dict, list)):
            console.print()
            console.print(Text(key, style=HEADER_STYLE))
            if value:
                console.print(JSON.from_data(value))


def rich_describe(
    entry: dict[str, Any],
    actions: list[dict[str, Any]],
    stream: IO[str] | None = None,
) -> None:
    """Render `describe` as a panel header plus one row per action."""
    console = _console(stream)
    header = Text(entry.get("name", ""), style="bold cyan")
    console.print(
        Panel(
            Text.assemble(
                header,
                Text(
                    f"  {entry.get('summary', '')}",
                    style="",
                ),
                Text(f"\nowner: {entry.get('owner')}", style=FOOTER_STYLE),
            ),
            box=box.ROUNDED,
            border_style="cyan",
        )
    )
    table = Table(
        box=box.ROUNDED,
        border_style="dim",
        header_style=HEADER_STYLE,
        pad_edge=True,
        show_lines=False,
    )
    table.add_column("Action", style="bold")
    table.add_column("State")
    table.add_column("Method")
    table.add_column("Details")
    for action in actions:
        state = action.get("state", "available")
        state_text = Text(state, style=style_for_status(state) or "")
        method = str(action.get("method", ""))
        method_style = "cyan" if method == "GET" else "yellow" if method == "POST" else ""
        method_text = Text(method, style=method_style)
        requires = []
        if action.get("requiresId"):
            requires.append("ID")
        if action.get("requiresParentId"):
            requires.append("--parent-id")
        if action.get("requiresVersion"):
            requires.append("--version")
        if action.get("requiresConfirmation"):
            requires.append("--yes when scripted")
        filters = [f.get("name", "") for f in action.get("filters") or []]
        details: list[str] = []
        if requires:
            details.append("requires: " + ", ".join(requires))
        if filters:
            details.append("filters: " + ", ".join(filters))
        if action.get("inputSchema"):
            details.append("input: JSON object (--input FILE)")
        from .commands import flag_map_for

        flag_map = flag_map_for(str(entry.get("name") or ""), str(action.get("name") or ""))
        if flag_map:
            details.append("flags: " + ", ".join(flag_map.keys()))
        if action.get("reason"):
            details.append("reason: " + str(action["reason"]))
        if action.get("uiHint"):
            details.append("ui: " + str(action["uiHint"]))
        for example in action.get("examples") or []:
            details.append("example: " + str(example.get("command")))
        table.add_row(
            str(action.get("name")),
            state_text,
            method_text,
            "\n".join(details),
        )
    console.print(table)


@contextlib.contextmanager
def spinner(message: str) -> Iterator[None]:
    """A Rich spinner on stderr while a network call runs.

    A no-op when stderr is not an interactive terminal, so scripts and
    agents never see spinner control sequences.
    """
    if not wants_rich(sys.stderr):
        yield
        return
    console = Console(stderr=True, highlight=False, emoji=False)
    with console.status(message):
        yield


def rich_blog(record: dict[str, Any], stream: IO[str] | None = None) -> None:
    """Show Blog metadata and Markdown without terminal control characters."""
    from rich.markdown import Markdown

    payload = record.get("payload") or {}

    def clean(value: Any) -> str:
        return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]", "", str(value or ""))

    console = _console(stream)
    console.print(Text(clean(payload.get("title")), style="bold"))

    meta = Text()
    parts: list[tuple[str, str]] = []
    status = clean(payload.get("status"))
    if status:
        parts.append((status, DOMAIN_STATUS_STYLE.get(status.lower(), "dim")))
    parts.append(("Public", "green") if record.get("is_public") else ("Private", "dim"))
    slug = clean(payload.get("slug"))
    if slug:
        parts.append((slug, "dim"))
    published_at = clean(payload.get("published_at"))
    if published_at:
        parts.append((f"Published {human_date(published_at)}", "dim"))
    reading_time = payload.get("estimated_reading_time")
    if isinstance(reading_time, int) and not isinstance(reading_time, bool):
        parts.append((f"{reading_time} min read", "cyan"))
    tags = ", ".join(clean(tag) for tag in payload.get("tags", []) if clean(tag))
    if tags:
        parts.append((tags, "dim"))
    for idx, (label, style) in enumerate(parts):
        if idx:
            meta.append(" · ", style="dim")
        meta.append(label, style=style)
    if meta.plain:
        console.print(meta)

    excerpt = clean(payload.get("excerpt"))
    if excerpt:
        console.print(Text(excerpt, style="dim italic"))
    console.print(Markdown(clean(payload.get("content"))))
