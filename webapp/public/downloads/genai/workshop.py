"""The missing card. Run with Python 3.9 or newer. No packages needed."""
from collections import Counter
from math import hypot, isclose
from unicodedata import normalize


def merge(pieces, rule):
    result = []
    i = 0
    while i < len(pieces):
        if tuple(pieces[i:i + 2]) == rule:
            result.append("".join(rule))
            i += 2
        else:
            result.append(pieces[i])
            i += 1
    return result


def train(corpus, rounds):
    """Learn merges within words. Encounter order breaks ties."""
    data = [(list(word), count) for word, count in corpus.items()]
    rules = []
    for _ in range(rounds):
        pairs = Counter()
        for pieces, count in data:
            for pair in zip(pieces, pieces[1:]):
                pairs[pair] += count
        if not pairs:
            break
        best = max(pairs, key=pairs.get)
        print("Joining", best, "with", pairs[best], "votes")
        data = [(merge(tokens, best), count) for tokens, count in data]
        rules.append(best)
    return rules


rules = train({"bank": 4, "banks": 2, "band": 3}, 4)
vocab = list("bankds") + ["".join(pair) for pair in rules]


def encode(word):
    if not set(word) <= set("bankds"):
        raise ValueError("This letter-only tokenizer has no byte fallback")
    # Replay by priority. The rule book trained here always builds a fresh piece.
    parts = list(word)
    for pair in rules:
        parts = merge(parts, pair)
    return [vocab.index(piece) for piece in parts]


def decode(ids):
    if any(type(i) is not int or not 0 <= i < len(vocab) for i in ids):
        raise ValueError("Unknown token ID")
    return "".join(vocab[i] for i in ids)


def dot(a, b):
    if len(a) != len(b):
        raise ValueError("Widths differ")
    return sum(x * y for x, y in zip(a, b))


def cosine(a, b):
    size = hypot(*a) * hypot(*b)
    if not size:
        raise ValueError("A zero vector has no direction")
    return dot(a, b) / size


def pool(rows, mask):
    if not rows or not rows[0] or any(len(row) != len(rows[0]) for row in rows):
        raise ValueError("Expected a rectangular table")
    if len(rows) != len(mask) or not sum(mask) or any(m not in (0, 1) for m in mask):
        raise ValueError("Expected a mask with at least one valid row")
    return tuple(dot(column, mask) / sum(mask) for column in zip(*rows))


if __name__ == "__main__":
    assert encode("banks") == [8, 5] and encode("bands") == [9, 5]
    for s in ("bank", "band", "banks", "bands", "banana"):
        print(s, encode(s))
        assert decode(encode(s)) == s
    raw = "cafe\u0301"
    assert len(raw.encode()) == 6 and len(normalize("NFC", raw).encode()) == 5
    table = {8: (2, 1, 0), 5: (-1, 0, 1), 9: (0, 1, 2)}
    print("Two rows for banks", [table[t] for t in encode("banks")])
    assert pool([(2, 1), (4, 3), (9, 9)], [1, 1, 0]) == (3, 2)
    q, river, cash = (3, 4), (4, 3), (10, 0)
    for score in (dot, cosine):
        print(score.__name__, "river", score(q, river), "cash desk", score(q, cash))
    assert dot(q, river) < dot(q, cash)
    assert isclose(cosine(q, river), .96) and isclose(cosine(q, cash), .60)

    assert merge(list("aaa"), ("a", "a")) == ["aa", "a"]
    assert encode("banana") == [7, 1, 2, 1]
    assert isclose(.20 * .10 / (.10 * .05), 4)
    assert isclose(2 - .1 * .3, 1.97)
    print("Unmasked mean", pool([(2, 1), (4, 3), (9, 9)], [1, 1, 1]))
    print("Masked mean", pool([(2, 1), (4, 3), (9, 9)], [1, 1, 0]))
    rotated_query = (0, 1)
    assert cosine(rotated_query, (1, 0)) == 0
    assert cosine(rotated_query, (0, 1)) == 1
    for invalid in [lambda: encode("duck"), lambda: decode([-1]),
                    lambda: pool([(1, 2)], [0]), lambda: cosine(q, (0, 0))]:
        try:
            invalid()
        except ValueError:
            continue
        raise AssertionError("Invalid input was accepted")
    print("All checks passed.")
