"""Tests for Rain Tracker CLI flags, fuzzy entries, and TUI presentation."""

from __future__ import annotations

import copy

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer

from lifeos import commands, fuzzy
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.dashboard import DashboardScreen
from lifeos.ui.screens.form import FormScreen
from lifeos.ui.screens.human import human_resource_label
from lifeos.ui.screens.records import RecordsScreen, _generic_cells


def test_rain_tracker_typed_flags() -> None:
    area_input = commands.build_input(
        "rain-tracker",
        "create",
        {
            "--name": ["Garden"],
            "--location": ["South Yard"],
            "--description": ["Main gauge"],
            "--active": ["true"],
        },
        None,
    )
    assert area_input == {
        "name": "Garden",
        "location": "South Yard",
        "description": "Main gauge",
        "is_active": True,
    }

    entry_input = commands.build_input(
        "rain-tracker.entries",
        "create",
        {
            "--area-id": ["6933a2f4c1b2e8f9a0b3c4d5"],
            "--amount": ["0"],
            "--unit": ["mm"],
            "--date": ["2026-12-06"],
            "--source": ["sensor"],
            "--notes": ["Trace"],
        },
        None,
    )
    assert entry_input == {
        "area_id": "6933a2f4c1b2e8f9a0b3c4d5",
        "rainfall_amount": 0.0,
        "rainfall_unit": "mm",
        "date": "2026-12-06",
        "source": "sensor",
        "notes": "Trace",
    }


def test_rain_tracker_missing_input_error_lists_typed_flags() -> None:
    error = commands.missing_input_error(
        "create",
        "rain-tracker.entries",
        {
            "inputSchema": {
                "required": ["area_id", "rainfall_amount", "date"],
                "properties": {
                    "area_id": {"type": "string"},
                    "rainfall_amount": {"type": "number"},
                    "rainfall_unit": {"enum": ["mm", "cm", "in"]},
                    "date": {"type": "string"},
                    "source": {"enum": ["manual", "sensor", "imported"]},
                    "notes": {"type": "string"},
                },
            },
            "examples": [
                {
                    "command": 'lifeos create rain-tracker.entries --area-id "$area_id" --amount 12.5 --unit mm --date 2026-12-06'
                }
            ],
        },
    )
    assert "--area-id <text>" in error.message
    assert "--amount <number>" in error.message
    assert "--unit <mm|cm|in>" in error.message
    assert "--source <manual|sensor|imported>" in error.message
    assert "Example:" in error.message


def test_rain_tracker_flag_rejects_negative_amount() -> None:
    with pytest.raises(LocalError, match="cannot be negative"):
        commands.build_input(
            "rain-tracker.entries",
            "create",
            {"--amount": ["-1"]},
            None,
        )


def test_fuzzy_includes_rain_tracker_commands() -> None:
    ranked = fuzzy.rank_commands("rain")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("rain-tracker" in text for text in texts)
    assert any("rain-tracker.entries" in text for text in texts)


def test_human_resource_label_and_generic_boolean_cells() -> None:
    assert human_resource_label("rain-tracker") == "Rain tracker"
    assert human_resource_label("rain-tracker.entries") == "Rain tracker / Entries"

    record = {
        "id": "a1",
        "payload": {
            "name": "Garden",
            "location": "Backyard",
            "is_active": True,
            "target_date": None,
        },
    }
    assert _generic_cells(
        record,
        ["id", "payload.name", "payload.is_active", "payload.target_date"],
    ) == ["a1", "Garden", "Yes", "—"]

    record["payload"]["is_active"] = False
    assert _generic_cells(record, ["payload.is_active"]) == ["No"]


@pytest.mark.asyncio
async def test_tui_opens_rain_tracker_entries_subresource_from_dashboard() -> None:
    server = FakeServer()
    capabilities = copy.deepcopy(server.capabilities)
    capabilities["data"]["modules"].append({"slug": "rain-tracker", "status": "available"})
    capabilities["data"]["resources"].append(
        {
            "name": "rain-tracker.entries",
            "owner": "rain-tracker",
            "summary": "Rainfall readings tied to an area.",
            "contentType": "rain_entry",
            "actions": [
                {
                    "name": "list",
                    "verb": "list",
                    "method": "GET",
                    "tableColumns": [
                        "id",
                        "payload.date",
                        "payload.rainfall_amount",
                        "payload.rainfall_unit",
                    ],
                    "state": "available",
                }
            ],
        }
    )
    server.capabilities = capabilities
    original_handle = server.handle

    def handle_with_rain(request):
        if request.url.path == "/api/cli/v1/resources/rain-tracker.entries/list":
            from conftest import json_response

            return json_response(
                {
                    "success": True,
                    "data": [
                        {
                            "id": "re1",
                            "version": "v1-" + "b" * 32,
                            "payload": {
                                "area_id": "ra1",
                                "rainfall_amount": 12.5,
                                "rainfall_unit": "mm",
                                "date": "2026-12-06T00:00:00.000Z",
                            },
                        }
                    ],
                    "meta": {"apiVersion": 1, "requestId": "req-rain"},
                }
            )
        return original_handle(request)

    server.handle = handle_with_rain  # type: ignore[method-assign]
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        assert isinstance(app.screen, DashboardScreen)
        from lifeos.ui.widgets.modcard import ModuleCard

        cards = list(app.screen.query(ModuleCard))
        rain_card = next(c for c in cards if c.module_name == "rain-tracker.entries")
        assert rain_card.module_status == "available"
        app.screen.query_one("#modules").index = cards.index(rain_card)
        await pilot.press("enter")
        await pilot.pause()
        assert isinstance(app.screen, RecordsScreen)
        assert app.screen.resource == "rain-tracker.entries"


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_rain_tracker() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "rain-tracker.entries",
            "owner": "rain-tracker",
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
                            "rainfall_unit": {"enum": ["mm", "cm", "in"]},
                            "source": {"enum": ["manual", "sensor", "imported"]},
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
                "area_id": "6933a2f4c1b2e8f9a0b3c4d6",
                "rainfall_amount": 12.5,
                "rainfall_unit": "mm",
                "date": "2026-12-06T00:00:00.000Z",
                "source": "manual",
            },
        }
        screen = FormScreen("rain-tracker.entries", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "mm|cm|in" in screen.query_one("#field-rainfall_unit").placeholder
        screen.query_one("#field-rainfall_amount").value = "0"
        body = screen._build_body()
        assert body["input"] == {"rainfall_amount": 0.0}
