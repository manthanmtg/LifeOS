import re
from pathlib import Path

import lifeos


def test_version_matches_pyproject() -> None:
    """Pin the package version to the single source of truth in pyproject.toml.

    `update-self` compares `lifeos.__version__` against the server-published
    version (which mirrors pyproject), so drift here makes every install
    believe it is permanently outdated.
    """
    pyproject = Path(__file__).resolve().parents[1] / "pyproject.toml"
    match = re.search(r'^version = "(.+)"$', pyproject.read_text(), re.MULTILINE)
    assert match, "pyproject.toml must declare a static project version"
    assert lifeos.__version__ == match.group(1)
