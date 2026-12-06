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
