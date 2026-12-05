"""Exit codes and error types for lifeos.

The CLI exit table mirrors the server failure contract in
``src/lib/cli/errors.ts`` so callers can distinguish a rejected operation
from a failed write.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

# Local / transport exits.
EXIT_TRANSPORT = 9
EXIT_INTERRUPT = 130
EXIT_COMPAT = 8
EXIT_USAGE = 2

# Server failure contract: HTTP status and CLI exit per stable code.
EXIT_CODES: dict[str, int] = {
    "INVALID_INPUT": 2,
    "INPUT_TOO_LARGE": 2,
    "VALIDATION_FAILED": 2,
    "INVALID_TOKEN": 3,
    "INSUFFICIENT_SCOPE": 4,
    "MODULE_DISABLED": 4,
    "RESOURCE_UNKNOWN": 2,
    "ACTION_UNKNOWN": 2,
    "RECORD_NOT_FOUND": 5,
    "CONFLICT": 6,
    "MODULE_NOT_ELIGIBLE": 7,
    "ACTION_NOT_ELIGIBLE": 7,
    "ACTION_PLANNED": 7,
    "CLI_DISABLED": 8,
    "INCOMPATIBLE_VERSION": 8,
    "RATE_LIMITED": 9,
    "SERVICE_UNAVAILABLE": 9,
    "INTERNAL_ERROR": 9,
}

AMBIGUOUS_WRITE_MESSAGE = (
    "The server may have saved this change. List or get the record before "
    "repeating it."
)


@dataclass
class ServerError(Exception):
    """A failed action envelope returned by the server."""

    code: str
    message: str
    status: int
    resource: str | None = None
    action: str | None = None
    hint: str | None = None
    details: Any = None
    request_id: str | None = None
    retry_after: float | None = None

    @property
    def exit_code(self) -> int:
        return EXIT_CODES.get(self.code, EXIT_TRANSPORT)

    def envelope(self) -> dict[str, Any]:
        error: dict[str, Any] = {"code": self.code, "message": self.message}
        if self.resource is not None:
            error["resource"] = self.resource
        if self.action is not None:
            error["action"] = self.action
        if self.hint is not None:
            error["hint"] = self.hint
        if self.details is not None:
            error["details"] = self.details
        return {
            "success": False,
            "error": error,
            "meta": {"apiVersion": 1, "requestId": self.request_id or "req-local"},
        }

    def __str__(self) -> str:
        text = f"{self.code}: {self.message}"
        if self.hint:
            text += f" ({self.hint})"
        return text


@dataclass
class LocalError(Exception):
    """A client-side failure before or after the HTTP exchange."""

    exit_code: int
    message: str
    hint: str | None = None

    def __str__(self) -> str:
        if self.hint:
            return f"{self.message} ({self.hint})"
        return self.message


@dataclass
class TransportError(Exception):
    """Network-level failure with bounded retries exhausted."""

    message: str
    ambiguous_write: bool = False

    @property
    def exit_code(self) -> int:
        return EXIT_TRANSPORT

    def __str__(self) -> str:
        if self.ambiguous_write:
            return f"{self.message}\n{AMBIGUOUS_WRITE_MESSAGE}"
        return self.message


@dataclass
class CompatibilityError(Exception):
    """The server is missing, incompatible, or not a LifeOS CLI API."""

    message: str
    hint: str | None = None

    @property
    def exit_code(self) -> int:
        return EXIT_COMPAT

    def __str__(self) -> str:
        if self.hint:
            return f"{self.message}\n{self.hint}"
        return self.message


@dataclass
class Interrupted(Exception):
    exit_code: int = EXIT_INTERRUPT
    message: str = "Interrupted."


@dataclass
class StorageGuidanceError(LocalError):
    """The token is valid but the OS keyring refused to store it.

    Carries ready-to-paste export lines (including the token) for the
    interactive guidance surfaces — terminal stderr and the local browser
    page. Machine mode (``--format json``) never emits the guidance, so
    the token cannot leak into a script's captured output.
    """

    guidance: str = ""
