"""A fake in-process CLI API server for TUI end-to-end tests.

Implements the same envelope contract over httpx.MockTransport: list/get/
create/update/delete for a small expense store, plus capabilities and
session. Mutation bodies are captured so tests can assert exactly what
the TUI sends — the same shapes ``cmd_mutate`` produces.
"""

from __future__ import annotations

import copy
import json
from typing import Any

import httpx
from conftest import json_response

CAPABILITIES = {
    "success": True,
    "data": {
        "apiVersion": 1,
        "modules": [
            {"slug": "expenses", "status": "available"},
            {"slug": "whiteboard", "status": "planned"},
        ],
        "resources": [
            {
                "name": "expenses",
                "owner": "expenses",
                "summary": "Private spending ledger.",
                "contentType": "expense",
                "actions": [
                    {
                        "name": "list",
                        "verb": "list",
                        "method": "GET",
                        "requiresId": False,
                        "requiresVersion": False,
                        "filters": [
                            {"name": "category", "type": "string"},
                            {"name": "type", "type": "enum", "values": ["income", "expense"]},
                            {"name": "from", "type": "date"},
                        ],
                        "tableColumns": ["id", "date", "category", "amount", "currency"],
                        "state": "available",
                    },
                    {
                        "name": "get",
                        "verb": "get",
                        "method": "GET",
                        "requiresId": True,
                        "state": "available",
                    },
                    {
                        "name": "create",
                        "verb": "create",
                        "method": "POST",
                        "requiresVersion": False,
                        "inputSchema": {"type": "object"},
                        "state": "available",
                    },
                    {
                        "name": "update",
                        "verb": "update",
                        "method": "POST",
                        "requiresId": True,
                        "requiresVersion": True,
                        "inputSchema": {"type": "object"},
                        "state": "available",
                    },
                    {
                        "name": "delete",
                        "verb": "delete",
                        "method": "POST",
                        "requiresId": True,
                        "requiresVersion": True,
                        "state": "available",
                    },
                    {
                        "name": "export",
                        "verb": "run",
                        "method": "POST",
                        "state": "planned",
                        "reason": "CSV export ships in wave C.",
                    },
                ],
            },
            {
                "name": "whiteboard",
                "owner": "whiteboard",
                "summary": "Freeform notes.",
                "contentType": "whiteboard_note",
                "actions": [
                    {
                        "name": "draw",
                        "verb": "run",
                        "method": "POST",
                        "state": "ineligible",
                        "reason": "Needs the browser canvas editor.",
                    }
                ],
            },
            {
                "name": "sample",
                "owner": "sample",
                "summary": "Generic content module using the JSON editor.",
                "contentType": "blog_post",
                "actions": [
                    {
                        "name": "create",
                        "verb": "create",
                        "method": "POST",
                        "inputSchema": {"type": "object"},
                        "state": "available",
                    }
                ],
            },
        ],
        "tokenMode": "read",
    },
    "meta": {"apiVersion": 1, "requestId": "req-test"},
}


def expense(record_id: str, version: str, category: str, description: str) -> dict[str, Any]:
    return {
        "id": record_id,
        "version": version,
        "created_at": "2026-12-01T00:00:00.000Z",
        "updated_at": "2026-12-01T00:00:00.000Z",
        "payload": {
            "amount": 180,
            "currency": "INR",
            "category": category,
            "description": description,
            "date": "2026-12-05",
            "type": "expense",
        },
    }


