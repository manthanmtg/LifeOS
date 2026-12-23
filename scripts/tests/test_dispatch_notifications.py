import http.server
import os
from pathlib import Path
import subprocess
import sys
import threading
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "dispatch-notifications.py"


class Handler(http.server.BaseHTTPRequestHandler):
    requests = []
    responses = []

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.requests.append((self.path, self.headers, body))
        self.send_response(200)
        if self.path == "/api/auth/login":
            self.send_header("Set-Cookie", "lifeos_token=example-token; HttpOnly; Secure; Path=/")
        self.end_headers()
        if self.path == "/api/notifications/dispatch" and self.responses:
            self.wfile.write(self.responses.pop(0))
        else:
            self.wfile.write(b'{"success":true}')

    def log_message(self, *args):
        pass


class DispatchTest(unittest.TestCase):
    def test_login_and_dispatch_with_secure_cookie_on_local_http(self):
        Handler.requests = []
        server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            origin = f"http://127.0.0.1:{server.server_port}"
            result = subprocess.run([sys.executable, str(SCRIPT)], capture_output=True, text=True,
                                    env={**os.environ, "ADMIN_PASSWORD": "example-password", "LIFEOS_DISPATCH_ORIGIN": origin})
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual([r[0] for r in Handler.requests], ["/api/auth/login", "/api/notifications/dispatch"])
            self.assertEqual(Handler.requests[1][1]["Cookie"], "lifeos_token=example-token")
            self.assertEqual(Handler.requests[1][1]["Origin"], origin)
            self.assertNotIn("example-password", result.stdout + result.stderr)
        finally:
            server.shutdown()
            thread.join()
            server.server_close()

    def test_drains_full_batch_and_reports_partial_failures(self):
        Handler.requests = []
        Handler.responses = [
            b'{"success":true,"data":{"deliveries_sent":10}}',
            b'{"success":true,"data":{"sources_failed":["person"],"deliveries_failed":1}}',
        ]
        with http.server.HTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                origin = f"http://127.0.0.1:{server.server_port}"
                result = subprocess.run([sys.executable, str(SCRIPT)], capture_output=True, text=True,
                                        env={**os.environ, "ADMIN_PASSWORD": "example-password", "LIFEOS_DISPATCH_ORIGIN": origin})
                self.assertEqual(result.returncode, 1)
                self.assertIn("source errors", result.stderr)
                self.assertEqual(len(Handler.requests), 3)
            finally:
                server.shutdown()
                thread.join()
                Handler.responses = []

    def test_rejects_nonlocal_destination(self):
        result = subprocess.run([sys.executable, str(SCRIPT)], capture_output=True, text=True,
                                env={**os.environ, "ADMIN_PASSWORD": "example-password", "LIFEOS_DISPATCH_ORIGIN": "https://example.com"})
        self.assertEqual(result.returncode, 2)
        self.assertNotIn("example-password", result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
