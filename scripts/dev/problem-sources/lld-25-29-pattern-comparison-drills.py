# LLD 25.29 (Pattern Comparison Drills): choose a pattern from the one reason that decides it, build a decorator, a proxy and an adapter around the same interface, and a facade that undoes a half-finished start-up.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-29-pattern-comparison-drills.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/29-pattern-comparison-drills/README.md'

PROBLEMS = [
P(
    slug='cmp-pattern-from-reason', title='Comparison Drill: Name the Pattern From the One Reason', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write choose_pattern: from exactly one true reason (who chooses, who changes, what is added) return the pattern, and reject unclear or invented reasons.',
    related=[
        {'slug': 'pattern-answer-five-beats', 'why': 'How to say the answer in an interview.'},
        {'slug': 'pattern-worth-it', 'why': 'Deciding whether a pattern is worth using at all.'},
    ],
    statement=r'''Patterns that look alike differ in **intent**. Write `choose_pattern(reasons)`, where `reasons` is a dict from a reason name to a `bool`, and return the name of the pattern the one true reason points to.

| reason | pattern |
|---|---|
| `client_picks_algorithm` | `Strategy` |
| `object_switches_itself` | `State` |
| `adds_behaviour_same_interface` | `Decorator` |
| `controls_access_same_interface` | `Proxy` |
| `converts_one_interface_to_another` | `Adapter` |
| `simplifies_many_classes` | `Facade` |
| `notifies_many_listeners` | `Observer` |
| `one_shared_instance` | `Singleton` |
| `creates_without_naming_class` | `Factory Method` |
| `builds_step_by_step` | `Builder` |

Rules:

- `reasons` must be a `dict`, else `TypeError`. Reasons that are not listed may be left out (they count as `False`).
- Every key must be in the table, else `ValueError("unknown reason: NAME")`; every value must be a real `bool`, else `TypeError` (`1` and `"yes"` are not accepted).
- Exactly one value must be `True`. With none, raise `ValueError("no reason given")`. With several, raise `ValueError("several reasons: A, B")` naming them **sorted**; two reasons usually mean the question needs one more sentence, not a guess.

**Example**

```python
choose_pattern({"adds_behaviour_same_interface": True})   # 'Decorator'
```''',
    starter=r'''PATTERNS = {}


def choose_pattern(reasons):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

table = {
    "client_picks_algorithm": "Strategy",
    "object_switches_itself": "State",
    "adds_behaviour_same_interface": "Decorator",
    "controls_access_same_interface": "Proxy",
    "converts_one_interface_to_another": "Adapter",
    "simplifies_many_classes": "Facade",
    "notifies_many_listeners": "Observer",
    "one_shared_instance": "Singleton",
    "creates_without_naming_class": "Factory Method",
    "builds_step_by_step": "Builder",
}
for reason, pattern in table.items():
    assert choose_pattern({reason: True}) == pattern, reason
    others = {other: False for other in table if other != reason}
    assert choose_pattern({**others, reason: True}) == pattern, reason

def message(reasons):
    try:
        choose_pattern(reasons)
    except ValueError as error:
        return str(error)
    return None

assert message({}) == "no reason given"
assert message({"client_picks_algorithm": False, "object_switches_itself": False}) == "no reason given"
assert message({"object_switches_itself": True, "client_picks_algorithm": True}) == "several reasons: client_picks_algorithm, object_switches_itself"
assert message({"simplifies_many_classes": True, "builds_step_by_step": True, "adds_behaviour_same_interface": True}) == "several reasons: adds_behaviour_same_interface, builds_step_by_step, simplifies_many_classes"
assert message({"controls_access_same_interface": True, "adds_behaviour_same_interface": True, "one_shared_instance": False}) == "several reasons: adds_behaviour_same_interface, controls_access_same_interface"
assert message({"made_up": True}) == "unknown reason: made_up"
assert message({"made_up": False}) == "unknown reason: made_up"
assert message({"client_picks_algorithm": True, "made_up": False}) == "unknown reason: made_up"

for bad in (1, "yes", None, 0, [True]):
    assert raises(TypeError, choose_pattern, {"client_picks_algorithm": bad}), bad
    assert raises(TypeError, choose_pattern, {"one_shared_instance": True, "builds_step_by_step": bad}), bad
for bad in (None, [], "client_picks_algorithm", 5, (("a", True),)):
    assert raises(TypeError, choose_pattern, bad), bad''',
    solution=r'''PATTERNS = {
    "client_picks_algorithm": "Strategy",
    "object_switches_itself": "State",
    "adds_behaviour_same_interface": "Decorator",
    "controls_access_same_interface": "Proxy",
    "converts_one_interface_to_another": "Adapter",
    "simplifies_many_classes": "Facade",
    "notifies_many_listeners": "Observer",
    "one_shared_instance": "Singleton",
    "creates_without_naming_class": "Factory Method",
    "builds_step_by_step": "Builder",
}


def choose_pattern(reasons):
    if not isinstance(reasons, dict):
        raise TypeError("reasons must be a dict")
    for name, value in reasons.items():
        if name not in PATTERNS:
            raise ValueError("unknown reason: " + str(name))
        if type(value) is not bool:
            raise TypeError("every reason must be True or False")
    chosen = sorted(name for name, value in reasons.items() if value)
    if not chosen:
        raise ValueError("no reason given")
    if len(chosen) > 1:
        raise ValueError("several reasons: " + ", ".join(chosen))
    return PATTERNS[chosen[0]]''',
    explanation=r'''Comparison questions in interviews are almost never about the code; they are about the **one sentence that separates two look-alikes**. A decorator and a proxy have the same shape, so the table keys are written as reasons (`adds_behaviour_same_interface` against `controls_access_same_interface`), not as shapes. If two reasons are both true, the honest answer is not a pick: it is "which of these is the actual intent?", and the function says so by naming both, sorted so the message is stable.

The validation is part of the drill too: a misspelt reason must be an error rather than a silent `False`, otherwise `{"adds_behavior_same_interface": True}` would quietly report "no reason", and `1` or `"yes"` in place of `True` would be accepted by a loose truthiness check.''',
    hints=[
        r'''Validate every key and every value first, then collect the names that are `True` with a sorted list comprehension.''',
        r'''`type(value) is not bool` rejects `1`, `0` and strings.''',
        r'''Report unknown keys even when their value is `False`.''',
    ],
),
P(
    slug='cmp-decorator-proxy-adapter-store', title='Comparison Drill: Decorator, Proxy and Adapter Around One Interface', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Wrap the same fetch(key) interface three ways: a decorator that logs, a lazy proxy that guards access, and an adapter over a legacy lookup.',
    related=[
        {'slug': 'lld-text-decorators', 'why': 'Stacking decorators.'},
        {'slug': 'lld-repository-cache-proxy', 'why': 'A proxy placed in front of storage.'},
    ],
    statement=r'''All three classes below expose the same interface, `fetch(key)`, but each has a different intent.

**`LoggingStore(inner, log)`: Decorator (adds behaviour).** `inner` needs a callable `fetch` (`TypeError`); `log` is a `list` (`TypeError`). `fetch(key)` appends `("fetch", key)`, calls `inner.fetch(key)` and appends `("found", result)` before returning it. If `inner` raises, append `("error", ExceptionName)` (the class `__name__`) and re-raise the same exception. It never changes the result.

**`GuardedStore(factory, user, allowed)`: Proxy (controls access and creation).** `factory` is a callable that builds the real store (`TypeError` otherwise); `allowed` is a list, tuple or set of user names. `fetch(key)`: if `user` is not in `allowed` raise `PermissionError(user)` **without calling the factory or the store**. The first permitted call builds the store with `factory()` (once, not at construction), and every call goes to it. The property `created` tells whether the factory has run.

**`StoreAdapter(legacy)`: Adapter (changes the interface).** `legacy` has `lookup(key)` returning `(found, value)` and no `fetch`; the adapter needs a callable `lookup` (`TypeError`). `fetch(key)` returns the value, or raises `KeyError(key)` when `found` is false.

The three compose: `LoggingStore(GuardedStore(lambda: StoreAdapter(old), "ann", ["ann"]), log)` must work.''',
    starter=r'''class LoggingStore:
    ...


class GuardedStore:
    ...


class StoreAdapter:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class DictStore:
    def __init__(self, data):
        self.data = data
        self.calls = 0
    def fetch(self, key):
        self.calls += 1
        return self.data[key]

class Legacy:
    def __init__(self, data):
        self.data = data
    def lookup(self, key):
        return (key in self.data, self.data.get(key))

log = []
inner = DictStore({"a": 1, "b": None, "c": 0})
logged = LoggingStore(inner, log)
assert logged.fetch("a") == 1 and log == [("fetch", "a"), ("found", 1)]
assert logged.fetch("b") is None and log[-2:] == [("fetch", "b"), ("found", None)]
assert logged.fetch("c") == 0 and logged.fetch("c") is not None
log.clear()
try:
    logged.fetch("zzz")
    raise AssertionError("no error")
except KeyError as error:
    assert error.args == ("zzz",)
assert log == [("fetch", "zzz"), ("error", "KeyError")]
assert inner.calls == 5
twice = LoggingStore(LoggingStore(inner, log), [])
log.clear()
twice.fetch("a")
assert log == [("fetch", "a"), ("found", 1)]
class Boom:
    def fetch(self, key):
        raise ZeroDivisionError("x")
log.clear()
assert raises(ZeroDivisionError, LoggingStore(Boom(), log).fetch, "k") and log == [("fetch", "k"), ("error", "ZeroDivisionError")]
assert raises(TypeError, LoggingStore, object(), []) and raises(TypeError, LoggingStore, inner, "log") and raises(TypeError, LoggingStore, inner, None)

built = []
def factory():
    built.append(1)
    return DictStore({"x": 10})
guard = GuardedStore(factory, "ann", ["ann", "bob"])
assert guard.created is False and built == []
assert raises(PermissionError, GuardedStore(factory, "eve", ["ann"]).fetch, "x") and built == []
denied = GuardedStore(factory, "eve", ("ann",))
try:
    denied.fetch("x")
    raise AssertionError("no error")
except PermissionError as error:
    assert error.args == ("eve",)
assert denied.created is False and built == []
assert guard.fetch("x") == 10 and guard.created is True and built == [1]
assert guard.fetch("x") == 10 and built == [1]
assert raises(KeyError, guard.fetch, "nope") and built == [1]
assert GuardedStore(factory, "z", {"z"}).fetch("x") == 10 and len(built) == 2
assert raises(PermissionError, GuardedStore(factory, "ann", []).fetch, "x") and len(built) == 2
assert raises(TypeError, GuardedStore, "not callable", "ann", ["ann"]) and raises(TypeError, GuardedStore, None, "ann", ["ann"])
assert raises(TypeError, GuardedStore, factory, "ann", "ann") and raises(TypeError, GuardedStore, factory, "ann", None)

adapter = StoreAdapter(Legacy({"k": "v", "z": 0, "n": None}))
assert adapter.fetch("k") == "v" and adapter.fetch("z") == 0 and adapter.fetch("n") is None
try:
    adapter.fetch("nothing-here")
    raise AssertionError("no error")
except KeyError as error:
    assert error.args == ("nothing-here",)
assert not hasattr(Legacy({}), "fetch") and hasattr(adapter, "fetch")
assert raises(TypeError, StoreAdapter, object()) and raises(TypeError, StoreAdapter, DictStore({})) and raises(TypeError, StoreAdapter, None)

stack_log = []
old = Legacy({"a": "alpha"})
stack = LoggingStore(GuardedStore(lambda: StoreAdapter(old), "ann", ["ann"]), stack_log)
assert stack.fetch("a") == "alpha" and stack_log == [("fetch", "a"), ("found", "alpha")]
assert raises(KeyError, stack.fetch, "q") and stack_log[-1] == ("error", "KeyError")
stack_log.clear()
blocked = LoggingStore(GuardedStore(lambda: StoreAdapter(old), "eve", ["ann"]), stack_log)
assert raises(PermissionError, blocked.fetch, "a") and stack_log == [("fetch", "a"), ("error", "PermissionError")]''',
    solution=r'''class LoggingStore:
    def __init__(self, inner, log):
        if not callable(getattr(inner, "fetch", None)):
            raise TypeError("inner needs a fetch method")
        if not isinstance(log, list):
            raise TypeError("log must be a list")
        self._inner = inner
        self._log = log

    def fetch(self, key):
        self._log.append(("fetch", key))
        try:
            result = self._inner.fetch(key)
        except Exception as error:
            self._log.append(("error", type(error).__name__))
            raise
        self._log.append(("found", result))
        return result


class GuardedStore:
    def __init__(self, factory, user, allowed):
        if not callable(factory):
            raise TypeError("factory must be callable")
        if not isinstance(allowed, (list, tuple, set)):
            raise TypeError("allowed must be a list, tuple or set")
        self._factory = factory
        self._user = user
        self._allowed = allowed
        self._real = None

    @property
    def created(self):
        return self._real is not None

    def fetch(self, key):
        if self._user not in self._allowed:
            raise PermissionError(self._user)
        if self._real is None:
            self._real = self._factory()
        return self._real.fetch(key)


class StoreAdapter:
    def __init__(self, legacy):
        if not callable(getattr(legacy, "lookup", None)):
            raise TypeError("legacy needs a lookup method")
        self._legacy = legacy

    def fetch(self, key):
        found, value = self._legacy.lookup(key)
        if not found:
            raise KeyError(key)
        return value''',
    explanation=r'''The three classes have the same outer shape and different reasons to exist, and that is the whole comparison. The **decorator** adds something (here, a log) and must not change what comes back, including exceptions: it records the error and re-raises the same object. The **proxy** decides *whether and when* the real object is used: a denied call never builds the store, which is what makes lazy creation and access control the proxy's two classic jobs. The **adapter** is the only one whose job is to change the interface: the legacy `lookup` returns a tuple, the new world expects a value or a `KeyError`.

Because they share `fetch(key)`, they stack, and the final test shows the order mattering: with logging on the outside, a denied call is still logged (`PermissionError`), while with logging inside the guard it would never be seen. Real code often gets this order wrong, so say which one is outermost and why.''',
    hints=[
        r'''In `LoggingStore.fetch`, catch `Exception as error`, log `type(error).__name__` and use a bare `raise`.''',
        r'''Build the real store on the first permitted call, and check permission before touching the factory.''',
        r'''The adapter unpacks `(found, value)` and turns `found == False` into `KeyError(key)`.''',
    ],
),
P(
    slug='cmp-facade-theater-undo', title='Comparison Drill: A Facade That Cleans Up After a Failed Start', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a facade over three subsystems that starts them in order, stops them in reverse, and undoes the steps already done when one of them fails.',
    related=[
        {'slug': 'lld-kv-transactions', 'why': 'Undoing partial work.'},
        {'slug': 'lld-request-middleware', 'why': 'Another composition of steps in a fixed order.'},
    ],
    statement=r'''A facade gives one simple call over several subsystems. Write `HomeTheater(lights, projector, speakers)`; the three parts are given in and must have these callable methods (`TypeError` naming nothing in particular if one is missing): `lights.dim(level)`, `lights.restore()`; `projector.on()`, `projector.load(movie)`, `projector.off()`; `speakers.on(volume)`, `speakers.off()`.

- `watching` is the name of the movie being watched, or `None`.
- `watch(movie)`: `movie` must be a non-empty `str` (`ValueError`); if already watching, `ValueError("already watching")`. Call, in this order: `lights.dim(10)`, `projector.on()`, `projector.load(movie)`, `speakers.on(5)`; then `watching` is the movie.
- If a step **raises**, undo the steps that had already succeeded, **in reverse**, then re-raise the original error, and `watching` stays `None`. The undo of `dim` is `restore()`, of `projector.on()` is `projector.off()`, of `speakers.on` is `speakers.off()`; `load` has no undo of its own. If an undo itself raises, keep undoing the rest and still raise the **original** error.
- `end()`: if not watching, `ValueError("not watching")`; otherwise call `speakers.off()`, `projector.off()`, `lights.restore()` in that order, and `watching` is `None` again.''',
    starter=r'''class HomeTheater:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Part:
    def __init__(self, log, name, fail_on=(), fail_undo=()):
        self.log, self.name, self.fail_on, self.fail_undo = log, name, fail_on, fail_undo
    def _do(self, method, *args):
        self.log.append((self.name, method) + args)
        if method in self.fail_on:
            raise RuntimeError(self.name + "." + method)
    def dim(self, level):
        self._do("dim", level)
    def restore(self):
        self._do("restore")
    def on(self, *args):
        self._do("on", *args)
    def load(self, movie):
        self._do("load", movie)
    def off(self):
        self._do("off")

def make(fail_on_lights=(), fail_on_projector=(), fail_on_speakers=()):
    log = []
    return log, HomeTheater(Part(log, "lights", fail_on_lights), Part(log, "projector", fail_on_projector), Part(log, "speakers", fail_on_speakers))

log, theater = make()
assert theater.watching is None and log == []
theater.watch("Alien")
assert theater.watching == "Alien"
assert log == [("lights", "dim", 10), ("projector", "on"), ("projector", "load", "Alien"), ("speakers", "on", 5)]
log.clear()
assert raises(ValueError, theater.watch, "Other") and log == [] and theater.watching == "Alien"
theater.end()
assert theater.watching is None
assert log == [("speakers", "off"), ("projector", "off"), ("lights", "restore")]
log.clear()
assert raises(ValueError, theater.end) and log == []
theater.watch("Heat")
assert theater.watching == "Heat"

log, t1 = make(fail_on_lights=("dim",))
assert raises(RuntimeError, t1.watch, "A") and t1.watching is None and log == [("lights", "dim", 10)]

log, t2 = make(fail_on_projector=("on",))
try:
    t2.watch("A")
    raise AssertionError("no error")
except RuntimeError as error:
    assert str(error) == "projector.on"
assert t2.watching is None and log == [("lights", "dim", 10), ("projector", "on"), ("lights", "restore")]

log, t3 = make(fail_on_projector=("load",))
assert raises(RuntimeError, t3.watch, "A") and t3.watching is None
assert log == [("lights", "dim", 10), ("projector", "on"), ("projector", "load", "A"), ("projector", "off"), ("lights", "restore")]

log, t4 = make(fail_on_speakers=("on",))
assert raises(RuntimeError, t4.watch, "A") and t4.watching is None
assert log == [("lights", "dim", 10), ("projector", "on"), ("projector", "load", "A"), ("speakers", "on", 5), ("projector", "off"), ("lights", "restore")]

log, t5 = make(fail_on_projector=("off", "load"))
try:
    t5.watch("A")
    raise AssertionError("no error")
except RuntimeError as error:
    assert str(error) == "projector.load"
assert t5.watching is None and log[-2:] == [("projector", "off"), ("lights", "restore")]

log, t6 = make(fail_on_speakers=("on",), fail_on_projector=("off",))
try:
    t6.watch("A")
    raise AssertionError("no error")
except RuntimeError as error:
    assert str(error) == "speakers.on"
assert log[-2:] == [("projector", "off"), ("lights", "restore")] and t6.watching is None
log.clear()
assert raises(ValueError, t6.end) and log == []

log, t7 = make()
t7.watch("A")
t7.end()
t7.watch("B")
assert t7.watching == "B"

log, t8 = make()
for bad in ("", 5, None, ["x"]):
    assert raises(ValueError, t8.watch, bad), bad
assert log == [] and t8.watching is None
try:
    t8.end()
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "not watching"


class OnlyOn:
    def on(self):
        pass
full = Part([], "p")
for slot, method in ((0, "dim"), (0, "restore"), (1, "on"), (1, "load"), (1, "off"), (2, "on"), (2, "off")):
    for broken in (None, "nope"):
        parts = [Part([], "a"), Part([], "b"), Part([], "c")]
        setattr(parts[slot], method, broken)
        assert raises(TypeError, HomeTheater, *parts), (slot, method)
for args in ((None, full, full), (full, None, full), (full, full, None), (OnlyOn(), full, full), (full, OnlyOn(), full), (full, full, OnlyOn()), (object(), object(), object())):
    assert raises(TypeError, HomeTheater, *args)''',
    solution=r'''class HomeTheater:
    _NEEDS = (
        ("lights", ("dim", "restore")),
        ("projector", ("on", "load", "off")),
        ("speakers", ("on", "off")),
    )

    def __init__(self, lights, projector, speakers):
        parts = {"lights": lights, "projector": projector, "speakers": speakers}
        for name, methods in self._NEEDS:
            for method in methods:
                if not callable(getattr(parts[name], method, None)):
                    raise TypeError(name + " needs " + method)
        self._lights = lights
        self._projector = projector
        self._speakers = speakers
        self._movie = None

    @property
    def watching(self):
        return self._movie

    def watch(self, movie):
        if type(movie) is not str or not movie:
            raise ValueError("movie must be a non-empty string")
        if self._movie is not None:
            raise ValueError("already watching")
        steps = (
            (lambda: self._lights.dim(10), self._lights.restore),
            (lambda: self._projector.on(), self._projector.off),
            (lambda: self._projector.load(movie), None),
            (lambda: self._speakers.on(5), self._speakers.off),
        )
        undo = []
        try:
            for do, undo_step in steps:
                do()
                if undo_step is not None:
                    undo.append(undo_step)
        except Exception:
            for undo_step in reversed(undo):
                try:
                    undo_step()
                except Exception:
                    pass
            raise
        self._movie = movie

    def end(self):
        if self._movie is None:
            raise ValueError("not watching")
        self._speakers.off()
        self._projector.off()
        self._lights.restore()
        self._movie = None''',
    explanation=r'''A facade is easy to write when everything works; the part worth practising is the **half-finished start**. The caller sees one method, `watch`, so the facade is the only place that knows the order and the undo of each step. Recording an undo action *after* each step succeeds gives the right cleanup for free: a failure in `load` undoes only `on` and `dim`, in reverse, and never turns off the speakers that were not yet on.

Two decisions are worth saying out loud. The original error is the one that propagates, even if an undo also fails, because the caller needs to know why the start failed, not what the cleanup tripped over; and a failed start leaves `watching` as `None`, so the facade is never stuck in a state that neither `watch` nor `end` accepts. This is also where the facade differs from the adapter: it does not convert one interface, it hides a **sequence**.''',
    hints=[
        r'''Keep a list of undo actions and add one only after its step has succeeded.''',
        r'''On failure, run the undo list in reverse inside `try/except`, then `raise` the original error.''',
        r'''Set `self._movie` only after the last step succeeded.''',
    ],
),
]
