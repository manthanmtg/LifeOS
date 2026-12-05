"""`lifeos update-self` behaviour: check, apply, and checksum refusal."""

from __future__ import annotations

import hashlib
import os
import shutil

import httpx
import pytest

from lifeos import update
from lifeos.errors import CompatibilityError, LocalError, TransportError

ORIGIN = "https://lifeos.example"


def install_info(version: str, wheel_bytes: bytes):
    return {
        "version": version,
        "wheelUrl": f"{ORIGIN}/cli/lifeos-{version}-py3-none-any.whl",
        "wheelSha256": hashlib.sha256(wheel_bytes).hexdigest(),
    }


def make_transport(handler):
    return httpx.MockTransport(handler)


def test_already_up_to_date_prints_and_skips(capsys, monkeypatch):
    info = {"version": update.__version__}
    monkeypatch.setattr(update, "fetch_install_info", lambda origin: info)
    applied = []
    monkeypatch.setattr(update, "run_installer", lambda command: applied.append(command))

    code = update.cmd_update_self(_args())

    assert code == 0
    assert applied == []
    # pytest captures output through a pipe, so machine mode kicks in.
    assert '"upToDate": true' in capsys.readouterr().out


def test_check_reports_without_installing(capsys, monkeypatch):
    wheel = b"fake wheel bytes"
    info = install_info("9.9.9", wheel)
    monkeypatch.setattr(update, "fetch_install_info", lambda origin: info)
    applied = []
    monkeypatch.setattr(update, "run_installer", lambda command: applied.append(command))

    code = update.cmd_update_self(_args(check=True))

    assert code == 0
    assert applied == []
    # pytest captures output through a pipe, so machine mode kicks in.
    out = capsys.readouterr().out
    assert '"upToDate": false' in out
    assert "9.9.9" in out


def test_update_downloads_verifies_and_installs(monkeypatch, tmp_path):
    info = install_info("9.9.9", b"new wheel bytes")
    monkeypatch.setattr(update, "fetch_install_info", lambda origin: info)

    downloads = []
    monkeypatch.setattr(
        update,
        "download_verified",
        lambda url, sha256, transport=None: downloads.append((url, sha256)) or "/tmp/fake/lifeos-9.9.9-py3-none-any.whl",
    )
    monkeypatch.setattr(update, "ensure_pip_available", lambda: None)
    commands_run = []
    monkeypatch.setattr(update, "run_installer", lambda command: commands_run.append(command))

    code = update.cmd_update_self(_args())

    assert code == 0
    assert downloads == [(info["wheelUrl"], info["wheelSha256"])]
    # Reinstalls in place with the running interpreter's pip.
    assert commands_run == [
        [update.sys.executable, "-m", "pip", "install", "--force-reinstall", "--no-deps", "/tmp/fake/lifeos-9.9.9-py3-none-any.whl"]
    ]


def test_download_keeps_server_wheel_filename():
    """pip rejects wheels whose filename is not `name-version-...-.whl`."""
    wheel_bytes = b"real wheel bytes"
    url = f"{ORIGIN}/cli/lifeos-9.9.9-py3-none-any.whl"
    digest = hashlib.sha256(wheel_bytes).hexdigest()
    transport = make_transport(lambda request: httpx.Response(200, content=wheel_bytes))

    path = update.download_verified(url, digest, transport)

    try:
        assert os.path.basename(path) == "lifeos-9.9.9-py3-none-any.whl"
        with open(path, "rb") as handle:
            assert handle.read() == wheel_bytes
    finally:
        shutil.rmtree(os.path.dirname(path), ignore_errors=True)


def test_download_refuses_non_wheel_url():
    with pytest.raises(LocalError) as excinfo:
        update.download_verified(f"{ORIGIN}/cli/lifeos-9.9.9.tar.gz", "0" * 64)
    assert excinfo.value.exit_code == 8
    assert ".whl" in str(excinfo.value)


