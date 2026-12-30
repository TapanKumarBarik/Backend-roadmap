import importlib
import os
import unittest

decide = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).decide


class ExperimentChecks(unittest.TestCase):
    def setUp(self):
        self.good = {"srm_ok": True, "invariants_ok": True,
                     "lower_effect": 0.03, "minimum_effect": 0.02,
                     "guardrails_ok": True, "segments_ok": True,
                     "expected_loss": 0.01, "maximum_loss": 0.02,
                     "owner_signed": True}

    def test_all_gates(self):
        self.assertEqual(decide(self.good), (True, 6))
        mutations = [("srm_ok", False, 1), ("lower_effect", 0.01, 2),
                     ("guardrails_ok", False, 3), ("segments_ok", False, 4),
                     ("expected_loss", 0.03, 5), ("owner_signed", False, 6)]
        for field, value, gate in mutations:
            with self.subTest(field=field):
                self.assertEqual(decide({**self.good, field: value}), (False, gate))

    def test_integrity_stops_even_with_large_effect(self):
        self.assertEqual(decide({**self.good, "srm_ok": False, "lower_effect": 0.50}), (False, 1))


if __name__ == "__main__":
    unittest.main()
