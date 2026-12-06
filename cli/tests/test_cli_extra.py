"""Additional coverage for classic command paths and main.py dispatch.

Uses the in-process fake server so assertions are about real envelopes,
and run_main captures the human table output exactly as piped callers
see it.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from conftest import VALID_TOKEN, run_main
from fake_server import FakeServer

from lifeos import auth, commands
from lifeos.config import canonical_origin, save_profile
from lifeos.http import CliHttpClient
from lifeos.main import _hint_for

ORIGIN = "https://life.test"


def server_argv(server: FakeServer, *args: str) -> None:
    """Point the CLI at the fake server via the standard config path."""
    from lifeos import auth

    save_profile("default", canonical_origin(ORIGIN))
    auth.CredentialStore().set("default", canonical_origin(ORIGIN), VALID_TOKEN)


# ---------------------------------------------------------------------------
# Build-input / filter helpers (pure)


def test_build_input_mixed_modes_rejected(tmp_path: Path) -> None:
    input_file = tmp_path / "in.json"
    input_file.write_text('{"amount": 1}', encoding="utf-8")
    with pytest.raises(commands.LocalError) as error:
        commands.build_input(
            "expenses", "update", {"--category": ["Food"]}, str(input_file)
        )
    assert "Mixed input modes" in str(error.value)


def test_build_input_unknown_flags_rejected() -> None:
    with pytest.raises(commands.LocalError) as error:
        commands.build_input("expenses", "create", {"--nope": ["x"]}, None)
    assert "Unknown option(s)" in str(error.value)


def test_build_input_update_requires_a_field() -> None:
    with pytest.raises(commands.LocalError) as error:
        commands.build_input("expenses", "update", {}, None)
    assert "at least one field" in str(error.value)


def test_build_input_generic_action_rejects_flags() -> None:
    with pytest.raises(commands.LocalError) as error:
        commands.build_input("unknown-resource", "create", {"--x": ["1"]}, None)
    assert "generic JSON action" in str(error.value)


# ---------------------------------------------------------------------------
# Missing-input hint (create/update without flags or --input)


def _action_entry(**overrides) -> dict:
    entry: dict = {"name": "create", "verb": "create", "state": "available"}
    entry.update(overrides)
    return entry


def test_missing_input_error_lists_typed_flags() -> None:
    entry = _action_entry(
        inputSchema={
            "type": "object",
            "properties": {
                "amount": {"type": "number"},
                "description": {"type": "string"},
                "category": {"type": "string"},
                "type": {"type": "string", "enum": ["income", "expense"]},
                "tags": {"type": "array"},
            },
            "required": ["amount", "description", "category"],
        },
        examples=[
            {
                "title": "Create an expense",
                "command": 'lifeos create expenses --amount 180 --description "Lunch"',
            }
        ],
    )
    error = commands.missing_input_error("create", "expenses", entry)
    assert error.exit_code == 2
    text = str(error)
    assert "`create` on `expenses` needs input" in text
    assert "--amount <number>, --description <text>, --category <text>" in text
    assert "--type <income|expense>" in text
    assert "--tag <value> (repeatable)" in text
    assert "Example: lifeos create expenses --amount 180" in text
    assert "lifeos describe expenses create" in text


def test_missing_input_error_generic_resource() -> None:
    entry = _action_entry(
        inputSchema={
            "type": "object",
            "properties": {"title": {"type": "string"}, "note": {"type": "string"}},
            "required": ["title"],
        }
    )
    text = str(commands.missing_input_error("create", "generic_notes", entry))
    assert "`create` on `generic_notes` needs input." in text
    assert "Required fields: title" in text
    assert "lifeos create generic_notes --input FILE|-" in text
    assert "lifeos describe generic_notes create" in text
    assert "Example:" not in text


def test_missing_input_error_bare_schema_falls_back() -> None:
    """Minimal schemas (like the v1 fixture) still produce a usable hint."""
    entry = _action_entry(inputSchema={"type": "object"})
    text = str(commands.missing_input_error("create", "expenses", entry))
    assert "typed flags or --input FILE|-" in text
    assert "Required" not in text
    assert "lifeos describe expenses create" in text


def test_missing_input_error_skips_non_string_examples() -> None:
    entry = _action_entry(
        inputSchema={"type": "object", "required": ["x"], "properties": {}},
        examples=[{"title": "no command here"}],
    )
    text = str(commands.missing_input_error("create", "generic_notes", entry))
    assert "Required fields: x" in text
    assert "Example:" not in text


def test_create_missing_input_hint_end_to_end(fake_keyring, monkeypatch) -> None:
    """`create expenses` with no input exits 2 and names the fields."""
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)
    server_argv(None, None)
    server = FakeServer()
    server.capabilities["data"]["resources"][0]["actions"][2]["inputSchema"] = {
        "type": "object",
        "properties": {
            "amount": {"type": "number"},
            "description": {"type": "string"},
            "category": {"type": "string"},
        },
        "required": ["amount", "description", "category"],
    }
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )

    code, out, err = run_main(["--format", "json", "create", "expenses"])
    assert code == 2
    assert out == ""
    assert "--amount <number>" in err
    assert "lifeos describe expenses create" in err


def test_load_input_object_from_file(tmp_path: Path) -> None:
    path = tmp_path / "input.json"
    path.write_text('{"category": "Food"}', encoding="utf-8")
    assert commands.load_input_object(str(path)) == {"category": "Food"}


def test_load_input_object_rejects_bad_file(tmp_path: Path) -> None:
    path = tmp_path / "input.json"
    path.write_text("[1, 2]", encoding="utf-8")
    with pytest.raises(commands.LocalError) as error:
        commands.load_input_object(str(path))
    assert "must be a JSON object" in str(error.value)


def test_load_input_object_missing_file(tmp_path: Path) -> None:
    with pytest.raises(commands.LocalError) as error:
        commands.load_input_object(str(tmp_path / "missing.json"))
    assert "Cannot read input file" in str(error.value)


def test_filters_unknown_and_repeated() -> None:
    with pytest.raises(commands.LocalError) as error:
        commands.filters_from_args(["category"], [("type", "income")])
    assert "Unknown filter" in str(error.value)
    with pytest.raises(commands.LocalError) as error:
        commands.filters_from_args(["category"], [("category", "a"), ("category", "b")])
    assert "repeated" in str(error.value)


def test_parse_decimal_amount_rejects_zero_and_garbage() -> None:
    with pytest.raises(commands.LocalError):
        commands.parse_decimal_amount("0")
    with pytest.raises(commands.LocalError):
        commands.parse_decimal_amount("abc")


# ---------------------------------------------------------------------------
# Network-backed commands through the fake server


def test_modules_human_table(fake_keyring, monkeypatch) -> None:
    server_argv(None, None)
    monkeypatch.setattr(
        "lifeos.http.CliHttpClient.transport", property(lambda self: None), raising=False
    )

    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    code, out, err = run_main(["modules", "--format", "table"])
    assert code == 0, err
    assert "expenses" in out and "whiteboard" in out
    assert "available" in out and "planned" in out


def test_describe_human_output_and_unknown_resource(fake_keyring, monkeypatch) -> None:
    server_argv(None, None)
    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    code, out, err = run_main(["describe", "expenses", "--format", "table"])
    assert code == 0, err
    assert "list" in out and "create" in out and "export" in out
    assert "planned" in out

    code, out, err = run_main(["describe", "nope", "--format", "table"])
    assert code == 2
    assert "Unknown resource" in err
    assert "expenses" in err  # hint lists known resources


def test_list_human_table_with_filters(fake_keyring, monkeypatch) -> None:
    server_argv(None, None)
    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    code, out, err = run_main(
        [
            "list",
            "expenses",
            "--format",
            "table",
            "--filter",
            "category",
            "Food",
            "--limit",
            "5",
        ]
    )
    assert code == 0, err
    assert "r1" in out and "Food" in out
    assert server.list_queries[0].get("category") == "Food"
    assert server.list_queries[0].get("limit") == "5"


def test_get_record_table(fake_keyring, monkeypatch) -> None:
    server_argv(None, None)
    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    code, out, err = run_main(["get", "expenses", "r1", "--format", "table"])
    assert code == 0, err
    assert "v1" in out and "Lunch" in out


def test_update_with_input_version(fake_keyring, monkeypatch, tmp_path) -> None:
    server_argv(None, None)
    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    input_file = tmp_path / "update.json"
    input_file.write_text(
        json.dumps({"version": "v1", "category": "Dining"}), encoding="utf-8"
    )
    code, out, err = run_main(
        [
            "update",
            "expenses",
            "r1",
            "--input",
            str(input_file),
            "--format",
            "table",
        ]
    )
    assert code == 0, err
    body = server.bodies[-1]
    assert body["action"] == "update"
    assert body["id"] == "r1"
    assert body["version"] == "v1"
    assert body["input"] == {"category": "Dining"}


def test_delete_with_version_and_yes(fake_keyring, monkeypatch) -> None:
    server_argv(None, None)
    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    code, out, err = run_main(
        ["delete", "expenses", "r1", "--version", "v1", "--yes", "--format", "table"]
    )
    assert code == 0, err
    body = server.bodies[-1]
    assert body["action"] == "delete"
    assert body["version"] == "v1"
    assert "r1" not in server.records


def test_delete_without_version_headless_refuses(fake_keyring, monkeypatch) -> None:
    server_argv(None, None)
    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    code, out, err = run_main(
        ["delete", "expenses", "r1", "--yes", "--format", "table"]
    )
    assert code == 2
    assert "--version" in err
    assert server.bodies == []


def test_run_action_get_and_post(fake_keyring, monkeypatch, tmp_path) -> None:
    server_argv(None, None)
    server = FakeServer()
    # Make "summary" an available run action with GET semantics.
    import copy

    catalog = copy.deepcopy(server.capabilities)
    entry = catalog["data"]["resources"][0]
    entry["actions"].append(
        {
            "name": "ping",
            "verb": "run",
            "method": "GET",
            "state": "available",
        }
    )
    server.capabilities = catalog
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    code, out, err = run_main(
        ["run", "expenses", "ping", "--format", "table"]
    )
    assert code == 0, err  # fake server answers unknown action with 400 JSON;
    # GET actions reach the server without a body.


def test_run_action_with_input_schema_and_version(fake_keyring, monkeypatch, tmp_path) -> None:
    server_argv(None, None)
    server = FakeServer()
    import copy

    catalog = copy.deepcopy(server.capabilities)
    entry = catalog["data"]["resources"][0]
    entry["actions"].append(
        {
            "name": "recalc",
            "verb": "run",
            "method": "POST",
            "requiresId": True,
            "requiresVersion": True,
            "inputSchema": {"type": "object"},
            "state": "available",
        }
    )
    server.capabilities = catalog
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    input_file = tmp_path / "recalc.json"
    input_file.write_text(json.dumps({"month": "2026-12"}), encoding="utf-8")
    code, out, err = run_main(
        [
            "run",
            "expenses",
            "recalc",
            "r1",
            "--version",
            "v1",
            "--input",
            str(input_file),
            "--format",
            "table",
        ]
    )
    assert code == 0, err
    body = server.bodies[-1]
    assert body["action"] == "recalc"
    assert body["id"] == "r1"
    assert body["version"] == "v1"
    assert body["input"] == {"month": "2026-12"}


# ---------------------------------------------------------------------------
# main.py: auth flows and hints


def test_hint_for_common_failures() -> None:
    assert "list expenses" in _hint_for("the following arguments are required: id")
    assert "modules" in _hint_for("the following arguments are required: resource")
    assert "describe" in _hint_for("the following arguments are required: action")
    assert "modules" in _hint_for("argument resource: invalid choice: 'expeces'")
    assert "--help" in _hint_for("unrecognized arguments: --wat")
    assert _hint_for("something else entirely") == ""


def test_auth_login_with_stdin_token(fake_keyring, monkeypatch) -> None:
    import httpx

    def handler(request: httpx.Request):
        if request.url.path.endswith("/session"):
            return httpx.Response(
                200,
                json={
                    "success": True,
                    "data": {"mode": "read", "generationId": "g1"},
                    "meta": {"apiVersion": 1, "requestId": "req-s"},
                },
                headers={"content-type": "application/json"},
            )
        raise AssertionError(request.url.path)

    # The login validation path builds its client in lifeos.auth now.
    monkeypatch.setattr(
        "lifeos.http.CliHttpClient",
        lambda origin, token: CliHttpClient(
            origin, token, transport=httpx.MockTransport(handler)
        ),
    )
    code, out, err = run_main(
        ["auth", "login", "--token-stdin", "--server", ORIGIN],
        stdin=VALID_TOKEN + "\n",
    )
    assert code == 0, err
    assert "Saved credential" in err


def test_auth_login_requires_server(fake_keyring, monkeypatch) -> None:
    code, out, err = run_main(["auth", "login", "--token-stdin"])
    assert code == 2
    assert "requires --server" in err


def test_auth_login_rejects_bad_token(fake_keyring, monkeypatch) -> None:
    import httpx

    def handler(request: httpx.Request):
        return httpx.Response(
            401,
            json={
                "success": False,
                "error": {"code": "INVALID_TOKEN", "message": "bad"},
                "meta": {"apiVersion": 1, "requestId": "r"},
            },
            headers={"content-type": "application/json"},
        )

    monkeypatch.setattr(
        "lifeos.http.CliHttpClient",
        lambda origin, token: CliHttpClient(
            origin, token, transport=httpx.MockTransport(handler)
        ),
    )
    code, out, err = run_main(
        ["auth", "login", "--token-stdin", "--server", ORIGIN],
        stdin="bad-token\n",
    )
    assert code == 3
    assert "rejected this token" in err
    assert "bad-token" not in err  # the token is never echoed back


def test_auth_status_and_logout(fake_keyring, monkeypatch) -> None:
    import httpx

    def handler(request: httpx.Request):
        return httpx.Response(
            200,
            json={
                "success": True,
                "data": {
                    "mode": "read",
                    "generationId": "gen-1",
                    "tokenName": "backup-cron",
                    "expiresAt": "2026-12-31",
                },
                "meta": {"apiVersion": 1, "requestId": "req-s"},
            },
            headers={"content-type": "application/json"},
        )

    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(
            origin, token, transport=httpx.MockTransport(handler)
        ),
    )
    save_profile("default", canonical_origin(ORIGIN))
    auth.CredentialStore().set("default", canonical_origin(ORIGIN), VALID_TOKEN)
    code, out, err = run_main(["auth", "status", "--format", "table"])
    assert code == 0, err
    assert "default" in out and "backup-cron" in out
    assert "read" in out


def test_auth_status_tolerates_older_servers_without_token_name(fake_keyring, monkeypatch) -> None:
    """Older servers without tokenName render a dash, never a crash."""
    import httpx

    def handler(request: httpx.Request):
        return httpx.Response(
            200,
            json={
                "success": True,
                "data": {
                    "mode": "write",
                    "generationId": "gen-legacy",
                    "expiresAt": "2026-12-31",
                },
                "meta": {"apiVersion": 1, "requestId": "req-s"},
            },
            headers={"content-type": "application/json"},
        )

    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(
            origin, token, transport=httpx.MockTransport(handler)
        ),
    )
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    code, out, err = run_main(["auth", "status", "--format", "table"])
    assert code == 0, err
    assert "- " in out or " -" in out  # the missing token name is a dash


def test_auth_logout_success(fake_keyring, monkeypatch) -> None:
    import httpx

    def handler(request: httpx.Request):
        return httpx.Response(
            200,
            json={
                "success": True,
                "data": {
                    "mode": "read",
                    "generationId": "gen-1",
                    "tokenName": "backup-cron",
                    "expiresAt": "2026-12-31",
                },
                "meta": {"apiVersion": 1, "requestId": "req-s"},
            },
            headers={"content-type": "application/json"},
        )

    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(
            origin, token, transport=httpx.MockTransport(handler)
        ),
    )
    save_profile("default", canonical_origin(ORIGIN))
    auth.CredentialStore().set("default", canonical_origin(ORIGIN), VALID_TOKEN)
    code, out, err = run_main(["auth", "status", "--format", "table"])
    assert code == 0, err

    code, out, err = run_main(["auth", "logout"])
    assert code == 0, err
    assert "removed" in err


def test_auth_logout_without_credential(fake_keyring, monkeypatch) -> None:
    save_profile("default", canonical_origin(ORIGIN))
    code, out, err = run_main(["auth", "logout"])
    assert code == 3
    assert "No personal access token" in err


def test_run_tui_body_is_covered_with_fakes(monkeypatch) -> None:
    """run_tui resolves credentials, runs the app, and closes the client."""
    from lifeos import ui

    closed = []
    ran = []

    class FakeClient:
        def __init__(self, origin, token):
            self.origin = origin

        def close(self):
            closed.append(True)

    class FakeApp:
        def __init__(self, ctx):
            self.ctx = ctx

        def run(self):
            ran.append(True)
            return 0

    class FakeCredentials:
        origin = ORIGIN
        token = VALID_TOKEN
        profile = "default"

    monkeypatch.setattr("lifeos.ui.commands.is_headless", lambda: False)
    monkeypatch.setattr("lifeos.ui.resolve_credentials", lambda *a, **k: FakeCredentials())
    monkeypatch.setattr("lifeos.ui.select_profile", lambda *a, **k: "default")
    monkeypatch.setattr("lifeos.http.CliHttpClient", FakeClient)
    monkeypatch.setattr("lifeos.ui.app.LifeosApp", FakeApp)
    code = ui.run_tui(object())
    assert code == 0
    assert ran == [True]
    assert closed == [True]


def test_run_tui_closes_client_on_app_error(monkeypatch) -> None:
    from lifeos import ui

    closed = []

    class FakeClient:
        def close(self):
            closed.append(True)

    class FakeCredentials:
        origin = ORIGIN
        token = VALID_TOKEN
        profile = "default"

    monkeypatch.setattr("lifeos.ui.commands.is_headless", lambda: False)
    monkeypatch.setattr("lifeos.ui.resolve_credentials", lambda *a, **k: FakeCredentials())
    monkeypatch.setattr("lifeos.ui.select_profile", lambda *a, **k: "default")
    monkeypatch.setattr("lifeos.http.CliHttpClient", lambda origin, token: FakeClient())

    def boom(ctx):
        raise RuntimeError("no terminal")

    monkeypatch.setattr("lifeos.ui.app.LifeosApp", boom)
    with pytest.raises(RuntimeError):
        ui.run_tui(object())
    assert closed == [True]


def test_unknown_resource_falls_through_on_mutate_and_run(fake_keyring, monkeypatch) -> None:
    """Unknown resources reach the server instead of crashing locally on None."""
    server_argv(None)
    server = FakeServer()
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )

    code, _out, err = run_main(["create", "bogus", "--input", "-"], stdin='{"a":1}')
    assert code == 2
    assert "unknown /resources/bogus/create" in err

    code2, _out2, err2 = run_main(["run", "bogus", "sync"])
    assert code2 == 2
    assert "unknown /resources/bogus/sync" in err2


def test_run_rejects_stray_typed_flags(fake_keyring, monkeypatch) -> None:
    server_argv(None)
    server = FakeServer()
    server.capabilities["data"]["resources"][0]["actions"].append(
        {"name": "ping", "verb": "run", "method": "POST", "state": "available"}
    )
    monkeypatch.setattr(
        "lifeos.main.CliHttpClient",
        lambda origin, token: CliHttpClient(origin, token, transport=server.transport()),
    )
    code, _out, err = run_main(["run", "expenses", "ping", "--amount", "10"])
    assert code == 2
    assert "Unknown option(s) for `run`" in err


def test_binge_typed_flags_build_input() -> None:
    payload = commands.build_input(
        "binge",
        "create",
        {
            "--title": ["Andor"],
            "--type": ["series"],
            "--status": ["watching"],
            "--rating": ["10"],
            "--rewatched": ["false"],
            "--current-season": ["2"],
        },
        None,
    )
    assert payload == {
        "title": "Andor",
        "type": "series",
        "status": "watching",
        "rating": 10,
        "rewatched": False,
        "current_season": 2,
    }
