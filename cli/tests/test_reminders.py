"""Private reminder commands and terminal form input."""

import pytest
from conftest import VALID_TOKEN
from fake_server import FakeServer

from lifeos import commands, fuzzy
from lifeos.errors import LocalError
from lifeos.http import CliHttpClient
from lifeos.main import build_parser, collect_typed_flags
from lifeos.ui.app import LifeosApp
from lifeos.ui.context import AppContext
from lifeos.ui.screens.form import FormScreen


def test_create_with_multiple_alerts_and_channels() -> None:
    args, extra = build_parser().parse_known_args(
        [
            "create",
            "reminders",
            "--title",
            "Coffee",
            "--due-at",
            "2032-03-13T09:00+05:30",
            "--notify",
            "true",
            "--alert-offset-minutes",
            "60",
            "10",
            "--alert-offset-minutes",
            "0",
            "--channel-id",
            "first",
            "--channel-id",
            "second",
            "--repeat",
            "daily",
            "--repeat-alert-minutes",
            "5",
        ]
    )
    assert commands.build_input(args.resource, "create", collect_typed_flags(extra), None) == {
        "title": "Coffee",
        "due_at": "2032-03-13T09:00+05:30",
        "notify": True,
        "alert_offsets_minutes": [60, 10, 0],
        "channel_ids": ["first", "second"],
        "repeat": "daily",
        "repeat_alert_minutes": 5,
    }


@pytest.mark.parametrize(
    "flags",
    [
        ["--alert-offset-minutes"],
        ["--alert-offset-minutes", "-5"],
        ["--repeat-alert-minutes", "0"],
        ["--title", "A", "--title", "B"],
    ],
)
def test_bad_reminder_flags(flags: list[str]) -> None:
    with pytest.raises(LocalError):
        commands.build_input("reminders", "update", collect_typed_flags(flags), None)


def test_run_actions() -> None:
    assert commands.build_input("reminders", "snooze", {"--minutes": ["10"]}, None) == {
        "minutes": 10,
    }
    assert commands.build_input(
        "reminders", "complete", {"--timezone": ["Asia/Kolkata"]}, None
    ) == {
        "timezone": "Asia/Kolkata",
    }
    ranked = fuzzy.rank_commands("snooze reminder")
    assert "run reminders snooze" in ranked[0][1].text


@pytest.mark.asyncio
async def test_edit_reminder_alerts_without_resubmitting_unchanged_fields() -> None:
    server = FakeServer()
    client = CliHttpClient("https://life.test", VALID_TOKEN, transport=server.transport())
    app = LifeosApp(AppContext(client=client, profile="test", origin="https://life.test"))
    async with app.run_test() as pilot:
        await pilot.pause()
        action = {"name": "update", "requiresId": True, "requiresVersion": True}
        record = {
            "id": "6933a2f4c1b2e8f9a0b3c4d5",
            "version": "v1-" + "a" * 32,
            "payload": {
                "title": "Coffee",
                "notify": True,
                "due_at": "2032-03-14T09:00:00.000Z",
                "repeat_alert_minutes": 5,
                "alert_offsets_minutes": [10, 0],
            },
        }
        screen = FormScreen("reminders", {"name": "reminders"}, action, record=record)
        await app.push_screen(screen)
        await pilot.pause()
        assert "offset" in screen.query_one("#field-due_at").placeholder
        screen.query_one("#field-alert_offsets_minutes").value = "60, 10, 0"
        screen.query_one("#field-repeat_alert_minutes").value = ""
        assert screen._build_body() == {
            "id": record["id"],
            "version": record["version"],
            "input": {"alert_offsets_minutes": [60, 10, 0], "repeat_alert_minutes": None},
        }
