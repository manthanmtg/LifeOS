"""Local file handling shared by the Insurance command and TUI."""

import base64
import os
from pathlib import Path
from typing import Any

from .errors import LocalError

MAX_BYTES = 5 * 1024 * 1024


def prepare(action: str, fields: dict[str, Any], *, typed: bool) -> Path | None:
    """Only explicit local flags or TUI fields can grant filesystem access."""
    if action not in ("upload-document", "download-document"):
        return None
    if not typed and ("file" in fields or "output" in fields):
        raise LocalError(2, "Use --file or --output explicitly for local paths.")
    if action == "download-document":
        target = fields.pop("output", None)
        if not target:
            raise LocalError(2, "Supply --output with a new file path.")
        return Path(target).expanduser()
    if not typed and "data" in fields:
        return None
    source = fields.pop("file", None)
    if not source:
        raise LocalError(2, "Choose a file with --file.")
    path = Path(source).expanduser()
    try:
        if not path.is_file():
            raise LocalError(2, "Choose a regular file with --file.")
        with path.open("rb") as stream:
            data = stream.read(MAX_BYTES + 1)
    except OSError as exc:
        raise LocalError(2, "Could not read --file. Check its permissions.") from exc
    if not 0 < len(data) <= MAX_BYTES:
        raise LocalError(2, "Choose a non-empty file up to 5 MB.")
    fields.update(filename=path.name, data=base64.b64encode(data).decode("ascii"))
    return None


def save_download(envelope: dict[str, Any], target: Path) -> None:
    """Replace the wire data with a local path before rendering any output."""
    try:
        record = envelope["data"]
        raw = base64.b64decode(record.pop("data"), validate=True)
        if not 0 < len(raw) <= MAX_BYTES or len(raw) != record["size"]:
            raise ValueError
    except (KeyError, TypeError, AttributeError, ValueError) as exc:
        raise LocalError(9, "Incomplete download. Retry with the same document ID.") from exc

    try:
        with open(target, "xb", opener=lambda name, flags: os.open(name, flags, 0o600)) as stream:
            stream.write(raw)
        record["savedTo"] = str(target)
    except FileExistsError as exc:
        raise LocalError(2, "File exists. Choose a new --output path.") from exc
    except OSError as exc:
        raise LocalError(6, "Could not save the download. Check the destination.") from exc
