# LLD 25.20 (Chain of Responsibility and middleware): an onion pipeline that guards next(), an approval chain with checked limits, and a log chain where a handler may stop the request.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-20-chain-of-responsibility.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/20-chain-of-responsibility-and-middleware/README.md'

PROBLEMS = [
P(
    slug='chain-onion-pipeline', title='Chain: A Middleware Pipeline With a Guarded next()', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Compose middleware around an endpoint so each one runs before and after the rest, can stop the request, and cannot call next() twice.',
    related=[
        {'slug': 'lld-request-middleware', 'why': 'The same idea with a fixed request type.'},
        {'slug': 'python-pattern-chain-middleware', 'why': 'Another way to compose the chain.'},
    ],
    statement=r'''Write `Pipeline`.

- `Pipeline(endpoint)`: `endpoint` is a callable taking the request and returning the response; anything else raises `TypeError`.
- `use(middleware)`: adds a middleware (a callable `middleware(request, next_)`) at the **end** and returns the pipeline so calls chain. A non-callable raises `TypeError`.
- `handle(request)`: runs the request through the middleware in the order they were added, then the endpoint, and returns the response. A middleware calls `next_(request)` to pass control inward; it may pass a changed request and may change the response it gets back. If it never calls `next_`, the inner middleware and the endpoint do not run (a short circuit) and its own return value is the response.

Rules:

- Calling `next_` a **second** time inside the same middleware call raises `RuntimeError("next called twice")`.
- An exception raised anywhere inside travels outward through the middleware that are still running (so their `try/finally` code runs).
- `handle` works on the list of middleware as it was when `handle` began: a middleware that calls `use` during a run changes only later runs.
- The pipeline can be used again and again; the `next_` guard starts fresh for every call.

**Examples**

```python
def tag(label):
    def middleware(request, next_):
        return "<" + label + next_(request) + ">"
    return middleware

Pipeline(lambda r: r).use(tag("a")).use(tag("b")).handle("x")   # '<a<bx>>'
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

def named(name):
    def middleware(request, next_):
        log.append("in " + name)
        response = next_(request + name)
        log.append("out " + name)
        return response + name
    return middleware

p = Pipeline(lambda r: "end:" + r)
assert p.use(named("A")) is p
p.use(named("B"))
assert p.handle("x") == "end:xABBA"
assert log == ["in A", "in B", "out B", "out A"]
assert Pipeline(lambda r: r * 2).handle("ab") == "abab"

def tag(label):
    def middleware(request, next_):
        return "<" + label + next_(request) + ">"
    return middleware

assert Pipeline(lambda r: r).use(tag("a")).use(tag("b")).handle("x") == "<a<bx>>"
assert Pipeline(lambda r: r).use(tag("b")).use(tag("a")).handle("x") == "<b<ax>>"

calls = []

def gate(request, next_):
    if request == "bad":
        return "denied"
    return next_(request)

def inner(request, next_):
    calls.append("inner")
    return next_(request)

wrapped = Pipeline(lambda r: calls.append("end") or "ok").use(tag("o")).use(gate).use(inner)
assert wrapped.handle("bad") == "<odenied>" and calls == []
assert wrapped.handle("good") == "<ook>" and calls == ["inner", "end"]

def twice(request, next_):
    next_(request)
    return next_(request)

assert raises(RuntimeError, Pipeline(lambda r: r).use(twice).handle, "x")
counter = []
def counting(request, next_):
    counter.append(1)
    return next_(request)
guarded = Pipeline(lambda r: r).use(counting).use(twice)
try:
    guarded.handle("x")
    raise AssertionError("no error")
except RuntimeError as error:
    assert str(error) == "next called twice"
assert len(counter) == 1
assert raises(RuntimeError, guarded.handle, "y") and len(counter) == 2
assert Pipeline(lambda r: r).use(lambda r, n: n(r)).use(lambda r, n: n(r)).handle("z") == "z"

seen = []
def watcher(request, next_):
    try:
        return next_(request)
    finally:
        seen.append("cleanup")

def boom(request):
    raise KeyError("missing")

assert raises(KeyError, Pipeline(boom).use(watcher).handle, "x") and seen == ["cleanup"]

def adder(request, next_):
    pipe.use(tag("late"))
    return next_(request)

pipe = Pipeline(lambda r: r).use(adder)
assert pipe.handle("x") == "x"
assert pipe.handle("x") == "<latex>"
assert pipe.handle("x") == "<late<latex>>"
fresh = Pipeline(lambda r: r)
assert fresh.handle("same") == "same" and fresh.handle("same") == "same"
for bad in (5, None, "f"):
    assert raises(TypeError, Pipeline, bad), bad
    assert raises(TypeError, Pipeline(lambda r: r).use, bad), bad''',
    solution=r'''class Pipeline:
    def __init__(self, endpoint):
        if not callable(endpoint):
            raise TypeError("endpoint must be callable")
        self._endpoint = endpoint
        self._middleware = []

    def use(self, middleware):
        if not callable(middleware):
            raise TypeError("middleware must be callable")
        self._middleware.append(middleware)
        return self

    def handle(self, request):
        chain = list(self._middleware)

        def build(index):
            if index == len(chain):
                return self._endpoint
            called = []

            def next_(req):
                if called:
                    raise RuntimeError("next called twice")
                called.append(True)
                return build(index + 1)(req)

            def step(req):
                return chain[index](req, next_)

            return step

        return build(0)(request)''',
    explanation=r'''A chain of responsibility hands the request along until someone deals with it. Middleware is the version where **every** link may act before and after the rest, so each link receives `next_` instead of knowing its neighbour. That is why the order of `use` calls is the order of the "in" lines and the reverse of the "out" lines.

Three details are the interview points. Not calling `next_` is how a gate stops a request. Calling it twice would run the whole inner chain twice (two charges, two writes), so it is an error, not a feature. And `handle` copies the middleware list first, so a link that registers another link in the middle of a request cannot change what that request does.''',
    hints=[
        r'''Build the step for index `i` so that its `next_` builds the step for `i + 1`; the last one is the endpoint.''',
        r'''Make a fresh `called` list each time a step is built, and check it inside `next_`.''',
        r'''Copy the middleware list at the start of `handle`.''',
    ],
),
P(
    slug='chain-approval-limits', title='Chain: Approvals That Escalate Until the Limit Fits', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a chain of approvers with rising limits, reject a badly built chain at once, and report who was asked.',
    related=[
        {'slug': 'lld-approval-chain', 'why': 'The classic version of the same chain.'},
        {'slug': 'lld-request-middleware', 'why': 'Another chain of handlers.'},
    ],
    statement=r'''Write `ApprovalChain(levels)`; `levels` is a list of `(name, limit)` pairs in the order the request escalates.

Construction raises `ValueError` if:

- `levels` is empty, or an item is not a tuple of exactly two values;
- a name is not a non-empty `str`, or a name appears twice;
- a limit is not a number (`int` or `float`, not `bool`) greater than 0;
- the limits do not strictly **increase** along the list.

`approve(amount)` asks the approvers in order and returns `(approver, asked)`:

- `approver` is the name of the first level whose limit is at least `amount`, or `None` if even the last one is too small;
- `asked` is a new list of the names that were consulted, ending with the approver (or all of them if nobody could approve).

`amount` must be a number (not `bool`) greater than 0, else `ValueError`.

**Examples**

```python
chain = ApprovalChain([("lead", 100), ("manager", 1000)])
chain.approve(500)    # ('manager', ['lead', 'manager'])
chain.approve(5000)   # (None, ['lead', 'manager'])
```''',
    starter=r'''class ApprovalChain:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

chain = ApprovalChain([("lead", 100), ("manager", 1000), ("director", 10000)])
assert chain.approve(50) == ("lead", ["lead"])
assert chain.approve(100) == ("lead", ["lead"])
assert chain.approve(100.5) == ("manager", ["lead", "manager"])
assert chain.approve(1000) == ("manager", ["lead", "manager"])
assert chain.approve(1000.01) == ("director", ["lead", "manager", "director"])
assert chain.approve(10000) == ("director", ["lead", "manager", "director"])
assert chain.approve(10000.01) == (None, ["lead", "manager", "director"])
assert chain.approve(0.5) == ("lead", ["lead"])
first = chain.approve(150)
first[1].append("intruder")
assert chain.approve(150) == ("manager", ["lead", "manager"])
single = ApprovalChain([("solo", 10.5)])
assert single.approve(10.5) == ("solo", ["solo"]) and single.approve(11) == (None, ["solo"])
assert ApprovalChain([("a", 1), ("b", 1.5)]).approve(1.2) == ("b", ["a", "b"])
for bad in (0, -5, True, False, "10", None, [5]):
    assert raises(ValueError, chain.approve, bad), bad
for levels in ([], [("a",)], [("a", 1, 2)], ["ab"], [["a", 1]], [("", 1)], [(5, 1)], [(None, 1)],
               [("a", 0)], [("a", -1)], [("a", True)], [("a", "5")], [("a", None)],
               [("a", 5), ("a", 9)], [("a", 5), ("b", 5)], [("a", 5), ("b", 4)], [("a", 1), ("b", 3), ("c", 2)]):
    assert raises(ValueError, ApprovalChain, levels), levels
assert raises(ValueError, ApprovalChain, None)
levels = [("a", 1), ("b", 2)]
kept = ApprovalChain(levels)
levels.append(("c", 3))
assert kept.approve(3) == (None, ["a", "b"])''',
    solution=r'''def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


class ApprovalChain:
    def __init__(self, levels):
        if not levels:
            raise ValueError("a chain needs at least one level")
        names = set()
        previous = None
        for item in levels:
            if type(item) is not tuple or len(item) != 2:
                raise ValueError("each level is (name, limit)")
            name, limit = item
            if type(name) is not str or not name:
                raise ValueError("a name must be a non-empty string")
            if name in names:
                raise ValueError("duplicate name")
            if not _is_number(limit) or limit <= 0:
                raise ValueError("a limit must be a number above 0")
            if previous is not None and limit <= previous:
                raise ValueError("limits must increase")
            names.add(name)
            previous = limit
        self._levels = tuple(levels)

    def approve(self, amount):
        if not _is_number(amount) or amount <= 0:
            raise ValueError("amount must be a number above 0")
        asked = []
        for name, limit in self._levels:
            asked.append(name)
            if amount <= limit:
                return name, asked
        return None, asked''',
    explanation=r'''The chain's contract is that each link can answer for a range and passes the rest on. That only works if the ranges are ordered, so the check that limits strictly increase belongs in the constructor: a chain built with `[("a", 5), ("b", 4)]` would silently make `b` unreachable.

Boundaries matter: a limit is inclusive (`amount <= limit`), so 100 stays with the lead and 100.5 escalates. `asked` is built fresh per call and returned as a list the caller can keep or change without touching the chain, and the constructor copies `levels` into a tuple so the caller's list cannot change the chain later.''',
    hints=[
        r'''Walk the levels in order and return at the first one with `amount <= limit`.''',
        r'''Reject `bool` explicitly: `isinstance(True, int)` is `True`.''',
        r'''Compare each limit with the previous one while validating.''',
    ],
),
P(
    slug='chain-log-levels', title='Chain: Loggers That May Stop the Message', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Offer each message to loggers in order; a logger handles it if the level is high enough, and a stopping logger ends the chain.',
    related=[
        {'slug': 'lld-approval-chain', 'why': 'Another handler chain that can stop early.'},
        {'slug': 'lld-request-middleware', 'why': 'Handlers that pass a request along.'},
    ],
    statement=r'''Write `LogChain`.

Levels, from least to most severe: `DEBUG`, `INFO`, `WARN`, `ERROR`.

- `add(name, threshold, stop=False)`: appends a logger at the end and returns the chain. `name` is a non-empty `str` not used before; `threshold` is one of the four level names; `stop` is a `bool`. Anything else raises `ValueError`.
- `log(level, message)`: offers the message to the loggers in order. A logger **handles** it when `level` is at least its threshold; each handling logger adds `(name, "LEVEL: message")` to the result. If a logger that handled the message has `stop=True`, the rest of the chain is skipped. A logger that does not handle the message never stops anything. Returns the list of deliveries (empty if nobody handled it).
- `level` must be one of the four names and `message` a `str`, else `ValueError`.

**Examples**

```python
chain = LogChain().add("console", "INFO").add("file", "DEBUG")
chain.log("WARN", "disk low")   # [('console', 'WARN: disk low'), ('file', 'WARN: disk low')]
chain.log("DEBUG", "tick")      # [('file', 'DEBUG: tick')]
```''',
    starter=r'''class LogChain:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

chain = LogChain().add("console", "INFO").add("file", "DEBUG")
assert chain.log("WARN", "disk low") == [("console", "WARN: disk low"), ("file", "WARN: disk low")]
assert chain.log("DEBUG", "tick") == [("file", "DEBUG: tick")]
assert chain.log("INFO", "x") == [("console", "INFO: x"), ("file", "INFO: x")]
assert chain.log("ERROR", "") == [("console", "ERROR: "), ("file", "ERROR: ")]
assert LogChain().log("ERROR", "nobody") == []
assert LogChain().add("only-errors", "ERROR").log("WARN", "no") == []
assert LogChain().add("only-errors", "ERROR").log("ERROR", "yes") == [("only-errors", "ERROR: yes")]
tiers = LogChain().add("pager", "ERROR", stop=True).add("mail", "WARN", stop=True).add("file", "DEBUG")
assert tiers.log("ERROR", "down") == [("pager", "ERROR: down")]
assert tiers.log("WARN", "slow") == [("mail", "WARN: slow")]
assert tiers.log("INFO", "ok") == [("file", "INFO: ok")]
mixed = LogChain().add("a", "INFO").add("b", "DEBUG", stop=True).add("c", "DEBUG")
assert mixed.log("INFO", "m") == [("a", "INFO: m"), ("b", "INFO: m")]
assert mixed.log("DEBUG", "m") == [("b", "DEBUG: m")]
skipped = LogChain().add("strict", "ERROR", stop=True).add("loose", "DEBUG")
assert skipped.log("INFO", "m") == [("loose", "INFO: m")]
order = LogChain().add("z", "DEBUG").add("a", "DEBUG").add("m", "DEBUG")
assert [n for n, _ in order.log("INFO", "q")] == ["z", "a", "m"]
c = LogChain()
assert c.add("x", "DEBUG") is c
for bad in (("", "INFO"), (5, "INFO"), (None, "INFO"), ("n", "info"), ("n", "TRACE"), ("n", 20), ("n", None), ("x", "INFO")):
    assert raises(ValueError, c.add, *bad), bad
for bad_stop in (1, 0, None, "yes"):
    assert raises(ValueError, c.add, "fresh", "INFO", bad_stop), bad_stop
assert c.log("DEBUG", "still works") == [("x", "DEBUG: still works")]
for bad in (("TRACE", "m"), ("info", "m"), (3, "m"), (None, "m"), ("INFO", 5), ("INFO", None)):
    assert raises(ValueError, c.log, *bad), bad''',
    solution=r'''LEVELS = {"DEBUG": 10, "INFO": 20, "WARN": 30, "ERROR": 40}


class LogChain:
    def __init__(self):
        self._loggers = []

    def add(self, name, threshold, stop=False):
        if type(name) is not str or not name:
            raise ValueError("a name must be a non-empty string")
        if any(existing[0] == name for existing in self._loggers):
            raise ValueError("duplicate name")
        if type(threshold) is not str or threshold not in LEVELS:
            raise ValueError("unknown level")
        if type(stop) is not bool:
            raise ValueError("stop must be a bool")
        self._loggers.append((name, LEVELS[threshold], stop))
        return self

    def log(self, level, message):
        if type(level) is not str or level not in LEVELS:
            raise ValueError("unknown level")
        if type(message) is not str:
            raise ValueError("message must be a string")
        delivered = []
        for name, threshold, stop in self._loggers:
            if LEVELS[level] >= threshold:
                delivered.append((name, level + ": " + message))
                if stop:
                    break
        return delivered''',
    explanation=r'''This is the plain form of the pattern: each handler decides for itself whether the message is its business, and a handler may also decide that nobody after it should see the message. Two separate switches, `handled` and `stop`, are easy to blur; the important line is that **only a logger that handled the message can stop the chain**. A strict `ERROR` logger with `stop=True` must let an `INFO` message fall through to the next link.

Validation sits in `add` and `log` so a typo such as `"info"` fails where it is written instead of silently matching nothing.''',
    hints=[
        r'''Store each logger's threshold as its number from `LEVELS` so you can compare with `>=`.''',
        r'''Only check `stop` inside the branch where the logger handled the message.''',
        r'''Use `type(stop) is bool` so `1` is rejected.''',
    ],
),
]
