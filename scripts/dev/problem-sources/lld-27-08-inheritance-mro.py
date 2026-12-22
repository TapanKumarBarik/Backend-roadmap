# LLD 27.8 (Inheritance, super() and the MRO): the C3 linearisation by hand, cooperative mixins that work in any order, and a report of which class wins an attribute lookup.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-08-inheritance-mro.py
LECTURE = 'lld/27-python-interview/08-inheritance-super-and-the-mro/README.md'

PROBLEMS = [
P(
    slug='py-c3-linearize', title='Compute the MRO by Hand (C3 Linearisation)', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Implement the C3 merge that Python uses to order base classes, and reject hierarchies that have no consistent order.',
    related=[
        {'slug': 'oop-multiple-inheritance-mro', 'why': 'Predict the walk order for a diamond.'},
        {'slug': 'oop-vehicle-super', 'why': 'Calling super correctly.'},
    ],
    statement=r'''Write `c3_mro(name, bases)`.

`bases` is a dict from a class name to the **list of its direct base names, in order** (a class with no bases has `[]`; `object` is left out). Return the list of names in the order Python would use for `name`:

`L[C] = [C] + merge(L[B1], L[B2], ..., [B1, B2, ...])`

where `merge` repeatedly takes the first head that is **not in the tail of any other list**, appends it to the result, and removes it from every list's front. If at some point no head qualifies, the hierarchy has no consistent order and you raise `TypeError`.

Also: an unknown name (the class itself or any base) raises `ValueError`; a class listing the same base twice raises `TypeError`; a cycle raises `ValueError`.

**Example**

```python
bases = {"A": [], "B": ["A"], "C": ["A"], "D": ["B", "C"]}
c3_mro("D", bases)    # ['D', 'B', 'C', 'A']
```''',
    starter=r'''def c3_mro(name, bases):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def real(name, spec):
    made = {}
    def build(n):
        if n not in made:
            made[n] = type(n, tuple(build(b) for b in spec[n]), {})
        return made[n]
    return [c.__name__ for c in build(name).__mro__][:-1]

diamond = {"A": [], "B": ["A"], "C": ["A"], "D": ["B", "C"]}
assert c3_mro("D", diamond) == ["D", "B", "C", "A"] == real("D", diamond)
assert c3_mro("A", diamond) == ["A"] and c3_mro("B", diamond) == ["B", "A"]
swap = {"A": [], "B": ["A"], "C": ["A"], "D": ["C", "B"]}
assert c3_mro("D", swap) == ["D", "C", "B", "A"] == real("D", swap)
chain = {"A": [], "B": ["A"], "C": ["B"], "D": ["C"]}
assert c3_mro("D", chain) == ["D", "C", "B", "A"]
flat = {"X": [], "Y": [], "Z": ["X", "Y"], "W": ["Y", "X"]}
assert c3_mro("Z", flat) == ["Z", "X", "Y"] == real("Z", flat) and c3_mro("W", flat) == ["W", "Y", "X"]
classic = {"O": [], "A": ["O"], "B": ["O"], "C": ["O"], "D": ["O"], "E": ["O"], "K1": ["A", "B", "C"], "K2": ["D", "B", "E"], "K3": ["D", "A"], "Z": ["K1", "K2", "K3"]}
assert c3_mro("Z", classic) == ["Z", "K1", "K2", "K3", "D", "A", "B", "C", "E", "O"] == real("Z", classic)
assert c3_mro("K2", classic) == real("K2", classic) and c3_mro("K3", classic) == ["K3", "D", "A", "O"]
mixin = {"Base": [], "Log": [], "Audit": ["Log"], "Svc": ["Audit", "Base"], "Svc2": ["Base", "Audit"]}
assert c3_mro("Svc", mixin) == ["Svc", "Audit", "Log", "Base"] == real("Svc", mixin)
assert c3_mro("Svc2", mixin) == ["Svc2", "Base", "Audit", "Log"] == real("Svc2", mixin)
wide = {"A": [], "B": [], "C": [], "D": ["A", "B", "C"]}
assert c3_mro("D", wide) == ["D", "A", "B", "C"]
deep = {"A": [], "B": ["A"], "C": ["A"], "D": ["B"], "E": ["C"], "F": ["D", "E"]}
assert c3_mro("F", deep) == ["F", "D", "B", "E", "C", "A"] == real("F", deep)
bad_order = {"A": [], "B": ["A"], "C": ["A", "B"]}
assert raises(TypeError, c3_mro, "C", bad_order) and c3_mro("B", bad_order) == ["B", "A"]
bad = {"X": [], "Y": [], "A": ["X", "Y"], "B": ["Y", "X"], "C": ["A", "B"]}
assert raises(TypeError, c3_mro, "C", bad) and c3_mro("A", bad) == ["A", "X", "Y"]
assert raises(TypeError, c3_mro, "C", {"A": [], "C": ["A", "A"]})
assert raises(ValueError, c3_mro, "Q", diamond) and raises(ValueError, c3_mro, "D", {"D": ["Nope"]}) and raises(ValueError, c3_mro, "A", {"A": ["A"]})
assert raises(ValueError, c3_mro, "A", {"A": ["B"], "B": ["A"]}) and raises(ValueError, c3_mro, "A", {"A": ["B"], "B": ["C"], "C": ["A"]})
snapshot = {"A": [], "B": ["A"], "C": ["A"], "D": ["B", "C"]}
c3_mro("D", snapshot)
assert snapshot == {"A": [], "B": ["A"], "C": ["A"], "D": ["B", "C"]}
assert c3_mro("D", snapshot) == c3_mro("D", snapshot) and c3_mro("D", snapshot) is not c3_mro("D", snapshot)''',
    solution=r'''def c3_mro(name, bases):
    def linear(n, trail):
        if n not in bases:
            raise ValueError("unknown class: " + str(n))
        if n in trail:
            raise ValueError("cycle through " + n)
        direct = bases[n]
        if len(set(direct)) != len(direct):
            raise TypeError("duplicate base class in " + n)
        parents = [linear(b, trail + [n]) for b in direct]
        return [n] + merge(parents + [list(direct)])

    def merge(lists):
        lists = [list(x) for x in lists if x]
        result = []
        while lists:
            for candidate in (l[0] for l in lists):
                if not any(candidate in l[1:] for l in lists):
                    break
            else:
                raise TypeError("no consistent method resolution order")
            result.append(candidate)
            for l in lists:
                if l[0] == candidate:
                    del l[0]
            lists = [l for l in lists if l]
        return result

    return linear(name, [])''',
    explanation=r'''C3 is "merge the parents' orders, keep the direct-base order, and never place a class before one of its own subclasses". The rule *not in the tail of any other list* is what enforces that: a class that still has to appear after some other class in some list cannot be taken yet.

`D(B, C)` with `B(A)` and `C(A)` gives `D B C A`: `A` is in the tail of both parent lists until `B` and `C` have both been taken, so it comes last. When two bases disagree about order (`A(X, Y)` and `B(Y, X)`, then `C(A, B)`), no head is ever acceptable and Python raises the same `TypeError` you raise here.''',
    hints=[
        r'''Recursion: the linearisation of a class is itself plus the merge of its parents' linearisations and the list of its direct bases.''',
        r'''In `merge`, a head is acceptable only if it appears in **no list's tail** (`l[1:]`).''',
        r'''Compare with `type(name, bases, {}).__mro__` in a scratch file to check your answers.''',
    ],
),
P(
    slug='py-cooperative-mixins', title='Cooperative Mixins That Work in Any Order', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a base class and three mixins whose __init__ and handle() call super() exactly once, so any combination and any order works.',
    related=[
        {'slug': 'oop-vehicle-super', 'why': 'super() in a simple chain.'},
        {'slug': 'oop-person-student-teacher', 'why': 'Sharing and extending a base.'},
    ],
    statement=r'''Write the classes `Base`, `LoggingMixin`, `RetryMixin` and `AuditMixin` so that **any** class built from them, in any order, works. The tests will build classes such as `class Service(LoggingMixin, AuditMixin, Base)` and `class Other(Base, RetryMixin)`.

- `Base(name, **extra)`: stores `name`; **any** other keyword left over reaches `object.__init__` and raises `TypeError`, so a typo is never silently swallowed. Keep a list `init_order` on the instance: every `__init__` in the chain appends its class name (`"Base"`, `"LoggingMixin"`...) when it runs, so tests can see that each one ran **exactly once**.
- `LoggingMixin(prefix="log", **kwargs)`, `RetryMixin(retries=2, **kwargs)`, `AuditMixin(actor="system", **kwargs)`: store their option, append their name to `init_order`, and pass everything else on with `super().__init__(**kwargs)`.
- `handle(event)` returns a list of strings. `Base.handle` returns `["base:" + event]`. Each mixin calls `super().handle(event)` **first** and then appends one entry: `"<prefix>:logged"`, `"retries=<n>"`, `"audit:<actor>"`.
- So the order of the result is **base first, then the mixins from the right of the class list to the left** (the reverse of the MRO).
- A mixin listed **after** `Base` still has its `__init__` run (because `Base.__init__` passes the rest along), but its `handle` is never reached: `Base.handle` does not call `super()`.

**Example**

```python
class S(LoggingMixin, Base): pass
S(name="x").handle("go")   # ['base:go', 'log:logged']
```''',
    starter=r'''class Base:
    def __init__(self, name, **extra):
        ...


class LoggingMixin:
    ...


class RetryMixin:
    ...


class AuditMixin:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Service(LoggingMixin, AuditMixin, Base):
    pass

s = Service(name="svc")
assert s.name == "svc" and s.init_order == ["LoggingMixin", "AuditMixin", "Base"]
assert s.handle("go") == ["base:go", "audit:system", "log:logged"]
class Reverse(AuditMixin, LoggingMixin, Base):
    pass
r = Reverse(name="r")
assert r.init_order == ["AuditMixin", "LoggingMixin", "Base"] and r.handle("x") == ["base:x", "log:logged", "audit:system"]
class Other(Base, RetryMixin):
    pass
o = Other(name="o", retries=5)
assert o.handle("e") == ["base:e"] and o.init_order == ["RetryMixin", "Base"] and o.retries == 5
class Full(RetryMixin, LoggingMixin, AuditMixin, Base):
    pass
f = Full(name="f", retries=4, prefix="app", actor="bob")
assert f.name == "f" and f.retries == 4 and f.prefix == "app" and f.actor == "bob"
assert f.init_order == ["RetryMixin", "LoggingMixin", "AuditMixin", "Base"]
assert f.handle("evt") == ["base:evt", "audit:bob", "app:logged", "retries=4"]
d = Full(name="d")
assert d.retries == 2 and d.prefix == "log" and d.actor == "system" and d.handle("z") == ["base:z", "audit:system", "log:logged", "retries=2"]
class Pair(LoggingMixin, Base):
    pass
p = Pair(name="p", prefix="P")
assert p.handle("q") == ["base:q", "P:logged"] and not hasattr(p, "retries") and not hasattr(p, "actor")
assert raises(TypeError, lambda: Service(name="x", color="red")) and raises(TypeError, lambda: Full(name="x", retrys=3)) and raises(TypeError, lambda: Base(name="x", other=1))
assert raises(TypeError, Service) and raises(TypeError, lambda: Full(retries=1)) and raises(TypeError, Base)
first, second = Service(name="a", prefix="1"), Service(name="b", prefix="2")
assert first.init_order is not second.init_order and first.handle("e") == ["base:e", "audit:system", "1:logged"] and second.handle("e")[2] == "2:logged"
assert Base(name="plain").handle("e") == ["base:e"] and Base(name="plain").init_order == ["Base"]
assert [c.__name__ for c in Full.__mro__][:5] == ["Full", "RetryMixin", "LoggingMixin", "AuditMixin", "Base"]
assert LoggingMixin.__dict__.get("init_order") is None and "init_order" not in vars(Base)''',
    solution=r'''class Base:
    def __init__(self, name, **extra):
        super().__init__(**extra)
        self.name = name
        self.init_order = getattr(self, "init_order", [])
        self.init_order.append("Base")

    def handle(self, event):
        return ["base:" + event]


class LoggingMixin:
    def __init__(self, prefix="log", **kwargs):
        self.init_order = getattr(self, "init_order", [])
        self.init_order.append("LoggingMixin")
        self.prefix = prefix
        super().__init__(**kwargs)

    def handle(self, event):
        result = super().handle(event)
        result.append(self.prefix + ":logged")
        return result


class RetryMixin:
    def __init__(self, retries=2, **kwargs):
        self.init_order = getattr(self, "init_order", [])
        self.init_order.append("RetryMixin")
        self.retries = retries
        super().__init__(**kwargs)

    def handle(self, event):
        result = super().handle(event)
        result.append("retries=" + str(self.retries))
        return result


class AuditMixin:
    def __init__(self, actor="system", **kwargs):
        self.init_order = getattr(self, "init_order", [])
        self.init_order.append("AuditMixin")
        self.actor = actor
        super().__init__(**kwargs)

    def handle(self, event):
        result = super().handle(event)
        result.append("audit:" + self.actor)
        return result''',
    explanation=r'''`super()` does not mean "my parent": it means "the next class in the **instance's** MRO". In `Service(LoggingMixin, AuditMixin, Base)` the chain is `Service, LoggingMixin, AuditMixin, Base, object`, so `LoggingMixin.__init__` calling `super().__init__(**kwargs)` reaches `AuditMixin`, not `Base`. That is why every mixin must (1) take the options it owns, (2) pass **all the rest** along, and (3) call `super()` exactly once.

Because `Base` is last, the unknown keyword that nobody consumed finally reaches `object.__init__`, which refuses it with a `TypeError`: typos are caught for free. In `handle`, calling `super()` first and appending after means the result is built from the bottom of the MRO upwards.''',
    hints=[
        r'''Every `__init__` signature: its own options with defaults, then `**kwargs`; the last line is `super().__init__(**kwargs)`.''',
        r'''Create `init_order` lazily with `getattr(self, "init_order", [])` so whichever class runs first creates it.''',
        r'''`Base.__init__` passes `**extra` to `super().__init__` so an unknown keyword ends at `object` and fails there.''',
    ],
),
P(
    slug='py-lookup-report', title='Which Class Wins the Lookup? A Report on Overrides', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Walk the MRO to say which class provides an attribute, which definitions it hides, and which methods a class overrides.',
    related=[
        {'slug': 'oop-multiple-inheritance-mro', 'why': 'The walk order.'},
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'Class attribute lookup.'},
    ],
    statement=r'''Write two functions that use `cls.__mro__`.

`lookup_report(cls, name)` returns a tuple `(winner, hidden)`:

- `winner` is the first class in the MRO whose **own** `__dict__` (`vars(klass)`) contains `name`, or `None` if no class defines it;
- `hidden` is the list of the classes **after** the winner (in MRO order) that also define `name`: the definitions that are shadowed.

`overridden_methods(cls)` returns the **sorted** list of names defined in `cls` itself that are **callable functions** (plain functions, `staticmethod`, `classmethod` or `property` all count as "defined methods"), do **not** start with `_`, and are also defined by at least one **other** class in the MRO.

Raise `TypeError` if `cls` is not a class; `lookup_report` also needs `name` to be a string (`TypeError`).

**Example**

```python
class A: x = 1
class B(A): x = 2
lookup_report(B, "x")    # (B, [A])
```''',
    starter=r'''def lookup_report(cls, name):
    ...


def overridden_methods(cls):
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
    x = 1
    def run(self):
        return "A"
    def only_a(self):
        return 1
    @staticmethod
    def make():
        return "A"
    @property
    def size(self):
        return 1
    def _hidden(self):
        return 0

class B(A):
    x = 2
    def run(self):
        return "B"
    def only_b(self):
        return 2
    @classmethod
    def make(cls):
        return "B"
    @property
    def size(self):
        return 2
    def _hidden(self):
        return 1

class C(A):
    def run(self):
        return "C"
    only_a = None

class D(B, C):
    def run(self):
        return "D"

assert lookup_report(A, "x") == (A, [])
assert lookup_report(B, "x") == (B, [A])
assert lookup_report(D, "x") == (B, [A])
assert lookup_report(D, "run") == (D, [B, C, A])
assert lookup_report(C, "run") == (C, [A])
assert lookup_report(D, "only_a") == (C, [A])
assert lookup_report(D, "only_b") == (B, [])
assert lookup_report(D, "nothing") == (None, []) and lookup_report(A, "only_b") == (None, [])
assert lookup_report(D, "__init__") == (object, []) and lookup_report(A, "__str__") == (object, [])
assert lookup_report(D, "__doc__") == (D, [B, C, A, object]) and lookup_report(object, "__init__") == (object, [])
assert lookup_report(D, "size") == (B, [A])
assert lookup_report(D, "make") == (B, [A])
assert overridden_methods(A) == [] and overridden_methods(B) == ["make", "run", "size"]
assert overridden_methods(C) == ["run"] and overridden_methods(D) == ["run"]
class E(A):
    pass
class F(E):
    data = 5
    def other(self):
        return 1
assert overridden_methods(E) == [] and overridden_methods(F) == [] and lookup_report(F, "run") == (A, []) and lookup_report(F, "data") == (F, [])
class G(F):
    data = 6
    def run(self):
        return "G"
    def __repr__(self):
        return "G"
    def __str__(self):
        return "g"
assert overridden_methods(G) == ["run"] and lookup_report(G, "data") == (G, [F])
class H:
    def run(self):
        return "H"
class I(H, A):
    pass
class J(I):
    def run(self):
        return "J"
assert lookup_report(J, "run") == (J, [H, A]) and overridden_methods(J) == ["run"]
assert [c.__name__ for c in J.__mro__] == ["J", "I", "H", "A", "object"]
assert raises(TypeError, lookup_report, 5, "x") and raises(TypeError, lookup_report, A(), "x") and raises(TypeError, lookup_report, A, 5) and raises(TypeError, lookup_report, A, None)
assert raises(TypeError, overridden_methods, A()) and raises(TypeError, overridden_methods, "A") and raises(TypeError, overridden_methods, None)
class K(A):
    run = "not a function"
    x = lambda self: 1
    size = 3
assert overridden_methods(K) == ["x"]''',
    solution=r'''def _check(cls):
    if not isinstance(cls, type):
        raise TypeError("cls must be a class")


def lookup_report(cls, name):
    _check(cls)
    if type(name) is not str:
        raise TypeError("name must be a string")
    winner = None
    hidden = []
    for klass in cls.__mro__:
        if name in vars(klass):
            if winner is None:
                winner = klass
            else:
                hidden.append(klass)
    return (winner, hidden)


def _is_method(value):
    return isinstance(value, (staticmethod, classmethod, property)) or callable(value)


def overridden_methods(cls):
    _check(cls)
    others = cls.__mro__[1:]
    names = []
    for name, value in vars(cls).items():
        if name.startswith("_") or not _is_method(value):
            continue
        if any(name in vars(other) for other in others):
            names.append(name)
    return sorted(names)''',
    explanation=r'''Attribute lookup on a class is a walk down `cls.__mro__`, asking each class's **own** `__dict__` (`vars(klass)`), and the first hit wins. That is the entire story of overriding: a subclass entry is simply found earlier. `hidden` lists the later hits, which is exactly what `super()` can still reach.

Two traps are in the tests. `vars(klass)` is the class's own namespace, so an inherited name is not in it: asking `F` about `run` finds `A`, not `F`. And `callable()` is false for a `property`, `staticmethod` or `classmethod` object **sitting in the class dict** (before the descriptor protocol turns it into something else), which is why they are named explicitly.''',
    hints=[
        r'''Loop over `cls.__mro__` and test `name in vars(klass)`.''',
        r'''The first hit is the winner; later hits go to `hidden`.''',
        r'''For overrides, skip names that start with `_` and values that are not functions, then look in `cls.__mro__[1:]`.''',
    ],
),
]
