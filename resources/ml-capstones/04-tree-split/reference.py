def gini(labels):
    if not labels:
        return 0.0
    return 1 - sum((labels.count(value) / len(labels)) ** 2 for value in set(labels))


def best_split(rows):
    values = sorted({feature for feature, _ in rows})
    if len(values) < 2:
        raise ValueError("At least two distinct feature values are needed")
    candidates = [(left + right) / 2 for left, right in zip(values, values[1:])]
    results = []
    for threshold in candidates:
        left = [label for feature, label in rows if feature <= threshold]
        right = [label for feature, label in rows if feature > threshold]
        impurity = (len(left) * gini(left) + len(right) * gini(right)) / len(rows)
        results.append((impurity, threshold))
    impurity, threshold = min(results)
    return threshold, impurity
