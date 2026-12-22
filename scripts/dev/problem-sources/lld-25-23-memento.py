# LLD 25.23 (Memento): a sealed snapshot of nested state, an undo/redo caretaker that works with any originator, and an all-or-nothing block that restores on error.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-23-memento.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/23-memento/README.md'

PROBLEMS = [
P(
    slug='memento-sealed-snapshot', title='Memento: A Snapshot Nothing Can Reach Into', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Save the state of an object that holds nested lists as a sealed memento: later edits cannot change it, it cannot be edited, and only its own object can restore it.',
    related=[
        {'slug': 'lld-game-save', 'why': 'Saving and loading a state.'},
        {'slug': 'lld-prototype-document', 'why': 'Copying nested state safely.'},
    ],
    statement=r'''Write `Settings`, an object that holds named values (which may be lists or dicts), and its memento.

- `Settings(**values)`: starts with a **copy** of the values (changing the lists you passed in afterwards must not change the object).
- `set(key, value)`: `key` must be a non-empty `str`, else `ValueError`; stores the value as given.
- `get(key, default=None)`: the stored value itself (so a nested list can be changed in place).
- `save()` returns a memento holding a **deep copy** of everything. Later changes to the object, including in-place changes to its nested lists, must not change the memento.
- `restore(memento)`: puts the saved state back. A memento made by a **different** `Settings` object raises `ValueError`; something that is not a memento raises `TypeError`. After a restore the object must not share nested values with the memento, so the same memento can be restored again later, and changes after one restore never leak into it.
- A memento cannot be changed: setting or adding an attribute on it raises `AttributeError`.

**Examples**

```python
s = Settings(tags=["a"])
m = s.save()
s.get("tags").append("b")
s.restore(m)
s.get("tags")   # ['a']
```''',
    starter=r'''class Settings:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = Settings(tags=["a"], theme="dark")
m = s.save()
s.get("tags").append("b")
s.set("theme", "light")
assert s.get("tags") == ["a", "b"] and s.get("theme") == "light"
s.restore(m)
assert s.get("tags") == ["a"] and s.get("theme") == "dark"
s.get("tags").append("c")
s.set("theme", "blue")
s.restore(m)
assert s.get("tags") == ["a"] and s.get("theme") == "dark"

source = ["x"]
t = Settings(items=source)
source.append("y")
assert t.get("items") == ["x"]
assert t.get("missing") is None and t.get("missing", 5) == 5 and t.get("items", 5) == ["x"]
assert Settings().get("a") is None

u = Settings(cfg={"a": [1, 2], "b": {"c": 3}})
before = u.save()
u.get("cfg")["a"].append(3)
u.get("cfg")["b"]["c"] = 4
after = u.save()
u.restore(before)
assert u.get("cfg") == {"a": [1, 2], "b": {"c": 3}}
u.restore(after)
assert u.get("cfg") == {"a": [1, 2, 3], "b": {"c": 4}}
u.restore(before)
assert u.get("cfg") == {"a": [1, 2], "b": {"c": 3}}

w = Settings(a=1)
w.set("b", 2)
saved = w.save()
w.set("a", 10)
w.set("c", 3)
w.restore(saved)
assert w.get("a") == 1 and w.get("b") == 2 and w.get("c") is None

v = Settings(a=1)
snap = v.save()
v.set("late", 1)
v.restore(snap)
assert v.get("late") is None

assert raises(AttributeError, setattr, m, "x", 1)
for name in dir(m):
    if not name.startswith("__"):
        assert raises(AttributeError, setattr, m, name, 1), name
assert raises(AttributeError, setattr, m, "_state", {}) and raises(AttributeError, setattr, m, "_owner", None)
other = Settings(a=1)
assert raises(ValueError, other.restore, m) and raises(ValueError, s.restore, other.save())
for bad in (None, {"a": 1}, "m", 5, s):
    assert raises(TypeError, s.restore, bad), bad
assert s.get("theme") == "dark"
k = Settings(a=1)
snapshot = k.save()
k.restore(snapshot)
k.set("a", 2)
k.restore(snapshot)
assert k.get("a") == 1
for key in ("", 5, None):
    assert raises(ValueError, k.set, key, 1), key
assert raises(ValueError, k.set, "", 1) and k.get("a") == 1
lst = [1]
k.set("l", lst)
lst.append(2)
assert k.get("l") == [1, 2] and k.get("l") is lst''',
    solution=r'''from copy import deepcopy


class _Memento:
    __slots__ = ("_owner", "_state")

    def __init__(self, owner, state):
        object.__setattr__(self, "_owner", owner)
        object.__setattr__(self, "_state", state)

    def __setattr__(self, name, value):
        raise AttributeError("a memento cannot be changed")


class Settings:
    def __init__(self, **values):
        self._data = deepcopy(values)

    def set(self, key, value):
        if type(key) is not str or not key:
            raise ValueError("a key must be a non-empty string")
        self._data[key] = value

    def get(self, key, default=None):
        return self._data.get(key, default)

    def save(self):
        return _Memento(self, deepcopy(self._data))

    def restore(self, memento):
        if not isinstance(memento, _Memento):
            raise TypeError("not a memento")
        if memento._owner is not self:
            raise ValueError("this memento belongs to another object")
        self._data = deepcopy(memento._state)''',
    explanation=r'''A memento has three jobs. It must **freeze** the state: a shallow copy would keep pointing at the same nested list, so `save` uses `deepcopy`. It must stay **sealed**: the outside gets an object it can hold and hand back but not edit, so every attribute assignment raises. And it must be **one-way**: `restore` copies out of the memento again, otherwise the object would keep working on the saved lists and quietly rewrite the snapshot.

The `_owner` check is the small design decision a reviewer asks about: handing a snapshot of one object to another would make that object's state a copy of someone else's, so it is refused with a `ValueError`, while a `TypeError` says "this is not a memento at all".''',
    hints=[
        r'''Use `copy.deepcopy` both when saving and when restoring.''',
        r'''Give the memento `__slots__` and a `__setattr__` that always raises; fill it with `object.__setattr__`.''',
        r'''Store the owner in the memento and compare it with `is` in `restore`.''',
    ],
),
P(
    slug='memento-undo-history', title='Memento: An Undo/Redo History for Any Object', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='A caretaker that stores mementos from any originator with save() and restore(), with undo, redo, a size limit, and a redo list that a new edit discards.',
    related=[
        {'slug': 'bounded-undo-editor', 'why': 'The same idea inside an editor.'},
        {'slug': 'undo-redo-commands', 'why': 'Compare with storing actions instead of states.'},
    ],
    statement=r'''Write `History(originator, limit)`, a caretaker that knows nothing about what the originator holds.

The originator is any object with `save()` (returns a memento) and `restore(memento)`. If either is missing or not callable raise `TypeError`. `limit` is the largest number of undo steps to keep: it must be an `int` of at least 1 (not `bool`), else `ValueError`.

- On creation the history takes a first snapshot of the originator.
- `commit()`: call it **after** a change. It discards any redo states, stores a new snapshot, and drops the oldest snapshot if more than `limit` undo steps would be kept.
- `undo()`: if there is an earlier snapshot, restore it and return `True`; otherwise return `False` and change nothing.
- `redo()`: the same in the other direction.
- `can_undo()` and `can_redo()` return `True` or `False`.

**Examples**

```python
doc = Doc("a"); h = History(doc, 3)
doc.text = "ab"; h.commit()
h.undo()   # True, doc.text == "a"
h.redo()   # True, doc.text == "ab"
```''',
    starter=r'''class History:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Doc:
    def __init__(self, text=""):
        self.text = text
        self.saves = 0
        self.restores = 0
    def save(self):
        self.saves += 1
        return self.text
    def restore(self, memento):
        self.restores += 1
        self.text = memento

def edit(doc, history, text):
    doc.text = text
    history.commit()

doc = Doc("a")
h = History(doc, 3)
assert doc.saves == 1 and doc.restores == 0
assert h.can_undo() is False and h.can_redo() is False
assert h.undo() is False and h.redo() is False and doc.text == "a" and doc.restores == 0
edit(doc, h, "ab")
assert h.can_undo() is True and h.can_redo() is False and doc.saves == 2
assert h.undo() is True and doc.text == "a" and h.can_undo() is False and h.can_redo() is True
assert h.redo() is True and doc.text == "ab" and h.can_redo() is False and h.can_undo() is True
assert h.redo() is False and doc.text == "ab"
edit(doc, h, "abc")
edit(doc, h, "abcd")
assert h.undo() and h.undo() and h.undo() and doc.text == "a"
assert h.undo() is False and doc.text == "a"
assert h.redo() and doc.text == "ab" and h.redo() and doc.text == "abc" and h.redo() and doc.text == "abcd" and h.redo() is False

assert h.undo() and doc.text == "abc"
edit(doc, h, "abX")
assert h.can_redo() is False and h.redo() is False and doc.text == "abX"
assert h.undo() and doc.text == "abc" and h.undo() and doc.text == "ab" and h.undo() and doc.text == "a" and h.undo() is False

d2 = Doc("0")
h2 = History(d2, 2)
for text in ("1", "2", "3", "4"):
    edit(d2, h2, text)
assert h2.undo() and d2.text == "3" and h2.undo() and d2.text == "2"
assert h2.undo() is False and d2.text == "2" and h2.can_undo() is False
assert h2.redo() and h2.redo() and d2.text == "4" and h2.redo() is False

d3 = Doc("x")
h3 = History(d3, 1)
edit(d3, h3, "y")
edit(d3, h3, "z")
assert h3.undo() and d3.text == "y" and h3.undo() is False and h3.redo() and d3.text == "z"

d4 = Doc("p")
h4 = History(d4, 5)
edit(d4, h4, "q")
assert h4.undo() and h4.undo() is False
before = d4.restores
assert h4.undo() is False and d4.restores == before
assert h4.redo() and h4.redo() is False and d4.restores == before + 1

d5 = Doc("a")
h5 = History(d5, 3)
edit(d5, h5, "b")
h5.undo()
edit(d5, h5, "c")
edit(d5, h5, "d")
assert h5.undo() and h5.undo() and d5.text == "a" and h5.undo() is False
assert h5.redo() and d5.text == "c" and h5.redo() and d5.text == "d" and h5.redo() is False

d6 = Doc("m")
h6 = History(d6, 2)
edit(d6, h6, "n")
edit(d6, h6, "o")
edit(d6, h6, "p")
edit(d6, h6, "q")
assert h6.undo() and h6.undo() and d6.text == "o" and h6.can_undo() is False and h6.can_redo() is True
class RestoreOnly:
    def restore(self, memento):
        pass
class Half:
    def save(self):
        return 1
class Bare:
    pass
class NotCallable:
    save = 1
    restore = 2
for bad in (Half(), RestoreOnly(), Bare(), NotCallable(), None, 5):
    assert raises(TypeError, History, bad, 3), bad
for limit in (0, -1, 2.0, True, "3", None):
    assert raises(ValueError, History, Doc(), limit), limit
assert History(Doc(), 1).can_undo() is False''',
    solution=r'''class History:
    def __init__(self, originator, limit):
        if not callable(getattr(originator, "save", None)) or not callable(getattr(originator, "restore", None)):
            raise TypeError("the originator needs save() and restore()")
        if type(limit) is not int or limit < 1:
            raise ValueError("limit must be an int of at least 1")
        self._originator = originator
        self._limit = limit
        self._states = [originator.save()]
        self._pos = 0

    def commit(self):
        del self._states[self._pos + 1:]
        self._states.append(self._originator.save())
        if len(self._states) > self._limit + 1:
            del self._states[0]
        self._pos = len(self._states) - 1

    def can_undo(self):
        return self._pos > 0

    def can_redo(self):
        return self._pos < len(self._states) - 1

    def undo(self):
        if not self.can_undo():
            return False
        self._pos -= 1
        self._originator.restore(self._states[self._pos])
        return True

    def redo(self):
        if not self.can_redo():
            return False
        self._pos += 1
        self._originator.restore(self._states[self._pos])
        return True''',
    explanation=r'''The caretaker keeps a list of mementos and a position in it, and never looks inside them: all it needs from the originator is `save` and `restore`. That is why the same `History` works for a text editor, a drawing or a game.

Two rules are the classic mistakes. A new `commit` after an undo must cut off the old future (`del states[pos + 1:]`), otherwise redo would bring back a state that no longer follows from the current one. And the limit counts **undo steps**, so `limit` steps need `limit + 1` stored snapshots (the current one plus the ones to go back to). Dropping the oldest one keeps memory bounded.''',
    hints=[
        r'''Keep a list of mementos and an index of the current one.''',
        r'''In `commit`, delete everything after the current index before appending.''',
        r'''To keep `limit` undo steps you need `limit + 1` stored snapshots.''',
    ],
),
P(
    slug='memento-atomic-block', title='Memento: A Block That Rolls Back When It Fails', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='A context manager that snapshots several objects on entry and restores all of them if the block raises, without hiding the error.',
    related=[
        {'slug': 'bounded-undo-editor', 'why': 'Another use of saved state.'},
        {'slug': 'lld-game-save', 'why': 'Restoring a state from a snapshot.'},
    ],
    statement=r'''Write `Atomic(*objects)`, a context manager for all-or-nothing changes.

- Every object must have callable `save()` and `restore(memento)`, else `TypeError`; with no objects at all raise `ValueError`.
- On `__enter__` it takes a snapshot of every object, **at that moment** (not when `Atomic` was created) and returns itself.
- If the block ends normally, nothing is restored.
- If the block raises (any exception), `__exit__` restores every object to its snapshot, in the **reverse** order of the arguments, and lets the exception continue (`__exit__` returns a false value).
- The same `Atomic` can be used again: each `with` takes new snapshots.

**Examples**

```python
with Atomic(a, b):
    a.balance -= 50
    raise RuntimeError("b is frozen")
# a.balance is back to its old value and the RuntimeError still propagates
```''',
    starter=r'''class Atomic:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

order = []

class Account:
    def __init__(self, name, balance):
        self.name = name
        self.balance = balance
    def save(self):
        return self.balance
    def restore(self, memento):
        order.append(self.name)
        self.balance = memento

a, b = Account("a", 100), Account("b", 20)

def transfer(src, dst, amount, fail=False):
    with Atomic(src, dst):
        src.balance -= amount
        if fail:
            raise RuntimeError("dst is frozen")
        dst.balance += amount

transfer(a, b, 30)
assert (a.balance, b.balance) == (70, 50) and order == []
assert raises(RuntimeError, transfer, a, b, 30, True)
assert (a.balance, b.balance) == (70, 50) and order == ["b", "a"]

order.clear()
c = Account("c", 1)
d = Account("d", 2)
e = Account("e", 3)
try:
    with Atomic(c, d, e):
        c.balance, d.balance, e.balance = 10, 20, 30
        raise KeyError("boom")
except KeyError as error:
    assert error.args == ("boom",)
assert (c.balance, d.balance, e.balance) == (1, 2, 3) and order == ["e", "d", "c"]

order.clear()
with Atomic(c):
    c.balance = 99
assert c.balance == 99 and order == []

late = Account("late", 5)
block = Atomic(late)
late.balance = 6
try:
    with block:
        late.balance = 7
        raise ValueError("x")
except ValueError:
    pass
assert late.balance == 6

block2 = Atomic(late)
with block2:
    late.balance = 10
assert late.balance == 10
try:
    with block2:
        late.balance = 11
        raise ValueError("y")
except ValueError:
    pass
assert late.balance == 10
with block2 as same:
    assert same is block2
assert block2.__exit__(None, None, None) in (None, False)

class Boom(BaseException):
    pass

f = Account("f", 1)
try:
    with Atomic(f):
        f.balance = 2
        raise Boom()
except Boom:
    pass
assert f.balance == 1

class Stop(Exception):
    pass

def swallowed():
    with Atomic(f):
        f.balance = 5
        raise Stop()
assert raises(Stop, swallowed) and f.balance == 1

g = Account("g", 7)
with Atomic(g):
    pass
assert g.balance == 7
class RestoreOnly:
    def restore(self, memento):
        pass
class Half:
    def save(self):
        return 1
class NotCallable:
    save = 1
    restore = 2
for bad in (Half(), RestoreOnly(), object(), NotCallable(), None, 5):
    assert raises(TypeError, Atomic, bad), bad
assert raises(TypeError, Atomic, a, bad) and raises(ValueError, Atomic)
class Slow:
    def __init__(self):
        self.value = 1
        self.saves = 0
    def save(self):
        self.saves += 1
        return self.value
    def restore(self, memento):
        self.value = memento
s = Slow()
at = Atomic(s)
assert s.saves == 0
with at:
    assert s.saves == 1
with at:
    assert s.saves == 2''',
    solution=r'''class Atomic:
    def __init__(self, *objects):
        if not objects:
            raise ValueError("give at least one object")
        for obj in objects:
            if not callable(getattr(obj, "save", None)) or not callable(getattr(obj, "restore", None)):
                raise TypeError("every object needs save() and restore()")
        self._objects = objects
        self._snapshots = []

    def __enter__(self):
        self._snapshots = [(obj, obj.save()) for obj in self._objects]
        return self

    def __exit__(self, exc_type, exc, traceback):
        if exc_type is not None:
            for obj, memento in reversed(self._snapshots):
                obj.restore(memento)
        self._snapshots = []
        return False''',
    explanation=r'''This is the memento used as a transaction. The `with` block is the caretaker: it takes the snapshots when the block starts and either throws them away (success) or hands them back (failure). The objects do not know they are in a transaction; they only provide `save` and `restore`.

Three details matter. Snapshots are taken in `__enter__`, so a block that is reused, or created long before it is entered, always protects the state of **now**. Restoring in reverse order is the safe habit when later objects may depend on earlier ones. And `__exit__` returns a false value so the original error keeps travelling up; an atomic block that swallowed errors would hide the failure it just undid.''',
    hints=[
        r'''Take the snapshots in `__enter__`, as a list of `(object, memento)` pairs.''',
        r'''In `__exit__`, restore only when `exc_type is not None`, walking the list backwards.''',
        r'''Return `False` (or `None`) from `__exit__` so the exception continues.''',
    ],
),
]
