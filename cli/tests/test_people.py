"""Tests for People CLI typed flags, fuzzy entries, and TUI presentation."""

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


def test_people_typed_flags() -> None:
    person_input = commands.build_input(
        "people",
        "create",
        {
            "--name": ["Alex Rivera"],
            "--relationship": ["colleague"],
            "--company": ["Acme"],
            "--birthday": ["1994-05-10"],
            "--favorite": ["true"],
            "--interest": ["climbing", "chess"],
            "--tag": ["work"],
        },
        None,
    )
    assert person_input == {
        "name": "Alex Rivera",
        "relationship": "colleague",
        "company": "Acme",
        "birthday": "1994-05-10",
        "is_favorite": True,
        "interests": ["climbing", "chess"],
        "tags": ["work"],
    }

    with pytest.raises(LocalError, match="Invalid boolean"):
        commands.build_input("people", "create", {"--favorite": ["nope"]}, None)


def test_fuzzy_includes_people_commands() -> None:
    ranked = fuzzy.rank_commands("people")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("people" in text for text in texts)


def test_people_generic_cells_humanize_dates_and_booleans() -> None:
    record = {
        "id": "p1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "name": "Alex Rivera",
            "relationship": "colleague",
            "company": "Acme",
            "last_contacted": "2026-11-15",
            "is_favorite": True,
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.name",
            "payload.relationship",
            "payload.company",
            "payload.last_contacted",
            "payload.is_favorite",
            "updated_at",
        ],
    ) == ["p1", "Alex Rivera", "colleague", "Acme", "15 Nov 2026", "Yes", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_people() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "people",
            "owner": "people",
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
                            "relationship": {
                                "enum": [
                                    "family",
                                    "friend",
                                    "colleague",
                                    "acquaintance",
                                    "mentor",
                                    "client",
                                    "other",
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
            "payload": {"name": "Alex Rivera", "relationship": "colleague"},
        }
        screen = FormScreen("people", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "family|friend|colleague" in screen.query_one("#field-relationship").placeholder
        assert "(YYYY-MM-DD)" in screen.query_one("#field-birthday").placeholder
        screen.query_one("#field-last_contacted").value = "2026-12-05"
        body = screen._build_body()
        assert body["input"] == {"last_contacted": "2026-12-05"}
