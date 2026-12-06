"""Tests for Expenses CLI polish: describe typed flags, fuzzy filters, and TUI actions."""

from __future__ import annotations

import copy
import io

import pytest
from conftest import VALID_TOKEN, run_main
from fake_server import FakeServer

from lifeos import fuzzy, render
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.records import RecordsScreen, _action_label, _action_needs_form


def test_describe_expenses_surfaces_typed_flags(fake_keyring, monkeypatch) -> None:
    monkeypatch.setenv("LIFEOS_SERVER", "https://life.test")
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)
    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )

    code, out, err = run_main(["describe", "expenses", "create", "--format", "table"])
    assert code == 0, err
    assert "flags:" in out
    assert "--amount" in out
    assert "--category" in out


def test_rich_describe_expenses_surfaces_typed_flags() -> None:
    stream = io.StringIO()
    stream.isatty = lambda: True  # type: ignore[method-assign]
    entry = {"name": "expenses", "owner": "expenses", "summary": "Ledger."}
    actions = [
        {
            "name": "create",
            "verb": "create",
            "state": "available",
            "method": "POST",
            "inputSchema": {"type": "object"},
        }
    ]
    render.rich_describe(entry, actions, stream=stream)
    rendered = stream.getvalue()
    assert "--amount" in rendered
    assert "--receipt-url" in rendered


def test_fuzzy_includes_expenses_account_and_search_filters() -> None:
    account_ranked = fuzzy.rank_commands("upi")
    assert any("--filter account" in cmd.text for _score, cmd in account_ranked)

    search_ranked = fuzzy.rank_commands("find merchant")
    assert any("--filter search" in cmd.text for _score, cmd in search_ranked)


def test_action_needs_form_handles_empty_strict_schema() -> None:
    assert (
        _action_needs_form(
            {
                "name": "post-recurring",
                "inputSchema": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": False,
                },
            }
        )
        is False
    )
    assert (
        _action_needs_form(
            {
                "name": "summary",
                "inputSchema": {
                    "type": "object",
                    "properties": {"month": {"type": "string"}},
                    "required": ["month"],
                },
            }
        )
        is True
    )
    assert _action_needs_form({"name": "recalc", "inputSchema": {"type": "object"}}) is True

    label = _action_label(
        {
            "name": "post-recurring",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": False,
            },
        }
    )
    assert "needs a form" not in str(label)


@pytest.mark.asyncio
async def test_tui_run_done_formats_collections_and_reloads_on_write(monkeypatch) -> None:
    server = FakeServer()
    capabilities = copy.deepcopy(server.capabilities)
    capabilities["data"]["resources"][0]["actions"].append(
        {
            "name": "post-recurring",
            "verb": "run",
            "mode": "write",
            "method": "POST",
            "state": "available",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": False,
            },
        }
    )
    server.capabilities = capabilities
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = next(
            r for r in app.catalog["resources"] if r["name"] == "expenses"
        )
        screen = RecordsScreen("expenses", entry)
        await app.push_screen(screen)
        await pilot.pause()

        reloads: list[bool] = []
        notes: list[str] = []
        monkeypatch.setattr(screen, "reload", lambda: reloads.append(True))
        monkeypatch.setattr(app, "notify", lambda msg, **kwargs: notes.append(str(msg)))

        screen._run_done(
            {"name": "post-recurring", "mode": "write"},
            {"data": {"created": 2, "schedules": [{"id": "s1"}], "meta": {"ok": True}}},
        )
        assert reloads == [True]
        assert "1 item(s)" in notes[-1]
        assert "{'id'" not in notes[-1]
