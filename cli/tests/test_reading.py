"""Tests for Reading CLI typed flags, fuzzy entries, and TUI presentation."""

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


def test_reading_typed_flags() -> None:
    reading_input = commands.build_input(
        "reading",
        "create",
        {
            "--url": ["https://example.com/post"],
            "--title": ["Distributed Systems"],
            "--priority": ["high"],
            "--type": ["article"],
            "--read": ["false"],
            "--tag": ["systems", "papers"],
        },
        None,
    )
    assert reading_input == {
        "url": "https://example.com/post",
        "title": "Distributed Systems",
        "priority": "high",
        "type": "article",
        "is_read": False,
        "tags": ["systems", "papers"],
    }

    with pytest.raises(LocalError, match="Invalid boolean"):
        commands.build_input("reading", "create", {"--read": ["nope"]}, None)


def test_fuzzy_includes_reading_commands() -> None:
    ranked = fuzzy.rank_commands("reading")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("reading" in text for text in texts)


def test_reading_generic_cells_render_boolean_and_dates() -> None:
    record = {
        "id": "r1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "title": "Distributed Systems",
            "type": "article",
            "priority": "high",
            "is_read": False,
            "source_domain": "example.com",
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.title",
            "payload.type",
            "payload.priority",
            "payload.is_read",
            "payload.source_domain",
            "updated_at",
        ],
    ) == ["r1", "Distributed Systems", "article", "high", "No", "example.com", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_reading() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "reading",
            "owner": "reading",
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
                            "priority": {"enum": ["high", "medium", "low"]},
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
                "url": "https://example.com/post",
                "title": "Distributed Systems",
                "priority": "high",
                "type": "article",
                "is_read": False,
            },
        }
        screen = FormScreen("reading", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "high|medium|low" in screen.query_one("#field-priority").placeholder
        assert "(YYYY-MM-DD)" in screen.query_one("#field-read_at").placeholder
        screen.query_one("#field-is_read").value = "true"
        body = screen._build_body()
        assert body["input"] == {"is_read": True}
