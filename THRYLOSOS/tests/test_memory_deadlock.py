import unittest

from simulator.algorithms import allocate_memory, check_deadlock


class MemoryAndDeadlockTests(unittest.TestCase):
    def test_best_fit_splits_holes_and_reports_fragmentation(self):
        result = allocate_memory(
            {
                "algorithm": "best_fit",
                "blocks": [100, 500, 200],
                "requests": [180, 90, 300],
            }
        )
        self.assertEqual(sum(row["allocated"] for row in result["placements"]), 3)
        self.assertEqual(result["free_total"], 230)
        self.assertEqual(result["external_fragmentation"], 30)
        self.assertEqual(len(result["comparisons"]), 3)

    def test_rejects_non_positive_memory_sizes(self):
        with self.assertRaisesRegex(ValueError, "at least 1"):
            allocate_memory({"blocks": [0], "requests": [1]})

    def test_banker_finds_safe_sequence_for_classic_sample(self):
        result = check_deadlock(
            {
                "allocation": [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]],
                "maximum": [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]],
                "available": [3, 3, 2],
            }
        )
        self.assertTrue(result["safe"])
        self.assertEqual(result["sequence"], ["P1", "P3", "P4", "P0", "P2"])
        self.assertEqual(len(result["need"]), 5)

    def test_banker_explains_unsafe_state_and_bad_claim(self):
        unsafe = check_deadlock(
            {
                "allocation": [[1, 0], [0, 1]],
                "maximum": [[2, 0], [0, 2]],
                "available": [0, 0],
            }
        )
        self.assertFalse(unsafe["safe"])
        self.assertEqual(unsafe["blocked"], ["P0", "P1"])
        with self.assertRaisesRegex(ValueError, "below its allocation"):
            check_deadlock(
                {
                    "allocation": [[2]],
                    "maximum": [[1]],
                    "available": [0],
                }
            )


if __name__ == "__main__":
    unittest.main()
