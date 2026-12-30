"""Shared TUI theming.

Semantic styles mirror the app's language: available/success green,
planned/caution yellow, ineligible/danger red. Text labels always
accompany color so status never depends on color alone.
"""

from __future__ import annotations

STATUS_STYLE: dict[str, str] = {
    "available": "bold black on green",
    "allowed": "bold black on green",
    "planned": "bold black on yellow",
    "ineligible": "bold white on red",
    "disabled": "bold white on red",
    "blocked": "bold white on red",
    "unknown": "dim",
}

# Human words for machine statuses, so cards never show raw enums.
STATUS_WORDS: dict[str, str] = {
    "available": "READY",
    "allowed": "READY",
    "planned": "PLANNED",
    "ineligible": "BROWSER ONLY",
    "disabled": "OFF",
    "blocked": "BLOCKED",
    "unknown": "UNKNOWN",
}

# Domain record status & priority styles (Rich Text styles, color + text label).
DOMAIN_STATUS_STYLE: dict[str, str] = {
    "done": "bold green",
    "completed": "bold green",
    "settled": "bold green",
    "published": "bold green",
    "available": "bold green",
    "active": "green",
    "resolved": "green",
    "normal": "green",
    "open": "bold yellow",
    "in_progress": "bold yellow",
    "review": "bold cyan",
    "reading": "bold cyan",
    "watching": "bold cyan",
    "exploring": "bold cyan",
    "upcoming": "yellow",
    "wanted": "yellow",
    "managed": "cyan",
    "borderline": "yellow",
    "purchased": "bold green",
    "overdue": "bold red",
    "abandoned": "red",
    "dropped": "red",
    "abnormal": "bold red",
    "backlog": "dim",
    "raw": "dim",
    "draft": "yellow",
    "closed": "dim",
    "archived": "dim",
    "want_to_read": "dim",
    "to_watch": "dim",
    "skipped": "dim",
    "self": "cyan",
    "family": "green",
    "pet": "yellow",
    "owned": "green",
    "sold": "yellow",
    "retired": "dim",
}

PRIORITY_STYLE: dict[str, str] = {
    "high": "bold red",
    "must_have": "bold red",
    "p1": "bold red",
    "p2": "red",
    "medium": "yellow",
    "p3": "yellow",
    "low": "dim",
    "p4": "dim",
    "p5": "dim",
}

COLOR_LABEL_STYLE: dict[str, str] = {
    "red": "red",
    "blue": "blue",
    "green": "green",
    "yellow": "yellow",
    "purple": "magenta",
    "orange": "dark_orange",
    "none": "dim",
}

MOOD_STYLE: dict[str, str] = {
    "great": "bold green",
    "good": "green",
    "okay": "cyan",
    "low": "yellow",
    "rough": "bold red",
}

# Semantic styles — screens never hardcode color pairs.
DANGER_STYLE = "bold red"
OFFLINE_BANNER_STYLE = "bold white on red"


def status_style(value: str | None) -> str:
    return STATUS_STYLE.get((value or "").strip().lower(), "dim")


def status_word(value: str | None) -> str:
    return STATUS_WORDS.get((value or "").strip().lower(), "Unknown")
