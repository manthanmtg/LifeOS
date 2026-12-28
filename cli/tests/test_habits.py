"""Tests for Habits CLI typed flags, fuzzy entries, and TUI presentation."""

from __future__ import annotations

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer

from lifeos import commands, fuzzy, render
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.form import FormScreen
from lifeos.ui.screens.human import (
    record_hero,
    resource_summary,
    rich_cell,
    table_header_label,
)


def test_habits_typed_flags() -> None:
    habit_input = commands.build_input(
        "habits",
        "create",
        {
            "--name": ["Drink water"],
            "--description": ["Stay hydrated"],
            "--frequency": ["daily"],
            "--target-count": ["8"],
            "--color": ["#10b981"],
        },
        None,
    )
    assert habit_input == {
        "name": "Drink water",
        "description": "Stay hydrated",
        "frequency": "daily",
        "target_count": 8,
        "color": "#10b981",
    }

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("habits", "create", {"--bad": ["x"]}, None)

    for action in ("check-in", "undo-check-in", "metrics"):
        assert commands.build_input("habits", action, {"--date": ["2026-12-21"]}, None) == {
            "date": "2026-12-21"
        }

    assert commands.build_input(
        "habits",
        "settings-update",
        {
            "--default-frequency": ["weekly"],
            "--default-target": ["3"],
            "--week-start-mon": ["false"],
            "--heatmap-months": ["12"],
        },
        None,
    ) == {
        "defaultFrequency": "weekly",
        "defaultTarget": 3,
        "weekStartMon": False,
        "heatmapMonths": 12,
    }

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("habits", "settings-update", {"--bad": ["x"]}, None)


def test_fuzzy_includes_habits_commands() -> None:
    ranked = fuzzy.rank_commands("habit check in")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("habits check-in" in text for text in texts)

    settings_ranked = fuzzy.rank_commands("update habit settings")
    settings_texts = [cmd.text for _score, cmd in settings_ranked]
    assert any("habits settings-update" in text for text in settings_texts)


def test_habits_human_presentation() -> None:
    assert table_header_label("payload.target_count") == "Target count"
    assert table_header_label("payload.completions") == "Completions"
    assert rich_cell("payload.frequency", "daily", "daily", resource="habits").plain == "Daily"
    assert render._rich_table_cell("payload.frequency", "weekly", resource="habits").plain == "Weekly"

    record = {
        "id": "h1",
        "module_type": "habit",
        "updated_at": "2026-12-21T03:00:00.000Z",
        "payload": {
            "name": "Drink water",
            "frequency": "daily",
            "target_count": 8,
            "completions": [{"date": "2026-12-20", "count": 8}],
        },
    }
    hero = record_hero("habits", record).plain
    assert "Drink water" in hero
    assert "Daily" in hero
    assert "Target 8/day" in hero
    assert "1 check-in" in hero

    summary = resource_summary(
        "habits",
        [
            record,
            {"id": "h2", "payload": {"name": "Clean desk", "frequency": "weekly", "target_count": 1}},
        ],
        {},
    ).plain
    assert "2 items" in summary
    assert "1 Daily" in summary
    assert "1 Weekly" in summary


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_habits() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "habits",
            "owner": "habits",
            "actions": [
                {
                    "name": "update",
                    "verb": "update",
                    "method": "POST",
                    "requiresId": True,
                    "requiresVersion": True,
                    "inputSchema": {
                        "type": "object",
                        "properties": {
                            "frequency": {"enum": ["daily", "weekly"]},
                        },
                    },
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {
                "name": "Drink water",
                "frequency": "daily",
                "target_count": 8,
            },
        }
        screen = FormScreen("habits", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "daily|weekly" in screen.query_one("#field-frequency").placeholder
        screen.query_one("#field-target_count").value = "10"
        body = screen._build_body()
        assert body["input"] == {"target_count": 10}
