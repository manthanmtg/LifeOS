"""Tests for Whiteboard CLI typed flags, fuzzy entries, and TUI presentation."""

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
from lifeos.ui.screens.human import detail_rows, record_hero, resource_summary
from lifeos.ui.screens.records import _generic_cells


def test_whiteboard_typed_flags() -> None:
    board_input = commands.build_input(
        "whiteboard",
        "create",
        {
            "--name": ["Architecture"],
            "--description": ["API flow"],
            "--color": ["blue"],
            "--favorite": ["true"],
            "--tag": ["design", "api"],
        },
        None,
    )
    assert board_input == {
        "name": "Architecture",
        "description": "API flow",
        "color_label": "blue",
        "is_favorite": True,
        "tags": ["design", "api"],
    }

    with pytest.raises(LocalError, match="Invalid boolean"):
        commands.build_input("whiteboard", "create", {"--favorite": ["maybe"]}, None)


def test_fuzzy_includes_whiteboard_commands() -> None:
    ranked = fuzzy.rank_commands("whiteboard")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("whiteboard" in text for text in texts)


def test_fuzzy_covers_whiteboard_get_update_delete() -> None:
    texts = [cmd.text for cmd in fuzzy.COMMANDS]
    assert any(text.startswith("lifeos get whiteboard ") for text in texts)
    assert any(text.startswith("lifeos update whiteboard ") for text in texts)
    assert any(text.startswith("lifeos delete whiteboard ") for text in texts)


def test_detail_rows_summarize_whiteboard_canvas_blobs() -> None:
    """A drawn board must not flood the detail table with one row per
    element / app-state setting / embedded file."""
    record = {
        "id": "w1",
        "payload": {
            "name": "Architecture",
            "elements": [
                {"type": "rectangle", "x": 1, "width": 10},
                {"type": "rectangle", "x": 2, "width": 20},
                {"type": "text", "y": 3},
            ],
            "app_state": {"viewBackgroundColor": "#ffffff", "gridSize": None},
            "files": {
                "abc": {"dataURL": "data:image/png;base64," + "A" * 400},
            },
        },
    }
    rows = dict(detail_rows(record))
    canvas_rows = [key for key in rows if key.startswith("payload.elements")]
    state_rows = [key for key in rows if key.startswith("payload.app_state")]
    file_rows = [key for key in rows if key.startswith("payload.files")]
    assert canvas_rows == ["payload.elements"]
    assert rows["payload.elements"] == "(canvas with 3 elements: 2 rectangle, 1 text)"
    assert state_rows == ["payload.app_state"]
    assert rows["payload.app_state"] == "(saved canvas state, 2 settings)"
    assert file_rows == ["payload.files"]
    assert "(1 embedded file," in rows["payload.files"]


def test_detail_rows_singular_whiteboard_canvas_summaries() -> None:
    record = {
        "id": "w3",
        "payload": {
            "name": "Single",
            "elements": [{"type": "rectangle"}],
            "app_state": {"gridSize": None},
            "files": {},
        },
    }
    rows = dict(detail_rows(record))
    assert rows["payload.elements"] == "(canvas with 1 element: 1 rectangle)"
    assert rows["payload.app_state"] == "(saved canvas state, 1 setting)"


def test_whiteboard_hero_and_resource_summary() -> None:
    board = {
        "id": "w1",
        "is_public": True,
        "payload": {
            "name": "Architecture",
            "color_label": "blue",
            "is_favorite": True,
        },
    }
    hero = record_hero("whiteboard", board).plain
    assert "● Blue" in hero
    assert "★ Favorite" in hero
    assert "Public" in hero

    uncolored = {
        "id": "w2",
        "is_public": False,
        "payload": {
            "name": "Scratchpad",
            "color_label": "none",
            "is_favorite": False,
        },
    }
    assert "●" not in record_hero("whiteboard", uncolored).plain

    summary = resource_summary("whiteboard", [board, uncolored], {}).plain
    assert "2 items" in summary
    assert "★ 1 Favorite" in summary
    assert "1 Public" in summary


def test_detail_rows_skip_empty_whiteboard_canvas_collections() -> None:
    record = {
        "id": "w2",
        "payload": {
            "name": "Blank board",
            "elements": [],
            "app_state": {},
            "files": {},
        },
    }
    rows = dict(detail_rows(record))
    assert "payload.elements" not in rows
    assert "payload.app_state" not in rows
    assert "payload.files" not in rows


def test_whiteboard_generic_cells_render_boolean_and_dates() -> None:
    record = {
        "id": "w1",
        "is_public": True,
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "name": "Architecture",
            "color_label": "blue",
            "is_favorite": False,
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.name",
            "payload.color_label",
            "payload.is_favorite",
            "is_public",
            "updated_at",
        ],
    ) == ["w1", "Architecture", "blue", "No", "Yes", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_whiteboard() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "whiteboard",
            "owner": "whiteboard",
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
                            "color_label": {
                                "enum": [
                                    "none",
                                    "red",
                                    "blue",
                                    "green",
                                    "yellow",
                                    "purple",
                                    "orange",
                                ]
                            }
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
                "name": "Architecture",
                "color_label": "blue",
                "is_favorite": False,
            },
        }
        screen = FormScreen("whiteboard", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "none|red|blue" in screen.query_one("#field-color_label").placeholder
        screen.query_one("#field-is_favorite").value = "true"
        body = screen._build_body()
        assert body["input"] == {"is_favorite": True}
