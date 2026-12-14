"""Tests for Warranty CLI typed flags, fuzzy entries, Rich CLI, and TUI presentation."""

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
    detail_rows,
    record_hero,
    resource_summary,
    rich_cell,
    table_header_label,
)
from lifeos.ui.screens.records import _action_label, _generic_cells


def test_warranty_typed_flags() -> None:
    created = commands.build_input(
        "warranty",
        "create",
        {
            "--name": ["MacBook Pro"],
            "--category": ["computer"],
            "--brand": ["Apple"],
            "--model": ["M4 Pro"],
            "--serial-number": ["SN-123"],
            "--seller": ["Apple Store"],
            "--location": ["Desk"],
            "--purchase-date": ["2026-11-01"],
            "--purchase-price": ["2499.5"],
            "--order-number": ["ORD-99"],
            "--currency": ["USD"],
            "--ownership": ["owned"],
            "--notes": ["AppleCare+"],
        },
        None,
    )
    assert created == {
        "name": "MacBook Pro",
        "category": "computer",
        "brand": "Apple",
        "model": "M4 Pro",
        "serial_number": "SN-123",
        "seller": "Apple Store",
        "location": "Desk",
        "purchase_date": "2026-11-01",
        "purchase_price": 2499.5,
        "order_number": "ORD-99",
        "currency": "USD",
        "ownership_status": "owned",
        "notes": "AppleCare+",
    }

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("warranty", "create", {"--unknown": ["x"]}, None)

    with pytest.raises(LocalError, match="cannot be negative"):
        commands.build_input("warranty", "create", {"--purchase-price": ["-1"]}, None)


def test_warranty_missing_input_error_lists_typed_flags() -> None:
    entry = {
        "name": "create",
        "verb": "create",
        "state": "available",
        "inputSchema": {
            "type": "object",
            "required": ["name"],
            "properties": {
                "name": {"type": "string"},
                "category": {
                    "type": "string",
                    "enum": ["appliance", "electronics", "computer", "mobile", "home", "other"],
                },
                "order_number": {"type": "string"},
                "currency": {"type": "string"},
                "coverages": {"type": "array"},
            },
        },
    }
    text = str(commands.missing_input_error("create", "warranty", entry))
    assert "--name <text>" in text
    assert "--order-number <text>" in text
    assert "--currency <text>" in text
    assert "--input FILE|-" in text


def test_fuzzy_includes_warranty_commands() -> None:
    assert any("list warranty" in cmd.text for _, cmd in fuzzy.rank_commands("warranties"))
    assert any("create warranty" in cmd.text for _, cmd in fuzzy.rank_commands("add warranty"))
    assert any(
        "run warranty archive" in cmd.text for _, cmd in fuzzy.rank_commands("archive warranty")
    )
    assert any(
        "run warranty unarchive" in cmd.text for _, cmd in fuzzy.rank_commands("restore warranty")
    )


def test_warranty_human_presentation_and_rich_cells() -> None:
    assert table_header_label("payload.ownership_status") == "Ownership"
    assert table_header_label("payload.archived") == "Archived"
    assert table_header_label("payload.serial_number") == "Serial no."
    assert table_header_label("payload.purchase_date") == "Purchased"
    assert table_header_label("payload.purchase_price") == "Price"
    assert table_header_label("payload.order_number") == "Order no."

    assert rich_cell("payload.ownership_status", "owned", "owned").plain == "Owned"
    assert rich_cell("payload.ownership_status", "owned", "owned").style == "green"
    assert rich_cell("payload.ownership_status", "sold", "sold").plain == "Sold"
    assert rich_cell("payload.ownership_status", "sold", "sold").style == "yellow"
    assert rich_cell("payload.ownership_status", "retired", "retired").plain == "Retired"
    assert rich_cell("payload.ownership_status", "retired", "retired").style == "dim"

    assert rich_cell("payload.archived", True, "Yes").plain == "Yes"
    assert rich_cell("payload.archived", True, "Yes").style == "yellow"
    assert rich_cell("payload.archived", False, "No").plain == "No"
    assert rich_cell("payload.archived", False, "No").style == "dim"

    record = {
        "id": "w1",
        "is_public": False,
        "updated_at": "2026-12-05T10:00:00.000Z",
        "payload": {
            "name": "MacBook Pro",
            "brand": "Apple",
            "category": "computer",
            "ownership_status": "owned",
            "archived": True,
            "purchase_date": "2026-11-01",
            "linked_bills": [
                {
                    "id": "11111111-1111-4111-8111-111111111111",
                    "bill_id": "665f2a000000000000000001",
                    "name_snapshot": "MacBook Invoice",
                }
            ],
        },
    }
    hero = record_hero("warranty", record).plain
    assert "MacBook Pro" in hero
    assert "Owned" in hero
    assert "Archived" in hero
    assert "Apple" in hero

    rows = dict(detail_rows(record))
    assert rows["payload.linked_bills_1"] == "MacBook Invoice"
    assert "665f2a000000000000000001" not in rows["payload.linked_bills_1"]

    summary = resource_summary(
        "warranty",
        [
            {"payload": {"ownership_status": "owned", "archived": False}},
            {"payload": {"ownership_status": "retired", "archived": True}},
        ],
        {},
    ).plain
    assert "2 items" in summary
    assert "1 Owned" in summary
    assert "1 Retired" in summary
    assert "1 Archived" in summary

    assert _generic_cells(
        record,
        ["id", "payload.name", "payload.ownership_status", "payload.archived", "updated_at"],
    ) == ["w1", "MacBook Pro", "owned", "Yes", "5 Dec 2026, 10:00"]

    rich_stream = tty_stream()
    render.rich_table(
        [["MacBook Pro", "owned", "False"]],
        ["payload.name", "payload.ownership_status", "payload.archived"],
        stream=rich_stream,
    )
    rich_out = rich_stream.getvalue()
    assert "Ownership" in rich_out
    assert "Owned" in rich_out
    assert "Archived" in rich_out
    assert "No" in rich_out

    plain_stream = io.StringIO()
    output.render_table(
        [record],
        ["payload.name", "payload.ownership_status", "payload.archived"],
        stream=plain_stream,
    )
    plain_out = plain_stream.getvalue()
    assert "\x1b[" not in plain_out
    assert "| payload.name | payload.ownership_status | payload.archived |" in plain_out
    assert "MacBook Pro" in plain_out
    assert "owned" in plain_out
    assert "True" in plain_out

    action_text = _action_label(
        {
            "name": "archive",
            "examples": [{"title": "Archive a warranty item"}],
        }
    ).plain
    assert "archive" in action_text
    assert "Archive a warranty item" in action_text


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_warranty() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "warranty",
            "owner": "warranty",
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
                            "category": {
                                "enum": [
                                    "appliance",
                                    "electronics",
                                    "computer",
                                    "mobile",
                                    "home",
                                    "other",
                                ]
                            },
                            "ownership_status": {"enum": ["owned", "sold", "retired"]},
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
                "name": "MacBook Pro",
                "category": "computer",
                "ownership_status": "owned",
                "currency": "INR",
            },
        }
        screen = FormScreen("warranty", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        assert "(YYYY-MM-DD)" in screen.query_one("#field-purchase_date").placeholder
        assert "owned|sold|retired" in screen.query_one("#field-ownership_status").placeholder
        screen.query_one("#field-order_number").value = "ORD-42"
        screen.query_one("#field-currency").value = "USD"
        body = screen._build_body()
        assert body["input"] == {"order_number": "ORD-42", "currency": "USD"}
