# LLD 28.11 (Your first classes and objects): a class with per-object state and a shared counter, a playlist that must not share a list by accident, and a value class that compares by value.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-28-11-your-first-classes-and-objects.py
LECTURE = 'lld/28-python-basics-step-by-step/11-your-first-classes-and-objects/README.md'

PROBLEMS = [
P(
    slug='class-pet-with-shared-count', title='Classes: A Pet With Its Own Hunger and a Shared Count', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write your first full class: per-object data set in __init__, methods that change it, __str__ and __repr__, and one counter that all pets share.',
    related=[
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'The shared-versus-per-object idea on its own.'},
        {'slug': 'oop-rectangle-basics', 'why': 'A first class with methods, without state that changes.'},
    ],
    statement=r'''Write the class `Pet`.

- `Pet(name, species="dog")`: `name` must be a non-blank `str` (it is stored after `strip()`), `species` a non-blank `str` (stored lower-case, stripped). Anything else raises `ValueError`.
- Each pet has its own `hunger`, a whole number from `0` (full) to `10` (starving). A new pet starts at `5`.
- `feed(amount)`: `amount` must be an `int` that is `>= 1` (a `bool` is not allowed), else `ValueError`. It lowers `hunger` by `amount`, but never below `0`, and **returns the new hunger**.
- `play()`: raises `hunger` by `2`, but never above `10`, and returns the new hunger.
- `is_hungry()` is `True` when `hunger >= 7`.
- `Pet.count` is a **class attribute**: how many pets have been created so far. It starts at `0`, goes up by one for every pet that is created, and a pet that fails validation is not counted. It is shared, so every pet sees the same number.
- `str(pet)` is `"Rex the dog (hunger 5)"` and `repr(pet)` is `"Pet('Rex', 'dog')"`.

Methods return values; they do not print.

**Examples**

```python
a, b = Pet("Rex"), Pet("Tom", "Cat")
a.feed(3)          # 2
b.hunger           # 5: each pet has its own
Pet.count          # 2 (when these are the only pets)
```''',
    starter=r'''class Pet:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

start = Pet.count
a = Pet("Rex")
b = Pet("  Tom ", " Cat ")
assert Pet.count == start + 2 and a.count == start + 2 and b.count == start + 2
assert a.name == "Rex" and a.species == "dog" and b.name == "Tom" and b.species == "cat"
assert a.hunger == 5 and b.hunger == 5
assert a.feed(3) == 2 and a.hunger == 2 and b.hunger == 5
assert a.feed(5) == 0 and a.hunger == 0 and a.feed(1) == 0
assert a.play() == 2 and a.play() == 4 and a.hunger == 4 and b.hunger == 5
for _ in range(10):
    b.play()
assert b.hunger == 10 and b.play() == 10
assert b.feed(10) == 0 and Pet("Z").feed(5) == 0 and Pet("Z").feed(4) == 1
c = Pet("Lu")
assert not c.is_hungry()
c.play()
assert c.hunger == 7 and c.is_hungry()
c.feed(1)
assert c.hunger == 6 and not c.is_hungry()
d = Pet("Fin", "Fish")
assert str(d) == "Fin the fish (hunger 5)" and repr(d) == "Pet('Fin', 'fish')"
d.feed(2)
assert str(d) == "Fin the fish (hunger 3)" and repr(Pet("Rex")) == "Pet('Rex', 'dog')"
before = Pet.count
for bad in (("",), ("   ",), (5,), (None,), ("Rex", ""), ("Rex", "  "), ("Rex", 3), ("Rex", None)):
    assert raises(ValueError, Pet, *bad), bad
assert Pet.count == before
e = Pet("Ed")
for bad in (0, -2, 1.5, "2", None, True):
    assert raises(ValueError, e.feed, bad), bad
assert e.hunger == 5
before = Pet.count
Pet("One")
Pet("Two")
assert Pet.count == before + 2 and e.count == before + 2
assert "count" not in vars(e) and "hunger" in vars(e) and "hunger" not in vars(Pet)''',
    solution=r'''class Pet:
    count = 0

    def __init__(self, name, species="dog"):
        if not isinstance(name, str) or not name.strip():
            raise ValueError("name must be a non-blank string")
        if not isinstance(species, str) or not species.strip():
            raise ValueError("species must be a non-blank string")
        self.name = name.strip()
        self.species = species.strip().lower()
        self.hunger = 5
        Pet.count += 1

    def feed(self, amount):
        if type(amount) is not int or amount < 1:
            raise ValueError("amount must be a whole number, 1 or more")
        self.hunger = max(0, self.hunger - amount)
        return self.hunger

    def play(self):
        self.hunger = min(10, self.hunger + 2)
        return self.hunger

    def is_hungry(self):
        return self.hunger >= 7

    def __str__(self):
        return f"{self.name} the {self.species} (hunger {self.hunger})"

    def __repr__(self):
        return f"Pet({self.name!r}, {self.species!r})"''',
    explanation=r'''Three kinds of data live in three places. `name`, `species` and `hunger` are set on `self` in `__init__`, so every pet has its own copy; feeding one pet leaves the other alone. `count` sits in the class body, so there is one number for all pets, and `Pet.count += 1` writes to the class. Writing `self.count += 1` instead would read the shared value and then create a **new instance attribute** that shadows it, which is exactly the trap in the lesson's section on class and instance attributes; the last test (`"count" not in vars(e)`) would catch that.

All checks happen before `Pet.count += 1`, so a pet that fails validation is not counted. `feed` and `play` clamp with `max` and `min` so the invariant `0 <= hunger <= 10` always holds. `__str__` is for people and `__repr__` for debugging, with the quotes that `!r` adds.''',
    hints=[
        r'''Put `count = 0` in the class body, and add to it with `Pet.count += 1` (not `self.count`).''',
        r'''Validate everything first, set the attributes, and only then increase the counter.''',
        r'''`max(0, hunger - amount)` and `min(10, hunger + 2)` keep the value inside its range.''',
    ],
),
P(
    slug='class-playlist-no-shared-list', title='Classes: A Playlist That Never Shares Its List', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Two names for one object, a default list that every call shares, and a list passed in by the caller: write a class that never lets two playlists change each other.',
    related=[
        {'slug': 'objects-separate-carts', 'why': 'The same shared-state trap in a shopping cart.'},
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'Why a mutable class attribute is shared.'},
    ],
    statement=r'''Write the class `Playlist`.

- `Playlist(songs=None)`: `songs` is an optional iterable of non-blank `str` titles. Each title is stored after `strip()`. A playlist built **without** `songs` is empty, and two such playlists must **not** share a list. The playlist must keep **its own copy** of what it was given: changing the caller's list afterwards must not change the playlist. A non-iterable raises `TypeError`; a title that is not a non-blank `str` raises `ValueError`.
- `songs` is a read-only attribute: it returns a **new `list`** every time, so editing the result never changes the playlist.
- `add(title)`: appends one title (same rules; raises `ValueError`) and returns `None`. A title already in the playlist is **ignored** (compare after strip, case-sensitive); it is not added twice.
- `copy()` returns a new, independent `Playlist` with the same songs in the same order.
- `merged(other)` returns a **new** playlist: the songs of `self`, then the songs of `other` that are not already there. Neither original changes. A non-`Playlist` raises `TypeError`.
- `len(p)` is the number of songs; `"Blue" in p` is a membership test; `p == q` is `True` when both are playlists with the same songs in the same order; `repr(p)` is `Playlist(['A', 'B'])`.

**Examples**

```python
a = Playlist(["Blue"])
b = a.copy()
b.add("Red")
a.songs, b.songs     # (['Blue'], ['Blue', 'Red'])
```''',
    starter=r'''class Playlist:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

a = Playlist(["Blue"])
b = a.copy()
b.add("Red")
assert a.songs == ["Blue"] and b.songs == ["Blue", "Red"]
e1, e2 = Playlist(), Playlist()
e1.add("X")
assert e1.songs == ["X"] and e2.songs == [] and len(e2) == 0
assert Playlist().songs == [] and Playlist([]).songs == []
mine = ["A", "B"]
p = Playlist(mine)
mine.append("C")
mine[0] = "Z"
assert p.songs == ["A", "B"]
p.add("D")
assert mine == ["Z", "B", "C"]
got = p.songs
got.append("HACK")
got.clear()
assert p.songs == ["A", "B", "D"] and len(p) == 3
assert p.songs is not p.songs and type(p.songs) is list
assert Playlist(("A", "B")).songs == ["A", "B"] and Playlist(iter(["A", "B"])).songs == ["A", "B"]
assert Playlist(["  A ", "B"]).songs == ["A", "B"]
q = Playlist(["A"])
assert q.add("B") is None and q.songs == ["A", "B"]
q.add("A")
q.add(" B ")
assert q.songs == ["A", "B"]
q.add("a")
assert q.songs == ["A", "B", "a"]
x, y = Playlist(["A", "B"]), Playlist(["B", "C", "D"])
m = x.merged(y)
assert m.songs == ["A", "B", "C", "D"] and x.songs == ["A", "B"] and y.songs == ["B", "C", "D"]
assert m is not x and m is not y
m.add("E")
assert x.songs == ["A", "B"] and y.songs == ["B", "C", "D"]
assert Playlist().merged(Playlist()).songs == [] and Playlist(["A"]).merged(Playlist()).songs == ["A"] and Playlist().merged(Playlist(["A"])).songs == ["A"]
assert Playlist(["A", "A2"]).merged(Playlist(["A2", "A"])).songs == ["A", "A2"]
c = x.copy()
assert c == x and c is not x and c.songs == x.songs
c.add("Q")
assert c != x and x.songs == ["A", "B"]
assert Playlist(["A", "B"]) == Playlist(["A", "B"]) and Playlist(["A", "B"]) != Playlist(["B", "A"])
assert Playlist() == Playlist() and Playlist(["A"]) != ["A"] and not (Playlist(["A"]) == "A")
assert "A" in x and "Z" not in x and len(x) == 2 and len(Playlist()) == 0
assert repr(Playlist(["A", "B"])) == "Playlist(['A', 'B'])" and repr(Playlist()) == "Playlist([])"
for bad in (5, 3.5, True):
    assert raises(TypeError, Playlist, bad), bad
for bad in ([""], ["  "], [5], ["A", None], [["A"]]):
    assert raises(ValueError, Playlist, bad), bad
for bad in ("", "  ", 5, None):
    assert raises(ValueError, Playlist().add, bad), bad
for bad in (["A"], "A", None, 5):
    assert raises(TypeError, x.merged, bad), bad
assert raises(AttributeError, setattr, x, "songs", [])''',
    solution=r'''class Playlist:
    def __init__(self, songs=None):
        self._songs = []
        if songs is not None:
            for title in songs:
                self._add(title)

    def _add(self, title):
        if not isinstance(title, str) or not title.strip():
            raise ValueError("a title must be a non-blank string")
        title = title.strip()
        if title not in self._songs:
            self._songs.append(title)

    @property
    def songs(self):
        return list(self._songs)

    def add(self, title):
        self._add(title)

    def copy(self):
        return Playlist(self._songs)

    def merged(self, other):
        if not isinstance(other, Playlist):
            raise TypeError("can only merge with a Playlist")
        return Playlist(self._songs + other._songs)

    def __len__(self):
        return len(self._songs)

    def __contains__(self, title):
        return title in self._songs

    def __eq__(self, other):
        if not isinstance(other, Playlist):
            return NotImplemented
        return self._songs == other._songs

    __hash__ = None

    def __repr__(self):
        return f"Playlist({self._songs!r})"''',
    explanation=r'''Every sharing bug in the lesson is one of three mistakes, and this class avoids each. A default of `songs=[]` in the signature would be created **once** and shared by every playlist, so the default here is `None` and the list is created inside `__init__`. Storing the caller's list (`self._songs = songs`) would give two names to one object, so the constructor loops over the argument and builds its own list. Returning `self._songs` from a getter would let the caller edit the inside, so `songs` returns `list(self._songs)`.

`copy()` and `merged()` both build a new `Playlist` from a list, which copies it. Routing the constructor and `add` through one private `_add` keeps the strip, the type check and the duplicate rule in a single place, so `merged` gets them for free (and drops duplicates the same way). `__eq__` returns `NotImplemented` for a non-playlist, so `Playlist(["A"]) == ["A"]` is `False`; setting `__hash__ = None` says clearly that a changing object is not a dict key.''',
    hints=[
        r'''Use `songs=None` as the default and make the list inside `__init__`; never write `songs=[]` in the signature.''',
        r'''Loop over the argument and build your own list; do not keep the caller's list.''',
        r'''Return `list(self._songs)` from the property, and build `copy()` and `merged()` as new `Playlist` objects.''',
    ],
),
P(
    slug='class-seat-value-equality', title='Classes: A Seat That Equals Another Seat', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='By default two objects with the same data are different. Write a small class that compares by value, works in a set, and returns a new object instead of changing itself.',
    related=[
        {'slug': 'lld-money-value-object', 'why': 'A value object with arithmetic.'},
        {'slug': 'equality-immutable-coordinate', 'why': 'Equality and hashing for an immutable coordinate.'},
    ],
    statement=r'''Write the class `Seat` and the function `free_seats(wanted, taken)`.

`Seat(row, number)`:

- `row` is a single upper-case letter `"A"` to `"Z"` (a `str`); `number` is an `int` from `1` to `99` (not a `bool`). Anything else raises `ValueError`.
- `row` and `number` are read-only attributes (assigning to them raises `AttributeError`).
- `str(seat)` is `"B7"`; `repr(seat)` is `Seat('B', 7)`.
- Two seats are **equal** when their row and number are equal. A seat is never equal to a string or a tuple (`Seat("B", 7) == "B7"` is `False`). Equal seats have the same hash, so a `set` of seats holds each seat once.
- `next_seat()` returns a **new** `Seat` with the number one higher in the same row; the old seat does not change. If that would pass `99`, raise `ValueError`.

`free_seats(wanted, taken)` returns a list of the seats in `wanted` that are not in `taken`, in the order of `wanted`, each seat at most once. `wanted` and `taken` are iterables of `Seat`; anything in them that is not a `Seat` raises `TypeError`. The inputs are not changed.

**Examples**

```python
Seat("B", 7) == Seat("B", 7)                    # True
free_seats([Seat("A", 1), Seat("A", 2)], [Seat("A", 1)])    # [Seat('A', 2)]
```''',
    starter=r'''class Seat:
    ...


def free_seats(wanted, taken):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = Seat("B", 7)
assert s.row == "B" and s.number == 7 and str(s) == "B7" and repr(s) == "Seat('B', 7)"
assert str(Seat("A", 1)) == "A1" and str(Seat("Z", 99)) == "Z99"
assert Seat("B", 7) == Seat("B", 7) and Seat("B", 7) != Seat("B", 8) and Seat("B", 7) != Seat("C", 7)
assert Seat("B", 7) is not Seat("B", 7)
assert Seat("B", 7) != "B7" and Seat("B", 7) != ("B", 7) and not (Seat("B", 7) == None)
assert hash(Seat("B", 7)) == hash(Seat("B", 7))
assert len({Seat("B", 7), Seat("B", 7), Seat("B", 8), Seat("C", 7)}) == 3
assert Seat("B", 7) in {Seat("B", 7)} and Seat("B", 7) in [Seat("B", 7)] and Seat("B", 9) not in {Seat("B", 7)}
assert {Seat("A", 1): "vip"}[Seat("A", 1)] == "vip"
assert raises(AttributeError, setattr, s, "row", "C") and raises(AttributeError, setattr, s, "number", 8)
assert raises(AttributeError, setattr, s, "_row", "C") and raises(AttributeError, setattr, s, "extra", 1) and s.row == "B"
n = s.next_seat()
assert n == Seat("B", 8) and n is not s and s == Seat("B", 7)
assert Seat("A", 98).next_seat() == Seat("A", 99)
assert raises(ValueError, Seat("A", 99).next_seat)
for bad in (("a", 1), ("AB", 1), ("", 1), ("1", 1), (5, 1), (None, 1), ("A", 0), ("A", 100), ("A", -1), ("A", 1.5), ("A", "1"), ("A", None), ("A", True)):
    assert raises(ValueError, Seat, *bad), bad
a1, a2, a3, a4 = Seat("A", 1), Seat("A", 2), Seat("A", 3), Seat("A", 4)
assert free_seats([a1, a2, a3], [a2]) == [a1, a3]
assert free_seats([a3, a1, a2], [Seat("A", 2)]) == [a3, a1]
assert free_seats([a1, Seat("A", 1), a2], []) == [a1, a2]
assert free_seats([], [a1]) == [] and free_seats([a1], [a1]) == [] and free_seats([a1], [Seat("A", 1)]) == []
assert free_seats([a1, a2], [a3, a4]) == [a1, a2]
wanted, taken = [a1, a2], [a1]
free_seats(wanted, taken)
assert wanted == [a1, a2] and taken == [a1]
assert free_seats(iter([a1, a2]), iter([a2])) == [a1] and free_seats((a2, a1), {a1}) == [a2]
for call in (lambda: free_seats([a1, "A2"], []), lambda: free_seats([a1], ["A1"]), lambda: free_seats([("A", 1)], []), lambda: free_seats([a1], [None])):
    assert raises(TypeError, call), call''',
    solution=r'''class Seat:
    __slots__ = ("_row", "_number")

    def __init__(self, row, number):
        if type(row) is not str or len(row) != 1 or not "A" <= row <= "Z":
            raise ValueError("row must be one capital letter")
        if type(number) is not int or not 1 <= number <= 99:
            raise ValueError("number must be a whole number from 1 to 99")
        object.__setattr__(self, "_row", row)
        object.__setattr__(self, "_number", number)

    def __setattr__(self, name, value):
        raise AttributeError("a Seat cannot be changed")

    @property
    def row(self):
        return self._row

    @property
    def number(self):
        return self._number

    def next_seat(self):
        return Seat(self._row, self._number + 1)

    def __eq__(self, other):
        if not isinstance(other, Seat):
            return NotImplemented
        return (self._row, self._number) == (other._row, other._number)

    def __hash__(self):
        return hash((self._row, self._number))

    def __str__(self):
        return f"{self._row}{self._number}"

    def __repr__(self):
        return f"Seat({self._row!r}, {self._number})"


def free_seats(wanted, taken):
    taken = list(taken)
    for seat in taken:
        if not isinstance(seat, Seat):
            raise TypeError("taken must hold Seat objects")
    taken_set = set(taken)
    result, seen = [], set()
    for seat in wanted:
        if not isinstance(seat, Seat):
            raise TypeError("wanted must hold Seat objects")
        if seat not in taken_set and seat not in seen:
            seen.add(seat)
            result.append(seat)
    return result''',
    explanation=r'''By default Python compares objects by identity, so `Seat("B", 7) == Seat("B", 7)` would be `False` and a `set` would keep both. Defining `__eq__` makes the comparison by value; returning `NotImplemented` for a non-seat lets Python answer `False` for a string or a tuple instead of guessing. Whenever `__eq__` is defined, `__hash__` must agree with it (equal objects, same hash), and hashing the `(row, number)` pair does that; this is what lets a seat be a set member or a dict key.

The class is read-only (`__setattr__` raises), so its hash can never change while it sits in a set. `next_seat()` builds a new `Seat`, which validates the new number for free (100 raises `ValueError`). In `free_seats`, `taken_set` makes each lookup fast and the `seen` set drops repeats while the list keeps the order of `wanted`; a wrong type is rejected with `TypeError` rather than silently never matching.''',
    hints=[
        r'''Define `__eq__` and `__hash__` together, both built from the `(row, number)` pair.''',
        r'''Return `NotImplemented` from `__eq__` when the other object is not a `Seat`.''',
        r'''For `free_seats`, put `taken` into a set and keep a second set for the seats already added to the result.''',
    ],
),
]
