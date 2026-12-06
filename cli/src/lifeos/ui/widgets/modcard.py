"""Dashboard module card: one resource with its CLI status."""

from __future__ import annotations

from rich.text import Text
from textual.widgets import Static

from ..screens.human import human_resource_label
from ..theme import status_style, status_word


class ModuleCard(Static):
    """Name + status + summary for one catalog resource."""

    def __init__(self, name: str, status: str, summary: str, reason: str | None) -> None:
        super().__init__()
        self.module_name = name
        self.module_status = status
        self.module_summary = summary
        self.module_reason = reason
        line = Text()
        line.append(f" {human_resource_label(name)} ", style="bold")
        line.append(f" {status_word(status)} ", style=status_style(status))
        if summary:
            line.append(f"  {summary}", style="dim")
        if reason:
            line.append(f"\n   {reason}", style="dim italic")
        self.update(line)
