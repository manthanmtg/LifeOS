"""Tests for Binge CLI typed flags, fuzzy entries, Rich CLI, and TUI presentation."""

from __future__ import annotations

import io

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer
from test_render import tty_stream

from lifeos import commands, fuzzy, output, render
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.form import FormScreen
from lifeos.ui.screens.human import (
    record_hero,
    resource_summary,
    rich_cell,
    table_header_label,
)
from lifeos.ui.screens.records import _generic_cells, rich_generic_cells


def test_binge_typed_flags() -> None:
    created = commands.build_input(
        "binge",
        "create",
        {
            "--title": ["Andor"],
            "--type": ["series"],
            "--status": ["watching"],
            "--rating": ["10"],
            "--genre": ["Sci-Fi"],
            "--platform": ["Disney+"],
            "--year": ["2022"],
            "--recommended-by": ["Alex"],
            "--rewatched": ["true"],
            "--rewatch-count": ["1"],
            "--current-season": ["2"],
            "--current-episode": ["4"],
            "--total-seasons": ["2"],
            "--notes": ["Weekly watch"],
        },
        None,
    )
    assert created == {
        "title": "Andor",
        "type": "series",
        "status": "watching",
        "rating": 10,
        "genre": "Sci-Fi",
        "platform": "Disney+",
        "year": 2022,
        "recommended_by": "Alex",
        "rewatched": True,
        "rewatch_count": 1,
        "current_season": 2,
        "current_episode": 4,
        "total_seasons": 2,
        "notes": "Weekly watch",
    }

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("binge", "create", {"--unknown": ["x"]}, None)

    with pytest.raises(LocalError, match="greater than 0"):
        commands.build_input("binge", "create", {"--rating": ["0"]}, None)


def test_binge_missing_input_error_lists_typed_flags() -> None:
    entry = {
        "name": "create",
        "verb": "create",
        "state": "available",
        "inputSchema": {
            "type": "object",
            "required": ["title"],
            "properties": {
                "title": {"type": "string"},
                "type": {
                    "type": "string",
                    "enum": ["movie", "series", "documentary", "anime"],
                },
                "status": {
                    "type": "string",
                    "enum": ["to_watch", "watching", "completed", "dropped"],
                },
                "platform": {"type": "string"},
            },
        },
    }
    text = str(commands.missing_input_error("create", "binge", entry))
    assert "--title <text>" in text
    assert "--platform <text>" in text
    assert "--input FILE|-" in text


def test_fuzzy_includes_binge_commands() -> None:
    assert any("list binge" in cmd.text for _, cmd in fuzzy.rank_commands("watchlist"))
    assert any(
        "list binge --filter status" in cmd.text
        for _, cmd in fuzzy.rank_commands("currently watching")
    )
    assert any(
        "list binge --filter type" in cmd.text
        for _, cmd in fuzzy.rank_commands("filter anime")
    )
    assert any("create binge" in cmd.text for _, cmd in fuzzy.rank_commands("add movie"))
    assert any(
        "update binge" in cmd.text for _, cmd in fuzzy.rank_commands("rate show")
    )
    assert any(
        "run binge summary" in cmd.text
        for _, cmd in fuzzy.rank_commands("what to watch next")
    )


