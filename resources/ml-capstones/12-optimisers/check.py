import importlib
import os
import unittest

run_optimizer = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).run_optimizer


class OptimiserChecks(unittest.TestCase):
    def test_same_objective_and_budget(self):
        self.assertEqual(run_optimizer(0.0, 0.25, 0.0, 2), [9.0, 2.25, 0.5625])
        losses = run_optimizer(0.0, 0.25, 0.5, 2)
        self.assertEqual(len(losses), 3)
        self.assertAlmostEqual(losses[-1], 0.0)

    def test_zero_and_invalid_steps(self):
        self.assertEqual(run_optimizer(0.0, 0.1, 0.0, 0), [9.0])
        with self.assertRaises(ValueError):
            run_optimizer(0.0, 0.1, 0.0, -1)


if __name__ == "__main__":
    unittest.main()
