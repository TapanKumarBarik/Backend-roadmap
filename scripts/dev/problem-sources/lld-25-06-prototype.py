# LLD 25.6 (Prototype): a document whose clone shares nothing, a registry that stores private copies, and a deep clone that keeps shared references and survives cycles.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-06-prototype.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/06-prototype/README.md'

PROBLEMS = [
P(
    slug='prototype-document-clone', title='Prototype: A Document That Clones Without Sharing', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write clone(**changes) so the copy shares no list or dict with the original, and a change is applied to the copy only.',
    related=[
        {'slug': 'lld-prototype-document', 'why': 'The same idea with a registry of templates.'},
        {'slug': 'immutable-client-options', 'why': 'Copy with one change, but immutable.'},
    ],
    statement=r'''Write the class `Document(title, tags=None, meta=None)`.

- `title`: a non-empty `str`, else `ValueError`.
- `tags`: a `list` of `str` (default empty), else `ValueError`. The document keeps **its own copy** of the list.
- `meta`: a `dict` (default empty), else `ValueError`. The document keeps its own **deep** copy: dicts and lists nested inside are copied too.
- `clone(**changes)` returns a new document of the **same class** (`type(self)`), with every field copied so that changing the clone's tags or nested meta never changes the original. `changes` may contain `title`, `tags` and `meta`, which replace the copied value (and are validated and copied like in the constructor, so the caller's list is not kept either). Any other name raises `TypeError`.
- `==` compares class, title, tags and meta; comparing with another type is `False`.

**Example**

```python
d = Document("Plan", ["a"], {"owner": {"name": "x"}})
c = d.clone(title="Plan B")
c.meta["owner"]["name"] = "y"
d.meta["owner"]["name"]   # 'x'
```''',
    starter=r'''class Document:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

d = Document("Plan", ["a"], {"owner": {"name": "x"}, "n": [1, 2]})
assert d.title == "Plan" and d.tags == ["a"] and d.meta == {"owner": {"name": "x"}, "n": [1, 2]}
c = d.clone()
assert c is not d and c == d and c.tags == d.tags and c.tags is not d.tags and c.meta is not d.meta
c.tags.append("b")
assert d.tags == ["a"] and c != d
c2 = d.clone()
c2.meta["owner"]["name"] = "y"
c2.meta["n"].append(3)
assert d.meta == {"owner": {"name": "x"}, "n": [1, 2]}
e = d.clone(title="Plan B")
assert e.title == "Plan B" and e.tags == ["a"] and d.title == "Plan" and e != d
t = ["z"]
f = d.clone(tags=t)
t.append("q")
assert f.tags == ["z"] and d.tags == ["a"]
m = {"k": [1]}
g = d.clone(meta=m)
m["k"].append(2)
assert g.meta == {"k": [1]}
h = d.clone(title="T", tags=[], meta={})
assert h.title == "T" and h.tags == [] and h.meta == {}
src_tags = ["p", "q"]
src_meta = {"x": [1]}
k = Document("K", src_tags, src_meta)
src_tags.append("r")
src_meta["x"].append(2)
assert k.tags == ["p", "q"] and k.meta == {"x": [1]}
dflt1, dflt2 = Document("A"), Document("B")
dflt1.tags.append("x")
dflt1.meta["m"] = 1
assert dflt2.tags == [] and dflt2.meta == {}
class Memo(Document):
    pass
mm = Memo("m", ["t"])
assert type(mm.clone()) is Memo and type(mm.clone(title="n")) is Memo
assert Document("a") != Memo("a") and Document("a") == Document("a") and Document("a") != Document("b")
assert Document("a", ["x"]) != Document("a", ["y"]) and Document("a", [], {"k": 1}) != Document("a", [], {"k": 2})
assert (Document("a") == "a") is False and (Document("a") == None) is False
for bad in ("", 5, None):
    assert raises(ValueError, Document, bad), bad
for bad in ("abc", ("a",), [1], ["a", 2]):
    assert raises(ValueError, Document, "t", bad), bad
for bad in ([], "x", 5, [("k", 1)]):
    assert raises(ValueError, Document, "t", [], bad), bad
assert raises(TypeError, lambda: d.clone(color="red")) and raises(TypeError, lambda: d.clone(title="x", extra=1))
assert raises(ValueError, lambda: d.clone(title="")) and raises(ValueError, lambda: d.clone(tags="abc")) and raises(ValueError, lambda: d.clone(meta=[]))
assert d.title == "Plan" and d.tags == ["a"]''',
    solution=r'''from copy import deepcopy


class Document:
    def __init__(self, title, tags=None, meta=None):
        if type(title) is not str or not title:
            raise ValueError("title must be a non-empty string")
        tags = [] if tags is None else tags
        if type(tags) is not list or any(type(t) is not str for t in tags):
            raise ValueError("tags must be a list of strings")
        meta = {} if meta is None else meta
        if type(meta) is not dict:
            raise ValueError("meta must be a dict")
        self.title = title
        self.tags = list(tags)
        self.meta = deepcopy(meta)

    def clone(self, **changes):
        unknown = set(changes) - {"title", "tags", "meta"}
        if unknown:
            raise TypeError("cannot change " + ", ".join(sorted(unknown)))
        fields = {"title": self.title, "tags": self.tags, "meta": self.meta}
        fields.update(changes)
        return type(self)(fields["title"], fields["tags"], fields["meta"])

    def __eq__(self, other):
        if type(other) is not type(self):
            return False
        return (self.title, self.tags, self.meta) == (other.title, other.tags, other.meta)

    __hash__ = None''',
    explanation=r'''A prototype is useful only when the copy is really independent. The constructor copies the list (`list(tags)`) and deep-copies the dict, and `clone` goes **through the constructor**, so every path that creates a document makes its own copies and validates them. The caller's `tags=t` is copied too: a clone that kept `t` would change when the caller later changed `t`.

`type(self)(...)` keeps a subclass a subclass, which is why `clone` does not say `Document(...)`. `__hash__ = None` is deliberate: the object is mutable and compares by value, so it must not be a dict key.''',
    hints=[
        r'''`list(tags)` makes a new list but the strings inside are immutable, so one level is enough for tags.''',
        r'''Use `copy.deepcopy` for `meta`: its values can be lists and dicts.''',
        r'''Build the clone with `type(self)(...)` so validation and copying happen in one place.''',
    ],
),
P(
    slug='prototype-registry-copies', title='Prototype: A Registry That Hands Out Private Copies', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Register a prototype under a name, store a private copy of it, and return a fresh clone with optional overrides on every create.',
    related=[
        {'slug': 'lld-prototype-document', 'why': 'The simpler registry of templates.'},
        {'slug': 'lld-game-save', 'why': 'Snapshots that must not share state.'},
    ],
    statement=r'''Write `PrototypeRegistry`. A prototype is any object with a method `clone(**overrides)` that returns a new object.

- `register(name, proto)`: `name` is a non-empty `str` (else `ValueError`); `proto` must have a callable `clone` (else `TypeError`); a name that is already registered raises `ValueError`. The registry stores **a clone of `proto`** (`proto.clone()`), not `proto` itself, so changing `proto` afterwards changes nothing in the registry.
- `create(name, /, **overrides)` (the name is positional-only, so an override may itself be called `name`) returns `stored.clone(**overrides)`: a new object every time; the stored one is never handed out. An unknown name raises `KeyError`.
- `unregister(name)` removes a name (`KeyError` if unknown).
- `names()` returns the registered names as a sorted list; `len(registry)` is how many; `name in registry` works.

**Example**

```python
reg = PrototypeRegistry()
reg.register("goblin", Sprite("goblin", ["walk"]))
a = reg.create("goblin", name="goblin-1")
```''',
    starter=r'''class PrototypeRegistry:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Sprite:
    def __init__(self, name, frames):
        self.name = name
        self.frames = list(frames)
    def clone(self, **overrides):
        fields = {"name": self.name, "frames": self.frames}
        fields.update(overrides)
        return Sprite(fields["name"], fields["frames"])

reg = PrototypeRegistry()
assert len(reg) == 0 and reg.names() == [] and "goblin" not in reg
goblin = Sprite("goblin", ["walk"])
reg.register("goblin", goblin)
goblin.frames.append("jump")
goblin.name = "changed"
a = reg.create("goblin")
assert isinstance(a, Sprite) and a is not goblin and a.name == "goblin" and a.frames == ["walk"]
a.frames.append("x")
b = reg.create("goblin")
assert b is not a and b.frames == ["walk"]
c = reg.create("goblin", name="goblin-3")
assert c.name == "goblin-3" and c.frames == ["walk"] and reg.create("goblin").name == "goblin"
d = reg.create("goblin", frames=["run", "die"])
assert d.frames == ["run", "die"] and reg.create("goblin").frames == ["walk"]
reg.register("orc", Sprite("orc", []))
assert reg.names() == ["goblin", "orc"] and len(reg) == 2 and "orc" in reg and "elf" not in reg
reg.register("elf", Sprite("elf", ["bow"]))
assert reg.names() == ["elf", "goblin", "orc"]
assert raises(ValueError, reg.register, "orc", Sprite("again", []))
assert reg.create("orc").name == "orc"
reg.unregister("orc")
assert "orc" not in reg and len(reg) == 2 and reg.names() == ["elf", "goblin"]
reg.register("orc", Sprite("orc2", []))
assert reg.create("orc").name == "orc2"
assert raises(KeyError, reg.create, "dragon") and raises(KeyError, reg.unregister, "dragon") and raises(KeyError, reg.create, "")
for bad in ("", 5, None):
    assert raises(ValueError, reg.register, bad, Sprite("x", [])), bad
assert raises(TypeError, reg.register, "plain", object()) and raises(TypeError, reg.register, "num", 5)
class NotCallable:
    clone = 3
assert raises(TypeError, reg.register, "nc", NotCallable())
assert "plain" not in reg and "nc" not in reg and len(reg) == 3
assert reg.create("goblin", name="name").name == "name"''',
    solution=r'''class PrototypeRegistry:
    def __init__(self):
        self._stored = {}

    def register(self, name, proto):
        if type(name) is not str or not name:
            raise ValueError("name must be a non-empty string")
        if not callable(getattr(proto, "clone", None)):
            raise TypeError("a prototype needs a clone method")
        if name in self._stored:
            raise ValueError("already registered: " + name)
        self._stored[name] = proto.clone()

    def create(self, name, /, **overrides):
        if name not in self._stored:
            raise KeyError(name)
        return self._stored[name].clone(**overrides)

    def unregister(self, name):
        if name not in self._stored:
            raise KeyError(name)
        del self._stored[name]

    def names(self):
        return sorted(self._stored)

    def __len__(self):
        return len(self._stored)

    def __contains__(self, name):
        return name in self._stored''',
    explanation=r'''The registry keeps **its own copy** of what you register. If it kept `proto` itself, the next edit to `proto` would silently change every future `create`; and if `create` returned the stored object, one caller's change would reach all the others. Cloning on the way in and on the way out is the whole discipline.

The order of the checks in `register` matters for the error type: a bad name is a `ValueError`, a thing without `clone` is a `TypeError`, and a duplicate name is a `ValueError` raised before anything is stored, so a failed call leaves the registry as it was.''',
    hints=[
        r'''Store `proto.clone()`, not `proto`.''',
        r'''`create` must call `clone` on the stored object and return the result.''',
        r'''`callable(getattr(proto, "clone", None))` tests for a usable `clone` in one line.''',
    ],
),
P(
    slug='prototype-deep-clone', title='Prototype: A Deep Clone That Keeps Sharing and Survives Cycles', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Implement deep_clone for lists, dicts, sets and tuples so a reference shared inside the data stays shared in the copy and a cycle does not loop forever.',
    related=[
        {'slug': 'clone-graph', 'why': 'Cloning a graph needs the same memo of already-copied nodes.'},
        {'slug': 'lld-game-save', 'why': 'Snapshots that must not share state.'},
    ],
    statement=r'''Write `deep_clone(value)` without using the `copy` module.

It supports `None`, `bool`, `int`, `float`, `str`, `bytes` (returned as they are) and exactly the types `list`, `dict`, `set` and `tuple`, which it copies recursively (keys of a dict and members of a set are cloned too). Anything else, including **subclasses** such as `class L(list)`, raises `TypeError`.

Two properties matter:

1. **Sharing is kept.** If the same list is reachable by two paths in the original, the copy has **one** new list reachable by those two paths.
2. **Cycles work.** A list that contains itself becomes a new list that contains itself (no `RecursionError`).

The original is never changed.

**Example**

```python
a = [1]
data = {"x": a, "y": a}
c = deep_clone(data)
c["x"] is c["y"]   # True
c["x"] is a        # False
```''',
    starter=r'''def deep_clone(value):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

for v in (None, True, 7, 2.5, "s", b"b", ""):
    assert deep_clone(v) == v and type(deep_clone(v)) is type(v)
src = {"a": [1, 2, {"b": [3]}], "t": (1, [2]), "s": {1, (2, 3)}}
c = deep_clone(src)
assert c == src and c is not src and c["a"] is not src["a"] and c["a"][2] is not src["a"][2] and c["a"][2]["b"] is not src["a"][2]["b"]
assert c["t"] is not src["t"] and c["t"][1] is not src["t"][1] and type(c["t"]) is tuple and type(c["s"]) is set and c["s"] is not src["s"]
c["a"][2]["b"].append(4)
c["t"][1].append(9)
c["s"].add(99)
assert src == {"a": [1, 2, {"b": [3]}], "t": (1, [2]), "s": {1, (2, 3)}}
shared = [1]
data = {"x": shared, "y": shared, "z": [shared]}
d = deep_clone(data)
assert d["x"] is d["y"] and d["z"][0] is d["x"] and d["x"] is not shared and d["x"] == [1]
d["x"].append(2)
assert shared == [1] and d["y"] == [1, 2]
other = [1]
e = deep_clone([shared, other])
assert e[0] is not e[1]
loop = [1]
loop.append(loop)
f = deep_clone(loop)
assert f is not loop and f[0] == 1 and f[1] is f and loop[1] is loop
dl = {}
dl["self"] = dl
dl["list"] = [dl]
g = deep_clone(dl)
assert g is not dl and g["self"] is g and g["list"][0] is g and dl["self"] is dl
h = deep_clone((shared, shared))
assert h[0] is h[1] and h[0] is not shared
tup = (1, [2])
z = deep_clone([tup, tup])
assert z[0] is z[1] and z[0] is not tup and z[0][1] is not tup[1]
k = deep_clone({(1, 2): [3]})
assert k == {(1, 2): [3]}
assert deep_clone([]) == [] and deep_clone({}) == {} and deep_clone(set()) == set() and deep_clone(()) == ()
class L(list):
    pass
class D(dict):
    pass
for bad in (object(), L(), D(), frozenset([1]), lambda: 0, 1 + 2j, [object()], {"k": object()}, [[L()]]):
    assert raises(TypeError, deep_clone, bad)
big = [[i] for i in range(50)]
assert deep_clone(big) == big and all(x is not y for x, y in zip(deep_clone(big), big))''',
    solution=r'''def deep_clone(value, _memo=None):
    memo = {} if _memo is None else _memo
    if value is None or type(value) in (bool, int, float, str, bytes):
        return value
    key = id(value)
    if key in memo:
        return memo[key]
    if type(value) is list:
        out = []
        memo[key] = out
        out.extend(deep_clone(item, memo) for item in value)
        return out
    if type(value) is dict:
        out = {}
        memo[key] = out
        for k, v in value.items():
            out[deep_clone(k, memo)] = deep_clone(v, memo)
        return out
    if type(value) is set:
        out = set()
        memo[key] = out
        out.update(deep_clone(item, memo) for item in value)
        return out
    if type(value) is tuple:
        out = tuple(deep_clone(item, memo) for item in value)
        memo[key] = out
        return out
    raise TypeError("cannot clone " + type(value).__name__)''',
    explanation=r'''The `memo` maps `id(original)` to the copy that was already made. It does two jobs: when a reference is met a second time, the same copy is returned (sharing is kept), and when a container contains itself, the copy is **registered before its contents are filled in**, so the inner reference finds the half-built copy instead of recursing forever.

That is why `memo[key] = out` comes before the loop for lists, dicts and sets. A tuple cannot be created empty and filled later, so it is registered after; a cycle can only reach a tuple through a list or dict, and those are already in the memo. This is what `copy.deepcopy` does, written out.''',
    hints=[
        r'''Keep a dict from `id(obj)` to the new object and pass it down the recursion.''',
        r'''Put the new empty list in the memo **before** you copy its items.''',
        r'''Test the exact type with `type(value) is list`; a subclass must raise `TypeError`.''',
    ],
),
]
