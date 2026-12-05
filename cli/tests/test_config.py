"""Origin validation and profile storage."""

from __future__ import annotations

import json

import pytest

from lifeoscli import config
from lifeoscli.errors import LocalError


def test_canonical_origin_accepts_https_and_defaults_ports():
    origin = config.canonical_origin("https://lifeos.example")
    assert str(origin) == "https://lifeos.example"
    assert str(config.canonical_origin("https://lifeos.example:8443")) == (
        "https://lifeos.example:8443"
    )


def test_canonical_origin_allows_loopback_http_only():
    assert str(config.canonical_origin("http://localhost:3091")) == "http://localhost:3091"
    assert str(config.canonical_origin("http://127.0.0.1")) == "http://127.0.0.1"
    with pytest.raises(LocalError):
        config.canonical_origin("http://lifeos.example")


def test_canonical_origin_rejects_userinfo_paths_queries_fragments():
    for bad in [
        "https://user:pass@lifeos.example",
        "https://lifeos.example/subpath",
        "https://lifeos.example?x=1",
        "https://lifeos.example#frag",
        "ftp://lifeos.example",
        "not a url",
    ]:
        with pytest.raises(LocalError):
            config.canonical_origin(bad)


def test_profiles_save_atomically_and_round_trip(tmp_path):
    origin = config.canonical_origin("https://lifeos.example")
    config.save_profile("work", origin)
    data = config.load_profile("work")
    assert data["server"] == "https://lifeos.example"
    assert "created_at" in data
    # No stray temp files.
    names = list((tmp_path / "profiles").iterdir())
    assert all(not n.name.startswith(".") for n in names)
    assert config.list_profiles() == ["work"]
    assert config.delete_profile("work") is True
    assert config.load_profile("work") is None
    assert json.dumps(data)  # serializable
