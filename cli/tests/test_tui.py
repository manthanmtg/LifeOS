"""End-to-end tests for `lifeos tui` driven through Textual's pilot.

Every flow runs against the in-process fake server (fake_server.py) so
the wire contract is exercised for real: navigation, search, server
filters, pagination, detail, versioned update, typed-confirmation
delete, create, offline recovery, and token rejection.
"""

from __future__ import annotations

import asyncio
import time

from conftest import VALID_TOKEN
from fake_server import FakeServer

from lifeos.errors import TransportError
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.dashboard import DashboardScreen
from lifeos.ui.screens.detail import DetailScreen
from lifeos.ui.screens.form import DeleteModal, FormScreen
from lifeos.ui.screens.records import FilterModal, RecordsScreen
from lifeos.ui.screens.system import TokenRejectedScreen
from lifeos.ui.widgets.statusbar import StatusBar


async def wait_until(predicate, timeout: float = 5.0) -> None:
    deadline = time.monotonic() + timeout
    while not predicate():
        if time.monotonic() > deadline:
            raise TimeoutError("condition not met in time")
        await asyncio.sleep(0.01)


def make_app(server: FakeServer) -> LifeosApp:
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    ctx = AppContext(client=client, profile="test", origin="https://life.test")
    return LifeosApp(ctx)


def records_of(app: LifeosApp) -> RecordsScreen:
    return app.screen  # type: ignore[return-value]


# ---------------------------------------------------------------------------
# Dashboard


async def test_dashboard_lists_modules_and_statuses() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.pause()
        assert isinstance(app.screen, DashboardScreen)
        from lifeos.ui.widgets.modcard import ModuleCard

        cards = app.screen.query(ModuleCard)
        assert len(cards) == 3
        names = [card.module_name for card in cards]
        statuses = [card.module_status for card in cards]
        assert names == ["expenses", "whiteboard", "sample"]
        assert statuses[:2] == ["available", "planned"]


async def test_dashboard_drops_removed_resources_on_refresh() -> None:
    from lifeos.ui.widgets.modcard import ModuleCard

    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.pause()
        dashboard = app.screen
        assert isinstance(dashboard, DashboardScreen)
        assert len(dashboard.query(ModuleCard)) == 3

        app.catalog = {"resources": [app.catalog["resources"][2]]}
        await pilot.pause()
        assert [card.module_name for card in dashboard.query(ModuleCard)] == ["sample"]

        dashboard.populate(None, TransportError("offline"))
        await pilot.pause()
        assert not dashboard.query(ModuleCard)
        assert "retry" in str(dashboard.query_one("#loading").render()).lower()

        app.catalog = {"resources": [], "modules": []}
        await pilot.pause()
        assert not dashboard.query(ModuleCard)
        assert "No modules" in str(dashboard.query_one("#loading").render())
        dashboard.action_open()
        await pilot.pause()
        assert app.screen is dashboard
        assert not server.list_queries


async def test_ineligible_module_refuses_to_open() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.pause()
        await pilot.press("down")  # second row: whiteboard (planned)
        await pilot.press("enter")
        await pilot.pause()
        assert isinstance(app.screen, DashboardScreen), "planned module must not open"


# ---------------------------------------------------------------------------
# Records


async def test_enter_opens_records_with_catalog_columns() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.pause()
        await pilot.press("enter")
        await wait_until(
            lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown
        )
        await pilot.pause()
        screen = app.screen
        table = screen.query_one("#records-table")
        # Expenses get curated human columns instead of the catalog's
        # raw payload.* paths.
        assert [str(column.label) for column in table.columns.values()] == [
            "Date",
            "Description",
            "Category",
            "Merchant",
            "Amount",
        ]
        assert table.row_count == 2
        assert server.list_queries == [{}]


async def test_search_filters_loaded_rows_locally() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.pause()
        screen = app.screen
        screen.query_one("#search").value = "food"
        await pilot.pause()
        expected = [
            r
            for r in server.records.values()
            if "food" in " ".join(str(v) for v in r.values()).lower()
        ]
        assert screen.shown == expected
        table = screen.query_one("#records-table")
        assert table.row_count == 1


async def test_pagination_uses_the_next_cursor() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("n")
        await wait_until(lambda: server.list_queries and server.list_queries[-1].get("cursor") == "PAGE2")
        await pilot.pause()
        assert app.screen.next_cursor is None
        table = app.screen.query_one("#records-table")
        assert table.row_count == 1  # page 2 has the transport record
        await pilot.press("p")
        await wait_until(lambda: server.list_queries[-1] == {})
        await pilot.pause()
        assert app.screen.query_one("#records-table").row_count == 2


