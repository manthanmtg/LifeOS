from test_render import tty_stream

from lifeos import fuzzy, render
from lifeos.commands import build_input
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
