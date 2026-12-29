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
from lifeos.ui.screens.human import detail_rows, record_hero, table_header_label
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


def test_compass_move_typed_flag_and_fuzzy_entry() -> None:
    move_input = commands.build_input("compass", "move", {"--status": ["done"]}, None)
    assert move_input == {"status": "done"}

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("compass", "move", {"--priority": ["p1"]}, None)

    missing = commands.missing_input_error(
        "move",
        "compass",
        {
            "inputSchema": {
                "type": "object",
                "required": ["status"],
                "properties": {
                    "status": {"enum": ["backlog", "in_progress", "review", "done"]},
                },
            },
            "examples": [
                {
                    "title": "Move a task across board columns",
                    "command": 'lifeos run compass move "$task_id" --version "$version" --status done',
                }
            ],
        },
    )
    assert "--status" in str(missing)
    assert "backlog|in_progress|review|done" in str(missing)

    ranked = fuzzy.rank_commands("move kanban card")
    texts = [cmd.text for _score, cmd in ranked]
    assert "lifeos run compass move <ID> --version <VERSION> --status <STATUS>" in texts


@pytest.mark.asyncio
async def test_tui_form_renders_typed_status_for_compass_move() -> None:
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
                    "name": "move",
                    "verb": "run",
                    "method": "POST",
                    "requiresId": True,
                    "requiresVersion": True,
                    "inputSchema": {
                        "type": "object",
                        "required": ["status"],
                        "properties": {
                            "status": {"enum": ["backlog", "in_progress", "review", "done"]},
                        },
                    },
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {"title": "Ship v2 API", "status": "in_progress"},
        }
        screen = FormScreen("compass", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        status_input = screen.query_one("#field-status")
        assert "backlog|in_progress|review|done" in status_input.placeholder
        status_input.value = "done"
        body = screen._build_body()
        assert body == {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "input": {"status": "done"},
        }


def test_compass_human_labels_hero_and_nested_entries() -> None:
    assert table_header_label("payload.category_tags") == "Tags"

    long_checklist_text = "Verify optimistic concurrency checks and stale-version conflict errors across endpoints"
    long_comment_text = "Confirmed with backend team that target dates normalize to UTC midnight when omitted"
    record = {
        "id": "c1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "title": "Ship v2 API",
            "status": "in_progress",
            "priority": "p1",
            "target_date": "2026-12-20T00:00:00.000Z",
            "category_tags": ["cli", "backend"],
            "checklist": [
                {
                    "id": "11111111-1111-4111-8111-111111111111",
                    "text": long_checklist_text,
                    "completed": True,
                    "description": "Extra details",
                },
                {
                    "id": "22222222-2222-4222-8222-222222222222",
                    "text": "Update docs",
                    "completed": False,
                },
            ],
            "comments": [
                {
                    "text": long_comment_text,
                    "created_at": "2026-12-19T14:30:00.000Z",
                }
            ],
        },
    }

    hero = record_hero("compass", record).plain
    assert "Target 20 Dec 2026" in hero
    assert "1/2 done" in hero

    rows = dict(detail_rows(record))
    assert rows["payload.checklist_1"].startswith(f"{long_checklist_text} · ")
    assert "Completed: Yes" in rows["payload.checklist_1"]
    assert rows["payload.checklist_2"] == "Update docs · Completed: No"
    assert rows["payload.comments_1"] == f"{long_comment_text} · 19 Dec 2026, 14:30"
    assert "2026-12-19T14:30:00.000Z" not in rows["payload.comments_1"]