async def test_filter_modal_applies_server_filters() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("f")
        await wait_until(lambda: isinstance(app.screen, FilterModal))
        await pilot.pause()
        app.screen.query_one("#filter-category").value = "Food"
        await pilot.press("ctrl+s")
        await wait_until(lambda: server.list_queries and server.list_queries[-1].get("category") == "Food")
        assert isinstance(app.screen, RecordsScreen)


# ---------------------------------------------------------------------------
# Detail / update / delete


async def test_detail_shows_fields_and_edit_sends_versioned_update() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, DetailScreen))
        await pilot.pause()
        detail = app.screen
        assert detail.record["version"] == "v1"
        await pilot.press("e")
        await wait_until(lambda: isinstance(app.screen, FormScreen))
        await pilot.pause()
        form = app.screen
        assert form.query_one("#field-category").value == "Food"  # prefilled
        form.query_one("#field-category").value = "Dining"
        await pilot.press("ctrl+s")
        await wait_until(lambda: server.bodies)
        body = server.bodies[-1]
        assert body["action"] == "update"
        assert body["id"] == "r1"
        assert body["version"] == "v1"
        assert body["input"] == {"category": "Dining"}
        # After submit we are back on the detail view with fresh data.
        await wait_until(lambda: isinstance(app.screen, DetailScreen))
        await pilot.pause()
        assert app.screen.record["version"] == "v1-2"
        assert app.screen.record["payload"]["category"] == "Dining"


async def test_delete_requires_typed_confirmation_and_sends_version() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, DetailScreen))
        await pilot.press("d")
        await wait_until(lambda: isinstance(app.screen, DeleteModal))
        # Wrong confirmation changes nothing.
        app.screen.query_one("#delete-input").value = "yes"
        await pilot.press("enter")
        await pilot.pause()
        assert server.bodies == [], "wrong confirmation must not delete"
        assert isinstance(app.screen, DeleteModal)
        assert "r1" in server.records
        # Correct confirmation deletes with the observed version.
        app.screen.query_one("#delete-input").value = "delete"
        await pilot.press("enter")
        await wait_until(lambda: server.bodies)
        body = server.bodies[-1]
        assert body["action"] == "delete"
        assert body["id"] == "r1"
        assert body["version"] == "v1"
        assert "r1" not in server.records
        await wait_until(lambda: isinstance(app.screen, RecordsScreen))
        await wait_until(lambda: all(row["id"] != "r1" for row in app.screen.shown))


async def test_create_flow_posts_input() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("c")
        await wait_until(lambda: isinstance(app.screen, FormScreen))
        await pilot.pause()
        form = app.screen
        form.query_one("#field-amount").value = "250"
        form.query_one("#field-currency").value = "INR"
        form.query_one("#field-category").value = "Shopping"
        form.query_one("#field-date").value = "2026-12-06"
        form.query_one("#field-description").value = "Gift"
        await pilot.press("ctrl+s")
        await wait_until(lambda: server.bodies)
        body = server.bodies[-1]
        assert body["action"] == "create"
        assert body["input"]["amount"] == 250.0
        assert body["input"]["category"] == "Shopping"
        assert body["input"]["description"] == "Gift"


# ---------------------------------------------------------------------------
# Failure surfaces


async def test_offline_transport_sets_the_banner() -> None:
    server = FakeServer(fail_all=True)
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app._catalog_error is not None)
        await pilot.pause()
        assert app.offline is True
        status = app.screen.query_one(StatusBar)
        assert "OFFLINE" in str(status.render())


async def test_token_rejection_pushes_the_rejected_screen() -> None:
    server = FakeServer(token_error=True)
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: isinstance(app.screen, TokenRejectedScreen))
        await pilot.pause()
        rendered = str(app.screen.query_one("#token-rejected").render())
        assert "Token rejected" in rendered
        assert "lifeos auth login" in rendered
        assert VALID_TOKEN not in rendered, "the token must never appear in the UI"


async def test_validation_error_toasts_rather_than_crashing() -> None:
    server = FakeServer()
    # Update with a stale version produces a CONFLICT envelope.
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, DetailScreen))
        await pilot.press("e")
        await wait_until(lambda: isinstance(app.screen, FormScreen))
        await pilot.pause()
        # Simulate a race: the record changed behind the TUI's back.
        server.records["r1"]["version"] = "v1-conflict"
        app.screen.query_one("#field-category").value = "Dining"
        await pilot.press("ctrl+s")
        await wait_until(lambda: server.bodies)
        await pilot.pause()
        # The form stays open and shows the conflict; nothing crashes.
        assert isinstance(app.screen, FormScreen)
        assert "CONFLICT" in str(app.screen.query_one("#form-error").render())

