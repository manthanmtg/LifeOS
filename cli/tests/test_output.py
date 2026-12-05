"""Output rendering behaviour."""

from __future__ import annotations

import io
import json

from lifeoscli import output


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


def test_machine_output_detection(monkeypatch):
    import sys

    # Explicit json always wins.
    assert output.is_machine_output("json") is True
    # A non-tty stdout means machine mode.
    monkeypatch.setattr(sys.stdout, "isatty", lambda: False, raising=False)
    assert output.is_machine_output(None) is True


def test_missing_required_envelope_field_is_compatible_exit():
    import pytest

    from lifeoscli.errors import CompatibilityError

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
