"""HTTP transport for the CLI API.

- URLs are constructed from a fixed canonical origin, the ``/api/cli/v1``
  prefix and validated path segments.
- Bounded timeouts: 5s connect, 30s read, 30s write.
- Retries apply only to idempotent reads for transient connect failures,
  429 and 502/503/504 — at most twice, with backoff and a capped
  Retry-After. A POST is never automatically replayed.
- Redirects are refused (including during login) and TLS verification is
  always retained.
"""

from __future__ import annotations

import time
from typing import Any

import httpx

from . import SUPPORTED_API_MAJOR, __version__
from .errors import (
    CompatibilityError,
    ServerError,
    TransportError,
)

API_PREFIX = "/api/cli/v1"
USER_AGENT = f"lifeos/{__version__}"
CONNECT_TIMEOUT = 5.0
READ_TIMEOUT = 30.0
WRITE_TIMEOUT = 30.0
MAX_RETRIES = 2
RETRY_AFTER_CAP = 30.0
RETRY_STATUS = {429, 502, 503, 504}
# Use a longer bounded timeout for declared transfers (downloads).
TRANSFER_TIMEOUT = httpx.Timeout(
    connect=CONNECT_TIMEOUT, read=120.0, write=WRITE_TIMEOUT, pool=READ_TIMEOUT
)


def build_url(origin, path: str, query: dict[str, str] | None = None) -> str:
    if not path.startswith("/"):
        raise TransportError("Internal error: path segments must start with '/'.")
    url = f"{origin}{API_PREFIX}{path}"
    if query:
        cleaned = {k: v for k, v in query.items() if v not in (None, "")}
        if cleaned:
            url = url + "?" + str(httpx.QueryParams(cleaned))
    return url


def parse_envelope(payload: Any) -> Any:
    """Validate the wire envelope shape."""
    if not isinstance(payload, dict):
        raise CompatibilityError(
            "The server response is not a CLI API envelope.",
            hint="Check the server URL; a proxied app page was probably returned.",
        )
    if "success" not in payload:
        raise CompatibilityError(
            "The server response is missing the envelope contract.",
            hint="The server may predate the CLI API; upgrade it.",
        )
    return payload


class CliHttpClient:
    """Origin-bound client over httpx.

    ``token`` may be empty/None for pre-auth endpoints (device login):
    the Authorization header is omitted entirely rather than sent as an
    empty ``Bearer`` value that strict middlewares refuse.
    """

    def __init__(
        self,
        origin: str,
        token: str | None = None,
        transport: httpx.BaseTransport | None = None,
        clock=time.monotonic,
        sleep=time.sleep,
    ) -> None:
        self._origin = origin.rstrip("/")
        self._token = token or ""
        headers = {
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
            "X-LifeOS-CLI-Version": str(SUPPORTED_API_MAJOR),
        }
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        self._client = httpx.Client(
            base_url=self._origin,
            headers=headers,
            timeout=httpx.Timeout(
                connect=CONNECT_TIMEOUT, read=READ_TIMEOUT, write=WRITE_TIMEOUT, pool=READ_TIMEOUT
            ),
            follow_redirects=False,
            verify=True,
            transport=transport,
        )
        self._clock = clock
        self._sleep = sleep

    def close(self) -> None:
        self._client.close()

    def request(
        self,
        method: str,
        path: str,
        *,
        query: dict[str, str] | None = None,
        json_body: dict[str, Any] | None = None,
        idempotent: bool | None = None,
    ) -> dict[str, Any] | Any:
        """Perform one exchange; returns the parsed success payload.

        Raises ServerError for failed envelopes, CompatibilityError for a
        server without the API prefix, and TransportError for network
        failures. Retries only idempotent reads.
        """
        url = build_url(self._origin, path, query)
        replayable = (method == "GET") if idempotent is None else idempotent
        attempt = 0
        while True:
            attempt += 1
            try:
                response = self._client.request(
                    method, url, json=json_body if json_body is not None else None
                )
            except (httpx.ConnectError, httpx.ReadTimeout, httpx.WriteTimeout) as error:
                if replayable and attempt <= MAX_RETRIES:
                    self._backoff(attempt)
                    continue
                raise TransportError(
                    f"Connection to {self._origin} failed: {error}",
                    # A failed write may or may not have been applied.
                    ambiguous_write=not replayable,
                ) from error
            except httpx.HTTPError as error:
                raise TransportError(f"Transport failure: {error}") from error

            if response.is_redirect:
                raise CompatibilityError(
                    "The server redirected the CLI request; redirects are refused.",
                    hint="Verify the server URL (it may point at a login page).",
                )

            if response.status_code in RETRY_STATUS and replayable and attempt <= MAX_RETRIES:
                retry_after = response.headers.get("Retry-After")
                delay = min(float(retry_after), RETRY_AFTER_CAP) if (
                    retry_after and retry_after.replace(".", "").isdigit()
                ) else None
                self._backoff(attempt, delay)
                continue

            return self._handle_response(response, method)

    def _handle_response(self, response: httpx.Response, method: str) -> Any:
        status = response.status_code
        content_type = response.headers.get("content-type", "")

        if status == 404 and "json" not in content_type:
            raise CompatibilityError(
                "The server did not return the CLI API envelope (HTTP 404).",
                hint=(
                    "The deployment may not expose /api/cli/v1 yet, or "
                    "LIFEOS_CLI_ENABLED is off."
                ),
            )

        try:
            payload = response.json()
        except ValueError as error:
            if status != 413:
                if 200 <= status < 300:
                    raise CompatibilityError(
                        "The server returned a non-JSON success response.",
                        hint="Check the server URL. A proxy may have returned an app page.",
                    ) from error
                raise CompatibilityError(
                    f"The server returned an unreadable error (HTTP {status}).",
                ) from error
            payload = None

        if status == 413:
            # A reverse proxy can reject the body before the CLI route runs.
            # Never echo its page or treat a size limit as an API mismatch.
            detail = payload.get("error") if isinstance(payload, dict) else None
            if (
                not isinstance(detail, dict)
                or detail.get("code") != "INPUT_TOO_LARGE"
                or payload.get("success") is not False
            ):
                hint = "Check the deployment's request size limit."
                if response.request.url.path.endswith("/insurance/upload-document"):
                    hint += " Use server and CLI 1.24.0 or later for chunked uploads."
                raise ServerError(
                    code="INPUT_TOO_LARGE",
                    status=413,
                    message="The server or proxy rejected the request body (HTTP 413).",
                    hint=hint,
                )

        envelope = parse_envelope(payload)

        if envelope.get("success") is True:
            return envelope

        error = envelope.get("error") or {}
        if not isinstance(error, dict) or "code" not in error:
            raise CompatibilityError(
                "The server returned a malformed error envelope.",
            )
        retry_after = response.headers.get("Retry-After")
        raise ServerError(
            code=str(error.get("code", "INTERNAL_ERROR")),
            message=str(error.get("message", "")),
            status=status,
            resource=error.get("resource"),
            action=error.get("action"),
            hint=error.get("hint"),
            details=error.get("details"),
            request_id=(envelope.get("meta") or {}).get("requestId"),
            retry_after=float(retry_after) if (
                retry_after and retry_after.replace(".", "").isdigit()
            ) else None,
        )

    def _backoff(self, attempt: int, delay: float | None = None) -> None:
        if delay is None:
            delay = min(2.0 ** (attempt - 1), RETRY_AFTER_CAP)
        self._sleep(delay)
