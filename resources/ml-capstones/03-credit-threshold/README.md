# Credit baseline: choose a threshold on validation data

Implement `choose_threshold(labels, probabilities, candidates, false_positive_cost, false_negative_cost)`. For each candidate, predict positive when score is at least the threshold, compute total decision cost, and return `(threshold, cost)` for the lowest-cost option. Break ties in favor of the higher threshold. Reject mismatched arrays or an empty candidate list.

Run `python check.py`. In the full capstone, fit preprocessing only on training data, choose the threshold on validation data, and use the untouched test set once. Explain which mistakes each cost represents.
