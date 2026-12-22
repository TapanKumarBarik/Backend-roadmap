# LLD 25.3 (Factory Method and Simple Factory): a factory method inside a template, a simple factory that fails helpfully, and one instance per key.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-03-factory-method.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/03-factory-method-and-simple-factory/README.md'

PROBLEMS = [
P(
    slug='factory-method-loader', title='Factory Method: A Loader That Lets Subclasses Pick the Parser', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a base class whose load() is fixed and whose make_parser() is the factory method that each subclass overrides.',
    related=[
        {'slug': 'abstract-channel-template', 'why': 'Also a fixed method around an abstract step.'},
        {'slug': 'lld-notification-factory', 'why': 'Also chooses the concrete type in one place.'},
    ],
    statement=r'''Factory Method means a base class defines **what to do** and a subclass decides **which object to create** for one step.

`Loader` is abstract (`Loader()` raises `TypeError`) with one abstract method, the **factory method** `make_parser(self)`, which returns a function that takes one line (a string) and returns a list of fields.

`Loader.load(text)` is written **once**, in the base class:

- `text` must be a string, otherwise `ValueError`.
- It calls `self.make_parser()` **once per `load`** (not once per line) and applies the parser to every line of `text.splitlines()`, **skipping** lines that are blank (after `strip()`) or start with `#` (after `strip()`).
- It returns the list of parsed rows.

Subclasses (each overrides only `make_parser`):

- `CsvLoader`: splits on `","` and strips each field.
- `PipeLoader`: splits on `"|"` and strips each field.
- `SpaceLoader`: splits on any run of whitespace.

**Examples**

```python
CsvLoader().load("a, b\n# note\n\n c ,d")   # [['a', 'b'], ['c', 'd']]
SpaceLoader().load("x   y  z")             # [['x', 'y', 'z']]
```''',
    starter=r'''class Loader:
    ...


class CsvLoader(Loader):
    ...


class PipeLoader(Loader):
    ...


class SpaceLoader(Loader):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, Loader)
assert CsvLoader().load("a, b\n# note\n\n c ,d") == [["a", "b"], ["c", "d"]]
assert PipeLoader().load("a | b|c\nd|e") == [["a", "b", "c"], ["d", "e"]]
assert SpaceLoader().load("x   y  z\n 1\t2 ") == [["x", "y", "z"], ["1", "2"]]
assert CsvLoader().load("") == [] and CsvLoader().load("\n  \n# only a comment\n   # indented comment") == []
assert CsvLoader().load("one") == [["one"]] and CsvLoader().load("a,,b") == [["a", "", "b"]]
assert CsvLoader().load("a,b") == [["a", "b"]] and PipeLoader().load("a,b") == [["a,b"]]
assert CsvLoader().load("  # x\nreal,row") == [["real", "row"]]
assert CsvLoader().load("a#b,c") == [["a#b", "c"]]
for bad in (None, 5, ["a"], b"a,b"):
    assert raises(ValueError, CsvLoader().load, bad), bad
assert issubclass(CsvLoader, Loader) and issubclass(PipeLoader, Loader) and issubclass(SpaceLoader, Loader)
assert "load" not in CsvLoader.__dict__ and "load" not in PipeLoader.__dict__ and "load" not in SpaceLoader.__dict__ and "load" in Loader.__dict__
made = []
class Counting(Loader):
    def make_parser(self):
        made.append(1)
        return lambda line: [line.upper()]
rows = Counting().load("a\nb\nc")
assert rows == [["A"], ["B"], ["C"]] and made == [1]
Counting().load("")
assert made == [1, 1]
class Semi(Loader):
    def make_parser(self):
        return lambda line: line.split(";")
assert Semi().load("1;2\n3;4") == [["1", "2"], ["3", "4"]]
class NoFactory(Loader):
    pass
assert raises(TypeError, NoFactory)
seen = []
class Spy(Loader):
    def make_parser(self):
        return lambda line: seen.append(line) or [line]
Spy().load("keep\n\n# skip\n  \nalso")
assert seen == ["keep", "also"]
assert CsvLoader().load("a\r\nb\r\n") == [["a"], ["b"]]
seen.clear()
Spy().load("  padded  ")
assert seen == ["  padded  "]''',
    solution=r'''from abc import ABC, abstractmethod


class Loader(ABC):
    @abstractmethod
    def make_parser(self):
        """Return a function that turns one line into a list of fields."""

    def load(self, text):
        if type(text) is not str:
            raise ValueError("text must be a string")
        parse = self.make_parser()
        rows = []
        for line in text.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            rows.append(parse(line))
        return rows


class CsvLoader(Loader):
    def make_parser(self):
        return lambda line: [field.strip() for field in line.split(",")]


class PipeLoader(Loader):
    def make_parser(self):
        return lambda line: [field.strip() for field in line.split("|")]


class SpaceLoader(Loader):
    def make_parser(self):
        return lambda line: line.split()''',
    explanation=r'''`load` is the **template**: skipping blanks and comments, and the loop itself, are written once. The only step that varies, which parser to use, is the **factory method**: `make_parser()` returns the object (here a function) and the base class never says which. Adding `Semi` in the tests needs no change to `Loader`, and a subclass that forgets the factory method cannot even be built.

Calling `make_parser()` once per `load` is the detail that matters in real code, where the factory method often builds something costly (a compiled regex, a connection). The trade-off to say aloud: you get one new class per variant, which is worth it for real behaviour and overkill for a single `if`.''',
    hints=[
        r'''Mark only `make_parser` abstract; `load` is a normal method.''',
        r'''Call `self.make_parser()` before the loop, not inside it.''',
        r'''Decide whether to skip a line from `line.strip()`, but parse the original `line`.''',
    ],
),
P(
    slug='factory-simple-shape-spec', title='Simple Factory: Build From a Spec and Fail Helpfully', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write one function that picks and builds the right shape from a dict, accepts aliases, and names the valid kinds when the kind is unknown.',
    related=[
        {'slug': 'sender-registry', 'why': 'Also chooses a type by name.'},
        {'slug': 'lld-notification-factory', 'why': 'Also a simple factory.'},
    ],
    statement=r'''Write `make_shape(spec)`, a **simple factory**.

`spec` is a dict with a `"type"` key (case-insensitive, `strip()`ped) plus the fields of that kind:

| type | fields | area |
|---|---|---|
| `circle` | `r` | `round(3.14 * r * r, 2)` |
| `rect` | `w`, `h` | `w * h` |
| `square` | `side` | `side * side` |

The aliases `disc` (for `circle`) and `box` (for `rect`) are accepted. The result is an object with a `kind` attribute (the canonical name, never the alias) and an `area()` method.

- `spec` must be a dict with a string `"type"`, otherwise `ValueError`.
- An unknown type raises `ValueError` whose message lists the **canonical** kinds, sorted, separated by `", "`: `circle, rect, square`.
- Every field must be present, a number (`int` or `float`, not `bool`) above 0; a missing, extra or invalid field raises `ValueError`.
- The spec is not changed.

**Examples**

```python
make_shape({"type": "Disc", "r": 2}).area()          # 12.56
make_shape({"type": "box", "w": 2, "h": 3}).kind     # 'rect'
```''',
    starter=r'''def make_shape(spec):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

c = make_shape({"type": "circle", "r": 2})
assert c.kind == "circle" and c.area() == 12.56
assert make_shape({"type": "Disc", "r": 1}).kind == "circle" and make_shape({"type": "Disc", "r": 1}).area() == 3.14
assert make_shape({"type": "  CIRCLE ", "r": 3}).area() == 28.26
r = make_shape({"type": "rect", "w": 2, "h": 3})
assert r.kind == "rect" and r.area() == 6
b = make_shape({"type": "box", "w": 2.5, "h": 2})
assert b.kind == "rect" and b.area() == 5.0
s = make_shape({"type": "square", "side": 4})
assert s.kind == "square" and s.area() == 16
assert make_shape({"type": "square", "side": 1.5}).area() == 2.25
try:
    make_shape({"type": "hexagon", "side": 1})
    raise AssertionError("no error")
except ValueError as error:
    assert "circle, rect, square" in str(error) and "disc" not in str(error) and "box" not in str(error)
for bad in (None, 5, "circle", [("type", "circle")], {}, {"r": 1}, {"type": 5, "r": 1}, {"type": None}, {"type": ""}, {"type": "disc2", "r": 1}):
    assert raises(ValueError, make_shape, bad), bad
for bad in ({"type": "circle"}, {"type": "circle", "r": 0}, {"type": "circle", "r": -1}, {"type": "circle", "r": "2"}, {"type": "circle", "r": True}, {"type": "circle", "r": None},
            {"type": "circle", "r": 1, "h": 2}, {"type": "circle", "w": 1}, {"type": "rect", "w": 1}, {"type": "rect", "h": 1}, {"type": "rect", "w": 1, "h": 0}, {"type": "rect", "w": 0, "h": 1},
            {"type": "rect", "w": 1, "h": 1, "side": 1}, {"type": "square"}, {"type": "square", "side": 0}, {"type": "square", "side": 1, "w": 1}, {"type": "box", "side": 1}, {"type": "disc", "w": 1}):
    assert raises(ValueError, make_shape, bad), bad
spec = {"type": "Box", "w": 1, "h": 2}
make_shape(spec)
assert spec == {"type": "Box", "w": 1, "h": 2}
assert make_shape({"type": "rect", "w": 3, "h": 3}).area() == make_shape({"type": "square", "side": 3}).area()
assert make_shape({"type": "circle", "r": 10}).area() == 314.0
assert make_shape({"type": "circle", "r": 0.1}).area() == 0.03''',
    solution=r'''_FIELDS = {"rect": ("w", "h"), "square": ("side",), "circle": ("r",)}
_ALIASES = {"disc": "circle", "box": "rect"}


class _Shape:
    def __init__(self, kind, values):
        self.kind = kind
        self._values = values

    def area(self):
        v = self._values
        if self.kind == "circle":
            return round(3.14 * v["r"] * v["r"], 2)
        if self.kind == "rect":
            return v["w"] * v["h"]
        return v["side"] * v["side"]


def make_shape(spec):
    if not isinstance(spec, dict) or type(spec.get("type")) is not str:
        raise ValueError("spec must be a dict with a string 'type'")
    name = spec["type"].strip().lower()
    kind = _ALIASES.get(name, name)
    if kind not in _FIELDS:
        raise ValueError("unknown shape type; use one of: " + ", ".join(sorted(_FIELDS)))
    fields = set(spec) - {"type"}
    if fields != set(_FIELDS[kind]):
        raise ValueError("a " + kind + " needs exactly: " + ", ".join(_FIELDS[kind]))
    values = {}
    for field in _FIELDS[kind]:
        value = spec[field]
        if type(value) not in (int, float) or not value > 0:
            raise ValueError(field + " must be a number above 0")
        values[field] = value
    return _Shape(kind, values)''',
    explanation=r'''A simple factory is **one place that knows the concrete types**, so callers describe what they want as data and never write `Circle(...)` themselves. Three habits make it good enough to ship: aliases are resolved to one canonical kind first (so `kind` is stable); an unknown kind fails with a message that lists the **valid** kinds, which turns a debugging session into a one-glance fix; and every field is checked, including extras, so a typo such as `"radius"` fails loudly instead of being ignored.

The trade-off: a factory with an `if` per kind is fine for three kinds, but once kinds are added by other teams, switch to a registry (see `whiteboard-plugin-registry`) so the factory itself stops changing.''',
    hints=[
        r'''Resolve aliases with a dict lookup before checking the kind.''',
        r'''Compare the spec's field names with the kind's required fields as sets.''',
        r'''Check each value with `type(value) in (int, float)` and `value > 0` (which also rejects `nan`).''',
    ],
),
P(
    slug='factory-instance-per-key', title='Factory: One Built Instance Per Key', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a factory that builds an object the first time a key is asked for and hands out the same one afterwards, like a logger per name.',
    related=[
        {'slug': 'lifetime-container', 'why': 'Also builds on demand and shares.'},
        {'slug': 'lld-hit-counter', 'why': 'Also keeps state per key.'},
    ],
    statement=r'''Write `InstanceFactory(builder)`.

- `builder` must be callable (`ValueError`); `builder(key)` makes the object for `key`.
- `get(key)` calls `builder(key)` the **first** time a key is asked for and returns that same object for every later request of the same key. Different keys give different builds.
- If `builder` raises, the exception reaches the caller and **nothing** is stored, so the next `get` of that key tries again.
- A built value of `None` counts as built (the builder is not called again).
- `size` is the number of stored objects.
- `forget(key)` removes one and returns `True`, or returns `False` if the key was not stored; the next `get` rebuilds it.
- An unhashable key raises `TypeError` and changes nothing.

**Examples**

```python
f = InstanceFactory(lambda name: {"name": name})
f.get("db") is f.get("db")    # True; the builder ran once
```''',
    starter=r'''class InstanceFactory:
    def __init__(self, builder):
        ...

    @property
    def size(self):
        ...

    def get(self, key):
        ...

    def forget(self, key):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

calls = []
def build(key):
    calls.append(key)
    return {"name": key}
f = InstanceFactory(build)
assert f.size == 0
a = f.get("db")
assert a == {"name": "db"} and f.get("db") is a and f.get("db") is a and calls == ["db"] and f.size == 1
b = f.get("cache")
assert b is not a and calls == ["db", "cache"] and f.size == 2
assert f.get(("x", 1)) == {"name": ("x", 1)} and f.get(5) == {"name": 5} and f.size == 4
assert f.get(1) is f.get(1.0) and f.size == 5
assert f.forget("db") is True and f.size == 4 and f.forget("db") is False
c = f.get("db")
assert c is not a and c == a and calls.count("db") == 2
tries = []
def flaky(key):
    tries.append(key)
    if len(tries) == 1:
        raise RuntimeError("first fails")
    return key.upper()
g = InstanceFactory(flaky)
assert raises(RuntimeError, g.get, "k") and g.size == 0
assert g.get("k") == "K" and g.get("k") == "K" and tries == ["k", "k"] and g.size == 1
nones = []
h = InstanceFactory(lambda k: nones.append(k))
assert h.get("n") is None and h.get("n") is None and nones == ["n"] and h.size == 1
assert h.forget("n") is True and h.get("n") is None and nones == ["n", "n"]
assert raises(TypeError, f.get, ["a"]) and raises(TypeError, f.get, {"a": 1}) and f.size == 5
assert raises(TypeError, f.forget, ["a"])
for bad in (None, 5, "builder", [1]):
    assert raises(ValueError, InstanceFactory, bad), bad
f2 = InstanceFactory(build)
assert f2.size == 0 and f2.get("db") is not f.get("db")
assert f.forget("never") is False and f.size == 5
same = InstanceFactory(lambda k: object())
assert same.get("a") is not same.get("b") and same.get("a") is same.get("a")''',
    solution=r'''class InstanceFactory:
    def __init__(self, builder):
        if not callable(builder):
            raise ValueError("builder must be callable")
        self._builder = builder
        self._built = {}

    @property
    def size(self):
        return len(self._built)

    def get(self, key):
        if key in self._built:
            return self._built[key]
        value = self._builder(key)
        self._built[key] = value
        return value

    def forget(self, key):
        if key in self._built:
            del self._built[key]
            return True
        return False''',
    explanation=r'''This is the shape behind `logging.getLogger(name)`: a **factory with a memory**. The membership test (`key in self._built`) is used instead of `get(...) is None` because `None` can be a perfectly good built value, and the value is stored only after the builder returns, so a failure never leaves a half-made entry behind.

Dictionary keys give the unhashable-key `TypeError` for free, and `1` and `1.0` share a key because they are equal and hash alike. The trade-off to name: sharing means every caller sees the same mutable object, which is handy for a logger and a bug for anything that holds per-caller state.''',
    hints=[
        r'''Keep a dict of key to object; test `key in dict`, not the value.''',
        r'''Store the object only after `builder(key)` has returned.''',
        r'''`forget` reports whether something was removed.''',
    ],
),
]
