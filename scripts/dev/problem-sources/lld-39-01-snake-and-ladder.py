# LLD 39.1 (Snake and Ladder): a validated board with chained jumps, a game with an exact finish, and dice you can control in a test.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-39-01-snake-and-ladder.py
LECTURE = 'lld/39-snake-and-ladder-and-deck-of-cards/01-snake-and-ladder/README.md'

PROBLEMS = [
P(
    slug='snake39-board-jumps', title='Snake and Ladder: A Board That Rejects Bad Jumps', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Validate every jump when the board is built, reject cycles, and resolve a square to the square where a piece finally rests.',
    related=[
        {'slug': 'lld-snake-and-ladder', 'why': 'The whole game around a board like this one.'},
        {'slug': 'lld-snake-game', 'why': 'Another small board game with strict rules.'},
    ],
    statement=r'''Write `Board(size, jumps)`, where `jumps` is a dict from a start square to an end square. A jump up is a ladder; a jump down is a snake.

Validate when the board is built:

- `size` is an `int` (not `bool`) of at least `2` (`TypeError` for a wrong type, `ValueError` for a small number).
- `jumps` is a `dict` whose keys and values are `int` (not `bool`); otherwise `TypeError`.
- Every start is in `1 .. size-1` and every end is in `1 .. size`; otherwise `ValueError`.
- A jump must not end where it starts (`ValueError`).
- Jumps may **chain** (a ladder that ends on the start of a snake), but a chain that comes back to a square it already visited is a cycle: `ValueError`.

Methods:

- `resolve(square)` returns the square where a piece that lands on `square` finally rests, following chained jumps. `square` is in `0 .. size`, else `ValueError` (`TypeError` for a non-int). `0` means "not on the board yet".
- `kind(square)` returns `"ladder"` if a jump from `square` goes up, `"snake"` if it goes down and `None` if there is no jump.
- `jumps` returns a **copy** of the jumps dict. Changing the dict you passed in afterwards must not change the board.

**Example**

```python
b = Board(20, {4: 14, 14: 9, 17: 7})
b.resolve(4)     # 9 (ladder to 14, then a snake to 9)
b.kind(17)       # 'snake'
```''',
    starter=r'''class Board:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

b = Board(20, {4: 14, 17: 7})
assert b.size == 20 and b.jumps == {4: 14, 17: 7}
assert b.resolve(4) == 14 and b.resolve(17) == 7 and b.resolve(5) == 5 and b.resolve(0) == 0 and b.resolve(20) == 20 and b.resolve(14) == 14
assert b.kind(4) == "ladder" and b.kind(17) == "snake" and b.kind(5) is None and b.kind(20) is None
chain = Board(20, {4: 14, 14: 9, 9: 12})
assert chain.resolve(4) == 12 and chain.resolve(14) == 12 and chain.resolve(9) == 12 and chain.resolve(12) == 12
back = Board(10, {2: 9, 9: 3})
assert back.resolve(2) == 3 and back.kind(2) == "ladder" and back.kind(9) == "snake"
j = {3: 8}
mine = Board(10, j)
j[3] = 9
j[5] = 6
assert mine.jumps == {3: 8} and mine.resolve(3) == 8
copy = mine.jumps
copy[7] = 2
assert mine.jumps == {3: 8} and mine.resolve(7) == 7
top = Board(10, {9: 10, 1: 5})
assert top.resolve(9) == 10 and top.resolve(1) == 5
low = Board(10, {5: 1})
assert low.resolve(5) == 1
assert Board(2, {}).resolve(1) == 1 and Board(2, {1: 2}).resolve(1) == 2
assert Board(10, {}).jumps == {}
for bad_size in (1, 0, -5):
    assert raises(ValueError, Board, bad_size, {}), bad_size
for bad_size in ("10", 10.0, None, True):
    assert raises(TypeError, Board, bad_size, {}), bad_size
for bad in ({0: 5}, {10: 5}, {11: 5}, {-1: 5}, {3: 0}, {3: 11}, {3: -2}, {3: 3}):
    assert raises(ValueError, Board, 10, bad), bad
for bad in ([(3, 5)], None, {"3": 5}, {3: "5"}, {3.0: 5}, {3: 5.0}, {True: 5}, {3: True}):
    assert raises(TypeError, Board, 10, bad), bad
for cyc in ({3: 8, 8: 3}, {2: 5, 5: 7, 7: 2}, {2: 5, 5: 2}, {1: 4, 4: 6, 6: 4}):
    assert raises(ValueError, Board, 10, cyc), cyc
assert raises(ValueError, Board(10, {}).resolve, 11) and raises(ValueError, Board(10, {}).resolve, -1)
for bad in ("3", 3.0, None, True):
    assert raises(TypeError, Board(10, {}).resolve, bad), bad
assert raises(ValueError, Board(10, {}).kind, 11) and raises(TypeError, Board(10, {}).kind, "1")
d = Board(10, {3: 8, 6: 2})
assert d.resolve(3) == 8 and d.resolve(6) == 2 and d.kind(6) == "snake" and d.kind(3) == "ladder"''',
    solution=r'''def _is_int(value):
    return type(value) is int


class Board:
    def __init__(self, size, jumps):
        if not _is_int(size):
            raise TypeError("size must be an int")
        if size < 2:
            raise ValueError("size must be at least 2")
        if type(jumps) is not dict:
            raise TypeError("jumps must be a dict")
        for start, end in jumps.items():
            if not _is_int(start) or not _is_int(end):
                raise TypeError("jump squares must be ints")
            if not 1 <= start <= size - 1:
                raise ValueError("a jump starts in 1 .. size-1")
            if not 1 <= end <= size:
                raise ValueError("a jump ends in 1 .. size")
            if start == end:
                raise ValueError("a jump cannot end where it starts")
        for first in jumps:
            seen = {first}
            square = jumps[first]
            while square in jumps:
                if square in seen:
                    raise ValueError("jumps form a cycle")
                seen.add(square)
                square = jumps[square]
        self.size = size
        self._jumps = dict(jumps)

    @property
    def jumps(self):
        return dict(self._jumps)

    def _check_square(self, square):
        if not _is_int(square):
            raise TypeError("square must be an int")
        if not 0 <= square <= self.size:
            raise ValueError("square is off the board")

    def resolve(self, square):
        self._check_square(square)
        while square in self._jumps:
            square = self._jumps[square]
        return square

    def kind(self, square):
        self._check_square(square)
        if square not in self._jumps:
            return None
        return "ladder" if self._jumps[square] > square else "snake"''',
    explanation=r'''A board is a set of rules about where jumps may start and end, and every rule is checked in the **constructor**, so a bad board can never exist. The starts must be inside `1 .. size-1` (you cannot jump from the last square, you have already won) and the ends inside `1 .. size`.

Chains are legal, so a cycle has to be found rather than assumed away. From each start, follow the jumps while remembering the squares seen; meeting one again means a piece landing there would loop for ever. `resolve` can then use a plain `while` loop because validation proved it ends. Copying the dict on the way in and out keeps the board's rules from being edited from outside after validation.''',
    hints=[
        r'''Use `type(x) is int` so that `True` is not accepted as a square.''',
        r'''To find a cycle, walk from each start and remember the squares you have already seen.''',
        r'''Store `dict(jumps)` and return `dict(self._jumps)`.''',
    ],
),
P(
    slug='snake39-game-turns', title='Snake and Ladder: Turns, Jumps and the Exact Finish', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Run a game one roll at a time: rotate players, apply a jump, stay put on an overshoot, and stop when someone lands exactly on the last square.',
    related=[
        {'slug': 'snake39-board-jumps', 'why': 'The board rules behind a game like this.'},
        {'slug': 'lld-snake-and-ladder', 'why': 'The same game with a different interface.'},
    ],
    statement=r'''Write `Game(size, jumps, players)` that plays one roll per call.

- `size` is an `int` of at least `2`; `jumps` is a dict of `start -> end` squares (assume it is valid and has no chains: a jump never ends on another jump's start); `players` is a list of at least one distinct non-empty `str`. Wrong types raise `TypeError`, other bad values raise `ValueError`.
- Every player starts at square `0`. Players move in the given order, one roll each, round and round.
- `move(roll)` takes an `int` from `1` to `6` (`TypeError` for a non-int, `ValueError` for a number outside the range) and returns a string:
  - `"<name> -> <square>"` after a move (apply the jump if the square has one).
  - `"<name> stays at <square>"` if the roll would pass the last square: the piece does not move, and the turn still passes to the next player.
  - `"game over"` once someone has won; nothing changes after that.
- Landing **exactly** on `size` (directly or through a ladder) wins the game: `winner` is that player's name, otherwise `None`.
- `positions` returns a **new dict** of name to square. `current` is the name of the player who rolls next (and `None` after the game is won).

**Example**

```python
g = Game(10, {}, ["ann"])
g.move(6), g.move(6), g.move(4), g.move(1)
# ('ann -> 6', 'ann stays at 6', 'ann -> 10', 'game over')
```''',
    starter=r'''class Game:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

g = Game(20, {4: 14, 17: 7}, ["ann", "bob"])
assert g.current == "ann" and g.winner is None and g.positions == {"ann": 0, "bob": 0}
moves = [g.move(r) for r in (4, 6, 3, 5, 6, 6, 5, 1)]
assert moves == ["ann -> 14", "bob -> 6", "ann -> 7", "bob -> 11", "ann -> 13", "bob -> 7", "ann -> 18", "bob -> 8"]
assert g.positions == {"ann": 18, "bob": 8} and g.current == "ann" and g.winner is None
assert g.move(2) == "ann -> 20" and g.winner == "ann" and g.current is None
assert g.move(1) == "game over" and g.move(3) == "game over" and g.positions == {"ann": 20, "bob": 8} and g.winner == "ann"
s = Game(10, {}, ["ann"])
assert [s.move(6), s.move(6), s.move(4), s.move(1)] == ["ann -> 6", "ann stays at 6", "ann -> 10", "game over"]
assert s.winner == "ann"
o = Game(10, {}, ["a", "b"])
assert o.move(6) == "a -> 6" and o.move(6) == "b -> 6"
assert o.move(5) == "a stays at 6" and o.current == "b"
exact = Game(10, {}, ["a", "b"])
exact.move(5)
exact.move(1)
assert exact.move(5) == "a -> 10" and exact.winner == "a" and exact.positions == {"a": 10, "b": 1}
over = Game(10, {}, ["a", "b"])
over.move(6)
over.move(1)
assert over.move(6) == "a stays at 6" and over.current == "b" and over.positions["a"] == 6
assert over.move(1) == "b -> 2" and over.current == "a"
ladder = Game(10, {3: 10}, ["a", "b"])
assert ladder.move(3) == "a -> 10" and ladder.winner == "a" and ladder.current is None and ladder.move(1) == "game over"
snake = Game(10, {5: 2}, ["a"])
assert snake.move(5) == "a -> 2" and snake.positions == {"a": 2}
jump_on_first_move = Game(10, {2: 8}, ["a"])
assert jump_on_first_move.move(2) == "a -> 8" and jump_on_first_move.move(2) == "a -> 10"
over_by_one = Game(10, {}, ["a"])
over_by_one.move(5)
assert over_by_one.move(6) == "a stays at 5"
three = Game(100, {}, ["x", "y", "z"])
assert [three.move(r) for r in (1, 2, 3, 4)] == ["x -> 1", "y -> 2", "z -> 3", "x -> 5"] and three.current == "y"
p = three.positions
p["x"] = 99
assert three.positions["x"] == 5
for bad in (0, 7, -1, 100):
    assert raises(ValueError, Game(10, {}, ["a"]).move, bad), bad
for bad in ("3", 3.0, None, True):
    assert raises(TypeError, Game(10, {}, ["a"]).move, bad), bad
names = ["a", "b"]
table = {3: 8}
shared = Game(10, table, names)
names.append("c")
names[0] = "z"
table[3] = 5
assert shared.current == "a" and shared.move(3) == "a -> 8" and shared.move(1) == "b -> 1" and shared.move(1) == "a -> 9" and shared.positions == {"a": 9, "b": 1}
fin = Game(10, {}, ["a"])
for r in (6, 4):
    fin.move(r)
assert fin.winner == "a" and raises(ValueError, fin.move, 9) and raises(TypeError, fin.move, "x") and fin.move(2) == "game over"
bad_game = Game(10, {}, ["a", "b"])
assert raises(ValueError, bad_game.move, 9) and bad_game.current == "a" and bad_game.positions == {"a": 0, "b": 0}
assert raises(ValueError, Game, 1, {}, ["a"]) and raises(TypeError, Game, "10", {}, ["a"]) and raises(TypeError, Game, True, {}, ["a"])
assert raises(ValueError, Game, 10, {}, []) and raises(ValueError, Game, 10, {}, ["a", "a"]) and raises(ValueError, Game, 10, {}, [""])
assert raises(TypeError, Game, 10, {}, "ab") and raises(TypeError, Game, 10, {}, [5]) and raises(TypeError, Game, 10, {}, None) and raises(TypeError, Game, 10, [], ["a"])''',
    solution=r'''class Game:
    def __init__(self, size, jumps, players):
        if type(size) is not int:
            raise TypeError("size must be an int")
        if size < 2:
            raise ValueError("size must be at least 2")
        if type(jumps) is not dict:
            raise TypeError("jumps must be a dict")
        if type(players) is not list or any(type(p) is not str for p in players):
            raise TypeError("players must be a list of strings")
        if not players or any(not p for p in players) or len(set(players)) != len(players):
            raise ValueError("players must be distinct non-empty names")
        self._size = size
        self._jumps = dict(jumps)
        self._order = list(players)
        self._pos = {p: 0 for p in players}
        self._turn = 0
        self.winner = None

    @property
    def positions(self):
        return dict(self._pos)

    @property
    def current(self):
        if self.winner is not None:
            return None
        return self._order[self._turn % len(self._order)]

    def move(self, roll):
        if type(roll) is not int:
            raise TypeError("roll must be an int")
        if not 1 <= roll <= 6:
            raise ValueError("roll must be 1 .. 6")
        if self.winner is not None:
            return "game over"
        name = self.current
        target = self._pos[name] + roll
        if target > self._size:
            result = name + " stays at " + str(self._pos[name])
        else:
            target = self._jumps.get(target, target)
            self._pos[name] = target
            result = name + " -> " + str(target)
            if target == self._size:
                self.winner = name
        self._turn += 1
        return result''',
    explanation=r'''The state of a game is tiny: a position per player, a turn counter and a winner. Everything else is **order of checks**. Validate the roll first (a bad roll must not use up a turn, even on a finished game), then answer `game over`, then compute the target.

The exact-finish rule is the interview trap. `target > size` is a **stay**, not a clamp to the last square, and the turn still passes. The win test comes **after** the jump, so a ladder that ends on the last square wins, and a snake can never turn a landing on the last square into a loss because nothing starts there. `current` derives from the counter with a modulo, which avoids keeping a second index in step with the first.''',
    hints=[
        r'''Keep a turn counter and use `counter % len(players)` for the current player.''',
        r'''Compute `target`, compare it with the size, and only then look it up in the jumps.''',
        r'''Check the win after the jump has been applied.''',
    ],
),
P(
    slug='snake39-dice', title='Snake and Ladder: Dice You Can Control in a Test', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a fixed dice for tests and a random dice that takes its random source from outside, so a test can predict every roll.',
    related=[
        {'slug': 'snake39-game-turns', 'why': 'The game that rolls these dice.'},
        {'slug': 'static-injected-clock', 'why': 'Another piece of code made testable by injection.'},
    ],
    statement=r'''Write two dice classes with the same method, `roll()`.

`FixedDice(rolls)`:

- `rolls` is a non-empty list of `int` values from `1` upward (not `bool`). A wrong type raises `TypeError`, an empty list or a value below `1` raises `ValueError`.
- `roll()` returns the values in order and **starts over** after the last one.
- It keeps its own copy: changing the list you passed in afterwards does not change the dice.

`StandardDice(count=1, sides=6, rng=None)`:

- `count` is an `int` of at least `1` and `sides` an `int` of at least `2` (`TypeError` for a wrong type, `ValueError` for a small number).
- `roll()` returns the **sum** of `count` calls to `rng.randint(1, sides)`, one call per die, each with exactly the arguments `(1, sides)`.
- With no `rng`, it uses its own `random.Random()`, so every roll is between `count` and `count * sides`.
- An `rng` that has no `randint` method raises `TypeError` at construction.

**Example**

```python
d = FixedDice([3, 6])
[d.roll() for _ in range(5)]   # [3, 6, 3, 6, 3]
```''',
    starter=r'''class FixedDice:
    ...


class StandardDice:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class FakeRng:
    def __init__(self, values):
        self.values = list(values)
        self.calls = []

    def randint(self, a, b):
        self.calls.append((a, b))
        return self.values[len(self.calls) - 1]

d = FixedDice([3, 6])
assert [d.roll() for _ in range(5)] == [3, 6, 3, 6, 3]
one = FixedDice([4])
assert [one.roll() for _ in range(3)] == [4, 4, 4]
src = [2, 5, 1]
c = FixedDice(src)
src[0] = 6
src.append(3)
assert [c.roll() for _ in range(4)] == [2, 5, 1, 2]
x, y = FixedDice([1, 2]), FixedDice([1, 2])
x.roll()
assert y.roll() == 1 and x.roll() == 2
for bad in ([], [0], [3, 0], [-1]):
    assert raises(ValueError, FixedDice, bad), bad
for bad in (None, "36", 5, (1, 2), [1.0], ["2"], [True], [None], {1: 2}):
    assert raises(TypeError, FixedDice, bad), bad
r = FakeRng([4])
one_die = StandardDice(rng=r)
assert one_die.roll() == 4 and r.calls == [(1, 6)]
r2 = FakeRng([3, 5, 2, 6])
two = StandardDice(count=2, sides=8, rng=r2)
assert two.roll() == 8 and r2.calls == [(1, 8), (1, 8)]
assert two.roll() == 8 and len(r2.calls) == 4
r3 = FakeRng([1, 1, 1])
assert StandardDice(3, 4, r3).roll() == 3 and r3.calls == [(1, 4)] * 3
r4 = FakeRng([2, 3])
assert StandardDice(1, 2, r4).roll() == 2 and r4.calls == [(1, 2)]
rolls = {StandardDice().roll() for _ in range(300)}
assert rolls <= {1, 2, 3, 4, 5, 6} and len(rolls) >= 5
pair = StandardDice(2, 6)
sums = [pair.roll() for _ in range(300)]
assert min(sums) >= 2 and max(sums) <= 12 and len(set(sums)) >= 6
coin = StandardDice(1, 2)
assert {coin.roll() for _ in range(100)} == {1, 2}
for bad in (0, -1):
    assert raises(ValueError, StandardDice, bad), bad
assert raises(ValueError, StandardDice, 1, 1) and raises(ValueError, StandardDice, 1, 0)
for bad in ("2", 2.0, None, True):
    assert raises(TypeError, StandardDice, bad) and raises(TypeError, StandardDice, 1, bad), bad
assert raises(TypeError, StandardDice, 1, 6, object()) and raises(TypeError, StandardDice, 1, 6, 5)
a, b = StandardDice(), StandardDice()
assert a.roll() in range(1, 7) and b.roll() in range(1, 7)''',
    solution=r'''import random


class FixedDice:
    def __init__(self, rolls):
        if type(rolls) is not list or any(type(r) is not int for r in rolls):
            raise TypeError("rolls must be a list of ints")
        if not rolls or any(r < 1 for r in rolls):
            raise ValueError("rolls must be a non-empty list of values from 1 up")
        self._rolls = list(rolls)
        self._next = 0

    def roll(self):
        value = self._rolls[self._next]
        self._next = (self._next + 1) % len(self._rolls)
        return value


class StandardDice:
    def __init__(self, count=1, sides=6, rng=None):
        if type(count) is not int or type(sides) is not int:
            raise TypeError("count and sides must be ints")
        if count < 1 or sides < 2:
            raise ValueError("count must be at least 1 and sides at least 2")
        if rng is None:
            rng = random.Random()
        if not callable(getattr(rng, "randint", None)):
            raise TypeError("rng needs a randint method")
        self._count = count
        self._sides = sides
        self._rng = rng

    def roll(self):
        return sum(self._rng.randint(1, self._sides) for _ in range(self._count))''',
    explanation=r'''Randomness is a hidden input, and hidden inputs make tests flaky. The cure is the same two moves every time: put the source behind a small interface (`roll()`), and **pass the random source in** (`rng`), so a test can hand over a fake that returns known numbers and records how it was called.

`FixedDice` is the test double for the whole game: it turns "roll a six" into a scripted fact. It copies the list it is given, because a test that edits its own list later must not rewrite the dice in the middle of a game. `StandardDice` makes exactly one `randint(1, sides)` call per die, and the fake's call log is what proves that, which a statistical test never could.''',
    hints=[
        r'''Keep an index into your own copy of the list and wrap it with `%`.''',
        r'''Take `rng` as a parameter and build `random.Random()` only when it is `None`.''',
        r'''Sum `count` separate `randint(1, sides)` calls.''',
    ],
),
]
