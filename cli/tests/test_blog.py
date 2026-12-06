"""Tests for Blog CLI typed flags, fuzzy entries, and TUI presentation."""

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


def test_blog_typed_flags() -> None:
    post_input = commands.build_input(
        "blog",
        "create",
        {
            "--title": ["Release Notes"],
            "--slug": ["release-notes"],
            "--content": ["Hello world"],
            "--status": ["draft"],
            "--published-at": ["2026-12-05"],
            "--reading-time": ["4"],
            "--tag": ["release", "cli"],
        },
        None,
    )
    assert post_input == {
        "title": "Release Notes",
        "slug": "release-notes",
        "content": "Hello world",
        "status": "draft",
        "published_at": "2026-12-05",
        "estimated_reading_time": 4,
        "tags": ["release", "cli"],
    }

    with pytest.raises(LocalError, match="greater than 0"):
        commands.build_input("blog", "create", {"--reading-time": ["0"]}, None)


def test_fuzzy_includes_blog_commands() -> None:
    ranked = fuzzy.rank_commands("blog")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("blog" in text for text in texts)


def test_blog_generic_cells_humanize_dates() -> None:
    record = {
        "id": "b1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "title": "Release Notes",
            "slug": "release-notes",
            "status": "published",
            "published_at": "2026-12-05T00:00:00.000Z",
            "estimated_reading_time": 4,
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.title",
            "payload.slug",
            "payload.status",
            "payload.published_at",
            "payload.estimated_reading_time",
            "updated_at",
        ],
    ) == ["b1", "Release Notes", "release-notes", "published", "5 Dec 2026", "4", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_blog() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "blog",
            "owner": "blog",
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
                            "status": {"enum": ["draft", "published", "archived"]}
                        },
                    },
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {"title": "Release Notes", "slug": "release-notes", "status": "draft"},
        }
        screen = FormScreen("blog", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "draft|published|archived" in screen.query_one("#field-status").placeholder
        assert "(YYYY-MM-DD)" in screen.query_one("#field-published_at").placeholder
        screen.query_one("#field-seo_description").value = "Release summary"
        body = screen._build_body()
        assert body["input"] == {"seo_description": "Release summary"}
