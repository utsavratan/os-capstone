import unittest

from simulator.algorithms import schedule


class SchedulingTests(unittest.TestCase):
    def setUp(self):
        self.processes = [
            {"id": "P1", "arrival": 0, "burst": 5, "priority": 2},
            {"id": "P2", "arrival": 1, "burst": 2, "priority": 1},
        ]

    def test_fcfs_waiting_time_and_idle_trace(self):
        result = schedule(
            {
                "algorithm": "fcfs",
                "processes": [
                    {"id": "P1", "arrival": 2, "burst": 3, "priority": 1}
                ],
            }
        )
        self.assertEqual(result["timeline"][0], {
            "process": None,
            "start": 0,
            "end": 2,
        })
        self.assertEqual(result["averages"]["waiting"], 0)
        self.assertEqual(result["metrics"][0]["response"], 0)

    def test_sjf_comparison_uses_arrival_ready_set(self):
        result = schedule({"algorithm": "sjf", "processes": self.processes})
        self.assertEqual(result["timeline"][0]["process"], "P1")
        self.assertEqual(
            [row["algorithm"] for row in result["comparisons"]],
            ["fcfs", "sjf", "priority", "rr"],
        )

    def test_round_robin_respects_quantum_and_finishes_every_process(self):
        result = schedule(
            {
                "algorithm": "rr",
                "quantum": 2,
                "processes": self.processes,
            }
        )
        self.assertEqual(result["timeline"][0]["process"], "P1")
        self.assertEqual(result["timeline"][0]["end"], 2)
        self.assertEqual(len(result["metrics"]), 2)
        self.assertTrue(all(row["completion"] > row["arrival"] for row in result["metrics"]))

    def test_rejects_duplicate_ids_and_zero_quantum(self):
        with self.assertRaisesRegex(ValueError, "unique"):
            schedule(
                {
                    "processes": [
                        {"id": "P1", "arrival": 0, "burst": 1},
                        {"id": "P1", "arrival": 0, "burst": 2},
                    ]
                }
            )
        with self.assertRaisesRegex(ValueError, "quantum"):
            schedule({"processes": self.processes, "quantum": 0})


if __name__ == "__main__":
    unittest.main()
