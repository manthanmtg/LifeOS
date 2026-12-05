"""Credential resolution, precedence, env pairing and keyring binding."""

from __future__ import annotations

import pytest

from lifeos import auth, config
from lifeos.errors import LocalError

VALID_TOKEN = "lifeos_pat_" + "a" * 43


def test_precedence_profile_then_env_then_default(fake_keyring, monkeypatch):
    backend, _store = fake_keyring
    origin = config.canonical_origin("https://lifeos.example")
    config.save_profile("default", origin)
    backend.store[("lifeos", f"default@{origin}")] = VALID_TOKEN

    credentials = auth.resolve_credentials("default", None)
    assert credentials.source == "keyring"
    assert credentials.token == VALID_TOKEN
    assert str(credentials.origin) == "https://lifeos.example"


def test_explicit_server_overrides_saved_origin_for_one_call(fake_keyring):
    backend, _store = fake_keyring
    saved = config.canonical_origin("https://lifeos.example")
    other = config.canonical_origin("https://staging.example")
    config.save_profile("default", saved)
    backend.store[("lifeos", f"default@{other}")] = VALID_TOKEN

    credentials = auth.resolve_credentials("default", str(other))
    assert str(credentials.origin) == "https://staging.example"
    # The saved origin keeps its own (empty) secret slot.
    assert backend.store.get(("lifeos", f"default@{saved}")) is None


def test_secrets_are_bound_to_profile_and_origin(fake_keyring):
    backend, store = fake_keyring
    a = config.canonical_origin("https://a.example")
    b = config.canonical_origin("https://b.example")
    store.set("default", a, VALID_TOKEN)
    assert store.get("default", b) is None
    assert store.get("other", a) is None


def test_headless_env_pairing_requires_both(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)
    with pytest.raises(LocalError) as exc:
        auth.resolve_credentials("default", None)
    assert "LIFEOS_SERVER" in str(exc.value)

    monkeypatch.setenv("LIFEOS_SERVER", "https://lifeos.example")
    credentials = auth.resolve_credentials("default", None)
    assert credentials.source == "env"
    assert credentials.is_headless is True


def test_env_token_rejects_conflicting_origins(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)
    monkeypatch.setenv("LIFEOS_SERVER", "https://env.example")
    with pytest.raises(LocalError):
        auth.resolve_credentials("default", "https://explicit.example")

    # Matching origins are accepted.
    credentials = auth.resolve_credentials("default", "https://env.example")
    assert str(credentials.origin) == "https://env.example"


def test_env_token_rejected_against_saved_profile_origin(fake_keyring, monkeypatch):
    config.save_profile("default", config.canonical_origin("https://saved.example"))
    monkeypatch.setenv("LIFEOS_TOKEN", VALID_TOKEN)
    monkeypatch.setenv("LIFEOS_SERVER", "https://elsewhere.example")
    with pytest.raises(LocalError):
        auth.resolve_credentials("default", None)


def test_token_shape_validation(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_SERVER", "https://lifeos.example")
    monkeypatch.setenv("LIFEOS_TOKEN", "  ")
    with pytest.raises(LocalError):
        auth.resolve_credentials("default", None)
    monkeypatch.setenv("LIFEOS_TOKEN", "lifeos_pat_\x1fbad")
    with pytest.raises(LocalError):
        auth.resolve_credentials("default", None)
    monkeypatch.setenv("LIFEOS_TOKEN", " lifeos_pat_clean ")
    credentials = auth.resolve_credentials("default", None)
    assert credentials.token == "lifeos_pat_clean"


def test_missing_credential_points_to_login(fake_keyring, monkeypatch):
    monkeypatch.setenv("LIFEOS_SERVER", "https://lifeos.example")
    monkeypatch.delenv("LIFEOS_TOKEN", raising=False)
    with pytest.raises(LocalError) as exc:
        auth.resolve_credentials("default", None)
    assert exc.value.exit_code == 3
    assert "auth login" in str(exc.value)


def test_unresponsive_keyring_fails_fast_with_hint():
    """A hung keyring must raise a clear error, never block the CLI."""
    import threading

    class HangingKeyring:
        event = threading.Event()

        def get_password(self, service, account):
            self.event.wait(30)

        def set_password(self, service, account, password):
            self.event.wait(30)

    hanging = HangingKeyring()
    store = auth.CredentialStore(backend=hanging)
    store.timeout_seconds = 0.2
    origin = config.canonical_origin("https://lifeos.example")

    with pytest.raises(LocalError) as exc:
        store.get("default", origin)
    assert exc.value.exit_code == 3
    assert "not responding" in str(exc.value)
    assert "LIFEOS_TOKEN" in str(exc.value)

    with pytest.raises(LocalError) as exc:
        store.set("default", origin, "lifeos_pat_" + "a" * 43)
    assert exc.value.exit_code == 3
    HangingKeyring.event.set()


def test_keyring_exception_on_set_falls_back_to_file(isolated_filestore):
    class BrokenKeyring:
        def set_password(self, service, account, password):
            raise RuntimeError("backend exploded")

        def get_password(self, service, account):
            return None

    store = auth.CredentialStore(backend=BrokenKeyring())
    origin = config.canonical_origin("https://lifeos.example")
    token = "lifeos_pat_" + "a" * 43
    layer = store.set("default", origin, token)
    assert layer == "file"
    # The fallback is transparent for resolution and deletion.
    assert store.get("default", origin) == token
    assert store.delete("default", origin) == "file"
    assert store.get("default", origin) is None


def test_keyring_and_file_both_failing_is_user_facing(
    isolated_filestore, monkeypatch
):
    class BrokenKeyring:
        def set_password(self, service, account, password):
            raise RuntimeError("backend exploded")

    store = auth.CredentialStore(backend=BrokenKeyring())
    origin = config.canonical_origin("https://lifeos.example")

    # Make the file layer unwritable too.
    import lifeos.filestore as filestore

    monkeypatch.setattr(
        filestore, "file_set", lambda *a, **k: (_ for _ in ()).throw(OSError("disk full"))
    )
    with pytest.raises(LocalError) as exc:
        store.set("default", origin, "lifeos_pat_" + "a" * 43)
    assert exc.value.exit_code == 3
    assert "backend exploded" in str(exc.value)
