#!/usr/bin/env python3
"""Drain due notification batches against a locally hosted Life OS instance."""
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
        issues = 0
        for _ in range(10):
            with opener.open(dispatch, timeout=60) as response:
                result = json.load(response)
            if not result.get("success"):
                raise ValueError("Dispatch did not succeed")
            summary = result.get("data", {})
            failed = summary.get("deliveries_failed", 0) + summary.get("deliveries_dead_lettered", 0)
            issues += failed + len(summary.get("sources_failed", [])) + summary.get("items_skipped", 0)
            if summary.get("deliveries_sent", 0) + failed < 10:
                break
        else:
            print("Batch limit reached. Run again to check remaining work.", file=sys.stderr)
            return 1
        backup = Request(origin + "/api/backups", data=b'{"action":"due"}',
                         headers={"Content-Type": "application/json", "Origin": origin,
                                  "Cookie": "lifeos_token=" + token.value}, method="POST")
        with opener.open(backup, timeout=180) as response:
            result = json.load(response)
        if not result.get("success") or result.get("data", {}).get("run", {}).get("status", "sent") != "sent":
            print("Check Scheduled Backups history.", file=sys.stderr)
            return 1
        if issues:
            print("Delivery or source errors occurred. Check notification activity.", file=sys.stderr)
            return 1
        print("Notification dispatch completed.")
        return 0
    except (HTTPError, URLError, TimeoutError, ValueError, OSError):
        print("Notification dispatch failed; check the server and credentials.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
