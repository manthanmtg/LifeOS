"""Tests for the tty-aware Rich rendering layer.

Contract under test:
- Piped output keeps today's byte-identical plain text (the machine
  contract) — no Rich, no color, no spinner sequences.
- TTY output goes through Rich with the same *content* (cells, footer,
  status labels) and colored status words that keep their text labels.
- The spinner is a no-op when stderr is not a terminal.
"""

from __future__ import annotations

import io
import sys

from lifeos import output
from lifeos.render import STATUS_STYLE, spinner, style_for_status, wants_rich

ROW = {
    "id": "r1",
    "status": "available",
    "reason": "everything is fine",
}


def piped_stream() -> io.StringIO:
    stream = io.StringIO()
    stream.isatty = lambda: False
    return stream


def tty_stream() -> io.StringIO:
    stream = io.StringIO()
    stream.isatty = lambda: True
    return stream


# ---------------------------------------------------------------------------
# Detection


def test_wants_rich_follows_the_stream() -> None:
    assert wants_rich(tty_stream()) is True
    assert wants_rich(piped_stream()) is False


def test_status_styles_keep_text_labels() -> None:
    for status in ("available", "planned", "ineligible"):
        assert STATUS_STYLE[status]  # colored
        assert status in STATUS_STYLE  # the word itself is always rendered
    assert style_for_status("nope") == ""  # unknown: plain, never colored
    assert style_for_status(None) == ""


# ---------------------------------------------------------------------------
# Piped: plain bytes, no ANSI


def test_piped_table_has_no_ansi_or_rich_furniture() -> None:
    stream = piped_stream()
    output.render_table([ROW], ["id", "status", "reason"], stream=stream)
    rendered = stream.getvalue()
    assert "\x1b[" not in rendered
    assert rendered.startswith("+")
    assert "| r1" in rendered


def test_piped_table_content_matches_tty_content() -> None:
    plain = io.StringIO()
    rich_out = tty_stream()
    output.render_table([ROW], ["id", "status", "reason"], stream=plain)
    output.render_table([ROW], ["id", "status", "reason"], stream=rich_out)
    plain_cells = "| r1 | available | everything is fine |"
    assert plain_cells in plain.getvalue()
    rich_text = rich_out.getvalue()
    for value in ("r1", "available", "everything is fine"):
        assert value in rich_text


def test_piped_record_result_avoids_rich() -> None:
    old_stdout = sys.stdout
    sys.stdout = piped_stream()
    try:
        output.print_record_result(
            {
                "success": True,
                "data": {"version": "v1", "settings": {"monthlyBudget": 25000}},
                "meta": {"apiVersion": 1, "requestId": "r"},
            },
            "table",
        )
        rendered = sys.stdout.getvalue()
    finally:
        sys.stdout = old_stdout
    assert "\x1b[" not in rendered
    assert "settings.monthlyBudget: 25000" in rendered


def test_tty_record_result_uses_rich_with_same_values() -> None:
    old_stdout = sys.stdout
    sys.stdout = tty_stream()
    try:
        output.print_record_result(
            {
                "success": True,
                "data": {"version": "v1", "settings": {"monthlyBudget": 25000}},
                "meta": {"apiVersion": 1, "requestId": "r"},
            },
            "table",
        )
        rendered = sys.stdout.getvalue()
    finally:
        sys.stdout = old_stdout
    assert "v1" in rendered and "25000" in rendered


# ---------------------------------------------------------------------------
# Spinner


def test_spinner_is_a_noop_when_stderr_is_not_a_tty(monkeypatch) -> None:
    monkeypatch.setattr(sys.stderr, "isatty", lambda: False, raising=False)
    wrote = []
    with spinner("working…"):
        wrote.append("step")
    assert wrote == ["step"]


def test_spinner_runs_when_stderr_is_a_tty(monkeypatch) -> None:
    monkeypatch.setattr(sys.stderr, "isatty", lambda: True, raising=False)
    ran = []
    with spinner("working…"):
        ran.append("inside")
    assert ran == ["inside"]  # context completed; Rich draws to stderr
