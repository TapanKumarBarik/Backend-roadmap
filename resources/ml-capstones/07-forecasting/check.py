import importlib
import os
import unittest

backtest = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).backtest


class ForecastingChecks(unittest.TestCase):
    def test_rolling_origins_and_multi_step(self):
        data = [10, 20, 11, 21, 12, 22, 13, 23]
        self.assertEqual(backtest(data, [4, 6], 2, 2), [
            (4, [12, 22], [11, 21]),
            (6, [13, 23], [12, 22]),
        ])
        self.assertEqual(backtest(data, [4], 2, 3), [
            (4, [12, 22, 13], [11, 21, 11]),
        ])

    def test_invalid_origins(self):
        with self.assertRaises(ValueError):
            backtest([1, 2, 3], [1], 2, 1)
        with self.assertRaises(ValueError):
            backtest([1, 2, 3], [2], 2, 2)


if __name__ == "__main__":
    unittest.main()
