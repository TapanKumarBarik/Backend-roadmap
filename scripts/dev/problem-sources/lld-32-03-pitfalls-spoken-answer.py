# LLD 32.3 (Pitfalls and the Spoken Answer): a finder for overrides that narrow the parent's signature, a two-phase construction that never calls an overridable method from __init__, and a dispatcher whose unknown-key error helps.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-32-03-pitfalls-spoken-answer.py
LECTURE = 'lld/32-oop-pillar-4-polymorphism/03-pitfalls-and-spoken-answer/README.md'

PROBLEMS = [
P(
    slug='polymorphism-narrowed-override-finder', title='Polymorphism: Find Overrides That Accept Less Than the Parent', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a checker that compares the signatures of a child and its parent and reports each override that requires more arguments, accepts fewer, or demands a keyword argument the parent never had.',
    related=[
        {'slug': 'python-solid-lsp-shapes', 'why': 'The Liskov rule this checker automates.'},
        {'slug': 'lsp-substitution-checker', 'why': 'The run-time version of the same check.'},
    ],
    statement=r'''An override must accept **everything the parent accepts**. Write `narrowed_overrides(parent, child)` that finds the overrides that do not, by comparing signatures with `inspect.signature`.

A method is **compared** when `child` defines it itself (`vars(child)`) as a plain function, its name does not start with `_`, and `getattr(parent, name)` is also a plain function (use `inspect.isfunction`). Static methods, class methods, properties and data are skipped.

Count the *positional* parameters of a signature as those of kind `POSITIONAL_ONLY` or `POSITIONAL_OR_KEYWORD` (this includes `self`). For each compared method report these, as `(name, reason)` tuples:

- `"requires more arguments"`: the child has more positional parameters **without a default** than the parent.
- `"accepts fewer arguments"`: the child accepts fewer positional arguments at most than the parent. Counting: a function with `*args` accepts unlimited; otherwise it accepts as many as it has positional parameters.
- `"requires keyword argument <k>"` (one per name, `<k>` its name): the child has a keyword-only parameter `<k>` **without a default** and the parent has no parameter at all with that name.

Return the tuples **sorted** (a method can appear more than once). If either argument is not a class raise `TypeError`; if `child` is not a subclass of `parent` raise `ValueError`.

**Examples**

```python
class A:
    def save(self, data): ...
class B(A):
    def save(self, data, path): ...
narrowed_overrides(A, B)    # [('save', 'requires more arguments')]
```''',
    starter=r'''def narrowed_overrides(parent, child):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class A:
    def save(self, data): ...
    def load(self, key, default=None): ...
    def run(self, *args): ...
    def stop(self, force=False): ...
    def same(self, x): ...
    def _private(self, x): ...
    @staticmethod
    def make(a): ...
    @classmethod
    def build(cls, a): ...
    def thing(self, a): ...
    def kw(self, *, mode="a"): ...
class B(A):
    def save(self, data, path): ...
    def load(self, key): ...
    def run(self, a): ...
    def stop(self, force=False, *, hard): ...
    def same(self, x): ...
    def _private(self, x, y, z): ...
    @staticmethod
    def make(a, b, c): ...
    @classmethod
    def build(cls, a, b): ...
    thing = 5
    def brand_new(self, a, b, c): ...
    def kw(self, *, mode="a", fast): ...
assert narrowed_overrides(A, B) == [("kw", "requires keyword argument fast"), ("load", "accepts fewer arguments"), ("run", "accepts fewer arguments"), ("run", "requires more arguments"), ("save", "requires more arguments"), ("stop", "requires keyword argument hard")]
class Wider(A):
    def save(self, data, path=None): ...
    def load(self, key, default=None, extra=1): ...
    def run(self, *args, **kwargs): ...
    def stop(self, force=False, *, hard=True): ...
    def same(self, x, *rest): ...
assert narrowed_overrides(A, Wider) == []
assert narrowed_overrides(A, A) == [] and narrowed_overrides(A, type("Empty", (A,), {})) == []
class P2:
    def m(self, a, b=1, c=2): ...
    def n(self, a, *, k=1): ...
    def o(self, a, /, b): ...
class C2(P2):
    def m(self, a, b=1): ...
    def n(self, a, *, j): ...
    def o(self, a, b, c): ...
assert narrowed_overrides(P2, C2) == [("m", "accepts fewer arguments"), ("n", "requires keyword argument j"), ("o", "requires more arguments")]
class P3:
    def m(self, a): ...
    def n(self, *, speed=1): ...
class C3(P3):
    def m(self, a, *, a2): ...
    def n(self, *, speed): ...
assert narrowed_overrides(P3, C3) == [("m", "requires keyword argument a2")]
class P4:
    def f(self, x): ...
class C4(P4):
    def f(self, *, x): ...
assert narrowed_overrides(P4, C4) == [("f", "accepts fewer arguments")]
class Mid(A):
    pass
class Leaf(Mid):
    def save(self, data, path): ...
assert narrowed_overrides(A, Leaf) == [("save", "requires more arguments")]
assert narrowed_overrides(Mid, Leaf) == [("save", "requires more arguments")]
class PO:
    def q(self, a, /, b, c=1): ...
class CO(PO):
    def q(self, a, b): ...
assert narrowed_overrides(PO, CO) == [("q", "accepts fewer arguments")]
class PV:
    def r(self, a, **kw): ...
    def m(self, a): ...
    size = 3
class CV(PV):
    def r(self, a, b): ...
    def m(self, *, k): ...
    def size(self, a, b): ...
assert narrowed_overrides(PV, CV) == [("m", "accepts fewer arguments"), ("m", "requires keyword argument k"), ("r", "requires more arguments")]
class Free:
    def save(self, a, b, c): ...
assert raises(ValueError, narrowed_overrides, B, A) and raises(ValueError, narrowed_overrides, A, Free)
assert raises(TypeError, narrowed_overrides, A(), B) and raises(TypeError, narrowed_overrides, A, B()) and raises(TypeError, narrowed_overrides, "A", B) and raises(TypeError, narrowed_overrides, A, None)''',
    solution=r'''import inspect


def narrowed_overrides(parent, child):
    if not isinstance(parent, type) or not isinstance(child, type):
        raise TypeError("parent and child must be classes")
    if not issubclass(child, parent):
        raise ValueError("child must be a subclass of parent")
    positional = (inspect.Parameter.POSITIONAL_ONLY, inspect.Parameter.POSITIONAL_OR_KEYWORD)

    def shape(function):
        params = list(inspect.signature(function).parameters.values())
        pos = [p for p in params if p.kind in positional]
        required = sum(1 for p in pos if p.default is inspect.Parameter.empty)
        limit = float("inf") if any(p.kind is inspect.Parameter.VAR_POSITIONAL for p in params) else len(pos)
        required_kw = [p.name for p in params if p.kind is inspect.Parameter.KEYWORD_ONLY and p.default is inspect.Parameter.empty]
        return required, limit, required_kw, {p.name for p in params}

    found = []
    for name, value in vars(child).items():
        if name.startswith("_") or not inspect.isfunction(value):
            continue
        inherited = getattr(parent, name, None)
        if not inspect.isfunction(inherited):
            continue
        child_required, child_limit, child_kw, _ = shape(value)
        parent_required, parent_limit, _, parent_names = shape(inherited)
        if child_required > parent_required:
            found.append((name, "requires more arguments"))
        if child_limit < parent_limit:
            found.append((name, "accepts fewer arguments"))
        for keyword in child_kw:
            if keyword not in parent_names:
                found.append((name, f"requires keyword argument {keyword}"))
    return sorted(found)''',
    explanation=r'''Liskov in terms of signatures: a caller written for the parent passes the parent's arguments, so the child must **need no more** than the parent needs and **allow no fewer** than the parent allows. Counting required positional parameters answers the first, and a ceiling on positional arguments (infinite with `*args`) answers the second. A new *required* keyword-only parameter is the same break in disguise, because the old call does not supply it.

The checker only looks at signatures, so it finds the problem before any caller does, but it cannot see types or behaviour: that is what a run-time substitution test is for. Note `getattr(parent, name)` is used so a method inherited by the parent from a grandparent counts too.''',
    hints=[
        r'''Reduce each signature to four facts: required positional count, positional limit, required keyword-only names, all parameter names.''',
        r'''A `*args` parameter makes the positional limit infinite (`float("inf")`).''',
        r'''Compare only functions defined in `vars(child)` and found as functions on the parent.''',
    ],
),
P(
    slug='polymorphism-two-phase-construction', title='Polymorphism: Never Call an Overridable Method From __init__', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a Widget whose create() builds the whole object first and only then calls the overridable on_ready hook, children before parents, each exactly once.',
    related=[
        {'slug': 'abstract-channel-template', 'why': 'A base class that owns the order of the steps.'},
        {'slug': 'oop-vehicle-super', 'why': 'Constructors that chain with super().'},
    ],
    statement=r'''A constructor that calls an overridable method runs the **child's** version before the child's `__init__` has set anything. The fix is two phases: build first, then call the hook. Write `Widget`:

- `Widget(name, children=())`: `name` a non-empty string (else `ValueError`); `children` an iterable of `Widget`s (anything else in it raises `TypeError`). It sets `name`, `children` (a **list**), `events = []` and `ready = False`. **Constructing a widget must not call `on_ready`.**
- `on_ready()`: the hook; the default appends `"ready"` to `events`.
- `Widget.create(*args, **kwargs)`: a class method that builds `cls(*args, **kwargs)`, then makes it ready, and returns it.
- Making a widget ready (internal): if it is already `ready`, do nothing. Otherwise make each child ready **first**, in order, then call `on_ready()`, then set `ready = True`. If a hook raises, the error propagates, that widget stays not ready and the widgets that already finished stay ready.
- `describe()`: `"<ClassName>(<name>)"`.

**Examples**

```python
class Button(Widget):
    def __init__(self, name, label, children=()):
        super().__init__(name, children)
        self.label = label
    def on_ready(self):
        self.events.append("label=" + self.label)
Button.create("ok", "OK").events     # ['label=OK']
Button("ok", "OK").events            # []
```''',
    starter=r'''class Widget:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Button(Widget):
    def __init__(self, name, label, children=()):
        super().__init__(name, children)
        self.label = label
    def on_ready(self):
        super().on_ready()
        self.events.append("label=" + self.label)
w = Widget("plain")
assert w.name == "plain" and w.children == [] and w.events == [] and w.ready is False
assert Widget.create("plain").events == ["ready"] and Widget.create("plain").ready is True
b = Button("ok", "OK")
assert b.events == [] and b.ready is False
c = Button.create("ok", "OK")
assert isinstance(c, Button) and c.events == ["ready", "label=OK"] and c.ready is True and c.label == "OK"
assert c.describe() == "Button(ok)" and Widget("x").describe() == "Widget(x)"
order = []
class Logged(Widget):
    def on_ready(self):
        order.append(self.name)
        super().on_ready()
leaf1, leaf2 = Logged("leaf1"), Logged("leaf2")
mid = Logged("mid", [leaf1])
top = Logged.create("top", [mid, leaf2])
assert order == ["leaf1", "mid", "leaf2", "top"]
assert leaf1.ready and leaf2.ready and mid.ready and top.ready and top.events == ["ready"] and leaf1.events == ["ready"]
assert top.children == [mid, leaf2] and isinstance(top.children, list)
again = Logged.create("again", [leaf1, leaf2])
assert order == ["leaf1", "mid", "leaf2", "top", "again"] and leaf1.events == ["ready"]
kids = (Logged("a"), Logged("b"))
g = Logged.create("g", children=kids)
assert order[-3:] == ["a", "b", "g"] and g.children == list(kids)
class Boom(Widget):
    def on_ready(self):
        raise RuntimeError("boom")
n = len(order)
assert raises(RuntimeError, Logged.create, "p2", [Logged("fine"), Boom("bad2"), Logged("never")])
assert order[n:] == ["fine"]
class NoRun(Widget):
    runs = 0
    def __init__(self, name):
        super().__init__(name)
        raise ValueError("cannot build")
    def on_ready(self):
        NoRun.runs += 1
assert raises(ValueError, NoRun.create, "x") and NoRun.runs == 0
class Peek(Widget):
    during = []
    def on_ready(self):
        Peek.during.append(self.ready)
p = Peek.create("p")
assert Peek.during == [False] and p.ready is True
class Early(Widget):
    seen = []
    def __init__(self, name):
        super().__init__(name)
        self.extra = "set"
    def on_ready(self):
        Early.seen.append(self.extra)
assert Early.create("e").ready is True and Early.seen == ["set"]
Early("e2")
assert Early.seen == ["set"]
assert Widget.create(name="kw").name == "kw" and Button.create(name="kw", label="L").events == ["ready", "label=L"]
for bad_name in ("", "  ", 5, None):
    assert raises(ValueError, Widget, bad_name), bad_name
    assert raises(ValueError, Widget.create, bad_name), bad_name
assert raises(TypeError, Widget, "x", ["not a widget"]) and raises(TypeError, Widget, "x", [Widget("ok"), 5]) and raises(TypeError, Widget, "x", 5)
shared = Widget("s")
one, two = Widget("one", [shared]), Widget("two", [shared])
Widget.create("root", [one, two])
assert shared.events == ["ready"] and one.ready and two.ready''',
    solution=r'''class Widget:
    def __init__(self, name, children=()):
        if type(name) is not str or not name.strip():
            raise ValueError("name must be a non-empty string")
        kids = list(children)
        for child in kids:
            if not isinstance(child, Widget):
                raise TypeError("children must be widgets")
        self.name = name
        self.children = kids
        self.events = []
        self.ready = False

    def on_ready(self):
        self.events.append("ready")

    @classmethod
    def create(cls, *args, **kwargs):
        widget = cls(*args, **kwargs)
        widget._make_ready()
        return widget

    def _make_ready(self):
        if self.ready:
            return
        for child in self.children:
            child._make_ready()
        self.on_ready()
        self.ready = True

    def describe(self):
        return f"{type(self).__name__}({self.name})"''',
    explanation=r'''In `__init__`, the object is only half built: if the base class called `self.on_ready()` there, a subclass's `on_ready` would run **before** the subclass's own `__init__` had set `self.label`. Splitting construction into `__init__` (state only) and `create` (state, then hook) removes the problem, because by the time the hook runs every `__init__` in the chain has finished.

The tree rule (children first, each once, a flag so a shared child is not readied twice) is the part that makes the hook safe to override: the parent's `on_ready` can rely on its children being ready. A failure leaves `ready` false on the widget whose hook raised, so it can be retried.''',
    hints=[
        r'''Keep `__init__` free of hook calls; put the hook call in a class method that runs after construction.''',
        r'''Write one internal method that returns early if `ready`, readies the children, calls `on_ready`, then sets `ready`.''',
        r'''Set `ready = True` only **after** the hook returned.''',
    ],
),
P(
    slug='polymorphism-dispatcher-helpful-unknown-key', title='Polymorphism: An Unknown Key That Explains Itself', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a dispatcher table whose unknown-key error lists what is known and suggests the closest name, instead of silently using a default.',
    related=[
        {'slug': 'python-solid-strategy-registry', 'why': 'The table this dispatcher guards.'},
        {'slug': 'sender-registry', 'why': 'A registry where a wrong name must fail clearly.'},
    ],
    statement=r'''A table of handlers replaces a ladder, but a silent default (`return base`) hides typos. Write `Dispatcher`:

- `Dispatcher(handlers=None)`: an optional dict `{key: function}` to start with. Keys must be non-empty strings and values callable (else `TypeError`).
- `register(key, function)`: add one; same validation; an existing key raises `ValueError`. Returns `None`.
- `keys()`: the sorted list of keys.
- `call(key, *args, **kwargs)`: run the handler and return its result. A non-string key raises `TypeError`. An unknown key raises `LookupError` with the message:
  `unknown key 'vip'; known: member, senior, student` (keys sorted, joined by `", "`), or `unknown key 'vip'; nothing is registered` when the table is empty. Use `repr` for the key.
- If `difflib.get_close_matches(key, sorted_keys, n=1, cutoff=0.6)` finds a match, add `; did you mean 'student'?` (again with `repr`) to the end of the message.

Errors raised **by a handler** must pass through untouched.

**Examples**

```python
d = Dispatcher({"student": lambda p: p // 2})
d.call("studnet", 100)
# LookupError: unknown key 'studnet'; known: student; did you mean 'student'?
```''',
    starter=r'''class Dispatcher:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def text_of(call, *args):
    try:
        call(*args)
    except Exception as error:
        return type(error).__name__ + ": " + str(error)
    return None

d = Dispatcher({"student": lambda p: p // 2, "senior": lambda p: p * 7 // 10})
d.register("member", lambda p: p * 9 // 10)
assert d.keys() == ["member", "senior", "student"]
assert d.call("student", 100) == 50 and d.call("senior", 100) == 70 and d.call("member", 100) == 90
assert text_of(d.call, "studnet", 100) == "LookupError: unknown key 'studnet'; known: member, senior, student; did you mean 'student'?"
assert text_of(d.call, "vip", 100) == "LookupError: unknown key 'vip'; known: member, senior, student"
assert text_of(d.call, "", 100) == "LookupError: unknown key ''; known: member, senior, student"
assert text_of(d.call, "Student", 100) == "LookupError: unknown key 'Student'; known: member, senior, student; did you mean 'student'?"
assert text_of(d.call, "seniors", 1) == "LookupError: unknown key 'seniors'; known: member, senior, student; did you mean 'senior'?"
assert text_of(d.call, "xyzzy") == "LookupError: unknown key 'xyzzy'; known: member, senior, student"
assert isinstance(Dispatcher().keys(), list) and Dispatcher().keys() == []
assert text_of(Dispatcher().call, "vip") == "LookupError: unknown key 'vip'; nothing is registered"
assert text_of(Dispatcher().call, "x", 1, 2) == "LookupError: unknown key 'x'; nothing is registered"
assert raises(LookupError, d.call, "nope") and not raises(KeyError, d.call, "nope")
assert d.register("vip", lambda p: p) is None and d.call("vip", 7) == 7 and d.keys() == ["member", "senior", "student", "vip"]
assert text_of(d.call, "vap", 7) == "LookupError: unknown key 'vap'; known: member, senior, student, vip; did you mean 'vip'?"
assert raises(ValueError, d.register, "vip", lambda p: p) and raises(ValueError, d.register, "student", len)
e = Dispatcher()
e.register("join", lambda *parts, sep="-": sep.join(parts))
assert e.call("join", "a", "b") == "a-b" and e.call("join", "a", "b", sep="+") == "a+b" and e.call("join") == ""
e.register("fail", lambda: 1 / 0)
assert text_of(e.call, "fail") == "ZeroDivisionError: division by zero"
e.register("nokey", lambda: {}["k"])
assert raises(KeyError, e.call, "nokey")
for bad in (5, None, ["a"], b"a"):
    assert raises(TypeError, d.call, bad), bad
    assert raises(TypeError, e.register, bad, len), bad
for bad in ("", 5, None):
    assert raises(TypeError, Dispatcher, {bad: len}), bad
for bad in (5, None, "x", [1]):
    assert raises(TypeError, Dispatcher, {"k": bad}), bad
    assert raises(TypeError, e.register, "z", bad), bad
assert raises(TypeError, Dispatcher, [("a", len)]) and raises(TypeError, Dispatcher, 5)
start = {"a": len}
f = Dispatcher(start)
start["b"] = len
assert f.keys() == ["a"]
assert Dispatcher({}).keys() == []
g, h = Dispatcher(), Dispatcher()
g.register("only_g", len)
assert h.keys() == [] and g.keys() == ["only_g"]''',
    solution=r'''import difflib


class Dispatcher:
    def __init__(self, handlers=None):
        self._handlers = {}
        if handlers is not None:
            if not isinstance(handlers, dict):
                raise TypeError("handlers must be a dict")
            for key, function in handlers.items():
                self._check(key, function)
                self._handlers[key] = function

    @staticmethod
    def _check(key, function):
        if type(key) is not str or not key:
            raise TypeError("a key must be a non-empty string")
        if not callable(function):
            raise TypeError("a handler must be callable")

    def register(self, key, function):
        self._check(key, function)
        if key in self._handlers:
            raise ValueError(f"{key!r} is already registered")
        self._handlers[key] = function

    def keys(self):
        return sorted(self._handlers)

    def call(self, key, *args, **kwargs):
        if type(key) is not str:
            raise TypeError("a key must be a string")
        if key not in self._handlers:
            known = self.keys()
            if known:
                message = f"unknown key {key!r}; known: " + ", ".join(known)
            else:
                message = f"unknown key {key!r}; nothing is registered"
            close = difflib.get_close_matches(key, known, n=1, cutoff=0.6)
            if close:
                message += f"; did you mean {close[0]!r}?"
            raise LookupError(message)
        return self._handlers[key](*args, **kwargs)''',
    explanation=r'''The table replaces the ladder, but the ladder's `else: return base` was doing something the table must not copy: it turned a typo into a wrong price. A dispatcher that fails with the full list of known keys, and the nearest one, makes the typo fix obvious. `difflib.get_close_matches` ranks by similarity; the `0.6` cutoff keeps `vip` from "suggesting" `senior`.

The error type matters too. `LookupError` is the parent of `KeyError`, but unlike `KeyError` its message is shown as written (a `KeyError` wraps its message in quotes), and a handler's own `KeyError` stays a `KeyError` because `call` does not catch anything.''',
    hints=[
        r'''Validate keys and handlers in one helper used by both `__init__` and `register`.''',
        r'''Build the message first, then add the suggestion with `difflib.get_close_matches(key, known, n=1, cutoff=0.6)`.''',
        r'''Do not wrap the handler call in `try`: its errors must pass through.''',
    ],
),
]
