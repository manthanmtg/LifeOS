#!/usr/bin/env python3
"""Run one notification batch against a locally hosted Life OS instance."""
import json
import os
import sys
from http.cookies import SimpleCookie
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def main() -> int:
    origin = os.environ.get("LIFEOS_DISPATCH_ORIGIN", "http://127.0.0.1:3091").rstrip("/")
    password = os.environ.get("ADMIN_PASSWORD")
    try:
        parts = urlsplit(origin)
        _ = parts.port
    except ValueError:
        print("LIFEOS_DISPATCH_ORIGIN must be a local HTTP(S) origin.", file=sys.stderr)
        return 2
    if (parts.scheme not in ("http", "https") or parts.hostname not in ("127.0.0.1", "localhost", "::1")
            or parts.username or parts.password or parts.path or parts.query or parts.fragment):
        print("LIFEOS_DISPATCH_ORIGIN must be a local HTTP(S) origin.", file=sys.stderr)
        return 2
    if not password:
        print("ADMIN_PASSWORD is required.", file=sys.stderr)
        return 2
    try:
        opener = build_opener(ProxyHandler({}), NoRedirect())
        login = Request(origin + "/api/auth/login", data=json.dumps({"password": password}).encode(),
                        headers={"Content-Type": "application/json", "Origin": origin}, method="POST")
        with opener.open(login, timeout=30) as response:
            cookies = SimpleCookie()
            for header in response.headers.get_all("Set-Cookie", []):
                cookies.load(header)
        token = cookies.get("lifeos_token")
        if token is None:
            raise ValueError("Login did not return a session cookie")
        dispatch = Request(origin + "/api/notifications/dispatch", data=b"{}",
                           headers={"Content-Type": "application/json", "Origin": origin,
                                    "Cookie": "lifeos_token=" + token.value}, method="POST")
        with opener.open(dispatch, timeout=60) as response:
            result = json.load(response)
        if not result.get("success"):
            raise ValueError("Dispatch did not succeed")
        print("Notification dispatch completed.")
        return 0
    except (HTTPError, URLError, TimeoutError, ValueError, OSError):
        print("Notification dispatch failed; check the server and credentials.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
