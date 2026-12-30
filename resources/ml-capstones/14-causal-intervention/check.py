import importlib
import os
import unittest

estimate = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).difference_in_differences


class CausalChecks(unittest.TestCase):
    def test_two_changes(self):
        rows = [
            {"group": "treated", "period": "pre", "outcome": 10},
            {"group": "treated", "period": "pre", "outcome": 12},
            {"group": "treated", "period": "post", "outcome": 16},
            {"group": "control", "period": "pre", "outcome": 8},
            {"group": "control", "period": "post", "outcome": 10},
        ]
        value, means = estimate(rows)
        self.assertAlmostEqual(value, 3.0)
        self.assertEqual(means[("treated", "pre")], 11.0)

    def test_missing_cell(self):
        with self.assertRaises(ValueError):
            estimate([{"group": "treated", "period": "pre", "outcome": 1}])


if __name__ == "__main__":
    unittest.main()
