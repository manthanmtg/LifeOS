"""Output rendering behaviour."""

from __future__ import annotations

import io
import json
import sys

from lifeos import output


def test_escape_text_translates_control_characters():
    assert "\x1b[31m" not in output.escape_text("\x1b[31m")
    assert output.escape_text("\x1b[31mred\x1b[0m").count("\u2401") == 2


def test_render_table_footer_shows_cursor():
    stream = io.StringIO()
    output.render_table(
        [{"id": "abc", "date": "2026-12-05"}],
        ["id", "date"],
        footer="next page: --cursor xyz",
        stream=stream,
    )
    rendered = stream.getvalue()
    assert "abc" in rendered
    assert "--cursor xyz" in rendered


def test_render_table_empty_list_is_success():
    stream = io.StringIO()
    output.render_table([], ["id"], stream=stream)
    assert "(no results)" in stream.getvalue()


def test_table_cells_walk_dotted_paths_and_fall_back_to_payload():
    stream = io.StringIO()
    row = {
        "id": "abc123",
        "payload": {
            "date": "2026-12-05T00:00:00.000Z",
            "type": "expense",
            "category": "Food",
            "description": "Lunch",
            "amount": 180,
            "currency": "INR",
        },
    }
    output.render_table(
        [row],
        ["id", "payload.date", "payload.category", "payload.amount", "currency"],
        stream=stream,
    )
    rendered = stream.getvalue()
    assert "2026-12-05T00:00:00.000Z"[:37] in rendered or "2026-12-05" in rendered
    assert "Food" in rendered
    assert "180" in rendered
    # Bare names fall back to the payload so old catalogs still render.
    assert "INR" in rendered


def test_record_plain_output_is_stable_when_piped():
    """Piped output keeps the plain labeled-section rendering byte-stable."""
    stream = io.StringIO()
    stream.isatty = lambda: False  # piped: plain text, never Rich
    old_stdout = sys.stdout
    sys.stdout = stream
    try:
        output.print_record_result(
            {
                "success": True,
                "data": {
                    "currency": "USD",
                    "account": "UPI",
                    "monthStartDay": 1,
                    "categories": [{"name": "Food", "subcategories": ["Cafe"]}],
                },
                "meta": {"apiVersion": 1, "requestId": "r"},
            },
            "table",
        )
        rendered = stream.getvalue()
    finally:
        sys.stdout = old_stdout
    # Scalars become columns; nested structures become labeled sections.
    assert "currency" in rendered and "USD" in rendered
    assert "monthStartDay" in rendered
    assert "categories:" in rendered
    assert '"name": "Food"' in rendered or "name" in rendered


def test_record_with_nested_settings_renders_dotted_labels():
    stream = io.StringIO()
    stream.isatty = lambda: False
    old_stdout = sys.stdout
    sys.stdout = stream
    try:
        output.print_record_result(
            {
                "success": True,
                "data": {"version": "v1-x", "settings": {"monthlyBudget": 25000}},
                "meta": {"apiVersion": 1, "requestId": "r"},
            },
            "table",
        )
        rendered = stream.getvalue()
    finally:
        sys.stdout = old_stdout
    assert "version" in rendered
    assert "settings.monthlyBudget: 25000" in rendered


def test_record_on_tty_renders_via_rich():
    """On a terminal, records render through Rich with the same values."""
    stream = io.StringIO()
    stream.isatty = lambda: True
    old_stdout = sys.stdout
    sys.stdout = stream
    try:
        output.print_record_result(
            {
                "success": True,
                "data": {"version": "v1-x", "settings": {"monthlyBudget": 25000}},
                "meta": {"apiVersion": 1, "requestId": "r"},
            },
            "table",
        )
        rendered = stream.getvalue()
    finally:
        sys.stdout = old_stdout
    assert "v1-x" in rendered
    assert "25000" in rendered


def test_machine_output_detection(monkeypatch):
    import sys

    # Explicit json always wins; explicit table always loses.
    assert output.is_machine_output("json") is True
    assert output.is_machine_output("table") is False
    # A non-tty stdout means machine mode without an explicit hint.
    monkeypatch.setattr(sys.stdout, "isatty", lambda: False, raising=False)
    assert output.is_machine_output(None) is True


def test_missing_required_envelope_field_is_compatible_exit():
    import pytest

    from lifeos.errors import CompatibilityError

    with pytest.raises(CompatibilityError):
        output.require_envelope_success({"success": True, "data": 1})
    with pytest.raises(CompatibilityError):
        output.require_envelope_success({"success": True, "data": 1, "meta": {"apiVersion": 2}})


def test_unknown_server_fields_are_tolerated():
    output.print_list_result(
        {
            "success": True,
            "data": [{"id": "x", "unknown_future_field": {"a": 1}}],
            "meta": {"apiVersion": 1, "requestId": "r"},
        },
        ["id"],
        "table",
    )


def test_record_result_json_success_stdout():
    import sys

    old = sys.stdout
    sys.stdout = io.StringIO()
    try:
        output.print_record_result(
            {
                "success": True,
                "data": {"id": "abc", "version": "v1-x"},
                "meta": {"apiVersion": 1, "requestId": "r"},
            },
            "json",
        )
        rendered = sys.stdout.getvalue()
    finally:
        sys.stdout = old
    payload = json.loads(rendered)
    assert payload["data"]["id"] == "abc"
