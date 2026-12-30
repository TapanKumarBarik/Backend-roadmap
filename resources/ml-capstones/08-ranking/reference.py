from math import log2


def evaluate(eligible, retrieved, ranked, relevant, k):
    if k < 1:
        raise ValueError("k must be positive")
    allowed = set(eligible)
    wanted = set(relevant) & allowed

    def unique_allowed(items):
        seen = set()
        output = []
        for item in items:
            if item in allowed and item not in seen:
                output.append(item)
                seen.add(item)
        return output

    if not wanted:
        return 0.0, 0.0
    candidates = set(unique_allowed(retrieved))
    recall = len(wanted & candidates) / len(wanted)
    dcg = sum(1 / log2(rank + 2) for rank, item in enumerate(
        [item for item in unique_allowed(ranked) if item in candidates][:k]) if item in wanted)
    ideal = sum(1 / log2(rank + 2) for rank in range(min(k, len(wanted))))
    return recall, dcg / ideal
