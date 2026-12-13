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

    # rename-crop flags are scoped to `run crop-history rename-crop`, not CRUD.
    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("crop-history", "create", {"--new-crop-id": ["areca"]}, None)
    with pytest.raises(LocalError, match="Unknown option"):
        commands.build_input("crop-history", "update", {"--name": ["Areca"]}, None)


def test_crop_history_run_rename_and_lock_typed_flags(monkeypatch) -> None:
    client = Mock()
    catalog = {
        "resources": [
            {
                "name": "crop-history",
                "actions": [
                    {
                        "name": "rename-crop",
                        "verb": "run",
                        "method": "POST",
                        "state": "available",
                        "requiresConfirmation": True,
                        "inputSchema": {
                            "type": "object",
                            "required": ["crop_id"],
                            "properties": {
                                "crop_id": {"type": "string"},
                                "new_crop_id": {"type": "string"},
                                "name": {"type": "string"},
                            },
                        },
                        "examples": [
                            {
                                "title": "Rename crop",
                                "command": 'lifeos run crop-history rename-crop --crop-id pepper --new-crop-id areca --name "Areca" --yes',
                            }
                        ],
                    },
                    {
                        "name": "lock-period",
                        "verb": "run",
                        "method": "POST",
                        "state": "available",
                        "requiresConfirmation": True,
                        "inputSchema": {"required": ["crop_id", "schedule_period"]},
                    },
                ],
            }
        ]
    }
    monkeypatch.setattr(commands, "fetch_capabilities", lambda _client: catalog)
    monkeypatch.setattr(commands, "is_headless", lambda: True)
    monkeypatch.setattr(commands.output, "print_record_result", Mock())

    args = SimpleNamespace(
        resource="crop-history",
        action="rename-crop",
        input=None,
        yes=True,
        flags={"--crop-id": ["pepper"], "--new-crop-id": ["areca"], "--name": ["Areca"]},
    )
    assert commands.cmd_run(args, client) == 0
    client.request.assert_called_once_with(
        "POST",
        "/resources/crop-history/rename-crop",
        json_body={
            "input": {"crop_id": "pepper", "new_crop_id": "areca", "name": "Areca"},
            "confirmed": True,
        },
        query={},
    )

    client.request.reset_mock()
    lock_args = SimpleNamespace(
        resource="crop-history",
        action="lock-period",
        input=None,
        yes=True,
        flags={"--crop-id": ["cotton"], "--schedule-period": ["2025-26"]},
    )
    assert commands.cmd_run(lock_args, client) == 0
    client.request.assert_called_once_with(
        "POST",
        "/resources/crop-history/lock-period",
        json_body={
            "input": {"crop_id": "cotton", "schedule_period": "2025-26"},
            "confirmed": True,
        },
        query={},
    )

    bad_args = SimpleNamespace(
        resource="crop-history",
        action="rename-crop",
        input=None,
        yes=True,
        flags={"--bogus": ["x"]},
    )
    with pytest.raises(LocalError, match="describe crop-history rename-crop"):
        commands.cmd_run(bad_args, client)

    empty_args = SimpleNamespace(
        resource="crop-history",
        action="rename-crop",
        input=None,
        yes=True,
        flags={},
    )
    with pytest.raises(LocalError, match="--crop-id"):
        commands.cmd_run(empty_args, client)


def test_fuzzy_includes_crop_history_commands() -> None:
    ranked = fuzzy.rank_commands("crop history")
    texts = [cmd.text for _score, cmd in ranked]
    assert any("crop-history" in text for text in texts)

    all_texts = [cmd.text for cmd in fuzzy.COMMANDS]
    assert any(text.startswith("lifeos get crop-history ") for text in all_texts)
    assert any(text.startswith("lifeos delete crop-history ") for text in all_texts)
    assert any("run crop-history period-lock-status" in text for text in all_texts)
    assert any("run crop-history lock-period" in text for text in all_texts)
    assert any("run crop-history unlock-period" in text for text in all_texts)
    assert any("run crop-history rename-crop" in text for text in all_texts)


def test_crop_history_generic_cells_and_detail_presentation() -> None:
    from lifeos.ui.screens.human import (
        detail_field_label,
        detail_rows,
        record_hero,
        resource_summary,
    )

    record = {
        "id": "ch1",
        "is_public": False,
        "updated_at": "2026-12-05T10:15:00.000Z",
        "payload": {
            "crop_id": "wheat-2026",
            "schedule_period": "2026-Q4",
            "source_data": {"area-west": {"undried": 1200}, "area-east": {"undried": 950}},
            "summary_data": {"avg_price": 4200},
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

    rows = dict(detail_rows(record))
    assert rows["payload.source_data.area-west.undried"] == "1200"
    assert rows["payload.source_data.area-east.undried"] == "950"
    assert rows["payload.summary_data.avg_price"] == "4200"

    assert detail_field_label("payload.source_data.area-west.undried") == "Area west · Undried"
    assert detail_field_label("payload.source_data.area-east.undried") == "Area east · Undried"
    assert detail_field_label("payload.summary_data.avg_price") == "Summary · Avg price"
    assert detail_field_label("payload.crop_id", table=True) == "Crop"

    hero = str(record_hero("crop-history", record))
    assert "wheat-2026 · 2026-Q4" in hero
    assert "2 areas" in hero
    assert hero.count("2026-Q4") == 1

    summary = str(
        resource_summary(
            "crop-history",
            [record, {"payload": {"crop_id": "coffee", "schedule_period": "2026-Q4"}}],
            {},
        )
    )
    assert "2 crops" in summary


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

        assert len(screen.query("#field-new_crop_id")) == 0
        assert len(screen.query("#field-name")) == 0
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


@pytest.mark.asyncio
async def test_tui_crop_history_rename_renders_typed_fields_and_confirms() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        action = {
            "name": "rename-crop",
            "requiresConfirmation": True,
            "inputSchema": {
                "required": ["crop_id"],
                "properties": {
                    "crop_id": {"type": "string"},
                    "new_crop_id": {"type": "string"},
                    "name": {"type": "string"},
                },
            },
        }
        screen = FormScreen(
            "crop-history",
            {},
            action,
            record={"payload": {"crop_id": "pepper", "schedule_period": "2025-26"}},
        )
        await app.push_screen(screen)
        await pilot.pause()
        assert screen.query_one("#field-crop_id").value == "pepper"
        screen.query_one("#field-new_crop_id").value = "areca"
        screen.query_one("#field-name").value = "Areca"
        screen.query_one("#form-confirm").value = "yes"
        submit = Mock()
        screen._submit = submit
        screen.action_submit()
        submit.assert_called_once_with(
            {
                "input": {"crop_id": "pepper", "new_crop_id": "areca", "name": "Areca"},
                "confirmed": True,
            }
        )
