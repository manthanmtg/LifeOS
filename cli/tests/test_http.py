"""HTTP contract: retries, redirects, envelopes and compatibility hints."""

from __future__ import annotations

import httpx
import pytest

from lifeos import http as cli_http
from lifeos.errors import (
    CompatibilityError,
    ServerError,
    TransportError,
)


class FakeClock:
    def __init__(self) -> None:
        self.now = 0.0
        self.sleeps: list[float] = []

    def monotonic(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.sleeps.append(seconds)
        self.now += seconds


def make_client(handler, token="lifeos_pat_" + "a" * 43) -> cli_http.CliHttpClient:
    clock = FakeClock()
    client = cli_http.CliHttpClient(
        "https://lifeos.example",
        token,
        transport=httpx.MockTransport(handler),
        clock=clock.monotonic,
        sleep=clock.sleep,
    )
    client._clock_obj = clock
    return client


def test_success_envelope_returns_data():
    client = make_client(
        lambda request: httpx.Response(
            200,
            json={"success": True, "data": {"ok": 1}, "meta": {"apiVersion": 1, "requestId": "r1"}},
            headers={"content-type": "application/json"},
        )
    )
    payload = client.request("GET", "/session")
    assert payload["data"] == {"ok": 1}


def test_failed_envelope_raises_server_error_with_exit_mapping():
    from lifeos.errors import EXIT_CODES

    client = make_client(
        lambda request: httpx.Response(
            403,
            json={
                "success": False,
                "error": {"code": "MODULE_DISABLED", "message": "Module disabled."},
                "meta": {"apiVersion": 1, "requestId": "r1"},
            },
            headers={"content-type": "application/json"},
        )
    )
    with pytest.raises(ServerError) as excinfo:
        client.request("GET", "/resources/expenses/list")
    assert excinfo.value.code == "MODULE_DISABLED"
    assert excinfo.value.exit_code == EXIT_CODES["MODULE_DISABLED"]
    assert excinfo.value.exit_code == 4


def test_retries_idempotent_reads_only():
    calls = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["count"] += 1
        if calls["count"] < 3:
            raise httpx.ConnectError("boom", request=request)
        return httpx.Response(
            200,
            json={"success": True, "data": [], "meta": {"apiVersion": 1, "requestId": "r"}},
            headers={"content-type": "application/json"},
        )

    client = make_client(handler)
    payload = client.request("GET", "/resources/expenses/list")
    assert payload["success"] is True
    assert client._clock_obj.sleeps == [1.0, 2.0]
    assert calls["count"] == 3


def test_never_replays_a_post():
    calls = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["count"] += 1
        raise httpx.ConnectError("boom", request=request)

    client = make_client(handler)
    with pytest.raises(TransportError) as excinfo:
        client.request("POST", "/resources/expenses/create", json_body={"input": {}})
    assert excinfo.value.ambiguous_write is True
    assert calls["count"] == 1
    assert "may have saved this change" in str(excinfo.value)


def test_retry_after_is_capped():
    calls = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["count"] += 1
        if calls["count"] < 2:
            return httpx.Response(
                429,
                json={"success": False, "error": {"code": "RATE_LIMITED", "message": "slow down"}},
                headers={"content-type": "application/json", "Retry-After": "120"},
            )
        return httpx.Response(
            200,
            json={"success": True, "data": [], "meta": {"apiVersion": 1, "requestId": "r"}},
            headers={"content-type": "application/json"},
        )

    client = make_client(handler)
    payload = client.request("GET", "/resources/expenses/list")
    assert payload["success"] is True
    assert client._clock_obj.sleeps == [30.0]  # capped at 30s


def test_redirects_are_refused():
    client = make_client(
        lambda request: httpx.Response(
            302,
            headers={"location": "https://lifeos.example/admin/login"},
        )
    )
    with pytest.raises(CompatibilityError):
        client.request("GET", "/session")


def test_html_404_gives_compatibility_hint():
    client = make_client(
        lambda request: httpx.Response(
            404,
            text="<html>Not Found</html>",
            headers={"content-type": "text/html"},
        )
    )
    with pytest.raises(CompatibilityError) as excinfo:
        client.request("GET", "/capabilities")
    assert excinfo.value.exit_code == 8
    assert "LIFEOS_CLI_ENABLED" in str(excinfo.value)


def test_url_construction_uses_fixed_origin_and_prefix():
    url = cli_http.build_url(
        "https://lifeos.example", "/resources/expenses/list", {"limit": "50", "empty": ""}
    )
    assert url == "https://lifeos.example/api/cli/v1/resources/expenses/list?limit=50"


@pytest.mark.parametrize("body", [b"", b"<html>private</html>", b'{"error":"private"}'])
def test_proxy_413_is_a_size_error_without_retry(body):
    calls = []

    def handler(request):
        calls.append(request.method)
        return httpx.Response(413, content=body)

    with pytest.raises(ServerError) as exc:
        make_client(handler).request("POST", "/resources/insurance/upload-document", json_body={})
    assert calls == ["POST"]
    assert exc.value.code == "INPUT_TOO_LARGE"
    assert exc.value.exit_code == 2
    assert "private" not in str(exc.value)
    assert "413" in str(exc.value)
    assert "chunked" in exc.value.hint


def test_server_413_keeps_its_error_message():
    error = {"code": "INPUT_TOO_LARGE", "message": "Maximum 15 MiB."}
    client = make_client(lambda _: httpx.Response(413, json={"success": False, "error": error}))
    with pytest.raises(ServerError) as exc:
        client.request("POST", "/resources/insurance/upload-document", json_body={})
    assert exc.value.message == error["message"]
