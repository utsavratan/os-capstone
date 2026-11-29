"""Loopback-only JSON API for the resource simulator."""

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from simulator.algorithms import (
    allocate_memory,
    check_deadlock,
    run_demo,
    schedule,
    schedule_storage,
)
from simulator.reporting import build_report


HOST = "127.0.0.1"
PORT = 8765
MAX_BODY_BYTES = 1_000_000
ALLOWED_ORIGINS = {
    "http://127.0.0.1:1420",
    "http://localhost:1420",
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
}


class SimulatorHandler(BaseHTTPRequestHandler):
    server_version = "ThrylosSimulator/1.0"

    def log_message(self, format_string, *args):
        print("[api] {}".format(format_string % args))

    def _send_json(self, status, value):
        body = json.dumps(value, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._send_cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def _send_cors_headers(self):
        origin = self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _read_json(self):
        raw_length = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_length)
        except ValueError:
            raise ValueError("Content-Length must be an integer")
        if length < 0 or length > MAX_BODY_BYTES:
            raise ValueError("Request body must be smaller than 1 MB")
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ValueError("Request body must contain valid JSON")

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self):
        if self.path == "/api/health":
            self._send_json(200, {"ok": True, "service": "python-resource-simulator"})
        else:
            self._send_json(404, {"error": "Endpoint not found"})

    def do_POST(self):
        routes = {
            "/api/scheduling": schedule,
            "/api/memory": allocate_memory,
            "/api/deadlock": check_deadlock,
            "/api/storage": schedule_storage,
            "/api/report": build_report,
        }
        if self.path == "/api/demo":
            try:
                self._read_json()
                self._send_json(200, run_demo())
            except ValueError as error:
                self._send_json(400, {"error": str(error)})
            return

        handler = routes.get(self.path)
        if handler is None:
            self._send_json(404, {"error": "Endpoint not found"})
            return
        try:
            result = handler(self._read_json())
            self._send_json(200, {"markdown": result} if self.path == "/api/report" else result)
        except ValueError as error:
            self._send_json(400, {"error": str(error)})
        except (BrokenPipeError, ConnectionResetError):
            return


def main():
    server = ThreadingHTTPServer((HOST, PORT), SimulatorHandler)
    print("Resource simulator API ready at http://{}:{}".format(HOST, PORT), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping resource simulator API", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
