"""Dashboard module card: one resource with its CLI status."""

from __future__ import annotations

from rich.text import Text
from textual.widgets import Static

from ..theme import status_style


class ModuleCard(Static):
    """Name + status + summary for one catalog resource."""

    def __init__(self, name: str, status: str, summary: str, reason: str | None) -> None:
        super().__init__()
        self.module_name = name
        self.module_status = status
        self.module_summary = summary
        self.module_reason = reason
        line = Text()
        line.append(f" {name} ", style="bold")
        line.append(f" {status} ", style=status_style(status))
        if summary:
            line.append(f"  {summary}", style="dim")
        if reason:
            line.append(f"\n   reason: {reason}", style="dim italic")
        self.update(line)
