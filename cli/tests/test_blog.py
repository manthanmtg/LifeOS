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
    ) == [
        "b1",
        "Release Notes",
        "release-notes",
        "published",
        "5 Dec 2026",
        "4",
        "5 Dec 2026, 10:15",
    ]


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
                        "properties": {"status": {"enum": ["draft", "published", "archived"]}},
                    },
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {
                "title": "Release Notes",
                "slug": "release-notes",
                "status": "draft",
                "excerpt": "Existing summary",
                "cover_image_alt": "Existing description",
            },
        }
        screen = FormScreen("blog", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "draft|published|archived" in screen.query_one("#field-status").placeholder
        assert "(YYYY-MM-DD)" in screen.query_one("#field-published_at").placeholder
        screen.query_one("#field-seo_description").value = "Release summary"
        body = screen._build_body()
        assert body["input"] == {"seo_description": "Release summary"}
        screen.query_one("#field-excerpt").value = ""
        screen.query_one("#field-cover_image_alt").value = ""
        body = screen._build_body()
        assert body["input"]["excerpt"] == ""
        assert body["input"]["cover_image_alt"] == ""
        from lifeos.errors import ServerError
        from lifeos.ui.screens.detail import DetailScreen

        screen._failed(ServerError(code="CONFLICT", message="Changed", status=409))
        screen.action_review_latest()
        await pilot.pause()
        assert isinstance(app.screen, DetailScreen)
        await app.pop_screen()
        await pilot.pause()
        assert screen.query_one("#field-seo_description").value == "Release summary"


def test_blog_markdown_file_preserves_bytes_and_rejects_mixed_inputs(tmp_path):
    from lifeos.commands import build_input
    from lifeos.errors import LocalError

    source = tmp_path / "post.md"
    source.write_bytes("# Hello\r\n\r\n世界\n".encode())
    assert build_input("blog", "create", {"--content-file": [str(source)]}, None) == {
        "content": "# Hello\r\n\r\n世界\n"
    }
    with pytest.raises(LocalError):
        build_input("blog", "create", {"--content-file": ["-"], "--content": ["x"]}, None)


def test_blog_markdown_file_validation(tmp_path):
    source = tmp_path / "invalid.md"
    source.write_bytes(b"\xff")
    with pytest.raises(LocalError, match="Could not read"):
        commands.build_input("blog", "create", {"--content-file": [str(source)]}, None)
    source.write_bytes(b"a" * 1_000_001)
    with pytest.raises(LocalError, match="UTF-16"):
        commands.build_input("blog", "create", {"--content-file": [str(source)]}, None)
    with pytest.raises(LocalError, match="exactly once"):
        commands.build_input("blog", "create", {"--content-file": [str(source), str(source)]}, None)


def test_body_only_exports_exact_utf8_and_rejects_invalid_combinations(capfd):
    from types import SimpleNamespace

    class Client:
        def request(self, *args, **kwargs):
            return {
                "success": True,
                "meta": {"apiVersion": 1},
                "data": {"payload": {"content": "# Hello\r\n世界"}},
            }

    args = SimpleNamespace(resource="blog", id="id", body_only=True, format=None)
    assert commands.cmd_get(args, Client()) == 0
    assert capfd.readouterr().out == "# Hello\r\n世界"
    args.format = "json"
    with pytest.raises(LocalError, match="cannot be combined"):
        commands.cmd_get(args, Client())
    args.format = None
    args.resource = "expenses"
    with pytest.raises(LocalError, match="Blog-only"):
        commands.cmd_get(args, Client())


@pytest.mark.asyncio
async def test_blog_detail_displays_safe_markdown_and_metadata():
    from textual.widgets import DataTable, Markdown

    from lifeos.ui.screens.detail import DetailScreen

    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        screen = DetailScreen(
            "blog",
            {"actions": []},
            {
                "id": "abc",
                "is_public": True,
                "payload": {
                    "title": "Notes",
                    "slug": "notes",
                    "status": "draft",
                    "content": "## Hello\x1b[31m",
                },
            },
        )
        await app.push_screen(screen)
        await pilot.pause()
        assert screen.query_one("#blog-body", Markdown)
        assert screen.query_one("#fields", DataTable).row_count >= 3


def test_blog_content_stdin_and_size_limits(monkeypatch):
    import io
    from types import SimpleNamespace

    monkeypatch.setattr("sys.stdin", SimpleNamespace(buffer=io.BytesIO("line\r\n🪴".encode())))
    assert commands.build_input("blog", "update", {"--content-file": ["-"]}, None) == {
        "content": "line\r\n🪴"
    }
    monkeypatch.setattr("sys.stdin", SimpleNamespace(buffer=io.BytesIO(b"x" * 4_000_001)))
    with pytest.raises(LocalError, match="4,000,000 bytes"):
        commands.build_input("blog", "update", {"--content-file": ["-"]}, None)


def test_body_only_rejects_missing_content():
    from types import SimpleNamespace

    class Client:
        def request(self, *args, **kwargs):
            return {"success": True, "meta": {"apiVersion": 1}, "data": {"payload": {}}}

    with pytest.raises(LocalError, match="did not return"):
        commands.cmd_get(
            SimpleNamespace(resource="blog", id="id", body_only=True, format=None), Client()
        )
