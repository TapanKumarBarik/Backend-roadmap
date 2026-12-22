# LLD 24.1 (The four pillars, answered well): three problems, one per idea an interviewer probes with a code example.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-01-four-pillars.py
LECTURE = 'lld/24-oop-interview-questions/01-the-four-pillars-answered-well/README.md'

PROBLEMS = [
P(
    slug='pillars-payment-checkout', title='Four Pillars: Payment Checkout', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='One small payment design that shows all four pillars: guarded balances, an abstract contract, two subclasses and a checkout that never checks types.',
    related=[
        {'slug': 'oop-abstract-payment', 'why': 'Also an abstract payment contract with implementations.'},
        {'slug': 'oop-wallet-encapsulation', 'why': 'Also a balance that only its own methods may change.'},
    ],
    statement=r'''"Name the four pillars and give an example" is easiest to answer with one design. Build it.

- `Payment` is an **abstract** class (use `abc.ABC`) with one abstract method `pay(amount)`. `Payment()` itself cannot be created (`TypeError`).
- `Wallet(balance)` is a `Payment`. `balance` is a whole number of cents, at least 0, otherwise `ValueError`. It has a **read-only** property `balance` (assigning to it raises `AttributeError`). `pay(amount)`: `amount` must be a whole number of at least 1, otherwise `ValueError`. If the balance is enough, subtract it and return `True`; otherwise change nothing and return `False`.
- `Card(limit)` is a `Payment`. `limit` is a whole number of at least 0, otherwise `ValueError`. It has a read-only property `spent` (starts at 0). `pay(amount)` follows the same amount rule and returns `True` (and adds to `spent`) only if `spent + amount` stays within the limit, otherwise changes nothing and returns `False`.
- `checkout(payments, amount)` tries the payments **in order** and returns the **index** of the first one whose `pay` returns `True`, or `-1` if none does (or the list is empty). It must **not** check what kind of payment each one is.

**Examples**

```python
w, c = Wallet(500), Card(2000)
checkout([w, c], 800)      # 1   (the wallet refuses, the card accepts)
checkout([w, c], 300)      # 0   (the wallet accepts, the card is not touched)
w.balance                  # 200
c.spent                    # 800
checkout([], 100)          # -1
```''',
    starter=r'''from abc import ABC, abstractmethod


class Payment(ABC):
    ...


class Wallet(Payment):
    def __init__(self, balance):
        ...

    @property
    def balance(self):
        ...

    def pay(self, amount):
        ...


class Card(Payment):
    def __init__(self, limit):
        ...

    @property
    def spent(self):
        ...

    def pay(self, amount):
        ...


def checkout(payments, amount):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, Payment)
w, c = Wallet(500), Card(2000)
assert isinstance(w, Payment) and isinstance(c, Payment)
assert checkout([w, c], 800) == 1
assert w.balance == 500 and c.spent == 800
assert checkout([w, c], 300) == 0
assert w.balance == 200 and c.spent == 800
assert checkout([], 100) == -1
assert checkout([Wallet(10), Card(5)], 100) == -1
assert Wallet(100).pay(100) is True and Wallet(100).pay(101) is False
wallet = Wallet(100)
wallet.pay(101)
assert wallet.balance == 100
assert Card(100).pay(100) is True and Card(100).pay(101) is False
card = Card(100)
card.pay(60)
assert card.pay(41) is False and card.spent == 60 and card.pay(40) is True and card.spent == 100
assert Wallet(0).balance == 0 and Card(0).spent == 0
assert raises(AttributeError, setattr, Wallet(5), 'balance', 99) and raises(AttributeError, setattr, Card(5), 'spent', 99)
assert raises(ValueError, Wallet, -1) and raises(ValueError, Wallet, 1.5) and raises(ValueError, Wallet, True)
assert raises(ValueError, Card, -1) and raises(ValueError, Card, 2.5) and raises(ValueError, Card, True)
assert raises(ValueError, Wallet(100).pay, 0) and raises(ValueError, Wallet(100).pay, -5) and raises(ValueError, Wallet(100).pay, 1.5)
assert raises(ValueError, Card(100).pay, 0) and raises(ValueError, Card(100).pay, -5) and raises(ValueError, Card(100).pay, True)
class Free(Payment):
    def pay(self, amount):
        return True
assert checkout([Wallet(1), Free(), Card(10)], 50) == 1
assert checkout([Free(), Free()], 1) == 0''',
    solution=r'''from abc import ABC, abstractmethod


def _whole(value, minimum, name):
    if type(value) is not int or value < minimum:
        raise ValueError(f"{name} must be a whole number of at least {minimum}")


class Payment(ABC):
    @abstractmethod
    def pay(self, amount):
        ...


class Wallet(Payment):
    def __init__(self, balance):
        _whole(balance, 0, "balance")
        self._balance = balance

    @property
    def balance(self):
        return self._balance

    def pay(self, amount):
        _whole(amount, 1, "amount")
        if self._balance < amount:
            return False
        self._balance -= amount
        return True


class Card(Payment):
    def __init__(self, limit):
        _whole(limit, 0, "limit")
        self._limit = limit
        self._spent = 0

    @property
    def spent(self):
        return self._spent

    def pay(self, amount):
        _whole(amount, 1, "amount")
        if self._spent + amount > self._limit:
            return False
        self._spent += amount
        return True


def checkout(payments, amount):
    for index, payment in enumerate(payments):
        if payment.pay(amount):
            return index
    return -1''',
    explanation=r'''Each pillar is one visible decision.

- **Encapsulation:** `_balance` and `_spent` are only changed inside `pay`, which checks the rule first. The read-only properties let callers *see* the numbers without being able to set them.
- **Abstraction:** `Payment` is the whole contract the checkout knows: "something with `pay(amount)`". How a wallet or a card decides is hidden.
- **Inheritance:** both classes share the base type (and the shared `_whole` check is one helper), so a `Wallet` *is a* `Payment`.
- **Polymorphism:** `checkout` calls `payment.pay(amount)` and never asks what kind it is, so a new payment type needs no change to `checkout`.''',
    hints=[
        r'''Make `Payment` an `ABC` with an `@abstractmethod`; then `Payment()` fails by itself.''',
        r'''Keep the number in `_balance` / `_spent` and expose it with a property that has no setter.''',
        r'''`checkout` is a loop over `enumerate(payments)`: return the index of the first `True`.''',
    ],
),
P(
    slug='pillars-leaky-playlist', title='Four Pillars: A Playlist That Does Not Leak', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a playlist whose list of tracks cannot be changed from outside, so its total always matches what it holds.',
    related=[
        {'slug': 'oop-playlist', 'why': 'Also a playlist class.'},
        {'slug': 'guarded-locker', 'why': 'Also about state that only the object can change.'},
    ],
    statement=r'''Encapsulation is not "the field is private"; it is "nobody can put the object in a state it would refuse". A getter that returns the internal list breaks that. Write a playlist that does not leak.

- `Playlist()` starts empty.
- `add(title, seconds)`: `title` must be a non-empty string (after `strip()`) and `seconds` a whole number of at least 1, otherwise `ValueError`. A title that is already in the playlist (compared as given) raises `ValueError`.
- `remove(title)`: removes that track; an unknown title raises `KeyError`.
- `tracks` (a property) returns a **tuple** of `(title, seconds)` pairs in the order they were added. Changing what it returns must never change the playlist.
- `total_seconds()` returns the sum of all the seconds.
- `longest()` returns the title of the longest track (the first one added if several tie), or `None` if the playlist is empty.

**Examples**

```python
p = Playlist()
p.add("Intro", 90)
p.add("Song", 210)
p.tracks                 # (('Intro', 90), ('Song', 210))
p.total_seconds()        # 300
p.longest()              # 'Song'
```''',
    starter=r'''class Playlist:
    def __init__(self):
        ...

    def add(self, title, seconds):
        ...

    def remove(self, title):
        ...

    @property
    def tracks(self):
        ...

    def total_seconds(self):
        ...

    def longest(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

p = Playlist()
assert p.tracks == () and p.total_seconds() == 0 and p.longest() is None
p.add("Intro", 90)
p.add("Song", 210)
assert p.tracks == (("Intro", 90), ("Song", 210))
assert type(p.tracks) is tuple
assert p.total_seconds() == 300 and p.longest() == "Song"
snapshot = p.tracks
p.add("Outro", 30)
assert snapshot == (("Intro", 90), ("Song", 210)) and len(p.tracks) == 3
assert p.total_seconds() == 330
p.remove("Song")
assert p.tracks == (("Intro", 90), ("Outro", 30)) and p.total_seconds() == 120 and p.longest() == "Intro"
tie = Playlist()
tie.add("A", 60)
tie.add("B", 60)
assert tie.longest() == "A"
assert raises(KeyError, p.remove, "Nope")
assert raises(ValueError, p.add, "Intro", 10)
assert p.total_seconds() == 120
assert raises(ValueError, p.add, "", 10) and raises(ValueError, p.add, "   ", 10) and raises(ValueError, p.add, 5, 10)
assert raises(ValueError, p.add, "X", 0) and raises(ValueError, p.add, "X", -3) and raises(ValueError, p.add, "X", 1.5) and raises(ValueError, p.add, "X", True)
assert p.total_seconds() == 120 and len(p.tracks) == 2
assert raises(AttributeError, setattr, p, 'tracks', ())
p.add("One", 1)
assert p.tracks[-1] == ("One", 1)
again = Playlist()
assert again.tracks == ()''',
    solution=r'''class Playlist:
    def __init__(self):
        self._tracks = []

    def add(self, title, seconds):
        if type(title) is not str or not title.strip():
            raise ValueError("title must be a non-empty string")
        if type(seconds) is not int or seconds < 1:
            raise ValueError("seconds must be a whole number of at least 1")
        if any(name == title for name, _ in self._tracks):
            raise ValueError("that title is already in the playlist")
        self._tracks.append((title, seconds))

    def remove(self, title):
        for index, (name, _) in enumerate(self._tracks):
            if name == title:
                del self._tracks[index]
                return
        raise KeyError(title)

    @property
    def tracks(self):
        return tuple(self._tracks)

    def total_seconds(self):
        return sum(seconds for _, seconds in self._tracks)

    def longest(self):
        best = None
        for name, seconds in self._tracks:
            if best is None or seconds > best[1]:
                best = (name, seconds)
        return None if best is None else best[0]''',
    explanation=r'''The list lives in `_tracks` and the only ways to change it are `add` and `remove`, which check their input first. `tracks` returns a **tuple copy**, so a caller who "only reads" can neither append to it nor see it change under them: the snapshot in the test stays the same after the next `add`.

`longest` keeps the first track on a tie because it replaces the best only when a track is **strictly** longer.''',
    hints=[
        r'''Keep a private list and return `tuple(self._tracks)` from the property.''',
        r'''A property with no setter is read-only: assigning to it raises `AttributeError` by itself.''',
        r'''For the tie rule, replace the best only when the new track is strictly longer.''',
    ],
),
P(
    slug='pillars-shape-areas', title='Four Pillars: Shapes Without a Type Ladder', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write shapes that each know their own area, and a total and a largest that never look at the type.',
    related=[
        {'slug': 'shapes-polymorphism', 'why': 'Also shapes answering the same call.'},
        {'slug': 'oop-animal-sounds', 'why': 'Also one call, many behaviours.'},
    ],
    statement=r'''"One call, many behaviours" is polymorphism. Build shapes where the caller never asks what a shape is.

- `Shape` is an abstract class (`abc.ABC`) with an abstract `area()`. `Shape()` cannot be created.
- `Rect(width, height)`: both are whole numbers of at least 1, otherwise `ValueError`. `area()` is `width * height`.
- `Square(side)` **is a** `Rect` with equal sides (same rule for `side`).
- `Triangle(base, height)`: same rule for both. `area()` is `base * height / 2` (a normal division, so it may end in `.5`).
- `total_area(shapes)` returns the sum of the areas (`0` for an empty list). `largest(shapes)` returns the shape with the biggest area (the **first** one if several tie) or `None` for an empty list. Neither may use `isinstance` or `type`.

**Examples**

```python
shapes = [Rect(2, 3), Square(2), Triangle(4, 3)]
total_area(shapes)      # 16.0   (6 + 4 + 6.0)
largest(shapes)         # the Rect (it came first among the 6s)
```''',
    starter=r'''from abc import ABC, abstractmethod


class Shape(ABC):
    ...


class Rect(Shape):
    def __init__(self, width, height):
        ...

    def area(self):
        ...


class Square(Rect):
    def __init__(self, side):
        ...


class Triangle(Shape):
    def __init__(self, base, height):
        ...

    def area(self):
        ...


def total_area(shapes):
    ...


def largest(shapes):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, Shape)
assert Rect(2, 3).area() == 6 and Square(4).area() == 16 and Triangle(4, 3).area() == 6.0 and Triangle(3, 3).area() == 4.5
assert isinstance(Square(2), Rect) and isinstance(Square(2), Shape) and isinstance(Triangle(1, 1), Shape)
r, s, t = Rect(2, 3), Square(2), Triangle(4, 3)
assert total_area([r, s, t]) == 16.0
assert total_area([]) == 0 and total_area([s]) == 4
assert largest([r, s, t]) is r
assert largest([s, r]) is r
assert largest([t, r]) is t
assert largest([]) is None
big = Square(10)
assert largest([r, s, t, big]) is big
class Dot(Shape):
    def area(self):
        return 1
assert total_area([Dot(), Dot(), r]) == 8 and largest([Dot(), s]) is s
assert raises(ValueError, Rect, 0, 3) and raises(ValueError, Rect, 3, 0) and raises(ValueError, Rect, -1, 3) and raises(ValueError, Rect, 1.5, 3)
assert raises(ValueError, Square, 0) and raises(ValueError, Square, -2) and raises(ValueError, Square, 2.5) and raises(ValueError, Square, True)
assert raises(ValueError, Triangle, 0, 3) and raises(ValueError, Triangle, 3, 0) and raises(ValueError, Triangle, 3.5, 3) and raises(ValueError, Triangle, 3, True)
assert Rect(1, 1).area() == 1 and Triangle(1, 1).area() == 0.5''',
    solution=r'''from abc import ABC, abstractmethod


def _dimension(value, name):
    if type(value) is not int or value < 1:
        raise ValueError(f"{name} must be a whole number of at least 1")
    return value


class Shape(ABC):
    @abstractmethod
    def area(self):
        ...


class Rect(Shape):
    def __init__(self, width, height):
        self._width = _dimension(width, "width")
        self._height = _dimension(height, "height")

    def area(self):
        return self._width * self._height


class Square(Rect):
    def __init__(self, side):
        super().__init__(side, side)


class Triangle(Shape):
    def __init__(self, base, height):
        self._base = _dimension(base, "base")
        self._height = _dimension(height, "height")

    def area(self):
        return self._base * self._height / 2


def total_area(shapes):
    return sum(shape.area() for shape in shapes)


def largest(shapes):
    best = None
    for shape in shapes:
        if best is None or shape.area() > best.area():
            best = shape
    return best''',
    explanation=r'''`total_area` and `largest` only ever call `shape.area()`, so the `Dot` shape in the tests (a class the solution has never seen) works without any change: that is polymorphism, and it is also why there is no `isinstance` ladder.

`Square` reuses `Rect` through `super().__init__(side, side)`: a square really is a rectangle for reading, so inheritance is fine here. (If shapes could be *changed* after creation this would be the classic Liskov trap; these are immutable.) `largest` replaces the best only when a shape is strictly bigger, which keeps the first one on a tie.''',
    hints=[
        r'''`total_area` is `sum(shape.area() for shape in shapes)`: no type checks.''',
        r'''`Square.__init__` can call `super().__init__(side, side)`.''',
        r'''For `largest`, update the best only on a strictly bigger area so the first wins a tie.''',
    ],
),
]
