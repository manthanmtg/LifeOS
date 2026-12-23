"""Tests for `lifeos auth login --browser` (device approval).

The pure parts (pages, parsing, URLs) are tested directly; the full flow
runs a real loopback receiver in-process with a mocked validator and a
background thread acting as the approval page.
"""

from __future__ import annotations

import threading
import time
import urllib.parse

import httpx
import pytest
from conftest import VALID_TOKEN, run_main

from lifeos import browser_login
from lifeos.errors import LocalError

ORIGIN = "https://life.test"


# ---------------------------------------------------------------------------
# Pure parts


def test_status_page_mentions_approval() -> None:
    page = browser_login.status_page("default").decode()
    assert "Waiting for approval" in page
    assert "default" in page


def test_result_page_reports_the_storage_layer() -> None:
    page = browser_login.result_page(True, "", "default", "file").decode()
    assert "Token delivered and verified" in page
    assert "file" in page
    ok = browser_login.result_page(True, "", "default", "keyring").decode()
    assert "keyring" in ok


def test_result_page_masks_failure() -> None:
    page = browser_login.result_page(False, "Rejected: <bad>", "default").decode()
    assert "Rejected: &lt;bad&gt;" in page


def test_approval_url_carries_callback_and_name() -> None:
    callback = "http://127.0.0.1:39111/abc123"
    url = browser_login.approval_url(ORIGIN, callback, "cron")
    assert url.startswith(f"{ORIGIN}/admin/cli/link?")
    query = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
    assert query["callback"] == [callback]
    assert query["name"] == ["cron"]


def test_parse_post_token_trims_and_requires_content() -> None:
    assert (
        browser_login.parse_post_token(b"token=" + VALID_TOKEN.encode()) == VALID_TOKEN
    )
    assert (
        browser_login.parse_post_token(f"token=  {VALID_TOKEN}  \n".encode())
        == VALID_TOKEN
    )
    with pytest.raises(LocalError):
        browser_login.parse_post_token(b"token=   ")


# ---------------------------------------------------------------------------
# Full flow with a real loopback receiver


class Harness:
    """Runs run_browser_login in-process with a browser stand-in that acts
    as the approval page: it receives the opened URL, mints nothing, and
    simply delivers the fixed token to the loopback callback."""

    def __init__(self, monkeypatch, session_status: int = 200) -> None:
        monkeypatch.setattr("lifeos.commands.is_headless", lambda: False)

        import lifeos.http as http_module

        real_client = http_module.CliHttpClient

        def handler(request: httpx.Request):
            if request.url.path.endswith("/session") and session_status == 200:
                return httpx.Response(
                    200,
                    json={
                        "success": True,
                        "data": {"mode": "read", "tokenName": "default"},
                        "meta": {"apiVersion": 1, "requestId": "r"},
                    },
                    headers={"content-type": "application/json"},
                )
            return httpx.Response(
                401,
                json={
                    "success": False,
                    "error": {"code": "INVALID_TOKEN", "message": "bad"},
                    "meta": {"apiVersion": 1, "requestId": "r"},
                },
                headers={"content-type": "application/json"},
            )

        def client_factory(origin, token):
            return real_client(origin, token, transport=httpx.MockTransport(handler))

        monkeypatch.setattr(http_module, "CliHttpClient", client_factory)
        self.opened_urls: list[str] = []
        self.results: list[httpx.Response] = []
        self.browser_error: BaseException | None = None

        def open_browser(url: str, *args, **kwargs):
            self.opened_urls.append(url)
            self.thread = threading.Thread(target=self._act_as_approval_page, daemon=True)
            self.thread.start()
            return True

        monkeypatch.setattr(browser_login.webbrowser, "open", open_browser)
        monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)

    def wait_for_response(self) -> None:
        # The receiver may return as soon as it writes the HTTP response.
        # Wait for the simulated browser to read it before inspecting results.
        self.thread.join(timeout=10)
        assert not self.thread.is_alive()
        assert self.browser_error is None

    def _act_as_approval_page(self) -> None:
        time.sleep(0.05)
        url = self.opened_urls[-1]
        # The approval page itself is not fetched here (a real browser
        # handles it); the stand-in acts on the loopback callback directly.
        try:
            callback = self._callback_from(url)
            self.results.append(httpx.get(callback))
            self.results.append(
                httpx.post(
                    callback,
                    content=f"token={VALID_TOKEN}".encode(),
                    headers={"Content-Type": "text/plain"},
                )
            )
        except httpx.HTTPError as error:
            self.browser_error = error

    def _callback_from(self, approval_url: str) -> str:
        query = urllib.parse.parse_qs(urllib.parse.urlparse(approval_url).query)
        return query["callback"][0]


