def evaluate(logs, target_policy):
    if not logs:
        raise ValueError("At least one logged decision is required")
    weighted = 0.0
    supported = 0
    for row in logs:
        probabilities = row["logging_probabilities"]
        if any(value < 0 for value in probabilities.values()) or abs(sum(probabilities.values()) - 1) > 1e-12:
            raise ValueError("Logging probabilities must form a distribution")
        probability = probabilities.get(row["action"], 0.0)
        if probability <= 0 or abs(row["propensity"] - probability) > 1e-12:
            raise ValueError("Recorded propensity must match the actual logger")
        target = target_policy[row["context"]]
        if row["logging_probabilities"].get(target, 0.0) > 0:
            supported += 1
        if target == row["action"]:
            weighted += row["reward"] / probability
    overlap = supported / len(logs)
    return (weighted / len(logs) if supported == len(logs) else None), overlap
