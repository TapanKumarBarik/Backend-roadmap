"""One causal attention head. Run with Python 3. No third-party dependencies."""
from math import exp, sqrt, isclose

def mix(query, keys, values):
    # The input already contains exactly the visible prefix.
    scores = [sum(q*k for q,k in zip(query, key))/sqrt(len(query)) for key in keys]
    high = max(scores)
    unscaled = [exp(s-high) for s in scores]
    denominator = sum(unscaled)
    weights = [s/denominator for s in unscaled]
    output = [sum(w*x for w,x in zip(weights,col)) for col in zip(*values)]
    return weights, output

def step(q, k, v, n, K, V):
    if not 0 <= n < min(len(K), len(V)):
        raise ValueError("Cache capacity exceeded")
    K[n], V[n] = k, v
    n += 1
    weights, output = mix(q,K[:n],V[:n])
    return weights, output, n

def row(first):
    return [first,0,0,0]

if __name__ == '__main__':
    tokens = ['The', 'train', 'leaves', 'at']
    queries = [row(x) for x in (1,2,1,2)]
    keys = [row(x) for x in (0,1,2,0)]
    values = [row(x) for x in (0,10,20,0)]
    K, V = [None]*5, [None]*5
    n = 0
    for i,token in enumerate(tokens):
        ref_w, ref_y = mix(queries[i], keys[:i+1], values[:i+1])
        w, y, n = step(queries[i],keys[i],values[i],n,K,V)
        assert all(isclose(x,z) for x,z in zip(w+y,ref_w+ref_y))
        print(token, 'stored positions', n, 'first output coordinate',round(y[0],4))
    print('Weights', [round(x,5) for x in w])
    assert round(y[0],2)==14.45
    V[1] = row(20)
    new_w, new_y = mix(queries[-1],K[:n],V[:n])
    assert w==new_w and round(new_y[0],2)==16.70
    print('Value edit, same weights, output %.2f' % new_y[0])
    K[1] = row(3)
    other_w, other_y = mix(queries[-1],K[:n],V[:n])
    assert other_w!=new_w
    print('Key edit, new weights', [round(x,5) for x in other_w])
    print('Key edit, new output %.2f' % other_y[0])

    # Append two tokens after four existing positions. Use absolute key indices.
    for i in range(2):
        visible = [j for j in range(n + 2) if j <= n + i]
        assert len(visible) == 5 + i
        print("New query", i + 1, "reads positions", visible)

    token_bytes = 2 * 32 * 8 * 128 * 2
    slots = (6 * 2**30) // token_bytes
    assert token_bytes == 131072 and slots == 49152
    print("Requests before and after reserving replies:", slots // 8192, slots // (8192 + 2048))
    assert slots // (8192 + 2048) == 4
