"""Tests for Compass CLI typed flags, fuzzy entries, and TUI presentation."""

from __future__ import annotations

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer

from lifeos import commands, fuzzy
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.form import FormScreen
from lifeos.ui.screens.records import _generic_cells


def test_compass_typed_flags() -> None:
    task_input = commands.build_input(
        "compass",
        "create",
        {
            "--title": ["Ship v2 API"],
            "--status": ["in_progress"],
            "--priority": ["p1"],
            "--target-date": ["2026-12-20"],
            "--description": ["Deliver endpoints"],
            "--tag": ["cli", "backend"],
        },
        None,
    )
    assert task_input == {
        "title": "Ship v2 API",
        "status": "in_progress",
        "priority": "p1",
        "target_date": "2026-12-20",
        "description": "Deliver endpoints",
        "category_tags": ["cli", "backend"],
    }

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("compass", "create", {"--bad": ["x"]}, None)


def test_fuzzy_includes_compass_commands() -> None:
    ranked = fuzzy.rank_commands("compass")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("compass" in text for text in texts)


def test_compass_generic_cells_humanize_dates() -> None:
    record = {
        "id": "c1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "title": "Ship v2 API",
            "status": "in_progress",
            "priority": "p1",
            "target_date": "2026-12-20T00:00:00.000Z",
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.title",
            "payload.status",
            "payload.priority",
            "payload.target_date",
            "updated_at",
        ],
    ) == ["c1", "Ship v2 API", "in_progress", "p1", "20 Dec 2026", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_compass() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "compass",
            "owner": "compass",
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
                            "status": {"enum": ["backlog", "in_progress", "review", "done"]},
                            "priority": {"enum": ["p1", "p2", "p3", "p4", "p5"]},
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
                "title": "Ship v2 API",
                "status": "in_progress",
                "priority": "p1",
            },
        }
        screen = FormScreen("compass", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "p1|p2|p3|p4|p5" in screen.query_one("#field-priority").placeholder
        assert "(YYYY-MM-DD)" in screen.query_one("#field-target_date").placeholder
        screen.query_one("#field-priority").value = "p2"
        body = screen._build_body()
        assert body["input"] == {"priority": "p2"}
