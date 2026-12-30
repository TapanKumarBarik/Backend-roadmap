# Segmentation: stability and alert budget

Implement `adjusted_rand(labels_a, labels_b)`, the adjusted Rand index between two clusterings of the same rows. Cluster names may differ, and all partitions of identical membership should score 1. Implement `alert_counts(scores, known_anomalies, threshold)`, returning `(alerts, recovered)` for scores at least the threshold. A known anomaly is a Boolean in the parallel list.

Run `python check.py`. Report stability on several resamples and a threshold comparison on a validation stream in the full capstone. Choose the threshold before looking at the final stream.
