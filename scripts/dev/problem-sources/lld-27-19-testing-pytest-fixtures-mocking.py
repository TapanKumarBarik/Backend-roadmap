# LLD 27.19 (Testing: pytest, Fixtures and Mocking): a fixture engine with scopes and teardown, a Mock that records calls and guards against typos, and a patch that restores what it replaced.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-19-testing-pytest-fixtures-mocking.py
LECTURE = 'lld/27-python-interview/19-testing-pytest-fixtures-and-mocking/README.md'

PROBLEMS = [
P(
    slug='test-mini-fixtures', title='pytest: Write a Fixture Engine', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Inject fixtures into a test by parameter name, share one instance per test, tear down yield fixtures in reverse even when the test fails, and keep session fixtures alive across tests.',
    related=[
        {'slug': 'lld-testable-order-service', 'why': 'Code written so tests can pass in fakes.'},
        {'slug': 'gateway-contract-check', 'why': 'One test run against every implementation.'},
    ],
    statement=r'''Write `ScopeMismatch` (a subclass of `ValueError`) and `Fixtures`, the core of pytest's fixture mechanism.

- `@fx.fixture(scope="function")` registers the decorated function under its `__name__` and returns it unchanged. `scope` is `"function"` or `"session"`, else `ValueError`. Registering a name twice raises `ValueError`.
- A fixture function asks for other fixtures by **parameter name**. A fixture that is a **generator function** (it `yield`s once) provides the first yielded value and is torn down by resuming it after the test.
- `fx.run_test(test, params=None)` calls `test` with its arguments filled in by name and returns a tuple `(outcome, error)`:
  - a name in `params` (a dict of direct values) is passed as it is and wins over a fixture of the same name;
  - otherwise the fixture of that name is used; an unknown name makes the outcome `"error"` with a `LookupError`, and the test does not run;
  - a **function-scoped** fixture is created once per test and shared by everything in that test that asks for it;
  - a **session-scoped** fixture is created the first time it is needed and **reused by every later `run_test`** until `fx.close()`. A session fixture that asks for a function-scoped one makes the outcome `"error"` with a `ScopeMismatch`.
  - `("passed", None)` when the test returns; `("failed", exc)` when the test raises an `Exception`; `("error", exc)` when a fixture could not be set up (the test is not run), or when a function-scoped teardown raised after the test passed. A generator that yields a second time is an error (`RuntimeError`).
  - After the test, whatever the outcome, every function-scoped generator fixture that was started is resumed in **reverse order** of creation. This includes the fixtures set up before another fixture failed.
- `fx.parametrize(test, name, values)` runs the test once per value, passing it as `params={name: value}`, and returns the list of results.
- `fx.close()` tears down the started session generator fixtures in reverse order and forgets all session values (a later test creates them again).''',
    starter=r'''class ScopeMismatch(ValueError):
    ...


class Fixtures:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert issubclass(ScopeMismatch, ValueError)
fx = Fixtures()
events = []
@fx.fixture()
def config():
    events.append("config")
    return {"url": "db"}
@fx.fixture()
def db(config):
    events.append("open db")
    yield "DB(" + config["url"] + ")"
    events.append("close db")
@fx.fixture()
def repo(db, config):
    events.append("repo")
    yield "REPO(" + db + ")"
    events.append("close repo")
def test_ok(repo, db, config):
    events.append("test")
    assert repo == "REPO(DB(db))" and db == "DB(db)" and config == {"url": "db"}
assert fx.run_test(test_ok) == ("passed", None)
assert events == ["config", "open db", "repo", "test", "close repo", "close db"]
events.clear()
fx.run_test(test_ok)
assert events.count("config") == 1 and events[-2:] == ["close repo", "close db"]
events.clear()
def test_fails(db):
    events.append("test")
    assert False, "boom"
outcome, error = fx.run_test(test_fails)
assert outcome == "failed" and isinstance(error, AssertionError) and str(error) == "boom"
assert events == ["config", "open db", "test", "close db"]
events.clear()
def test_raises(db):
    raise KeyError("k")
outcome, error = fx.run_test(test_raises)
assert outcome == "failed" and isinstance(error, KeyError) and events == ["config", "open db", "close db"]
def test_plain():
    return "no fixtures"
assert fx.run_test(test_plain) == ("passed", None)
events.clear()
def test_param(db, config, extra):
    events.append("extra=" + str(extra))
assert fx.run_test(test_param, {"extra": 5}) == ("passed", None) and "extra=5" in events
events.clear()
def test_override(config):
    assert config == "given"
assert fx.run_test(test_override, {"config": "given"}) == ("passed", None) and events == []
def test_unknown(db, nothing_here):
    events.append("ran")
events.clear()
outcome, error = fx.run_test(test_unknown)
assert outcome == "error" and isinstance(error, LookupError) and "ran" not in events
assert events == ["config", "open db", "close db"]
values = []
def test_value(n):
    values.append(n)
    assert n % 2 == 0
results = fx.parametrize(test_value, "n", [2, 3, 4])
assert [r[0] for r in results] == ["passed", "failed", "passed"] and values == [2, 3, 4]
assert fx.parametrize(test_value, "n", []) == []
sess = Fixtures()
log = []
@sess.fixture(scope="session")
def engine():
    log.append("start engine")
    yield {"id": len(log)}
    log.append("stop engine")
@sess.fixture()
def conn(engine):
    log.append("connect")
    yield "conn-on-" + str(engine["id"])
    log.append("disconnect")
seen = []
def first(engine, conn):
    seen.append((id(engine), conn))
def second(engine):
    seen.append((id(engine), None))
assert sess.run_test(first) == ("passed", None) and sess.run_test(second) == ("passed", None)
assert seen[0][0] == seen[1][0] and seen[0][1] == "conn-on-1"
assert log == ["start engine", "connect", "disconnect"]
sess.close()
assert log == ["start engine", "connect", "disconnect", "stop engine"]
sess.close()
assert log[-1] == "stop engine" and log.count("stop engine") == 1
sess.run_test(second)
assert log.count("start engine") == 2
mismatch = Fixtures()
@mismatch.fixture()
def per_test():
    return 1
@mismatch.fixture(scope="session")
def shared(per_test):
    return 2
outcome, error = mismatch.run_test(lambda shared: None)
assert outcome == "error" and isinstance(error, ScopeMismatch)
broken = Fixtures()
order = []
@broken.fixture()
def good():
    order.append("good up")
    yield 1
    order.append("good down")
@broken.fixture()
def bad(good):
    raise RuntimeError("setup failed")
def test_never(bad):
    order.append("test")
outcome, error = broken.run_test(test_never)
assert outcome == "error" and isinstance(error, RuntimeError) and order == ["good up", "good down"]
needy = Fixtures()
@needy.fixture()
def wants_missing(not_registered):
    return 1
outcome, error = needy.run_test(lambda wants_missing: None)
assert outcome == "error" and isinstance(error, LookupError)
ordered = Fixtures()
shut = []
@ordered.fixture(scope="session")
def first_up():
    yield 1
    shut.append("first")
@ordered.fixture(scope="session")
def second_up(first_up):
    yield 2
    shut.append("second")
ordered.run_test(lambda second_up: None)
assert shut == []
ordered.close()
assert shut == ["second", "first"]
teardown = Fixtures()
@teardown.fixture()
def leaky():
    yield 1
    raise ValueError("teardown failed")
outcome, error = teardown.run_test(lambda leaky: None)
assert outcome == "error" and isinstance(error, ValueError) and str(error) == "teardown failed"
outcome, error = teardown.run_test(lambda leaky: 1 / 0)
assert outcome == "failed" and isinstance(error, ZeroDivisionError)
twice = Fixtures()
@twice.fixture()
def double():
    yield 1
    yield 2
outcome, error = twice.run_test(lambda double: None)
assert outcome == "error" and isinstance(error, RuntimeError)
assert raises(ValueError, fx.fixture, "module")
assert raises(ValueError, fx.fixture, "")
def register_twice():
    @fx.fixture()
    def config():
        return 2
assert raises(ValueError, register_twice)
assert fx.fixture()(test_plain) is test_plain''',
    solution=r'''import inspect


class ScopeMismatch(ValueError):
    pass


class Fixtures:
    def __init__(self):
        self._defs = {}
        self._session = {}
        self._session_gens = []

    def fixture(self, scope="function"):
        if scope not in ("function", "session"):
            raise ValueError("scope must be 'function' or 'session'")

        def decorator(fn):
            if fn.__name__ in self._defs:
                raise ValueError("fixture already registered: " + fn.__name__)
            self._defs[fn.__name__] = (fn, scope)
            return fn
        return decorator

    def _setup(self, name, cache, teardowns):
        fn, scope = self._defs[name]
        if scope == "session" and name in self._session:
            return self._session[name]
        if name in cache:
            return cache[name]
        kwargs = {}
        for parameter in inspect.signature(fn).parameters:
            if parameter not in self._defs:
                raise LookupError(f"fixture {parameter!r} not found")
            if scope == "session" and self._defs[parameter][1] == "function":
                raise ScopeMismatch(f"session fixture {name!r} cannot use function fixture {parameter!r}")
            kwargs[parameter] = self._setup(parameter, cache, teardowns)
        value = fn(**kwargs)
        if inspect.isgeneratorfunction(fn):
            generator = value
            value = next(generator)
            (self._session_gens if scope == "session" else teardowns).append(generator)
        if scope == "session":
            self._session[name] = value
        else:
            cache[name] = value
        return value

    def run_test(self, test, params=None):
        params = {} if params is None else params
        cache, teardowns = {}, []
        outcome = ("passed", None)
        try:
            kwargs = {}
            for parameter in inspect.signature(test).parameters:
                if parameter in params:
                    kwargs[parameter] = params[parameter]
                elif parameter in self._defs:
                    kwargs[parameter] = self._setup(parameter, cache, teardowns)
                else:
                    raise LookupError(f"fixture {parameter!r} not found")
        except Exception as error:
            outcome = ("error", error)
        else:
            try:
                test(**kwargs)
            except Exception as error:
                outcome = ("failed", error)
        for generator in reversed(teardowns):
            try:
                next(generator)
            except StopIteration:
                pass
            except Exception as error:
                if outcome[0] == "passed":
                    outcome = ("error", error)
            else:
                if outcome[0] == "passed":
                    outcome = ("error", RuntimeError("a fixture must yield only once"))
        return outcome

    def parametrize(self, test, name, values):
        return [self.run_test(test, {name: value}) for value in values]

    def close(self):
        generators, self._session_gens = self._session_gens, []
        self._session.clear()
        for generator in reversed(generators):
            try:
                next(generator)
            except StopIteration:
                pass''',
    explanation=r'''pytest's fixtures are three small ideas. **Injection by name**: the engine reads the test's signature and builds each argument, recursively. **Scope**: function-scoped values are cached for one test (so `repo` and `db` see the same `config`), session-scoped values live across tests until the session ends. **Teardown with `yield`**: everything after the `yield` runs after the test, in reverse order of setup, even when the test failed, which is exactly the context-manager idea. A session fixture may not depend on a shorter-lived one, because it would outlive its dependency.''',
    hints=[
        r'''Resolve fixtures with a recursive function that uses `inspect.signature` and a per-test cache dict.''',
        r'''Keep two lists of started generators: per test (function scope) and per session.''',
        r'''Run the teardown loop after the `try/except` around the test, so it happens for every outcome.''',
    ],
),
P(
    slug='test-mini-mock', title='unittest.mock: Write a Mock That Catches Typos', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a Mock that records calls, returns or raises what you set up, creates child mocks on demand, refuses attributes outside its spec, and fails loudly on a misspelled assert method.',
    related=[
        {'slug': 'lld-testable-retry-client', 'why': 'Code whose collaborators you will want to fake.'},
        {'slug': 'lld-testable-token-service', 'why': 'Faking the clock and random source.'},
    ],
    statement=r'''Write `Mock(spec=None, return_value=None, side_effect=None)`.

**Calling.** `mock(*args, **kwargs)` records the call. `mock.called` says whether it was called, `mock.call_count` how many times, and `mock.calls` is the list of `(args_tuple, kwargs_dict)`. Then it produces its result:

- if `side_effect` is an exception class or instance: raise it;
- else if `side_effect` is callable: return `side_effect(*args, **kwargs)`;
- else if `side_effect` is not `None` (an iterable such as a list): each call consumes the next item; an item that is an exception class or instance is **raised**, any other item is returned; when the items run out, raise `StopIteration`;
- else return `return_value`.

**Attributes.** Reading an attribute that is not defined creates a **child** `Mock` the first time and returns the **same** child afterwards (so `mock.send.return_value = True` configures it and `mock.send("x")` records on the child only). Exceptions:

- names starting with `__`, and names starting with `assert` or `assret`, raise `AttributeError` (a typo such as `assert_called_onse` must fail instead of silently passing);
- if `spec` is given, a name that is not in the spec raises `AttributeError`. `spec` is a list or tuple of names (each a `str`, else `TypeError`) or any other object, whose `dir()` is the list of allowed names.

**Assertions** (each raises `AssertionError` when it does not hold): `assert_called()`, `assert_not_called()`, `assert_called_once()`, `assert_called_with(*args, **kwargs)` (the **last** call), `assert_called_once_with(*args, **kwargs)`, `assert_any_call(*args, **kwargs)`.

`reset_mock()` forgets the recorded calls of the mock and of its children (keeping `return_value`, `side_effect` and the children).''',
    starter=r'''class Mock:
    ...''',
    tests=r'''def raises(error, call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except error:
        return True
    except Exception:
        return False
    return False

m = Mock()
assert m.called is False and m.call_count == 0 and m.calls == []
assert m(1, 2, key="v") is None
assert m.called is True and m.call_count == 1 and m.calls == [((1, 2), {"key": "v"})]
m()
assert m.call_count == 2 and m.calls[-1] == ((), {})
sentinel = object()
assert Mock(return_value=42)() == 42 and Mock(return_value=sentinel)("x") is sentinel
e = Mock(side_effect=ValueError("boom"))
assert raises(ValueError, e) and e.call_count == 1 and raises(KeyError, Mock(side_effect=KeyError))
f = Mock(side_effect=lambda a, b=0: a + b, return_value="ignored")
assert f(1, b=2) == 3 and f(5) == 5 and f.calls == [((1,), {"b": 2}), ((5,), {})]
seq = Mock(side_effect=[1, 2, ValueError("third"), 4])
assert seq() == 1 and seq() == 2 and raises(ValueError, seq) and seq() == 4
assert raises(StopIteration, seq) and seq.call_count == 5
classes = Mock(side_effect=[TimeoutError, "ok"])
assert raises(TimeoutError, classes) and classes() == "ok"
tuple_effect = Mock(side_effect=("a", "b"))
assert tuple_effect() == "a" and tuple_effect() == "b"
svc = Mock()
svc.send.return_value = True
assert svc.send("hi", to="bob") is True
assert svc.send is svc.send and svc.send.call_count == 1 and svc.called is False
assert svc.send.calls == [(("hi",), {"to": "bob"})]
assert svc.other.nested.value is svc.other.nested.value and svc.other.nested.value is not svc.other.value
assert raises(AttributeError, lambda: svc.assert_called_onse) and raises(AttributeError, lambda: svc.assret_called_once)
assert raises(AttributeError, lambda: svc.assert_whatever) and raises(AttributeError, lambda: svc.__fspath__)
spec = Mock(spec=["send", "close"])
assert isinstance(spec.send, Mock) and isinstance(spec.close, Mock)
assert raises(AttributeError, lambda: spec.sned) and raises(AttributeError, lambda: spec.open)
class Mailer:
    def send(self, to, body):
        pass
    def close(self):
        pass
typed = Mock(spec=Mailer)
assert isinstance(typed.send, Mock) and raises(AttributeError, lambda: typed.snd)
assert Mock(spec=("a",)).a is not None
assert raises(TypeError, Mock, [1, 2]) and raises(TypeError, Mock, ["ok", 5])
a = Mock()
a("first")
a("second", x=1)
a.assert_called()
a.assert_called_with("second", x=1)
a.assert_any_call("first")
a.assert_any_call("second", x=1)
assert raises(AssertionError, a.assert_called_once)
assert raises(AssertionError, a.assert_called_once_with, "second", x=1)
assert raises(AssertionError, a.assert_called_with, "first") and raises(AssertionError, a.assert_called_with, "second")
assert raises(AssertionError, a.assert_any_call, "third") and raises(AssertionError, a.assert_not_called)
one = Mock()
one(1, k=2)
one.assert_called_once()
one.assert_called_once_with(1, k=2)
assert raises(AssertionError, one.assert_called_once_with, 1) and raises(AssertionError, one.assert_called_once_with, 1, k=3)
never = Mock()
never.assert_not_called()
assert raises(AssertionError, never.assert_called) and raises(AssertionError, never.assert_called_once)
assert raises(AssertionError, never.assert_called_with, 1) and raises(AssertionError, never.assert_any_call, 1)
tree = Mock(return_value="kept")
tree.child("x")
tree("y")
tree.child.return_value = "child kept"
child = tree.child
tree.reset_mock()
assert tree.call_count == 0 and tree.calls == [] and not tree.called
assert tree.child is child and child.call_count == 0 and child.calls == []
assert tree() == "kept" and child() == "child kept"''',
    solution=r'''class Mock:
    def __init__(self, spec=None, return_value=None, side_effect=None):
        if spec is None:
            names = None
        else:
            names = list(spec) if isinstance(spec, (list, tuple)) else dir(spec)
            if not all(isinstance(name, str) for name in names):
                raise TypeError("spec names must be strings")
        self._spec = names
        self._children = {}
        self._items = iter(side_effect) if _is_sequence(side_effect) else None
        self.return_value = return_value
        self.side_effect = side_effect
        self.calls = []

    @property
    def called(self):
        return bool(self.calls)

    @property
    def call_count(self):
        return len(self.calls)

    def __call__(self, *args, **kwargs):
        self.calls.append((args, kwargs))
        effect = self.side_effect
        if _is_exception(effect):
            raise effect
        if callable(effect):
            return effect(*args, **kwargs)
        if self._items is not None:
            try:
                item = next(self._items)
            except StopIteration:
                raise StopIteration from None
            if _is_exception(item):
                raise item
            return item
        return self.return_value

    def __getattr__(self, name):
        if name.startswith(("__", "assert", "assret")):
            raise AttributeError(name)
        if self._spec is not None and name not in self._spec:
            raise AttributeError(f"Mock object has no attribute {name!r}")
        if name not in self._children:
            self._children[name] = Mock()
        return self._children[name]

    def assert_called(self):
        if not self.calls:
            raise AssertionError("expected a call, but there was none")

    def assert_not_called(self):
        if self.calls:
            raise AssertionError(f"expected no call, but there were {len(self.calls)}")

    def assert_called_once(self):
        if len(self.calls) != 1:
            raise AssertionError(f"expected one call, but there were {len(self.calls)}")

    def assert_called_with(self, *args, **kwargs):
        if not self.calls:
            raise AssertionError("expected a call, but there was none")
        if self.calls[-1] != (args, kwargs):
            raise AssertionError(f"last call was {self.calls[-1]}, expected {(args, kwargs)}")

    def assert_called_once_with(self, *args, **kwargs):
        self.assert_called_once()
        self.assert_called_with(*args, **kwargs)

    def assert_any_call(self, *args, **kwargs):
        if (args, kwargs) not in self.calls:
            raise AssertionError(f"no call {(args, kwargs)} in {self.calls}")

    def reset_mock(self):
        self.calls = []
        for child in self._children.values():
            child.reset_mock()


def _is_exception(value):
    return isinstance(value, BaseException) or (isinstance(value, type) and issubclass(value, BaseException))


def _is_sequence(effect):
    return effect is not None and not callable(effect) and not _is_exception(effect)''',
    explanation=r'''A mock is a callable that writes down how it was used. Everything else follows from that: `called` and `call_count` are views of the recorded list, and each `assert_*` method compares against it. Two details are the interview material. First, `__getattr__` is only used for names that are **not** found normally, which is why real methods like `assert_called` still work while a typo like `assert_called_onse` is turned into an `AttributeError` instead of a child mock that silently "passes". Second, `spec` limits the attributes, so a test cannot call a method the real class does not have; this is the point of `Mock(spec=Real)` in the lecture.''',
    hints=[
        r'''Store calls as `(args, kwargs)` tuples and derive `called` and `call_count` from the list.''',
        r'''`__getattr__` runs only for missing names: refuse the dangerous prefixes, check the spec, then create or reuse a child.''',
        r'''Decide the side effect in this order: exception, callable, iterable, else `return_value`.''',
    ],
),
P(
    slug='test-mini-patch', title='monkeypatch: A Patch That Always Puts Things Back', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write patch_attr, a context manager and decorator that replaces an attribute for a while and restores it exactly, including attributes that were only inherited or did not exist.',
    related=[
        {'slug': 'lld-testable-retry-client', 'why': 'Replacing time or a client during a test.'},
        {'slug': 'lld-testable-token-service', 'why': 'Fake the clock instead of waiting.'},
    ],
    statement=r'''Write the class `patch_attr(target, name, value, create=False)`, a small `monkeypatch.setattr` / `mock.patch.object`.

Use it as a context manager (`with patch_attr(obj, "x", 5) as new:`) or as a decorator (`@patch_attr(obj, "x", 5)` on a function; the patch is active during each call and nothing is passed to the function).

- On entering, replace the attribute `name` of `target` (a module, a namespace, a class or an instance) with `value`, and return `value`.
- If `target` does not have the attribute at all, raise `AttributeError` unless `create=True`, in which case it is created.
- On leaving **normally or because of an exception**, put things back exactly as they were:
  - an attribute that was stored on the target itself gets its old value back (the very same object; a `staticmethod` or `classmethod` stays one);
  - an attribute that was only **inherited** (found on a class or a base, not in the target's own `vars`) is **removed** from the target again, so the inherited one shows through;
  - an attribute that was created by the patch is removed.
- Leaving never swallows the exception.
- Entering a patch that is already active raises `RuntimeError` (and does not change anything). After leaving, the same patch object can be used again.
- `name` must be a `str`, else `TypeError`.''',
    starter=r'''class patch_attr:
    ...''',
    tests=r'''import types

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

clock = types.SimpleNamespace(now=lambda: "real time", tz="UTC")
with patch_attr(clock, "now", lambda: "fake time") as fake:
    assert clock.now() == "fake time" and fake() == "fake time"
assert clock.now() == "real time"
original = clock.now
with patch_attr(clock, "now", None):
    assert clock.now is None
assert clock.now is original
try:
    with patch_attr(clock, "tz", "CET"):
        assert clock.tz == "CET"
        raise ValueError("test failed")
except ValueError as error:
    assert str(error) == "test failed"
else:
    raise AssertionError("the exception must not be swallowed")
assert clock.tz == "UTC"
assert raises(AttributeError, patch_attr(clock, "missing", 1).__enter__)
assert not hasattr(clock, "missing")
with patch_attr(clock, "missing", 5, create=True) as created:
    assert clock.missing == 5 and created == 5
assert not hasattr(clock, "missing") and "missing" not in vars(clock)
class Base:
    greeting = "hello"
    def name(self):
        return "base"
    @staticmethod
    def make():
        return "static"
    @classmethod
    def kind(cls):
        return "class " + cls.__name__
class Child(Base):
    pass
obj = Child()
assert "greeting" not in vars(obj)
with patch_attr(obj, "greeting", "hi"):
    assert obj.greeting == "hi" and Base.greeting == "hello" and Child().greeting == "hello"
assert "greeting" not in vars(obj) and obj.greeting == "hello"
with patch_attr(obj, "name", lambda: "patched"):
    assert obj.name() == "patched" and Base().name() == "base"
assert "name" not in vars(obj) and obj.name() == "base"
raw = vars(Base)["make"]
with patch_attr(Base, "make", lambda: "fake"):
    assert Base.make() == "fake"
assert vars(Base)["make"] is raw and Base.make() == "static" and Child.make() == "static"
rawk = vars(Base)["kind"]
with patch_attr(Base, "kind", lambda: "fake"):
    assert Base.kind() == "fake"
assert vars(Base)["kind"] is rawk and Child.kind() == "class Child"
with patch_attr(Child, "greeting", "child hello"):
    assert Child.greeting == "child hello" and Base.greeting == "hello"
assert "greeting" not in vars(Child) and Child.greeting == "hello"
patch = patch_attr(clock, "tz", "PST")
with patch:
    assert clock.tz == "PST"
    assert raises(RuntimeError, patch.__enter__)
    assert clock.tz == "PST"
assert clock.tz == "UTC"
with patch:
    assert clock.tz == "PST"
assert clock.tz == "UTC"
with patch_attr(clock, "tz", "A"):
    with patch_attr(clock, "tz", "B"):
        assert clock.tz == "B"
    assert clock.tz == "A"
assert clock.tz == "UTC"
service = types.SimpleNamespace(fetch=lambda: "real")
other = types.SimpleNamespace(fetch=service.fetch)
with patch_attr(service, "fetch", lambda: "fake"):
    assert service.fetch() == "fake" and other.fetch() == "real"
@patch_attr(clock, "tz", "decorated")
def uses_patch(extra):
    return clock.tz + extra
assert uses_patch("!") == "decorated!" and clock.tz == "UTC"
assert uses_patch(extra="?") == "decorated?"
@patch_attr(clock, "tz", "oops")
def fails():
    raise KeyError("inside")
assert raises(KeyError, fails) and clock.tz == "UTC"
assert uses_patch.__name__ == "uses_patch"
@patch_attr(clock, "tz", "again")
def recurse(n):
    return clock.tz if n == 0 else recurse(n - 1)
assert raises(RuntimeError, recurse, 1) and clock.tz == "UTC"
assert raises(TypeError, patch_attr, clock, 5, "x")
assert raises(TypeError, patch_attr, clock, None, "x")''',
    solution=r'''import functools

_MISSING = object()


class patch_attr:
    def __init__(self, target, name, value, create=False):
        if type(name) is not str:
            raise TypeError("name must be a str")
        self.target = target
        self.name = name
        self.value = value
        self.create = create
        self._saved = _MISSING
        self._active = False

    def __enter__(self):
        if self._active:
            raise RuntimeError("patch is already active")
        if not hasattr(self.target, self.name) and not self.create:
            raise AttributeError(f"{self.target!r} has no attribute {self.name!r}")
        self._saved = vars(self.target).get(self.name, _MISSING)
        setattr(self.target, self.name, self.value)
        self._active = True
        return self.value

    def __exit__(self, kind, value, tb):
        if self._saved is _MISSING:
            delattr(self.target, self.name)
        else:
            setattr(self.target, self.name, self._saved)
        self._active = False
        return False

    def __call__(self, fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            with self:
                return fn(*args, **kwargs)
        return wrapper''',
    explanation=r'''The restore step has three cases, and getting them right is the exercise. If the target owned the attribute, put the saved object back, taken from `vars(target)` and not through `getattr`, so a `staticmethod` is not turned into a plain function. If the attribute was only inherited, patching writes an instance attribute that shadows it, and restoring must delete it, not copy the inherited value onto the object. If the patch created it, delete it. This is what `monkeypatch` and `mock.patch` do for you, and the reason to patch the name **where it is looked up** (`service.fetch`, not the module `service` copied it from): `other` still holds the original in the test above.''',
    hints=[
        r'''Save `vars(target).get(name, MISSING)`: that distinguishes "own", "inherited" and "absent" with one value.''',
        r'''On exit: if nothing was saved, `delattr`; otherwise `setattr` the saved object back.''',
        r'''For the decorator, wrap the function in `with self:`; the `_active` flag makes recursion raise `RuntimeError`.''',
    ],
),
]
