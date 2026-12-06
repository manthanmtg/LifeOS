"""Tests for Crop History CLI typed flags, fuzzy entries, and TUI presentation."""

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


def test_crop_history_typed_flags() -> None:
    crop_input = commands.build_input(
        "crop-history",
        "create",
        {
            "--crop-id": ["wheat-2026"],
            "--schedule-period": ["2026-Q4"],
            "--notes": ["Initial sowing"],
        },
        None,
    )
    assert crop_input == {
        "crop_id": "wheat-2026",
        "schedule_period": "2026-Q4",
        "notes": "Initial sowing",
    }

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("crop-history", "create", {"--bad": ["x"]}, None)


def test_fuzzy_includes_crop_history_commands() -> None:
    ranked = fuzzy.rank_commands("crop history")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("crop-history" in text for text in texts)


def test_crop_history_generic_cells_humanize_dates() -> None:
    record = {
        "id": "ch1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "crop_id": "wheat-2026",
            "schedule_period": "2026-Q4",
            "notes": "Initial sowing",
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.crop_id",
            "payload.schedule_period",
            "payload.notes",
            "updated_at",
        ],
    ) == ["ch1", "wheat-2026", "2026-Q4", "Initial sowing", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_crop_history() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "crop-history",
            "owner": "crop-history",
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
            "payload": {"crop_id": "wheat-2026", "schedule_period": "2026-Q4"},
        }
        screen = FormScreen("crop-history", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        screen.query_one("#field-notes").value = "Harvest complete"
        body = screen._build_body()
        assert body["input"] == {"notes": "Harvest complete"}