async def test_expense_ledger_summarizes_visible_rows_and_detail() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test(size=(100, 35)) as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.pause()
        assert "INR 360.00" in str(app.screen.query_one("#expense-summary").render())
        app.screen.query_one("#search").value = "food"
        await pilot.pause()
        assert "INR 180.00" in str(app.screen.query_one("#expense-summary").render())
        app.screen.query_one("#records-table").focus()
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, DetailScreen))
        await pilot.pause()
        assert "INR 180.00" in str(app.screen.query_one("#expense-hero").render())
        assert "Food" in str(app.screen.query_one("#expense-hero").render())


async def test_expense_form_has_persistent_field_labels() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test(size=(100, 35)) as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("c")
        await wait_until(lambda: isinstance(app.screen, FormScreen))
        assert "Amount" in str(app.screen.query_one("#label-amount").render())


def test_expense_summary_keeps_income_and_currencies_separate() -> None:
    from lifeos.ui.screens.expense import expense_summary

    rows = [
        {"payload": {"amount": "10.25", "currency": "INR", "type": "expense"}},
        {"payload": {"amount": "3", "currency": "USD", "type": "expense"}},
        {"payload": {"amount": "8", "currency": "INR", "type": "income"}},
    ]
    summary = str(expense_summary(rows))
    assert "Spent  INR 10.25" in summary
    assert "Spent  USD 3.00" in summary
    assert "Income  INR 8.00" in summary


async def test_expense_summary_shows_empty_state_when_nothing_matches() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test(size=(100, 35)) as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        app.screen.query_one("#search").value = "zzz-no-match"
        await pilot.pause()
        rendered = str(app.screen.query_one("#expense-summary").render())
        assert "No matching transactions" in rendered
        assert "360.00" not in rendered


def test_expense_hero_formats_date_kind_and_scheduled_badge() -> None:
    from lifeos.ui.screens.expense import expense_hero

    hero = str(
        expense_hero(
            {
                "id": "r9",
                "payload": {
                    "amount": "12.5",
                    "currency": "USD",
                    "type": "income",
                    "description": "Refund",
                    "category": "Other",
                    "date": "2026-12-05",
                    "recurring_source_id": "src1",
                },
            }
        )
    )
    assert "USD 12.50" in hero
    assert "Income" in hero
    assert "Scheduled" in hero
    assert "5 Dec 2026" in hero
    assert "Refund" in hero


def test_expense_hero_falls_back_on_bad_amount_and_missing_payload() -> None:
    from lifeos.ui.screens.expense import expense_hero

    hero = str(
        expense_hero({"payload": {"amount": "abc", "currency": "INR", "date": ""}})
    )
    assert "INR abc" in hero
    assert "No date" in hero
    assert "No transaction payload" in str(expense_hero({"id": "r9"}))


def test_expense_cells_curate_the_ledger_row() -> None:
    from lifeos.ui.screens.expense import expense_cells

    record = {
        "id": "r1",
        "payload": {
            "amount": 535.44,
            "currency": "INR",
            "description": "Zomato order",
            "category": "Food",
            "merchant": "Faasos",
            "date": "2026-12-04T00:00:00.000Z",
            "type": "expense",
        },
    }
    assert [str(cell) for cell in expense_cells(record)] == [
        "4 Dec 2026",
        "Zomato order",
        "Food",
        "Faasos",
        "INR 535.44",
    ]
    # Income rows carry a green "+" so the ledger reads at a glance.
    income = dict(record, payload={"amount": 8, "currency": "INR", "type": "income"})
    income_amount = expense_cells(income)[-1]
    assert income_amount.plain == "+INR 8.00"
    assert income_amount.style == "green"


def test_expense_field_rows_hide_hero_fields_and_payload_blob() -> None:
    from lifeos.ui.screens.expense import expense_field_rows

    record = {
        "id": "r1",
        "version": "v1",
        "is_public": False,
        "created_at": "2026-12-05T19:35:15.463Z",
        "updated_at": "2026-12-05T19:35:25.004Z",
        "payload": {
            "amount": 180,
            "currency": "INR",
            "description": "Agarbatti and Deepam Oil",
            "merchant": "BigBasket",
            "account": "Other",
            "category": "Shopping",
            "date": "2026-12-04",
            "type": "expense",
        },
    }
    keys = [key for key, _value in expense_field_rows(record)]
    assert "payload" not in keys
    assert not {"amount", "currency", "type", "description", "category", "date"} & set(keys)
    # Machine-only fields (version, module_type) never render.
    assert "version" not in keys
    assert "module_type" not in keys
    assert keys == [
        "merchant",
        "account",
        "id",
        "is_public",
        "created_at",
        "updated_at",
    ]


