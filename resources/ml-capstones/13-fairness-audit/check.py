import importlib
import os
import unittest

audit = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).audit


class FairnessChecks(unittest.TestCase):
    def setUp(self):
        self.rows = [
            {"group": "A", "label": 1, "prediction": 1, "score": 0.8, "recourse_feasible": False},
            {"group": "A", "label": 0, "prediction": 0, "score": 0.2, "recourse_feasible": True},
            {"group": "B", "label": 1, "prediction": 1, "score": 0.8, "recourse_feasible": False},
            {"group": "B", "label": 0, "prediction": 0, "score": 0.2, "recourse_feasible": True},
        ]
        self.limits = {"max_tpr_gap": 0.1, "max_fpr_gap": 0.1,
                       "max_calibration_gap": 0.1, "min_recourse_share": 1.0}

    def test_all_gates(self):
        self.assertEqual(audit(self.rows, self.limits), {
            "tpr_gap": 0.0, "fpr_gap": 0.0, "calibration_gap": 0.0,
            "recourse_share": 1.0, "verdict": "go"})
        changed = [dict(row) for row in self.rows]
        changed[2]["prediction"] = 0
        changed[2]["recourse_feasible"] = True
        self.assertEqual(audit(changed, self.limits)["verdict"], "no-go")

    def test_undefined_rate_is_not_approved(self):
        with self.assertRaises(ValueError):
            audit(self.rows[:2] + self.rows[3:], self.limits)

    def test_each_reported_gate(self):
        mutations = ((2, "prediction", 0, "tpr_gap"),
                     (3, "prediction", 1, "fpr_gap"),
                     (2, "score", 0.0, "calibration_gap"),
                     (1, "recourse_feasible", False, "recourse_share"))
        for index, field, value, metric in mutations:
            with self.subTest(metric=metric):
                changed = [dict(row) for row in self.rows]
                changed[index][field] = value
                self.assertEqual(audit(changed, self.limits)["verdict"], "no-go")


if __name__ == "__main__":
    unittest.main()
