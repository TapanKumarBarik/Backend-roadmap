import importlib
import os
import unittest

task = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter"))


class SegmentationChecks(unittest.TestCase):
    def test_adjusted_rand(self):
        self.assertAlmostEqual(task.adjusted_rand([0, 0, 1, 1], [9, 9, 7, 7]), 1.0)
        self.assertAlmostEqual(task.adjusted_rand([0, 0, 1, 1], [0, 1, 0, 1]), -0.5)
        self.assertAlmostEqual(task.adjusted_rand([0, 0, 0], [1, 1, 1]), 1.0)

    def test_alert_budget(self):
        scores = [0.1, 0.8, 0.5, 0.9]
        truth = [False, True, True, False]
        self.assertEqual(task.alert_counts(scores, truth, 0.5), (3, 2))
        self.assertEqual(task.alert_counts(scores, truth, 0.9), (1, 0))


if __name__ == "__main__":
    unittest.main()
