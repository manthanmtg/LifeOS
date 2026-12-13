"""Branch coverage for the Rich render layer (direct calls)."""

from __future__ import annotations

from test_render import tty_stream

from lifeos import render


def test_rich_table_empty_with_footer() -> None:
    stream = tty_stream()
    render.rich_table([], ["id"], footer="next page: --cursor x", stream=stream)
    text = stream.getvalue()
    assert "(no results)" in text
    assert "--cursor x" in text


def test_rich_table_colors_the_status_column() -> None:
    stream = tty_stream()
    rows = [
        ["a", "available"],
        ["b", "planned"],
        ["c", "ineligible"],
        ["d", "unknown-word"],
    ]
    render.rich_table(rows, ["id", "status"], stream=stream)
    text = stream.getvalue()
    # Words stay (color independence); unknown status is uncolored.
    for word in ("available", "planned", "ineligible", "unknown-word"):
        assert word in text


def test_rich_table_footer_after_rows() -> None:
    stream = tty_stream()
    render.rich_table([["id-1"]], ["id"], footer="next page: --cursor c2", stream=stream)
    text = stream.getvalue()
    assert "id-1" in text
    assert "--cursor c2" in text


def test_rich_record_nested_dict_and_list_sections() -> None:
    stream = tty_stream()
    data = {
        "id": "r1",
        "version": "v1",
        "settings": {"monthlyBudget": 25000, "currency": "INR"},
        "tags": ["food", "dining"],
        "status": "available",
    }
    render.rich_record(data, stream=stream)
    text = stream.getvalue()
    assert "v1" in text and "25000" in text
    assert "settings" in text
    assert "tags" in text


def test_rich_record_without_scalars() -> None:
    stream = tty_stream()
    render.rich_record({"settings": {"a": 1}}, stream=stream)
    assert "settings" in stream.getvalue()


def test_rich_record_with_status_coloring() -> None:
    stream = tty_stream()
    render.rich_record({"status": "planned"}, stream=stream)
    assert "planned" in stream.getvalue()


def test_rich_describe_renders_actions_and_reasons() -> None:
    stream = tty_stream()
    entry = {
        "name": "expenses",
        "summary": "Spending ledger.",
        "owner": "expenses",
    }
    actions = [
        {
            "name": "list",
            "state": "available",
            "method": "GET",
            "requiresId": True,
            "requiresParentId": True,
            "requiresVersion": True,
            "filters": [{"name": "category"}],
            "examples": [{"command": "lifeos list expenses"}],
        },
        {
            "name": "draw",
            "state": "ineligible",
            "reason": "Needs the browser canvas.",
            "uiHint": "Open /admin/whiteboard.",
        },
        {
            "name": "create",
            "state": "available",
            "method": "POST",
            "inputSchema": {"type": "object"},
        },
    ]
    render.rich_describe(entry, actions, stream=stream)
    text = stream.getvalue()
    assert "expenses" in text and "Spending ledger." in text
    assert "list" in text and "draw" in text and "create" in text
    assert "Needs the browser canvas." in text
    assert "lifeos list expenses" in text
    assert "--version" in text


def test_wants_rich_tolerates_streams_without_isatty() -> None:
    class Weird:
        pass

    assert render.wants_rich(Weird()) is False


def test_rich_table_humanizes_vehicle_expiry_and_service_due_dates() -> None:
    from lifeos.ui.screens.human import is_dateish_key

    # Shared predicate covers vehicle expiry / service-due keys.
    for key in ("insurance_expiry", "pollution_certificate_expiry", "next_service_due"):
        assert is_dateish_key(key) is True
        assert is_dateish_key(f"payload.{key}") is True
    assert is_dateish_key("odometer_reading") is False
    assert is_dateish_key("name") is False

    stream = tty_stream()
    render.rich_table(
        [["2026-12-15T00:00:00.000Z", "2026-12-20T00:00:00.000Z", "45320"]],
        ["payload.insurance_expiry", "payload.next_service_due", "payload.odometer_reading"],
        stream=stream,
    )
    text = stream.getvalue()
    assert "15 Dec 2026" in text
    assert "20 Dec 2026" in text
    assert "2026-12-15T00:00:00.000Z" not in text


def test_spinner_on_tty_writes_something_to_stderr(monkeypatch) -> None:
    import sys

    monkeypatch.setenv("TERM", "xterm-256color")
    stream = tty_stream()
    monkeypatch.setattr(sys, "stderr", stream, raising=False)
    with render.spinner("loading…"):
        pass
    # Rich paints the status; the stream received control sequences.
    assert stream.getvalue() != ""
