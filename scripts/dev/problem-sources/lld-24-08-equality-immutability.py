# LLD 24.8 (Value vs reference, equality and immutability): three problems on an immutable value object, de-duplicating by value and entity against value.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-08-equality-immutability.py
LECTURE = 'lld/24-oop-interview-questions/08-value-vs-reference-equality-and-immutability/README.md'

PROBLEMS = [
P(
    slug='equality-immutable-coordinate', title='Equality: An Immutable Coordinate', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a value object that is equal by its numbers, hashes consistently, cannot be changed, and gives you a new one instead of editing itself.',
    related=[
        {'slug': 'lld-money-value-object', 'why': 'Also a value object.'},
        {'slug': 'lld-time-interval', 'why': 'Also a small immutable record.'},
    ],
    statement=r'''A **value object** is equal when its contents are equal, so equality, hashing and immutability have to agree. Build one.

- `Coordinate(x, y)`: `x` and `y` are `int` or `float` (not `bool`), otherwise `ValueError`. They are read-only properties.
- Instances are **immutable**: assigning to or deleting **any** attribute (also a new one) raises `AttributeError`. Use `__slots__`.
- `==` compares `x` and `y`. Comparing with anything that is not a `Coordinate` is simply `False` (return `NotImplemented` from `__eq__`, so Python falls back). `Coordinate(1, 2) == (1, 2)` is `False`.
- `hash` is consistent with `==`: equal coordinates have equal hashes (so `Coordinate(1, 2)` and `Coordinate(1.0, 2.0)` collapse in a set).
- `moved(dx, dy)` returns a **new** `Coordinate` shifted by `dx`, `dy` (same type rule for the numbers) and leaves the original alone.
- `repr` is `Coordinate(1, 2)` (using `repr` of each number).

**Examples**

```python
a = Coordinate(1, 2)
b = a.moved(2, 0)       # Coordinate(3, 2); a is unchanged
{a, Coordinate(1, 2)}   # one element
a.x = 5                 # AttributeError
```''',
    starter=r'''class Coordinate:
    __slots__ = ()

    def __init__(self, x, y):
        ...

    @property
    def x(self):
        ...

    @property
    def y(self):
        ...

    def moved(self, dx, dy):
        ...

    def __eq__(self, other):
        ...

    def __hash__(self):
        ...

    def __repr__(self):
        return ""''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

a = Coordinate(1, 2)
assert a.x == 1 and a.y == 2
assert a == Coordinate(1, 2) and a != Coordinate(2, 1) and a != Coordinate(1, 3) and a != Coordinate(0, 2)
assert a == Coordinate(1.0, 2.0) and hash(a) == hash(Coordinate(1.0, 2.0)) and hash(a) == hash(Coordinate(1, 2))
assert (a == (1, 2)) is False and (a == "Coordinate(1, 2)") is False and (a == None) is False and (a != (1, 2)) is True
assert (a == 5) is False
assert len({a, Coordinate(1, 2), Coordinate(1.0, 2.0)}) == 1 and len({a, Coordinate(2, 1)}) == 2
d = {a: "home"}
assert d[Coordinate(1, 2)] == "home" and Coordinate(9, 9) not in d
b = a.moved(2, 0)
assert b == Coordinate(3, 2) and a == Coordinate(1, 2) and b is not a
assert a.moved(0, 0) == a and a.moved(-1, -2) == Coordinate(0, 0) and type(a.moved(1, 1)) is Coordinate
assert a.moved(0.5, 0) == Coordinate(1.5, 2)
assert raises(AttributeError, setattr, a, '_x', 5) and raises(AttributeError, delattr, a, '_y')
assert raises(AttributeError, setattr, a, 'x', 5) and raises(AttributeError, setattr, a, 'y', 5) and raises(AttributeError, setattr, a, 'z', 5) and raises(AttributeError, delattr, a, 'x')
assert a.x == 1 and a.y == 2
assert raises(ValueError, Coordinate, "1", 2) and raises(ValueError, Coordinate, 1, None) and raises(ValueError, Coordinate, True, 2) and raises(ValueError, Coordinate, 1, False) and raises(ValueError, Coordinate, [1], 2)
assert raises(ValueError, a.moved, "1", 0) and raises(ValueError, a.moved, 0, True) and a == Coordinate(1, 2)
assert repr(a) == "Coordinate(1, 2)" and repr(Coordinate(1.5, -2)) == "Coordinate(1.5, -2)"
assert not hasattr(a, '__dict__')
assert Coordinate(1, 2).__eq__((1, 2)) is NotImplemented
''',
    solution=r'''class Coordinate:
    __slots__ = ("_x", "_y")

    def __init__(self, x, y):
        if type(x) not in (int, float) or type(y) not in (int, float):
            raise ValueError("x and y must be numbers")
        object.__setattr__(self, "_x", x)
        object.__setattr__(self, "_y", y)

    @property
    def x(self):
        return self._x

    @property
    def y(self):
        return self._y

    def __setattr__(self, name, value):
        raise AttributeError("a Coordinate cannot be changed")

    def __delattr__(self, name):
        raise AttributeError("a Coordinate cannot be changed")

    def moved(self, dx, dy):
        if type(dx) not in (int, float) or type(dy) not in (int, float):
            raise ValueError("dx and dy must be numbers")
        return Coordinate(self._x + dx, self._y + dy)

    def __eq__(self, other):
        if not isinstance(other, Coordinate):
            return NotImplemented
        return (self._x, self._y) == (other._x, other._y)

    def __hash__(self):
        return hash((self._x, self._y))

    def __repr__(self):
        return f"Coordinate({self._x!r}, {self._y!r})"''',
    explanation=r'''Three things must agree. **Equality** compares the contents, **the hash** is computed from the same contents (so equal objects hash the same and a set can find them), and the object is **immutable**, so the hash can never change while it sits in a set. If the object could change after it went into a set, it would be lost there: that is the bug immutability prevents.

`__eq__` returns `NotImplemented` for other types instead of `False`: Python then tries the other side and finally falls back to identity, which gives `False`, and the comparison stays symmetric. `__slots__` plus a blocked `__setattr__` stop new attributes too, and `moved` returns a new object instead of editing: the usual "copy with change" of a value object.''',
    hints=[
        r'''Compute the hash from the same tuple that `__eq__` compares: `hash((x, y))`.''',
        r'''Return `NotImplemented` from `__eq__` when `other` is not a `Coordinate`.''',
        r'''Set the two fields with `object.__setattr__` in `__init__`, because your own `__setattr__` refuses everything.''',
    ],
),
P(
    slug='equality-unique-by-value', title='Equality: Remove Duplicates by Value', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a de-duplicator that keeps the first of each equal item, using a set where it can and plain comparison where the items cannot be hashed.',
    related=[
        {'slug': 'keep-first-appearance', 'why': 'Also keeping the first appearance.'},
        {'slug': 'python-list-and-slicing-ops', 'why': 'Also stable list operations.'},
    ],
    statement=r'''Hashing is what makes a `set` fast, but a list or a dict **cannot be hashed**. Write `unique_by_value(items)` that returns a new list with the **first** occurrence of every value, in the original order.

- "The same value" means `==`. So `1`, `True` and `1.0` are the same value (the first of them is kept).
- Hashable items (numbers, strings, tuples, ...) are compared through a set, so a long list of them stays fast.
- Unhashable items (lists, dicts, sets) are compared with `==` against the unhashable items kept so far. A list is never equal to a tuple, so the two groups do not affect each other.
- `items` can be any iterable (a list, a tuple, a generator). The input is not changed.

**Examples**

```python
unique_by_value([1, True, 1.0, "a", "a", (1, 2), (1, 2), [1], [1], {"a": 1}, {"a": 1}, [2]])
# [1, 'a', (1, 2), [1], {'a': 1}, [2]]
```''',
    starter=r'''def unique_by_value(items):
    ...''',
    tests=r'''assert unique_by_value([1, True, 1.0, "a", "a", (1, 2), (1, 2), [1], [1], {"a": 1}, {"a": 1}, [2]]) == [1, "a", (1, 2), [1], {"a": 1}, [2]]
r = unique_by_value([True, 1, 1.0, 0, False, 0.0])
assert r == [True, 0] and r[0] is True and r[1] == 0
assert unique_by_value([]) == [] and unique_by_value([5]) == [5]
assert unique_by_value([3, 1, 3, 2, 1]) == [3, 1, 2]
assert unique_by_value("abca") == ["a", "b", "c"]
assert unique_by_value(x % 3 for x in range(10)) == [0, 1, 2]
assert unique_by_value((1, 1, 2)) == [1, 2]
original = [[1], [1], 2, 2]
copy = [list(x) if isinstance(x, list) else x for x in original]
out = unique_by_value(original)
assert out == [[1], 2] and original == copy
assert unique_by_value([[1, [2]], [1, [2]], [1, [3]]]) == [[1, [2]], [1, [3]]]
assert unique_by_value([[1], (1,), {1}, {1}]) == [[1], (1,), {1}]
assert unique_by_value([{1, 2}, {2, 1}, frozenset({1, 2})]) == [{1, 2}, frozenset({1, 2})]
assert unique_by_value([[], [], (), ()]) == [[], ()]
assert unique_by_value(["a", ["a"], "a", ["a"]]) == ["a", ["a"]]
big = list(range(2000)) * 3
assert unique_by_value(big) == list(range(2000))
class Odd:
    def __init__(self, v):
        self.v = v

    def __eq__(self, other):
        return isinstance(other, Odd) and self.v == other.v

    __hash__ = None
assert [o.v for o in unique_by_value([Odd(1), Odd(1), Odd(2)])] == [1, 2]''',
    solution=r'''def unique_by_value(items):
    seen = set()
    unhashable = []
    result = []
    for item in items:
        try:
            if item in seen:
                continue
            seen.add(item)
        except TypeError:
            if any(item == other for other in unhashable):
                continue
            unhashable.append(item)
        result.append(item)
    return result''',
    explanation=r'''`item in seen` needs the item's hash, so it raises `TypeError` for a list or a dict; the `except` branch handles exactly those with plain `==` against the unhashable items kept so far. That keeps the common case (hashable values) at the speed of a set, and is why the 6000-item test does not take quadratic time.

`1`, `True` and `1.0` collapse because they are equal **and** have equal hashes, which is the rule `__eq__` and `__hash__` must obey together. The first one seen is the one kept, because `continue` skips later copies. An unhashable class like `Odd` (defining `__eq__` without `__hash__` sets the hash to `None`) lands in the second branch too.''',
    hints=[
        r'''Try `item in seen` inside a `try`; `TypeError` means the item cannot be hashed.''',
        r'''For unhashable items compare with `==` against a separate list of the ones already kept.''',
        r'''Add each kept item to the result in the same order you met it.''',
    ],
),
P(
    slug='equality-entity-and-address', title='Equality: Entity by Id, Value by Content', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a mutable customer that is equal by id and an immutable address that is equal by every field, and keep both safe in sets and dict keys.',
    related=[
        {'slug': 'lld-money-value-object', 'why': 'Also a value object next to entities.'},
        {'slug': 'lld-bank-account', 'why': 'Also an entity that keeps its identity while it changes.'},
    ],
    statement=r'''Two kinds of equality show up in every design: an **entity** is the same thing as long as it has the same id (even if its details change), and a **value object** is the same when all its content is the same. Build one of each.

- `Address` is an **immutable** dataclass (`@dataclass(frozen=True)`) with the string fields `street` and `city` (non-empty after `strip()`, otherwise `ValueError`; check in `__post_init__`). Equal by both fields, hashable, assignment raises `AttributeError` (the frozen error is one).
- `Customer(id, name, address)`: `id` is a whole number of at least 1 (not `bool`), `name` a non-empty string, `address` an `Address`, otherwise `ValueError`. `id` is read-only; `name` and `address` can be changed through `rename(name)` and `move(address)` (same checks, return `None`).
- Two customers are `==` **iff they are both `Customer` and have the same `id`**, whatever their name or address. `hash` uses only the id. Comparing with other types gives `False`.
- `Customer(1, "a", addr) in {...}` must keep working after the customer is renamed or moved.

**Examples**

```python
home = Address("1 Main St", "Pune")
c = Customer(1, "Ann", home)
c.rename("Anna")
c == Customer(1, "Someone else", Address("x", "y"))   # True: same id
home == Address("1 Main St", "Pune")                  # True: same content
```''',
    starter=r'''from dataclasses import dataclass


@dataclass(frozen=True)
class Address:
    street: str
    city: str


class Customer:
    def __init__(self, id, name, address):
        ...

    @property
    def id(self):
        ...

    @property
    def name(self):
        ...

    @property
    def address(self):
        ...

    def rename(self, name):
        ...

    def move(self, address):
        ...

    def __eq__(self, other):
        ...

    def __hash__(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

home = Address("1 Main St", "Pune")
assert home == Address("1 Main St", "Pune") and home != Address("2 Main St", "Pune") and home != Address("1 Main St", "Goa")
assert hash(home) == hash(Address("1 Main St", "Pune")) and len({home, Address("1 Main St", "Pune")}) == 1
assert raises(AttributeError, setattr, home, 'city', "Goa") and home.city == "Pune"
assert raises(ValueError, Address, "", "Pune") and raises(ValueError, Address, "1 Main St", "  ") and raises(ValueError, Address, 5, "Pune") and raises(ValueError, Address, "x", None)
c = Customer(1, "Ann", home)
assert c.id == 1 and c.name == "Ann" and c.address == home
assert c == Customer(1, "Someone else", Address("x", "y")) and c != Customer(2, "Ann", home)
assert hash(c) == hash(Customer(1, "Z", Address("q", "r")))
assert (c == 1) is False and (c == home) is False and (c == None) is False and (c == "Ann") is False
customers = {c}
assert Customer(1, "other", home) in customers and Customer(2, "Ann", home) not in customers
assert c.rename("Anna") is None and c.name == "Anna"
assert c in customers and Customer(1, "Ann", home) in customers
new = Address("9 Hill Rd", "Goa")
assert c.move(new) is None and c.address == new and c in customers
assert len({c, Customer(1, "x", home), Customer(2, "y", home)}) == 2
d = {c: "vip"}
c.rename("Anne")
assert d[Customer(1, "?", home)] == "vip"
assert raises(AttributeError, setattr, c, 'id', 9) and c.id == 1
assert raises(ValueError, c.rename, "") and raises(ValueError, c.rename, "  ") and raises(ValueError, c.rename, 5) and c.name == "Anne"
assert raises(ValueError, c.move, "Goa") and raises(ValueError, c.move, None) and raises(ValueError, c.move, ("a", "b")) and c.address == new
assert raises(ValueError, Customer, 0, "a", home) and raises(ValueError, Customer, -1, "a", home) and raises(ValueError, Customer, 1.5, "a", home) and raises(ValueError, Customer, True, "a", home)
assert raises(ValueError, Customer, 1, "", home) and raises(ValueError, Customer, 1, 5, home) and raises(ValueError, Customer, 1, "a", "Goa") and raises(ValueError, Customer, 1, "a", None)
assert Customer(1, "a", home) != Customer(2, "a", home) and not (Customer(1, "a", home) != Customer(1, "b", new))
''',
    solution=r'''from dataclasses import dataclass


@dataclass(frozen=True)
class Address:
    street: str
    city: str

    def __post_init__(self):
        for value in (self.street, self.city):
            if type(value) is not str or not value.strip():
                raise ValueError("street and city must be non-empty strings")


def _name(value):
    if type(value) is not str or not value.strip():
        raise ValueError("name must be a non-empty string")
    return value


def _address(value):
    if not isinstance(value, Address):
        raise ValueError("address must be an Address")
    return value


class Customer:
    def __init__(self, id, name, address):
        if type(id) is not int or id < 1:
            raise ValueError("id must be a whole number of at least 1")
        self._id = id
        self._name = _name(name)
        self._address = _address(address)

    @property
    def id(self):
        return self._id

    @property
    def name(self):
        return self._name

    @property
    def address(self):
        return self._address

    def rename(self, name):
        self._name = _name(name)

    def move(self, address):
        self._address = _address(address)

    def __eq__(self, other):
        if not isinstance(other, Customer):
            return NotImplemented
        return self._id == other._id

    def __hash__(self):
        return hash(self._id)''',
    explanation=r'''The entity's equality and hash use **only the id**, which never changes, so a customer renamed or moved after being put in a set is still found there: the hash did not move. Had the hash used the name, renaming would lose the customer inside the set, which is the classic mutable-key bug.

`Address` is the opposite case: no identity, so *all* its fields are the identity, and it is frozen so the hash can never change. `@dataclass(frozen=True)` writes `__eq__`, `__hash__` and the blocked assignment for you; `__post_init__` adds the validation the dataclass does not give. Rule of thumb: a thing with an id is an entity; a thing described only by its content is a value object.''',
    hints=[
        r'''Use `@dataclass(frozen=True)` for the address and validate in `__post_init__`.''',
        r'''Customer `__eq__` and `__hash__` must use the id only.''',
        r'''Return `NotImplemented` from `__eq__` for other types.''',
    ],
),
]
