import importlib
import os
import unittest

evaluate = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).evaluate


class BaselineChecks(unittest.TestCase):
    def test_cost_changes_with_threshold(self):
        labels = [1, 0, 1, 0]
        probabilities = [0.9, 0.6, 0.4, 0.1]
        self.assertEqual(evaluate(labels, probabilities, 0.5, 2, 5),
                         {"tp": 1, "fp": 1, "tn": 1, "fn": 1, "total_cost": 7})
        self.assertEqual(evaluate(labels, probabilities, 0.4, 2, 5)["total_cost"], 2)

    def test_reject_bad_inputs(self):
        with self.assertRaises(ValueError):
            evaluate([1], [], 0.5, 1, 1)
        with self.assertRaises(ValueError):
            evaluate([1], [1.1], 0.5, 1, 1)


if __name__ == "__main__":
    unittest.main()
