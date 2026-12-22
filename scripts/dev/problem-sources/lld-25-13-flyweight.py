# LLD 25.13 (Flyweight): a style factory that shares immutable styles, a pure function that splits intrinsic from extrinsic state, and an interner that counts its users.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-13-flyweight.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/13-flyweight/README.md'

PROBLEMS = [
P(
    slug='flyweight-style-factory', title='Flyweight: Share One Style Across a Whole Document', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='A factory hands out one immutable Style per (font, size, bold); a Document stores only a character and a shared reference.',
    related=[
        {'slug': 'lld-glyph-flyweight', 'why': 'The classic flyweight: shared glyph objects through a factory.'},
        {'slug': 'money-value-object', 'why': 'Why a shared object has to be immutable.'},
    ],
    statement=r'''Write `Style`, `StyleFactory` and `Document`.

- `Style` has the read-only attributes `font`, `size` and `bold`. Setting any attribute (even a new one) raises `AttributeError`.
- `StyleFactory.get(font, size, bold=False)` returns the **same object** every time it is called with the same three values. Validation, each raising `ValueError`:
  - `font` is a non-empty string;
  - `size` is an `int` (not a `bool`) from 1 to 200 inclusive;
  - `bold` is a `bool`.
- `StyleFactory.count()` is the number of distinct styles created so far.
- `Document(factory)` takes a `StyleFactory` (anything else: `TypeError`).
  - `add(char, font, size, bold=False)` appends one character; `char` must be a string of length 1 (`ValueError`). The style **must come from the factory**, so the document never creates a `Style` itself.
  - `text()` is the characters joined.
  - `distinct_styles()` is how many different `Style` objects (by identity) the document refers to.
  - `usage()` is a dict `{(font, size, bold): number of characters}` with keys in the order they were first used.

**Example**

```python
f = StyleFactory()
d = Document(f)
d.add("a", "Arial", 12)
d.add("b", "Arial", 12)
f.count()            # 1
d.distinct_styles()  # 1
```''',
    starter=r'''class Style:
    ...


class StyleFactory:
    ...


class Document:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

f = StyleFactory()
a = f.get("Arial", 12)
assert a is f.get("Arial", 12) and a is f.get("Arial", 12, False)
assert (a.font, a.size, a.bold) == ("Arial", 12, False)
assert f.count() == 1
assert f.get("Arial", 12, True) is not a and f.get("Arial", 13) is not a and f.get("Times", 12) is not a
assert f.count() == 4
assert f.get("Arial", 12, True) is f.get("Arial", 12, True) and f.count() == 4
assert raises(AttributeError, setattr, a, "size", 99) and raises(AttributeError, setattr, a, "color", "red")
assert a.size == 12
assert f.get("X", 1).size == 1 and f.get("X", 200).size == 200
for bad in (("", 12), (5, 12), (None, 12), ("A", 0), ("A", 201), ("A", -1), ("A", 12.0), ("A", "12"), ("A", True), ("A", None)):
    assert raises(ValueError, f.get, *bad), bad
for bad in (1, 0, "yes", None):
    assert raises(ValueError, f.get, "A", 12, bad), bad
assert f.count() == 6
f2 = StyleFactory()
assert f2.get("Arial", 12) is not a and f2.count() == 1
f3 = StyleFactory()
d = Document(f3)
assert d.text() == "" and d.usage() == {} and d.distinct_styles() == 0
for ch in "hello":
    d.add(ch, "Arial", 12)
d.add("!", "Arial", 12, True)
d.add("?", "Times", 10)
d.add("o", "Arial", 12)
assert d.text() == "hello!?o"
assert f3.count() == 3 and d.distinct_styles() == 3
assert d.usage() == {("Arial", 12, False): 6, ("Arial", 12, True): 1, ("Times", 10, False): 1}
assert list(d.usage()) == [("Arial", 12, False), ("Arial", 12, True), ("Times", 10, False)]
e = Document(f3)
e.add("z", "Times", 10)
assert f3.count() == 3 and e.distinct_styles() == 1
e.add("y", "Courier", 8)
assert f3.count() == 4 and d.distinct_styles() == 3
for bad in ("", "ab", 5, None):
    assert raises(ValueError, e.add, bad, "Arial", 12), bad
assert raises(ValueError, e.add, "q", "", 12) and raises(ValueError, e.add, "q", "Arial", 0)
assert e.text() == "zy"
for bad in (None, "factory", object()):
    assert raises(TypeError, Document, bad), bad''',
    solution=r'''class Style:
    __slots__ = ("font", "size", "bold")

    def __init__(self, font, size, bold):
        object.__setattr__(self, "font", font)
        object.__setattr__(self, "size", size)
        object.__setattr__(self, "bold", bold)

    def __setattr__(self, name, value):
        raise AttributeError("a shared Style cannot be changed")


class StyleFactory:
    def __init__(self):
        self._styles = {}

    def get(self, font, size, bold=False):
        if type(font) is not str or not font:
            raise ValueError("font must be a non-empty string")
        if type(size) is not int or not 1 <= size <= 200:
            raise ValueError("size must be an int from 1 to 200")
        if type(bold) is not bool:
            raise ValueError("bold must be a bool")
        key = (font, size, bold)
        if key not in self._styles:
            self._styles[key] = Style(font, size, bold)
        return self._styles[key]

    def count(self):
        return len(self._styles)


class Document:
    def __init__(self, factory):
        if not isinstance(factory, StyleFactory):
            raise TypeError("a Document needs a StyleFactory")
        self._factory = factory
        self._cells = []

    def add(self, char, font, size, bold=False):
        if type(char) is not str or len(char) != 1:
            raise ValueError("char must be a single character")
        self._cells.append((char, self._factory.get(font, size, bold)))

    def text(self):
        return "".join(char for char, _ in self._cells)

    def distinct_styles(self):
        return len({id(style) for _, style in self._cells})

    def usage(self):
        counts = {}
        for _, style in self._cells:
            key = (style.font, style.size, style.bold)
            counts[key] = counts.get(key, 0) + 1
        return counts''',
    explanation=r'''The flyweight is `Style`: the part that repeats (font, size, weight) and never changes. The character is the **extrinsic** part and stays in the document. The factory is what makes the sharing real: `get` looks the key up before it creates anything, so a million characters in one font cost one `Style`.

Two details carry the pattern. `Style` refuses attribute changes, because if one document could change a shared style, every other document using it would change too. And `Document.add` goes through `factory.get`: a document that built its own `Style` would still work and pass a casual test, but it would quietly stop sharing. The test checks `factory.count()` after two documents use the same factory for exactly that reason.''',
    hints=[
        r'''Use a dict keyed by the tuple `(font, size, bold)` and create the `Style` only when the key is missing.''',
        r'''`type(size) is not int` rejects `True` (a `bool`) and `12.0`.''',
        r'''Count distinct styles with `len({id(style) for ...})`: identity, not equality.''',
    ],
),
P(
    slug='flyweight-split-state', title='Flyweight: Split Intrinsic From Extrinsic State', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write the pure function behind the idea: turn a list of records into a table of shared parts plus small per-record references.',
    related=[
        {'slug': 'lld-glyph-flyweight', 'why': 'The same split, done with objects and a factory.'},
        {'slug': 'lifetime-container', 'why': 'Compare sharing one instance with sharing per key.'},
    ],
    statement=r'''A forest has a million trees, but only a few kinds. Write `split_state(items, intrinsic)`.

- `items` is a list of dicts; `intrinsic` is a list or tuple of the field names that are **shared** (the intrinsic state).
- `intrinsic` must be non-empty, contain only strings, and have no repeated name; otherwise `ValueError`.
- Every item must be a `dict` (else `TypeError`) and must contain every intrinsic field (else `ValueError`).
- Return `(shared, refs)`:
  - `shared` is a list of tuples, one per **distinct** combination of intrinsic values, each tuple in the order of `intrinsic`, listed in the order the combination was first seen;
  - `refs` has one entry per item, in the item order: `(index, extrinsic)` where `index` is the position of its combination in `shared` and `extrinsic` is a **new** dict with the item's other fields in their original order.
- The input is not changed. An intrinsic value that cannot be hashed raises `TypeError`.

**Example**

```python
trees = [
    {"kind": "oak", "color": "green", "x": 1, "y": 2},
    {"kind": "oak", "color": "green", "x": 5, "y": 9},
]
split_state(trees, ["kind", "color"])
# ([('oak', 'green')], [(0, {'x': 1, 'y': 2}), (0, {'x': 5, 'y': 9})])
```''',
    starter=r'''def split_state(items, intrinsic):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

trees = [
    {"kind": "oak", "color": "green", "x": 1, "y": 2},
    {"kind": "pine", "color": "dark", "x": 3, "y": 4},
    {"kind": "oak", "color": "green", "x": 5, "y": 9},
    {"kind": "oak", "color": "gold", "x": 7, "y": 1},
]
shared, refs = split_state(trees, ["kind", "color"])
assert shared == [("oak", "green"), ("pine", "dark"), ("oak", "gold")]
assert refs == [(0, {"x": 1, "y": 2}), (1, {"x": 3, "y": 4}), (0, {"x": 5, "y": 9}), (2, {"x": 7, "y": 1})]
assert isinstance(shared, list) and isinstance(shared[0], tuple) and isinstance(refs[0], tuple)
shared, refs = split_state(trees, ("color", "kind"))
assert shared == [("green", "oak"), ("dark", "pine"), ("gold", "oak")]
assert list(refs[0][1]) == ["x", "y"]
assert split_state([], ["kind"]) == ([], [])
assert list(split_state([{"z": 1, "k": 0, "a": 2}], ["k"])[1][0][1]) == ["z", "a"]
shared, refs = split_state([{"a": 1, "b": 2, "c": 3}], ["b"])
assert shared == [(2,)] and refs == [(0, {"a": 1, "c": 3})] and list(refs[0][1]) == ["a", "c"]
shared, refs = split_state([{"k": 1}, {"k": 1}, {"k": 2}], ["k"])
assert shared == [(1,), (2,)] and refs == [(0, {}), (0, {}), (1, {})]
assert refs[0][1] is not refs[1][1]
original = [{"k": 1, "p": [1, 2]}, {"k": 1, "p": [3]}]
shared, refs = split_state(original, ["k"])
assert original == [{"k": 1, "p": [1, 2]}, {"k": 1, "p": [3]}]
refs[0][1]["new"] = 1
assert "new" not in original[0]
shared, refs = split_state([{"k": 1, "v": 0}, {"k": True, "v": 1}], ["k"])
assert len(shared) == 1 and refs[1][0] == 0
shared, refs = split_state([{"k": 0, "v": 0}, {"k": None, "v": 1}, {"k": "", "v": 2}], ["k"])
assert shared == [(0,), (None,), ("",)] and [r[0] for r in refs] == [0, 1, 2]
assert raises(TypeError, split_state, [{"k": [1]}], ["k"])
assert raises(TypeError, split_state, [{"k": 1}, "oops"], ["k"]) and raises(TypeError, split_state, [("k", 1)], ["k"])
assert raises(ValueError, split_state, [{"k": 1}, {"j": 2}], ["k"])
assert raises(ValueError, split_state, [{"k": 1}], [])
assert raises(ValueError, split_state, [{"k": 1}], ["k", "k"])
assert raises(ValueError, split_state, [{"k": 1}], ["k", 5])
assert raises(ValueError, split_state, [], [])''',
    solution=r'''def split_state(items, intrinsic):
    names = list(intrinsic)
    if not names or any(type(name) is not str for name in names) or len(set(names)) != len(names):
        raise ValueError("intrinsic must be a non-empty list of distinct field names")
    shared = []
    index_of = {}
    refs = []
    for item in items:
        if type(item) is not dict:
            raise TypeError("every item must be a dict")
        for name in names:
            if name not in item:
                raise ValueError("missing field: " + name)
        key = tuple(item[name] for name in names)
        if key not in index_of:
            index_of[key] = len(shared)
            shared.append(key)
        extrinsic = {name: value for name, value in item.items() if name not in names}
        refs.append((index_of[key], extrinsic))
    return shared, refs''',
    explanation=r'''This is the whole pattern with the objects removed. Intrinsic state is whatever repeats and stays the same, so it goes into a table once, found through a dict keyed by the combination of values. Extrinsic state is whatever differs from use to use, so it stays with the use and points into the table.

The first-seen order matters in practice: it makes the table stable, so two runs on the same data give the same indexes. The copy of the extrinsic dict matters too: if `refs` reused the input dicts, changing a reference would change the original data, which is the same bug as a flyweight that can be mutated. Note that `1` and `True` are equal dict keys in Python, so they land in one slot; that is the same rule a real factory follows when it keys on value.''',
    hints=[
        r'''Build the key with `tuple(item[name] for name in names)`; a dict from key to index gives you first-seen order for free.''',
        r'''Check the item type and the missing fields before you use the item.''',
        r'''The extrinsic dict is a comprehension over `item.items()` skipping the intrinsic names.''',
    ],
),
P(
    slug='flyweight-refcount-interner', title='Flyweight: An Interner That Counts Its Users', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Share one canonical string per value, count the users of each, and drop an entry when the last user lets go.',
    related=[
        {'slug': 'lld-object-pool', 'why': 'Compare reuse by borrowing with reuse by sharing.'},
        {'slug': 'lifetime-container', 'why': 'Compare sharing one instance with sharing per key.'},
    ],
    statement=r'''A flyweight factory that never forgets keeps every shared value alive forever. Write `Interner`, which shares one canonical string per value and frees it when nobody uses it.

- `intern(value)`: `value` must be a `str` (`TypeError`) and not empty (`ValueError`). Returns the **canonical object** for that text: the first string object interned with that text. Adds one user to it.
- `release(value)`: removes one user of that text. When the last user goes, the entry is removed, so the next `intern` of that text makes the new object the canonical one. Releasing text that is not interned raises `KeyError`.
- `users(value)`: how many users the text has now (0 if none).
- `size()`: how many distinct texts are held.
- `hits()` and `misses()`: how many `intern` calls found an existing entry, and how many created one. They only ever grow (`release` does not change them). A call that raises counts as neither.

**Example**

```python
i = Interner()
a = i.intern("ab" + "c")
b = i.intern("a" + "bc")
a is b                # True
i.users("abc")        # 2
```''',
    starter=r'''class Interner:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def make(text):
    return "".join(list(text))

i = Interner()
assert i.size() == 0 and i.hits() == 0 and i.misses() == 0 and i.users("abc") == 0
a = make("abc")
b = make("abc")
assert a is not b and a == b
assert i.intern(a) is a
assert i.misses() == 1 and i.hits() == 0 and i.size() == 1 and i.users("abc") == 1
assert i.intern(b) is a
assert i.hits() == 1 and i.misses() == 1 and i.size() == 1 and i.users("abc") == 2
assert i.intern(make("xyz")) == "xyz" and i.size() == 2 and i.users("xyz") == 1 and i.users("abc") == 2
i.release("abc")
assert i.users("abc") == 1 and i.size() == 2
c = make("abc")
assert i.intern(c) is a and i.users("abc") == 2
i.release(make("abc"))
i.release(make("abc"))
assert i.users("abc") == 0 and i.size() == 1
d = make("abc")
assert i.intern(d) is d and i.users("abc") == 1 and i.size() == 2
assert i.hits() == 2 and i.misses() == 3
assert raises(KeyError, i.release, "never") and raises(KeyError, i.release, "")
i.release("xyz")
assert raises(KeyError, i.release, "xyz")
assert i.size() == 1 and i.hits() == 2 and i.misses() == 3
for bad in (5, None, b"abc", ["abc"]):
    assert raises(TypeError, i.intern, bad), bad
assert raises(ValueError, i.intern, "")
assert i.size() == 1 and i.hits() == 2 and i.misses() == 3
assert i.users("") == 0
j = Interner()
assert j.users("abc") == 0 and j.intern(make("abc")) is not d
for _ in range(3):
    j.intern("q")
assert j.users("q") == 3 and j.hits() == 2 and j.misses() == 2
j.release("q")
j.release("q")
assert j.users("q") == 1 and j.size() == 2''',
    solution=r'''class Interner:
    def __init__(self):
        self._canon = {}
        self._users = {}
        self._hits = 0
        self._misses = 0

    def intern(self, value):
        if type(value) is not str:
            raise TypeError("only strings can be interned")
        if not value:
            raise ValueError("cannot intern an empty string")
        if value in self._canon:
            self._hits += 1
            self._users[value] += 1
        else:
            self._misses += 1
            self._canon[value] = value
            self._users[value] = 1
        return self._canon[value]

    def release(self, value):
        if value not in self._users:
            raise KeyError(value)
        self._users[value] -= 1
        if self._users[value] == 0:
            del self._users[value]
            del self._canon[value]

    def users(self, value):
        return self._users.get(value, 0)

    def size(self):
        return len(self._canon)

    def hits(self):
        return self._hits

    def misses(self):
        return self._misses''',
    explanation=r'''A plain factory is a leak waiting to happen: a cache that only grows. Reference counting is the smallest fix. Each `intern` is a user, each `release` gives one back, and the entry disappears when the count reaches zero. That is exactly how CPython keeps small shared objects alive only while somebody holds them.

The subtle part is what "canonical" means after an entry is dropped: nothing remembers the old object, so the next string interned becomes the new canonical one (the test checks `intern(d) is d`). The other trap is order of checks: validating first means a rejected call must not touch the counters, which is why the test compares them after the failing calls.''',
    hints=[
        r'''Two dicts are enough: text to canonical object, and text to number of users.''',
        r'''Validate before you touch any counter, so a failed call changes nothing.''',
        r'''Delete both dict entries when the count reaches zero.''',
    ],
),
]
