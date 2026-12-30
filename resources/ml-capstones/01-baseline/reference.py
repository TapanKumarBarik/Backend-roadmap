def evaluate(labels, probabilities, threshold, false_positive_cost, false_negative_cost):
    if len(labels) != len(probabilities) or not 0 <= threshold <= 1:
        raise ValueError("Invalid inputs")
    if any(label not in (0, 1) for label in labels) or any(not 0 <= score <= 1 for score in probabilities):
        raise ValueError("Invalid label or probability")
    counts = {"tp": 0, "fp": 0, "tn": 0, "fn": 0}
    for label, score in zip(labels, probabilities):
        prediction = int(score >= threshold)
        key = ("t" if prediction == label else "f") + ("p" if prediction else "n")
        counts[key] += 1
    counts["total_cost"] = counts["fp"] * false_positive_cost + counts["fn"] * false_negative_cost
    return counts
