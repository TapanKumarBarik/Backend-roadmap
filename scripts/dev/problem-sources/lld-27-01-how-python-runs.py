# LLD 27.1 (How Python runs your code): a tiny import system with a module cache, a finder for defaults that are shared between calls, and a report of which names point at one object.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-01-how-python-runs.py
LECTURE = 'lld/27-python-interview/01-how-python-runs-your-code/README.md'

PROBLEMS = [
P(
    slug='py-mini-import-cache', title='Import System: Run a Module Body Once', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a small importer that runs each module body once, caches it before the body runs, and forgets a module whose body failed.',
    related=[
        {'slug': 'lifetime-container', 'why': 'Also creates something once and hands the same object back.'},
        {'slug': 'fresh-tag-list', 'why': 'Another "runs at one moment, not every call" idea.'},
    ],
    statement=r'''Python caches every imported module in `sys.modules`, so a module body runs **once**. Write a small model of that.

`Importer(sources)`: `sources` is a dict from module name to a function `body(module, importer)` that fills the module (the "module body").

- `import_module(name)` returns a `types.SimpleNamespace` whose `__name__` attribute is the name.
- The first call creates the module, stores it in `importer.modules` **before** running the body (so a circular import sees the half-filled module), then runs `body(module, importer)`.
- Every later call returns the **same** object and does **not** run the body again.
- If the body raises, remove the module from `importer.modules` and let the error go on, so the next import tries again.
- A name that is not in `sources` raises `ModuleNotFoundError`; a name that is not a string raises `TypeError`.
- `reload(name)` runs the body again on the **same** module object (old attributes stay unless the body changes them). A module that was never imported raises `ModuleNotFoundError`.
- `loaded()` returns the sorted names of the cached modules.

**Example**

```python
imp = Importer({"a": lambda m, i: setattr(m, "x", 1)})
imp.import_module("a") is imp.import_module("a")   # True, the body ran once
```''',
    starter=r'''import types


class Importer:
    def __init__(self, sources):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

runs = []

def body_a(module, importer):
    runs.append("a")
    module.x = 1

imp = Importer({"a": body_a, "b": lambda m, i: runs.append("b")})
a = imp.import_module("a")
assert a.x == 1 and a.__name__ == "a" and runs == ["a"]
assert imp.import_module("a") is a and runs == ["a"]
assert imp.loaded() == ["a"] and "a" in imp.modules and imp.modules["a"] is a
imp.import_module("b")
assert runs == ["a", "b"] and imp.loaded() == ["a", "b"]
assert raises(ModuleNotFoundError, imp.import_module, "zzz")
assert raises(TypeError, imp.import_module, 5) and raises(TypeError, imp.import_module, None)
assert raises(ModuleNotFoundError, Importer({"q": body_a}).reload, "q")
seen = {}

def body_circ1(module, importer):
    module.before = True
    seen["c2"] = importer.import_module("c2")
    module.after = True

def body_circ2(module, importer):
    c1 = importer.import_module("c1")
    seen["half"] = (hasattr(c1, "before"), hasattr(c1, "after"))
    module.ready = True

imp2 = Importer({"c1": body_circ1, "c2": body_circ2})
c1 = imp2.import_module("c1")
assert seen["half"] == (True, False) and c1.after is True and seen["c2"].ready is True
tries = []

def flaky(module, importer):
    tries.append(1)
    module.partial = True
    if len(tries) == 1:
        raise RuntimeError("boom")
    module.done = True

imp3 = Importer({"f": flaky})
assert raises(RuntimeError, imp3.import_module, "f")
assert "f" not in imp3.modules and imp3.loaded() == []
f = imp3.import_module("f")
assert f.done is True and len(tries) == 2 and imp3.loaded() == ["f"]
count = []

def counter(module, importer):
    count.append(1)
    module.n = len(count)
    if len(count) == 1:
        module.keep = "old"

imp4 = Importer({"k": counter})
k = imp4.import_module("k")
assert k.n == 1 and imp4.reload("k") is k and k.n == 2 and k.keep == "old" and len(count) == 2
assert imp4.import_module("k") is k and len(count) == 2
src = {"s": body_a}
imp5 = Importer(src)
src["t"] = body_a
assert raises(ModuleNotFoundError, imp5.import_module, "t") and imp5.import_module("s").x == 1
other = Importer({"a": body_a})
assert other.import_module("a") is not a and other.loaded() == ["a"] and imp.loaded() == ["a", "b"]''',
    solution=r'''import types


class Importer:
    def __init__(self, sources):
        self._sources = dict(sources)
        self.modules = {}

    def import_module(self, name):
        if type(name) is not str:
            raise TypeError("a module name must be a string")
        if name in self.modules:
            return self.modules[name]
        if name not in self._sources:
            raise ModuleNotFoundError("no module named " + name)
        module = types.SimpleNamespace(__name__=name)
        self.modules[name] = module
        try:
            self._sources[name](module, self)
        except BaseException:
            del self.modules[name]
            raise
        return module

    def reload(self, name):
        if name not in self.modules:
            raise ModuleNotFoundError("never imported: " + str(name))
        module = self.modules[name]
        self._sources[name](module, self)
        return module

    def loaded(self):
        return sorted(self.modules)''',
    explanation=r'''`sys.modules` is the whole trick: `import x` first looks `x` up there, and only runs the module body when it is missing. The entry is stored **before** the body runs so that two modules that import each other do not recurse forever; the second one simply sees the first one half-filled. If the body fails, the half-made module is removed, otherwise the next `import` would return a broken object, which is exactly what CPython does too.

`reload` shows the other side: the cache is a dict of live objects, so re-running the body on the same object keeps every old attribute that the new run does not touch.''',
    hints=[
        r'''Keep one dict from name to module and check it first.''',
        r'''Put the module in the dict before calling the body; remove it in an `except` that re-raises.''',
        r'''`reload` must reuse the cached object, not create a new one.''',
    ],
),
P(
    slug='py-shared-default-finder', title='Find the Defaults That Are Shared Between Calls', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a checker that lists the parameters of a function whose default value is one mutable object created at definition time.',
    related=[
        {'slug': 'fresh-tag-list', 'why': 'The bug this checker looks for, and its fix.'},
        {'slug': 'independent-settings', 'why': 'Objects that must not share state.'},
    ],
    statement=r'''A default value is created **once**, when `def` runs. If it is mutable, every call that uses it shares it. Write `shared_defaults(func)` that returns the names of the parameters that have such a default, **in the order of the signature**.

A default is shared-mutable when it is a `list`, `dict`, `set` or `bytearray`, **or** a `tuple` that contains (at any depth) such an object, because the container is fixed but the thing inside can still change.

Rules:

- parameters without a default, and defaults like `None`, numbers, strings, `()` or `frozenset()` are fine;
- keyword-only parameters count too; `*args` and `**kwargs` have no default;
- `func` must be callable, otherwise raise `TypeError`.

**Examples**

```python
def f(a, b=[], *, c={}, d=None): ...
shared_defaults(f)   # ['b', 'c']
```''',
    starter=r'''import inspect


def shared_defaults(func):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def f1(a, b=[], *, c={}, d=None):
    pass

def f2(x, y=1, z="s", w=(), v=frozenset(), u=None, t=3.5):
    pass

def f3(a=([],), b=(1, (2, {})), c=(1, 2), d=frozenset({1}), *args, e=bytearray(b"x"), **kw):
    pass

def f4(*args, **kwargs):
    pass

def f5(q={1, 2}, p=[1]):
    pass

class K:
    def m(self, items=[]):
        pass

    @staticmethod
    def s(opts={}):
        pass

assert shared_defaults(f1) == ["b", "c"]
assert shared_defaults(f2) == []
assert shared_defaults(f3) == ["a", "b", "e"]
assert shared_defaults(f4) == []
assert shared_defaults(f5) == ["q", "p"]
assert shared_defaults(K().m) == ["items"] and shared_defaults(K.s) == ["opts"]
assert shared_defaults(lambda a, b=[]: 0) == ["b"] and shared_defaults(lambda: 0) == []
assert shared_defaults(f1) == ["b", "c"] and f1.__defaults__ == ([],)
assert raises(TypeError, shared_defaults, 5) and raises(TypeError, shared_defaults, None) and raises(TypeError, shared_defaults, "f1")''',
    solution=r'''import inspect


def _is_shared(value):
    if isinstance(value, (list, dict, set, bytearray)):
        return True
    if isinstance(value, tuple):
        return any(_is_shared(item) for item in value)
    return False


def shared_defaults(func):
    if not callable(func):
        raise TypeError("shared_defaults needs a callable")
    names = []
    for name, param in inspect.signature(func).parameters.items():
        if param.default is not inspect.Parameter.empty and _is_shared(param.default):
            names.append(name)
    return names''',
    explanation=r'''`inspect.signature` gives every parameter with its default, in order, and marks "no default" with `Parameter.empty` (not `None`, because `None` is a legal default). The only subtle part is the container that looks safe: `(1, [])` is a tuple, and a tuple cannot change, but the list inside it can, so the check has to look **inside**.

This is the same fact as the mutable default bug: `def` runs once, so the default object lives on the function (`f.__defaults__`) and is the same one every time.''',
    hints=[
        r'''Loop over `inspect.signature(func).parameters.items()`.''',
        r'''Compare with `inspect.Parameter.empty`, not with `None`.''',
        r'''A tuple is shared when any element is shared: recurse.''',
    ],
),
P(
    slug='py-alias-groups', title='Which Names Point at the Same Object?', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Given a namespace, group the names that are bound to one and the same object, the way a variable is a name and not a box.',
    related=[
        {'slug': 'count-distinct-objects', 'why': 'Identity versus equality.'},
        {'slug': 'make-counter', 'why': 'Names and the objects they keep alive.'},
    ],
    statement=r'''A variable in Python is a **name bound to an object**. Write `alias_groups(namespace)`: `namespace` is a dict from name to value. Return the names that share one object (same `id`, not merely equal) as a list of groups.

- every group is a list of names sorted alphabetically, and has **two or more** names;
- the groups are sorted by their first name;
- names that start with an underscore are ignored;
- two equal but different objects (`[1]` and `[1]`) are **not** aliases;
- if `namespace` is not a `dict`, raise `TypeError`.

**Example**

```python
a = [1]
alias_groups({"a": a, "b": a, "c": [1]})   # [['a', 'b']]
```''',
    starter=r'''def alias_groups(namespace):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

a = [1]
b = {"k": 1}
o = object()
assert alias_groups({"a": a, "b": a, "c": [1]}) == [["a", "b"]]
assert alias_groups({}) == [] and alias_groups({"a": a, "b": [1]}) == []
assert alias_groups({"z": a, "y": a, "x": a}) == [["x", "y", "z"]]
assert alias_groups({"q": b, "p": b, "m": a, "n": a}) == [["m", "n"], ["p", "q"]]
assert alias_groups({"d": b, "c": b, "b": a, "a": a}) == [["a", "b"], ["c", "d"]]
assert alias_groups({"a": a, "z": a, "b": b, "c": b}) == [["a", "z"], ["b", "c"]]
assert alias_groups({"_hidden": o, "_other": o, "a": o}) == []
assert alias_groups({"_hidden": o, "a": o, "b": o}) == [["a", "b"]]
assert alias_groups({"n1": None, "n2": None}) == [["n1", "n2"]]
assert alias_groups({"s1": [1, 2], "s2": [1, 2], "s3": [1, 2]}) == []
copy = list(a)
assert alias_groups({"a": a, "copy": copy, "same": a}) == [["a", "same"]]
assert raises(TypeError, alias_groups, [("a", 1)]) and raises(TypeError, alias_groups, None)''',
    solution=r'''def alias_groups(namespace):
    if not isinstance(namespace, dict):
        raise TypeError("namespace must be a dict")
    by_id = {}
    for name, value in namespace.items():
        if name.startswith("_"):
            continue
        by_id.setdefault(id(value), []).append(name)
    groups = [sorted(names) for names in by_id.values() if len(names) > 1]
    return sorted(groups, key=lambda g: g[0])''',
    explanation=r'''`id(obj)` is the identity of the object, so grouping names by `id` shows the aliases directly. `==` would be wrong: two separate lists with the same items are equal but not aliases, and changing one does not change the other.

This is the picture behind "`b = a` copies nothing": the namespace is a dict from names to objects, and assignment only adds another key that points at the same object.''',
    hints=[
        r'''Use `id(value)` as a dict key and collect the names under it.''',
        r'''Skip names that start with `_` before grouping, and keep groups of two or more.''',
        r'''Sort the names in each group, then sort the groups by their first name.''',
    ],
),
]
