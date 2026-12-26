import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer
from test_render import tty_stream

from lifeos import fuzzy, render
from lifeos.commands import build_input
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.human import record_hero, resource_summary


def test_notes_flags():
    assert build_input("notes", "create", {"--name": ["Plan"], "--tag": ["a", "b"]}, None) == {
        "name": "Plan",
        "tags": ["a", "b"],
    }
    assert build_input("notes", "update", {"--pinned": ["false"]}, None) == {"pinned": False}
    assert build_input("notes", "append", {"--text": ["next"]}, None) == {"text": "next"}


def test_notes_rich_table_styles_pinned_and_dashboard():
    stream = tty_stream()
    render.rich_table(
        [["n1", "Launch", "work", "True", "False"]],
        ["id", "payload.name", "payload.tags", "payload.pinned", "payload.dashboard"],
        stream=stream,
    )
    out = stream.getvalue()
    assert "Launch" in out
    assert "Yes" in out
    assert "No" in out
    assert "True" not in out
    assert "False" not in out


def test_notes_hero_and_summary():
    note = {
        "module_type": "note",
        "is_public": False,
        "updated_at": "2026-12-22T10:00:00.000Z",
        "payload": {
            "name": "Launch plan",
            "pinned": True,
            "dashboard": True,
            "files": [{"id": "f1", "name": "spec.pdf", "size": 2048}],
        },
    }
    hero = record_hero("notes", note).plain
    assert "Launch plan" in hero
    assert "Pinned" in hero
    assert "Dashboard" in hero
    assert "1 file" in hero

    summary = resource_summary(
        "notes",
        [
            {"payload": {"name": "A", "pinned": True, "dashboard": False}},
            {"payload": {"name": "B", "pinned": False, "dashboard": True}},
        ],
        {},
    ).plain
    assert "2 items" in summary
    assert "1 Pinned" in summary
    assert "1 Dashboard" in summary


def test_notes_fuzzy_commands():
    list_matches = fuzzy.rank_commands("notes", fuzzy.COMMANDS)
    assert list_matches
    assert list_matches[0][1].text == "lifeos list notes"

    append_matches = fuzzy.rank_commands("append note", fuzzy.COMMANDS)
    assert append_matches
    assert append_matches[0][1].text.startswith("lifeos run notes append")

    search_matches = fuzzy.rank_commands("search notes", fuzzy.COMMANDS)
    assert search_matches
    assert search_matches[0][1].text.startswith("lifeos list notes --filter search")


@pytest.mark.asyncio
async def test_notes_detail_renders_safe_markdown_body():
    from textual.widgets import DataTable, Markdown

    from lifeos.ui.screens.detail import DetailScreen

    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        screen = DetailScreen(
            "notes",
            {"actions": []},
            {
                "id": "note-1",
                "is_public": False,
                "payload": {
                    "name": "Launch plan",
                    "tags": ["work"],
                    "pinned": True,
                    "dashboard": False,
                    "body": "# Plan\n\n- Step 1\x1b[31m\n- Step 2",
                },
            },
        )
        await app.push_screen(screen)
        await pilot.pause()
        markdown = screen.query_one("#note-body", Markdown)
        assert markdown is not None
        assert "\x1b" not in (markdown.source or "")
        table = screen.query_one("#fields", DataTable)
        labels = [str(table.get_row_at(i)[0]) for i in range(table.row_count)]
        assert "Body" not in labels
        assert "Name" in labels


@pytest.mark.asyncio
async def test_notes_form_uses_multiline_textarea_and_clears_body():
    from textual.widgets import Input, TextArea

    from lifeos.ui.screens.form import FormScreen, LocalFormError

    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    record = {
        "id": "note-1",
        "version": "v1",
        "payload": {
            "name": "Launch plan",
            "body": "Line 1\nLine 2",
            "tags": ["work"],
            "pinned": False,
            "dashboard": False,
        },
    }
    update_action = {"name": "update", "verb": "update", "requiresVersion": True}
    append_action = {"name": "append", "verb": "run", "requiresVersion": True}

    async with app.run_test() as pilot:
        update_screen = FormScreen("notes", {"actions": [update_action]}, update_action, record=record)
        await app.push_screen(update_screen)
        await pilot.pause()

        body_area = update_screen.query_one("#field-body", TextArea)
        assert body_area.text == "Line 1\nLine 2"
        with pytest.raises(LocalFormError, match="No changes"):
            update_screen._build_input()

        body_area.text = "Line 1\nLine 2\nLine 3"
        assert update_screen._build_input() == {"body": "Line 1\nLine 2\nLine 3"}

        body_area.text = ""
        assert update_screen._build_input() == {"body": ""}

        update_screen.query_one("#field-name", Input).value = "Renamed plan"
        assert update_screen._build_input() == {"name": "Renamed plan", "body": ""}

        append_screen = FormScreen("notes", {"actions": [append_action]}, append_action, record=record)
        await app.push_screen(append_screen)
        await pilot.pause()

        text_area = append_screen.query_one("#field-text", TextArea)
        text_area.text = "First para\n\nSecond para"
        assert append_screen._build_input() == {"text": "First para\n\nSecond para"}
