"""Pilot tests for the rebuilt fuzzy picker (Textual).

Behavior contract carried over from the hand-rolled terminal picker:
typing ranks matches (typos tolerated), Tab fills the best match,
Tab again cycles, editing restarts at the best, Enter runs only when no
<PLACEHOLDER> remains, and Esc quits without running anything.
"""

from __future__ import annotations

import asyncio
import time

from textual.widgets import Input, Label, ListView

from lifeos import fuzzy
from lifeos.fuzzy import FuzzyApp, QueryInput


async def wait_until(predicate, timeout: float = 5.0) -> None:
    deadline = time.monotonic() + timeout
    while not predicate():
        if time.monotonic() > deadline:
            raise TimeoutError("condition not met in time")
        await asyncio.sleep(0.01)


def result_texts(app: FuzzyApp) -> list[str]:
    return [
        item.data
        for item in app.query_one("#results", ListView).children
    ]


async def test_empty_query_lists_the_curated_order() -> None:
    app = FuzzyApp()
    async with app.run_test() as pilot:
        await pilot.pause()
        texts = result_texts(app)
        assert texts == [command.text for command in fuzzy.COMMANDS]


async def test_typo_ranks_the_intended_command_first() -> None:
    app = FuzzyApp()
    async with app.run_test() as pilot:
        await pilot.pause()
        app.query_one("#query", QueryInput).value = "creat expeces"
        await pilot.pause()
        texts = result_texts(app)
        assert texts[0].startswith("lifeos create expenses")


async def test_garbage_query_shows_nothing() -> None:
    app = FuzzyApp()
    async with app.run_test() as pilot:
        await pilot.pause()
        app.query_one("#query", QueryInput).value = "zzzqqq"
        await pilot.pause()
        assert result_texts(app) == []


async def test_tab_fills_the_best_match() -> None:
    app = FuzzyApp()
    async with app.run_test() as pilot:
        await pilot.pause()
        app.query_one("#query", QueryInput).value = "del exp"
        await pilot.pause()
        await pilot.press("tab")
        await pilot.pause()
        filled = app.query_one("#query", Input).value
        assert "delete" in filled and "<ID>" in filled


async def test_tab_again_cycles_to_the_next_match() -> None:
    app = FuzzyApp()
    async with app.run_test() as pilot:
        await pilot.pause()
        app.query_one("#query", QueryInput).value = "del exp"
        await pilot.pause()
        await pilot.press("tab")
        await pilot.pause()
        first = app.query_one("#query", Input).value
        await pilot.press("tab")
        await pilot.pause()
        second = app.query_one("#query", Input).value
        assert first != second


async def test_enter_with_placeholders_is_blocked_in_the_footer() -> None:
    app = FuzzyApp()
    async with app.run_test() as pilot:
        await pilot.pause()
        app.query_one("#query", QueryInput).value = "lifeos get expenses <ID>"
        await pilot.pause()
        await pilot.press("enter")
        await pilot.pause()
        footer = str(app.query_one("#footer", Label).render())
        assert "replace before running" in footer
        assert "<ID>" in footer
        assert app.return_value is None


async def test_enter_on_a_filled_line_exits_with_the_line() -> None:
    app = FuzzyApp()
    async with app.run_test() as pilot:
        await pilot.pause()
        app.query_one("#query", QueryInput).value = "lifeos modules"
        await pilot.pause()
        await pilot.press("enter")
        await pilot.pause()
        assert app.return_value == "lifeos modules"


async def test_escape_exits_without_running() -> None:
    app = FuzzyApp()
    async with app.run_test() as pilot:
        await pilot.pause()
        await pilot.press("escape")
        await pilot.pause()
        assert app.return_value is None
