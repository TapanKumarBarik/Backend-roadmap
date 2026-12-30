import importlib
import os
import unittest

ModelRouter = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).ModelRouter


class ServingChecks(unittest.TestCase):
    def test_shadow_failure_and_rollback(self):
        def broken(_features):
            raise RuntimeError("shadow is unavailable")

        router = ModelRouter({"v1": lambda f: f["x"] + 1,
                              "v2": lambda f: f["x"] + 2,
                              "shadow": broken}, "v1")
        self.assertEqual(router.predict({"x": 3}, "shadow"), {"version": "v1", "score": 4})
        router.activate("v2")
        self.assertEqual(router.predict({"x": 3}), {"version": "v2", "score": 5})
        router.rollback()
        self.assertEqual(router.predict({"x": 3}), {"version": "v1", "score": 4})

    def test_unknown_model(self):
        with self.assertRaises(ValueError):
            ModelRouter({}, "missing")


if __name__ == "__main__":
    unittest.main()
