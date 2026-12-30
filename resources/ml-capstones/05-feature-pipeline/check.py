import importlib
import os
import unittest

point_in_time = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).point_in_time


class FeaturePipelineChecks(unittest.TestCase):
    def test_availability_and_event_time(self):
        events = [
            {"entity": "a", "event_time": 1, "available_at": 1, "value": 10},
            {"entity": "a", "event_time": 3, "available_at": 7, "value": 30},
            {"entity": "a", "event_time": 4, "available_at": 4, "value": 40},
            {"entity": "a", "event_time": 4, "available_at": 5, "value": 45},
            {"entity": "a", "event_time": 9, "available_at": 9, "value": 90},
        ]
        requests = [{"entity": "a", "as_of": t} for t in (2, 4, 5, 7, 10)]
        requests.append({"entity": "b", "as_of": 10})
        self.assertEqual(point_in_time(events, requests), [10, 40, 45, 45, 90, None])

    def test_no_future_leakage_or_input_mutation(self):
        events = [{"entity": "x", "event_time": 4, "available_at": 8, "value": 1}]
        snapshot = [dict(row) for row in events]
        self.assertEqual(point_in_time(events, [{"entity": "x", "as_of": 5}]), [None])
        self.assertEqual(events, snapshot)


if __name__ == "__main__":
    unittest.main()
