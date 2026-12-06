"""Tests for Snippets CLI typed flags, fuzzy entries, and TUI presentation."""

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


def test_snippets_typed_flags() -> None:
    snippet_input = commands.build_input(
        "snippets",
        "create",
        {
            "--title": ["Find large files"],
            "--language": ["bash"],
            "--code": ["du -sh * | sort -h"],
            "--description": ["Disk usage"],
            "--favorite": ["true"],
            "--tag": ["shell", "disk"],
        },
        None,
    )
    assert snippet_input == {
        "title": "Find large files",
        "language": "bash",
        "code": "du -sh * | sort -h",
        "description": "Disk usage",
        "is_favorite": True,
        "tags": ["shell", "disk"],
    }

    with pytest.raises(LocalError, match="Invalid boolean"):
        commands.build_input("snippets", "create", {"--favorite": ["bad"]}, None)


def test_fuzzy_includes_snippets_commands() -> None:
    ranked = fuzzy.rank_commands("snippets")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("snippets" in text for text in texts)


def test_snippets_generic_cells_render_booleans_and_dates() -> None:
    record = {
        "id": "s1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "title": "Find large files",
            "language": "bash",
            "is_favorite": True,
            "description": "Disk usage",
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.title",
            "payload.language",
            "payload.is_favorite",
            "payload.description",
            "updated_at",
        ],
    ) == ["s1", "Find large files", "bash", "Yes", "Disk usage", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_snippets() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "snippets",
            "owner": "snippets",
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
            "payload": {"title": "Find large files", "language": "bash", "is_favorite": False},
        }
        screen = FormScreen("snippets", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        screen.query_one("#field-is_favorite").value = "true"
        body = screen._build_body()
        assert body["input"] == {"is_favorite": True}
