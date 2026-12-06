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

# Human words for machine statuses, so cards never show raw enums.
STATUS_WORDS: dict[str, str] = {
    "available": "Ready",
    "allowed": "Ready",
    "planned": "Planned",
    "ineligible": "Not available",
    "disabled": "Off",
    "blocked": "Blocked",
    "unknown": "Unknown",
}

# Semantic styles — screens never hardcode color pairs.
DANGER_STYLE = "bold red"
OFFLINE_BANNER_STYLE = "bold black on red"


def status_style(value: str | None) -> str:
    return STATUS_STYLE.get((value or "").strip().lower(), "dim")


def status_word(value: str | None) -> str:
    return STATUS_WORDS.get((value or "").strip().lower(), "Unknown")
