"""Focused tests for lending CLI/TUI presentation and fuzzy discovery."""

from __future__ import annotations

import io

from lifeos import fuzzy, render
from lifeos.ui.screens.human import (
    detail_rows,
    format_paise,
    is_dateish_key,
    record_hero,
    resource_summary,
    rich_cell,
    table_header_label,
)
from lifeos.ui.theme import DOMAIN_STATUS_STYLE


def test_lending_labels_dates_and_status_styles() -> None:
    assert table_header_label("payload.borrower_name") == "Borrower"
    assert table_header_label("payload.lent_on") == "Lent on"
    assert table_header_label("payload.due_on") == "Due on"
    assert table_header_label("payload.paid_on") == "Paid on"
    assert is_dateish_key("payload.lent_on") is True
    assert is_dateish_key("payload.due_on") is True
    assert is_dateish_key("payload.paid_on") is True
    assert DOMAIN_STATUS_STYLE["open"] == "bold yellow"
    assert DOMAIN_STATUS_STYLE["settled"] == "bold green"


def test_lending_paise_formatting_is_scoped_to_lending() -> None:
    assert format_paise(100000) == "INR 1,000.00"
    assert format_paise(0) == "INR 0.00"
    assert format_paise(True) is None
    assert format_paise("not-a-number") is None

    lending_cell = rich_cell("payload.principal", 125050, "125050", resource="lending")
    assert lending_cell.plain == "INR 1,250.50"
    assert lending_cell.style == "cyan"

    emi_cell = rich_cell("payload.principal", 125050, "125050", resource="emi-tracker")
    assert emi_cell.plain == "125050"

    rich_table_cell = render._rich_table_cell(
        "payload.principal", "250000", resource="lending"
    )
    assert rich_table_cell.plain == "INR 2,500.00"
    assert rich_table_cell.style == "cyan"

    other_table_cell = render._rich_table_cell(
        "payload.principal", "250000", resource="emi-tracker"
    )
    assert other_table_cell.plain == "250000"


def test_lending_record_hero_open_and_settled() -> None:
    open_loan = {
        "id": "loan-1",
        "module_type": "lending_loan",
        "is_public": False,
        "updated_at": "2026-12-30T10:00:00.000Z",
        "payload": {
            "borrower_id": "507f1f77bcf86cd799439011",
            "borrower_name": "Arjun Rao",
            "principal": 100000,
            "lent_on": "2026-12-01",
            "due_on": "2026-12-31",
            "repayments": [
                {
                    "id": "11111111-1111-4111-8111-111111111111",
                    "amount": 40000,
                    "paid_on": "2026-12-10",
                    "note": "Partial cash",
                }
            ],
        },
    }

    hero_text = record_hero("lending", open_loan).plain
    assert "Arjun Rao" in hero_text
    assert "Open" in hero_text
    assert "INR 1,000.00" in hero_text
    assert "Outstanding INR 600.00" in hero_text
    assert "Lent 1 Dec 2026" in hero_text
    assert "Due 31 Dec 2026" in hero_text
    assert "1 repayment" in hero_text

    settled_loan = {
        **open_loan,
        "payload": {
            **open_loan["payload"],
            "repayments": [
                {
                    "id": "11111111-1111-4111-8111-111111111111",
                    "amount": 100000,
                    "paid_on": "2026-12-15",
                }
            ],
        },
    }
    settled_hero = record_hero("lending", settled_loan).plain
    assert "Settled" in settled_hero
    assert "Outstanding" not in settled_hero


def test_lending_detail_rows_and_rich_record_format_amounts_and_dates() -> None:
    loan = {
        "id": "loan-1",
        "module_type": "lending_loan",
        "is_public": False,
        "version": "v1",
        "updated_at": "2026-12-30T10:00:00.000Z",
        "payload": {
            "borrower_id": "507f1f77bcf86cd799439011",
            "borrower_name": "Arjun Rao",
            "principal": 100000,
            "lent_on": "2026-12-01",
            "due_on": "2026-12-31",
            "repayments": [
                {
                    "id": "11111111-1111-4111-8111-111111111111",
                    "amount": 40000,
                    "paid_on": "2026-12-10",
                    "note": "Partial cash",
                }
            ],
        },
    }

    rows = dict(detail_rows(loan))
    assert rows["payload.principal"] == "INR 1,000.00"
    assert rows["payload.lent_on"] == "1 Dec 2026"
    assert rows["payload.due_on"] == "31 Dec 2026"
    assert rows["payload.repayments_1"] == "INR 400.00 · 10 Dec 2026 · Partial cash"

    buf = io.StringIO()
    render.rich_record(loan, stream=buf)
    rendered = buf.getvalue()
    assert "Arjun Rao" in rendered
    assert "Lending" in rendered
    assert "Lending loan" not in rendered
    assert "INR 1,000.00" in rendered
    assert "INR 400.00" in rendered
    assert "10 Dec 2026" in rendered


def test_lending_resource_summary_shows_open_settled_and_totals() -> None:
    records = [
        {
            "payload": {
                "borrower_name": "Arjun Rao",
                "principal": 100000,
                "repayments": [{"amount": 40000}],
            }
        },
        {
            "payload": {
                "borrower_name": "Maya Singh",
                "principal": 50000,
                "repayments": [{"amount": 50000}],
            }
        },
    ]

    summary_text = resource_summary("lending", records, {}).plain
    assert "2 items" in summary_text
    assert "1 open" in summary_text
    assert "1 settled" in summary_text
    assert "Lent INR 1,500.00" in summary_text
    assert "Outstanding INR 600.00" in summary_text


def test_lending_fuzzy_commands_cover_available_actions() -> None:
    templates = {cmd.text for cmd in fuzzy.COMMANDS}
    assert "lifeos list lending" in templates
    assert "lifeos run lending borrowers" in templates
    assert "lifeos run lending repay <ID>" in templates
