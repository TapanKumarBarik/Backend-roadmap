"""FlashAttention teaching reference. Run python flashattention.py (Python 3.9+).
Scalar value coordinate, pre-scaled scores, no dropout. Standard library only.
This checks the mathematics on CPU. It is not a GPU kernel or a speed benchmark.
"""
from math import exp, fsum, isclose, log
from random import Random

S = [0.0, log(2), log(4), 0.0]
V = [2., 5., 8., 4.]


def full(scores, values):
    m = max(scores)
    weights = [exp(s - m) for s in scores]
    mass = fsum(weights)
    p = [w / mass for w in weights]
    return fsum(x * v for x, v in zip(p, values)), p


def tiled(scores, values, width, allowed=None, trace=False):
    """Merge one query row using bounded working storage."""
    if len(scores) != len(values) or width < 1:
        raise ValueError("Check width and input lengths")
    if allowed is not None and len(allowed) != len(scores):
        raise ValueError("Mask length must match scores")
    m, mass, numerator = float("-inf"), 0., 0.
    for start in range(0, len(scores), width):
        ids = [i for i in range(start, min(start+width, len(scores)))
               if allowed is None or allowed[i]]
        if not ids:
            continue
        new_m = max(m, max(scores[i] for i in ids))
        scale = exp(m-new_m)
        mass *= scale
        numerator *= scale
        for i in ids:
            w = exp(scores[i]-new_m)
            mass += w
            numerator += w * values[i]
        m = new_m
        if trace:
            print(f"max={m:.5f} scale={scale:.5f} mass={mass:.5f} "
                  f"numerator={numerator:.5f} output={numerator/mass:.5f}")
    if not mass:
        raise ValueError("This reference requires at least one valid key")
    return numerator/mass, m, mass


def backward(scores, values, saved):
    """dO = 1. Reconstruct each probability from the saved row statistics."""
    output, maximum, mass = saved
    for s, v in zip(scores, values):
        p = exp(s-maximum) / mass
        yield p*(v-output), p  # dS and dV


def tests():
    saved = tiled(S, V, 2, trace=True)
    assert isclose(saved[0], 6)
    assert isclose((full(S[:2], V[:2])[0] + full(S[2:], V[2:])[0]) / 2, 5.6)
    grad = list(backward(S, V, saved))
    print("Score gradients", [a for a, _ in grad])
    assert abs(fsum(a for a, _ in grad)) < 1e-12
    for i, (ds, dv) in enumerate(grad):
        for axis, target in enumerate((ds, dv)):
            def at(delta):
                arrays = [S.copy(), V.copy()]
                arrays[axis][i] += delta
                return full(*arrays)[0]
            h = 1e-5
            assert abs((at(h)-at(-h))/(2*h)-target) < 1e-8
    rng = Random(21)
    count = 0
    for n in (1, 2, 4, 7, 13, 31):
        for _ in range(20):
            s = [rng.uniform(-80, 80)+1000 for i in range(n)]
            v = [rng.uniform(-10, 10) for i in range(n)]
            for mask in ([True]*n, [i <= n//2 for i in range(n)],
                         [i >= n//2 for i in range(n)]):
                reference = full([x for x, ok in zip(s, mask) if ok],
                                 [x for x, ok in zip(v, mask) if ok])[0]
                for width in (1, 2, 3, 8, 32):
                    assert isclose(tiled(s, v, width, mask)[0], reference,
                                   abs_tol=1e-11, rel_tol=1e-11)
                    count += 1
    try:
        tiled(S, V, 2, [False]*4)
    except ValueError:
        pass
    else:
        raise AssertionError('Empty rows need an explicit policy')
    print(count, "tiled comparisons passed. All eight derivatives agree.")


if __name__ == "__main__":
    tests()
