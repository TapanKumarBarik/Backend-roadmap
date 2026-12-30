import importlib
import os
import unittest

choose_threshold = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).choose_threshold


class CreditChecks(unittest.TestCase):
    def test_cost_and_tie_break(self):
        labels = [1, 0, 1, 0]
        scores = [0.9, 0.6, 0.4, 0.1]
        self.assertEqual(choose_threshold(labels, scores, [0.4, 0.5, 0.8], 2, 5), (0.4, 2))
        self.assertEqual(choose_threshold(labels, scores, [0.5, 0.6], 1, 1), (0.6, 2))

    def test_invalid_inputs(self):
        with self.assertRaises(ValueError):
            choose_threshold([1], [], [0.5], 1, 1)
        with self.assertRaises(ValueError):
            choose_threshold([1], [0.5], [], 1, 1)


if __name__ == "__main__":
    unittest.main()