def test_binge_human_presentation_and_rich_cells() -> None:
    assert table_header_label("payload.current_season") == "Season"
    assert table_header_label("payload.current_episode") == "Episode"
    assert table_header_label("payload.total_seasons") == "Seasons"
    assert table_header_label("payload.rewatch_count") == "Rewatches"

    assert rich_cell("payload.status", "watching", "watching").plain == "Watching"
    assert rich_cell("payload.status", "watching", "watching").style == "bold cyan"
    assert rich_cell("payload.status", "to_watch", "to_watch").plain == "To watch"
    assert rich_cell("payload.status", "to_watch", "to_watch").style == "dim"
    assert rich_cell("payload.status", "dropped", "dropped").plain == "Dropped"
    assert rich_cell("payload.status", "dropped", "dropped").style == "red"
    assert rich_cell("payload.status", "completed", "completed").plain == "Completed"
    assert rich_cell("payload.status", "completed", "completed").style == "bold green"

    # Binge uses a 1-10 rating scale even when score <= 5; default keeps 5-star scale.
    assert rich_cell("payload.rating", 4, "4", resource="binge").plain == "★ 4/10"
    assert rich_cell("payload.rating", 9, "9", resource="binge").plain == "★ 9/10"
    assert rich_cell("payload.rating", 9, "9").plain == "★ 9/10"
    assert rich_cell("payload.rating", 4, "4").plain == "★★★★☆"

    record = {
        "id": "b1",
        "module_type": "binge_item",
        "is_public": False,
        "updated_at": "2026-12-05T10:00:00.000Z",
        "payload": {
            "title": "Andor",
            "type": "series",
            "status": "watching",
            "rating": 4,
            "platform": "Disney+",
            "genre": "Sci-Fi",
            "year": 2022,
            "current_season": 2,
            "current_episode": 4,
            "rewatched": False,
        },
    }
    hero = record_hero("binge", record).plain
    assert "Andor" in hero
    assert "Watching" in hero
    assert "Disney+" in hero
    assert "Sci-Fi" in hero
    assert "Series" in hero
    assert "2022" in hero
    assert "S2E4" in hero
    assert "★ 4/10" in hero

    summary = resource_summary(
        "binge",
        [
            {"payload": {"status": "watching", "rating": 9}},
            {"payload": {"status": "completed", "rating": 7}},
            {"payload": {"status": "to_watch"}},
        ],
        {},
    ).plain
    assert "3 items" in summary
    assert "1 Watching" in summary
    assert "1 Completed" in summary
    assert "1 To watch" in summary
    assert "★ 8.0/10 avg" in summary

    cols = [
        "id",
        "payload.title",
        "payload.type",
        "payload.status",
        "payload.rating",
        "payload.platform",
        "updated_at",
    ]
    assert _generic_cells(record, cols) == [
        "b1",
        "Andor",
        "series",
        "watching",
        "4",
        "Disney+",
        "5 Dec 2026, 10:00",
    ]
    rich_row = [t.plain for t in rich_generic_cells(record, cols[1:], resource="binge")]
    assert rich_row == ["Andor", "Series", "Watching", "★ 4/10", "Disney+", "5 Dec 2026, 10:00"]

    rich_stream = tty_stream()
    output.render_table([record], cols[1:], stream=rich_stream, resource="binge")
    rich_out = rich_stream.getvalue()
    assert "Andor" in rich_out
    assert "★ 4/10" in rich_out
    assert "Platform" in rich_out

    plain_stream = io.StringIO()
    output.render_table([record], cols[1:], stream=plain_stream, resource="binge")
    plain_out = plain_stream.getvalue()
    assert "\x1b[" not in plain_out
    assert "| payload.title | payload.type | payload.status | payload.rating | payload.platform | updated_at" in plain_out
    assert "watching" in plain_out
    assert "4" in plain_out

    record_stream = tty_stream()
    render.rich_record(record, stream=record_stream)
    record_out = record_stream.getvalue()
    assert "Andor" in record_out
    assert "★ 4/10" in record_out


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_binge() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "binge",
            "owner": "binge",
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
                            "type": {"enum": ["movie", "series", "documentary", "anime"]},
                            "status": {"enum": ["to_watch", "watching", "completed", "dropped"]},
                            "rating": {"type": "integer", "minimum": 1, "maximum": 10},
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
                "title": "Andor",
                "type": "series",
                "status": "watching",
                "platform": "Disney+",
                "current_season": 2,
                "current_episode": 4,
            },
        }
        screen = FormScreen("binge", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "movie|series|documentary|anime" in screen.query_one("#field-type").placeholder
        assert "to_watch|watching|completed|dropped" in screen.query_one("#field-status").placeholder
        assert "(1–10)" in screen.query_one("#field-rating").placeholder
        screen.query_one("#field-status").value = "completed"
        screen.query_one("#field-rating").value = "9"
        body = screen._build_body()
        assert body["input"] == {"status": "completed", "rating": 9}
