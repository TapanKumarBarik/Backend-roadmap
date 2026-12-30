# Baseline: evaluate a decision threshold

Implement `evaluate(labels, probabilities, threshold, false_positive_cost, false_negative_cost)`. Predict 1 when a probability is at least the threshold. Return counts `tp`, `fp`, `tn`, `fn` and `total_cost` in a dictionary. Reject unequal input lengths and scores outside `[0, 1]`. Compute cost as `fp * false_positive_cost + fn * false_negative_cost`.

Run `python check.py`. In the full capstone, choose a baseline and threshold on validation data, then report once on the untouched test set. Explain the costs you assumed.
