"""Tests for Health CLI typed flags, fuzzy entries, and TUI presentation."""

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


def test_health_typed_flags() -> None:
    profile_input = commands.build_input(
        "health",
        "create",
        {
            "--name": ["Alex"],
            "--type": ["self"],
            "--blood-group": ["O+"],
            "--date-of-birth": ["1995-04-12"],
            "--allergy": ["pollen", "dust"],
            "--tag": ["primary"],
        },
        None,
    )
    assert profile_input == {
        "name": "Alex",
        "type": "self",
        "blood_group": "O+",
        "date_of_birth": "1995-04-12",
        "allergies": ["pollen", "dust"],
        "tags": ["primary"],
    }

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("health", "create", {"--unknown": ["x"]}, None)


def test_fuzzy_includes_health_commands() -> None:
    ranked = fuzzy.rank_commands("health")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("health" in text for text in texts)


def test_health_generic_cells_humanize_summary_columns() -> None:
    record = {
        "id": "h1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {"name": "Bruno", "type": "pet"},
    }
    assert _generic_cells(
        record,
        ["id", "payload.name", "payload.type", "updated_at"],
    ) == ["h1", "Bruno", "pet", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_health() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "health",
            "owner": "health",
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
                            "type": {"enum": ["self", "family", "pet"]},
                            "blood_group": {
                                "enum": ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "unknown"]
                            },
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
                "name": "Alex",
                "type": "self",
                "blood_group": "O+",
                "allergies": ["pollen"],
            },
        }
        screen = FormScreen("health", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "self|family|pet" in screen.query_one("#field-type").placeholder
        assert "(YYYY-MM-DD)" in screen.query_one("#field-date_of_birth").placeholder
        screen.query_one("#field-emergency_contact").value = "+1-555-0100"
        body = screen._build_body()
        assert body["input"] == {"emergency_contact": "+1-555-0100"}