async def test_expense_detail_table_never_shows_raw_payload_json() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test(size=(100, 35)) as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, DetailScreen))
        await pilot.pause()
        table = app.screen.query_one("#fields")
        rendered = "\n".join(
            " | ".join(str(cell) for cell in table.get_row_at(index))
            for index in range(table.row_count)
        )
        assert "payload" not in rendered.lower()
        assert "{" not in rendered
        assert "Id" in rendered
        assert "Version" not in rendered


# ---------------------------------------------------------------------------
# Generic (non-expense) resources share the same human presentation.


def test_human_helpers_cover_labels_dates_and_payload_previews() -> None:
    from lifeos.ui.screens.human import (
        detail_rows,
        human_date,
        human_label,
        human_value,
        payload_preview,
    )

    assert human_label("payload.category") == "Category"
    assert human_label("settings.monthStartDay") == "Month start day"
    assert human_label("crop-history") == "Crop history"
    assert human_label("updated_at") == "Updated at"
    assert human_date("2026-12-05") == "5 Dec 2026"
    assert human_date("2026-12-05T19:35:15.463Z") == "5 Dec 2026, 19:35"
    assert human_date("2026-12-04T00:00:00.000Z") == "4 Dec 2026"
    assert human_date("") == "No date"
    assert human_value("is_public", False) == "No"
    assert human_value("created_at", "2026-12-05T19:35:15.463Z") == "5 Dec 2026, 19:35"
    assert human_value("notes", "plain text") == "plain text"
    # Vehicle expiry / service-due fields humanize instead of dumping raw ISO.
    assert human_value("payload.insurance_expiry", "2026-12-15T00:00:00.000Z") == "15 Dec 2026"
    assert (
        human_value("payload.pollution_certificate_expiry", "2027-01-10T00:00:00.000Z")
        == "10 Jan 2027"
    )
    assert human_value("payload.next_service_due", "2026-12-20T00:00:00.000Z") == "20 Dec 2026"
    # Title-first preview; scalar pairs as fallback; never raw JSON.
    assert payload_preview({"title": "Ideas", "priority": 2}) == "Ideas"
    assert payload_preview({"status": "active", "priority": 2}) in (
        "Status: active · Priority: 2"
    )
    assert payload_preview({}) == "—"
    # detail_rows: payload flattens, empties drop, nested stay JSON.
    rows = detail_rows(
        {
            "id": "n1",
            "is_public": True,
            "created_at": "2026-12-05T19:35:15.463Z",
            "payload": {"title": "Ideas", "tags": ["a"], "empty": None},
        }
    )
    keys = [key for key, _value in rows]
    assert keys == ["id", "is_public", "created_at", "payload.title", "payload.tags"]
    values = dict(rows)
    assert values["is_public"] == "Yes"
    assert values["payload.tags"] == "a"


def test_detail_rows_humanize_health_style_payloads() -> None:
    from lifeos.ui.screens.human import detail_rows

    record = {
        "payload": {
            "name": "Bruno",
            "type": "pet",
            "date_of_birth": "2026-01-13T00:00:00.000Z",
            "profile_pic": {"data": "A" * 800},
            "vaccinations": [
                {
                    "id": "x1",
                    "name": "MEGAVAC-6",
                    "date_administered": "2026-03-01T00:00:00.000Z",
                    "provider": "Vet",
                }
            ],
            "allergies": [],
            "visits": [],
            "tags": ["friendly", "vaccinated"],
        }
    }
    rows = dict(detail_rows(record))
    # Empty arrays never render.
    assert "payload.allergies" not in rows
    assert "payload.visits" not in rows
    # Dates are human, embedded images are summarized, never base64 text.
    assert rows["payload.date_of_birth"] == "13 Jan 2026"
    assert rows["payload.profile_pic"].startswith("(embedded file")
    assert "/9j/" not in " ".join(rows.values())
    assert "{" not in " ".join(rows.values())
    # Nested objects expand into numbered human lines.
    assert rows["payload.vaccinations_1"] == "MEGAVAC-6 · 1 Mar 2026 · Provider: Vet"
    assert rows["payload.tags"] == "friendly, vaccinated"


