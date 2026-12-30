# Decision tree: find a split by hand and in code

Implement `gini(labels)` and `best_split(rows)`. A row is `(numeric_feature, binary_label)`. Consider only midpoint thresholds between distinct sorted feature values, predicting left when `feature <= threshold`. Choose the split with the lowest sample-weighted child Gini impurity; break ties with the smaller threshold. Return `(threshold, impurity)` and reject fewer than two distinct feature values.

Run `python check.py`. The full capstone compares a boosted model against the earlier churn baseline on the same split and uses validation data for early stopping and threshold choice.
