"""Tests for Shopping List CLI fuzzy entries and TUI presentation."""

from __future__ import annotations

import io

from lifeos import fuzzy, render
from lifeos.ui.screens.human import (
    record_hero,
    resource_summary,
    table_header_label,
)


def test_shopping_list_fuzzy_entries() -> None:
    for query, expected in (
        ("open shopping lists", "lifeos list shopping-list --filter completed false"),
        ("search shopping list", 'lifeos list shopping-list --filter search "<TEXT>"'),
        ("duplicate groceries", "lifeos run shopping-list duplicate <ID>"),
        ("add grocery item", "lifeos run shopping-list add-item <ID>"),
        ("check off grocery", "lifeos run shopping-list check-item <ID>"),
    ):
        ranked = fuzzy.rank_commands(query)
        texts = [cmd.text for _score, cmd in ranked]
        assert expected in texts, f"expected {expected!r} for query {query!r}"


def test_shopping_list_labels_and_hero_open() -> None:
    assert table_header_label("payload.is_completed") == "Completed"
    assert table_header_label("payload.completed_at") == "Completed at"

    record = {
        "id": "sl1",
        "module_type": "shopping_list",
        "is_public": False,
        "updated_at": "2026-12-21T10:00:00.000Z",
        "payload": {
            "title": "Weekly Groceries",
            "is_completed": False,
            "items": [
                {"id": "i1", "name": "Apples", "quantity": "2", "unit": "kg", "purchased": True},
                {"id": "i2", "name": "Milk", "purchased": False},
                {"id": "i3", "name": "Bread", "purchased": False},
            ],
        },
    }
    hero = record_hero("shopping-list", record).plain
    assert "Weekly Groceries" in hero
    assert "Open" in hero
    assert "1/3 purchased" in hero
    assert "Private" in hero


def test_shopping_list_hero_completed_and_rich_record() -> None:
    record = {
        "id": "sl2",
        "module_type": "shopping_list",
        "is_public": False,
        "version": "v2",
        "updated_at": "2026-12-21T12:00:00.000Z",
        "payload": {
            "title": "Party Supplies",
            "is_completed": True,
            "completed_at": "2026-12-21T11:30:00.000Z",
            "items": [
                {"id": "i1", "name": "Cups", "purchased": True},
                {"id": "i2", "name": "Plates", "purchased": True},
            ],
        },
    }
    hero = record_hero("shopping-list", record).plain
    assert "Party Supplies" in hero
    assert "Completed" in hero
    assert "Completed 21 Dec 2026, 11:30" in hero
    assert "2/2 purchased" in hero

    buf = io.StringIO()
    render.rich_record(record, stream=buf)
    rendered = buf.getvalue()
    assert "Party Supplies" in rendered
    assert "Completed" in rendered
    assert "2/2 purchased" in rendered
    assert "Cups" in rendered
    assert "ID: sl2" in rendered
    assert "Version: v2" in rendered


def test_shopping_list_resource_summary_counts() -> None:
    records = [
        {
            "id": "sl1",
            "payload": {"title": "Groceries", "is_completed": False, "items": []},
        },
        {
            "id": "sl2",
            "payload": {"title": "Hardware", "is_completed": False, "items": []},
        },
        {
            "id": "sl3",
            "payload": {"title": "Party", "is_completed": True, "items": []},
        },
    ]
    summary = resource_summary("shopping-list", records, {}).plain
    assert "3 items" in summary
    assert "2 Open" in summary
    assert "1 Completed" in summary
