"""Tests for `lifeos auth login --device` (cross-browser device flow)."""

from __future__ import annotations

import httpx
import pytest
from conftest import VALID_TOKEN, run_main

from lifeos import device_login
from lifeos.errors import LocalError

ORIGIN = "https://life.test"


class Sequence:
    """A scripted /device/poll response sequence."""

    def __init__(self, *statuses: str | dict) -> None:
        self.statuses = list(statuses)
        self.starts: list[dict] = []
        self.polls: list[dict] = []

    def response(self) -> dict:
        status = self.statuses.pop(0) if self.statuses else "pending"
        if isinstance(status, dict):
            return status
        if status == "approved":
            return {
                "success": True,
                "data": {
                    "status": "approved",
                    "token": VALID_TOKEN,
                    "tokenName": "cloud-box",
                    "expiresAt": "2026-06-30T00:00:00.000Z",
                },
                "meta": {"apiVersion": 1, "requestId": "r"},
            }
        return {
            "success": True,
            "data": {"status": status},
            "meta": {"apiVersion": 1, "requestId": "r"},
        }


class Harness:
    """Runs run_device_login with a scripted fake server."""

    def __init__(self, monkeypatch, sequence: Sequence) -> None:
        monkeypatch.setattr("lifeos.commands.is_headless", lambda: False)
        monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
        # Keep the loop fast: intervalSeconds 0 → client sleeps 1s per poll.
        self.sequence = sequence

        import lifeos.http as http_module

        real_client = http_module.CliHttpClient

        def handler(request: httpx.Request):
            path = request.url.path
            if path.endswith("/device/start"):
                import json

                body = json.loads(request.content.decode())
                sequence.starts.append(body)
                return httpx.Response(
                    201,
                    json={
                        "success": True,
                        "data": {
                            "userCode": body["userCode"],
                            "verificationPath": "/admin/cli/device",
                            "expiresAt": "2026-04-01T12:10:00.000Z",
                            "intervalSeconds": 0,
                        },
                        "meta": {"apiVersion": 1, "requestId": "r"},
                    },
                    headers={"content-type": "application/json"},
                )
            if path.endswith("/device/poll"):
                import json

                sequence.polls.append(json.loads(request.content.decode()))
                return httpx.Response(
                    200,
                    json=sequence.response(),
                    headers={"content-type": "application/json"},
                )
            if path.endswith("/session"):
                return httpx.Response(
                    200,
                    json={
                        "success": True,
                        "data": {"mode": "read", "tokenName": "cloud-box"},
                        "meta": {"apiVersion": 1, "requestId": "r"},
                    },
                    headers={"content-type": "application/json"},
                )
            raise AssertionError(path)

        def client_factory(origin, token=None):
            # Header recording rides on the mock transport.
            def recording_handler(request: httpx.Request):
                self.request_headers.append(dict(request.headers))
                return handler(request)

            return real_client(
                origin, token, transport=httpx.MockTransport(recording_handler)
            )

        monkeypatch.setattr(http_module, "CliHttpClient", client_factory)

        self.opened_urls: list[str] = []
        self.request_headers: list[dict[str, str]] = []

        def open_browser(url: str, *args, **kwargs):
            self.opened_urls.append(url)
            return True

        monkeypatch.setattr(device_login, "_open_browser", open_browser)


def test_device_login_saves_the_credential(
    monkeypatch, fake_keyring, isolated_filestore
) -> None:
    sequence = Sequence("pending", "approved")
    harness = Harness(monkeypatch, sequence)

    args = type("A", (), {"server": ORIGIN, "profile": None, "device": True})()
    code = device_login.run_device_login(args)

    assert code == 0
    # Pre-auth requests carry no Authorization header at all — not even an
    # empty `Bearer ` value that strict middlewares refuse.
    assert harness.request_headers[0].get("authorization") is None
    # The start carried a well-formed private code and user code.
    assert sequence.starts[0]["deviceCode"] != VALID_TOKEN
    assert len(sequence.starts[0]["deviceCode"]) == 43
    assert "-" in sequence.starts[0]["userCode"]
    # The poll used the same private code.
    assert sequence.polls[0]["deviceCode"] == sequence.starts[0]["deviceCode"]
    # The browser was pointed at the approval page.
    assert harness.opened_urls == [f"{ORIGIN}/admin/cli/device"]
    # The token landed in the fake keyring, never on screen.
    backend, store = fake_keyring
    assert store.get("default", ORIGIN) == VALID_TOKEN


def test_device_login_denied(monkeypatch, fake_keyring, isolated_filestore) -> None:
    sequence = Sequence("pending", "denied")
    Harness(monkeypatch, sequence)

    args = type("A", (), {"server": ORIGIN, "profile": None, "device": True})()
    with pytest.raises(LocalError) as error:
        device_login.run_device_login(args)

    assert error.value.exit_code == 5
    assert "denied" in str(error.value)
    backend, store = fake_keyring
    assert store.get("default", ORIGIN) is None


def test_device_login_times_out(monkeypatch, fake_keyring, isolated_filestore) -> None:
    monkeypatch.setattr(device_login, "DEVICE_TIMEOUT_SECONDS", 0.5)
    sequence = Sequence("pending", "pending", "pending")
    Harness(monkeypatch, sequence)

    args = type("A", (), {"server": ORIGIN, "profile": None, "device": True})()
    with pytest.raises(LocalError) as error:
        device_login.run_device_login(args)
    assert error.value.exit_code == 2
    assert "Timed out" in str(error.value)


def test_device_login_surfaces_server_rejection(monkeypatch, fake_keyring, isolated_filestore) -> None:
    # The start endpoint refuses when the server has no encryption key.
    monkeypatch.setattr("lifeos.commands.is_headless", lambda: False)
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)
    monkeypatch.setattr(device_login, "_open_browser", lambda url: None)

    import lifeos.http as http_module

    real_client = http_module.CliHttpClient

    def no_key_handler(request: httpx.Request):
        return httpx.Response(
            503,
            json={
                "success": False,
                "error": {
                    "code": "SERVICE_UNAVAILABLE",
                    "message": "Device approval is not configured on this server.",
                },
                "meta": {"apiVersion": 1, "requestId": "r"},
            },
            headers={"content-type": "application/json"},
        )

    monkeypatch.setattr(
        http_module,
        "CliHttpClient",
        lambda origin, token=None: real_client(
            origin, token, transport=httpx.MockTransport(no_key_handler)
        ),
    )

    args = type("A", (), {"server": ORIGIN, "profile": None, "device": True})()
    from lifeos.errors import ServerError

    with pytest.raises(ServerError) as error:
        device_login.run_device_login(args)
    assert "not configured" in str(error.value)


def test_device_login_requires_a_terminal() -> None:
    code, _out, err = run_main(["auth", "login", "--device"])
    assert code == 2
    assert "interactive" in err


def test_device_flag_is_documented_in_help() -> None:
    code, out, _err = run_main(["auth", "login", "--help"])
    assert code == 0
    assert "--device" in out
    assert "--browser" in out


def test_user_code_generation_is_unambiguous() -> None:
    for _ in range(50):
        code = device_login._generate_user_code()
        assert len(code) == 7 and code[3] == "-"
        for char in code.replace("-", ""):
            assert char in device_login._USER_CODE_ALPHABET


def test_device_code_generation_shape() -> None:
    code = device_login._generate_device_code()
    assert len(code) == 43
    assert all(char.isalnum() or char in "-_" for char in code)
