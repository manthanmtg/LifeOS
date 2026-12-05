"""Server access helpers for the TUI.

Every screen reaches the server through this module and the shared
``CliHttpClient`` — never directly. Wrappers return success envelopes
and raise the typed errors from ``lifeos.errors`` so screens can show
toasts, banners, or token-rejected states without touching HTTP.
"""

from __future__ import annotations

from typing import Any

from .. import commands
from ..errors import CompatibilityError, ServerError, TransportError  # noqa: F401

TOKEN_ERROR_CODES = {"INVALID_TOKEN", "INCOMPATIBLE_VERSION", "CLI_DISABLED"}


def fetch_catalog(ctx) -> dict[str, Any]:
    """Capabilities + catalog (modules, resources, actions)."""
    return commands.fetch_capabilities(ctx.client)


def find_resource(catalog: dict[str, Any], resource: str) -> dict[str, Any] | None:
    return commands.find_resource(catalog, resource)


def find_action(entry: dict[str, Any] | None, action: str) -> dict[str, Any] | None:
    if entry is None:
        return None
    return commands.find_action(entry, action)


def list_records(
    ctx,
    resource: str,
    query: dict[str, str] | None = None,
) -> dict[str, Any]:
    """One page of records; ``query`` carries filters, limit and cursor."""
    return ctx.client.request("GET", f"/resources/{resource}/list", query=query or None)


def get_record(ctx, resource: str, record_id: str) -> dict[str, Any]:
    return ctx.client.request(
        "GET", f"/resources/{resource}/get", query={"id": record_id}
    )


def mutate(ctx, resource: str, verb: str, body: dict[str, Any]) -> dict[str, Any]:
    return ctx.client.request("POST", f"/resources/{resource}/{verb}", json_body=body)


def run_action(
    ctx,
    resource: str,
    action: str,
    method: str,
    body: dict[str, Any] | None,
    query: dict[str, str] | None = None,
) -> dict[str, Any]:
    json_body = body if method == "POST" else None
    return ctx.client.request(
        method, f"/resources/{resource}/{action}", json_body=json_body, query=query or None
    )


def fetch_session(ctx) -> dict[str, Any]:
    return ctx.client.request("GET", "/session")


def is_token_error(error: BaseException) -> bool:
    return isinstance(error, ServerError) and error.code in TOKEN_ERROR_CODES
