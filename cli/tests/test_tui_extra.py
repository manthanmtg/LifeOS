"""Second E2E batch: failure surfaces, actions palette, forms edge cases.

Complements test_tui.py by covering the paths real users hit when the
server rejects, the network fails, or the record is gone.
"""

from __future__ import annotations

import asyncio
import time

from conftest import VALID_TOKEN
from fake_server import FakeServer, expense

from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.dashboard import DashboardScreen
from lifeos.ui.screens.detail import DetailScreen
from lifeos.ui.screens.form import DeleteModal, FormScreen
from lifeos.ui.screens.records import ActionsModal, FilterModal, RecordsScreen
from lifeos.ui.screens.system import HelpScreen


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


async def open_records(app, server) -> RecordsScreen:
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(
            lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown
        )
        await pilot.pause()
        return app.screen, pilot


# ---------------------------------------------------------------------------
# Help / global keys


async def test_help_screen_opens_and_closes() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("?")
        await wait_until(lambda: isinstance(app.screen, HelpScreen))
        await pilot.pause()
        await pilot.press("escape")
        await pilot.pause()
        assert isinstance(app.screen, DashboardScreen)


async def test_refresh_binding_reloads_records() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        first_queries = len(server.list_queries)
        await pilot.press("ctrl+r")
        await wait_until(lambda: len(server.list_queries) > first_queries)
        await pilot.pause()
        assert isinstance(app.screen, RecordsScreen)


# ---------------------------------------------------------------------------
# Server-side rejection surfaces


async def test_server_rejection_toasts_and_keeps_the_table() -> None:
    server = FakeServer()
    server._list_failed_once = False

    # Make the list endpoint return a validation failure once.
    original_handle = server.handle

    def failing(request):
        path = request.url.path
        if path.endswith("/resources/expenses/list") and not server._list_failed_once:
            server._list_failed_once = True
            from conftest import json_response

            return json_response(
                {
                    "success": False,
                    "error": {"code": "VALIDATION_FAILED", "message": "bad filter"},
                    "meta": {"apiVersion": 1, "requestId": "r"},
                },
                status=422,
            )
        return original_handle(request)

    server.handle = failing
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await pilot.pause()
        # The table stays; the toast fired; nothing crashed.
        assert isinstance(app.screen, RecordsScreen)
        # Retrying works because the fake server only failed once.
        await pilot.press("ctrl+r")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)


async def test_record_not_found_toasts_from_detail_flow() -> None:
    server = FakeServer(records=[expense("r1", "v1", "Food", "Lunch")])
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.pause()
        # The list row exists, but the detail fetch will 404 after deletion
        # behind our back — simulate by emptying the store now.
        server.records.clear()
        await pilot.press("enter")
        await pilot.pause()
        # Still on records: the detail screen never opened.
        assert isinstance(app.screen, RecordsScreen)


async def test_filter_cancel_does_not_reload() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        queries = len(server.list_queries)
        await pilot.press("f")
        await wait_until(lambda: isinstance(app.screen, FilterModal))
        await pilot.press("escape")
        await pilot.pause()
        assert isinstance(app.screen, RecordsScreen)
        assert len(server.list_queries) == queries, "cancel must not trigger a reload"


async def test_filter_enum_validation_blocks_bad_values() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        queries = len(server.list_queries)
        await pilot.press("f")
        await wait_until(lambda: isinstance(app.screen, FilterModal))
        app.screen.query_one("#filter-type").value = "nope"
        await pilot.press("ctrl+s")
        await pilot.pause()
        assert isinstance(app.screen, FilterModal), "bad enum must keep the modal open"
        assert len(server.list_queries) == queries


async def test_pagination_edges_notify_without_requests() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        queries = len(server.list_queries)
        await pilot.press("p")  # no previous page
        await pilot.pause()
        assert len(server.list_queries) == queries


async def test_search_escape_leaves_the_search_box() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("slash")
        await pilot.pause()
        assert app.screen.query_one("#search").has_focus
        await pilot.press("escape")
        await pilot.pause()
        assert not app.screen.query_one("#search").has_focus
        assert isinstance(app.screen, RecordsScreen)


# ---------------------------------------------------------------------------
# Actions palette


async def test_actions_palette_runs_without_form() -> None:
    import copy

    server = FakeServer()
    catalog = copy.deepcopy(server.capabilities)
    entry = catalog["data"]["resources"][0]
    entry["actions"].append(
        {"name": "ping", "verb": "run", "method": "POST", "state": "available"}
    )
    server.capabilities = catalog
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("x")
        await wait_until(lambda: isinstance(app.screen, ActionsModal))
        await pilot.pause()
        await pilot.press("enter")  # select ping
        await wait_until(lambda: server.bodies)
        body = server.bodies[-1]
        assert body["action"] == "ping"
        await pilot.pause()
        assert isinstance(app.screen, RecordsScreen)