def test_device_approval_saves_the_credential(monkeypatch, fake_keyring, isolated_filestore) -> None:
    harness = Harness(monkeypatch)

    args = type("A", (), {"server": ORIGIN, "profile": None, "browser": True})()
    code = browser_login.run_browser_login(args)

    assert code == 0
    harness.wait_for_response()
    assert len(harness.opened_urls) == 1
    assert harness.opened_urls[0].startswith(f"{ORIGIN}/admin/cli/link?")
    # The approval page could read both responses (CORS headers present).
    assert harness.results[0].status_code == 200
    assert b"Waiting for approval" in harness.results[0].content
    assert harness.results[1].status_code == 200
    assert b"Token delivered and verified" in harness.results[1].content


def test_device_approval_surfaces_rejected_tokens(monkeypatch, fake_keyring, isolated_filestore) -> None:
    harness = Harness(monkeypatch, session_status=401)

    args = type("A", (), {"server": ORIGIN, "profile": None, "browser": True})()
    with pytest.raises(LocalError) as error:
        browser_login.run_browser_login(args)

    assert error.value.exit_code == 3
    assert "rejected this token" in str(error.value)
    harness.wait_for_response()
    assert b"rejected this token" in harness.results[1].content
    # Nothing was saved on either layer.
    backend, store = fake_keyring
    assert store.get("default", ORIGIN) is None
    assert not isolated_filestore.exists()


def test_device_approval_times_out(monkeypatch, fake_keyring, isolated_filestore) -> None:
    monkeypatch.setattr("lifeos.commands.is_headless", lambda: False)
    monkeypatch.setattr(browser_login, "TIMEOUT_SECONDS", 0.3)
    monkeypatch.setattr(browser_login.webbrowser, "open", lambda *a, **k: True)
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)

    args = type("A", (), {"server": ORIGIN, "profile": None, "browser": True})()
    with pytest.raises(LocalError) as error:
        browser_login.run_browser_login(args)
    assert error.value.exit_code == 2
    assert "Timed out" in str(error.value)


def test_receiver_refuses_everything_after_completion() -> None:
    """Once the login completes, the receiver serves 404s only (one-shot)."""
    import io

    state = browser_login._LoginState()
    state.finished = True
    handler_class = browser_login._make_handler(state, "/secret", ORIGIN, "default")
    handler = handler_class.__new__(handler_class)  # no socket wiring needed
    handler.path = "/secret"

    responses: list[tuple[bytes, int]] = []
    handler._respond = lambda payload, status=200: responses.append((payload, status))  # type: ignore[method-assign]
    handler.rfile = io.BytesIO(b"token=x")
    handler.headers = {"Content-Length": "7"}

    handler.do_GET()
    handler.do_POST()
    assert responses[0][1] == 404
    assert responses[1][1] == 404
    assert state.received is None, "a post-completion delivery must not count"


# ---------------------------------------------------------------------------
# Guards


def test_browser_login_requires_a_terminal() -> None:
    code, _out, err = run_main(["auth", "login", "--browser"])
    assert code == 2
    assert "interactive" in err


def test_browser_and_token_stdin_are_mutually_exclusive() -> None:
    code, _out, err = run_main(
        ["auth", "login", "--browser", "--token-stdin", "--server", ORIGIN]
    )
    assert code == 2
    assert "not several" in err


def test_browser_flag_is_documented_in_help() -> None:
    code, out, _err = run_main(["auth", "login", "--help"])
    assert code == 0
    assert "--browser" in out
