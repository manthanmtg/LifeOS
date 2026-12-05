"""Parser/output behaviour and the fixture-driven workflow."""

from __future__ import annotations

import json

import httpx
import pytest
from conftest import VALID_TOKEN, json_response, load_fixture, make_transport, run_main

from lifeoscli import commands
from lifeoscli.errors import LocalError
from lifeoscli.http import CliHttpClient

ORIGIN = "https://lifeos.example"


def envelope(payload, status=200):
    return json_response(payload, status)


def client_with(handler) -> CliHttpClient:
    return CliHttpClient(ORIGIN, VALID_TOKEN, transport=make_transport(handler))


def session_ok(request: httpx.Request):
    assert request.headers["authorization"] == f"Bearer {VALID_TOKEN}"
    return envelope(
        {
            "success": True,
            "data": {
                "apiMajor": 1,
                "generationId": "gen-1",
                "mode": "read",
                "expiresAt": "2026-06-30T00:00:00.000Z",
            },
            "meta": {"apiVersion": 1, "requestId": "req-s"},
        }
    )


def capabilities_ok(request: httpx.Request):
    return envelope(load_fixture("capabilities.example.json"))


def test_help_and_version_work_offline():
    code, out, err = run_main(["--version"])
    assert code == 0
    assert out.startswith("lifeoscli")


def test_missing_credentials_exit_3(monkeypatch):
    code, out, err = run_main(["modules"])
    assert code == 3
    assert "auth login" in err
    assert out == ""  # JSON success never mixes with failures on stdout


def test_parser_errors_respect_global_json_format():
    code, out, err = run_main(["--format", "json", "unknown-command"])
    assert code == 2
    # The machine-readable envelope lands on stderr even on parser errors.
    assert '"INVALID_INPUT"' in err
    assert out == ""


def test_modules_json_uses_fixture(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)

    def handler(request: httpx.Request):
        if request.url.path.endswith("/capabilities"):
            return capabilities_ok(request)
        raise AssertionError("unexpected call")

    from lifeoscli import main as main_module

    real_client = CliHttpClient

    class FakeClient(real_client):
        def __init__(self, *args, **kwargs):
            kwargs.setdefault("transport", make_transport(handler))
            super().__init__(*args, **kwargs)

    monkeypatch.setattr(main_module, "CliHttpClient", FakeClient)

    code, out, err = run_main(["--format", "json", "modules"])
    assert code == 0
    payload = json.loads(out)
    assert payload["success"] is True
    assert any(m["slug"] == "expenses" and m["status"] == "available" for m in payload["data"])
    assert any(m["slug"] == "whiteboard" and m["status"] == "planned" for m in payload["data"])


def test_describe_shows_planned_reason(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)

    def handler(request: httpx.Request):
        return capabilities_ok(request)

    from lifeoscli import main as main_module

    real_client = CliHttpClient

    class FakeClient(real_client):
        def __init__(self, *args, **kwargs):
            kwargs.setdefault("transport", make_transport(handler))
            super().__init__(*args, **kwargs)

    monkeypatch.setattr(main_module, "CliHttpClient", FakeClient)

    code, out, err = run_main(["describe", "whiteboard", "draw"])
    assert code == 0
    assert "Drawing on a whiteboard requires the browser canvas editor." in out
    assert "/admin/whiteboard" in out

    code, out, err = run_main(["--format", "json", "describe", "expenses", "list"])
    assert code == 0
    payload = json.loads(out)
    assert payload["data"]["actions"][0]["name"] == "list"


def test_typed_expense_flags_build_wire_input():
    from lifeoscli.commands import build_input

    input_obj = build_input(
        "expenses",
        "create",
        {
            "--amount": ["180"],
            "--currency": ["INR"],
            "--description": ["Lunch"],
            "--category": ["Food"],
            "--date": ["2026-12-05"],
            "--tag": ["one", "two"],
        },
        None,
    )
    assert input_obj == {
        "amount": 180.0,
        "currency": "INR",
        "description": "Lunch",
        "category": "Food",
        "date": "2026-12-05",
        "tags": ["one", "two"],
    }

    with pytest.raises(LocalError):
        build_input("expenses", "create", {"--amount": ["-3"], "--description": ["x"], "--category": ["y"]}, None)

    with pytest.raises(LocalError):
        # Mixed input modes.
        build_input("expenses", "create", {"--amount": ["3"]}, "input.json")

    with pytest.raises(LocalError):
        # Duplicate JSON keys are rejected.
        commands.load_input_object.__globals__  # noqa: B018
        from lifeoscli.commands import _parse_json_object

        _parse_json_object('{"amount": 1, "amount": 2}', "-")


def test_generic_input_rejects_unknown_options():
    from lifeoscli.commands import build_input

    with pytest.raises(LocalError) as excinfo:
        build_input("todo", "create", {"--banana": ["yes"]}, None)
    assert "Unknown option" in str(excinfo.value)


def test_decimal_amount_validation():
    assert commands.parse_decimal_amount("180") == 180.0
    assert commands.parse_decimal_amount(" 12.50 ") == 12.5
    with pytest.raises(LocalError):
        commands.parse_decimal_amount("abc")
    with pytest.raises(LocalError):
        commands.parse_decimal_amount("0")
    with pytest.raises(LocalError):
        commands.parse_decimal_amount("-1")


def test_filters_validation():
    with pytest.raises(LocalError):
        commands.filters_from_args(["category"], [("banana", "yes")])
    assert commands.filters_from_args(["category"], [("category", "Food")]) == {"category": "Food"}


