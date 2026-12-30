def choose_threshold(labels, probabilities, candidates, false_positive_cost, false_negative_cost):
    if len(labels) != len(probabilities) or not candidates:
        raise ValueError("Invalid validation arrays or candidates")
    if any(label not in (0, 1) for label in labels) or any(not 0 <= score <= 1 for score in probabilities):
        raise ValueError("Invalid labels or scores")
    if any(not 0 <= threshold <= 1 for threshold in candidates):
        raise ValueError("Thresholds must be probabilities")
    results = []
    for threshold in candidates:
        cost = sum((false_positive_cost if label == 0 else false_negative_cost)
                   for label, score in zip(labels, probabilities)
                   if int(score >= threshold) != label)
        results.append((cost, -threshold, threshold))
    cost, _, threshold = min(results)
    return threshold, cost
