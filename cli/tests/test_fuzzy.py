"""Tests for the fuzzy command finder's pure parts and its wiring."""

from __future__ import annotations

import re
import shlex

import pytest
from conftest import run_main

from lifeos import fuzzy
from lifeos.errors import LocalError
from lifeos.main import build_parser, collect_typed_flags

PLACEHOLDER_DUMMIES = {
    "ID": "abc123",
    "VERSION": "3",
    "SERVER": "https://example.com",
    "AMOUNT": "180",
    "CURRENCY": "INR",
    "CATEGORY": "Food",
    "TEXT": "Lunch",
    "YYYY-MM-DD": "2026-12-05",
    "RESOURCE": "expenses",
    "ACTION": "export",
}


def _fill(template: str) -> str:
    """Replace every <PLACEHOLDER> with a parser-valid dummy value."""

    def replace(match: re.Match[str]) -> str:
        return PLACEHOLDER_DUMMIES.get(match.group(0)[1:-1], "x")

    return fuzzy.PLACEHOLDER_PATTERN.sub(replace, template)


# ---------------------------------------------------------------------------
# Curated list integrity: every template must survive the real parser.


def test_every_template_parses_after_placeholder_fill() -> None:
    for command in fuzzy.COMMANDS:
        tokens = shlex.split(_fill(command.text))[1:]  # drop the "lifeos" prefix
        parser = build_parser()
        args, extra = parser.parse_known_args(tokens)
        if extra:
            if getattr(args, "command", None) in ("create", "update", "delete", "run"):
                collect_typed_flags(extra)
            else:
                pytest.fail(f"template left unparsed args: {command.text} -> {extra}")


def test_placeholders_are_always_standalone_tokens() -> None:
    """Token-level placeholders keep dummy replacement parser-safe."""
    for command in fuzzy.COMMANDS:
        for token in shlex.split(command.text):
            if "<" in token:
                assert fuzzy.PLACEHOLDER_PATTERN.fullmatch(token) is not None, (
                    f"placeholder not a standalone token: {command.text}"
                )


# ---------------------------------------------------------------------------
# Scoring and ranking.


def test_typos_rank_intended_command_first() -> None:
    ranked = fuzzy.rank_commands("creat expeces", fuzzy.COMMANDS)
    assert ranked, "mistyped query should still surface candidates"
    assert ranked[0][1].text.startswith("lifeos create expenses")


def test_prefix_abbreviation_matches_delete() -> None:
    ranked = fuzzy.rank_commands("del exp", fuzzy.COMMANDS)
    assert "delete" in ranked[0][1].text


def test_keywords_surface_natural_language() -> None:
    ranked = fuzzy.rank_commands("log spending", fuzzy.COMMANDS)
    assert ranked[0][1].text.startswith("lifeos create expenses")


def test_empty_query_shows_all_in_curated_order() -> None:
    ranked = fuzzy.rank_commands("", fuzzy.COMMANDS)
    assert [command for _, command in ranked] == list(fuzzy.COMMANDS)


def test_garbage_query_is_hidden() -> None:
    assert fuzzy.rank_commands("zzzqqq", fuzzy.COMMANDS) == []


def test_scores_stay_within_unit_range() -> None:
    for command in fuzzy.COMMANDS:
        assert 0.0 <= fuzzy.score_query("creat expeces", command) <= 1.0


# ---------------------------------------------------------------------------
# Tab cycling.


def test_tab_cycles_then_wraps() -> None:
    assert fuzzy.choose_fill_index(3, 0, False) == 1
    assert fuzzy.choose_fill_index(3, 2, False) == 0
    assert fuzzy.choose_fill_index(3, 0, True) == 0


def test_tab_on_empty_candidates_resets() -> None:
    assert fuzzy.choose_fill_index(0, 5, False) == 0


# ---------------------------------------------------------------------------
# Execution path.


def test_execute_line_refuses_unfilled_placeholders() -> None:
    with pytest.raises(LocalError) as error:
        fuzzy.execute_line("lifeos get expenses <ID>")
    assert "<ID>" in str(error.value)


def test_execute_line_strips_lifeos_prefix_and_runs_parser(monkeypatch) -> None:
    calls: list[list[str]] = []
    monkeypatch.setattr("lifeos.main.main", lambda argv: calls.append(argv) or 0)
    assert fuzzy.execute_line('lifeos auth status --format "json"') == 0
    assert calls == [["auth", "status", "--format", "json"]]


def test_execute_line_empty_line_is_a_noop(monkeypatch) -> None:
    calls: list[list[str]] = []
    monkeypatch.setattr("lifeos.main.main", lambda argv: calls.append(argv) or 0)
    assert fuzzy.execute_line("lifeos") == 0
    assert calls == []


def test_unresolved_placeholders_deduplicated() -> None:
    tokens = shlex.split("lifeos get expenses <ID> --version <ID>")
    assert fuzzy.unresolved_placeholders(tokens) == ["<ID>"]


# ---------------------------------------------------------------------------
# The picker's rendering now lives in the Textual app (tests/test_fuzzy_tui.py).


# ---------------------------------------------------------------------------
# Wiring and the no-TTY guard.


def test_fuzzy_requires_a_tty() -> None:
    code, _out, err = run_main(["fuzzy"])
    assert code == 2
    assert "interactive" in err


def test_fuzzy_help_registers_in_parser() -> None:
    code, out, _err = run_main(["fuzzy", "--help"])
    assert code == 0
    assert "fuzzy" in out


def test_tui_subcommand_registers() -> None:
    code, out, _err = run_main(["tui", "--help"])
    assert code == 0
    assert "dashboard -> modules" in out
    assert "agents and scripts: keep using the classic grammar" in out


def test_tui_requires_a_tty() -> None:
    code, _out, err = run_main(["tui"])
    assert code == 2
    assert "interactive" in err
