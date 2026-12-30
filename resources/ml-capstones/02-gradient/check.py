import importlib
import os
import unittest

step = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).step


class GradientChecks(unittest.TestCase):
    def test_one_step_and_loss(self):
        weight, before, after = step(0.0, [1.0, 2.0], [2.0, 4.0], 0.1)
        self.assertAlmostEqual(weight, 1.0)
        self.assertAlmostEqual(before, 10.0)
        self.assertAlmostEqual(after, 2.5)

    def test_invalid_dataset(self):
        with self.assertRaises(ValueError):
            step(0.0, [], [], 0.1)
        with self.assertRaises(ValueError):
            step(0.0, [1], [1, 2], 0.1)


if __name__ == "__main__":
    unittest.main()
