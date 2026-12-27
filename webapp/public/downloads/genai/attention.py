"""Attention Is All You Need | BackendRoadmap workshop 01.

Run: python attention.py
Requires Python 3.9+ and no extra packages. All projections are hand chosen.
The simplified single-head decoder below has fixed input positions and no
training, dropout or vocabulary head. The fourth coordinate encodes position.
"""
from math import exp, sqrt, isclose


def softmax(scores):
    """A completely hidden row has no probability distribution."""
    peak = max(scores, default=float('-inf'))
    if peak == float('-inf'):
        raise ValueError('At least one key must be visible')
    terms = [exp(score - peak) for score in scores]
    total = sum(terms)
    return [t / total for t in terms]


def project(row, matrix):
    """Row by matrix. The j-th output is a dot product with column j."""
    assert len(row) == len(matrix)
    return [sum(x * w for x, w in zip(row, col)) for col in zip(*matrix)]


def attend(q, keys, values, visible=None):
    assert len(keys) == len(values)
    if visible is None:
        visible = [True] * len(keys)
    assert len(visible) == len(keys)
    scores = []
    for k, allowed in zip(keys, visible):
        assert len(k) == len(q)
        dot = sum(a * b for a, b in zip(q, k))
        scores.append(dot / sqrt(len(q)) if allowed else float('-inf'))
    weights = softmax(scores)
    return weights, project(weights, values)


def river(key=2, value=10):
    """Trace the first output feature of bank, as in the video."""
    q = [2, 0, 0, 0]
    keys = [[0, 1, 0, 0], [key, 0, 0, 0], [1, 0, 1, 0]]
    return attend(q, keys, [[0], [value], [0]])


# Width 4, one head. One token per row. The target inputs are shifted right.
X = [[1, 0, 0, 0], [0, 1, 0, .25], [0, 0, 1, .5]]  # START, la, rive
WQ = [[1,0,0,0], [0,1,0,0], [0,0,1,0], [1,0,0,1]]
WK = [[0,1,0,0], [1,0,1,0], [0,1,1,0], [0,0,0,1]]
WV = [[1,0,1,0], [0,2,0,1], [1,1,0,0], [0,0,1,1]]
WO = [[1,0,0,1], [0,1,0,0], [1,0,1,0], [0,0,0,1]]


def attention_block(x, q, keys, values, visible=None):
    """One post-norm self-attention sublayer with unit gain and zero offset."""
    _, context = attend(q, keys, values, visible)
    row = [a + b for a, b in zip(x, project(context, WO))]
    mean = sum(row) / len(row)
    var = sum((v - mean)**2 for v in row) / len(row)
    return [(v - mean) / sqrt(var + 1e-5) for v in row]


def full(rows, causal=True):
    """Calculate all positions at once, masking future keys before softmax."""
    keys = [project(x, WK) for x in rows]
    values = [project(x, WV) for x in rows]
    return [attention_block(x, project(x, WQ), keys, values,
                            [not causal or j <= i for j in range(len(rows))])
            for i, x in enumerate(rows)]


def cached(rows):
    """Append one K,V pair per token. Only the newest query is needed."""
    keys, values, outputs = [], [], []
    for x in rows:
        keys.append(project(x, WK))
        values.append(project(x, WV))
        outputs.append(attention_block(x, project(x, WQ), keys, values))
    return outputs


def gap(a, b):
    return max(abs(x-y) for x, y in zip(a, b))


if __name__ == '__main__':
    weights, output = river()
    print('the / river / bank:', [round(w, 6) for w in weights])
    print('River contribution:', round(output[0], 6))
    assert isclose(sum(weights), 1)
    assert isclose(river(value=5)[1][0], output[0]/2)
    assert river(value=5)[0] == weights
    assert isclose(river(key=1)[0][1], river(key=1)[0][2])
    assert softmax([1000, 1000]) == [.5, .5]
    try:
        softmax([float('-inf')])
    except ValueError:
        pass
    else:
        raise AssertionError('Reject rows with no visible keys')

    # The middle output predicts rive. A later input must not affect it.
    changed = X[:-1] + [[3, 2, -2, .5]]
    for mask in [True, False]:
        delta = gap(full(X, mask)[1], full(changed, mask)[1])
        print('Earlier-row change, causal =', mask, round(delta, 6))
        assert (delta < 1e-10) == mask

    results = cached(X)
    for n, output in enumerate(results, start=1):
        assert gap(output, full(X[:n])[-1]) < 1e-10
        assert gap(output, full(X)[n-1]) < 1e-10
    print('Final row:', [round(y, 6) for y in results[-1]])
    print('Cache matches all', len(results), 'prefixes.')
