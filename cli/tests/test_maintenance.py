"""Tests for Maintenance CLI typed flags, fuzzy entries, and TUI presentation."""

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


def test_maintenance_typed_flags() -> None:
    task_input = commands.build_input(
        "maintenance",
        "create",
        {
            "--name": ["AC Filter"],
            "--category": ["hvac"],
            "--service-type": ["managed"],
            "--frequency-months": ["3"],
            "--next-due": ["2026-12-20"],
            "--estimated-cost": ["500"],
            "--priority": ["high"],
            "--recurring": ["true"],
            "--tag": ["hvac", "home"],
        },
        None,
    )
    assert task_input == {
        "name": "AC Filter",
        "category": "hvac",
        "service_type": "managed",
        "frequency_months": 3,
        "next_due": "2026-12-20",
        "estimated_cost": 500.0,
        "priority": "high",
        "is_recurring": True,
        "tags": ["hvac", "home"],
    }

    with pytest.raises(LocalError, match="greater than 0"):
        commands.build_input("maintenance", "create", {"--frequency-months": ["0"]}, None)


def test_fuzzy_includes_maintenance_commands() -> None:
    ranked = fuzzy.rank_commands("maintenance")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("maintenance" in text for text in texts)


def test_maintenance_generic_cells_humanize_dates_and_booleans() -> None:
    record = {
        "id": "m1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "name": "AC Filter",
            "category": "hvac",
            "status": "upcoming",
            "priority": "high",
            "next_due": "2026-12-20",
            "is_recurring": True,
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.name",
            "payload.category",
            "payload.status",
            "payload.priority",
            "payload.next_due",
            "payload.is_recurring",
            "updated_at",
        ],
    ) == ["m1", "AC Filter", "hvac", "upcoming", "high", "20 Dec 2026", "Yes", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_maintenance() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "maintenance",
            "owner": "maintenance",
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
                            "priority": {"enum": ["high", "medium", "low"]}
                        },
                    },
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {"name": "AC Filter", "priority": "medium"},
        }
        screen = FormScreen("maintenance", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "high|medium|low" in screen.query_one("#field-priority").placeholder
        assert "(YYYY-MM-DD)" in screen.query_one("#field-next_due").placeholder
        screen.query_one("#field-priority").value = "high"
        body = screen._build_body()
        assert body["input"] == {"priority": "high"}
