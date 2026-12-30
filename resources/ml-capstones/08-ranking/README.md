# Ranking: retrieval recall and final quality

Implement `evaluate(eligible, retrieved, ranked, relevant, k)`. All arguments except `k` are sequences of item IDs. Filter `retrieved` to eligible IDs and `ranked` to retrieved eligible IDs, preserving order and ignoring duplicates. A ranked item absent from retrieval cannot be shown. Return `(recall, ndcg)` where recall is the fraction of eligible relevant items in retrieval, and normalized discounted cumulative gain (NDCG) measures the top `k` of the final ranking with binary relevance and log base 2 discounts. When there are no eligible relevant items, return `(0.0, 0.0)`.

Run `python check.py`. In the capstone, use a time split, report the popularity baseline on the same candidates, and explain how candidate misses limit final ranking.
