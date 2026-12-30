"""Focused tests for emi-tracker CLI/TUI presentation and fuzzy discovery."""

from __future__ import annotations

from lifeos import fuzzy
from lifeos.ui.screens.human import (
    record_hero,
    resource_summary,
    rich_cell,
    table_header_label,
)
from lifeos.ui.theme import DOMAIN_STATUS_STYLE


def test_emi_tracker_labels_and_closed_status_style() -> None:
    assert table_header_label("payload.tenure_months") == "Tenure (mo)"
    assert table_header_label("payload.due_day_of_month") == "Due day"
    assert table_header_label("payload.currency") == "Currency"
    assert DOMAIN_STATUS_STYLE["closed"] == "dim"

    cell = rich_cell("payload.status", "closed", "closed")
    assert cell.plain == "Closed"
    assert cell.style == "dim"


def test_emi_tracker_record_hero_shows_loan_details() -> None:
    loan = {
        "id": "loan-1",
        "module_type": "emi_loan",
        "is_public": False,
        "updated_at": "2026-12-30T10:00:00.000Z",
        "payload": {
            "title": "Home Loan",
            "lender_name": "SBI",
            "category": "Housing",
            "currency": "INR",
            "principal": 1000000,
            "monthly_emi": 12399,
            "annual_interest_rate": 8.5,
            "interest_type": "floating",
            "tenure_months": 120,
            "status": "active",
            "payments": [
                {"date": "2026-11-05T00:00:00.000Z", "amount": 12399, "kind": "emi"},
                {"date": "2026-12-05T00:00:00.000Z", "amount": 12399, "kind": "emi"},
            ],
        },
    }

    hero_text = record_hero("emi-tracker", loan).plain
    assert "Home Loan" in hero_text
    assert "Active" in hero_text
    assert "SBI" in hero_text
    assert "INR 1,000,000.00" in hero_text
    assert "EMI INR 12,399.00/mo" in hero_text
    assert "8.5% floating" in hero_text
    assert "120 mo" in hero_text
    assert "2 payments" in hero_text


def test_emi_tracker_summary_groups_active_monthly_emi_by_currency() -> None:
    records = [
        {
            "payload": {
                "title": "Home Loan",
                "currency": "INR",
                "monthly_emi": 12000,
                "status": "active",
            }
        },
        {
            "payload": {
                "title": "Car Loan",
                "currency": "INR",
                "monthly_emi": 8500.5,
                "status": "active",
            }
        },
        {
            "payload": {
                "title": "Equipment Loan",
                "currency": "USD",
                "monthly_emi": 450,
                "status": "active",
            }
        },
        {
            "payload": {
                "title": "Old Phone Loan",
                "currency": "INR",
                "monthly_emi": 5000,
                "status": "closed",
            }
        },
    ]

    summary_text = resource_summary("emi-tracker", records, {}).plain
    assert "4 items" in summary_text
    assert "INR 20,500.50/mo" in summary_text
    assert "USD 450.00/mo" in summary_text
    assert "25,500.50" not in summary_text


def test_emi_tracker_fuzzy_commands_cover_available_actions() -> None:
    templates = {cmd.text for cmd in fuzzy.COMMANDS}
    assert "lifeos list emi-tracker" in templates
    assert "lifeos run emi-tracker schedule <ID>" in templates
    assert "lifeos run emi-tracker simulate <ID>" in templates
    assert "lifeos run emi-tracker record-payment <ID>" in templates
    assert "lifeos run emi-tracker record-prepayment <ID>" in templates
    assert "lifeos run emi-tracker record-rate-change <ID>" in templates
    assert "lifeos run emi-tracker export-schedule <ID>" in templates
