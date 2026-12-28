"""Reproduce the five-token examples with Python 3.9+."""
import math

WORDS = ("door", "box", "gate", "book", "hatch")
LOGITS = tuple(math.log(n) for n in (8, 4, 2, 1, 1))


def choose(u, temperature=1, k=5, p=1, reverse=False, logits=LOGITS):
    """Return the chosen token and the final probabilities in rank order.

    The caller supplies a uniform draw u in [0, 1). Ties keep vocabulary order.
    Temperature zero explicitly means greedy in this teaching example.
    """
    if not (0 <= u < 1 and 0 < p <= 1 and isinstance(k, int)
            and 1 <= k <= len(WORDS) and math.isfinite(temperature)
            and temperature >= 0):
        raise ValueError("Check draw, temperature, k and p")
    if len(logits) != len(WORDS) or not all(map(math.isfinite, logits)):
        raise ValueError("Supply five finite logits")
    ranked = sorted(zip(WORDS, logits), key=lambda item: -item[1])
    best, maximum = ranked[0]
    if temperature == 0:
        return best, {best: 1.0}
    # The common shift keeps every exponential at or below one.
    pool = [(word, math.exp((score-maximum)/temperature))
            for word, score in ranked]
    if not reverse:
        pool = pool[:k]
    cutoff = p * math.fsum(w for _, w in pool)
    kept = []
    mass = 0
    for item in pool:
        kept.append(item)
        mass += item[1]
        if mass >= cutoff or math.isclose(mass, cutoff, rel_tol=1e-14):
            break
    kept = kept[:k]
    total = math.fsum(w for _, w in kept)
    probs = {word: w/total for word, w in kept}
    running = 0
    for word, share in probs.items():
        running += share
        if u < running and not math.isclose(u, running, rel_tol=1e-14):
            return word, probs
    return kept[-1][0], probs  # floating point roundoff at the right edge


if __name__ == "__main__":
    for settings, expected in [
        ({}, "box"), (dict(k=3), "box"), (dict(p=.8), "box"),
        (dict(k=3, p=.8), "door"), (dict(k=3, p=.8, reverse=True), "box"),
        (dict(temperature=.5), "door"), (dict(temperature=2), "gate"),
        (dict(temperature=0), "door"),
    ]:
        word, probs = choose(.63, **settings)
        assert word == expected and math.isclose(sum(probs.values()), 1)
        print(settings, word, {k: round(v, 4) for k,v in probs.items()})
    assert choose(.50)[0] == "box"
    assert choose(.82)[0] == "gate"
    assert choose(.82, k=2)[0] == "box"
    assert choose(.99, p=.75)[0] == "box"
    assert choose(.1, logits=(1, 4, 3, 2, 0))[0] == "box"
