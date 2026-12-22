# LLD 36.1 (Logging framework): a per-logger level filter with dotted-name overrides, lazy messages behind a level gate, and a bounded buffer with a drop policy and a dropped counter.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-36-01-logging-framework.py
LECTURE = 'lld/36-logging-framework-and-notification-service/01-logging-framework/README.md'

PROBLEMS = [
P(
    slug='log-level-filter', title='Logging: A Level Filter With Per-Logger Overrides', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Decide whether a record is kept from a default level and overrides on dotted logger names, where the most specific override wins.',
    related=[
        {'slug': 'lld-logger-framework', 'why': 'The whole logging framework this filter belongs to.'},
        {'slug': 'retry-logging-decorators', 'why': 'Logging around calls.'},
    ],
    statement=r'''Write `LevelFilter`, the gate that runs **before** anything is formatted.

Levels, from least to most severe: `"DEBUG"` (10), `"INFO"` (20), `"WARNING"` (30), `"ERROR"` (40). A level argument must be one of these exact strings (`TypeError` if it is not a string, `ValueError` if it is a string that is not a level).

Logger names are dotted paths such as `"app.db.pool"`. A name must be a non-empty string with no empty part (`"a..b"`, `".a"` and `"a."` are invalid): `ValueError` otherwise.

`LevelFilter(default="INFO", overrides=None)`

- `overrides` is an optional dict from logger name to level, applied like `set_level`.
- `set_level(name, level)`: set the threshold for `name` and everything below it. `level=None` removes the override (removing one that does not exist is fine).
- `threshold(name)`: the threshold value (10, 20, 30 or 40) that applies to `name`. An override applies to its own name and to every **dotted descendant** (`"app"` covers `"app.db"` but **not** `"application"` or `"app2"`). When several overrides apply, the **longest** one (the most specific) wins. With none, the default applies.
- `enabled(name, level)`: `True` when the level's value is **at least** the threshold.

**Example**

```python
f = LevelFilter("WARNING", {"app": "INFO", "app.db": "DEBUG"})
f.enabled("app.db.pool", "DEBUG")   # True   (app.db wins)
f.enabled("app.web", "DEBUG")       # False  (app: INFO)
f.enabled("other", "INFO")          # False  (default: WARNING)
```''',
    starter=r'''class LevelFilter:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

f = LevelFilter("WARNING", {"app": "INFO", "app.db": "DEBUG"})
assert f.enabled("app.db.pool", "DEBUG") is True
assert f.enabled("app.web", "DEBUG") is False and f.enabled("app.web", "INFO") is True
assert f.enabled("other", "INFO") is False and f.enabled("other", "WARNING") is True and f.enabled("other", "ERROR") is True
assert f.threshold("app.db") == 10 and f.threshold("app.db.pool.x") == 10 and f.threshold("app") == 20 and f.threshold("app.web.x") == 20 and f.threshold("other") == 30
assert f.threshold("application") == 30 and f.threshold("app2.db") == 30 and f.threshold("app.dbx") == 20 and f.threshold("ap") == 30
g = LevelFilter()
assert g.threshold("any.name") == 20 and g.enabled("x", "DEBUG") is False and g.enabled("x", "INFO") is True and g.enabled("x", "ERROR") is True
h = LevelFilter("ERROR")
assert h.enabled("x", "WARNING") is False and h.enabled("x", "ERROR") is True and h.threshold("x") == 40
d = LevelFilter("DEBUG")
assert d.enabled("x", "DEBUG") is True and d.threshold("x") == 10
s = LevelFilter("INFO")
s.set_level("svc", "ERROR")
assert s.threshold("svc") == 40 and s.threshold("svc.a.b") == 40 and s.enabled("svc.a", "WARNING") is False
s.set_level("svc.a", "DEBUG")
assert s.threshold("svc.a") == 10 and s.threshold("svc.a.b") == 10 and s.threshold("svc.b") == 40
s.set_level("svc.a", None)
assert s.threshold("svc.a") == 40
s.set_level("svc", None)
assert s.threshold("svc") == 20 and s.threshold("svc.a") == 20
s.set_level("never.set", None)
s.set_level("svc", "WARNING")
s.set_level("svc", "DEBUG")
assert s.threshold("svc") == 10
deep = LevelFilter("INFO", {"a": "ERROR", "a.b.c": "DEBUG"})
assert deep.threshold("a.b") == 40 and deep.threshold("a.b.c") == 10 and deep.threshold("a.b.c.d") == 10 and deep.threshold("a.b.d") == 40
order = LevelFilter("INFO", {"x.y": "WARNING", "x": "DEBUG"})
assert order.threshold("x.y.z") == 30 and order.threshold("x.z") == 10
assert LevelFilter("INFO", {"a": "ERROR"}).threshold("a") == 40
t1, t2 = LevelFilter("INFO"), LevelFilter("INFO")
t1.set_level("only", "ERROR")
assert t2.threshold("only") == 20 and t1.threshold("only") == 40
assert raises(TypeError, LevelFilter, 20) and raises(TypeError, LevelFilter, None) and raises(ValueError, LevelFilter, "info") and raises(ValueError, LevelFilter, "TRACE") and raises(ValueError, LevelFilter, "")
assert raises(ValueError, LevelFilter, "INFO", {"a": "loud"}) and raises(TypeError, LevelFilter, "INFO", {"a": 5})
assert raises(ValueError, s.set_level, "", "INFO") and raises(ValueError, s.set_level, "a..b", "INFO") and raises(ValueError, s.set_level, ".a", "INFO") and raises(ValueError, s.set_level, "a.", "INFO") and raises(ValueError, s.set_level, 5, "INFO")
assert raises(ValueError, s.threshold, "") and raises(ValueError, s.threshold, "a..b") and raises(ValueError, s.enabled, "", "INFO")
assert raises(TypeError, s.enabled, "x", 20) and raises(ValueError, s.enabled, "x", "debug") and raises(ValueError, s.set_level, "x", "NOPE")
assert s.threshold("svc") == 10''',
    solution=r'''LEVELS = {"DEBUG": 10, "INFO": 20, "WARNING": 30, "ERROR": 40}


class LevelFilter:
    def __init__(self, default="INFO", overrides=None):
        self._default = self._value(default)
        self._overrides = {}
        for name, level in (overrides or {}).items():
            self.set_level(name, level)

    @staticmethod
    def _value(level):
        if not isinstance(level, str):
            raise TypeError("a level is a string")
        if level not in LEVELS:
            raise ValueError("unknown level " + level)
        return LEVELS[level]

    @staticmethod
    def _check_name(name):
        if not isinstance(name, str) or not name or "" in name.split("."):
            raise ValueError("a logger name is a dotted path with no empty part")

    def set_level(self, name, level):
        self._check_name(name)
        if level is None:
            self._overrides.pop(name, None)
        else:
            self._overrides[name] = self._value(level)

    def threshold(self, name):
        self._check_name(name)
        best = None
        for prefix in self._overrides:
            if name == prefix or name.startswith(prefix + "."):
                if best is None or len(prefix) > len(best):
                    best = prefix
        return self._default if best is None else self._overrides[best]

    def enabled(self, name, level):
        return self._value(level) >= self.threshold(name)''',
    explanation=r'''The filter answers one question, "is this record worth building?", from the logger's **name** alone. That is why it comes first in the pipeline: a dropped line costs one dictionary scan and nothing else, no formatting and no I/O.

Dotted names make overrides inherit, the way every logging library does it. Two details are classic bugs. Matching must be on a **dot boundary** (`name.startswith(prefix + ".")`), otherwise an override for `app` would also silence `application`. And the **longest** matching prefix must win, otherwise the order in which the overrides were added would decide, and the same configuration would behave differently after a reload.''',
    hints=[
        r'''A prefix applies when `name == prefix` or `name.startswith(prefix + ".")`.''',
        r'''Among all prefixes that apply, keep the longest one.''',
        r'''Validate a name by splitting on `"."` and rejecting any empty part.''',
    ],
),
P(
    slug='log-lazy-message-gate', title='Logging: Build the Message Only If the Line Is Kept', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a logger that compares the level first and builds the message only afterwards, so a dropped debug line never runs the expensive function, and a bad message cannot break the caller.',
    related=[
        {'slug': 'lld-logger-framework', 'why': 'The full logger with formatters and appenders.'},
        {'slug': 'retry-logging-decorators', 'why': 'Logging around calls.'},
    ],
    statement=r'''Write `Logger(min_level, sink)` where **the gate comes first**.

- `min_level` is one of `"DEBUG"`, `"INFO"`, `"WARNING"`, `"ERROR"` (increasing severity). A level that is not a string is a `TypeError`; an unknown string is a `ValueError`. `sink` must be callable (`TypeError`); it receives each finished line.
- `enabled(level)`: `True` when `level` is at least `min_level`.
- `log(level, message, *args)`: `level` is checked like above (always, even if the line is dropped). `message` must be a string or a callable that takes no arguments (`TypeError` otherwise).
  - If the level is below `min_level`, return `False` and do **nothing else**: a callable `message` is **not called** and nothing is formatted.
  - Otherwise build the text: call `message()` if it is callable, then if there are `args` apply `text % args`. Convert the final text with `str()`.
  - The line passed to the sink is `LEVEL text` (the level, one space, the text). Return `True`.
  - If building the text raises any exception, do **not** propagate it: the line is `LEVEL <log error: ExceptionName>` (for example `ERROR <log error: ZeroDivisionError>`).
- A message with no `args` is used as is, so `"100%"` is safe.

**Example**

```python
lines = []
log = Logger("INFO", lines.append)
log.log("DEBUG", lambda: expensive())      # False; expensive() never runs
log.log("INFO", "user %s logged in", "ann") # True; sink gets 'INFO user ann logged in'
```''',
    starter=r'''class Logger:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

lines = []
log = Logger("INFO", lines.append)
built = []
def costly():
    built.append(1)
    return "state dump"
assert log.log("DEBUG", costly) is False and built == [] and lines == []
assert log.log("INFO", costly) is True and built == [1] and lines == ["INFO state dump"]
assert log.log("WARNING", "disk %s", "full") is True and lines[-1] == "WARNING disk full"
assert log.log("ERROR", "code %d of %d", 3, 7) is True and lines[-1] == "ERROR code 3 of 7"
assert log.log("INFO", "100%") is True and lines[-1] == "INFO 100%"
assert log.log("INFO", "plain") is True and lines[-1] == "INFO plain"
assert log.log("DEBUG", "never %s", "seen") is False and len(lines) == 5
assert log.enabled("DEBUG") is False and log.enabled("INFO") is True and log.enabled("WARNING") is True and log.enabled("ERROR") is True
assert log.log("INFO", lambda: "n=%d", 5) is True and lines[-1] == "INFO n=5"
assert log.log("INFO", lambda: 42) is True and lines[-1] == "INFO 42"
assert log.log("INFO", lambda: None) is True and lines[-1] == "INFO None"
n = len(lines)
assert log.log("INFO", "%d", "text") is True and lines[-1] == "INFO <log error: TypeError>"
assert log.log("INFO", "%s %s", "one") is True and lines[-1] == "INFO <log error: TypeError>"
assert log.log("ERROR", lambda: 1 / 0) is True and lines[-1] == "ERROR <log error: ZeroDivisionError>"
assert log.log("WARNING", lambda: {}["k"]) is True and lines[-1] == "WARNING <log error: KeyError>"
assert len(lines) == n + 4
low = []
quiet = Logger("DEBUG", low.append)
assert quiet.log("DEBUG", "d") is True and low == ["DEBUG d"] and quiet.enabled("DEBUG") is True
err = []
strict = Logger("ERROR", err.append)
assert strict.log("WARNING", "w") is False and strict.log("ERROR", "e") is True and err == ["ERROR e"] and strict.enabled("WARNING") is False
counted = []
def bomb():
    counted.append("x")
    raise RuntimeError("never")
assert strict.log("INFO", bomb) is False and counted == []
assert raises(ValueError, log.log, "TRACE", "x") and raises(ValueError, log.log, "info", "x") and raises(TypeError, log.log, 20, "x") and raises(ValueError, strict.log, "BAD", "x")
assert raises(ValueError, log.enabled, "nope") and raises(TypeError, log.enabled, None)
assert raises(TypeError, log.log, "INFO", 5) and raises(TypeError, log.log, "INFO", None) and raises(TypeError, strict.log, "DEBUG", 5)
assert raises(ValueError, Logger, "LOUD", print) and raises(TypeError, Logger, 10, print) and raises(TypeError, Logger, "INFO", "not callable") and raises(TypeError, Logger, "INFO", None)
assert len(err) == 1''',
    solution=r'''LEVELS = {"DEBUG": 10, "INFO": 20, "WARNING": 30, "ERROR": 40}


def _value(level):
    if not isinstance(level, str):
        raise TypeError("a level is a string")
    if level not in LEVELS:
        raise ValueError("unknown level " + level)
    return LEVELS[level]


class Logger:
    def __init__(self, min_level, sink):
        self._min = _value(min_level)
        if not callable(sink):
            raise TypeError("sink must be callable")
        self._sink = sink

    def enabled(self, level):
        return _value(level) >= self._min

    def log(self, level, message, *args):
        keep = self.enabled(level)
        if not isinstance(message, str) and not callable(message):
            raise TypeError("message must be a string or a callable")
        if not keep:
            return False
        try:
            text = message() if callable(message) else message
            if args:
                text = text % args
            text = str(text)
        except Exception as err:
            text = "<log error: " + type(err).__name__ + ">"
        self._sink(level + " " + text)
        return True''',
    explanation=r'''Two costs hide in a log call: building the message and delivering it. The gate removes both for a dropped line, and the order of the checks is the whole lesson: **compare the level first**, and only then call the function that builds the text. Passing a callable (or format arguments) instead of a ready string is what makes that possible; `log("DEBUG", "state: " + dump())` has already paid for `dump()` before the logger can say no.

The last rule protects the caller. Logging is a side channel, so a bug in a message (`"%d" % "text"`, a division by zero inside the lambda) must never turn a working request into a failing one. The logger records the problem as a line and carries on.''',
    hints=[
        r'''Look up the level value first, and return `False` before touching `message`.''',
        r'''Put the whole text-building step in one `try/except Exception`.''',
        r'''Only apply `text % args` when `args` is not empty, so a lone `%` is safe.''',
    ],
),
P(
    slug='log-bounded-buffer', title='Logging: A Bounded Buffer That Counts What It Drops', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Put a fixed-size queue between the caller and a slow sink, with a policy for what to drop when it is full and a counter so the loss is visible.',
    related=[
        {'slug': 'lld-logger-framework', 'why': 'The logger that uses such a queue.'},
        {'slug': 'lru-cache', 'why': 'Another fixed-size structure that evicts.'},
    ],
    statement=r'''When the sink is slow, the queue in front of it must be **bounded** and must **never block** the caller. Write `BoundedLogBuffer(capacity, policy="drop_new")`.

- `capacity` must be an `int` that is not a `bool` (`TypeError`) and at least 1 (`ValueError`). `policy` is `"drop_new"` or `"drop_oldest"` (`ValueError` otherwise).
- `offer(line)`: `line` must be a string (`TypeError`). If there is room, store it and return `True`. If the buffer is full, count one dropped line and then:
  - `"drop_new"`: refuse the new line and return `False`;
  - `"drop_oldest"`: discard the oldest stored line, store the new one and return `True`.
- `dropped`: the number of lines dropped so far (a plain attribute, starting at 0).
- `drain(n=None)`: remove and return up to `n` lines **oldest first** (all of them when `n` is `None`). `n` must be an `int` of at least 0 (and not a `bool`), else `TypeError` / `ValueError`.
- `len(buffer)`: the number of stored lines.

**Example**

```python
b = BoundedLogBuffer(2, "drop_oldest")
for line in ("a", "b", "c"):
    b.offer(line)
b.drain(), b.dropped          # (['b', 'c'], 1)
```''',
    starter=r'''class BoundedLogBuffer:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

b = BoundedLogBuffer(2)
assert len(b) == 0 and b.dropped == 0 and b.drain() == []
assert b.offer("a") is True and b.offer("b") is True and len(b) == 2 and b.dropped == 0
assert b.offer("c") is False and b.dropped == 1 and len(b) == 2
assert b.offer("d") is False and b.dropped == 2
assert b.drain() == ["a", "b"] and len(b) == 0 and b.dropped == 2
assert b.offer("e") is True and b.drain() == ["e"]
o = BoundedLogBuffer(2, "drop_oldest")
assert o.offer("a") is True and o.offer("b") is True and o.dropped == 0
assert o.offer("c") is True and o.dropped == 1 and len(o) == 2
assert o.offer("d") is True and o.dropped == 2
assert o.drain() == ["c", "d"] and o.dropped == 2 and len(o) == 0
one = BoundedLogBuffer(1, "drop_oldest")
one.offer("x")
one.offer("y")
assert one.drain() == ["y"] and one.dropped == 1
keep = BoundedLogBuffer(1)
keep.offer("x")
keep.offer("y")
assert keep.drain() == ["x"] and keep.dropped == 1
p = BoundedLogBuffer(5)
for i in range(5):
    p.offer("l" + str(i))
assert p.drain(2) == ["l0", "l1"] and len(p) == 3
assert p.drain(0) == [] and len(p) == 3
assert p.offer("l5") is True and p.offer("l6") is True and p.offer("l7") is False and p.dropped == 1
assert p.drain(10) == ["l2", "l3", "l4", "l5", "l6"] and len(p) == 0
assert p.drain(3) == [] and p.drain() == []
q = BoundedLogBuffer(3, "drop_oldest")
for i in range(10):
    q.offer(str(i))
assert q.dropped == 7 and q.drain(2) == ["7", "8"]
assert q.offer("a") is True and q.offer("b") is True and q.dropped == 7 and q.drain() == ["9", "a", "b"]
e = BoundedLogBuffer(2)
assert e.offer("") is True and e.drain() == [""]
x, y = BoundedLogBuffer(1), BoundedLogBuffer(1)
x.offer("only")
x.offer("more")
assert y.dropped == 0 and len(y) == 0 and x.dropped == 1
assert raises(TypeError, BoundedLogBuffer, "3") and raises(TypeError, BoundedLogBuffer, True) and raises(TypeError, BoundedLogBuffer, 2.0) and raises(TypeError, BoundedLogBuffer, None)
assert raises(ValueError, BoundedLogBuffer, 0) and raises(ValueError, BoundedLogBuffer, -1)
assert raises(ValueError, BoundedLogBuffer, 2, "block") and raises(ValueError, BoundedLogBuffer, 2, "") and raises(ValueError, BoundedLogBuffer, 2, None)
assert raises(TypeError, b.offer, 5) and raises(TypeError, b.offer, None) and raises(TypeError, b.offer, b"x") and len(b) == 0 and b.dropped == 2
assert raises(ValueError, p.drain, -1) and raises(TypeError, p.drain, "1") and raises(TypeError, p.drain, True) and raises(TypeError, p.drain, 1.5)''',
    solution=r'''class BoundedLogBuffer:
    def __init__(self, capacity, policy="drop_new"):
        if type(capacity) is not int:
            raise TypeError("capacity must be an int")
        if capacity < 1:
            raise ValueError("capacity must be at least 1")
        if policy not in ("drop_new", "drop_oldest"):
            raise ValueError("unknown policy")
        self._capacity = capacity
        self._policy = policy
        self._lines = []
        self.dropped = 0

    def offer(self, line):
        if not isinstance(line, str):
            raise TypeError("a line is a string")
        if len(self._lines) >= self._capacity:
            self.dropped += 1
            if self._policy == "drop_new":
                return False
            del self._lines[0]
        self._lines.append(line)
        return True

    def drain(self, n=None):
        if n is None:
            count = len(self._lines)
        else:
            if type(n) is not int:
                raise TypeError("n must be an int")
            if n < 0:
                raise ValueError("n cannot be negative")
            count = n
        taken = self._lines[:count]
        del self._lines[:count]
        return taken

    def __len__(self):
        return len(self._lines)''',
    explanation=r'''A queue with no limit turns a slow disk into an out-of-memory crash, and a `put` that waits turns a slow disk into a slow request. The bounded buffer chooses the third option on purpose: **bounded, never blocking, and loud about loss**. When it is full something must give, and the policy says what: `drop_new` keeps the oldest evidence (good for finding the start of an incident), `drop_oldest` keeps the freshest (good for a live view).

The `dropped` counter is what makes this honest. A log line that vanishes without a trace is a bug that looks like silence; a counter you can graph shows exactly when the sink fell behind and by how much.''',
    hints=[
        r'''Count the drop before you decide what to do with the new line.''',
        r'''For `drop_oldest`, delete the first stored line, then append the new one.''',
        r'''`drain` takes the first `count` lines and removes them in one step.''',
    ],
),
]
