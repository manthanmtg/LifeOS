"""Tests for Slides CLI typed flags, global --format isolation, fuzzy entries, and TUI forms."""

from __future__ import annotations

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer

from lifeos import commands, fuzzy
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.main import build_parser, collect_typed_flags
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.form import FormScreen


def test_slides_typed_flags_avoid_global_format_collision() -> None:
    parser = build_parser()
    args, extra = parser.parse_known_args(
        [
            "create",
            "slides",
            "--title",
            "Architecture Talk",
            "--deck-format",
            "pdf",
            "--visibility",
            "public",
            "--topic",
            "systems",
            "--tag",
            "talks",
            "--format",
            "json",
        ]
    )
    assert args.format == "json"
    flags = collect_typed_flags(extra)
    payload = commands.build_input("slides", "create", flags, None)
    assert payload == {
        "title": "Architecture Talk",
        "format": "pdf",
        "visibility": "public",
        "topic": "systems",
        "tags": ["talks"],
    }

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("slides", "create", {"--format": ["pdf"]}, None)


def test_slides_run_action_typed_flags() -> None:
    link_payload = commands.build_input(
        "slides",
        "link",
        {
            "--deck-url": ["https://example.com/deck"],
            "--deck-format": ["google_slides"],
            "--embed-enabled": ["true"],
        },
        None,
    )
    assert link_payload == {
        "deck_url": "https://example.com/deck",
        "format": "google_slides",
        "embed_enabled": True,
    }

    visibility_payload = commands.build_input(
        "slides",
        "set-visibility",
        {"--visibility": ["link_only"]},
        None,
    )
    assert visibility_payload == {"visibility": "link_only"}

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("slides", "link", {"--bad": ["x"]}, None)

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("slides", "set-visibility", {"--bad": ["x"]}, None)


def test_fuzzy_includes_slides_commands() -> None:
    for query, expected in (
        ("marp slides", "list slides --filter format"),
        ("public decks", "list slides --filter visibility"),
        ("attach deck url", "run slides link"),
        ("download deck", "run slides download"),
        ("make slides public", "run slides set-visibility"),
    ):
        ranked = fuzzy.rank_commands(query)
        assert any(expected in cmd.text for _score, cmd in ranked), query


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_slides_actions() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "slides",
            "owner": "slides",
            "actions": [
                {
                    "name": "link",
                    "verb": "run",
                    "method": "POST",
                    "requiresId": True,
                    "requiresVersion": True,
                    "inputSchema": {
                        "type": "object",
                        "required": ["deck_url"],
                        "properties": {
                            "deck_url": {"type": "string"},
                            "format": {"enum": ["url", "google_slides", "pdf"]},
                            "embed_enabled": {"type": "boolean"},
                        },
                    },
                    "state": "available",
                },
                {
                    "name": "set-visibility",
                    "verb": "run",
                    "method": "POST",
                    "requiresId": True,
                    "requiresVersion": True,
                    "inputSchema": {
                        "type": "object",
                        "required": ["visibility"],
                        "properties": {
                            "visibility": {"enum": ["public", "private", "link_only"]},
                        },
                    },
                    "state": "available",
                },
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {
                "title": "Architecture Talk",
                "format": "url",
                "visibility": "private",
            },
        }
        link_screen = FormScreen("slides", entry, entry["actions"][0], record=record)
        await app.push_screen(link_screen)
        await pilot.pause()
        assert "url|google_slides|pdf" in link_screen.query_one("#field-format").placeholder
        link_screen.query_one("#field-deck_url").value = "https://example.com/deck"
        link_screen.query_one("#field-format").value = "google_slides"
        link_screen.query_one("#field-embed_enabled").value = "true"
        assert link_screen._build_body()["input"] == {
            "deck_url": "https://example.com/deck",
            "format": "google_slides",
            "embed_enabled": True,
        }

        visibility_screen = FormScreen("slides", entry, entry["actions"][1], record=record)
        await app.push_screen(visibility_screen)
        await pilot.pause()
        assert (
            "public|private|link_only"
            in visibility_screen.query_one("#field-visibility").placeholder
        )
        visibility_screen.query_one("#field-visibility").value = "public"
        assert visibility_screen._build_body()["input"] == {"visibility": "public"}
