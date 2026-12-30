import importlib
import os
import unittest

evaluate = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).evaluate


class BanditChecks(unittest.TestCase):
    def setUp(self):
        self.logs = [
            {"context": "a", "action": "email", "propensity": 0.5, "reward": 1.0,
             "logging_probabilities": {"email": 0.5, "push": 0.5}},
            {"context": "a", "action": "push", "propensity": 0.5, "reward": 0.0,
             "logging_probabilities": {"email": 0.5, "push": 0.5}},
            {"context": "b", "action": "email", "propensity": 1.0, "reward": 0.0,
             "logging_probabilities": {"email": 1.0, "push": 0.0}},
        ]

    def test_supported_policy(self):
        estimate, overlap = evaluate(self.logs, {"a": "email", "b": "email"})
        self.assertAlmostEqual(estimate, 2 / 3)
        self.assertEqual(overlap, 1.0)

    def test_unsupported_policy_and_bad_log(self):
        self.assertEqual(evaluate(self.logs, {"a": "push", "b": "push"}), (None, 2 / 3))
        bad = [dict(row) for row in self.logs]
        bad[0]["propensity"] = 0.8
        with self.assertRaises(ValueError):
            evaluate(bad, {"a": "email", "b": "email"})
        bad[0]["logging_probabilities"] = {"email": 0.5, "push": 0.2}
        bad[0]["propensity"] = 0.5
        with self.assertRaises(ValueError):
            evaluate(bad, {"a": "email", "b": "email"})


if __name__ == "__main__":
    unittest.main()
