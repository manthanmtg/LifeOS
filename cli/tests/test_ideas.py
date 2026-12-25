"""Tests for Ideas CLI typed flags, fuzzy entries, and TUI presentation."""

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


def test_ideas_typed_flags() -> None:
    idea_input = commands.build_input(
        "ideas",
        "create",
        {
            "--title": ["Offline Sync"],
            "--description": ["Local-first queue"],
            "--category": ["Architecture"],
            "--status": ["exploring"],
            "--priority": ["high"],
            "--promoted": ["true"],
            "--tag": ["sync", "perf"],
        },
        None,
    )
    assert idea_input == {
        "title": "Offline Sync",
        "description": "Local-first queue",
        "category": "Architecture",
        "status": "exploring",
        "priority": "high",
        "promoted_to_portfolio": True,
        "tags": ["sync", "perf"],
    }

    with pytest.raises(LocalError, match="Invalid boolean"):
        commands.build_input("ideas", "create", {"--promoted": ["yep"]}, None)


def test_fuzzy_includes_ideas_commands() -> None:
    ranked = fuzzy.rank_commands("ideas")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("ideas" in text for text in texts)


def test_fuzzy_ranks_raw_ideas_to_raw_status_filter() -> None:
    ranked = fuzzy.rank_commands("raw ideas")
    assert ranked
    assert ranked[0][1].text == "lifeos list ideas --filter status raw"


def test_ideas_generic_cells_render_boolean_and_dates() -> None:
    record = {
        "id": "i1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "title": "Offline Sync",
            "status": "exploring",
            "priority": "high",
            "category": "Architecture",
            "promoted_to_portfolio": True,
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.title",
            "payload.status",
            "payload.priority",
            "payload.category",
            "payload.promoted_to_portfolio",
            "updated_at",
        ],
    ) == ["i1", "Offline Sync", "exploring", "high", "Architecture", "Yes", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_ideas() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "ideas",
            "owner": "ideas",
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
                            "status": {"enum": ["raw", "exploring", "archived"]},
                            "priority": {"enum": ["high", "medium", "low"]},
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
                "title": "Offline Sync",
                "status": "raw",
                "priority": "medium",
            },
        }
        screen = FormScreen("ideas", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "raw|exploring|archived" in screen.query_one("#field-status").placeholder
        screen.query_one("#field-status").value = "exploring"
        body = screen._build_body()
        assert body["input"] == {"status": "exploring"}
