"""Local file handling shared by the Insurance command and TUI."""

import base64
import os
from collections.abc import Callable
from pathlib import Path
from typing import Any

from .errors import CompatibilityError, LocalError

MAX_BYTES = 10 * 1024 * 1024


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
        raise LocalError(2, "Choose a non-empty file up to 10 MiB.")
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


PART_BYTES = 384 * 1024
PART_CHARS = PART_BYTES // 3 * 4


def send_upload(action: dict[str, Any], body: dict[str, Any], send: Callable) -> dict[str, Any]:
    """Send one logical upload. Never retry a POST or publish an intermediate response."""
    fields = body.get("input", {})
    data = fields.get("data")
    schema = action.get("inputSchema") or {}
    if "chunk" in fields:
        raise LocalError(2, "The CLI manages upload parts. Supply a complete file or base64 input.")
    if (
        not isinstance(data, str)
        or len(data) <= PART_CHARS
        or "chunk" not in schema.get("properties", {})
    ):
        # Older servers only understand a single upload.
        return send(body)
    if len(data) > ((MAX_BYTES + 2) // 3) * 4:
        raise LocalError(2, "Choose a non-empty file up to 10 MiB.")
    try:
        total = len(base64.b64decode(data, validate=True))
    except ValueError as exc:
        raise LocalError(2, "Supply valid base64 document data.") from exc
    if total > MAX_BYTES:
        raise LocalError(2, "Choose a non-empty file up to 10 MiB.")

    chunk_schema = schema["properties"]["chunk"]
    if isinstance(chunk_schema, dict):
        limit = chunk_schema.get("properties", {}).get("total", {}).get("maximum")
        if isinstance(limit, int) and total > limit:
            raise LocalError(
                2, "This server has a lower file limit. Update the server for 10 MiB uploads."
            )

    upload_id = None
    for index, start in enumerate(range(0, len(data), PART_CHARS)):
        offset = index * PART_BYTES
        chunk = {"offset": offset, "total": total}
        if upload_id:
            chunk["uploadId"] = upload_id
        part = {**fields, "data": data[start : start + PART_CHARS], "chunk": chunk}
        response = send({**body, "input": part})
        result = response.get("data")
        if not isinstance(result, dict):
            raise CompatibilityError("The server did not acknowledge the upload.")
        if start + PART_CHARS >= len(data):
            if "payload" not in result or result.get("id") != body.get("id"):
                raise CompatibilityError(
                    "Upload completion was not confirmed. Check the policy before retrying."
                )
            return response
        received_id = result.get("uploadId")
        if (
            not isinstance(received_id, str)
            or not received_id
            or (upload_id and received_id != upload_id)
            or result.get("nextOffset") != offset + PART_BYTES
        ):
            raise CompatibilityError("The server did not acknowledge the expected document part.")
        upload_id = received_id
    raise CompatibilityError("Incomplete document upload.")
