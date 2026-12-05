"""Tests for `lifeos auth login --browser` (the one-shot local login page).

The pure parts (pages, token parsing) are tested directly; the full flow
runs a real loopback server in-process with a mocked validator and a
background thread acting as the browser.
"""

from __future__ import annotations

import threading
import time

import httpx
import pytest
from conftest import VALID_TOKEN, run_main

from lifeos import browser_login
from lifeos.errors import LocalError

ORIGIN = "https://life.test"


# ---------------------------------------------------------------------------
# Pure parts


def test_form_page_contains_the_one_time_path_and_form() -> None:
    page = browser_login.form_page("/deadbeef", ORIGIN, "default").decode()
    assert "/deadbeef" in page
    assert 'method="post"' in page
    assert 'name="token"' in page
    assert "Submit" in page
    assert f"{ORIGIN}/admin" in page
    assert "lifeos login" in page


def test_form_page_escapes_profile() -> None:
    page = browser_login.form_page("/x", ORIGIN, "<script>").decode()
    assert "<script>" not in page


def test_result_page_masks_failure_and_success() -> None:
    ok_page = browser_login.result_page(True, "", "default").decode()
    assert "Saved credential" in ok_page and "close this tab" in ok_page
    bad_page = browser_login.result_page(False, "Rejected: <bad>", "default").decode()
    assert "Rejected: &lt;bad&gt;" in bad_page


def test_parse_post_token_trims_and_requires_content() -> None:
    token = browser_login.parse_post_token(
        "application/x-www-form-urlencoded", b"token=" + VALID_TOKEN.encode()
    )
    assert token == VALID_TOKEN
    assert (
        browser_login.parse_post_token(
            "application/x-www-form-urlencoded",
            f"token=  {VALID_TOKEN}  \n".encode(),
        )
        == VALID_TOKEN
    )
    with pytest.raises(LocalError):
        browser_login.parse_post_token(
            "application/x-www-form-urlencoded", b"token=   "
        )


# ---------------------------------------------------------------------------
# Full flow with a real loopback server


class Harness:
    """Runs run_browser_login in a thread with a browser stand-in."""

    def __init__(self, monkeypatch, session_status: int = 200, fake_keyring=None) -> None:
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

        def open_browser(url: str, *args, **kwargs):
            self.opened_urls.append(url)
            thread = threading.Thread(target=self._act_as_browser, daemon=True)
            thread.start()
            return True

        monkeypatch.setattr(browser_login.webbrowser, "open", open_browser)
        monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)

    def _act_as_browser(self) -> None:
        time.sleep(0.05)
        url = self.opened_urls[-1]
        try:
            self.results.append(
                httpx.post(
                    url,
                    content=f"token={VALID_TOKEN}".encode(),
                    headers={"Content-Type": "application/x-www-form-urlencoded"},
                )
            )
        except httpx.HTTPError as error:
            self.browser_error = error  # type: ignore[attr-defined]


def test_browser_login_saves_the_credential(monkeypatch, fake_keyring) -> None:
    harness = Harness(monkeypatch)

    args = type("A", (), {"server": ORIGIN, "profile": None, "browser": True})()
    code = browser_login.run_browser_login(args)

    assert code == 0
    assert len(harness.opened_urls) == 1
    assert harness.opened_urls[0].startswith("http://127.0.0.1:")
    # The browser got the success page.
    assert b"Saved credential" in harness.results[0].content
    backend, store = fake_keyring
    assert store.get("default", ORIGIN) == VALID_TOKEN


def test_browser_login_surfaces_rejected_tokens(monkeypatch, fake_keyring) -> None:
    harness = Harness(monkeypatch, session_status=401)

    args = type("A", (), {"server": ORIGIN, "profile": None, "browser": True})()
    with pytest.raises(LocalError) as error:
        browser_login.run_browser_login(args)

    assert error.value.exit_code == 3
    assert "rejected this token" in str(error.value)
    assert b"rejected this token" in harness.results[0].content
    # Nothing was saved.
    backend, store = fake_keyring
    assert store.get("default", ORIGIN) is None


def test_browser_login_times_out(monkeypatch, fake_keyring) -> None:
    monkeypatch.setattr("lifeos.commands.is_headless", lambda: False)
    monkeypatch.setattr(browser_login, "TIMEOUT_SECONDS", 0.3)
    monkeypatch.setattr(browser_login.webbrowser, "open", lambda *a, **k: True)
    monkeypatch.setenv("LIFEOS_SERVER", ORIGIN)

    args = type("A", (), {"server": ORIGIN, "profile": None, "browser": True})()
    with pytest.raises(LocalError) as error:
        browser_login.run_browser_login(args)
    assert error.value.exit_code == 2
    assert "Timed out" in str(error.value)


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
    assert "not both" in err


def test_browser_flag_is_documented_in_help() -> None:
    code, out, _err = run_main(["auth", "login", "--help"])
    assert code == 0
    assert "--browser" in out


# ---------------------------------------------------------------------------
# Keyring-less machines: the validated token becomes env-var guidance


def test_browser_login_shows_export_guidance_when_keyring_fails(
    monkeypatch, fake_keyring
) -> None:
    """A valid token + broken keyring must not lose the login."""
    harness = Harness(monkeypatch)

    def broken_store(profile, origin, token):
        from lifeos.errors import LocalError

        raise LocalError(3, "Could not store the credential in the OS keyring.")

    monkeypatch.setattr(
        "lifeos.auth.CredentialStore",
        lambda backend=None: type(
            "S", (), {"set": staticmethod(broken_store), "get": staticmethod(lambda *a: None), "delete": staticmethod(lambda *a: None)}
        )(),
    )

    args = type("A", (), {"server": ORIGIN, "profile": None, "browser": True})()
    with pytest.raises(LocalError) as error:
        browser_login.run_browser_login(args)

    assert error.value.exit_code == 3
    assert "no working OS keyring" in str(error.value)
    # The browser page carries ready-to-paste export lines WITH the token.
    page = harness.results[0].content.decode()
    assert "export LIFEOS_TOKEN=" in page
    assert VALID_TOKEN in page
    assert "export LIFEOS_SERVER=" in page


def test_guidance_never_leaks_into_machine_output(monkeypatch, fake_keyring) -> None:
    """--format json on a keyring failure must not contain the token."""
    import httpx

    from lifeos.auth import validate_and_store
    from lifeos.errors import StorageGuidanceError

    def handler(request: httpx.Request):
        if request.url.path.endswith("/session"):
            return httpx.Response(
                200,
                json={
                    "success": True,
                    "data": {"mode": "read"},
                    "meta": {"apiVersion": 1, "requestId": "r"},
                },
                headers={"content-type": "application/json"},
            )
        raise AssertionError(request.url.path)

    import lifeos.http as http_module

    real_client = http_module.CliHttpClient
    monkeypatch.setattr(
        http_module,
        "CliHttpClient",
        lambda origin, token: real_client(
            origin, token, transport=httpx.MockTransport(handler)
        ),
    )
    monkeypatch.setattr(
        "lifeos.auth.CredentialStore",
        lambda backend=None: type(
            "S", (), {"set": staticmethod(lambda *a: (_ for _ in ()).throw(
                LocalError(3, "no keyring")))}
        )(),
    )
    with pytest.raises(StorageGuidanceError) as error:
        validate_and_store(ORIGIN, "default", VALID_TOKEN)

    # The message and hint are token-free; only `guidance` holds the token.
    assert VALID_TOKEN not in str(error.value)
    assert VALID_TOKEN not in (error.value.hint or "")
    assert VALID_TOKEN in error.value.guidance
