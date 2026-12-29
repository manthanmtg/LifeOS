"""Tests for Todo CLI typed flags, fuzzy entries, and TUI presentation."""

from __future__ import annotations

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer
from test_render import tty_stream

from lifeos import commands, fuzzy, render
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.form import FormScreen
from lifeos.ui.screens.human import record_hero, table_header_label
from lifeos.ui.screens.records import _generic_cells, rich_generic_cells


def test_todo_typed_flags() -> None:
    todo_input = commands.build_input(
        "todo",
        "create",
        {
            "--title": ["Renew passport"],
            "--notes": ["Bring photos"],
            "--priority": ["high"],
            "--due-date": ["2026-12-20"],
            "--completed": ["false"],
            "--order": ["2"],
        },
        None,
    )
    assert todo_input == {
        "title": "Renew passport",
        "notes": "Bring photos",
        "priority": "high",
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

    search_texts = [cmd.text for _score, cmd in fuzzy.rank_commands("search todos")]
    assert any(text == 'lifeos list todo --filter search "<TEXT>"' for text in search_texts)

    priority_texts = [cmd.text for _score, cmd in fuzzy.rank_commands("high priority todos")]
    assert any(text == "lifeos list todo --filter priority high" for text in priority_texts)

    delete_texts = [cmd.text for _score, cmd in fuzzy.rank_commands("delete todo")]
    assert any(text == "lifeos delete todo <ID> --version <VERSION> --yes" for text in delete_texts)


def test_todo_headers_hero_and_rich_record_distinguish_completion_fields() -> None:
    assert table_header_label("payload.completed") == "Completed"
    assert table_header_label("payload.completed_at") == "Completed at"

    open_hero = record_hero(
        "todo",
        {
            "is_public": False,
            "updated_at": "2026-12-05T10:00:00.000Z",
            "payload": {
                "title": "Renew passport",
                "priority": "high",
                "completed": False,
                "due_date": "2026-12-20T00:00:00.000Z",
            },
        },
    ).plain
    assert "Open" in open_hero
    assert "High" in open_hero
    assert "Due 20 Dec 2026" in open_hero

    done_record = {
        "id": "6933a2f4c1b2e8f9a0b3c4d5",
        "version": "v1-" + "a" * 32,
        "module_type": "todo",
        "is_public": False,
        "updated_at": "2026-12-05T10:00:00.000Z",
        "payload": {
            "title": "Buy stamps",
            "completed": True,
            "due_date": "2026-12-20T00:00:00.000Z",
            "completed_at": "2026-12-05T09:30:00.000Z",
        },
    }
    done_hero = record_hero("todo", done_record).plain
    assert "Completed" in done_hero
    assert "Due 20 Dec 2026" in done_hero
    assert "Completed 5 Dec 2026, 09:30" in done_hero

    stream = tty_stream()
    render.rich_record(done_record, stream=stream)
    rendered = stream.getvalue()
    assert "Completed at" in rendered
    assert "5 Dec 2026, 09:30" in rendered


def test_todo_generic_cells_humanize_due_and_completed_dates() -> None:
    record = {
        "id": "t1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "title": "Renew passport",
            "priority": "high",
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
            "payload.priority",
            "payload.completed",
            "payload.due_date",
            "payload.completed_at",
            "updated_at",
        ],
    ) == [
        "t1",
        "Renew passport",
        "high",
        "Yes",
        "20 Dec 2026",
        "5 Dec 2026, 09:30",
        "5 Dec 2026, 10:15",
    ]
    rich_cells = rich_generic_cells(
        record,
        ["payload.priority"],
        resource="todo",
    )
    assert rich_cells[0].plain == "High"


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
                    "inputSchema": {
                        "type": "object",
                        "properties": {
                            "priority": {"type": "string", "enum": ["low", "medium", "high"]}
                        },
                    },
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {"title": "Renew passport", "priority": "low", "completed": False},
        }
        screen = FormScreen("todo", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "(YYYY-MM-DD)" in screen.query_one("#field-due_date").placeholder
        screen.query_one("#field-priority").value = "high"
        screen.query_one("#field-completed").value = "true"
        body = screen._build_body()
        assert body["input"] == {"priority": "high", "completed": True}
