"""Tests for Bookshelf CLI flags, integer validation, fuzzy entries, and TUI forms."""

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


def test_bookshelf_typed_flags_and_integer_validation() -> None:
    book_input = commands.build_input(
        "bookshelf",
        "create",
        {
            "--title": ["Dune"],
            "--author": ["Frank Herbert"],
            "--status": ["reading"],
            "--current-page": ["0"],
            "--total-pages": ["412"],
            "--rating": ["5"],
            "--started-at": ["2026-12-01"],
            "--tag": ["scifi", "classic"],
        },
        None,
    )
    assert book_input == {
        "title": "Dune",
        "author": "Frank Herbert",
        "status": "reading",
        "current_page": 0,
        "total_pages": 412,
        "rating": 5,
        "started_at": "2026-12-01",
        "tags": ["scifi", "classic"],
    }
    assert isinstance(book_input["current_page"], int)
    assert isinstance(book_input["total_pages"], int)

    with pytest.raises(LocalError, match="greater than 0"):
        commands.build_input("bookshelf", "create", {"--total-pages": ["0"]}, None)

    with pytest.raises(LocalError, match="Invalid integer"):
        commands.build_input("bookshelf", "create", {"--total-pages": ["12.5"]}, None)

    with pytest.raises(LocalError, match="cannot be negative"):
        commands.build_input("bookshelf", "create", {"--current-page": ["-1"]}, None)


def test_fuzzy_includes_bookshelf_commands() -> None:
    ranked = fuzzy.rank_commands("bookshelf")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("bookshelf" in text for text in texts)

    progress_ranked = fuzzy.rank_commands("update page")
    assert any("bookshelf" in cmd.text for _score, cmd in progress_ranked)


def test_bookshelf_generic_cells_humanize_dates() -> None:
    record = {
        "id": "b1",
        "payload": {
            "title": "Dune",
            "author": "Frank Herbert",
            "status": "reading",
            "current_page": 120,
            "total_pages": 412,
            "started_at": "2026-12-01T00:00:00.000Z",
        },
    }
    assert _generic_cells(
        record,
        ["id", "payload.title", "payload.status", "payload.started_at"],
    ) == ["b1", "Dune", "reading", "1 Dec 2026"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_integer_fields_for_bookshelf() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "bookshelf",
            "owner": "bookshelf",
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
                            "status": {
                                "enum": [
                                    "want_to_read",
                                    "reading",
                                    "completed",
                                    "abandoned",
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
                "title": "Dune",
                "author": "Frank Herbert",
                "status": "reading",
                "current_page": 50,
                "total_pages": 412,
                "tags": ["scifi"],
            },
        }
        screen = FormScreen("bookshelf", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "want_to_read|reading|completed|abandoned" in screen.query_one("#field-status").placeholder
        screen.query_one("#field-current_page").value = "120"
        body = screen._build_body()
        assert body["input"] == {"current_page": 120}
