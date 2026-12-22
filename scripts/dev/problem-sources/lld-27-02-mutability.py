# LLD 27.2 (Mutability, identity and copying): a deep copy written by hand, a report of what a shallow copy still shares, and a store whose snapshots do not change afterwards.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-02-mutability.py
LECTURE = 'lld/27-python-interview/02-mutability-identity-and-copying/README.md'

PROBLEMS = [
P(
    slug='py-deep-copy-by-hand', title='Write copy.deepcopy for Lists, Dicts, Sets and Tuples', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Copy a nested structure so nothing mutable is shared with the original, keep shared references shared, and survive a list that contains itself.',
    related=[
        {'slug': 'independent-settings', 'why': 'The simple case: copy so settings do not leak.'},
        {'slug': 'immutable-client-options', 'why': 'The other answer: make it so it cannot change.'},
    ],
    statement=r'''Write `deep_copy(obj)` for `list`, `dict`, `set` and `tuple` (without using the `copy` module).

- `int`, `float`, `complex`, `bool`, `str`, `bytes`, `None` and `range` are immutable: return the **same** object.
- A new `list`, `dict` or `set` is built, and everything inside is copied the same way (dict keys and set members too).
- A `tuple` is copied element by element, **but if nothing inside it needed copying, return the very same tuple** (a tuple of numbers has nothing to protect).
- **Shared references stay shared**: if the original holds one list twice, the copy holds one (new) list twice.
- **Cycles work**: a list that contains itself copies to a new list that contains itself.
- Any other type raises `TypeError`.

**Example**

```python
x = [1]
c = deep_copy([x, x])
c[0] is c[1] and c[0] is not x    # True
```''',
    starter=r'''def deep_copy(obj):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

for atom in (1, 2.5, "s", b"b", None, True, 3j, range(3), "", 10**30):
    assert deep_copy(atom) is atom
orig = [1, [2, 3], {"k": [4]}]
c = deep_copy(orig)
assert c == orig and c is not orig and c[1] is not orig[1] and c[2] is not orig[2] and c[2]["k"] is not orig[2]["k"]
c[1].append(9)
c[2]["k"].append(9)
assert orig == [1, [2, 3], {"k": [4]}]
x = [1]
d = deep_copy([x, x, {"a": x}])
assert d[0] is d[1] and d[0] is not x and d[2]["a"] is d[0]
cyc = []
cyc.append(cyc)
cyc.append(1)
cc = deep_copy(cyc)
assert cc is not cyc and cc[0] is cc and cc[1] == 1
dd = {}
dd["me"] = dd
d2 = deep_copy(dd)
assert d2 is not dd and d2["me"] is d2
t = (1, 2, "x")
assert deep_copy(t) is t and deep_copy(()) == ()
nested = (1, (2, 3))
assert deep_copy(nested) is nested
mixed = (1, [2])
m = deep_copy(mixed)
assert m == mixed and m is not mixed and m[1] is not mixed[1] and type(m) is tuple
s = {1, (2, 3), "z"}
s2 = deep_copy(s)
assert s2 == s and s2 is not s and type(s2) is set
key = (1, 2)
dk = deep_copy({key: [1]})
assert dk == {key: [1]} and dk[key] is not None and list(dk)[0] is key
tt = (1, [2])
ct = deep_copy([tt, tt])
assert ct[0] is ct[1] and ct[0] is not tt and ct[0][1] is not tt[1]
src = [1]
assert deep_copy(src) is not deep_copy(src)

class MyList(list):
    pass

lst = [1, 2, 3]
assert deep_copy(lst) == lst and deep_copy(lst) is not lst and deep_copy([]) == [] and deep_copy({}) == {} and deep_copy(set()) == set()
assert raises(TypeError, deep_copy, MyList([1])) and raises(TypeError, deep_copy, object()) and raises(TypeError, deep_copy, [object()]) and raises(TypeError, deep_copy, lambda: 1)''',
    solution=r'''_ATOMS = (int, float, complex, str, bytes, bool, type(None), range)


def _copy(obj, memo):
    if isinstance(obj, _ATOMS):
        return obj
    key = id(obj)
    if key in memo:
        return memo[key]
    kind = type(obj)
    if kind is list:
        new = []
        memo[key] = new
        for item in obj:
            new.append(_copy(item, memo))
        return new
    if kind is dict:
        new = {}
        memo[key] = new
        for k, v in obj.items():
            new[_copy(k, memo)] = _copy(v, memo)
        return new
    if kind is set:
        new = set()
        memo[key] = new
        for item in obj:
            new.add(_copy(item, memo))
        return new
    if kind is tuple:
        items = [_copy(item, memo) for item in obj]
        if all(a is b for a, b in zip(items, obj)):
            new = obj
        else:
            new = tuple(items)
        memo[key] = new
        return new
    raise TypeError("cannot copy " + kind.__name__)


def deep_copy(obj):
    return _copy(obj, {})''',
    explanation=r'''Three details make a deep copy more than "recurse on everything".

**The memo** (a dict from `id` of the original to its copy) does two jobs: a reference used twice is copied once, so the copy keeps the same sharing as the original, and a structure that contains itself finds its own half-built copy in the memo instead of recursing forever. The new container is stored in the memo **before** its items are copied, which is what breaks the cycle.

**Immutable things are not copied.** Copying `5` or `"s"` would only waste memory, and a tuple whose items did not change can be returned as it is, exactly as `copy.deepcopy` does.''',
    hints=[
        r'''Keep a dict from `id(original)` to the copy, and look in it first.''',
        r'''Put the new list or dict in the memo before filling it; that is what lets a cycle end.''',
        r'''For a tuple, copy the items, and return the original tuple when every item came back as the same object.''',
    ],
),
P(
    slug='py-shared-parts-report', title='What Does a Shallow Copy Still Share?', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Compare an original with its copy and report the paths where both still hold the very same mutable object.',
    related=[
        {'slug': 'count-distinct-objects', 'why': 'Identity compared with equality.'},
        {'slug': 'independent-settings', 'why': 'Copy so that nothing leaks.'},
    ],
    statement=r'''After `copy.copy`, the new list is a different object but its items are the **same** objects. Write `shared_parts(a, b)` that walks two structures in parallel and returns the paths where both hold the same **mutable** object (`list`, `dict` or `set`).

Walking rules:

- if `a is b` and it is a list, dict or set, report that path and do **not** look inside it;
- two lists (or two tuples) of the **same length** are compared item by item, path `[0]`, `[1]`...; with different lengths, stop there;
- two dicts are compared on the keys they **both** have, in the order of `repr(key)`, path `['k']` (use `repr(key)` inside the brackets);
- paths are joined: `[0]['k'][2]`; the root is the empty string, but if the root itself is shared report `"<root>"`;
- any other pair (numbers, strings, different kinds) has nothing to report.

The result is the list of paths in the order found.

**Example**

```python
import copy
a = [[1], [2]]
shared_parts(a, copy.copy(a))   # ['[0]', '[1]']
```''',
    starter=r'''def shared_parts(a, b):
    ...''',
    tests=r'''import copy

a = [[1], [2]]
assert shared_parts(a, copy.copy(a)) == ["[0]", "[1]"]
assert shared_parts(a, copy.deepcopy(a)) == []
assert shared_parts(a, a) == ["<root>"]
assert shared_parts([1, 2], [1, 2]) == [] and shared_parts("x", "x") == [] and shared_parts(3, 4) == []
cfg = {"hosts": ["a", "b"], "opts": {"retry": [1, 2]}, "name": "x"}
assert shared_parts(cfg, dict(cfg)) == ["['hosts']", "['opts']"]
two = {"hosts": cfg["hosts"], "opts": {"retry": cfg["opts"]["retry"]}, "name": "x"}
assert shared_parts(cfg, two) == ["['hosts']", "['opts']['retry']"]
t1 = ([1], 2, {3})
t2 = tuple(t1)
assert shared_parts(t1, t2) == ["[0]", "[2]"]
assert shared_parts((1, [2]), (1, [2])) == []
assert shared_parts([[1], [2]], [[1]]) == []
inner = [5]
assert shared_parts([inner, [inner]], [inner, [inner]]) == ["[0]", "[1][0]"]
assert shared_parts({"b": [1], "a": [2]}, {"a": [2], "c": [3]}) == []
sh = [7]
assert shared_parts({"b": sh, "a": sh, "c": sh}, {"c": sh, "b": sh, "a": sh}) == ["['a']", "['b']", "['c']"]
assert shared_parts({1: sh}, {1: sh}) == ["[1]"]
assert shared_parts([sh], {"k": sh}) == [] and shared_parts([sh], (sh,)) == []
row = [[0, 0]] * 2
assert shared_parts(row, [row[0], [0, 0]]) == ["[0]"]
assert shared_parts(set(), set()) == [] and shared_parts({1}, {1}) == []
s = {1}
assert shared_parts([s], [s]) == ["[0]"] and shared_parts([s], [set(s)]) == []''',
    solution=r'''def _mutable(x):
    return isinstance(x, (list, dict, set))


def shared_parts(a, b):
    found = []

    def walk(x, y, path):
        if x is y and _mutable(x):
            found.append(path or "<root>")
            return
        if type(x) is not type(y):
            return
        if isinstance(x, (list, tuple)):
            if len(x) != len(y):
                return
            for i in range(len(x)):
                walk(x[i], y[i], path + "[" + str(i) + "]")
        elif isinstance(x, dict):
            for key in sorted(set(x) & set(y), key=repr):
                walk(x[key], y[key], path + "[" + repr(key) + "]")

    walk(a, b, "")
    return found''',
    explanation=r'''Identity (`is`) is the only way to see sharing: two lists with the same items are equal, but changing one does not change the other, while two names for **one** list do. The walk therefore asks `x is y` first and stops there, because everything below a shared container is shared too.

The paths are what a shallow copy hides. `copy.copy(a)` gives a new outer list whose `[0]` and `[1]` are still the originals, which is why `copy.copy(cfg)["hosts"].append(...)` also changes `cfg`.''',
    hints=[
        r'''Write a small recursive `walk(x, y, path)` that appends to a list.''',
        r'''Test `x is y` before anything else, and only report lists, dicts and sets.''',
        r'''For dicts use the keys the two have in common, sorted by `repr`, and build the path with `repr(key)`.''',
    ],
),
P(
    slug='py-versioned-store', title='A Store With Snapshots That Never Change', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a key-value store with commit and rollback where a later change to a stored list cannot reach back into an old snapshot.',
    related=[
        {'slug': 'independent-settings', 'why': 'Same need: a copy must not leak back.'},
        {'slug': 'lld-config-builder', 'why': 'Another object that guards its own state.'},
    ],
    statement=r'''Write `VersionedStore`. Values can be lists, dicts and so on, and a snapshot must never be affected by what happens after it was taken.

- `set(key, value)` stores a value; `get(key)` returns the **live** value (so `get("tags").append(...)` changes the store); a missing key raises `KeyError`.
- `commit()` takes a snapshot of the whole store and returns its version number: 1, 2, 3...
- `snapshot(version)` returns a **copy** of what was committed (changing it changes nothing); an unknown version (anything that is not a number returned by `commit`, so `0`, `"1"` and `True` too) raises `ValueError`.
- `rollback(version=None)` replaces the live data with a copy of that snapshot (the latest when `version` is `None`) and keeps all snapshots; with no commit yet, or an unknown version, raise `ValueError`.
- `versions()` returns the list of version numbers.

Use `copy.deepcopy`.

**Example**

```python
s = VersionedStore(); s.set("t", [1]); s.commit()
s.get("t").append(2); s.rollback(); s.get("t")   # [1]
```''',
    starter=r'''import copy


class VersionedStore:
    def __init__(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = VersionedStore()
assert s.versions() == [] and raises(KeyError, s.get, "t")
s.set("t", [1])
s.set("n", 5)
assert s.commit() == 1 and s.versions() == [1]
s.get("t").append(2)
s.set("n", 6)
assert s.commit() == 2 and s.versions() == [1, 2]
assert s.snapshot(1) == {"t": [1], "n": 5} and s.snapshot(2) == {"t": [1, 2], "n": 6}
snap = s.snapshot(1)
snap["t"].append(99)
snap["new"] = 1
assert s.snapshot(1) == {"t": [1], "n": 5}
s.get("t").append(3)
assert s.snapshot(2) == {"t": [1, 2], "n": 6}
s.rollback(1)
assert s.get("t") == [1] and s.get("n") == 5 and s.versions() == [1, 2]
s.get("t").append("after")
assert s.snapshot(1) == {"t": [1], "n": 5}
s.rollback()
assert s.get("t") == [1, 2] and s.get("n") == 6
s.rollback(1)
s.set("only_live", 1)
assert raises(KeyError, s.get, "missing") and s.get("only_live") == 1
s.rollback(2)
assert raises(KeyError, s.get, "only_live")
assert raises(ValueError, s.snapshot, True) and raises(ValueError, s.snapshot, "1") and raises(ValueError, s.snapshot, 0) and raises(ValueError, s.snapshot, 3) and raises(ValueError, s.rollback, 7)
assert raises(ValueError, VersionedStore().rollback)
fresh = VersionedStore()
fresh.set("a", {"x": [1]})
assert fresh.commit() == 1
fresh.get("a")["x"].append(2)
fresh.set("a2", 0)
assert fresh.commit() == 2 and fresh.snapshot(1) == {"a": {"x": [1]}} and fresh.snapshot(2)["a"] == {"x": [1, 2]}
orig = [0]
fresh.set("o", orig)
fresh.commit()
orig.append(1)
assert fresh.snapshot(3)["o"] == [0] and fresh.get("o") == [0, 1]
other = VersionedStore()
assert other.versions() == [] and other.commit() == 1 and raises(KeyError, other.get, "a")''',
    solution=r'''import copy


class VersionedStore:
    def __init__(self):
        self._data = {}
        self._snapshots = []

    def set(self, key, value):
        self._data[key] = value

    def get(self, key):
        return self._data[key]

    def commit(self):
        self._snapshots.append(copy.deepcopy(self._data))
        return len(self._snapshots)

    def snapshot(self, version):
        return copy.deepcopy(self._snapshots[self._index(version)])

    def rollback(self, version=None):
        if version is None:
            if not self._snapshots:
                raise ValueError("nothing was committed yet")
            version = len(self._snapshots)
        self._data = copy.deepcopy(self._snapshots[self._index(version)])

    def versions(self):
        return list(range(1, len(self._snapshots) + 1))

    def _index(self, version):
        if type(version) is not int or not 1 <= version <= len(self._snapshots):
            raise ValueError("unknown version")
        return version - 1''',
    explanation=r'''Three copies are needed, and each one closes a different leak. `commit` copies **in**, so editing a list after the commit does not reach the snapshot. `snapshot` copies **out**, so a caller cannot edit the history. `rollback` copies **back**, so the live data and the snapshot are separate objects again; without it, the next change after a rollback would rewrite the old version.

`get` returns the live object on purpose: the lecture's point is that a name and a store entry are the same object until somebody copies.''',
    hints=[
        r'''Keep a list of snapshots; the version number is the position plus one.''',
        r'''Use `copy.deepcopy` when you commit, when you hand a snapshot out, and when you roll back.''',
        r'''Check the version in one helper so `snapshot` and `rollback` give the same error.''',
    ],
),
]
