# LLD 34.2 (Open/Closed): a validator you extend by adding a check, exporters that register themselves when you subclass, and a priority rule engine.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-34-02-ocp.py
LECTURE = 'lld/34-solid-in-depth/02-open-closed-principle/README.md'

PROBLEMS = [
P(
    slug='ocp-validator-pipeline', title='OCP: A Validator You Extend by Adding a Check', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Build a validator whose rules are separate named checks, so a new rule is one more add() call and the code that runs the checks is never edited.',
    related=[
        {'slug': 'python-solid-strategy-registry', 'why': 'Extension by registering, for discounts.'},
        {'slug': 'strict-percentage', 'why': 'One check of the kind you would register.'},
    ],
    statement=r'''A validator with one big `if` per rule has to be reopened for every new rule. Build it so a new rule is a new check you **add**, and the method that runs them never changes.

`Validator`:

- `add(name, check)`: `name` is a non-empty string (else `ValueError`), `check` is a callable (else `TypeError`). A name already in use raises `ValueError`. Returns the validator, so calls chain.
- `remove(name)`: removes a check; an unknown name raises `KeyError`.
- `names()`: the check names in the order they were added.
- `validate(value, stop_at_first=False)`: runs the checks **in the order added** and returns the list of **names of the checks that failed**. A check passes when it returns something truthy. A check that **raises** any exception counts as failed (the exception does not escape). With `stop_at_first=True`, stop after the first failure.

**Example**

```python
v = Validator().add("not_empty", lambda s: s != "").add("short", lambda s: len(s) <= 5)
v.validate("")           # ['not_empty']
v.validate("abcdefgh")   # ['short']
```''',
    starter=r'''class Validator:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

v = Validator()
assert v.validate("anything") == [] and v.names() == []
assert v.add("not_empty", lambda s: s != "") is v
v.add("short", lambda s: len(s) <= 5).add("ascii", lambda s: s.isascii())
assert v.names() == ["not_empty", "short", "ascii"]
assert v.validate("abc") == []
assert v.validate("") == ["not_empty"]
assert v.validate("abcdefgh") == ["short"]
assert v.validate("\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9") == ["short", "ascii"]
assert v.validate("", stop_at_first=True) == ["not_empty"]
assert v.validate("\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9", stop_at_first=True) == ["short"]
assert v.validate("abc", stop_at_first=True) == []
w = Validator().add("zero", lambda x: 0).add("one", lambda x: 1).add("empty_list", lambda x: []).add("text", lambda x: "x")
assert w.validate(None) == ["zero", "empty_list"]
boom = Validator().add("first", lambda x: x > 0).add("second", lambda x: 1 / x).add("third", lambda x: True)
assert boom.validate("text") == ["first", "second"]
assert boom.validate(0) == ["first", "second"]
assert boom.validate(2) == []
assert boom.validate("text", stop_at_first=True) == ["first"]
late = Validator().add("a", lambda x: x == 1)
assert late.validate(2) == ["a"]
late.add("b", lambda x: x == 3)
assert late.validate(2) == ["a", "b"] and late.validate(1) == ["b"]
late.remove("a")
assert late.names() == ["b"] and late.validate(2) == ["b"]
assert raises(KeyError, late.remove, "a") and raises(KeyError, Validator().remove, "x")
late.add("a", lambda x: True)
assert late.names() == ["b", "a"]
assert raises(ValueError, late.add, "a", lambda x: True) and late.names() == ["b", "a"]
assert raises(ValueError, Validator().add, "", lambda x: True) and raises(ValueError, Validator().add, 3, lambda x: True)
assert raises(TypeError, Validator().add, "n", "not callable") and raises(TypeError, Validator().add, "n", None)
f1 = Validator().add("x", lambda v: False)
f2 = Validator()
assert f2.names() == [] and f2.validate(1) == [] and f1.validate(1) == ["x"]''',
    solution=r'''class Validator:
    def __init__(self):
        self._checks = []

    def add(self, name, check):
        if not isinstance(name, str) or not name:
            raise ValueError("a check needs a non-empty name")
        if not callable(check):
            raise TypeError("a check must be callable")
        if name in self.names():
            raise ValueError("duplicate check name")
        self._checks.append((name, check))
        return self

    def remove(self, name):
        for index, (existing, _) in enumerate(self._checks):
            if existing == name:
                del self._checks[index]
                return
        raise KeyError(name)

    def names(self):
        return [name for name, _ in self._checks]

    def validate(self, value, stop_at_first=False):
        failed = []
        for name, check in self._checks:
            try:
                ok = bool(check(value))
            except Exception:
                ok = False
            if not ok:
                failed.append(name)
                if stop_at_first:
                    break
        return failed''',
    explanation=r'''The method that runs the checks, `validate`, is **closed**: it loops over whatever is registered and never mentions a particular rule. The class is **open**: a new rule is one more `add`, so a rule that was already tested and shipped is not touched when another is written.

Two details make the loop safe to leave alone. A check that raises is treated as a failure instead of crashing the whole run, so one badly written rule cannot hide the others. And order is part of the contract: failures come back in registration order, which keeps messages stable for the caller.''',
    hints=[
        r'''Keep the checks in a list of `(name, callable)` pairs so order is preserved.''',
        r'''Wrap each call in `try/except Exception` and treat an exception as a failed check.''',
        r'''`add` should `return self` so calls can be chained.''',
    ],
),
P(
    slug='ocp-auto-register-exporters', title='OCP: Exporters That Register Themselves', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Use __init_subclass__ so a new export format is just a new subclass, with no registry list or if chain to edit.',
    related=[
        {'slug': 'python-solid-strategy-registry', 'why': 'The explicit registry version of the same idea.'},
        {'slug': 'lld-shipping-strategies', 'why': 'Another set of interchangeable strategies.'},
    ],
    statement=r'''Make adding an export format a matter of **writing one new class**. Nobody edits a list or an `if` chain.

Write the base class `Exporter` so that every subclass **registers itself** by its `name`:

- A subclass must define a class attribute `name` **in its own body**: a non-empty string. If it is missing, raise `TypeError` when the class is defined; if it is not a non-empty string, `ValueError`. (Inheriting a parent's `name` does not count.)
- Two subclasses with the same `name` raise `ValueError` when the second is defined.
- Names are matched exactly (`"csv"` and `"CSV"` are different).
- `Exporter.names()` returns the registered names, sorted.
- `Exporter.create(name)` returns a **new instance** of the subclass registered under `name` each time; an unknown name raises `KeyError`.
- Subclasses implement `export(rows)` themselves; `Exporter` does not.

**Example**

```python
class Csv(Exporter):
    name = "csv"
    def export(self, rows):
        return "\n".join(",".join(r) for r in rows)

Exporter.create("csv").export([["a", "b"]])    # 'a,b'
```''',
    starter=r'''class Exporter:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert Exporter.names() == []

class Csv(Exporter):
    name = "csv"

    def export(self, rows):
        return "\n".join(",".join(r) for r in rows)

class Tsv(Exporter):
    name = "tsv"

    def export(self, rows):
        return "\n".join("\t".join(r) for r in rows)

class Json(Exporter):
    name = "json"

    def export(self, rows):
        return "[" + ",".join('["' + '","'.join(r) + '"]' for r in rows) + "]"

assert Exporter.names() == ["csv", "json", "tsv"]
assert Exporter.create("csv").export([["a", "b"], ["c", "d"]]) == "a,b\nc,d"
assert Exporter.create("tsv").export([["a", "b"]]) == "a\tb"
assert Exporter.create("json").export([["x"]]) == '[["x"]]'
assert isinstance(Exporter.create("csv"), Csv) and isinstance(Exporter.create("tsv"), Tsv)
assert Exporter.create("csv") is not Exporter.create("csv")
assert raises(KeyError, Exporter.create, "xml") and raises(KeyError, Exporter.create, "CSV") and raises(KeyError, Exporter.create, "")

def make_duplicate():
    class Again(Exporter):
        name = "csv"
        def export(self, rows):
            return ""

def make_nameless():
    class Nameless(Exporter):
        def export(self, rows):
            return ""

def make_inherited():
    class Child(Csv):
        def export(self, rows):
            return ""

def make_blank():
    class Blank(Exporter):
        name = ""

def make_number():
    class Number(Exporter):
        name = 5

def make_none():
    class Nothing(Exporter):
        name = None

assert raises(ValueError, make_duplicate)
assert raises(TypeError, make_nameless) and raises(TypeError, make_inherited)
assert raises(ValueError, make_blank) and raises(ValueError, make_number) and raises(ValueError, make_none)
assert Exporter.names() == ["csv", "json", "tsv"] and type(Exporter.create("csv")) is Csv

class Upper(Exporter):
    name = "upper"

    def export(self, rows):
        return "|".join(c.upper() for r in rows for c in r)

assert Exporter.names() == ["csv", "json", "tsv", "upper"]
assert Exporter.create("upper").export([["a", "b"]]) == "A|B"
assert not hasattr(Exporter, "export")''',
    solution=r'''class Exporter:
    _registry = {}

    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        if "name" not in cls.__dict__:
            raise TypeError("a subclass must define its own name")
        name = cls.__dict__["name"]
        if not isinstance(name, str) or not name:
            raise ValueError("name must be a non-empty string")
        if name in Exporter._registry:
            raise ValueError("duplicate exporter name")
        Exporter._registry[name] = cls

    @staticmethod
    def names():
        return sorted(Exporter._registry)

    @staticmethod
    def create(name):
        return Exporter._registry[name]()''',
    explanation=r'''The registry is filled by Python itself: `__init_subclass__` runs when a subclass is **defined**, so adding a format means writing one class and nothing else. No list of formats exists to edit, and `create` never changes when a format is added. That is "open for extension, closed for modification" in a very literal shape.

Two guards keep the openness honest. A subclass must declare its own `name` (checking `cls.__dict__`, not an inherited value), otherwise a child of `Csv` would silently look like `csv`. And a duplicate name is an error at definition time, because a second `csv` quietly replacing the first is exactly the kind of change that breaks callers who never edited anything.''',
    hints=[
        r'''`__init_subclass__(cls)` is called each time a subclass is created; keep a dict on the base class.''',
        r'''Look in `cls.__dict__` for `name` instead of `cls.name`, so an inherited name does not count.''',
        r'''Reject a duplicate before you store the new class, and make `create` build a new instance each call.''',
    ],
),
P(
    slug='ocp-priority-rule-engine', title='OCP: A Rule Engine Ordered by Priority', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Evaluate rules by priority and insertion order, return the first match, and let a new rule slot in anywhere without touching the engine.',
    related=[
        {'slug': 'python-solid-strategy-registry', 'why': 'A registry keyed by name instead of by priority.'},
        {'slug': 'lld-shipping-strategies', 'why': 'Choosing between strategies at run time.'},
    ],
    statement=r'''Write a `RuleEngine` where every business rule is a separate entry, so a new rule is added without editing the engine.

- `add(name, when, then, priority=0)`: `name` is a non-empty string (`ValueError`, also for a name already used); `when` and `then` are callables (`TypeError`); `priority` is an `int` that is not a `bool` (`TypeError`). Returns the engine.
- `remove(name)`: unknown name raises `KeyError`.
- `order()`: the rule names in evaluation order: **higher priority first**; rules with equal priority in the order they were added.
- `run(fact, default=None)`: go through the rules in that order; at the first rule whose `when(fact)` is truthy, return `then(fact)`. Later rules are **not** evaluated. If none match, return `default`.
- A `when` that raises is **not** caught: the error reaches the caller.

**Example**

```python
e = RuleEngine()
e.add("vip", lambda c: c["vip"], lambda c: "10% off", priority=10)
e.add("any", lambda c: True, lambda c: "no discount")
e.run({"vip": False})    # 'no discount'
e.run({"vip": True})     # '10% off'
```''',
    starter=r'''class RuleEngine:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

e = RuleEngine()
assert e.run({"n": 1}) is None and e.run({"n": 1}, default="none") == "none" and e.order() == []
assert e.add("vip", lambda c: c["vip"], lambda c: "10% off", priority=10) is e
e.add("any", lambda c: True, lambda c: "no discount")
assert e.run({"vip": False}) == "no discount" and e.run({"vip": True}) == "10% off"
assert e.order() == ["vip", "any"]
e.add("bulk", lambda c: c.get("qty", 0) >= 100, lambda c: "bulk price", priority=5)
assert e.order() == ["vip", "bulk", "any"]
assert e.run({"vip": False, "qty": 100}) == "bulk price" and e.run({"vip": True, "qty": 100}) == "10% off"
assert e.run({"vip": False, "qty": 99}) == "no discount"
t = RuleEngine()
t.add("first", lambda x: True, lambda x: "first")
t.add("second", lambda x: True, lambda x: "second")
t.add("urgent", lambda x: True, lambda x: "urgent", priority=1)
t.add("late", lambda x: True, lambda x: "late", priority=-1)
t.add("third", lambda x: True, lambda x: "third")
assert t.order() == ["urgent", "first", "second", "third", "late"] and t.run(0) == "urgent"
t.remove("urgent")
assert t.order() == ["first", "second", "third", "late"] and t.run(0) == "first"
t.remove("first")
t.remove("second")
t.remove("third")
assert t.run(0) == "late"
assert raises(KeyError, t.remove, "urgent") and raises(KeyError, RuleEngine().remove, "x")
u = RuleEngine()
u.add("zed", lambda x: True, lambda x: "zed")
u.add("alpha", lambda x: True, lambda x: "alpha")
assert u.order() == ["zed", "alpha"] and u.run(0) == "zed"
seen = []
def spy(name, result):
    def when(x):
        seen.append(name)
        return result
    return when
s = RuleEngine()
s.add("a", spy("a", False), lambda x: "A")
s.add("b", spy("b", True), lambda x: "B")
s.add("c", spy("c", True), lambda x: "C")
assert s.run(1) == "B" and seen == ["a", "b"]
calls = []
r = RuleEngine()
r.add("hit", lambda x: 1, lambda x: calls.append(x) or "done")
r.add("miss", lambda x: 0, lambda x: calls.append("never"))
assert r.run(7) == "done" and calls == [7]
z = RuleEngine()
z.add("zero", lambda x: "x", lambda x: 0)
assert z.run(1, default="d") == 0
n = RuleEngine()
n.add("never", lambda x: False, lambda x: "no")
assert n.run(1) is None and n.run(1, default=5) == 5
bad = RuleEngine()
bad.add("boom", lambda x: x["missing"], lambda x: "y")
assert raises(KeyError, bad.run, {})
assert raises(ValueError, bad.add, "boom", lambda x: True, lambda x: 1) and bad.order() == ["boom"]
assert raises(ValueError, bad.add, "", lambda x: True, lambda x: 1) and raises(ValueError, bad.add, 4, lambda x: True, lambda x: 1)
assert raises(TypeError, bad.add, "w", "no", lambda x: 1) and raises(TypeError, bad.add, "w", lambda x: 1, None)
assert raises(TypeError, bad.add, "w", lambda x: 1, lambda x: 1, True) and raises(TypeError, bad.add, "w", lambda x: 1, lambda x: 1, 1.5) and raises(TypeError, bad.add, "w", lambda x: 1, lambda x: 1, "1")
assert bad.order() == ["boom"]''',
    solution=r'''class RuleEngine:
    def __init__(self):
        self._rules = []

    def add(self, name, when, then, priority=0):
        if not isinstance(name, str) or not name:
            raise ValueError("a rule needs a non-empty name")
        if not callable(when) or not callable(then):
            raise TypeError("when and then must be callable")
        if type(priority) is not int:
            raise TypeError("priority must be an int")
        if name in self.order():
            raise ValueError("duplicate rule name")
        self._rules.append((name, when, then, priority))
        return self

    def remove(self, name):
        for index, rule in enumerate(self._rules):
            if rule[0] == name:
                del self._rules[index]
                return
        raise KeyError(name)

    def _sorted(self):
        return sorted(self._rules, key=lambda rule: -rule[3])

    def order(self):
        return [rule[0] for rule in self._sorted()]

    def run(self, fact, default=None):
        for _, when, then, _ in self._sorted():
            if when(fact):
                return then(fact)
        return default''',
    explanation=r'''The engine knows nothing about discounts, VIPs or bulk orders. It knows one loop: go through the rules in order and stop at the first that matches. Adding the "bulk" rule between "vip" and "any" is a single `add` with a priority; neither of the other rules, nor `run`, was edited. That is what lets a rule set grow for years without reopening tested code.

Ordering is where the subtle bugs live. Python's `sorted` is **stable**, so sorting by priority alone keeps equal priorities in the order they were added; adding a second sort key would hide that guarantee. And stopping at the first match matters for behaviour: later rules must not even be evaluated, which the test checks by recording which conditions were called.''',
    hints=[
        r'''Store `(name, when, then, priority)` tuples in insertion order.''',
        r'''`sorted(rules, key=lambda r: -r[3])` is stable, so ties keep their insertion order.''',
        r'''Return `then(fact)` at the first match; do not wrap `when` in `try`.''',
    ],
),
]
