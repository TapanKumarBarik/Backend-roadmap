import importlib
import os
import unittest

task = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter"))


class TreeChecks(unittest.TestCase):
    def test_impurity_and_split(self):
        self.assertAlmostEqual(task.gini([0, 0, 1, 1]), 0.5)
        self.assertAlmostEqual(task.gini([1, 1]), 0.0)
        self.assertEqual(task.best_split([(1, 0), (2, 0), (8, 1), (10, 1)]), (5.0, 0.0))
        self.assertEqual(task.best_split([(1, 0), (2, 1), (3, 0)]), (1.5, 1 / 3))

    def test_no_split(self):
        with self.assertRaises(ValueError):
            task.best_split([(1, 0), (1, 1)])


if __name__ == "__main__":
    unittest.main()
