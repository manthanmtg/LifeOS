"""Tests for Todo CLI typed flags, fuzzy entries, and TUI presentation."""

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


def test_todo_typed_flags() -> None:
    todo_input = commands.build_input(
        "todo",
        "create",
        {
            "--title": ["Renew passport"],
            "--notes": ["Bring photos"],
            "--due-date": ["2026-12-20"],
            "--completed": ["false"],
            "--order": ["2"],
        },
        None,
    )
    assert todo_input == {
        "title": "Renew passport",
        "notes": "Bring photos",
        "due_date": "2026-12-20",
        "completed": False,
        "order": 2,
    }

    with pytest.raises(LocalError, match="cannot be negative"):
        commands.build_input("todo", "create", {"--order": ["-1"]}, None)


def test_fuzzy_includes_todo_commands() -> None:
    ranked = fuzzy.rank_commands("todo")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("todo" in text for text in texts)


def test_todo_generic_cells_humanize_due_and_completed_dates() -> None:
    record = {
        "id": "t1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "title": "Renew passport",
            "completed": True,
            "due_date": "2026-12-20T00:00:00.000Z",
            "completed_at": "2026-12-05T09:30:00.000Z",
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.title",
            "payload.completed",
            "payload.due_date",
            "payload.completed_at",
            "updated_at",
        ],
    ) == ["t1", "Renew passport", "Yes", "20 Dec 2026", "5 Dec 2026, 09:30", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_todo() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "todo",
            "owner": "todo",
            "actions": [
                {
                    "name": "update",
                    "verb": "update",
                    "method": "POST",
                    "requiresId": True,
                    "requiresVersion": True,
                    "inputSchema": {"type": "object", "properties": {}},
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {"title": "Renew passport", "completed": False},
        }
        screen = FormScreen("todo", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "(YYYY-MM-DD)" in screen.query_one("#field-due_date").placeholder
        screen.query_one("#field-completed").value = "true"
        body = screen._build_body()
        assert body["input"] == {"completed": True}
