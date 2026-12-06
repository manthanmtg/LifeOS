"""Shared fixtures: isolated config dir, fake keyring, httpx mock transport."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
FIXTURES = REPO_ROOT / "tests" / "fixtures" / "cli-v1"

VALID_TOKEN = "lifeos_pat_" + "a" * 43


class FakeKeyring:
    """In-memory keyring backend standing in for the OS credential store."""

    def __init__(self) -> None:
        self.store: dict[tuple[str, str], str] = {}

    def get_password(self, service: str, account: str):
        return self.store.get((service, account))

    def set_password(self, service: str, account: str, password: str) -> None:
        self.store[(service, account)] = password

    def delete_password(self, service: str, account: str) -> None:
        self.store.pop((service, account), None)


class _Store:
    def __init__(self, backend: FakeKeyring) -> None:
        self._backend = backend

    def get(self, profile, origin):
        return self._backend.get_password("lifeos", f"{profile}@{origin}")

    def set(self, profile, origin, token):
        self._backend.set_password("lifeos", f"{profile}@{origin}", token)

    def delete(self, profile, origin):
        self._backend.delete_password("lifeos", f"{profile}@{origin}")

    def layer_of(self, profile, origin):
        if self._backend.get_password("lifeos", f"{profile}@{origin}"):
            return "keyring"
        return "none"


@pytest.fixture()
def fake_keyring(monkeypatch) -> tuple[FakeKeyring, _Store]:
    backend = FakeKeyring()
    store = _Store(backend)
    monkeypatch.setattr(
        "lifeos.auth.CredentialStore",
        lambda backend=None: store,
    )
    monkeypatch.setattr(
        "lifeos.main.CredentialStore",
        lambda backend=None: store,
    )
    return backend, store


@pytest.fixture(autouse=True)
def isolated_config(monkeypatch, tmp_path: Path):
    monkeypatch.setenv("LIFEOSCLI_CONFIG_DIR", str(tmp_path))
    monkeypatch.delenv("LIFEOS_TOKEN", raising=False)
    monkeypatch.delenv("LIFEOS_SERVER", raising=False)
    monkeypatch.delenv("LIFEOS_PROFILE", raising=False)
    return tmp_path


@pytest.fixture()
def isolated_filestore(monkeypatch, tmp_path: Path):
    """Point the file credential store at a temp path for the test."""
    import lifeos.filestore as filestore

    path = tmp_path / "lifeos-credentials.json"
    monkeypatch.setattr(filestore, "file_store_path", lambda: str(path))
    return path


def load_fixture(name: str):
    with open(FIXTURES / name, encoding="utf-8") as handle:
        return json.load(handle)


def make_transport(handler):
    import httpx

    return httpx.MockTransport(handler)


def json_response(payload, status: int = 200, headers: dict | None = None):
    import httpx

    return httpx.Response(
        status,
        json=payload,
        headers={"content-type": "application/json", **(headers or {})},
    )


def run_main(argv: list[str], monkeypatch=None, stdin=None):
    """Run main() in-process with redirected stdin/stdout capture."""
    import io

    from lifeos.main import main

    stdout, stderr = io.StringIO(), io.StringIO()
    old_stdin = sys.stdin
    old_stdout, old_stderr = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = stdout, stderr
    if stdin is not None:
        sys.stdin = io.StringIO(stdin)
        if hasattr(stdin, "isatty"):
            pass
        else:
            sys.stdin.isatty = lambda: False
    else:
        sys.stdin = io.StringIO()
        sys.stdin.isatty = lambda: False
    try:
        code = main(argv)
    finally:
        sys.stdin, sys.stdout, sys.stderr = old_stdin, old_stdout, old_stderr
    return code, stdout.getvalue(), stderr.getvalue()
