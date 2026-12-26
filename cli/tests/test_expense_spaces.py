"""Focused tests for expense-spaces CLI/TUI presentation and fuzzy discovery."""

from __future__ import annotations

import base64
import io
import sys

from lifeos import fuzzy, output
from lifeos.render import _rich_table_cell, rich_record
from lifeos.ui.screens.human import (
    detail_field_label,
    detail_rows,
    record_hero,
    resource_summary,
    table_header_label,
)


def _tty_stream() -> io.StringIO:
    stream = io.StringIO()
    stream.isatty = lambda: True
    return stream


def _piped_stream() -> io.StringIO:
    stream = io.StringIO()
    stream.isatty = lambda: False
    return stream


def test_rich_record_summarizes_report_download_base64() -> None:
    pdf_bytes = b"%PDF-1.4\n" + (b"x" * 2048)
    encoded = base64.b64encode(pdf_bytes).decode("ascii")
    payload = {
        "filename": "japan-trip-2026-12-26.pdf",
        "content_type": "application/pdf",
        "size": len(pdf_bytes),
        "encoding": "base64",
        "data": encoded,
    }

    stream = _tty_stream()
    rich_record(payload, stream=stream)
    rendered = stream.getvalue()

    assert "japan-trip-2026-12-26.pdf" in rendered
    assert "application/pdf" in rendered
    assert "(embedded file, 2.0 KB)" in rendered
    assert encoded not in rendered


def test_piped_report_download_stays_plain_without_ansi() -> None:
    old_stdout = sys.stdout
    sys.stdout = _piped_stream()
    try:
        output.print_record_result(
            {
                "success": True,
                "data": {
                    "filename": "trip.pdf",
                    "content_type": "application/pdf",
                    "size": 100,
                    "encoding": "base64",
                    "data": "JVBERi0xLjQK",
                },
                "meta": {"apiVersion": 1, "requestId": "req-1"},
            },
            "table",
        )
        rendered = sys.stdout.getvalue()
    finally:
        sys.stdout = old_stdout

    assert "\x1b[" not in rendered
    assert "trip.pdf" in rendered
    assert "JVBERi0xLjQK" in rendered


def test_expense_space_hero_and_summary() -> None:
    space = {
        "id": "space-1",
        "module_type": "expense_space",
        "is_public": False,
        "updated_at": "2026-12-26T10:00:00.000Z",
        "payload": {
            "name": "Japan Trip",
            "currency": "INR",
            "number_format": "indian",
            "status": "active",
            "budget": {"amount": 250000, "cadence": "total"},
            "categories": [
                {
                    "id": "cat-1",
                    "name": "Travel",
                    "is_active": True,
                    "subcategories": [
                        {"id": "sub-1", "name": "Trains", "is_active": True},
                        {"id": "sub-2", "name": "Flights", "is_active": True},
                    ],
                },
                {
                    "id": "cat-2",
                    "name": "Food",
                    "is_active": True,
                    "subcategories": [],
                },
            ],
        },
    }

    hero_text = record_hero("expense-spaces", space).plain
    assert "Japan Trip" in hero_text
    assert "Active" in hero_text
    assert "INR" in hero_text
    assert "Indian" in hero_text
    assert "Budget INR 250,000.00 total" in hero_text
    assert "2 categories" in hero_text

    summary_text = resource_summary("expense-spaces", [space], {}).plain
    assert "1 item" in summary_text
    assert "1 Active" in summary_text
    assert "INR" in summary_text


def test_expense_space_entry_hero_and_multi_currency_summary() -> None:
    entries = [
        {
            "id": "e1",
            "module_type": "expense_space_entry",
            "is_public": False,
            "payload": {
                "amount": 4500,
                "currency": "INR",
                "description": "Shinkansen ticket",
                "paid_to": "JR East",
                "payment_method": "Credit Card",
                "date": "2026-12-05",
            },
        },
        {
            "id": "e2",
            "module_type": "expense_space_entry",
            "is_public": False,
            "payload": {
                "amount": 1500.5,
                "currency": "INR",
                "description": "Ramen",
                "paid_to": "jr east",
                "payment_method": "Cash",
                "date": "2026-12-06",
            },
        },
        {
            "id": "e3",
            "module_type": "expense_space_entry",
            "is_public": False,
            "payload": {
                "amount": 40,
                "currency": "USD",
                "description": "eSIM",
                "paid_to": "Airalo",
                "payment_method": "Credit Card",
                "date": "2026-12-04",
            },
        },
    ]

    hero_text = record_hero("expense-spaces.entries", entries[0]).plain
    assert "Shinkansen ticket" in hero_text
    assert "INR 4,500.00" in hero_text
    assert "JR East" in hero_text
    assert "Credit Card" in hero_text
    assert "5 Dec 2026" in hero_text

    summary_text = resource_summary("expense-spaces.entries", entries, {}).plain
    assert "3 items" in summary_text
    assert "INR 6,000.50" in summary_text
    assert "USD 40.00" in summary_text
    assert "2 payees" in summary_text


def test_expense_space_detail_labels_subcategories_and_number_format() -> None:
    assert table_header_label("payload.subcategory_id") == "Subcategory"
    assert table_header_label("payload.receipt_url") == "Receipt URL"
    assert detail_field_label("payload.budget.amount") == "Budget · Amount"
    assert detail_field_label("payload.budget.cadence") == "Budget · Cadence"

    cell = _rich_table_cell("payload.number_format", "indian")
    assert cell.plain == "Indian"
    assert cell.style == "cyan"

    rows = dict(
        detail_rows(
            {
                "payload": {
                    "categories": [
                        {
                            "id": "cat-1",
                            "name": "Travel",
                            "is_active": True,
                            "subcategories": [
                                {"id": "s1", "name": "Trains", "is_active": True},
                                {"id": "s2", "name": "Flights", "is_active": True},
                                {"id": "s3", "name": "Buses", "is_active": True},
                                {"id": "s4", "name": "Metro", "is_active": True},
                                {"id": "s5", "name": "Taxi", "is_active": True},
                            ],
                        }
                    ]
                }
            }
        )
    )
    assert "Subcategories: Trains, Flights, Buses, Metro, +1 more" in rows[
        "payload.categories_1"
    ]


def test_expense_space_fuzzy_commands_present() -> None:
    templates = {cmd.text for cmd in fuzzy.COMMANDS}
    assert "lifeos run expense-spaces analytics <ID>" in templates
    assert "lifeos run expense-spaces report-download <ID>" in templates