def test_ensure_pip_available_skips_bootstrap_when_pip_exists(monkeypatch):
    calls = []

    def fake_run(command, **kwargs):
        calls.append(command)
        result = type("R", (), {"returncode": 0})()
        return result

    monkeypatch.setattr(update.subprocess, "run", fake_run)
    update.ensure_pip_available()
    assert calls == [[update.sys.executable, "-m", "pip", "--version"]]


def test_ensure_pip_available_bootstraps_missing_pip(monkeypatch):
    calls = []

    def fake_run(command, **kwargs):
        calls.append(command)
        # pip probe fails; ensurepip succeeds.
        returncode = 1 if command[1:3] == ["-m", "pip"] else 0
        return type("R", (), {"returncode": returncode})()

    monkeypatch.setattr(update.subprocess, "run", fake_run)
    update.ensure_pip_available()
    assert [update.sys.executable, "-m", "ensurepip", "--upgrade"] in calls


def test_ensure_pip_available_refuses_when_bootstrap_fails(monkeypatch):
    monkeypatch.setattr(
        update.subprocess,
        "run",
        lambda command, **kwargs: type("R", (), {"returncode": 1})(),
    )
    with pytest.raises(LocalError) as excinfo:
        update.ensure_pip_available()
    assert excinfo.value.exit_code == 10


def test_missing_checksum_refuses_hard(monkeypatch):
    info = {"version": "9.9.9", "wheelUrl": f"{ORIGIN}/cli/x.whl", "wheelSha256": None}
    monkeypatch.setattr(update, "fetch_install_info", lambda origin: info)
    monkeypatch.setattr(update, "run_installer", lambda command: None)

    with pytest.raises(LocalError) as excinfo:
        update.cmd_update_self(_args())
    assert excinfo.value.exit_code == 8
    assert "checksum" in str(excinfo.value)


def test_checksum_mismatch_refuses_and_discards():
    """A published digest that cannot match anything refuses the install."""
    transport = make_transport(lambda request: httpx.Response(200, content=b"tampered bytes"))

    with pytest.raises(LocalError) as excinfo:
        update.download_verified(f"{ORIGIN}/cli/x.whl", "0" * 64, transport)
    assert excinfo.value.exit_code == 8
    assert "checksum mismatch" in str(excinfo.value)


def test_mismatch_against_tampered_stream(monkeypatch):
    """End-to-end: a tampered byte stream fails the published digest."""
    real_info = {
        "version": "9.9.9",
        "wheelUrl": f"{ORIGIN}/cli/x.whl",
        "wheelSha256": hashlib.sha256(b"real bytes").hexdigest(),
    }
    transport = make_transport(lambda request: httpx.Response(200, content=b"tampered bytes"))
    monkeypatch.setattr(update, "fetch_install_info", lambda origin: real_info)

    with pytest.raises(LocalError) as excinfo:
        update.download_verified(real_info["wheelUrl"], real_info["wheelSha256"], transport)
    assert excinfo.value.exit_code == 8


def test_fetch_install_info_rejects_redirects_and_disabled(monkeypatch):
    redirect = httpx.Response(302, headers={"location": "https://elsewhere.example"})
    with pytest.raises(CompatibilityError):
        update.fetch_install_info(
            ORIGIN, make_transport(lambda request: redirect)
        )

    disabled = httpx.Response(
        404,
        json={"success": False, "error": {"code": "CLI_DISABLED", "message": "off"}},
        headers={"content-type": "application/json"},
    )
    with pytest.raises(CompatibilityError):
        update.fetch_install_info(ORIGIN, make_transport(lambda request: disabled))


def test_fetch_install_info_network_failure_is_transport():
    with pytest.raises(TransportError):
        update.fetch_install_info(
            ORIGIN,
            make_transport(
                lambda request: (_ for _ in ()).throw(httpx.ConnectError("boom", request=request))
            ),
        )


def _args(**overrides):
    class Args:
        check = False
        format = None
        profile = None
        server = ORIGIN

    args = Args()
    for key, value in overrides.items():
        setattr(args, key, value)
    return args
