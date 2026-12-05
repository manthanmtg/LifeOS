"""Shared TUI theming.

Semantic styles mirror the app's language: available/success green,
planned/caution yellow, ineligible/danger red. Text labels always
accompany color so status never depends on color alone.
"""

from __future__ import annotations

STATUS_STYLE: dict[str, str] = {
    "available": "green",
    "allowed": "green",
    "planned": "yellow",
    "ineligible": "red",
    "disabled": "red",
    "blocked": "red",
    "unknown": "dim",
}


def status_style(value: str | None) -> str:
    return STATUS_STYLE.get((value or "").strip().lower(), "dim")
