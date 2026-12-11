"""Tests for Crop History CLI typed flags, fuzzy entries, and TUI presentation."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer

from lifeos import commands, fuzzy
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.form import FormScreen
from lifeos.ui.screens.records import _generic_cells


@pytest.mark.parametrize("action", ["lock-period", "unlock-period"])
def test_crop_history_run_requires_confirmation(monkeypatch, tmp_path, action) -> None:
    period = tmp_path / "period.json"
    period.write_text('{"crop_id":"cotton","schedule_period":"2025-26"}')
    args = SimpleNamespace(resource="crop-history", action=action, input=str(period))
    client = Mock()
    catalog = {
        "resources": [
            {
                "name": "crop-history",
                "actions": [
                    {"name": action, "state": "available", "requiresConfirmation": True}
                ],
            }
        ],
    }
    monkeypatch.setattr(commands, "fetch_capabilities", lambda _client: catalog)
    monkeypatch.setattr(commands, "is_headless", lambda: True)
    monkeypatch.setattr(commands.output, "print_record_result", Mock())

    with pytest.raises(LocalError, match="explicit --yes"):
        commands.cmd_run(args, client)
    client.request.assert_not_called()

    args.yes = True
    assert commands.cmd_run(args, client) == 0
    client.request.assert_called_once_with(
        "POST",
        f"/resources/crop-history/{action}",
        json_body={
            "input": {"crop_id": "cotton", "schedule_period": "2025-26"},
            "confirmed": True,
        },
        query={},
    )


def test_crop_history_typed_flags() -> None:
    crop_input = commands.build_input(
        "crop-history",
        "create",
        {
            "--crop-id": ["wheat-2026"],
            "--schedule-period": ["2026-Q4"],
            "--notes": ["Initial sowing"],
        },
        None,
    )
    assert crop_input == {
        "crop_id": "wheat-2026",
        "schedule_period": "2026-Q4",
        "notes": "Initial sowing",
    }

    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("crop-history", "create", {"--bad": ["x"]}, None)


def test_fuzzy_includes_crop_history_commands() -> None:
    ranked = fuzzy.rank_commands("crop history")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("crop-history" in text for text in texts)


def test_crop_history_generic_cells_humanize_dates() -> None:
    record = {
        "id": "ch1",
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "crop_id": "wheat-2026",
            "schedule_period": "2026-Q4",
            "notes": "Initial sowing",
        },
    }
    assert _generic_cells(
        record,
        [
            "id",
            "payload.crop_id",
            "payload.schedule_period",
            "payload.notes",
            "updated_at",
        ],
    ) == ["ch1", "wheat-2026", "2026-Q4", "Initial sowing", "5 Dec 2026, 10:15"]


@pytest.mark.asyncio
async def test_tui_form_renders_typed_fields_for_crop_history() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        entry = {
            "name": "crop-history",
            "owner": "crop-history",
            "actions": [
                {
                    "name": "update",
                    "verb": "update",
                    "method": "POST",
                    "requiresId": True,
                    "requiresVersion": True,
                    "inputSchema": {"type": "object", "properties": {}},
                    "state": "available",
                }
            ],
        }
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {"crop_id": "wheat-2026", "schedule_period": "2026-Q4"},
        }
        screen = FormScreen("crop-history", entry, entry["actions"][0], record=record)
        await app.push_screen(screen)
        await pilot.pause()

        screen.query_one("#field-notes").value = "Harvest complete"
        body = screen._build_body()
        assert body["input"] == {"notes": "Harvest complete"}

@pytest.mark.asyncio
async def test_tui_crop_history_lock_prefills_period_and_requires_confirmation() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        action = {
            "name": "lock-period",
            "requiresConfirmation": True,
            "inputSchema": {"required": ["crop_id", "schedule_period"]},
        }
        period = {"crop_id": "cotton", "schedule_period": "2025-26"}
        screen = FormScreen("crop-history", {}, action, record={"payload": period})
        await app.push_screen(screen)
        await pilot.pause()
        submit = Mock()
        screen._submit = submit

        screen.action_submit()
        submit.assert_not_called()
        screen.query_one("#form-confirm").value = "yes"
        screen.action_submit()
        submit.assert_called_once_with({"input": period, "confirmed": True})
