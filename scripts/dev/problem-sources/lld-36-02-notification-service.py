# LLD 36.2 (Notification service): a retry runner that tells transient from permanent errors, an idempotent sender that records its key only after success, and the preference filter with quiet hours.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-36-02-notification-service.py
LECTURE = 'lld/36-logging-framework-and-notification-service/02-notification-service/README.md'

PROBLEMS = [
P(
    slug='notify-retry-runner', title='Notifications: Retry Only What Can Succeed Later', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Run a send with a list of waits between attempts: retry a transient failure, stop at once on a permanent one, and give up with an error that says how many tries were made.',
    related=[
        {'slug': 'backoff-schedule', 'why': 'How the waits themselves are computed.'},
        {'slug': 'lld-testable-retry-client', 'why': 'A retry client with an injected sleep.'},
    ],
    statement=r'''A provider that is briefly down deserves another try; a provider that says "this address does not exist" does not. Write the runner and the three error types.

Define `TransientError(Exception)`, `PermanentError(Exception)` and `GaveUp(Exception)`. A `GaveUp` has an attribute `attempts` (how many times `send` was called).

`send_with_retry(send, delays, sleep)`

- `send` and `sleep` are callables (`TypeError`); `delays` is a list or tuple (`TypeError`) of numbers (`int` or `float`, not `bool`) that are not negative (`ValueError`).
- Call `send()`. If it returns, return the pair `(result, attempts)`.
- `delays[0]` is the wait after the first failure, `delays[1]` after the second, and so on, so there are at most `len(delays) + 1` attempts. After a `TransientError` that is **not** the last allowed attempt, call `sleep(delay)` and try again. After a transient failure on the last attempt, raise `GaveUp` (with `attempts` set), chained from the transient error (`raise ... from err`).
- A `PermanentError`, or any other exception, is **not retried**: it propagates at once and `sleep` is not called.''',
    starter=r'''class TransientError(Exception):
    pass


class PermanentError(Exception):
    pass


class GaveUp(Exception):
    pass


def send_with_retry(send, delays, sleep):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def flaky(failures, result="sent", error=TransientError):
    state = {"calls": 0}
    def send():
        state["calls"] += 1
        if state["calls"] <= failures:
            raise error("fail " + str(state["calls"]))
        return result
    send.state = state
    return send

naps = []
assert send_with_retry(flaky(0), [1, 2, 4], naps.append) == ("sent", 1) and naps == []
s = flaky(2)
assert send_with_retry(s, [1, 2, 4], naps.append) == ("sent", 3) and naps == [1, 2] and s.state["calls"] == 3
naps = []
s = flaky(3)
assert send_with_retry(s, [1, 2, 4], naps.append) == ("sent", 4) and naps == [1, 2, 4]
naps = []
s = flaky(4)
try:
    send_with_retry(s, [1, 2, 4], naps.append)
    assert False
except GaveUp as err:
    assert err.attempts == 4 and isinstance(err.__cause__, TransientError) and str(err.__cause__) == "fail 4"
assert naps == [1, 2, 4] and s.state["calls"] == 4
naps = []
s = flaky(1)
try:
    send_with_retry(s, [], naps.append)
    assert False
except GaveUp as err:
    assert err.attempts == 1
assert naps == [] and s.state["calls"] == 1
assert send_with_retry(flaky(0), [], naps.append) == ("sent", 1)
naps = []
p = flaky(5, error=PermanentError)
assert raises(PermanentError, send_with_retry, p, [1, 2], naps.append) and p.state["calls"] == 1 and naps == []
naps = []
late = {"n": 0}
def transient_then_permanent():
    late["n"] += 1
    if late["n"] == 1:
        raise TransientError("blip")
    raise PermanentError("bad address")
assert raises(PermanentError, send_with_retry, transient_then_permanent, [1, 2, 3], naps.append) and late["n"] == 2 and naps == [1]
naps = []
o = flaky(2, error=KeyError)
assert raises(KeyError, send_with_retry, o, [1, 2], naps.append) and o.state["calls"] == 1 and naps == []
assert not issubclass(PermanentError, TransientError) and not issubclass(TransientError, PermanentError) and issubclass(GaveUp, Exception)
naps = []
assert send_with_retry(flaky(1), (0.5, 1.5), naps.append) == ("sent", 2) and naps == [0.5]
naps = []
assert send_with_retry(flaky(1, result=None), [0], naps.append) == (None, 2) and naps == [0]
assert raises(TypeError, send_with_retry, "x", [1], print) and raises(TypeError, send_with_retry, flaky(0), [1], None) and raises(TypeError, send_with_retry, flaky(0), "12", print) and raises(TypeError, send_with_retry, flaky(0), None, print) and raises(TypeError, send_with_retry, flaky(0), {1}, print)
assert raises(ValueError, send_with_retry, flaky(0), [-1], print) and raises(ValueError, send_with_retry, flaky(0), [1, "2"], print) and raises(ValueError, send_with_retry, flaky(0), [True], print) and raises(ValueError, send_with_retry, flaky(0), [None], print)
chk = flaky(0)
raises(ValueError, send_with_retry, chk, [-1], print)
assert chk.state["calls"] == 0''',
    solution=r'''class TransientError(Exception):
    pass


class PermanentError(Exception):
    pass


class GaveUp(Exception):
    def __init__(self, attempts):
        super().__init__("gave up after " + str(attempts) + " attempts")
        self.attempts = attempts


def send_with_retry(send, delays, sleep):
    if not callable(send) or not callable(sleep):
        raise TypeError("send and sleep must be callable")
    if not isinstance(delays, (list, tuple)):
        raise TypeError("delays must be a list or a tuple")
    for delay in delays:
        if type(delay) not in (int, float) or delay < 0:
            raise ValueError("a delay is a number that is not negative")
    attempts = 0
    while True:
        attempts += 1
        try:
            return send(), attempts
        except TransientError as err:
            if attempts > len(delays):
                raise GaveUp(attempts) from err
            sleep(delays[attempts - 1])''',
    explanation=r'''Retrying is only safe when the failure can go away by itself. A timeout or a `503` may succeed on the next try; "unknown recipient" never will, and retrying it only delays the answer and wastes the provider's quota. Splitting the errors into **transient** and **permanent** types is the design decision: the runner retries one and lets the other, and any bug-shaped exception, pass straight through.

The waits are data (`delays`), not logic, and `sleep` is injected, so the whole schedule is tested in microseconds with a list instead of a clock. `GaveUp` carries the attempt count and chains the last transient error, so the person reading the log sees both how hard it tried and what finally failed.''',
    hints=[
        r'''Catch only `TransientError`; do not write a bare `except`.''',
        r'''Count attempts from 1; the wait after attempt `k` is `delays[k - 1]`, and there is no wait after the last one.''',
        r'''Use `raise GaveUp(attempts) from err` so the cause is chained.''',
    ],
),
P(
    slug='notify-idempotent-sender', title='Notifications: The Second Request With the Same Key Sends Nothing', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Wrap a send function so a repeated idempotency key returns the first result without sending again, and so a failed send leaves the key free to retry.',
    related=[
        {'slug': 'notification-dispatcher', 'why': 'The dispatcher this sender would sit behind.'},
        {'slug': 'lld-testable-retry-client', 'why': 'Retries are what make idempotency necessary.'},
    ],
    statement=r'''A client may send the same request twice (a retry after a timeout). With an **idempotency key**, the second one must not reach the user again. Write `IdempotentSender(send)`.

- `send` is a callable (`TypeError`).
- `send_once(key, *args)`: `key` is a non-empty string (`ValueError`).
  - If `key` was already **completed**, return the result of the first send and do **not** call `send` again.
  - Otherwise call `send(*args)`, remember its result under `key` **only after it returned**, and return it.
  - If `send` raises, the exception propagates and `key` is **not** remembered, so a later call with the same key tries again.
- `seen(key)`: whether the key has completed.
- `forget(key)`: forget a key (forgetting an unknown key is fine).
- `len(sender)`: the number of completed keys.

A `send` that returns `None` still counts as completed.

**Example**

```python
sender = IdempotentSender(lambda to: "sent to " + to)
sender.send_once("k1", "ann")    # 'sent to ann'
sender.send_once("k1", "bob")    # 'sent to ann'   (no second send)
```''',
    starter=r'''class IdempotentSender:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

calls = []
def send(to, text="hi"):
    calls.append((to, text))
    return "sent:" + to
s = IdempotentSender(send)
assert len(s) == 0 and s.seen("k1") is False
assert s.send_once("k1", "ann") == "sent:ann" and calls == [("ann", "hi")] and s.seen("k1") is True and len(s) == 1
assert s.send_once("k1", "ann") == "sent:ann" and calls == [("ann", "hi")] and len(s) == 1
assert s.send_once("k1", "bob") == "sent:ann" and calls == [("ann", "hi")]
assert s.send_once("k2", "bob", "yo") == "sent:bob" and calls[-1] == ("bob", "yo") and len(s) == 2
assert s.send_once("k2", "bob", "yo") == "sent:bob" and len(calls) == 2
assert s.seen("k1") and s.seen("k2") and not s.seen("k3") and not s.seen("K1")
state = {"fail": True, "n": 0}
def flaky(to):
    state["n"] += 1
    if state["fail"]:
        raise ConnectionError("down")
    return "ok:" + to
f = IdempotentSender(flaky)
assert raises(ConnectionError, f.send_once, "k", "ann") and f.seen("k") is False and len(f) == 0 and state["n"] == 1
assert raises(ConnectionError, f.send_once, "k", "ann") and state["n"] == 2
state["fail"] = False
assert f.send_once("k", "ann") == "ok:ann" and state["n"] == 3 and f.seen("k") is True
assert f.send_once("k", "ann") == "ok:ann" and state["n"] == 3
seen_inside = []
def spy(to):
    seen_inside.append(spy_sender.seen("k"))
    return 1
spy_sender = IdempotentSender(spy)
spy_sender.send_once("k", "x")
assert seen_inside == [False] and spy_sender.seen("k") is True
nones = []
def returns_none():
    nones.append(1)
    return None
n = IdempotentSender(returns_none)
assert n.send_once("a") is None and n.send_once("a") is None and nones == [1] and n.seen("a") is True and len(n) == 1
zeros = []
def returns_zero():
    zeros.append(1)
    return 0
z = IdempotentSender(returns_zero)
assert z.send_once("a") == 0 and z.send_once("a") == 0 and zeros == [1]
s.forget("k1")
assert s.seen("k1") is False and len(s) == 1
assert s.send_once("k1", "cy") == "sent:cy" and calls[-1] == ("cy", "hi")
s.forget("never")
assert len(s) == 2
a, b = IdempotentSender(send), IdempotentSender(send)
a.send_once("same", "x")
assert b.seen("same") is False and len(b) == 0
assert raises(ValueError, s.send_once, "", "x") and raises(ValueError, s.send_once, None, "x") and raises(ValueError, s.send_once, 5, "x") and raises(ValueError, s.send_once, b"k", "x")
assert raises(TypeError, IdempotentSender, "send") and raises(TypeError, IdempotentSender, None)
assert len(calls) == 4''',
    solution=r'''class IdempotentSender:
    def __init__(self, send):
        if not callable(send):
            raise TypeError("send must be callable")
        self._send = send
        self._done = {}

    def send_once(self, key, *args):
        if not isinstance(key, str) or not key:
            raise ValueError("key must be a non-empty string")
        if key in self._done:
            return self._done[key]
        result = self._send(*args)
        self._done[key] = result
        return result

    def seen(self, key):
        return key in self._done

    def forget(self, key):
        self._done.pop(key, None)

    def __len__(self):
        return len(self._done)''',
    explanation=r'''The key is recorded **after** the send returns, never before. If it were written first and the send then failed, the client's retry would be told "already done" and the user would never get the message. If it were never written, a retried request would deliver twice. Recording after success gives the useful middle: at most one delivery per key, and a failed attempt leaves the key free.

Look-ups use `key in self._done`, not `self._done.get(key)`, because a send may legitimately return `None` or `0`; treating a falsy result as "not done" would resend. (A real service also has to worry about two requests with the same key in flight at once, which needs a lock or an atomic "claim" in the store; this exercise is the single-caller core.)''',
    hints=[
        r'''Check `key in self._done` first and return the stored result without calling `send`.''',
        r'''Store the result only after `self._send(*args)` returned.''',
        r'''Use `in`, not `get`, so a result of `None` still counts as done.''',
    ],
),
P(
    slug='notify-preference-filter', title='Notifications: Preferences, Opt-Outs and Quiet Hours', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Decide whether a notification may be sent: transactional messages always go, marketing needs an opt-in, and everything else respects channels and quiet hours that can wrap past midnight.',
    related=[
        {'slug': 'notification-dispatcher', 'why': 'What happens after the filter says yes.'},
        {'slug': 'lld-notification-factory', 'why': 'Choosing the channel implementation.'},
    ],
    statement=r'''A marketing opt-out must never block a one-time password. Write `should_send(prefs, notification, now_minute)`.

- `prefs` is a dict (`TypeError` otherwise) with optional keys:
  - `"channels"`: a collection of enabled channel names (default: none enabled);
  - `"marketing"`: `True` when the user opted in to marketing (default `False`);
  - `"quiet"`: `None` (no quiet hours) or a pair `(start, end)` of minutes since midnight, each an `int` from 0 to 1439 (`ValueError` otherwise). The quiet period is `start <= now < end`; if `start > end` it wraps past midnight (`now >= start` or `now < end`); if `start == end` it is empty.
- `notification` is a dict with `"category"` (`"transactional"`, `"marketing"` or `"social"`) and `"channel"` (a non-empty string); a missing key or a wrong value raises `ValueError`.
- `now_minute` is an `int` from 0 to 1439 (`ValueError` otherwise; a `bool` is not accepted).

Rules, in this order:

1. `transactional`: always `True`, whatever the preferences say.
2. `marketing` needs `prefs["marketing"]` to be true, otherwise `False`.
3. For `marketing` and `social`: the channel must be in `prefs["channels"]`, and `now_minute` must **not** be inside the quiet period.

Return `True` or `False`.''',
    starter=r'''def should_send(prefs, notification, now_minute):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def note(category, channel="email"):
    return {"category": category, "channel": channel}

assert should_send({}, note("transactional"), 600) is True
assert should_send({"marketing": False, "channels": [], "quiet": (0, 1439)}, note("transactional", "sms"), 5) is True
assert should_send({"channels": ["email"], "marketing": False}, note("marketing"), 600) is False
assert should_send({"channels": ["email"], "marketing": True}, note("marketing"), 600) is True
assert should_send({"channels": ["sms"], "marketing": True}, note("marketing"), 600) is False
assert should_send({"marketing": True}, note("marketing"), 600) is False
assert should_send({"channels": {"email", "push"}, "marketing": True}, note("marketing", "push"), 0) is True
assert should_send({"channels": ["email"]}, note("marketing"), 600) is False
assert should_send({"channels": ["email"]}, note("social"), 600) is True
assert should_send({"channels": ["email"]}, note("social", "push"), 600) is False
assert should_send({}, note("social"), 600) is False
assert should_send({"channels": ["email"], "marketing": False}, note("social"), 600) is True
day = {"channels": ["email"], "marketing": True, "quiet": (540, 1020)}
assert should_send(day, note("marketing"), 539) is True and should_send(day, note("marketing"), 540) is False and should_send(day, note("marketing"), 1019) is False and should_send(day, note("marketing"), 1020) is True
assert should_send(day, note("social"), 700) is False and should_send(day, note("social"), 100) is True
assert should_send(day, note("transactional"), 700) is True
night = {"channels": ["email"], "marketing": True, "quiet": (1320, 360)}
assert should_send(night, note("marketing"), 1319) is True and should_send(night, note("marketing"), 1320) is False
assert should_send(night, note("marketing"), 1439) is False and should_send(night, note("marketing"), 0) is False and should_send(night, note("marketing"), 359) is False
assert should_send(night, note("marketing"), 360) is True and should_send(night, note("marketing"), 720) is True
assert should_send(night, note("social"), 30) is False and should_send(night, note("transactional"), 30) is True
empty = {"channels": ["email"], "marketing": True, "quiet": (600, 600)}
assert should_send(empty, note("marketing"), 600) is True and should_send(empty, note("marketing"), 599) is True
assert should_send({"channels": ["email"], "marketing": True, "quiet": None}, note("marketing"), 0) is True
assert should_send({"channels": ["email"], "marketing": True, "quiet": (0, 60)}, note("marketing"), 0) is False
assert should_send({"channels": ["email"], "marketing": True, "quiet": (0, 60)}, note("marketing"), 60) is True
assert should_send({"channels": ["email"], "marketing": True, "quiet": (1380, 1439)}, note("marketing"), 1438) is False
assert should_send({"channels": ["email"], "marketing": True, "quiet": (1380, 1439)}, note("marketing"), 1439) is True
assert should_send({"channels": ["email"], "marketing": 1}, note("marketing"), 600) is True
assert should_send({"channels": ("email",), "marketing": True}, note("marketing"), 600) is True
p = {"channels": ["email"], "marketing": True, "quiet": (100, 200)}
should_send(p, note("marketing"), 150)
assert p == {"channels": ["email"], "marketing": True, "quiet": (100, 200)}
assert raises(TypeError, should_send, [], note("marketing"), 0) and raises(TypeError, should_send, None, note("marketing"), 0)
assert raises(ValueError, should_send, {}, "marketing", 0) and raises(ValueError, should_send, {}, None, 0) and raises(ValueError, should_send, {}, {"channel": "email"}, 0) and raises(ValueError, should_send, {}, {"category": "marketing"}, 0)
assert raises(ValueError, should_send, {}, note("spam"), 0) and raises(ValueError, should_send, {}, note("marketing", ""), 0) and raises(ValueError, should_send, {}, note("marketing", 5), 0)
assert raises(ValueError, should_send, {}, note("transactional"), -1) and raises(ValueError, should_send, {}, note("transactional"), 1440) and raises(ValueError, should_send, {}, note("transactional"), True) and raises(ValueError, should_send, {}, note("transactional"), "600") and raises(ValueError, should_send, {}, note("transactional"), 1.5)
assert raises(ValueError, should_send, {"quiet": (0, 1440)}, note("social"), 0) and raises(ValueError, should_send, {"quiet": (-1, 5)}, note("social"), 0) and raises(ValueError, should_send, {"quiet": (1,)}, note("social"), 0) and raises(ValueError, should_send, {"quiet": "ab"}, note("social"), 0) and raises(ValueError, should_send, {"quiet": (True, 5)}, note("social"), 0) and raises(ValueError, should_send, {"quiet": (1.0, 5)}, note("social"), 0)
assert raises(ValueError, should_send, {"quiet": (5, 6, 7)}, note("transactional"), 0)''',
    solution=r'''def should_send(prefs, notification, now_minute):
    if not isinstance(prefs, dict):
        raise TypeError("prefs must be a dict")
    if not isinstance(notification, dict):
        raise ValueError("notification must be a dict")
    category = notification.get("category")
    channel = notification.get("channel")
    if category not in ("transactional", "marketing", "social"):
        raise ValueError("unknown category")
    if not isinstance(channel, str) or not channel:
        raise ValueError("channel must be a non-empty string")
    if type(now_minute) is not int or not 0 <= now_minute <= 1439:
        raise ValueError("now_minute must be an int from 0 to 1439")
    quiet = prefs.get("quiet")
    if quiet is not None:
        if not isinstance(quiet, (tuple, list)) or len(quiet) != 2:
            raise ValueError("quiet must be a (start, end) pair")
        for edge in quiet:
            if type(edge) is not int or not 0 <= edge <= 1439:
                raise ValueError("a quiet edge is an int from 0 to 1439")
    if category == "transactional":
        return True
    if category == "marketing" and not prefs.get("marketing", False):
        return False
    if channel not in prefs.get("channels", ()):
        return False
    if quiet is not None:
        start, end = quiet
        if start < end and start <= now_minute < end:
            return False
        if start > end and (now_minute >= start or now_minute < end):
            return False
    return True''',
    explanation=r'''The order of the rules is the design. A transactional message (a one-time password, a receipt) is the reason the user is on the service right now, so it is decided **first** and nothing the user said about newsletters can block it. Only then do the optional categories meet their gates: marketing needs an explicit opt-in, and both marketing and social messages respect the enabled channels and the quiet period.

Quiet hours are where this goes wrong in practice. `22:00` to `06:00` is `start > end`, so "inside" is `now >= start or now < end`, not `start <= now < end`; written the obvious way, a night-time window is never quiet at all. The end is exclusive, so a message at exactly `06:00` goes out, and `start == end` is an empty window rather than "all day". Validating the quiet pair even for a transactional message makes a corrupt preference fail loudly instead of surfacing later at 2 a.m.''',
    hints=[
        r'''Validate everything first, then decide: the transactional rule comes before the channel and quiet checks.''',
        r'''For a window that wraps midnight (`start > end`), "inside" is `now >= start or now < end`.''',
        r'''Use `prefs.get("channels", ())` and `prefs.get("marketing", False)` so missing keys have safe defaults.''',
    ],
),
]
