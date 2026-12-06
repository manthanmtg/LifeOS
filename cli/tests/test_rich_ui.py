"""Tests for Rich CLI rendering and human-readable TUI presentation."""

from __future__ import annotations

import copy
from typing import Any

import httpx
import pytest
from conftest import VALID_TOKEN
from fake_server import CAPABILITIES, FakeServer
from test_render import tty_stream

from lifeos import render
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.detail import DetailScreen
from lifeos.ui.screens.human import (
    human_enum,
    record_hero,
    record_title,
    resource_summary,
    rich_cell,
    table_header_label,
)
from lifeos.ui.screens.records import RecordsScreen


def test_table_header_labels_hide_internal_prefixes() -> None:
    assert table_header_label("payload.title") == "Title"
    assert table_header_label("payload.is_favorite") == "Favorite"
    assert table_header_label("payload.is_read") == "Read"
    assert table_header_label("is_public") == "Visibility"
    assert table_header_label("payload.crop_id") == "Crop"
    assert table_header_label("payload.schedule_period") == "Period"
    assert table_header_label("payload.estimated_reading_time") == "Read time"
    assert table_header_label("updated_at") == "Updated"
    assert table_header_label("payload.author") == "Author"


def test_human_enum_and_rich_cell_styling() -> None:
    assert human_enum("in_progress") == "In progress"
    assert human_enum("p1") == "P1"
    assert human_enum("O+") == "O+"
    assert human_enum("") == "—"

    assert rich_cell("payload.title", "Ship", "").plain == "—"
    pub = rich_cell("is_public", True, "Yes")
    assert pub.plain == "Public" and pub.style == "green"
    priv = rich_cell("is_public", False, "No")
    assert priv.plain == "Private" and priv.style == "dim"

    fav = rich_cell("payload.is_favorite", True, "Yes")
    assert fav.plain == "★ Yes" and fav.style == "yellow"
    done = rich_cell("payload.completed", True, "Yes")
    assert done.plain == "Yes" and done.style == "green"

    status = rich_cell("payload.status", "in_progress", "in_progress")
    assert status.plain == "In progress" and status.style == "bold yellow"

    prio = rich_cell("payload.priority", "p1", "p1")
    assert prio.plain == "P1" and prio.style == "bold red"

    color = rich_cell("payload.color_label", "blue", "blue")
    assert color.plain == "● Blue" and color.style == "blue"
    assert rich_cell("payload.color_label", "none", "none").style == "dim"

    assert rich_cell("payload.estimated_reading_time", 5, "5").plain == "5 min"
    assert rich_cell("payload.frequency_months", 3, "3").plain == "3 mo"
    assert rich_cell("payload.rating", 4, "4").plain == "★★★★☆"
    assert rich_cell("payload.due_date", "2026-12-20", "20 Dec 2026").style == "dim"
    assert rich_cell("payload.url", "https://example.com", "https://example.com").style == "cyan"
    assert rich_cell("payload.title", "Ideas", "Ideas").style == "bold"


def test_record_title_hero_and_resource_summary() -> None:
    assert record_title({"payload": {"crop_id": "wheat-2026", "schedule_period": "2026-Q4"}}) == "wheat-2026 · 2026-Q4"
    assert record_title({"payload": {"area_id": "a1", "date": "2026-12-05"}}) == "Reading · 5 Dec 2026"
    assert record_title({"payload": {}}) == "Record"

    hero = record_hero(
        "compass",
        {
            "is_public": False,
            "updated_at": "2026-12-05T10:00:00.000Z",
            "payload": {
                "title": "Ship v2",
                "status": "in_progress",
                "priority": "p1",
                "is_favorite": True,
                "category": "Platform",
            },
        },
    )
    text = hero.plain
    assert "Ship v2" in text
    assert "In progress" in text
    assert "P1" in text
    assert "★ Favorite" in text
    assert "Private" in text
    assert "Platform" in text

    status_sum = resource_summary(
        "compass",
        [{"payload": {"status": "in_progress"}}, {"payload": {"status": "done"}}],
        {"status": "in_progress"},
    ).plain
    assert "1 In progress" in status_sum
    assert "1 Done" in status_sum
    assert "Filters: Status=in_progress" in status_sum

    todo_sum = resource_summary(
        "todo",
        [{"payload": {"completed": False}}, {"payload": {"completed": True}}],
        {},
    ).plain
    assert "1 Open" in todo_sum and "1 Completed" in todo_sum

    read_sum = resource_summary(
        "reading",
        [{"payload": {"is_read": False}}, {"payload": {"is_read": True}}],
        {},
    ).plain
    assert "1 Unread" in read_sum and "1 Read" in read_sum


