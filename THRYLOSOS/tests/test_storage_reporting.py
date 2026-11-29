import unittest

from simulator.algorithms import run_demo, schedule_storage
from simulator.reporting import build_report


class StorageAndReportTests(unittest.TestCase):
    def test_disk_comparison_and_seek_path(self):
        result = schedule_storage(
            {
                "algorithm": "sstf",
                "requests": [98, 183, 37, 122, 14, 124, 65, 67],
                "head": 53,
                "track_count": 200,
                "direction": "right",
            }
        )
        self.assertEqual(result["path"], [53, 65, 67, 37, 14, 98, 122, 124, 183])
        self.assertEqual(result["total_movement"], 236)
        self.assertEqual(len(result["comparisons"]), 4)

    def test_rejects_track_outside_disk_and_invalid_direction(self):
        with self.assertRaisesRegex(ValueError, "below the track count"):
            schedule_storage(
                {
                    "requests": [200],
                    "head": 0,
                    "track_count": 200,
                }
            )
        with self.assertRaisesRegex(ValueError, "direction"):
            schedule_storage(
                {
                    "requests": [10],
                    "head": 5,
                    "track_count": 200,
                    "direction": "up",
                }
            )

    def test_demo_generates_a_concise_report_for_all_modules(self):
        report = build_report(run_demo())
        self.assertIn("## Process scheduling", report)
        self.assertIn("## Memory allocation", report)
        self.assertIn("## Deadlock safety", report)
        self.assertIn("## Disk scheduling", report)
        self.assertIn("| Strategy | Waiting | Turnaround | Response |", report)
        self.assertIn("Lowest average waiting time", report)
        self.assertIn("P1 runs from", report)
        self.assertIn("not measurements of the host operating system", report)

    def test_rejects_empty_report(self):
        with self.assertRaisesRegex(ValueError, "at least one"):
            build_report({})


if __name__ == "__main__":
    unittest.main()