class FakeServer:
    """Mutable state + request log; one instance per test."""

    def __init__(
        self,
        records: list[dict[str, Any]] | None = None,
        *,
        capabilities: dict[str, Any] | None = None,
        fail_all: bool = False,
        token_error: bool = False,
    ) -> None:
        raw_records = records if records is not None else DEFAULT_RECORDS
        self.records: dict[str, dict[str, Any]] = {
            r["id"]: json.loads(json.dumps(r)) for r in raw_records
        }
        self.capabilities = (
            copy.deepcopy(capabilities)
            if capabilities is not None
            else copy.deepcopy(CAPABILITIES)
        )
        self.fail_all = fail_all
        self.token_error = token_error
        self.bodies: list[dict[str, Any]] = []
        self.list_queries: list[dict[str, str]] = []
        self.fail_next = False

    def transport(self) -> httpx.MockTransport:
        return httpx.MockTransport(self.handle)

    def handle(self, request: httpx.Request) -> httpx.Response:
        if self.fail_all or self.fail_next:
            self.fail_next = False
            raise httpx.ConnectError("connection refused", request=request)
        if self.token_error:
            return json_response(
                {
                    "success": False,
                    "error": {"code": "INVALID_TOKEN", "message": "token rejected"},
                    "meta": {"apiVersion": 1, "requestId": "req-test"},
                },
                status=401,
            )
        path = request.url.path
        assert path.startswith("/api/cli/v1"), path
        endpoint = path[len("/api/cli/v1") :]

        if endpoint == "/capabilities":
            return json_response(self.capabilities)
        if endpoint == "/session":
            return json_response(
                {
                    "success": True,
                    "data": {"mode": "read", "generationId": "g1"},
                    "meta": {"apiVersion": 1, "requestId": "req-test"},
                }
            )

        if endpoint.startswith("/resources/sample/"):
            action = endpoint[len("/resources/sample/") :]
            if action == "create":
                self.bodies.append({"action": "create", **json.loads(request.content.decode())})
                return json_response(
                    {
                        "success": True,
                        "data": {"id": "n1", "version": "v1"},
                        "meta": {"apiVersion": 1, "requestId": "req-test"},
                    }
                )

        if endpoint.startswith("/resources/expenses/"):
            action = endpoint[len("/resources/expenses/") :]
            if action == "ping":
                self.bodies.append(
                    {"action": "ping", **(json.loads(request.content.decode()) if request.content else {})}
                )
                return json_response(
                    {
                        "success": True,
                        "data": {"ok": True},
                        "meta": {"apiVersion": 1, "requestId": "req-test"},
                    }
                )
            if action == "recalc":
                self.bodies.append({"action": "recalc", **json.loads(request.content.decode())})
                return json_response(
                    {
                        "success": True,
                        "data": {"recalculated": True},
                        "meta": {"apiVersion": 1, "requestId": "req-test"},
                    }
                )
            if action == "list":
                self.list_queries.append(dict(request.url.params))
                if request.url.params.get("cursor") == "PAGE2":
                    return json_response(
                        {
                            "success": True,
                            "data": [expense("r3", "v3", "Transport", "Metro card")],
                            "meta": {"apiVersion": 1, "requestId": "req-test"},
                        }
                    )
                return json_response(
                    {
                        "success": True,
                        "data": list(self.records.values()),
                        "meta": {"apiVersion": 1, "requestId": "req-test", "nextCursor": "PAGE2"},
                    }
                )
            if action == "get":
                record_id = request.url.params.get("id", "")
                record = self.records.get(record_id)
                if record is None:
                    return json_response(
                        {
                            "success": False,
                            "error": {"code": "RECORD_NOT_FOUND", "message": "no record"},
                            "meta": {"apiVersion": 1, "requestId": "req-test"},
                        },
                        status=404,
                    )
                return json_response(
                    {
                        "success": True,
                        "data": record,
                        "meta": {"apiVersion": 1, "requestId": "req-test"},
                    }
                )
            if action in ("create", "update", "delete"):
                body = json.loads(request.content.decode())
                self.bodies.append({"action": action, **body})
                record_id = body.get("id")
                if action == "create":
                    record_id = "r-new"
                    self.records[record_id] = {
                        "id": record_id,
                        "version": "v-new",
                        "payload": body.get("input", {}),
                    }
                    return json_response(
                        {
                            "success": True,
                            "data": self.records[record_id],
                            "meta": {"apiVersion": 1, "requestId": "req-test"},
                        }
                    )
                record = self.records.get(record_id)
                if record is None:
                    return json_response(
                        {
                            "success": False,
                            "error": {"code": "RECORD_NOT_FOUND", "message": "no record"},
                            "meta": {"apiVersion": 1, "requestId": "req-test"},
                        },
                        status=404,
                    )
                if action == "update":
                    if record["version"] != body.get("version"):
                        return json_response(
                            {
                                "success": False,
                                "error": {"code": "CONFLICT", "message": "stale version"},
                                "meta": {"apiVersion": 1, "requestId": "req-test"},
                            },
                            status=409,
                        )
                    record["payload"].update(body.get("input", {}))
                    record["version"] = record["version"] + "-2"
                    return json_response(
                        {
                            "success": True,
                            "data": record,
                            "meta": {"apiVersion": 1, "requestId": "req-test"},
                        }
                    )
                if record["version"] != body.get("version"):
                    return json_response(
                        {
                            "success": False,
                            "error": {"code": "CONFLICT", "message": "stale version"},
                            "meta": {"apiVersion": 1, "requestId": "req-test"},
                        },
                        status=409,
                    )
                del self.records[record_id]
                return json_response(
                    {
                        "success": True,
                        "data": {"id": record_id, "deleted": True},
                        "meta": {"apiVersion": 1, "requestId": "req-test"},
                    }
                )

        return json_response(
            {
                "success": False,
                "error": {"code": "ACTION_UNKNOWN", "message": f"unknown {endpoint}"},
                "meta": {"apiVersion": 1, "requestId": "req-test"},
            },
            status=400,
        )


DEFAULT_RECORDS = [
    expense("r1", "v1", "Food", "Lunch"),
    expense("r2", "v2", "Transport", "Auto fare"),
]
