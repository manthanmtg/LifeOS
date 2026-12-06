"""Rich rendering for the classic command surface.

Rich is engaged only when the target stream is a real terminal; piped
output keeps today's byte-identical plain text (golden tests enforce
this) and ``--format json`` never passes through this module.

Status words are colored from one style map and always keep their text
label, so meaning never depends on color alone.
"""

from __future__ import annotations

import contextlib
import sys
from collections.abc import Iterator
from typing import IO, Any

from rich import box
from rich.console import Console
from rich.json import JSON
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

STATUS_STYLE: dict[str, str] = {
    "available": "bold green",
    "allowed": "bold green",
    "planned": "bold yellow",
    "ineligible": "bold red",
    "disabled": "bold red",
    "blocked": "bold red",
}

FOOTER_STYLE = "dim"
HEADER_STYLE = "bold"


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


def rich_table(
    rows: list[list[str]],
    columns: list[str],
    footer: str | None = None,
    title: str | None = None,
    stream: IO[str] | None = None,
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
        box=box.SIMPLE_HEAD,
        title=title,
        header_style=HEADER_STYLE,
        pad_edge=False,
        expand=False,
    )
    for column in columns:
        table.add_column(column)
    for line in rows:
        cells: list[Text] = []
        for index, value in enumerate(line):
            text = Text(value)
            if columns[index].split(".")[-1] == "status":
                style = style_for_status(value)
                if style:
                    text = Text(value, style=style)
            cells.append(text)
        table.add_row(*cells)
    console.print(table)
    if footer:
        console.print(Text(footer, style=FOOTER_STYLE))


def rich_record(data: dict[str, Any], stream: IO[str] | None = None) -> None:
    """Render one record: scalars as a field/value table, nested sections
    underneath with JSON syntax highlighting for structured values."""
    console = _console(stream)
    scalars = {
        key: value for key, value in data.items() if not isinstance(value, (dict, list))
    }
    if scalars:
        table = Table(
            box=box.SIMPLE_HEAD,
            header_style=HEADER_STYLE,
            pad_edge=False,
            show_header=False,
        )
        table.add_column("field", style=HEADER_STYLE, ratio=1)
        table.add_column("value", ratio=3)
        for key, value in scalars.items():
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
    header = Text(entry.get("name", ""), style="bold")
    console.print(
        Panel(
            Text.assemble(
                header,
                Text(
                    f"  {entry.get('summary', '')}",
                    style="dim",
                ),
                Text(f"\nowner: {entry.get('owner')}", style=FOOTER_STYLE),
            ),
            box=box.SIMPLE,
        )
    )
    table = Table(
        box=box.SIMPLE,
        header_style=HEADER_STYLE,
        pad_edge=False,
        show_lines=False,
    )
    table.add_column("action")
    table.add_column("state")
    table.add_column("method")
    table.add_column("details")
    for action in actions:
        state = action.get("state", "available")
        state_text = Text(state, style=style_for_status(state) or "")
        requires = []
        if action.get("requiresId"):
            requires.append("ID")
        if action.get("requiresParentId"):
            requires.append("--parent-id")
        if action.get("requiresVersion"):
            requires.append("--version")
        filters = [f.get("name", "") for f in action.get("filters") or []]
        details: list[str] = []
        if requires:
            details.append("requires: " + ", ".join(requires))
        if filters:
            details.append("filters: " + ", ".join(filters))
        if action.get("inputSchema"):
            details.append("input: JSON object (--input FILE)")
        if action.get("verb") in ("create", "update"):
            from .commands import RESOURCE_FLAG_MAP

            flag_map = RESOURCE_FLAG_MAP.get(str(entry.get("name") or ""))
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
            str(action.get("method", "")),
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
