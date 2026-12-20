from lifeos.commands import build_input


def test_notes_flags():
    assert build_input("notes", "create", {"--name": ["Plan"], "--tag": ["a", "b"]}, None) == {
        "name": "Plan",
        "tags": ["a", "b"],
    }
    assert build_input("notes", "update", {"--pinned": ["false"]}, None) == {"pinned": False}
    assert build_input("notes", "append", {"--text": ["next"]}, None) == {"text": "next"}
