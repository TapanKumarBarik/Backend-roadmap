# LLD 34.3 (Liskov Substitution): a checker for subtypes that tighten a contract, a bounded stack that still keeps the Stack contract, and a read-only base with an editable child.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-34-03-lsp.py
LECTURE = 'lld/34-solid-in-depth/03-liskov-substitution-principle/README.md'

PROBLEMS = [
P(
    slug='lsp-find-contract-violations', title='LSP: Find the Inputs Where a Child Breaks the Parent', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Run a parent and a child function over sample inputs and report where the child raises on input the parent accepts, or breaks the promised result.',
    related=[
        {'slug': 'lsp-substitution-checker', 'why': 'A checker for whole classes.'},
        {'slug': 'python-solid-lsp-shapes', 'why': 'A subtype that breaks a promise.'},
    ],
    statement=r'''A child may accept **more** than its parent and promise **more**, never less. Write a function that finds where it does not.

`find_violations(parent, child, inputs, post=None)`

- `parent` and `child` are callables that take one argument; `inputs` is a list or tuple of sample inputs; `post` is `None` or a callable `post(x, result)` that says whether a result keeps the promise.
- For each input `x`, in order:
  - If `parent(x)` **raises**, skip `x`: the parent never promised to handle it, so the child may do anything.
  - Otherwise call `child(x)`. If it raises, report `(x, "raises")`: the child **tightened the precondition**.
  - If it returns and `post` is given, check `post(x, result)`. If that is falsy (or raises), report `(x, "postcondition")`: the child **weakened the promise**.
- Return the list of reports in input order. One input gives at most one report.
- `TypeError` if `parent` or `child` is not callable, if `post` is neither `None` nor callable, or if `inputs` is not a list or tuple.

**Example**

```python
def parent(n): return n * 2
def child(n):
    if n < 0:
        raise ValueError("no negatives")
    return n * 2
find_violations(parent, child, [3, -1, 0])    # [(-1, 'raises')]
```''',
    starter=r'''def find_violations(parent, child, inputs, post=None):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def parent(n):
    return n * 2

def strict_child(n):
    if n < 0:
        raise ValueError("no negatives")
    return n * 2

def same_child(n):
    return n * 2

def wide_child(n):
    return n * 2 if isinstance(n, (int, float)) else 0

assert find_violations(parent, strict_child, [3, -1, 0]) == [(-1, "raises")]
assert find_violations(parent, same_child, [3, -1, 0]) == []
assert find_violations(parent, strict_child, []) == []
assert find_violations(parent, strict_child, (-5, 4, -2)) == [(-5, "raises"), (-2, "raises")]
def int_only(n):
    if not isinstance(n, int):
        raise TypeError("ints only")
    return n + 1
def anything(n):
    return n + 1 if isinstance(n, int) else "n/a"
assert find_violations(int_only, anything, [1, "a", 2.5]) == []
assert find_violations(anything, int_only, [1, "a", 2.5]) == [("a", "raises"), (2.5, "raises")]
def positive(x, result):
    return result > 0
def lazy_child(n):
    return n * 2 if n > 0 else 0
def lazy_parent(n):
    return abs(n * 2) + 1
assert find_violations(lazy_parent, lazy_child, [2, 0, -3], positive) == [(0, "postcondition"), (-3, "postcondition")]
assert find_violations(lazy_parent, lazy_child, [2, 0, -3]) == []
assert find_violations(lazy_parent, lazy_child, [2], positive) == []
assert find_violations(parent, same_child, [1, 2], lambda x, r: r == x * 2) == []
assert find_violations(parent, same_child, [1, 2], lambda x, r: r == x * 3) == [(1, "postcondition"), (2, "postcondition")]
def boom_post(x, result):
    raise RuntimeError("bad check")
assert find_violations(parent, same_child, [1], boom_post) == [(1, "postcondition")]
def picky_parent(n):
    if n == 0:
        raise ZeroDivisionError("parent refuses 0")
    return 10 // n
def reckless_child(n):
    return 10 // n if n != 0 else None
assert find_violations(picky_parent, reckless_child, [0, 5]) == []
assert find_violations(picky_parent, picky_parent, [0, 5]) == []
def both_fail_child(n):
    raise ValueError("always")
assert find_violations(parent, both_fail_child, [1, 2], lambda x, r: False) == [(1, "raises"), (2, "raises")]
assert find_violations(picky_parent, both_fail_child, [0]) == []
calls = []
def spy_child(n):
    calls.append(n)
    return n
find_violations(picky_parent, spy_child, [0, 4])
assert calls == [4]
assert raises(TypeError, find_violations, "x", same_child, [1]) and raises(TypeError, find_violations, parent, None, [1])
assert raises(TypeError, find_violations, parent, same_child, [1], "post") and raises(TypeError, find_violations, parent, same_child, "123") and raises(TypeError, find_violations, parent, same_child, None)
assert raises(TypeError, find_violations, parent, same_child, {1, 2}) and raises(TypeError, find_violations, parent, same_child, 5)''',
    solution=r'''def find_violations(parent, child, inputs, post=None):
    if not callable(parent) or not callable(child):
        raise TypeError("parent and child must be callable")
    if post is not None and not callable(post):
        raise TypeError("post must be None or callable")
    if not isinstance(inputs, (list, tuple)):
        raise TypeError("inputs must be a list or a tuple")
    found = []
    for x in inputs:
        try:
            parent(x)
        except Exception:
            continue
        try:
            result = child(x)
        except Exception:
            found.append((x, "raises"))
            continue
        if post is not None:
            try:
                kept = bool(post(x, result))
            except Exception:
                kept = False
            if not kept:
                found.append((x, "postcondition"))
    return found''',
    explanation=r'''This is the contract rule in code. **Preconditions may be weakened, never strengthened**: if the parent accepts `-1` and the child raises, then any caller written against the parent breaks the moment it is handed the child. That is the `"raises"` report. **Postconditions may be strengthened, never weakened**: the child may promise more than the parent, but a result that no longer satisfies the agreed check is the `"postcondition"` report.

The one skipped case matters as much as the reports. When the parent itself raises, the input was never inside the contract, so the child is free to handle it any way it likes; reporting it would blame the child for being more tolerant, which is allowed. Notice that `parent(x)` is called only to find out whether the input is in the contract; the child is judged against the promise, not against the parent's exact value.''',
    hints=[
        r'''Call the parent first inside `try`; if it raises, `continue` to the next input.''',
        r'''Wrap both the child call and the `post` call in `try`: a raising `post` means the promise was not kept.''',
        r'''Validate the arguments before the loop: `inputs` must be a list or a tuple.''',
    ],
),
P(
    slug='lsp-bounded-stack', title='LSP: A Bounded Stack That Never Refuses a Push', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Subclass Stack as BoundedStack without strengthening the contract: push never raises, so a full stack drops its oldest item instead of refusing.',
    related=[
        {'slug': 'lsp-substitution-checker', 'why': 'Check a subclass against a contract.'},
        {'slug': 'lru-cache', 'why': 'Another structure that drops its oldest entry.'},
    ],
    statement=r'''Code written for `Stack` calls `push` and expects it to work. A `BoundedStack` that **raises when full** would break that code, which is exactly what Liskov forbids. Write both classes so the child keeps the parent's promises.

**`Stack`**

- `push(x)`: adds `x` (any value, including `None`); it never raises.
- `pop()`: removes and returns the most recently pushed item; on an empty stack raise `IndexError`.
- `peek()`: returns the top without removing it; `IndexError` when empty.
- `size()`: the number of items.

**`BoundedStack(Stack)`**

- `BoundedStack(limit)`: `limit` must be an `int` that is not a `bool` (`TypeError`) and at least 1 (`ValueError`).
- It is a `Stack` in every other respect. When a push would make the stack larger than `limit`, it **drops the oldest item** (the bottom) so the newest `limit` items remain. `push` still never raises.

**Example**

```python
b = BoundedStack(2)
for x in (1, 2, 3):
    b.push(x)
b.size(), b.pop(), b.pop()      # (2, 3, 2)
```''',
    starter=r'''class Stack:
    ...


class BoundedStack(Stack):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def contract(s):
    assert s.size() == 0
    assert raises(IndexError, s.pop) and raises(IndexError, s.peek)
    s.push(1)
    s.push(2)
    assert s.size() == 2 and s.peek() == 2 and s.size() == 2
    assert s.pop() == 2 and s.size() == 1 and s.peek() == 1
    s.push(None)
    assert s.peek() is None and s.size() == 2
    assert s.pop() is None and s.pop() == 1
    assert s.size() == 0 and raises(IndexError, s.pop)
    assert s.push("again") is None and s.pop() == "again"

contract(Stack())
contract(BoundedStack(5))
contract(BoundedStack(2))
assert isinstance(BoundedStack(3), Stack)
b = BoundedStack(3)
for x in range(1, 6):
    assert b.push(x) is None
assert b.size() == 3 and b.peek() == 5
assert [b.pop(), b.pop(), b.pop()] == [5, 4, 3]
assert b.size() == 0 and raises(IndexError, b.pop)
one = BoundedStack(1)
one.push("a")
one.push("b")
assert one.size() == 1 and one.peek() == "b" and one.pop() == "b" and raises(IndexError, one.pop)
c = BoundedStack(3)
c.push(1)
c.push(2)
assert c.size() == 2
c.push(3)
assert c.size() == 3
c.pop()
c.push(9)
assert c.size() == 3 and c.pop() == 9 and c.pop() == 2 and c.pop() == 1
d = BoundedStack(2)
d.push("x")
d.push("y")
d.push("z")
d.pop()
assert d.size() == 1 and d.peek() == "y"
s1, s2 = Stack(), Stack()
s1.push(1)
assert s2.size() == 0 and s1.size() == 1
t1, t2 = BoundedStack(2), BoundedStack(2)
t1.push(1)
assert t2.size() == 0
assert raises(ValueError, BoundedStack, 0) and raises(ValueError, BoundedStack, -3)
assert raises(TypeError, BoundedStack, True) and raises(TypeError, BoundedStack, 2.5) and raises(TypeError, BoundedStack, "3") and raises(TypeError, BoundedStack, None)
big = Stack()
for x in range(1000):
    big.push(x)
assert big.size() == 1000 and big.pop() == 999''',
    solution=r'''class Stack:
    def __init__(self):
        self._items = []

    def push(self, x):
        self._items.append(x)

    def pop(self):
        if not self._items:
            raise IndexError("pop from an empty stack")
        return self._items.pop()

    def peek(self):
        if not self._items:
            raise IndexError("peek at an empty stack")
        return self._items[-1]

    def size(self):
        return len(self._items)


class BoundedStack(Stack):
    def __init__(self, limit):
        if type(limit) is not int:
            raise TypeError("limit must be an int")
        if limit < 1:
            raise ValueError("limit must be at least 1")
        super().__init__()
        self._limit = limit

    def push(self, x):
        super().push(x)
        if len(self._items) > self._limit:
            del self._items[0]''',
    explanation=r'''The base class made a promise: `push` always works. A bounded child that raises `OverflowError` when full would **strengthen the precondition** (callers must now check capacity first), and every function written against `Stack` would need an `isinstance` check to stay safe. Dropping the oldest item keeps the promise that `push` succeeds and the newest item is on top.

It is an honest trade: the child is allowed to forget old items because "keep everything" was never in the parent's contract, only "pop returns the latest push". If a caller truly needs everything kept, a bounded stack is the wrong type for that caller, and the fix is not to subclass but to ask for a type with a different promise.''',
    hints=[
        r'''The child only needs to override `push`: call the parent's `push`, then trim.''',
        r'''Trim from the bottom of the list (`del self._items[0]`) so the newest items stay.''',
        r'''Validate `limit` with `type(limit) is not int` first, so `True` is rejected.''',
    ],
),
P(
    slug='lsp-readonly-inventory', title='LSP: Read-Only Base, Editable Child', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Put the read methods in the base class and the write methods in the child, so code that only reads works with both and nothing has to raise NotImplementedError.',
    related=[
        {'slug': 'python-solid-lsp-shapes', 'why': 'Another hierarchy fixed by moving methods down.'},
        {'slug': 'python-solid-isp-role-protocols', 'why': 'Roles instead of one fat base.'},
    ],
    statement=r'''If an `Inventory` base class had `add` and a read-only snapshot subclass raised in `add`, every caller would have to ask which kind it holds. Fix the hierarchy by putting only the **read** operations in the base.

**`Inventory`** (read only)

- `Inventory(counts=None)`: `counts` is `None` or a dict from item name (non-empty string, else `ValueError`) to a count (an `int`, not a `bool`, else `TypeError`; at least 1, else `ValueError`). The constructor copies what it is given.
- `count(item)`: how many of `item`; `0` for an item that is not there.
- `items()`: the item names, sorted.
- `total()`: the sum of all counts.

**`EditableInventory(Inventory)`**

- `add(item, n=1)`: `item` a non-empty string (`ValueError`), `n` an `int` that is not a `bool` (`TypeError`), at least 1 (`ValueError`).
- `remove(item, n=1)`: same checks on `n`; removing more than is there raises `ValueError` and changes nothing. An item whose count reaches 0 disappears from `items()`.
- `snapshot()`: returns a plain `Inventory` copy that later edits do **not** change.

**`summary(inv)`**: takes any `Inventory` and returns a sorted list of `"item:count"` strings, using only the base class's read methods.

`Inventory` itself must not have `add` or `remove`.''',
    starter=r'''class Inventory:
    ...


class EditableInventory(Inventory):
    ...


def summary(inv):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

base = Inventory({"pear": 1, "apple": 2})
assert base.count("apple") == 2 and base.count("pear") == 1 and base.count("fig") == 0
assert base.items() == ["apple", "pear"] and base.total() == 3
assert Inventory().items() == [] and Inventory().total() == 0 and Inventory(None).count("x") == 0 and Inventory({}).items() == []
src = {"a": 1}
copy_of = Inventory(src)
src["a"] = 99
src["b"] = 5
assert copy_of.count("a") == 1 and copy_of.items() == ["a"]
assert not hasattr(Inventory, "add") and not hasattr(Inventory(), "remove") and not hasattr(Inventory, "snapshot")
assert summary(base) == ["apple:2", "pear:1"] and summary(Inventory()) == []
e = EditableInventory({"apple": 2})
assert isinstance(e, Inventory) and e.count("apple") == 2
e.add("pear")
e.add("pear", 3)
e.add("fig", 2)
assert e.count("pear") == 4 and e.items() == ["apple", "fig", "pear"] and e.total() == 8
assert summary(e) == ["apple:2", "fig:2", "pear:4"]
e.remove("pear", 3)
assert e.count("pear") == 1
e.add("pear", 3)
e.remove("pear", 4)
assert e.items() == ["apple", "fig"] and e.count("pear") == 0 and e.total() == 4
e.remove("apple")
assert e.count("apple") == 1
assert raises(ValueError, e.remove, "apple", 2) and e.count("apple") == 1
assert raises(ValueError, e.remove, "kiwi") and raises(ValueError, e.remove, "kiwi", 1) and e.items() == ["apple", "fig"]
snap = e.snapshot()
e.add("apple", 10)
e.remove("fig", 2)
assert type(snap) is Inventory and snap.items() == ["apple", "fig"] and snap.count("apple") == 1 and snap.count("fig") == 2
assert summary(snap) == ["apple:1", "fig:2"] and summary(e) == ["apple:11"]
assert not hasattr(snap, "add")
e2 = EditableInventory()
e2.add("x")
assert EditableInventory().total() == 0 and e2.total() == 1
assert raises(ValueError, Inventory, {"": 1}) and raises(ValueError, Inventory, {3: 1}) and raises(ValueError, Inventory, {"a": 0}) and raises(ValueError, Inventory, {"a": -2})
assert raises(TypeError, Inventory, {"a": True}) and raises(TypeError, Inventory, {"a": 1.5}) and raises(TypeError, Inventory, {"a": "2"})
assert raises(ValueError, e.add, "", 1) and raises(ValueError, e.add, 5, 1) and raises(ValueError, e.add, "z", 0) and raises(ValueError, e.add, "z", -1)
assert raises(TypeError, e.add, "z", True) and raises(TypeError, e.add, "z", 1.0) and raises(TypeError, e.add, "z", "1")
assert raises(ValueError, e.remove, "apple", 0) and raises(TypeError, e.remove, "apple", True) and raises(TypeError, e.remove, "apple", 0.5)
assert e.count("z") == 0 and e.count("apple") == 11
assert [summary(x) for x in (Inventory({"k": 1}), EditableInventory({"k": 1}))] == [["k:1"], ["k:1"]]''',
    solution=r'''class Inventory:
    def __init__(self, counts=None):
        self._counts = {}
        for item, n in (counts or {}).items():
            self._check_item(item)
            self._check_n(n)
            self._counts[item] = n

    @staticmethod
    def _check_item(item):
        if not isinstance(item, str) or not item:
            raise ValueError("item must be a non-empty string")

    @staticmethod
    def _check_n(n):
        if type(n) is not int:
            raise TypeError("count must be an int")
        if n < 1:
            raise ValueError("count must be at least 1")

    def count(self, item):
        return self._counts.get(item, 0)

    def items(self):
        return sorted(self._counts)

    def total(self):
        return sum(self._counts.values())


class EditableInventory(Inventory):
    def add(self, item, n=1):
        self._check_item(item)
        self._check_n(n)
        self._counts[item] = self.count(item) + n

    def remove(self, item, n=1):
        self._check_item(item)
        self._check_n(n)
        have = self.count(item)
        if n > have:
            raise ValueError("not enough " + item)
        if n == have:
            del self._counts[item]
        else:
            self._counts[item] = have - n

    def snapshot(self):
        return Inventory(self._counts)


def summary(inv):
    return [item + ":" + str(inv.count(item)) for item in inv.items()]''',
    explanation=r'''The unsafe design is a base class with `add` and `remove` and a "frozen" child that raises in them. Any function that takes an `Inventory` might hit that exception, so callers start writing `isinstance` checks, which is the smell Liskov warns about. The fix is to **put in the base only what every child can honour**: reading. `summary` accepts an `Inventory` and works for the editable child and for the plain snapshot, because it uses nothing but `count` and `items`.

Writing is a stronger capability, so it lives in the child that can really do it, and `snapshot` hands back the weaker type. Moving methods down the hierarchy costs nothing at run time and removes every `NotImplementedError` from the design.''',
    hints=[
        r'''Only the read methods go in `Inventory`; `add`, `remove` and `snapshot` belong to the child.''',
        r'''Copy the dict you are given, and again in `snapshot`, so nobody shares your storage.''',
        r'''Check `n > have` before changing anything, so a failed `remove` changes nothing.''',
    ],
),
]
