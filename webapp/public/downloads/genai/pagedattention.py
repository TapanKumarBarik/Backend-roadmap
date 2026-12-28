"""PagedAttention and vLLM. CPU teaching model, no packages needed.
Run python pagedattention.py with Python 3.9 or newer. No inference server is started.
"""
from math import exp, fsum, isclose
from random import Random


def slot(table, width, position):
    if width <= 0 or position < 0 or position >= width * len(table):
        raise ValueError("Position outside the allocated table")
    logical, offset = divmod(position, width)
    return table[logical] * width + offset


def write_pool(table, width, items):
    assert len(set(table)) == len(table)
    pool = [(0., 100.)] * (width * (max(table)+1))
    for i, item in enumerate(items):
        pool[slot(table, width, i)] = item
    return pool


def attention(query, records):
    # One scalar key and value per token, width one.
    scores = [query * key for key, value in records]
    maximum = max(scores)
    weights = [exp(s-maximum) for s in scores]
    return fsum(w * v for w, (_, v) in zip(weights, records)) / fsum(weights)


def mapped(query, table, width, pool, valid):
    if not 0 < valid <= len(table) * width:
        raise ValueError("Expected a nonempty length within the mapped capacity")
    # Read scores and values directly via the table. No contiguous history copy.
    def read(i):
        return pool[slot(table, width, i)]
    maximum = max(query*read(i)[0] for i in range(valid))
    numerator = mass = 0.
    for i in range(valid):
        key, value = read(i)
        w = exp(query*key-maximum)
        mass += w
        numerator += w * value
    return numerator / mass


def fork_test():
    # Two candidate answers share their first six positions.
    pool = {5: [0, 1, 2, 3], 1: [4, 5, None, None]}
    direct, transfer = [5, 1], [5, 1]
    pool[7] = pool[1].copy()
    direct[-1] = 7
    pool[direct[-1]][2] = "D"
    pool[transfer[-1]][2] = "T"
    assert pool[direct[0]] is pool[transfer[0]]
    assert pool[direct[1]][2] == "D" and pool[transfer[1]][2] == "T"


if __name__ == "__main__":
    demo = [5, 1, 7]
    assert slot(demo, 4, 9) == 29 and slot([0, 2], 4, 5) == 9
    records = [(0, i) for i in range(1, 11)]
    pool = write_pool(demo, 4, records)
    correct = mapped(1, demo, 4, pool, 10)
    broken = mapped(1, demo, 4, pool, 12)
    print("Valid length", correct, "including stale tail", broken)
    assert correct == 5.5 and broken == 21.25
    fork_test()
    rng = Random(23)
    tests = 0
    for width in (1, 2, 4, 8, 16):
        for n in range(1, 66):
            data = [(rng.uniform(-5, 5), rng.uniform(-10, 10)) for _ in range(n)]
            q = rng.uniform(-3, 3)
            ref = attention(q, data)
            for _ in range(8):
                table = rng.sample(range(80), (n+width-1)//width)
                pool = write_pool(table, width, data)
                assert isclose(mapped(q, table, width, pool, n), ref, abs_tol=1e-11)
                tests += 1
    print(tests, "randomized placements passed. Fork and boundary checks passed.")
