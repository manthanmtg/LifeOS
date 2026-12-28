"""Focused tests for journal CLI flags, Rich tables, TUI views, and fuzzy discovery."""

from __future__ import annotations

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer
from test_render import tty_stream

from lifeos import fuzzy, render
from lifeos.commands import build_input
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.form import FormScreen
from lifeos.ui.screens.human import (
    detail_rows,
    record_hero,
    record_title,
    resource_summary,
    rich_cell,
)


def test_journal_flags() -> None:
    assert build_input(
        "journal",
        "create",
        {
            "--date": ["2026-12-23"],
            "--kind": ["Win"],
            "--mood": ["Great"],
            "--title": ["Shipped it"],
            "--body": ["Finished the migration cleanly."],
            "--place": ["Home"],
            "--tag": ["work", "milestone"],
            "--starred": ["true"],
        },
        None,
    ) == {
        "date": "2026-12-23",
        "kind": "Win",
        "mood": "Great",
        "title": "Shipped it",
        "body": "Finished the migration cleanly.",
        "place": "Home",
        "tags": ["work", "milestone"],
        "starred": True,
    }
    assert build_input("journal", "update", {"--starred": ["false"]}, None) == {"starred": False}


def test_journal_rich_table_and_cells() -> None:
    stream = tty_stream()
    render.rich_table(
        [["j1", "2026-12-23", "Win", "Shipped it", "Great", "True"]],
        [
            "id",
            "payload.date",
            "payload.kind",
            "payload.title",
            "payload.mood",
            "payload.starred",
        ],
        stream=stream,
        resource="journal",
    )
    out = stream.getvalue()
    assert "23 Dec 2026" in out
    assert "Win" in out
    assert "Great" in out
    assert "★ Yes" in out
    assert "True" not in out

    assert rich_cell("payload.starred", True, "True", resource="journal").plain == "★ Yes"
    assert rich_cell("payload.starred", False, "False", resource="journal").plain == "No"
    assert rich_cell("payload.mood", "Low", "Low", resource="journal").plain == "Low"
    assert rich_cell("payload.kind", "Reflection", "Reflection", resource="journal").plain == "Reflection"


def test_journal_title_hero_summary_and_photo_redaction() -> None:
    untitled = {
        "module_type": "journal_entry",
        "is_public": False,
        "updated_at": "2026-12-23T18:00:00.000Z",
        "payload": {
            "date": "2026-12-23",
            "title": "",
            "body": "Quiet afternoon walk.",
            "kind": "Reflection",
            "mood": "Good",
            "place": "Lakefront",
            "starred": True,
            "photo": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
        },
    }
    assert record_title(untitled) == "Reflection · 23 Dec 2026"

    hero = record_hero("journal", untitled).plain
    assert "Reflection · 23 Dec 2026" in hero
    assert "★ Starred" in hero
    assert "Good" in hero
    assert "Lakefront" in hero
    assert "23 Dec 2026" in hero

    rows = dict(detail_rows(untitled))
    assert rows["payload.photo"].startswith("(embedded file,")
    assert "/9j/" not in rows["payload.photo"]

    summary = resource_summary(
        "journal",
        [
            {"payload": {"kind": "Daily", "starred": True}},
            {"payload": {"kind": "Daily", "starred": False}},
            {"payload": {"kind": "Win", "starred": True}},
        ],
        {},
    ).plain
    assert "3 items" in summary
    assert "★ 2 Starred" in summary
    assert "2 Daily" in summary
    assert "1 Win" in summary


def test_journal_fuzzy_commands() -> None:
    list_matches = fuzzy.rank_commands("journal", fuzzy.COMMANDS)
    assert list_matches
    assert list_matches[0][1].text == "lifeos list journal"

    create_matches = fuzzy.rank_commands("write diary", fuzzy.COMMANDS)
    assert create_matches
    assert create_matches[0][1].text.startswith("lifeos create journal")


@pytest.mark.asyncio
async def test_journal_form_uses_multiline_body_and_clears_optional_fields() -> None:
    from textual.widgets import Input, TextArea

    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        screen = FormScreen(
            "journal",
            {"name": "journal", "actions": [{"name": "update", "state": "available"}]},
            {
                "name": "update",
                "state": "available",
                "requiresVersion": True,
                "inputSchema": {
                    "properties": {
                        "kind": {
                            "type": "string",
                            "enum": ["Daily", "Memory", "Reflection", "Gratitude", "Win", "Dream"],
                        },
                        "mood": {
                            "default": None,
                            "anyOf": [
                                {
                                    "type": "string",
                                    "enum": ["Great", "Good", "Okay", "Low", "Rough"],
                                },
                                {"type": "null"},
                            ],
                        },
                    }
                },
            },
            record={
                "id": "j1",
                "version": "v1",
                "payload": {
                    "date": "2026-12-23",
                    "title": "Walk",
                    "body": "Line 1\nLine 2",
                    "kind": "Daily",
                    "mood": "Good",
                    "place": "Park",
                    "tags": ["outdoors"],
                    "starred": False,
                },
            },
        )
        await app.push_screen(screen)
        await pilot.pause()

        body_widget = screen.query_one("#field-body", TextArea)
        assert body_widget.text == "Line 1\nLine 2"
        assert "Great|Good|Okay|Low|Rough" in screen.query_one("#field-mood", Input).placeholder

        screen.query_one("#field-title", Input).value = ""
        screen.query_one("#field-place", Input).value = ""
        screen.query_one("#field-mood", Input).value = ""
        assert screen._build_input() == {"title": "", "place": "", "mood": None}