def test_rich_table_and_rich_record_flatten_payload_cleanly() -> None:
    stream = tty_stream()
    render.rich_table(
        [["", "in_progress", "p1", "True", "False", "2026-12-05T10:00:00.000Z", "Ship CLI"]],
        [
            "payload.notes",
            "payload.status",
            "payload.priority",
            "is_public",
            "payload.is_favorite",
            "updated_at",
            "payload.title",
        ],
        stream=stream,
    )
    table_out = stream.getvalue()
    assert "payload." not in table_out
    assert "Title" in table_out
    assert "Visibility" in table_out
    assert "Public" in table_out
    assert "Ship CLI" in table_out

    rec_stream = tty_stream()
    render.rich_record(
        {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "module_type": "todo",
            "is_public": False,
            "updated_at": "2026-12-05T10:00:00.000Z",
            "payload": {
                "title": "Renew passport",
                "completed": False,
                "due_date": "2026-12-20T00:00:00.000Z",
            },
        },
        stream=rec_stream,
    )
    rec_out = rec_stream.getvalue()
    assert "Renew passport" in rec_out
    assert "Due" in rec_out
    assert "Completed" in rec_out
    assert "20 Dec 2026" in rec_out
    assert "payload" not in rec_out.lower()
    assert "{" not in rec_out


async def _wait_until(predicate: Any, timeout: float = 3.0) -> None:
    import asyncio

    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout
    while not predicate():
        if loop.time() >= deadline:
            raise TimeoutError("timed out waiting for TUI state")
        await asyncio.sleep(0.02)


class _TodoServer(FakeServer):
    def handle(self, request: httpx.Request) -> httpx.Response:
        if request.url.path.startswith("/api/cli/v1/resources/todo/"):
            rewritten = httpx.Request(
                request.method,
                str(request.url).replace("/resources/todo/", "/resources/expenses/"),
                headers=request.headers,
                content=request.content,
            )
            return super().handle(rewritten)
        return super().handle(request)


@pytest.mark.asyncio
async def test_tui_records_and_detail_hide_id_and_render_rich_banners() -> None:
    caps = copy.deepcopy(CAPABILITIES)
    caps["data"]["modules"] = [{"slug": "todo", "status": "available"}]
    caps["data"]["resources"] = [
        {
            "name": "todo",
            "owner": "todo",
            "summary": "Tasks.",
            "contentType": "todo",
            "actions": [
                {
                    "name": "list",
                    "verb": "list",
                    "method": "GET",
                    "tableColumns": [
                        "id",
                        "payload.title",
                        "payload.completed",
                        "payload.due_date",
                        "updated_at",
                    ],
                    "state": "available",
                },
                {
                    "name": "get",
                    "verb": "get",
                    "method": "GET",
                    "requiresId": True,
                    "state": "available",
                },
            ],
        }
    ]
    todo_record = {
        "id": "t1",
        "version": "v1",
        "is_public": False,
        "created_at": "2026-12-01T00:00:00.000Z",
        "updated_at": "2026-12-05T10:00:00.000Z",
        "payload": {
            "title": "Renew passport",
            "completed": False,
            "due_date": "2026-12-20T00:00:00.000Z",
        },
    }
    server = _TodoServer(records=[todo_record], capabilities=caps)
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test(size=(110, 35)) as pilot:
        await _wait_until(lambda: app.catalog is not None)
        await pilot.pause()
        await pilot.press("enter")
        await _wait_until(
            lambda: isinstance(app.screen, RecordsScreen) and bool(app.screen.shown)
        )
        await pilot.pause()
        table = app.screen.query_one("#records-table")
        headers = [str(col.label) for col in table.columns.values()]
        assert headers == ["Title", "Completed", "Due", "Updated"]
        assert "ID" not in headers
        summary_text = str(app.screen.query_one("#record-summary").render())
        assert "1 item" in summary_text
        assert "1 Open" in summary_text

        await pilot.press("enter")
        await _wait_until(lambda: isinstance(app.screen, DetailScreen))
        await pilot.pause()
        hero_text = str(app.screen.query_one("#detail-hero").render())
        assert "Renew passport" in hero_text
        assert "Private" in hero_text


def test_extended_module_labels_and_flags_present() -> None:
    from lifeos.commands import RESOURCE_FLAG_MAP

    assert table_header_label("payload.next_renewal_date") == "Next renewal"
    assert table_header_label("payload.monthly_emi") == "Monthly EMI"
    assert table_header_label("payload.borrower_name") == "Borrower"
    assert table_header_label("payload.odometer_reading") == "Odometer"
    assert table_header_label("payload.bill_date") == "Bill date"
    assert table_header_label("payload.ownership_status") == "Ownership"

    assert record_title({"payload": {"hero_title": "Engineer"}}) == "Engineer"
    assert record_title({"payload": {"module": "blog", "path": "/blog"}}) == "blog · /blog"

    for slug in (
        "portfolio",
        "recurring-expenses",
        "expense-spaces",
        "expense-spaces.entries",
        "emi-tracker",
        "lending",
        "analytics",
        "shopping-list",
        "ai-usage",
        "vehicle",
        "slides",
        "bills",
        "bills.folders",
        "warranty",
    ):
        assert slug in RESOURCE_FLAG_MAP