async def test_actions_palette_needs_record_for_versioned_action() -> None:
    import copy

    server = FakeServer()
    catalog = copy.deepcopy(server.capabilities)
    entry = catalog["data"]["resources"][0]
    entry["actions"].append(
        {
            "name": "recalc",
            "verb": "run",
            "method": "POST",
            "requiresVersion": True,
            "state": "available",
        }
    )
    server.capabilities = catalog
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        # Clear the selection so no record is attached.
        app.screen.shown = []
        app.screen.query_one("#records-table").clear()
        await pilot.press("x")
        await wait_until(lambda: isinstance(app.screen, ActionsModal))
        await pilot.pause()
        await pilot.press("enter")
        await pilot.pause()
        assert server.bodies == [], "versioned action without a record must not run"
        assert isinstance(app.screen, RecordsScreen)


async def test_actions_palette_refuses_when_none_available() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("x")
        await pilot.pause()
        assert isinstance(app.screen, RecordsScreen)  # modal never opened


# ---------------------------------------------------------------------------
# Form edge cases


async def test_json_form_rejects_invalid_json() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.pause()
        # Generic resources (no typed-flag map) use the JSON editor.
        from lifeos.ui.screens.form import FormScreen

        entry = next(
            e for e in app.catalog["resources"] if e["name"] == "sample"
        )
        app.push_screen(FormScreen("sample", entry, entry["actions"][0]))
        await wait_until(lambda: isinstance(app.screen, FormScreen))
        await pilot.pause()
        from textual.widgets import TextArea

        area = app.screen.query_one("#form-json", TextArea)
        area.text = "{not json"
        await pilot.press("ctrl+s")
        await pilot.pause()
        assert "Invalid JSON" in str(app.screen.query_one("#form-error").render())
        assert server.bodies == []


async def test_json_form_rejects_non_object() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.pause()
        from lifeos.ui.screens.form import FormScreen

        entry = next(
            e for e in app.catalog["resources"] if e["name"] == "sample"
        )
        app.push_screen(FormScreen("sample", entry, entry["actions"][0]))
        await wait_until(lambda: isinstance(app.screen, FormScreen))
        await pilot.pause()
        from textual.widgets import TextArea

        area = app.screen.query_one("#form-json", TextArea)
        area.text = "[1, 2]"
        await pilot.press("ctrl+s")
        await pilot.pause()
        assert "JSON object" in str(app.screen.query_one("#form-error").render())


async def test_json_form_submits_object_input() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.pause()
        from lifeos.ui.screens.form import FormScreen

        entry = next(
            e for e in app.catalog["resources"] if e["name"] == "sample"
        )
        app.push_screen(FormScreen("sample", entry, entry["actions"][0]))
        await wait_until(lambda: isinstance(app.screen, FormScreen))
        await pilot.pause()
        from textual.widgets import TextArea

        area = app.screen.query_one("#form-json", TextArea)
        area.text = '{"title": "Hello"}'
        await pilot.press("ctrl+s")
        await wait_until(lambda: server.bodies)
        body = server.bodies[-1]
        assert body["action"] == "create"
        assert body["input"] == {"title": "Hello"}


async def test_update_without_changes_is_rejected_in_the_form() -> None:
    server = FakeServer()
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
        await pilot.press("ctrl+s")  # nothing changed
        await pilot.pause()
        assert "No changes" in str(app.screen.query_one("#form-error").render())
        assert server.bodies == []
        assert isinstance(app.screen, FormScreen)


async def test_form_cancel_changes_nothing() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.press("c")
        await wait_until(lambda: isinstance(app.screen, FormScreen))
        await pilot.press("escape")
        await pilot.pause()
        assert server.bodies == []
        assert isinstance(app.screen, RecordsScreen)


async def test_delete_modal_cancel_keeps_record() -> None:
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
        await pilot.press("escape")
        await pilot.pause()
        assert isinstance(app.screen, DetailScreen)
        assert server.bodies == []
        assert "r1" in server.records


async def test_amount_validation_blocks_bad_numbers() -> None:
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
        form.query_one("#field-amount").value = "-5"
        form.query_one("#field-currency").value = "INR"
        form.query_one("#field-category").value = "Food"
        form.query_one("#field-date").value = "2026-12-06"
        form.query_one("#field-description").value = "x"
        await pilot.press("ctrl+s")
        await pilot.pause()
        assert "greater than 0" in str(app.screen.query_one("#form-error").render())
        assert server.bodies == []
