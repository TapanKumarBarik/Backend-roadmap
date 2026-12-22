# LLD 25.18 (Template Method): a pipeline skeleton with required steps and hooks, a base class that seals its skeleton, and a mini test runner built on setup/teardown hooks.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-18-template-method.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/18-template-method/README.md'

PROBLEMS = [
P(
    slug='template-etl-pipeline', title='Template Method: A Pipeline Skeleton With Required Steps and Hooks', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The base class fixes the order extract, validate, transform, load and always cleans up; subclasses fill the abstract steps and may override the hooks.',
    related=[
        {'slug': 'lld-report-template', 'why': 'A report skeleton with fixed order.'},
        {'slug': 'oop-abstract-report', 'why': 'An abstract class with shared code.'},
    ],
    statement=r'''Write the abstract class `Pipeline` (use `abc.ABC`).

Required steps (abstract, every subclass must define them): `extract(self, source)`, `transform(self, rows)` and `load(self, rows)`.

Hooks (have a default that a subclass may override):

- `validate(self, rows)`: returns `rows` unchanged by default. A subclass may filter or raise.
- `should_load(self, rows)`: returns `True` by default; `rows` here are the transformed rows.
- `cleanup(self)`: does nothing by default.

The template method `run(self, source)` is the fixed algorithm:

1. `rows = extract(source)`
2. `rows = validate(rows)`
3. `rows = transform(rows)`
4. if `should_load(rows)` is false, return `None`; otherwise return whatever `load(rows)` returns.

`cleanup()` must be called **exactly once per `run`, last**, whatever happens: on success, when `should_load` says no, and when any step raises (the error then reaches the caller unchanged).

Trying to create a subclass instance that has not defined every required step raises `TypeError`.

**Example**

```python
class Csv(Pipeline):
    def extract(self, source): return source.split(",")
    def transform(self, rows): return [r.upper() for r in rows]
    def load(self, rows): return len(rows)

Csv().run("a,b,c")    # 3
```''',
    starter=r'''class Pipeline:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

log = []

class Csv(Pipeline):
    def extract(self, source):
        log.append("extract")
        return source.split(",")
    def transform(self, rows):
        log.append("transform")
        return [row.upper() for row in rows]
    def load(self, rows):
        log.append("load")
        return len(rows)
    def cleanup(self):
        log.append("cleanup")

assert Csv().run("a,b,c") == 3
assert log == ["extract", "transform", "load", "cleanup"]
log.clear()
class Strict(Csv):
    def validate(self, rows):
        log.append("validate")
        if "" in rows:
            raise ValueError("empty field")
        return [row.strip() for row in rows]
    def transform(self, rows):
        log.append("transform:" + "|".join(rows))
        return rows
assert Strict().run(" a , b ") == 2
assert log == ["extract", "validate", "transform:a|b", "load", "cleanup"]
log.clear()
try:
    Strict().run("a,,b")
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "empty field"
assert log == ["extract", "validate", "cleanup"]
log.clear()
class Skip(Csv):
    def should_load(self, rows):
        log.append("should_load:" + str(len(rows)))
        return len(rows) > 1
assert Skip().run("a") is None
assert log == ["extract", "transform", "should_load:1", "cleanup"]
log.clear()
assert Skip().run("a,b") == 2 and log == ["extract", "transform", "should_load:2", "load", "cleanup"]
log.clear()
class BrokenLoad(Csv):
    def load(self, rows):
        log.append("load")
        raise OSError("disk full")
assert raises(OSError, BrokenLoad().run, "a") and log == ["extract", "transform", "load", "cleanup"]
log.clear()
class BrokenExtract(Csv):
    def extract(self, source):
        raise KeyError("missing source")
assert raises(KeyError, BrokenExtract().run, "a") and log == ["cleanup"]
log.clear()
class Filter(Csv):
    def validate(self, rows):
        return [row for row in rows if row]
assert Filter().run("a,,b,,") == 2
log.clear()
class Counting(Csv):
    runs = 0
    def cleanup(self):
        Counting.runs += 1
c = Counting()
c.run("a")
c.run("b,c")
assert Counting.runs == 2
class Plain:
    pass
class NoLoad(Pipeline):
    def extract(self, source):
        return source
    def transform(self, rows):
        return rows
class NoTransform(Pipeline):
    def extract(self, source):
        return source
    def load(self, rows):
        return rows
class NoExtract(Pipeline):
    def transform(self, rows):
        return rows
    def load(self, rows):
        return rows
class Nothing(Pipeline):
    pass
for incomplete in (NoLoad, NoTransform, NoExtract, Nothing, Pipeline):
    assert raises(TypeError, incomplete), incomplete
class Minimal(Pipeline):
    def extract(self, source):
        return source
    def transform(self, rows):
        return rows
    def load(self, rows):
        return rows
assert Minimal().run([1, 2]) == [1, 2] and Minimal().run([]) == []
assert Minimal().validate([3]) == [3] and Minimal().should_load([]) is True and Minimal().cleanup() is None''',
    solution=r'''from abc import ABC, abstractmethod


class Pipeline(ABC):
    @abstractmethod
    def extract(self, source):
        ...

    @abstractmethod
    def transform(self, rows):
        ...

    @abstractmethod
    def load(self, rows):
        ...

    def validate(self, rows):
        return rows

    def should_load(self, rows):
        return True

    def cleanup(self):
        pass

    def run(self, source):
        try:
            rows = self.extract(source)
            rows = self.validate(rows)
            rows = self.transform(rows)
            if not self.should_load(rows):
                return None
            return self.load(rows)
        finally:
            self.cleanup()''',
    explanation=r'''`run` is the template: the order of the steps is written once, in the base class, and no subclass can get it wrong. Subclasses supply the parts that differ. The difference between the two kinds of extension point is the thing to say in an interview: an **abstract** step is a promise every subclass must keep (the `TypeError` on instantiation proves Python enforces it), while a **hook** has a sensible default and is overridden only when needed.

The `try/finally` is what turns a skeleton into a guarantee. Without it every subclass would have to remember to release its resources on every error path; with it the base class does so for all of them. Look at the failing-extract case in the test: even when the very first step blows up, `cleanup` still runs exactly once. That is the Hollywood principle in one line: do not call us, we will call you.''',
    hints=[
        r'''Use `ABC` with `@abstractmethod` for the three required steps; Python then raises `TypeError` for an incomplete subclass.''',
        r'''Put the whole algorithm inside `try:` and `self.cleanup()` in `finally:`.''',
        r'''`return None` early when `should_load` is false: the `finally` still runs.''',
    ],
),
P(
    slug='template-sealed-skeleton', title='Template Method: Seal the Skeleton So Subclasses Cannot Override It', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Python has no final keyword: write a base class that rejects, at class-creation time, any subclass that redefines a sealed method.',
    related=[
        {'slug': 'abstract-channel-template', 'why': 'An abstract channel with a fixed skeleton.'},
        {'slug': 'lld-report-template', 'why': 'The skeleton you would be sealing.'},
    ],
    statement=r'''A template method only protects the algorithm if subclasses cannot replace it. Write `Template`, a base class that seals method names.

- `Template.sealed` is a tuple of method names; on `Template` it is `("run",)`.
- `Template.run(self)` returns the list `[self.start(), self.work(), self.finish()]`. `start()` returns `"start"` and `finish()` returns `"finish"` by default (hooks). `work()` raises `NotImplementedError` by default; subclasses define it.
- **Creating** a subclass (not calling it) that defines, in its own body, a name that any of its **ancestors sealed** raises `TypeError`. So `class Bad(Template): def run(self): ...` fails when the class statement runs.
- A subclass may declare its own `sealed = (...)`; those names are sealed for **its descendants** (and the subclass itself may define them). Its own `sealed` must be a tuple of strings, else `TypeError`.
- Names sealed by an ancestor stay sealed for every later generation, whatever a middle class declares.
- Overriding hooks (`start`, `finish`, `work`) and adding other methods is always allowed.

**Example**

```python
class Job(Template):
    def work(self): return "W"
Job().run()          # ['start', 'W', 'finish']
class Bad(Template):
    def run(self): ...    # TypeError at class creation
```''',
    starter=r'''class Template:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def make(name, bases, body):
    return type(name, bases, body)

class Job(Template):
    def work(self):
        return "W"
assert Job().run() == ["start", "W", "finish"]
assert raises(NotImplementedError, Template().run)
class Loud(Job):
    def start(self):
        return "START"
    def finish(self):
        return "FINISH"
    def extra(self):
        return 1
assert Loud().run() == ["START", "W", "FINISH"] and Loud().extra() == 1
assert Template.sealed == ("run",) and Job.sealed == ("run",)
assert raises(TypeError, make, "Bad", (Template,), {"run": lambda self: []})
assert raises(TypeError, make, "Bad2", (Job,), {"run": lambda self: []})
assert raises(TypeError, make, "Bad3", (Loud,), {"run": lambda self: []})
try:
    make("Bad4", (Template,), {"run": lambda self: []})
    raise AssertionError("no error")
except TypeError as error:
    assert "run" in str(error)
class Report(Job):
    sealed = ("render",)
    def render(self):
        return "report"
assert Report().render() == "report" and Report.sealed == ("render",)
assert raises(TypeError, make, "Fancy", (Report,), {"render": lambda self: "x"})
assert raises(TypeError, make, "Fancy2", (Report,), {"run": lambda self: []})
class Middle(Report):
    sealed = ("other",)
    def other(self):
        return 2
assert raises(TypeError, make, "Late", (Middle,), {"run": lambda self: []})
assert raises(TypeError, make, "Late2", (Middle,), {"other": lambda self: 3})
assert raises(TypeError, make, "Late3", (Middle,), {"render": lambda self: 3})
class Leaf(Middle):
    def work(self):
        return "leaf"
assert Leaf().run() == ["start", "leaf", "finish"] and Leaf().render() == "report" and Leaf().other() == 2
class Fine(Report):
    sealed = ()
    def work(self):
        return "ok"
assert Fine().run() == ["start", "ok", "finish"]
assert raises(TypeError, make, "StillSealed", (Fine,), {"run": lambda self: []})
class Mixin:
    def run(self):
        return "mixin"
class Combined(Job, Mixin):
    pass
assert Combined().run() == ["start", "W", "finish"]
for bad in (["run"], "run", ("run", 5), 5, None):
    assert raises(TypeError, make, "BadSealed", (Template,), {"sealed": bad}), bad
assert make("OkSealed", (Template,), {"sealed": ("a", "b")}).sealed == ("a", "b")
assert make("EmptySealed", (Template,), {"work": lambda self: "w"})().run() == ["start", "w", "finish"]''',
    solution=r'''class Template:
    sealed = ("run",)

    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        if "sealed" in cls.__dict__:
            own = cls.__dict__["sealed"]
            if type(own) is not tuple or any(type(name) is not str for name in own):
                raise TypeError("sealed must be a tuple of strings")
        inherited = set()
        for base in cls.__mro__[1:]:
            inherited.update(base.__dict__.get("sealed", ()))
        for name in inherited:
            if name in cls.__dict__:
                raise TypeError(name + " is sealed and cannot be overridden")

    def start(self):
        return "start"

    def work(self):
        raise NotImplementedError

    def finish(self):
        return "finish"

    def run(self):
        return [self.start(), self.work(), self.finish()]''',
    explanation=r'''Python trusts you by default, so "do not override `run`" is only a comment until you make the language enforce it. `__init_subclass__` runs when a subclass is **created**, which is the earliest moment possible: the mistake fails at import time, not on the first request in production.

Two choices make the rule behave. The check reads `cls.__dict__`, not `getattr`, so it asks "did **this** class define the name?" and a subclass that merely inherits `run` is fine. And the sealed names are collected from **every ancestor's own** declaration (`base.__dict__`), not from `cls.sealed`, because a middle class that writes `sealed = ()` would otherwise unseal `run` for its children. The test with `Fine(Report)` and `StillSealed` is that exact trap. Compare this with `typing.final` and `@final`: those only help a type checker, this one stops the program.''',
    hints=[
        r'''`__init_subclass__` is called on the base class each time a subclass is defined; raise `TypeError` from it.''',
        r'''Collect sealed names with `base.__dict__.get("sealed", ())` for every class in `cls.__mro__[1:]`.''',
        r'''Check `name in cls.__dict__` (what this class defines), not `hasattr`.''',
    ],
),
P(
    slug='template-mini-test-runner', title='Template Method: A Mini Test Runner With Setup and Teardown', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Build the skeleton behind every xUnit framework: setup, test, teardown in a fixed order, with teardown guaranteed and the results classified.',
    related=[
        {'slug': 'lld-report-template', 'why': 'A fixed order with steps to fill in.'},
        {'slug': 'prompt-template-renderer', 'why': 'Another template with parts that vary.'},
    ],
    statement=r'''Write `TestCase`, the base class of a tiny test framework. A subclass defines methods whose names start with `test_` and may override the hooks `setup(self)` and `teardown(self)` (both do nothing by default).

`run_all(self)` runs every `test_` method (callable attributes whose name starts with `test_`), **sorted by name**, and returns a list of `(name, status)` pairs. For each test the template is:

1. `setup()`. If it raises, the status is `"error"`, the test and `teardown()` are **not** run.
2. the test method. No exception: `"ok"`; `AssertionError`: `"fail"`; any other `Exception`: `"error"`.
3. `teardown()`, **always** after a started test body, whatever happened. If it raises and the test had been `"ok"`, the status becomes `"error"`; a status that is already `"fail"` or `"error"` is kept.

An exception in one test never stops the next one. The same instance is used for all tests of one `run_all`.

`summary(self)` returns `{"ok": n, "fail": n, "error": n}` for the **last** `run_all` (all zeros before the first).

**Example**

```python
class Maths(TestCase):
    def test_add(self): assert 1 + 1 == 2
    def test_bad(self): assert 1 + 1 == 3
Maths().run_all()   # [('test_add', 'ok'), ('test_bad', 'fail')]
```''',
    starter=r'''class TestCase:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

log = []

class Maths(TestCase):
    def setup(self):
        log.append("setup")
        self.items = []
    def teardown(self):
        log.append("teardown")
    def test_b_fail(self):
        log.append("b")
        assert 1 + 1 == 3
    def test_a_ok(self):
        log.append("a")
        self.items.append(1)
        assert self.items == [1]
    def test_c_error(self):
        log.append("c")
        raise KeyError("boom")
    def helper(self):
        log.append("helper")
    def contest(self):
        log.append("contest")
    not_a_test = 5
    test_value = 7
case = Maths()
assert case.summary() == {"ok": 0, "fail": 0, "error": 0}
result = case.run_all()
assert result == [("test_a_ok", "ok"), ("test_b_fail", "fail"), ("test_c_error", "error")]
assert log == ["setup", "a", "teardown", "setup", "b", "teardown", "setup", "c", "teardown"]
assert case.summary() == {"ok": 1, "fail": 1, "error": 1}
copy = case.summary()
copy["ok"] = 99
assert case.summary()["ok"] == 1
log.clear()
again = case.run_all()
assert again == result and len(log) == 9
assert case.summary() == {"ok": 1, "fail": 1, "error": 1}
assert Maths().summary() == {"ok": 0, "fail": 0, "error": 0}
log.clear()
class BadSetup(TestCase):
    def setup(self):
        log.append("setup")
        raise RuntimeError("no db")
    def teardown(self):
        log.append("teardown")
    def test_one(self):
        log.append("one")
    def test_two(self):
        log.append("two")
assert BadSetup().run_all() == [("test_one", "error"), ("test_two", "error")]
assert log == ["setup", "setup"]
log.clear()
class BadTeardown(TestCase):
    def teardown(self):
        log.append("teardown")
        raise OSError("cannot close")
    def test_ok(self):
        log.append("ok")
    def test_fail(self):
        log.append("fail")
        assert False
    def test_error(self):
        log.append("error")
        raise ValueError("x")
bt = BadTeardown()
assert bt.run_all() == [("test_error", "error"), ("test_fail", "fail"), ("test_ok", "error")]
assert log == ["error", "teardown", "fail", "teardown", "ok", "teardown"]
assert bt.summary() == {"ok": 0, "fail": 1, "error": 2}
class Defaults(TestCase):
    def test_x(self):
        pass
assert Defaults().run_all() == [("test_x", "ok")]
class Empty(TestCase):
    pass
e = Empty()
assert e.run_all() == [] and e.summary() == {"ok": 0, "fail": 0, "error": 0}
class Shared(TestCase):
    def setup(self):
        self.count = getattr(self, "count", 0) + 1
    def test_1(self):
        assert self.count == 1
    def test_2(self):
        assert self.count == 2
    def test_3(self):
        assert self.count == 3
assert Shared().run_all() == [("test_1", "ok"), ("test_2", "ok"), ("test_3", "ok")]
class Order(TestCase):
    def test_10(self):
        pass
    def test_2(self):
        pass
    def test_Z(self):
        pass
    def test_a(self):
        pass
assert [name for name, _ in Order().run_all()] == ["test_10", "test_2", "test_Z", "test_a"]
class Failing(TestCase):
    def test_exit(self):
        raise AssertionError("a custom failure")
    def test_zero(self):
        1 / 0
assert Failing().run_all() == [("test_exit", "fail"), ("test_zero", "error")]
assert Failing().summary() == {"ok": 0, "fail": 0, "error": 0}''',
    solution=r'''class TestCase:
    def setup(self):
        pass

    def teardown(self):
        pass

    def __init__(self):
        self._summary = {"ok": 0, "fail": 0, "error": 0}

    def _names(self):
        return sorted(name for name in dir(self) if name.startswith("test_") and callable(getattr(self, name)))

    def _run_one(self, name):
        try:
            self.setup()
        except Exception:
            return "error"
        try:
            try:
                getattr(self, name)()
                status = "ok"
            except AssertionError:
                status = "fail"
            except Exception:
                status = "error"
        finally:
            try:
                self.teardown()
            except Exception:
                if status == "ok":
                    status = "error"
        return status

    def run_all(self):
        results = []
        summary = {"ok": 0, "fail": 0, "error": 0}
        for name in self._names():
            status = self._run_one(name)
            summary[status] += 1
            results.append((name, status))
        self._summary = summary
        return results

    def summary(self):
        return dict(self._summary)''',
    explanation=r'''This is the skeleton behind `unittest`, JUnit and pytest fixtures: the framework owns the order (set up, run, tear down) and the user only fills in the pieces. The rules are the subtle part, and each one is a decision you can defend. If `setup` fails there is nothing to tear down, so neither the test nor `teardown` runs. Once the test body has started, `teardown` always runs, in a `finally`, so a failing test cannot leak a file or a connection.

The status rules protect the signal: a failing test that also fails in teardown is still reported as the failure it was, but a passing test whose teardown breaks must not be reported as `"ok"`, because the resource problem is real. The summary is rebuilt on every `run_all` rather than added to, so running twice does not double the counts, and the summary returns a copy so a caller cannot edit the framework's numbers.''',
    hints=[
        r'''Find tests with `dir(self)`, keep names that start with `test_` and are callable, and sort them.''',
        r'''Run `setup` in its own `try`; run the body and then `teardown` in `try/finally`.''',
        r'''Catch `AssertionError` before the general `Exception` so a failure and an error are told apart.''',
    ],
),
]
