# LLD 19 (Public API and library design): three problems. An immutable, validated options object; constructor injection with a retrying service tested with fakes; semantic versioning rules.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-19-api-design.py
L = 'lld/19-api-library-design-and-di/README.md'

PROBLEMS = [
P(
    slug='immutable-client-options', title='Immutable Options Object with Copy-With-Change', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='A frozen settings object with defaults that validates itself on creation and produces changed copies, so a new option never breaks existing callers.',
    related=[
        {'slug': 'lld-config-builder', 'why': 'The same idea built through a fluent builder.'},
        {'slug': 'constructor-injection-billing', 'why': 'A service that receives these options and its collaborators from outside.'},
    ],
    statement=r'''A public API should be hard to construct wrongly and safe to share. Write a class `ClientOptions`:

`ClientOptions(timeout=30, retries=3, user_agent="sdk/1.0", idempotency_prefix="")`: keyword arguments with these defaults, available as attributes.

Rules, checked **when the object is created**, each a `ValueError`:

- `timeout` is a number (`int` or `float`, not `bool`) `> 0`.
- `retries` is a whole number from `0` to `10` (`bool` is not a number).
- `user_agent` is a non-empty string.
- `idempotency_prefix` is a string (it may be empty).

The object is **immutable**: assigning to any attribute raises `AttributeError`. Two options with equal values are `==` and have the same `hash`.

`with_(**changes)` returns a **new** `ClientOptions` with those fields changed (validated by the same rules) and leaves the original untouched. An unknown field name is `ValueError("unknown option")`; no changes returns an equal copy.

**Example**

```python
base = ClientOptions()
fast = base.with_(timeout=5, retries=0)
(base.timeout, fast.timeout, fast.retries)      # (30, 5, 0)
```''',
    starter=r'''class ClientOptions:
    ...''',
    tests=r'''def raises(error, call, *args, **kw):
    try:
        call(*args, **kw)
    except error:
        return True
    except Exception:
        return False
    return False

def part1():
    o = ClientOptions()
    assert (o.timeout, o.retries, o.user_agent, o.idempotency_prefix) == (30, 3, "sdk/1.0", "")
    p = ClientOptions(timeout=2.5, retries=0, user_agent="svc/2", idempotency_prefix="inv-")
    assert (p.timeout, p.retries, p.user_agent, p.idempotency_prefix) == (2.5, 0, "svc/2", "inv-")
    assert ClientOptions(retries=10).retries == 10
    assert ClientOptions() == ClientOptions() and ClientOptions() != ClientOptions(retries=2)
    assert hash(ClientOptions(timeout=5)) == hash(ClientOptions(timeout=5))
    assert len({ClientOptions(), ClientOptions(), ClientOptions(retries=1)}) == 2
    assert ClientOptions() != "options" and ClientOptions() != None
    return True

def part2():
    o = ClientOptions()
    for name, value in (("timeout", 1), ("retries", 1), ("user_agent", "x"), ("idempotency_prefix", "y")):
        assert raises(AttributeError, setattr, o, name, value)
    assert (o.timeout, o.retries) == (30, 3)
    assert raises(AttributeError, setattr, o, "extra", 1)
    return True

def part3():
    base = ClientOptions(timeout=10, user_agent="svc/1")
    fast = base.with_(timeout=5, retries=0)
    assert (base.timeout, base.retries) == (10, 3)
    assert (fast.timeout, fast.retries, fast.user_agent) == (5, 0, "svc/1")
    assert base.with_() == base and base.with_() is not base
    assert base.with_(timeout=10) == base
    assert fast.with_(idempotency_prefix="p-").idempotency_prefix == "p-"
    assert raises(ValueError, base.with_, colour="red")
    assert raises(ValueError, base.with_, timeout=0)
    assert raises(ValueError, base.with_, retries=11)
    assert base.timeout == 10
    try:
        base.with_(nope=1)
        assert False
    except ValueError as e:
        assert str(e) == "unknown option"
    return True

def part4():
    for kw in ({"timeout": 0}, {"timeout": -1}, {"timeout": True}, {"timeout": "5"}, {"timeout": None},
               {"retries": -1}, {"retries": 11}, {"retries": True}, {"retries": 1.5}, {"retries": "2"},
               {"user_agent": ""}, {"user_agent": None}, {"user_agent": 5},
               {"idempotency_prefix": None}, {"idempotency_prefix": 5}):
        assert raises(ValueError, ClientOptions, **kw)
    assert ClientOptions(timeout=0.001).timeout == 0.001
    assert ClientOptions(retries=0).retries == 0
    assert raises(TypeError, ClientOptions, colour="red")
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''from dataclasses import dataclass, replace, fields


@dataclass(frozen=True)
class ClientOptions:
    timeout: float = 30
    retries: int = 3
    user_agent: str = "sdk/1.0"
    idempotency_prefix: str = ""

    def __post_init__(self):
        if type(self.timeout) not in (int, float) or self.timeout <= 0:
            raise ValueError("timeout must be a number > 0")
        if type(self.retries) is not int or not 0 <= self.retries <= 10:
            raise ValueError("retries must be a whole number 0..10")
        if type(self.user_agent) is not str or self.user_agent == "":
            raise ValueError("user_agent must be a non-empty string")
        if type(self.idempotency_prefix) is not str:
            raise ValueError("idempotency_prefix must be a string")

    def with_(self, **changes):
        known = {f.name for f in fields(self)}
        if not set(changes) <= known:
            raise ValueError("unknown option")
        return replace(self, **changes)''',
    explanation=r'''A frozen dataclass gives the four properties a published options object needs for free: **immutability** (a caller cannot change shared config under another thread), **value equality and hashing** (two equal settings are interchangeable and usable as dictionary keys), keyword construction with **defaults** (adding a field with a default is a backwards-compatible MINOR release) and a place to **validate once**, in `__post_init__`, so an invalid `ClientOptions` can never exist.

`with_` is copy-with-change: `dataclasses.replace` builds a new object and re-runs the same validation, so the copy is as safe as the original, and the original is never touched. The type checks use `type(x) is` so that `True` is not accepted as a number of retries, a classic Python trap. Rejecting unknown names in `with_` turns a typo like `timout=5` into an error instead of a silently ignored setting.''',
    hints=[
        r'''`@dataclass(frozen=True)` gives immutability, `==` and `hash` with no extra code. Validate in `__post_init__`.''',
        r'''`with_` can call `dataclasses.replace(self, **changes)` after checking that every name is a real field (`dataclasses.fields`).''',
    ],
),
P(
    slug='constructor-injection-billing', title='Billing Service: Injected Gateway, Retries, Idempotency Key', topic='python-fundamentals', difficulty='advanced', module=L,
    description='A service that receives its gateway and metrics through the constructor, retries only transient failures with a stable idempotency key, and can be tested entirely with fakes.',
    related=[
        {'slug': 'immutable-client-options', 'why': 'The options object the service reads its settings from.'},
        {'slug': 'lld-config-builder', 'why': 'Building the configuration the service needs.'},
    ],
    statement=r'''Hide nothing: a class that needs a gateway and metrics must **receive** them. Write:

```python
class TransientError(Exception): ...        # a failure worth retrying (timeout, 503)

class BillingService:
    def __init__(self, gateway, metrics, options=None): ...
    def process_invoice(self, invoice_id, cents): ...
```

- `gateway` has `charge(key, cents)` returning a charge id; `metrics` has `increment(name)`. Either being `None` is `ValueError("gateway required")` / `ValueError("metrics required")` **at construction**. `options` may be `None`; then use `retries = 3` and `idempotency_prefix = ""`. Otherwise it is any object with the attributes `retries` and `idempotency_prefix`.
- `process_invoice(invoice_id, cents)`: `invoice_id` is a non-empty string and `cents` a whole number `> 0` (`bool` is not a number), else `ValueError` and **no gateway call**.
- The idempotency **key** is `idempotency_prefix + invoice_id`; the **same key** is used for every attempt.
- Make up to `1 + retries` attempts, calling `gateway.charge(key, cents)`.
  - Success: `metrics.increment("charge.ok")` and return the charge id.
  - `TransientError` with attempts left: `metrics.increment("charge.retry")` and try again.
  - `TransientError` on the **last** attempt: `metrics.increment("charge.failed")` and re-raise it.
  - Any **other** exception: `metrics.increment("charge.failed")` and re-raise at once (no retry).

**Example**

```python
svc = BillingService(gateway, metrics, options)
svc.process_invoice("inv-7", 1999)    # 'ch_1' after one transient failure and one retry
```''',
    starter=r'''class TransientError(Exception):
    pass


class BillingService:
    def __init__(self, gateway, metrics, options=None):
        ...

    def process_invoice(self, invoice_id, cents):
        ...''',
    tests=r'''from types import SimpleNamespace

def raises(error, call, *args, **kw):
    try:
        call(*args, **kw)
    except error:
        return True
    except Exception:
        return False
    return False

class FakeGateway:
    def __init__(self, *outcomes):
        self.outcomes, self.calls = list(outcomes), []
    def charge(self, key, cents):
        self.calls.append((key, cents))
        out = self.outcomes.pop(0)
        if isinstance(out, BaseException):
            raise out
        return out

class FakeMetrics:
    def __init__(self):
        self.names = []
    def increment(self, name):
        self.names.append(name)

def opts(retries=3, prefix=""):
    return SimpleNamespace(retries=retries, idempotency_prefix=prefix)

def part1():
    g, m = FakeGateway("ch_1"), FakeMetrics()
    svc = BillingService(g, m)
    assert svc.process_invoice("inv-1", 1999) == "ch_1"
    assert g.calls == [("inv-1", 1999)] and m.names == ["charge.ok"]
    g, m = FakeGateway(*[TransientError("x")] * 3, "ch_4"), FakeMetrics()
    assert BillingService(g, m).process_invoice("d", 5) == "ch_4" and len(g.calls) == 4
    g, m = FakeGateway(*[TransientError("x")] * 4), FakeMetrics()
    assert raises(TransientError, BillingService(g, m).process_invoice, "d", 5) and len(g.calls) == 4
    g, m = FakeGateway(TransientError("503"), TransientError("503"), "ch_9"), FakeMetrics()
    svc = BillingService(g, m, opts(3, "inv-"))
    assert svc.process_invoice("7", 500) == "ch_9"
    assert g.calls == [("inv-7", 500)] * 3
    assert m.names == ["charge.retry", "charge.retry", "charge.ok"]
    return True

def part2():
    g, m = FakeGateway(*[TransientError("x")] * 3), FakeMetrics()
    svc = BillingService(g, m, opts(2))
    assert raises(TransientError, svc.process_invoice, "a", 100)
    assert len(g.calls) == 3
    assert m.names == ["charge.retry", "charge.retry", "charge.failed"]
    g, m = FakeGateway(TransientError("x")), FakeMetrics()
    svc = BillingService(g, m, opts(0))
    assert raises(TransientError, svc.process_invoice, "a", 100)
    assert len(g.calls) == 1 and m.names == ["charge.failed"]
    g, m = FakeGateway(ValueError("card declined"), "never"), FakeMetrics()
    svc = BillingService(g, m, opts(5))
    assert raises(ValueError, svc.process_invoice, "a", 100)
    assert len(g.calls) == 1 and m.names == ["charge.failed"]
    g, m = FakeGateway(TransientError("x"), KeyError("k"), "never"), FakeMetrics()
    svc = BillingService(g, m, opts(5))
    assert raises(KeyError, svc.process_invoice, "a", 100)
    assert len(g.calls) == 2 and m.names == ["charge.retry", "charge.failed"]
    return True

def part3():
    g, m = FakeGateway("ch_1", "ch_2"), FakeMetrics()
    svc = BillingService(g, m, opts(1, "p-"))
    assert svc.process_invoice("a", 1) == "ch_1" and svc.process_invoice("b", 2) == "ch_2"
    assert g.calls == [("p-a", 1), ("p-b", 2)] and m.names == ["charge.ok", "charge.ok"]
    g, m = FakeGateway("never"), FakeMetrics()
    svc = BillingService(g, m)
    for inv, cents in (("", 100), (None, 100), (5, 100), ("a", 0), ("a", -1), ("a", True), ("a", 1.5), ("a", "10"), ("a", None)):
        assert raises(ValueError, svc.process_invoice, inv, cents)
    assert g.calls == [] and m.names == []
    return True

def part4():
    g, m = FakeGateway(), FakeMetrics()
    for gw, mt in ((None, m), (g, None), (None, None)):
        assert raises(ValueError, BillingService, gw, mt)
    try:
        BillingService(None, m)
        assert False
    except ValueError as e:
        assert str(e) == "gateway required"
    try:
        BillingService(g, None)
        assert False
    except ValueError as e:
        assert str(e) == "metrics required"
    svc = BillingService(g, m)
    assert g.calls == [] and m.names == []
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''class TransientError(Exception):
    pass


class BillingService:
    def __init__(self, gateway, metrics, options=None):
        if gateway is None:
            raise ValueError("gateway required")
        if metrics is None:
            raise ValueError("metrics required")
        self._gateway = gateway
        self._metrics = metrics
        self._retries = 3 if options is None else options.retries
        self._prefix = "" if options is None else options.idempotency_prefix

    def process_invoice(self, invoice_id, cents):
        if type(invoice_id) is not str or invoice_id == "":
            raise ValueError("invoice_id must be a non-empty string")
        if type(cents) is not int or cents <= 0:
            raise ValueError("cents must be a whole number > 0")
        key = self._prefix + invoice_id
        attempts = 1 + self._retries
        for attempt in range(1, attempts + 1):
            try:
                charge_id = self._gateway.charge(key, cents)
            except TransientError:
                if attempt == attempts:
                    self._metrics.increment("charge.failed")
                    raise
                self._metrics.increment("charge.retry")
            except Exception:
                self._metrics.increment("charge.failed")
                raise
            else:
                self._metrics.increment("charge.ok")
                return charge_id''',
    explanation=r'''`BillingService` creates nothing. The gateway and metrics arrive through the **constructor**, typed by what the service needs (`charge`, `increment`) and not by a vendor, so production wires Stripe and Datadog while the tests wire two tiny fakes with no mocking library. A missing collaborator fails **at construction**, not on the first charge three hours into a deploy: an object is valid from the first instant.

Two behaviours are the interview points. The **idempotency key is computed once and reused for every retry**, so the gateway can recognise a repeated charge and a retry after a timeout cannot bill the customer twice. And only a `TransientError` is retried: a declined card or a programming error is final, so retrying it would waste time or make a bad situation worse. Metrics are emitted for each outcome so the retry behaviour is observable. Settings come from an options object with just two attributes, so any compatible object (including the frozen one from the previous problem) works.''',
    hints=[
        r'''Validate the constructor arguments and the call arguments before any gateway call.''',
        r'''Compute `key = prefix + invoice_id` once, outside the loop. Loop up to `1 + retries` times; catch `TransientError` separately from other exceptions.''',
    ],
),
P(
    slug='semver-bump-and-caret', title='Semantic Versions: Bump Rules and Caret Ranges', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='Decide the next version from a list of changes and check whether a caret range accepts a version, so a breaking change can never ship as a patch.',
    related=[
        {'slug': 'immutable-client-options', 'why': 'Adding an option with a default is a minor release.'},
        {'slug': 'constructor-injection-billing', 'why': 'A public class whose signature you must not break casually.'},
    ],
    statement=r'''A published library keeps a promise with its version number. Write two functions:

`next_version(version, changes)`

- `version` is `"MAJOR.MINOR.PATCH"`, three non-negative whole numbers with no spaces (leading zeros are not allowed except for `0` itself).
- `changes` is a non-empty list of strings from `"fix"`, `"feature"`, `"deprecation"`, `"breaking"`. The **largest** change decides:
  - `"breaking"`: bump MAJOR, reset MINOR and PATCH to `0`. **Exception:** while MAJOR is `0` (initial development) a breaking change bumps **MINOR** and resets PATCH.
  - `"feature"` or `"deprecation"`: bump MINOR, reset PATCH.
  - `"fix"`: bump PATCH.

`caret_allows(spec, version)`

- `spec` is `"^MAJOR.MINOR.PATCH"`. It allows every version `>= spec` that does not change the **left-most non-zero** part: `^1.4.0` allows `1.4.0` up to (not including) `2.0.0`; `^0.4.2` allows `0.4.2` up to `0.5.0`; `^0.0.3` allows only `0.0.3`.
- Returns `True` or `False`.

`ValueError` for any malformed version, spec, change name, or an empty or non-list `changes`.

**Example**

```python
next_version("1.4.2", ["fix", "feature"])    # '1.5.0'
next_version("0.4.2", ["breaking"])          # '0.5.0'
caret_allows("^1.4.0", "1.9.3")              # True
caret_allows("^1.4.0", "2.0.0")              # False
```''',
    starter=r'''def next_version(version, changes):
    ...


def caret_allows(spec, version):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert next_version("1.4.2", ["fix"]) == "1.4.3"
assert next_version("1.4.2", ["feature"]) == "1.5.0"
assert next_version("1.4.2", ["deprecation"]) == "1.5.0"
assert next_version("1.4.2", ["breaking"]) == "2.0.0"
assert next_version("1.4.2", ["fix", "feature"]) == "1.5.0"
assert next_version("1.4.2", ["feature", "fix", "breaking", "fix"]) == "2.0.0"
assert next_version("1.4.2", ["fix", "deprecation", "fix"]) == "1.5.0"
assert next_version("1.4.2", ["fix", "fix"]) == "1.4.3"
assert next_version("0.4.2", ["breaking"]) == "0.5.0"
assert next_version("0.4.2", ["feature"]) == "0.5.0"
assert next_version("0.4.2", ["fix"]) == "0.4.3"
assert next_version("0.0.0", ["breaking"]) == "0.1.0"
assert next_version("0.9.9", ["breaking", "fix"]) == "0.10.0"
assert next_version("9.9.9", ["breaking"]) == "10.0.0"
assert next_version("1.9.9", ["fix"]) == "1.9.10"
assert next_version("1.0.0", ["feature"]) == "1.1.0"
assert next_version("10.20.30", ["feature"]) == "10.21.0"
for bad in ("1.4", "1.4.2.1", "1.4.x", "a.b.c", "", "1.4.-2", " 1.4.2", "1.4.2 ", "01.4.2", "1.04.2", "1.4.02", "v1.4.2", None, 142, "1..2"):
    assert raises(ValueError, next_version, bad, ["fix"])
for bad in ([], None, "fix", ("fix",), ["patch"], ["fix", "major"], [None], ["FIX"]):
    assert raises(ValueError, next_version, "1.0.0", bad)
assert caret_allows("^1.4.0", "1.4.0") is True
assert caret_allows("^1.4.0", "1.9.3") is True
assert caret_allows("^1.4.0", "1.4.1") is True
assert caret_allows("^1.4.0", "1.3.9") is False
assert caret_allows("^1.4.0", "2.0.0") is False
assert caret_allows("^1.4.0", "0.9.0") is False
assert caret_allows("^1.4.3", "1.4.2") is False
assert caret_allows("^1.4.3", "1.4.3") is True
assert caret_allows("^1.4.3", "1.5.0") is True
assert caret_allows("^1.0.0", "1.99.99") is True
assert caret_allows("^0.4.2", "0.4.2") is True
assert caret_allows("^0.4.2", "0.4.9") is True
assert caret_allows("^0.4.2", "0.5.0") is False
assert caret_allows("^0.4.2", "0.4.1") is False
assert caret_allows("^0.4.2", "1.4.2") is False
assert caret_allows("^0.0.3", "0.0.3") is True
assert caret_allows("^0.0.3", "0.0.4") is False
assert caret_allows("^0.0.3", "0.0.2") is False
assert caret_allows("^0.0.0", "0.0.0") is True
assert caret_allows("^0.0.0", "0.0.1") is False
assert caret_allows("^2.0.0", "10.0.0") is False
assert caret_allows("^1.2.3", "1.10.0") is True
for bad in ("1.4.0", "^1.4", "~1.4.0", "^a.b.c", "", None, "^ 1.4.0", "^01.4.0", "^1.4.0 "):
    assert raises(ValueError, caret_allows, bad, "1.4.0")
for bad in ("1.4", "x", "", None, "1.4.0.0", "01.2.3"):
    assert raises(ValueError, caret_allows, "^1.4.0", bad)''',
    solution=r'''import re

_VERSION = re.compile(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")
_RANK = {"fix": 0, "feature": 1, "deprecation": 1, "breaking": 2}


def _parse(text):
    if type(text) is not str or not _VERSION.fullmatch(text):
        raise ValueError("bad version")
    return tuple(int(p) for p in text.split("."))


def next_version(version, changes):
    major, minor, patch = _parse(version)
    if type(changes) is not list or not changes or any(c not in _RANK for c in changes):
        raise ValueError("bad changes")
    biggest = max(_RANK[c] for c in changes)
    if biggest == 2:
        if major == 0:
            return "0.%d.0" % (minor + 1)
        return "%d.0.0" % (major + 1)
    if biggest == 1:
        return "%d.%d.0" % (major, minor + 1)
    return "%d.%d.%d" % (major, minor, patch + 1)


def caret_allows(spec, version):
    if type(spec) is not str or not spec.startswith("^"):
        raise ValueError("bad spec")
    low = _parse(spec[1:])
    v = _parse(version)
    if v < low:
        return False
    if low[0] > 0:
        return v[0] == low[0]
    if low[1] > 0:
        return v[0] == 0 and v[1] == low[1]
    return v == low''',
    explanation=r'''Semantic versioning is a **contract in three digits**: PATCH means "same behaviour, a bug fixed", MINOR means "something was added, nothing was taken away" and MAJOR means "an existing caller may break". `next_version` takes the **largest** change in a release, because a release that contains one breaking change is a breaking release however many fixes ride along. Before 1.0.0 the rules are looser by convention (anything may change), so a breaking change bumps MINOR instead. A deprecation is announced in a MINOR release and removed only in the next MAJOR, which gives callers a whole version to migrate.

`caret_allows` encodes what `^1.4.0` promises a consumer: "I accept everything that is compatible", where compatible means the **left-most non-zero** digit is unchanged. That is why `^0.4.2` stops at `0.5.0` and `^0.0.3` accepts only itself: for pre-1.0 software the next digit is the breaking one. Parsing with a strict regular expression rejects `01.2.3`, spaces and `v1.2.3`, so a malformed version fails loudly instead of being compared as text (where `"1.10.0" < "1.9.0"`).''',
    hints=[
        r'''Parse with a strict regex and compare versions as tuples of ints, never as strings.''',
        r'''For the caret: the part that must stay equal is the first non-zero one. If major > 0, major must match; elif minor > 0, major 0 and minor must match; else the version must equal the spec.''',
    ],
),
]
