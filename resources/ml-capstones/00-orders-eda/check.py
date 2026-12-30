import importlib
import os
import unittest

clean_orders = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).clean_orders


class OrdersChecks(unittest.TestCase):
    def test_deduplication_and_quality(self):
        rows = [
            {"order_id": 1, "customer_id": "a", "amount": 12, "ordered_at": 1},
            {"order_id": 1, "customer_id": "a", "amount": 99, "ordered_at": 2},
            {"order_id": 2, "customer_id": None, "amount": 4, "ordered_at": 2},
            {"order_id": 3, "customer_id": "b", "amount": -1, "ordered_at": 2},
            {"order_id": 4, "customer_id": "b", "amount": 8, "ordered_at": 3},
        ]
        original = [dict(row) for row in rows]
        clean, report = clean_orders(rows)
        self.assertEqual([row["order_id"] for row in clean], [1, 4])
        self.assertEqual(report, {"duplicates": 1, "invalid": 2, "kept": 2, "total_amount": 20})
        self.assertEqual(rows, original)


if __name__ == "__main__":
    unittest.main()
