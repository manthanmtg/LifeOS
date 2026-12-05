"""Parser ergonomics: friendly usage lines and actionable error hints."""

from __future__ import annotations

import pytest

from lifeos.main import build_parser


def test_missing_id_error_includes_concrete_hint(capsys):
    parser = build_parser()
    with pytest.raises(SystemExit) as excinfo:
        parser.parse_known_args(["get", "expenses"])
    assert excinfo.value.code == 2
    err = capsys.readouterr().err
    assert "usage: lifeos get RESOURCE ID" in err
    assert "hint:" in err
    assert "list expenses" in err


def test_missing_resource_error_points_to_modules(capsys):
    parser = build_parser()
    with pytest.raises(SystemExit):
        parser.parse_known_args(["get"])
    err = capsys.readouterr().err
    assert "hint:" in err
    assert "modules" in err


def test_unknown_subcommand_choice_points_to_modules(capsys):
    parser = build_parser()
    with pytest.raises(SystemExit):
        parser.parse_known_args(["banana"])
    err = capsys.readouterr().err
    assert "invalid choice" in err
    assert "modules" in err


def test_unknown_subcommand_gets_did_you_mean_suggestion(capsys):
    """Harness-style Levenshtein suggestion on grammar typos."""
    parser = build_parser()
    with pytest.raises(SystemExit):
        parser.parse_known_args(["fuzzyy"])
    err = capsys.readouterr().err
    assert "did you mean 'lifeos fuzzy'?" in err
    with pytest.raises(SystemExit):
        build_parser().parse_known_args(["describ"])
    err = capsys.readouterr().err
    assert "did you mean 'lifeos describe'?" in err


def test_help_shows_usage_and_examples(capsys):
    parser = build_parser()
    with pytest.raises(SystemExit) as excinfo:
        parser.parse_known_args(["get", "--help"])
    assert excinfo.value.code == 0
    out = capsys.readouterr().out
    assert "usage: lifeos get RESOURCE ID" in out
    assert "example: lifeos get expenses" in out
