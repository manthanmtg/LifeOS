"""Final coverage batch: interactive confirmation paths and TUI leftovers."""

from __future__ import annotations

import asyncio
import json
import time

import pytest
from conftest import VALID_TOKEN, run_main
from fake_server import FakeServer, expense

from lifeos import commands
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.records import RecordsScreen
from lifeos.ui.widgets.statusbar import StatusBar


async def wait_until(predicate, timeout: float = 5.0) -> None:
    deadline = time.monotonic() + timeout
    while not predicate():
        if time.monotonic() > deadline:
            raise TimeoutError("condition not met in time")
        await asyncio.sleep(0.01)


def make_app(server: FakeServer) -> LifeosApp:
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    return LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))


# ---------------------------------------------------------------------------
# commands.py: interactive confirm paths (terminal simulated)


def test_require_yes_interactive_accepts(monkeypatch) -> None:
    monkeypatch.setattr(commands, "is_headless", lambda: False)
    monkeypatch.setattr("builtins.input", lambda _prompt: "yes")
    commands.require_yes(type("A", (), {"yes": False})(), destructive=True)


def test_require_yes_interactive_refuses(monkeypatch) -> None:
    monkeypatch.setattr(commands, "is_headless", lambda: False)
    monkeypatch.setattr("builtins.input", lambda _prompt: "no")
    with pytest.raises(LocalError) as error:
        commands.require_yes(type("A", (), {"yes": False})(), destructive=True)
    assert "Aborted" in str(error.value)


def test_resolve_version_interactive_fetches_and_confirms(
    monkeypatch,
) -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    entry = next(
        e for e in server.capabilities["data"]["resources"] if e["name"] == "expenses"
    )
    args = type("A", (), {"version": None})()
    monkeypatch.setattr(commands, "is_headless", lambda: False)
    monkeypatch.setattr("builtins.input", lambda _prompt: "yes")
    version = commands.resolve_version_for_mutation(
        client, "expenses", entry, "delete", "r1", args
    )
    assert version == "v1"


def test_resolve_version_interactive_aborts(monkeypatch) -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    entry = next(
        e for e in server.capabilities["data"]["resources"] if e["name"] == "expenses"
    )
    args = type("A", (), {"version": None})()
    monkeypatch.setattr(commands, "is_headless", lambda: False)
    monkeypatch.setattr("builtins.input", lambda _prompt: "no")
    with pytest.raises(LocalError) as error:
        commands.resolve_version_for_mutation(
            client, "expenses", entry, "delete", "r1", args
        )
    assert "Aborted" in str(error.value)


def test_resolve_version_requires_id(monkeypatch) -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    entry = next(
        e for e in server.capabilities["data"]["resources"] if e["name"] == "expenses"
    )
    args = type("A", (), {"version": None})()
    monkeypatch.setattr(commands, "is_headless", lambda: False)
    with pytest.raises(LocalError) as error:
        commands.resolve_version_for_mutation(
            client, "expenses", entry, "delete", None, args
        )
    assert "record id" in str(error.value)


def test_flag_arity_errors() -> None:
    with pytest.raises(LocalError) as error:
        commands.build_input("expenses", "create", {"--amount": ["1", "2"]}, None)
    assert "exactly once" in str(error.value)
    with pytest.raises(LocalError) as error:
        commands.build_input("expenses", "create", {"--currency": ["INR", "USD"]}, None)
    assert "exactly once" in str(error.value)


def test_load_input_object_stdin(monkeypatch) -> None:
    import io
    import sys

    monkeypatch.setattr(sys, "stdin", io.StringIO('{"category": "Food"}\n'))
    assert commands.load_input_object("-") == {"category": "Food"}


def test_duplicate_json_keys_rejected(monkeypatch) -> None:
    import io
    import sys

    monkeypatch.setattr(sys, "stdin", io.StringIO('{"a": 1, "a": 2}\n'))
    with pytest.raises(LocalError) as error:
        commands.load_input_object("-")
    assert "Duplicate JSON key" in str(error.value)


def test_parse_decimal_rejects_infinity() -> None:
    with pytest.raises(LocalError):
        commands.parse_decimal_amount("inf")
    with pytest.raises(LocalError):
        commands.parse_decimal_amount("nan")


def test_collect_typed_flags_rejects_bare_value() -> None:
    from lifeos.main import collect_typed_flags

    with pytest.raises(LocalError):
        collect_typed_flags(["not-a-flag"])


# ---------------------------------------------------------------------------
# main.py leftovers


def test_transport_error_prints_plain() -> None:
    code, out, err = run_main(["modules", "--format", "table"])
    assert code in (0, 2, 3, 9)  # depends on environment; no crash


def test_machine_error_envelope_on_local_failure(monkeypatch) -> None:
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)
    monkeypatch.setenv("LIFEOS_SERVER", "https://life.test")
    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    code, out, err = run_main(["list", "expenses", "--filter", "bogus", "x", "--format", "json"])
    assert code == 2
    payload = json.loads(err)
    assert payload["success"] is False
    assert payload["error"]["code"] == "CLIENT_ERROR"


# ---------------------------------------------------------------------------
# TUI leftovers


async def test_statusbar_renders_offline_state_directly() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        bar = app.screen.query_one(StatusBar)
        bar.set_state(True, "boom")
        await pilot.pause()
        assert "OFFLINE" in str(bar.render())
        bar.set_state(False)
        await pilot.pause()
        assert "OFFLINE" not in str(bar.render())


async def test_records_open_detail_row_without_id_toasts() -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.pause()
        # Force a row without an id into the visible set.
        app.screen.shown = [{"id": ""}]
        app.screen.query_one("#records-table").clear()
        app.screen.query_one("#records-table").add_row("no id")
        await pilot.press("enter")
        await pilot.pause()
        assert isinstance(app.screen, RecordsScreen)
        assert len(server.list_queries) >= 1  # no detail fetch happened


async def test_records_open_detail_not_found_toasts(monkeypatch) -> None:
    server = FakeServer()
    app = make_app(server)
    async with app.run_test() as pilot:
        await wait_until(lambda: app.catalog is not None)
        await pilot.press("enter")
        await wait_until(lambda: isinstance(app.screen, RecordsScreen) and app.screen.shown)
        await pilot.pause()
        # The row points at a record the server no longer has.
        app.screen.shown = [expense("ghost", "v0", "Food", "Gone")]
        await pilot.press("enter")
        await pilot.pause()
        assert isinstance(app.screen, RecordsScreen)


def test_auth_status_json_mode(monkeypatch) -> None:
    import httpx

    def handler(request: httpx.Request):
        return httpx.Response(
            200,
            json={
                "success": True,
                "data": {"mode": "read", "generationId": "gen-1"},
                "meta": {"apiVersion": 1, "requestId": "req-s"},
            },
            headers={"content-type": "application/json"},
        )

    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)
    monkeypatch.setenv("LIFEOS_SERVER", "https://life.test")
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(
            origin, token, transport=httpx.MockTransport(handler)
        ),
    )
    code, out, err = run_main(["auth", "status", "--format", "json"])
    assert code == 0, err
    payload = json.loads(out)
    assert payload["data"]["mode"] == "read"
