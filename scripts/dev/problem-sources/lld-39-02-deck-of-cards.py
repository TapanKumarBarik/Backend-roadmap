# LLD 39.2 (Deck of cards): an immutable card value object, a Fisher-Yates shuffle with an injected random source, and swappable hand evaluators.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-39-02-deck-of-cards.py
LECTURE = 'lld/39-snake-and-ladder-and-deck-of-cards/02-deck-of-cards/README.md'

PROBLEMS = [
P(
    slug='deck39-card-value', title='Deck of Cards: A Card That Cannot Change', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write an immutable Card value object with checked rank and suit, equality by value, a hash, a text form and a parser.',
    related=[
        {'slug': 'lld-deck-of-cards', 'why': 'The whole deck built from cards like this one.'},
        {'slug': 'lld-money-value-object', 'why': 'Another value object with strict equality rules.'},
    ],
    statement=r'''Write `Card(rank, suit)`, an immutable value object.

- `rank` is one of `"2"` to `"10"`, `"J"`, `"Q"`, `"K"`, `"A"`; `suit` is one of `"S"`, `"H"`, `"D"`, `"C"`. A non-string raises `TypeError`; any other string raises `ValueError`.
- `rank` and `suit` are readable attributes. Setting any attribute (existing or new) raises `AttributeError`.
- Two cards with the same rank and suit are equal and have the same hash, so a `set` holds each card once. A card is never equal to a non-card (comparing returns `False`, it does not raise).
- `str(card)` is the rank followed by the suit: `"10H"`, `"AS"`. `repr(card)` is `Card('10', 'H')`.
- `Card.parse(text)` builds a card from that text (`"10H"` gives rank `"10"`, suit `"H"`; a non-string is a `TypeError`; text that is not a card, including `""`, is a `ValueError`).
- `value(ace_high=True)` returns the number of the rank: `2` to `10` for the number cards, `11`, `12`, `13` for `J`, `Q`, `K`, and for an ace `14` (or `1` when `ace_high` is `False`).

**Example**

```python
c = Card.parse("AS")
c.value(), c.value(ace_high=False)   # (14, 1)
Card("A", "S") == c                  # True
```''',
    starter=r'''class Card:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

c = Card("A", "S")
assert c.rank == "A" and c.suit == "S" and str(c) == "AS" and repr(c) == "Card('A', 'S')"
t = Card("10", "H")
assert str(t) == "10H" and repr(t) == "Card('10', 'H')" and t.rank == "10"
assert Card("A", "S") == c and not (Card("A", "H") == c) and not (Card("K", "S") == c)
assert Card("A", "S") != Card("A", "H") and Card("A", "S") != Card("2", "S")
assert (c == "AS") is False and (c == None) is False and (c != 5) is True and c != ("A", "S")
assert hash(Card("A", "S")) == hash(c)
assert len({Card("A", "S"), Card("A", "S"), Card("A", "H")}) == 2
assert {Card("2", "C"): 1}[Card("2", "C")] == 1
assert len({Card(r, s) for r in ("2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A") for s in "SHDC"}) == 52
assert raises(AttributeError, setattr, c, "rank", "K") and raises(AttributeError, setattr, c, "suit", "H") and raises(AttributeError, setattr, c, "extra", 1)
assert raises(AttributeError, delattr, c, "rank") and raises(AttributeError, setattr, c, "_rank", "K") and raises(AttributeError, setattr, c, "_suit", "H") and raises(AttributeError, delattr, c, "_rank")
assert c.rank == "A" and c.suit == "S"
for r in ("2", "3", "4", "5", "6", "7", "8", "9", "10"):
    assert Card(r, "D").value() == int(r) and Card(r, "D").value(ace_high=False) == int(r), r
assert Card("J", "D").value() == 11 and Card("Q", "D").value() == 12 and Card("K", "D").value() == 13
assert Card("J", "D").value(ace_high=False) == 11 and Card("K", "D").value(ace_high=False) == 13
assert c.value() == 14 and c.value(ace_high=True) == 14 and c.value(ace_high=False) == 1
assert Card.parse("AS") == c and Card.parse("10H") == t and Card.parse("2C") == Card("2", "C") and Card.parse("KD").rank == "K"
assert str(Card.parse("10S")) == "10S" and type(Card.parse("QH")) is Card
for bad in ("", "A", "S", "1S", "11S", "ASS", "as", "AX", "A S", "0H", "10", "H10", " AS", "AS "):
    assert raises(ValueError, Card.parse, bad), bad
for bad in (None, 5, ("A", "S"), b"AS"):
    assert raises(TypeError, Card.parse, bad), bad
for bad in ("1", "11", "a", "X", "", "ace", "0", " 2", "02"):
    assert raises(ValueError, Card, bad, "S"), bad
for bad in ("s", "X", "", "SS", "spades", "1"):
    assert raises(ValueError, Card, "A", bad), bad
for bad in (2, None, 10.0, ["A"], True):
    assert raises(TypeError, Card, bad, "S") and raises(TypeError, Card, "A", bad), bad''',
    solution=r'''RANKS = ("2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A")
SUITS = ("S", "H", "D", "C")
_FACE = {"J": 11, "Q": 12, "K": 13}


class Card:
    __slots__ = ("_rank", "_suit")

    def __init__(self, rank, suit):
        if type(rank) is not str or type(suit) is not str:
            raise TypeError("rank and suit must be strings")
        if rank not in RANKS:
            raise ValueError("unknown rank " + repr(rank))
        if suit not in SUITS:
            raise ValueError("unknown suit " + repr(suit))
        object.__setattr__(self, "_rank", rank)
        object.__setattr__(self, "_suit", suit)

    def __setattr__(self, name, value):
        raise AttributeError("a Card cannot be changed")

    def __delattr__(self, name):
        raise AttributeError("a Card cannot be changed")

    @property
    def rank(self):
        return self._rank

    @property
    def suit(self):
        return self._suit

    def __eq__(self, other):
        if type(other) is not Card:
            return NotImplemented
        return (self._rank, self._suit) == (other._rank, other._suit)

    def __hash__(self):
        return hash((self._rank, self._suit))

    def __str__(self):
        return self._rank + self._suit

    def __repr__(self):
        return "Card(" + repr(self._rank) + ", " + repr(self._suit) + ")"

    @classmethod
    def parse(cls, text):
        if type(text) is not str:
            raise TypeError("text must be a string")
        if len(text) < 2:
            raise ValueError("not a card: " + repr(text))
        return cls(text[:-1], text[-1])

    def value(self, ace_high=True):
        if self._rank == "A":
            return 14 if ace_high else 1
        if self._rank in _FACE:
            return _FACE[self._rank]
        return int(self._rank)''',
    explanation=r'''A card has no identity beyond its rank and suit, so it is a **value object**: immutable, compared by value, and hashable. Immutability is what makes the hash safe. If a card in a `set` could change its rank, it would sit in the wrong bucket and the set could no longer find it.

`__eq__` returns `NotImplemented` for a non-card, which makes `==` give `False` instead of raising, and `__hash__` uses the same fields as `__eq__`, because two equal objects must hash alike. The ace is the one rank with two values, so `value` takes the choice as an argument instead of storing it in the card: the card stays the same fact, and the **game** decides how to read it, which is where the Strategy in the lecture comes from.''',
    hints=[
        r'''Store the fields with `object.__setattr__` in the constructor and make `__setattr__` and `__delattr__` raise.''',
        r'''Use the same tuple in `__eq__` and `__hash__`.''',
        r'''Parse by splitting off the last character as the suit; the rest is the rank.''',
    ],
),
P(
    slug='deck39-fisher-yates', title='Deck of Cards: Fisher-Yates Shuffle With an Injected Random Source', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Shuffle a sequence into a new list so that every order is possible, using a random function passed in so a test can script it.',
    related=[
        {'slug': 'deck39-card-value', 'why': 'The cards a deck of this kind shuffles.'},
        {'slug': 'snake39-dice', 'why': 'Another random source made testable by injection.'},
    ],
    statement=r'''Write `shuffle(items, rand_below)`.

- `items` is a `list` or a `tuple`; anything else raises `TypeError`. The result is a **new list**: `items` is never changed.
- `rand_below(n)` is a function you are given. It returns an `int` `j` with `0 <= j < n`. If it is not callable, raise `TypeError`.
- Use the Fisher-Yates algorithm, going from the end: for `i` from `len(items) - 1` down to `1`, call `rand_below(i + 1)` **once**, and swap the item at position `i` with the item at the returned position `j`.
- If `rand_below` returns something that is not an `int` (not a `bool`) or is outside `0 .. i`, raise `ValueError`.
- A list of 0 or 1 items is returned as a copy without calling `rand_below`.

**Example**

```python
shuffle(["a", "b", "c", "d"], lambda n: 0)      # ['b', 'c', 'd', 'a']
shuffle(["a", "b", "c", "d"], lambda n: n - 1)  # ['a', 'b', 'c', 'd'] (every swap is with itself)
```''',
    starter=r'''def shuffle(items, rand_below):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

from itertools import product

assert shuffle(["a", "b", "c", "d"], lambda n: 0) == ["b", "c", "d", "a"]
assert shuffle(["a", "b", "c", "d"], lambda n: n - 1) == ["a", "b", "c", "d"]
asked = []
def spy(n):
    asked.append(n)
    return n - 1
assert shuffle(list("abcde"), spy) == list("abcde") and asked == [5, 4, 3, 2]
asked.clear()
assert shuffle(list("ab"), spy) == ["a", "b"] and asked == [2]
asked.clear()
assert shuffle([], spy) == [] and shuffle(["x"], spy) == ["x"] and asked == []
src = [1, 2, 3, 4]
out = shuffle(src, lambda n: 0)
assert src == [1, 2, 3, 4] and out is not src and out == [2, 3, 4, 1]
tup = (1, 2, 3)
res = shuffle(tup, lambda n: 0)
assert type(res) is list and res == [2, 3, 1] and tup == (1, 2, 3)
same = [5]
assert shuffle(same, spy) is not same and shuffle(same, spy) == [5]
seen = set()
for choice in product(range(4), range(3), range(2)):
    picks = iter(choice)
    seen.add(tuple(shuffle([0, 1, 2, 3], lambda n: next(picks))))
assert len(seen) == 24
seen3 = set()
for choice in product(range(3), range(2)):
    picks = iter(choice)
    seen3.add(tuple(shuffle(list("xyz"), lambda n: next(picks))))
assert len(seen3) == 6
picks = iter([1, 0])
assert shuffle(["a", "b", "c"], lambda n: next(picks)) == ["c", "a", "b"]
picks = iter([0, 1])
assert shuffle(["a", "b", "c"], lambda n: next(picks)) == ["c", "b", "a"]
bounds = []
def top(n):
    bounds.append(n)
    return 0
shuffle(list(range(6)), top)
assert bounds == [6, 5, 4, 3, 2]
for bad in (3, "abc", None, {1, 2}, {"a": 1}, range(3)):
    assert raises(TypeError, shuffle, bad, lambda n: 0), bad
for bad in (None, 5, "f", [0]):
    assert raises(TypeError, shuffle, [1, 2, 3], bad) and raises(TypeError, shuffle, [1], bad) and raises(TypeError, shuffle, [], bad), bad
for value in (-1, 3, 4, 100):
    assert raises(ValueError, shuffle, [1, 2, 3], lambda n, v=value: v), value
for value in (1.0, "0", None, True, False):
    assert raises(ValueError, shuffle, [1, 2, 3], lambda n, v=value: v), value
assert raises(ValueError, shuffle, [1, 2, 3], lambda n: n)
assert raises(ValueError, shuffle, [1, 2], lambda n: 2)
assert shuffle([1, 2], lambda n: 1) == [1, 2] and shuffle([1, 2], lambda n: 0) == [2, 1]''',
    solution=r'''def shuffle(items, rand_below):
    if type(items) not in (list, tuple):
        raise TypeError("items must be a list or a tuple")
    if not callable(rand_below):
        raise TypeError("rand_below must be callable")
    result = list(items)
    for i in range(len(result) - 1, 0, -1):
        j = rand_below(i + 1)
        if type(j) is not int or not 0 <= j <= i:
            raise ValueError("rand_below(" + str(i + 1) + ") gave " + repr(j))
        result[i], result[j] = result[j], result[i]
    return result''',
    explanation=r'''Fisher-Yates walks from the end and swaps each position with a random position **at or before it**. That choice, `0 <= j <= i`, is the whole point: each of the `n!` orders then comes out of exactly one sequence of choices, so all orders are equally likely when `rand_below` is uniform. The test above proves that for 4 items by feeding every possible sequence of choices and counting 24 different results.

The common wrong shuffle swaps each position with a random position **anywhere** in the list. That has `n**n` equally likely paths, which cannot divide evenly into `n!` orders, so some orders are more likely than others. Passing the random source in is what makes any of this testable: a real `random.Random(7).randrange` goes in production, a scripted function in a test.''',
    hints=[
        r'''Loop `i` from `len - 1` down to `1` and call `rand_below(i + 1)`.''',
        r'''Swap with `result[j]` where `j` is in `0 .. i`, not anywhere in the list.''',
        r'''Work on `list(items)` so the input is never touched.''',
    ],
),
P(
    slug='deck39-hand-evaluator', title='Deck of Cards: Swappable Hand Evaluators', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Score the same hand two ways with two evaluator classes, then pick the winner with a function that does not know which game it is.',
    related=[
        {'slug': 'deck39-card-value', 'why': 'The cards these hands are made of.'},
        {'slug': 'lld-deck-of-cards', 'why': 'The same strategy idea inside a full deck.'},
    ],
    statement=r'''A hand is a list of rank strings such as `["A", "K"]` (ranks are `"2"` to `"10"`, `"J"`, `"Q"`, `"K"`, `"A"`). Write two evaluators and a function that uses either.

`BlackjackEvaluator().score(ranks)`:

- Number cards count their number; `J`, `Q` and `K` count `10`; an ace counts `11`, or `1` when counting it as `11` would go over `21`. Choose the best total that does not go over `21`.
- If every way of counting goes over `21`, the hand is bust and the score is `0`.

`HighCardEvaluator().score(ranks)`: the number of the highest card, with `J`, `Q`, `K`, `A` as `11`, `12`, `13`, `14`.

Both raise `ValueError` for an empty hand or an unknown rank, and `TypeError` if `ranks` is not a list or a rank is not a string.

`winner(hands, evaluator)`: `hands` is a dict from a player name to a hand. It returns the name of the player with the **single** highest score, or `None` when the best score is shared or is `0` (everyone is bust). `hands` needs at least one player (`ValueError`); `evaluator` is any object with a `score` method.

**Example**

```python
BlackjackEvaluator().score(["A", "K"])        # 21
BlackjackEvaluator().score(["A", "A", "9"])   # 21 (11 + 1 + 9)
winner({"ann": ["A", "K"], "bob": ["9", "9"]}, BlackjackEvaluator())   # 'ann'
```''',
    starter=r'''class BlackjackEvaluator:
    ...


class HighCardEvaluator:
    ...


def winner(hands, evaluator):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

bj = BlackjackEvaluator()
hc = HighCardEvaluator()
assert bj.score(["A", "K"]) == 21 and bj.score(["K", "A"]) == 21 and bj.score(["A"]) == 11
assert bj.score(["A", "A"]) == 12 and bj.score(["A", "A", "9"]) == 21 and bj.score(["A", "A", "A"]) == 13
assert bj.score(["A", "5", "5"]) == 21 and bj.score(["A", "6", "5"]) == 12 and bj.score(["A", "9", "5"]) == 15
assert bj.score(["A", "K", "5"]) == 16 and bj.score(["A", "K", "K"]) == 21
assert bj.score(["10", "J"]) == 20 and bj.score(["Q", "K"]) == 20 and bj.score(["2", "3", "4"]) == 9
assert bj.score(["K", "Q", "2"]) == 0 and bj.score(["K", "Q", "A"]) == 21 and bj.score(["K", "Q", "A", "2"]) == 0
assert bj.score(["10", "5", "6"]) == 21 and bj.score(["10", "5", "7"]) == 0
assert bj.score(["9", "A", "A", "A"]) == 12 and bj.score(["5", "5", "A", "A"]) == 12 and bj.score(["10", "A", "A", "A", "A"]) == 14
assert bj.score(["10"]) == 10 and bj.score(["2"]) == 2
assert hc.score(["2", "7", "4"]) == 7 and hc.score(["A", "2"]) == 14 and hc.score(["K", "Q"]) == 13 and hc.score(["J"]) == 11
assert hc.score(["10", "9"]) == 10 and hc.score(["Q", "J", "10"]) == 12 and hc.score(["2"]) == 2
same = ["A", "K"]
assert bj.score(same) == 21 and hc.score(same) == 14 and same == ["A", "K"]
for ev in (bj, hc):
    assert raises(ValueError, ev.score, []) and raises(ValueError, ev.score, ["1"]) and raises(ValueError, ev.score, ["A", "X"]) and raises(ValueError, ev.score, ["a"])
    for bad in ("AK", None, ("A", "K"), 5):
        assert raises(TypeError, ev.score, bad), bad
    assert raises(TypeError, ev.score, [10]) and raises(TypeError, ev.score, ["A", None])
hands = {"ann": ["A", "K"], "bob": ["9", "9"], "cy": ["K", "Q", "5"]}
assert winner(hands, bj) == "ann" and winner(hands, hc) == "ann"
assert winner({"ann": ["9", "9"], "bob": ["A", "K"]}, bj) == "bob"
assert winner({"ann": ["K", "2"], "bob": ["Q", "A"]}, hc) == "bob"
assert winner({"ann": ["K", "2"], "bob": ["Q", "A"]}, bj) == "bob"
assert winner({"ann": ["K", "K"], "bob": ["A", "8"]}, bj) == "ann" and winner({"ann": ["K", "K"], "bob": ["A", "8"]}, hc) == "bob"
assert winner({"ann": ["K", "Q"], "bob": ["10", "J"]}, bj) is None
assert winner({"ann": ["K", "2"], "bob": ["K", "7"]}, hc) is None
assert winner({"ann": ["K", "Q", "5"], "bob": ["10", "9", "9"]}, bj) is None
assert winner({"ann": ["K", "Q", "5"]}, bj) is None
assert winner({"ann": ["K", "Q"]}, bj) == "ann" and winner({"solo": ["2"]}, hc) == "solo"
assert winner({"a": ["5"], "b": ["6"], "c": ["6"]}, hc) is None and winner({"a": ["5"], "b": ["6"], "c": ["7"]}, hc) == "c"
assert winner({"a": ["K", "Q", "5"], "b": ["2"]}, bj) == "b"
class Lowest:
    def score(self, ranks):
        return 100 - HighCardEvaluator().score(ranks)
assert winner({"ann": ["K"], "bob": ["2"]}, Lowest()) == "bob"
assert raises(ValueError, winner, {}, bj)
assert raises(ValueError, winner, {"a": []}, bj)
assert raises(TypeError, winner, [("a", ["2"])], bj)''',
    solution=r'''_RANKS = ("2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A")


def _check(ranks):
    if type(ranks) is not list:
        raise TypeError("a hand must be a list")
    if any(type(r) is not str for r in ranks):
        raise TypeError("ranks must be strings")
    if not ranks:
        raise ValueError("a hand cannot be empty")
    if any(r not in _RANKS for r in ranks):
        raise ValueError("unknown rank")


class BlackjackEvaluator:
    def score(self, ranks):
        _check(ranks)
        total = 0
        aces = 0
        for r in ranks:
            if r == "A":
                aces += 1
                total += 1
            elif r in ("J", "Q", "K"):
                total += 10
            else:
                total += int(r)
        if aces and total + 10 <= 21:
            total += 10
        return total if total <= 21 else 0


class HighCardEvaluator:
    def score(self, ranks):
        _check(ranks)
        points = {"J": 11, "Q": 12, "K": 13, "A": 14}
        return max(points[r] if r in points else int(r) for r in ranks)


def winner(hands, evaluator):
    if type(hands) is not dict:
        raise TypeError("hands must be a dict")
    if not hands:
        raise ValueError("at least one player is needed")
    scores = {name: evaluator.score(hand) for name, hand in hands.items()}
    best = max(scores.values())
    leaders = [name for name, s in scores.items() if s == best]
    if best == 0 or len(leaders) != 1:
        return None
    return leaders[0]''',
    explanation=r'''The point of the Strategy pattern here is that the **cards and the table never change**; only the question "what is this hand worth?" does. `winner` calls `evaluator.score(hand)` and knows nothing about aces or busts, so a third game is a third small class and no edit to `winner`. The test even proves it with a throwaway `Lowest` evaluator.

The ace is solved without trying every combination: count every ace as `1`, and if one of them can be raised to `11` (that adds `10`) without going over `21`, raise **one**. Raising two would add `20` and always bust, so one is all that can ever help. A bust scores `0`, which keeps `winner` simple: nobody wins when the best score is `0`, and a tie for the best score has no winner either.''',
    hints=[
        r'''Count every ace as 1 first, then add 10 once if that still fits in 21.''',
        r'''A bust is easiest to treat as score 0, so one `max` finds the best hand.''',
        r'''`winner` only calls `evaluator.score(hand)`; it must not mention ranks.''',
    ],
),
]
