import json
import threading
import unittest
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from simulator.server import SimulatorHandler


class SimulatorApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), SimulatorHandler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base_url = "http://127.0.0.1:{}".format(cls.server.server_port)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def post_json(self, path, payload):
        request = Request(
            self.base_url + path,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urlopen(request, timeout=3) as response:
            return response.status, json.loads(response.read().decode("utf-8"))

    def test_demo_then_report_round_trip(self):
        with urlopen(self.base_url + "/api/health", timeout=3) as response:
            self.assertEqual(response.status, 200)

        status, demo = self.post_json("/api/demo", {})
        self.assertEqual(status, 200)
        self.assertTrue(demo["deadlock"]["safe"])

        status, report = self.post_json("/api/report", demo)
        self.assertEqual(status, 200)
        self.assertIn("## Disk scheduling", report["markdown"])
        self.assertIn("236 tracks", report["markdown"])

    def test_invalid_input_is_a_client_error(self):
        with self.assertRaises(HTTPError) as error:
            self.post_json(
                "/api/scheduling",
                {"algorithm": "rr", "quantum": 0, "processes": []},
            )
        self.assertEqual(error.exception.code, 400)
        payload = json.loads(error.exception.read().decode("utf-8"))
        self.assertIn("error", payload)


if __name__ == "__main__":
    unittest.main()
