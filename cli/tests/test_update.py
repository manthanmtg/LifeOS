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
    monkeypatch.setattr(update, "run_installer", lambda command, **kwargs: commands_run.append(command))

    code = update.cmd_update_self(_args())

    assert code == 0
    assert downloads == [(info["wheelUrl"], info["wheelSha256"])]
    # Reinstalls in place with the running interpreter's pip.
    assert commands_run == [
        [update.sys.executable, "-m", "pip", "install", "--force-reinstall", "--no-deps", "/tmp/fake/lifeos-9.9.9-py3-none-any.whl"]
    ]


# ---------------------------------------------------------------------------
# Dependency sync: a newer wheel may declare requirements the env lacks.


def _mini_wheel(tmp_path, requires: list[str]) -> str:
    """A real (tiny) wheel zip whose METADATA declares Requires-Dist."""
    import zipfile

    lines = ["Metadata-Version: 2.1", "Name: lifeos", "Version: 9.9.9"]
    for requirement in requires:
        lines.append(f"Requires-Dist: {requirement}")
    metadata = "\n".join(lines) + "\n"
    path = tmp_path / "lifeos-9.9.9-py3-none-any.whl"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("lifeos-9.9.9.dist-info/METADATA", metadata)
    return str(path)


def test_wheel_requires_parses_metadata(tmp_path):
    wheel = _mini_wheel(tmp_path, ["httpx>=0.27,<1", "textual>=1.0,<7"])
    assert update.wheel_requires(wheel) == ["httpx>=0.27,<1", "textual>=1.0,<7"]


def test_wheel_requires_tolerates_unreadable_wheel(tmp_path):
    junk = tmp_path / "junk.whl"
    junk.write_bytes(b"not a zip")
    assert update.wheel_requires(str(junk)) == []
    assert update.wheel_requires(str(tmp_path / "missing.whl")) == []


def test_missing_requirements_detects_missing_and_stale(monkeypatch):
    versions = {"httpx": "0.27.2", "textual": None, "rich": "0.5"}

    def fake_version(name):
        if versions.get(name) is None:
            raise update.importlib.metadata.PackageNotFoundError(name)
        return versions[name]

    monkeypatch.setattr(update.importlib.metadata, "version", fake_version)
    missing = update.missing_requirements(
        ["httpx>=0.27,<1", "textual>=1.0,<7", "rich>=13,<16"]
    )
    assert missing == ["textual>=1.0,<7", "rich>=13,<16"]


def test_missing_requirements_is_conservative_on_unknown_shapes():
    assert update.missing_requirements(["not a requirement!!"]) == ["not a requirement!!"]


def test_version_satisfies_operators():
    satisfies = update._satisfies
    assert satisfies("6.12", ">=1.0,<7")
    assert not satisfies("0.5", ">=13")
    assert satisfies("24.0", ">=24,<26")
    assert satisfies("25", ">=24,<26")  # strictly below the exclusive bound
    assert not satisfies("26", ">=24,<26")
    assert satisfies("3", "==3")
    assert not satisfies("4", "!=4")
    assert satisfies("1.0", "~=1.0")
    assert not satisfies("2.0", "~=1.0")
    # Unparseable spec: conservative False (pip no-ops if actually fine).
    assert not satisfies("3", "banana")


def test_update_installs_missing_dependencies_before_wheel(monkeypatch, tmp_path, capsys):
    info = install_info("9.9.9", b"wheel bytes")
    monkeypatch.setattr(update, "fetch_install_info", lambda origin: info)
    wheel_path = _mini_wheel(tmp_path, ["textual>=1.0,<7"])
    monkeypatch.setattr(update, "download_verified", lambda url, sha256, transport=None: wheel_path)
    monkeypatch.setattr(update, "ensure_pip_available", lambda: None)

    def fake_version(name):
        raise update.importlib.metadata.PackageNotFoundError(name)

    monkeypatch.setattr(update.importlib.metadata, "version", fake_version)
    commands_run = []
    monkeypatch.setattr(update, "run_installer", lambda command, **kwargs: commands_run.append(command))

    code = update.cmd_update_self(_args())

    assert code == 0
    assert commands_run[0] == [
        update.sys.executable, "-m", "pip", "install", "textual>=1.0,<7"
    ]
    assert commands_run[-1] == update.installer_command(wheel_path)
    # Machine mode (captured stdout): the JSON lists what was installed.
    assert '"installedDependencies"' in capsys.readouterr().out


def test_dependency_install_failure_aborts_before_wheel(monkeypatch, tmp_path):
    info = install_info("9.9.9", b"wheel bytes")
    monkeypatch.setattr(update, "fetch_install_info", lambda origin: info)
    wheel_path = _mini_wheel(tmp_path, ["textual>=1.0,<7"])
    monkeypatch.setattr(update, "download_verified", lambda url, sha256, transport=None: wheel_path)
    monkeypatch.setattr(update, "ensure_pip_available", lambda: None)

    def fake_version(name):
        raise update.importlib.metadata.PackageNotFoundError(name)

    monkeypatch.setattr(update.importlib.metadata, "version", fake_version)
    commands_run = []

    def failing_subprocess(command, **kwargs):
        commands_run.append(command)
        # The dependency install (no --force-reinstall) fails.
        returncode = 0 if "--force-reinstall" in command else 1
        return type("R", (), {"returncode": returncode})()

    monkeypatch.setattr(update.subprocess, "run", failing_subprocess)

    with pytest.raises(LocalError) as excinfo:
        update.cmd_update_self(_args())
    # Only the dependency install ran; the wheel (old install) was untouched.
    assert len(commands_run) == 1
    assert excinfo.value.exit_code == 9
    assert "previous install is intact" in str(excinfo.value)


def test_update_with_satisfied_dependencies_runs_one_command(monkeypatch, tmp_path):
    info = install_info("9.9.9", b"wheel bytes")
    monkeypatch.setattr(update, "fetch_install_info", lambda origin: info)
    wheel_path = _mini_wheel(tmp_path, ["httpx>=0.27,<1"])
    monkeypatch.setattr(update, "download_verified", lambda url, sha256, transport=None: wheel_path)
    monkeypatch.setattr(update, "ensure_pip_available", lambda: None)
    commands_run = []
    monkeypatch.setattr(update, "run_installer", lambda command, **kwargs: commands_run.append(command))

    code = update.cmd_update_self(_args())

    assert code == 0
    assert len(commands_run) == 1
    assert commands_run == [update.installer_command(wheel_path)]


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
    monkeypatch.setattr(update, "run_installer", lambda command, **kwargs: None)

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


def test_update_keeps_installer_progress_out_of_json(capfd):
    update.run_installer(
        [update.sys.executable, "-c", "import sys; print('progress'); print('warning', file=sys.stderr)"],
        quiet=True,
    )
    assert capfd.readouterr() == ("", "")