def test_generic_table_cells_preview_payload_and_humanize_dates() -> None:
    from lifeos.ui.screens.records import _generic_cells

    record = {
        "id": "n1",
        "updated_at": "2026-12-05T19:35:15.463Z",
        "payload": {"title": "Ideas", "priority": 2},
    }
    cells = _generic_cells(record, ["id", "updated_at", "payload"])
    assert cells == ["n1", "5 Dec 2026, 19:35", "Ideas"]
    # Fallback preview: scalar pairs, never raw JSON.
    record["payload"] = {"status": "active", "pinned": True}
    assert _generic_cells(record, ["payload"])[0] == "Status: active · Pinned: Yes"


def test_action_label_uses_catalog_example_titles() -> None:
    from lifeos.ui.screens.records import _action_label

    described = _action_label(
        {
            "name": "export",
            "examples": [{"title": "Export a filtered range", "command": "lifeos run"}],
        }
    )
    assert "export" in str(described)
    assert "Export a filtered range" in str(described)
    form_only = _action_label({"name": "summary", "inputSchema": {"type": "object"}})
    assert "needs a form" in str(form_only)


async def test_generic_detail_flattens_payload_and_prettifies_labels() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        entry = next(
            resource
            for resource in app.catalog["resources"]
            if resource["name"] == "sample"
        )
        record = {
            "id": "n1",
            "version": "v1",
            "is_public": True,
            "created_at": "2026-12-05T19:35:15.463Z",
            "payload": {"title": "Ideas", "tags": ["a", "b"], "empty": None},
        }
        app.push_screen(DetailScreen("sample", entry, record))
        await wait_until(lambda: isinstance(app.screen, DetailScreen))
        await pilot.pause()
        table = app.screen.query_one("#fields")
        rendered = "\n".join(
            " | ".join(str(cell) for cell in table.get_row_at(index))
            for index in range(table.row_count)
        )
        assert "{" not in rendered
        assert "Title | Ideas" in rendered
        assert "Is public | Yes" in rendered
        assert "Created at | 5 Dec 2026, 19:35" in rendered
        assert "Tags" in rendered


# ---------------------------------------------------------------------------
# Semantic shell fixes: empty states, version screen, generic form prefill.


async def test_records_empty_state_distinguishes_no_data_from_filters() -> None:
    # An empty store: the honest message is "no records yet", not "filters".
    server = FakeServer(records=[])
    app = make_app(server)
    async with app.run_test(size=(100, 35)) as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen))
        await pilot.pause()
        empty = app.screen.query_one("#empty-state")
        assert "No records yet" in str(empty.render())
        app.screen.query_one("#search").value = "zzz"
        await pilot.pause()
        assert "No records yet" in str(empty.render())
    # Data exists but the search matches nothing: filters message.
    server = FakeServer()
    app = make_app(server)
    async with app.run_test(size=(100, 35)) as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        app.screen.query_one("#search").value = "zzz"
        await pilot.pause()
        empty = app.screen.query_one("#empty-state")
        assert "No rows match your filters" in str(empty.render())


async def test_token_screen_branches_wording_by_code() -> None:
    from lifeos.errors import ServerError

    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await pilot.pause()
        stale = ServerError(
            code="INCOMPATIBLE_VERSION",
            message="client 1.5 < server 2.0",
            status=409,
        )
        app.push_screen(TokenRejectedScreen(stale))
        await wait_until(lambda: isinstance(app.screen, TokenRejectedScreen))
        await pilot.pause()
        rendered = str(app.screen.query_one("#token-rejected").render())
        assert "out of date" in rendered
        assert "lifeos update-self" in rendered
        assert "Token rejected" not in rendered
        app.pop_screen()
        await pilot.pause()
        bad_token = ServerError(
            code="INVALID_TOKEN", message="Token expired", status=401
        )
        app.push_screen(TokenRejectedScreen(bad_token))
        await wait_until(lambda: isinstance(app.screen, TokenRejectedScreen))
        await pilot.pause()
        rendered = str(app.screen.query_one("#token-rejected").render())
        assert "Token rejected" in rendered
        assert "auth login --browser" in rendered
        # The token never appears; the raw code is only a dim tail.
        assert "life.test" in rendered


async def test_generic_update_form_prefills_json_editor() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        entry = next(
            resource
            for resource in app.catalog["resources"]
            if resource["name"] == "sample"
        )
        update_action = {
            "name": "update",
            "verb": "update",
            "method": "POST",
            "requiresVersion": True,
            "inputSchema": {"type": "object"},
        }
        record = {"id": "n1", "version": "v1", "payload": {"title": "Ideas"}}
        app.push_screen(FormScreen("sample", entry, update_action, record=record))
        await wait_until(lambda: isinstance(app.screen, FormScreen))
        await pilot.pause()
        text = app.screen.query_one("#form-json").text
        assert "Ideas" in text
