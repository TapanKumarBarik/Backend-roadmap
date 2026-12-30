import importlib
import os
import unittest

evaluate = importlib.import_module(os.getenv("ML_CAPSTONE_IMPL", "starter")).evaluate


class RankingChecks(unittest.TestCase):
    def test_candidate_miss_limits_ranking(self):
        recall, ndcg = evaluate(["a", "b", "c"], ["a", "b"], ["b", "a"], ["a", "c"], 2)
        self.assertAlmostEqual(recall, 0.5)
        self.assertAlmostEqual(ndcg, (1 / 1.5849625007211563) / (1 + 1 / 1.5849625007211563))

    def test_eligibility_and_empty_relevance(self):
        self.assertEqual(evaluate(["a"], ["x", "a", "a"], ["x", "a"], ["a", "x"], 1), (1.0, 1.0))
        self.assertEqual(evaluate(["a"], ["a"], ["a"], ["x"], 1), (0.0, 0.0))
        self.assertEqual(evaluate(["a", "b"], ["b"], ["a", "b"], ["a"], 1), (0.0, 0.0))


if __name__ == "__main__":
    unittest.main()