def test_headless_delete_requires_version_and_yes(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)

    def handler(request: httpx.Request):
        return capabilities_ok(request)

    from lifeoscli import main as main_module

    class FakeClient(CliHttpClient):
        def __init__(self, *args, **kwargs):
            kwargs.setdefault("transport", make_transport(handler))
            super().__init__(*args, **kwargs)

    monkeypatch.setattr(main_module, "CliHttpClient", FakeClient)

    code, out, err = run_main(["delete", "expenses", "6933a2f4c1b2e8f9a0b3c4d5"])
    assert code == 2
    assert "--version" in err


def test_machine_error_envelope_goes_to_stderr(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)

    def handler(request: httpx.Request):
        return envelope(load_fixture("error.ineligible.json"), status=422)

    from lifeoscli import main as main_module

    class FakeClient(CliHttpClient):
        def __init__(self, *args, **kwargs):
            kwargs.setdefault("transport", make_transport(handler))
            super().__init__(*args, **kwargs)

    monkeypatch.setattr(main_module, "CliHttpClient", FakeClient)

    code, out, err = run_main(["--format", "json", "run", "whiteboard", "draw"])
    assert code == 7
    payload = json.loads(err)
    assert payload["error"]["code"] == "ACTION_NOT_ELIGIBLE"
    assert payload["error"]["hint"] == "Open /admin/whiteboard."
    assert out == ""


def test_action_planned_exit_7(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)

    def handler(request: httpx.Request):
        if request.url.path.endswith("/capabilities"):
            return capabilities_ok(request)
        return envelope(
            {
                "success": False,
                "error": {
                    "code": "ACTION_PLANNED",
                    "message": "Ledger CSV export ships in wave C.",
                    "resource": "expenses",
                    "action": "export",
                },
                "meta": {"apiVersion": 1, "requestId": "req-p"},
            },
            status=501,
        )

    from lifeoscli import main as main_module

    class FakeClient(CliHttpClient):
        def __init__(self, *args, **kwargs):
            kwargs.setdefault("transport", make_transport(handler))
            super().__init__(*args, **kwargs)

    monkeypatch.setattr(main_module, "CliHttpClient", FakeClient)

    code, out, err = run_main(["run", "expenses", "export"])
    assert code == 7
    assert "wave C" in err


def test_list_json_with_pagination_fixture(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)

    def handler(request: httpx.Request):
        if request.url.path.endswith("/capabilities"):
            return capabilities_ok(request)
        assert "from=2026-12-01" in str(request.url)
        assert "to=2027-01-01" in str(request.url)
        return envelope(
            {
                "success": True,
                "data": [load_fixture("expense.created.json")["data"]],
                "meta": {"apiVersion": 1, "requestId": "req-l", "nextCursor": "abc123"},
            }
        )

    from lifeoscli import main as main_module

    class FakeClient(CliHttpClient):
        def __init__(self, *args, **kwargs):
            kwargs.setdefault("transport", make_transport(handler))
            super().__init__(*args, **kwargs)

    monkeypatch.setattr(main_module, "CliHttpClient", FakeClient)

    code, out, err = run_main(
        [
            "--format", "json", "list", "expenses",
            "--filter", "from", "2026-12-01",
            "--filter", "to", "2027-01-01",
        ]
    )
    assert code == 0
    payload = json.loads(out)
    assert payload["meta"]["nextCursor"] == "abc123"
    assert payload["data"][0]["payload"]["description"] == "Lunch"
    assert payload["data"][0]["id"] == "6933a2f4c1b2e8f9a0b3c4d5"


def test_create_workflow_roundtrip(fake_keyring, monkeypatch, tmp_path):
    """The create → get → update → delete walkthrough against fixtures."""
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)

    created_fixture = load_fixture("expense.created.json")
    version = created_fixture["data"]["version"]
    seen = {"versions": [], "bodies": []}

    def handler(request: httpx.Request):
        path = request.url.path
        if path.endswith("/capabilities"):
            return capabilities_ok(request)
        if path.endswith("/create"):
            seen["bodies"].append(json.loads(request.content))
            return envelope(created_fixture, status=201)
        if path.endswith("/update"):
            seen["bodies"].append(json.loads(request.content))
            updated = json.loads(json.dumps(created_fixture))
            updated["data"]["payload"]["category"] = "Dining"
            updated["data"]["version"] = "v1-" + "f" * 32
            updated["meta"]["requestId"] = "req-u"
            return envelope(updated)
        if path.endswith("/delete"):
            seen["bodies"].append(json.loads(request.content))
            return envelope(
                {
                    "success": True,
                    "data": {"id": created_fixture["data"]["id"], "deleted": True},
                    "meta": {"apiVersion": 1, "requestId": "req-d"},
                }
            )
        raise AssertionError(f"unexpected path {path}")

    from lifeoscli import main as main_module

    class FakeClient(CliHttpClient):
        def __init__(self, *args, **kwargs):
            kwargs.setdefault("transport", make_transport(handler))
            super().__init__(*args, **kwargs)

    monkeypatch.setattr(main_module, "CliHttpClient", FakeClient)

    code, out, err = run_main(
        [
            "create", "expenses", "--amount", "180", "--currency", "INR",
            "--description", "Lunch", "--category", "Food", "--date", "2026-12-05",
        ]
    )
    assert code == 0
    assert seen["bodies"][-1]["input"]["description"] == "Lunch"

    expense_id = created_fixture["data"]["id"]
    code, out, err = run_main(
        [
            "update", "expenses", expense_id,
            "--category", "Dining", "--version", version,
        ]
    )
    assert code == 0
    assert seen["bodies"][-1]["version"] == version
    assert seen["bodies"][-1]["input"]["category"] == "Dining"

    code, out, err = run_main(
        [
            "delete", "expenses", expense_id,
            "--version", "v1-" + "f" * 32, "--yes",
        ]
    )
    assert code == 0
    assert seen["bodies"][-1]["version"] == "v1-" + "f" * 32
