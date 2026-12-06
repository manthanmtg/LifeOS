"""Tests for first-class Wishlist support in the Python CLI and TUI."""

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


def test_wishlist_typed_flags_and_nonneg_numbers() -> None:
    list_input = commands.build_input(
        "wishlist",
        "create",
        {
            "--title": ["Desk Setup"],
            "--budget": ["0"],
            "--currency": ["USD"],
            "--archived": ["false"],
        },
        None,
    )
    assert list_input == {
        "title": "Desk Setup",
        "budget": 0.0,
        "currency": "USD",
        "is_archived": False,
    }

    item_input = commands.build_input(
        "wishlist.items",
        "create",
        {
            "--title": ["Split Keyboard"],
            "--list-id": ["6933a2f4c1b2e8f9a0b3c4d5"],
            "--list-name": ["Desk Setup"],
            "--create-list": ["true"],
            "--price": ["280"],
            "--target-price": ["240"],
            "--priority": ["must_have"],
            "--status": ["wanted"],
            "--tag": ["ergonomic", "desk"],
        },
        None,
    )
    assert item_input == {
        "title": "Split Keyboard",
        "list_id": "6933a2f4c1b2e8f9a0b3c4d5",
        "list_name": "Desk Setup",
        "create_list_if_missing": True,
        "price": 280.0,
        "target_price": 240.0,
        "priority": "must_have",
        "status": "wanted",
        "tags": ["ergonomic", "desk"],
    }


def test_wishlist_flag_validation_errors() -> None:
    with pytest.raises(LocalError, match="cannot be negative"):
        commands.parse_nonneg_number("-5")

    with pytest.raises(LocalError, match="Invalid number"):
        commands.parse_nonneg_number("abc")

    with pytest.raises(LocalError, match="Invalid boolean"):
        commands.parse_bool_flag("maybe")


def test_wishlist_missing_input_error_lists_typed_flags() -> None:
    error = commands.missing_input_error(
        "create",
        "wishlist.items",
        {
            "inputSchema": {
                "required": ["title"],
                "properties": {
                    "title": {"type": "string"},
                    "price": {"type": "number"},
                    "priority": {"enum": ["low", "medium", "high", "must_have"]},
                },
            },
            "examples": [{"command": 'lifeos create wishlist.items --title "Chair"'}],
        },
    )
    assert "--title <text>" in error.message
    assert "--price <number>" in error.message
    assert "--priority <low|medium|high|must_have>" in error.message


def test_fuzzy_includes_wishlist_commands() -> None:
    ranked = fuzzy.rank_commands("wishlist")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("wishlist" in text for text in texts)


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_wishlist_items() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "wishlist.items",
            "owner": "wishlist",
            "actions": [
                {
                    "name": "update",
                    "verb": "update",
                    "method": "POST",
                    "requiresId": True,
                    "requiresVersion": True,
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {
                "title": "Split Keyboard",
                "price": 280,
                "priority": "high",
                "tags": ["ergonomic"],
            },
        }
        screen = FormScreen("wishlist.items", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert screen.query_one("#field-title").value == "Split Keyboard"
        assert screen.query_one("#field-price").value == "280"
        screen.query_one("#field-price").value = "0"
        body = screen._build_body()
        assert body["input"] == {"price": 0.0}
