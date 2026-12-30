from collections import Counter
from math import comb


def adjusted_rand(labels_a, labels_b):
    if len(labels_a) != len(labels_b):
        raise ValueError("Label sequences must have equal length")
    n = len(labels_a)
    if n < 2:
        return 1.0
    pairs = lambda count: comb(count, 2) if count >= 2 else 0
    joint = Counter(zip(labels_a, labels_b))
    a = Counter(labels_a)
    b = Counter(labels_b)
    same_both = sum(pairs(count) for count in joint.values())
    same_a = sum(pairs(count) for count in a.values())
    same_b = sum(pairs(count) for count in b.values())
    expected = same_a * same_b / comb(n, 2)
    maximum = (same_a + same_b) / 2
    return (same_both - expected) / (maximum - expected) if maximum != expected else 1.0


def alert_counts(scores, known_anomalies, threshold):
    if len(scores) != len(known_anomalies):
        raise ValueError("Parallel arrays must have equal length")
    alerted = [score >= threshold for score in scores]
    return sum(alerted), sum(alert and known for alert, known in zip(alerted, known_anomalies))
