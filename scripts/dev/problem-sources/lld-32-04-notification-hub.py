# LLD 32.4 (Notification Hub): a fallback chain with retries, a hub that honours user preferences, and a delivery log with per-channel statistics.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-32-04-notification-hub.py
LECTURE = 'lld/32-oop-pillar-4-polymorphism/04-practice-notification-hub-and-interview/README.md'

PROBLEMS = [
P(
    slug='polymorphism-hub-fallback-chain', title='Notification Hub: Try the Next Channel When One Fails', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a chain that sends through the first channel that works, retries a flaky channel a set number of times, and reports every failure it saw.',
    related=[
        {'slug': 'notification-dispatcher', 'why': 'Send through every channel instead of the first that works.'},
        {'slug': 'proxy-retrying-client', 'why': 'Another place where retries live.'},
    ],
    statement=r'''Every channel is an object with a `name` (non-empty string) and a `send(user, text)` method. Write `FallbackChain(channels, retries=0)`.

- `channels`: an iterable, tried **in order**. It must not be empty (`ValueError`); each channel needs a non-empty string `name` and a callable `send` (else `TypeError`); two channels with the same name raise `ValueError`.
- `retries`: an `int` (not `bool`) of at least 0, else `ValueError`. Each channel is tried up to `1 + retries` times before the chain moves to the next one.
- `deliver(user, text)` calls `send(user, text)` and stops at the first call that does not raise (whatever it returns). It returns a dict:
  - `"channel"`: the name of the channel that worked, or `None` if every attempt failed;
  - `"attempts"`: the total number of `send` calls made, across all channels;
  - `"errors"`: a list of `(channel name, "<ErrorTypeName>: <message>")` for every failed call, in order.
- The chain never raises because a channel failed.

**Examples**

```python
FallbackChain([SmsDown(), Email()]).deliver("ann", "hi")
# {'channel': 'email', 'attempts': 2, 'errors': [('sms', 'ConnectionError: down')]}
```''',
    starter=r'''class FallbackChain:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Stub:
    def __init__(self, name, fail_times=0, error=None):
        self.name, self.fail_times, self.error, self.calls = name, fail_times, error or ConnectionError("down"), []
    def send(self, user, text):
        self.calls.append((user, text))
        if len(self.calls) <= self.fail_times:
            raise self.error
        return "sent by " + self.name

sms, email, push = Stub("sms", fail_times=99), Stub("email"), Stub("push")
chain = FallbackChain([sms, email, push])
assert chain.deliver("ann", "hi") == {"channel": "email", "attempts": 2, "errors": [("sms", "ConnectionError: down")]}
assert sms.calls == [("ann", "hi")] and email.calls == [("ann", "hi")] and push.calls == []
ok = Stub("a")
assert FallbackChain([ok]).deliver("u", "t") == {"channel": "a", "attempts": 1, "errors": []}
assert FallbackChain([Stub("a", 1), Stub("b", 1)]).deliver("u", "t") == {"channel": None, "attempts": 2, "errors": [("a", "ConnectionError: down"), ("b", "ConnectionError: down")]}
flaky = Stub("flaky", fail_times=2)
backup = Stub("backup")
r = FallbackChain([flaky, backup], retries=2).deliver("u", "t")
assert r == {"channel": "flaky", "attempts": 3, "errors": [("flaky", "ConnectionError: down"), ("flaky", "ConnectionError: down")]} and backup.calls == []
flaky, backup = Stub("flaky", fail_times=3), Stub("backup")
r = FallbackChain([flaky, backup], retries=2).deliver("u", "t")
assert r["channel"] == "backup" and r["attempts"] == 4 and len(r["errors"]) == 3 and len(flaky.calls) == 3 and len(backup.calls) == 1
dead = FallbackChain([Stub("x", 99), Stub("y", 99)], retries=1).deliver("u", "t")
assert dead == {"channel": None, "attempts": 4, "errors": [("x", "ConnectionError: down")] * 2 + [("y", "ConnectionError: down")] * 2}
mixed = FallbackChain([Stub("t", 1, TimeoutError("slow")), Stub("v", 1, ValueError("bad")), Stub("ok")]).deliver("u", "t")
assert mixed["errors"] == [("t", "TimeoutError: slow"), ("v", "ValueError: bad")] and mixed["channel"] == "ok" and mixed["attempts"] == 3
class Quiet:
    name = "quiet"
    def send(self, user, text):
        return None
assert FallbackChain([Quiet(), Stub("never")]).deliver("u", "t") == {"channel": "quiet", "attempts": 1, "errors": []}
class Falsy:
    name = "falsy"
    def send(self, user, text):
        return False
assert FallbackChain([Falsy()]).deliver("u", "t")["channel"] == "falsy"
gen = FallbackChain(Stub(n) for n in ("g1", "g2"))
assert gen.deliver("u", "t")["channel"] == "g1" and gen.deliver("u", "t")["channel"] == "g1"
one = FallbackChain([Stub("a", 1)], retries=0)
assert one.deliver("u", "t")["channel"] is None and one.deliver("u", "t")["channel"] == "a"
class NoName:
    def send(self, user, text): ...
class NoSend:
    name = "nosend"
class BadSend:
    name = "badsend"
    send = 5
assert raises(ValueError, FallbackChain, []) and raises(ValueError, FallbackChain, ())
assert raises(TypeError, FallbackChain, [NoName()]) and raises(TypeError, FallbackChain, [NoSend()]) and raises(TypeError, FallbackChain, [BadSend()])
assert raises(TypeError, FallbackChain, [Stub("")]) and raises(TypeError, FallbackChain, [Stub(5)]) and raises(TypeError, FallbackChain, [Stub(None)])
assert raises(ValueError, FallbackChain, [Stub("dup"), Stub("dup")])
for bad in (-1, 1.5, True, "1", None):
    assert raises(ValueError, FallbackChain, [Stub("a")], bad), bad
assert FallbackChain([Stub("a")], retries=0).deliver("u", "t")["attempts"] == 1
assert raises(TypeError, FallbackChain, 5) and raises(TypeError, FallbackChain, None)''',
    solution=r'''class FallbackChain:
    def __init__(self, channels, retries=0):
        channels = list(channels)
        if not channels:
            raise ValueError("a chain needs at least one channel")
        names = set()
        for channel in channels:
            name = getattr(channel, "name", None)
            if type(name) is not str or not name or not callable(getattr(channel, "send", None)):
                raise TypeError("a channel needs a name and a send method")
            if name in names:
                raise ValueError(f"duplicate channel name: {name}")
            names.add(name)
        if type(retries) is not int or retries < 0:
            raise ValueError("retries must be an int of at least 0")
        self._channels = channels
        self._retries = retries

    def deliver(self, user, text):
        errors, attempts = [], 0
        for channel in self._channels:
            for _ in range(self._retries + 1):
                attempts += 1
                try:
                    channel.send(user, text)
                except Exception as error:
                    errors.append((channel.name, f"{type(error).__name__}: {error}"))
                else:
                    return {"channel": channel.name, "attempts": attempts, "errors": errors}
        return {"channel": None, "attempts": attempts, "errors": errors}''',
    explanation=r'''The chain only needs the **contract** (`name` and `send`), so a channel written next year works without a change here. The two loops carry the whole policy: the inner loop is the retry, the outer loop is the fallback, and `attempts` counts every call so the caller can see what the delivery cost.

Two decisions are worth stating. Success means `send` did not raise, whatever it returned (a channel that returns `None` or `False` still delivered). And the chain returns a result instead of raising when everything fails, so the caller chooses what a total failure means: queue it, alert, or give up.''',
    hints=[
        r'''Use `list(channels)` first so a generator can be checked and then used.''',
        r'''Two loops: one over channels and, inside it, one over `range(1 + retries)`.''',
        r'''Use `try/except/else`: return from the `else`, record the error in the `except`.''',
    ],
),
P(
    slug='polymorphism-hub-user-preferences', title='Notification Hub: Respect Each User\'s Channel Preferences', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a hub that sends only through the channels a user enabled, honours a mute switch, and reports what was sent, skipped and failed.',
    related=[
        {'slug': 'notification-dispatcher', 'why': 'The hub without preferences.'},
        {'slug': 'sender-registry', 'why': 'Looking channels up by name.'},
    ],
    statement=r'''Channels are objects with a `name` and a `send(user, text)` method. Write `PreferenceHub(channels)`.

- `channels`: an iterable (may be empty). Each needs a non-empty string `name` and a callable `send` (else `TypeError`); a repeated name raises `ValueError`. The registration order is the sending order.
- `set_prefs(user, enabled=None, muted=False)`: `user` a non-empty string (`ValueError`). `enabled` is `None` (all channels) or an iterable of channel names; a name that is not registered raises `ValueError("unknown channel: <name>")`, and nothing is stored. `muted` must be a `bool` (`TypeError`). A call **replaces** the user's earlier preferences completely.
- `notify(user, text)`: `user` and `text` must be non-empty strings (`ValueError`). A user with no preferences has everything enabled and is not muted. For each channel in registration order:
  - if the user is muted: `(name, "muted")` goes to `skipped`;
  - else if the channel is not enabled: `(name, "disabled")` goes to `skipped`;
  - else call `send(user, text)`: on success `(name, result)` goes to `sent`; if it raises, `(name, "<ErrorTypeName>: <message>")` goes to `failed` and the next channel still runs.
- It returns `{"sent": [...], "skipped": [...], "failed": [...]}`.

**Examples**

```python
hub.set_prefs("ann", enabled=["email"])
hub.notify("ann", "hi")   # {'sent': [('email', ...)], 'skipped': [('sms', 'disabled')], 'failed': []}
```''',
    starter=r'''class PreferenceHub:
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

class Stub:
    def __init__(self, name, error=None):
        self.name, self.error, self.calls = name, error, []
    def send(self, user, text):
        self.calls.append((user, text))
        if self.error:
            raise self.error
        return f"{self.name}:{user}:{text}"

def make(**errors):
    chans = [Stub("email", errors.get("email")), Stub("sms", errors.get("sms")), Stub("push", errors.get("push"))]
    return PreferenceHub(chans), chans

hub, chans = make()
assert hub.notify("ann", "hi") == {"sent": [("email", "email:ann:hi"), ("sms", "sms:ann:hi"), ("push", "push:ann:hi")], "skipped": [], "failed": []}
hub.set_prefs("ann", enabled=["push", "email"])
assert hub.notify("ann", "yo") == {"sent": [("email", "email:ann:yo"), ("push", "push:ann:yo")], "skipped": [("sms", "disabled")], "failed": []}
assert [c.calls for c in chans] == [[("ann", "hi"), ("ann", "yo")], [("ann", "hi")], [("ann", "hi"), ("ann", "yo")]]
assert hub.notify("bob", "hey")["skipped"] == [] and len(hub.notify("bob", "hey")["sent"]) == 3
hub.set_prefs("ann", muted=True)
assert hub.notify("ann", "x") == {"sent": [], "skipped": [("email", "muted"), ("sms", "muted"), ("push", "muted")], "failed": []}
hub.set_prefs("ann", enabled=["sms"], muted=True)
assert hub.notify("ann", "x")["skipped"] == [("email", "muted"), ("sms", "muted"), ("push", "muted")]
hub.set_prefs("ann")
assert len(hub.notify("ann", "x")["sent"]) == 3
hub.set_prefs("ann", enabled=["sms"])
hub.set_prefs("ann", muted=False)
assert len(hub.notify("ann", "again")["sent"]) == 3
hub.set_prefs("ann", enabled=[])
assert hub.notify("ann", "none") == {"sent": [], "skipped": [("email", "disabled"), ("sms", "disabled"), ("push", "disabled")], "failed": []}
hub.set_prefs("cy", enabled=iter(["sms"]))
assert hub.notify("cy", "z")["sent"] == [("sms", "sms:cy:z")]
bad_hub, bad_chans = make(sms=TimeoutError("slow"))
r = bad_hub.notify("ann", "hi")
assert r == {"sent": [("email", "email:ann:hi"), ("push", "push:ann:hi")], "skipped": [], "failed": [("sms", "TimeoutError: slow")]}
bad_hub.set_prefs("ann", enabled=["email"])
assert bad_hub.notify("ann", "hi")["failed"] == [] and len(bad_chans[1].calls) == 1
assert text_of(hub.set_prefs, "ann", ["nope"]) == "ValueError: unknown channel: nope"
hub.set_prefs("dee", enabled=["email"])
assert raises(ValueError, hub.set_prefs, "dee", ["email", "nope"])
assert [n for n, _ in hub.notify("dee", "keep")["sent"]] == ["email"]
assert raises(TypeError, hub.set_prefs, "ann", None, "yes") and raises(TypeError, hub.set_prefs, "ann", None, 1) and raises(TypeError, hub.set_prefs, "ann", None, None)
for bad in ("", 5, None):
    assert raises(ValueError, hub.set_prefs, bad), bad
    assert raises(ValueError, hub.notify, bad, "t"), bad
    assert raises(ValueError, hub.notify, "ann", bad), bad
empty = PreferenceHub([])
assert empty.notify("a", "b") == {"sent": [], "skipped": [], "failed": []}
class NoSend:
    name = "nosend"
class NoName:
    def send(self, user, text): ...
assert raises(TypeError, PreferenceHub, [NoSend()]) and raises(TypeError, PreferenceHub, [NoName()]) and raises(TypeError, PreferenceHub, [Stub("")]) and raises(TypeError, PreferenceHub, [Stub(3)])
assert raises(ValueError, PreferenceHub, [Stub("a"), Stub("a")]) and raises(TypeError, PreferenceHub, 5)
other = PreferenceHub([Stub("email")])
other.set_prefs("ann", muted=True)
assert len(PreferenceHub([Stub("email")]).notify("ann", "x")["sent"]) == 1 and other.notify("ann", "x")["sent"] == []''',
    solution=r'''class PreferenceHub:
    def __init__(self, channels):
        self._channels = []
        names = set()
        for channel in channels:
            name = getattr(channel, "name", None)
            if type(name) is not str or not name or not callable(getattr(channel, "send", None)):
                raise TypeError("a channel needs a name and a send method")
            if name in names:
                raise ValueError(f"duplicate channel name: {name}")
            names.add(name)
            self._channels.append(channel)
        self._names = names
        self._prefs = {}

    def set_prefs(self, user, enabled=None, muted=False):
        if type(user) is not str or not user:
            raise ValueError("user must be a non-empty string")
        if type(muted) is not bool:
            raise TypeError("muted must be a bool")
        if enabled is not None:
            enabled = set(enabled)
            for name in sorted(enabled):
                if name not in self._names:
                    raise ValueError(f"unknown channel: {name}")
        self._prefs[user] = (enabled, muted)

    def notify(self, user, text):
        if type(user) is not str or not user or type(text) is not str or not text:
            raise ValueError("user and text must be non-empty strings")
        enabled, muted = self._prefs.get(user, (None, False))
        result = {"sent": [], "skipped": [], "failed": []}
        for channel in self._channels:
            name = channel.name
            if muted:
                result["skipped"].append((name, "muted"))
            elif enabled is not None and name not in enabled:
                result["skipped"].append((name, "disabled"))
            else:
                try:
                    result["sent"].append((name, channel.send(user, text)))
                except Exception as error:
                    result["failed"].append((name, f"{type(error).__name__}: {error}"))
        return result''',
    explanation=r'''The hub's loop is the polymorphic part and it did not change: it still calls `channel.send` without knowing the type. What is new is the **policy around the call**: a per-user record of which channels are enabled and whether the user is muted, checked in a fixed order (muted first, then disabled).

Validating `enabled` before storing keeps a bad call from changing anything (the test checks that `dee` keeps her earlier setting), and `set_prefs` replaces the record, so "mute, then unmute" cannot leave an old channel list behind. Sending order is registration order, never the order in which the user listed the channels.''',
    hints=[
        r'''Store `(enabled_set_or_None, muted)` per user and use `(None, False)` for a user you have not seen.''',
        r'''Validate the whole `enabled` set before you store anything.''',
        r'''Check muted first, then disabled, then call `send` inside `try`.''',
    ],
),
P(
    slug='polymorphism-hub-delivery-stats', title='Notification Hub: Which Channel Is Failing?', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a delivery log that records each attempt per channel and reports success rate and average time with exact integer rounding, and names the worst channel.',
    related=[
        {'slug': 'notification-dispatcher', 'why': 'The dispatcher whose results you would log.'},
        {'slug': 'oop-student-grades', 'why': 'Another small class that aggregates numbers per name.'},
    ],
    statement=r'''Write `DeliveryLog`.

- `record(channel, ok, ms)`: `channel` a non-empty string (`ValueError`), `ok` a `bool` (`TypeError`), `ms` an `int` of at least 0, not a `bool` (`ValueError`).
- `stats()`: a dict `{channel: {"ok": n, "failed": m, "rate": r, "avg_ms": a}}` with the channels in **sorted** order. `rate` is the percentage of attempts that were `ok` and `avg_ms` the mean time of **all** attempts (ok and failed); both are `int`s rounded **half up** using integer arithmetic only: `rate = (ok * 200 + total) // (2 * total)` and `avg_ms = (sum_ms * 2 + total) // (2 * total)`, where `total = ok + failed`.
- `worst()`: the name of the channel with the lowest `rate`; ties go to the channel with **more failures**, then to the name that sorts first. `None` for an empty log.
- `lines()`: one string per channel in sorted order: `"<channel>: <ok> ok, <failed> failed, <rate>%, avg <avg_ms> ms"`.

**Examples**

```python
log = DeliveryLog()
log.record("email", True, 100); log.record("email", False, 50)
log.stats()["email"]    # {'ok': 1, 'failed': 1, 'rate': 50, 'avg_ms': 75}
```''',
    starter=r'''class DeliveryLog:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

log = DeliveryLog()
assert log.stats() == {} and log.worst() is None and log.lines() == []
for ms in (100, 200, 150):
    log.record("email", True, ms)
log.record("email", False, 50)
assert log.stats() == {"email": {"ok": 3, "failed": 1, "rate": 75, "avg_ms": 125}}
assert log.lines() == ["email: 3 ok, 1 failed, 75%, avg 125 ms"] and log.worst() == "email"
log.record("sms", True, 10)
log.record("sms", False, 20)
log.record("sms", False, 31)
assert log.stats()["sms"] == {"ok": 1, "failed": 2, "rate": 33, "avg_ms": 20}
assert list(log.stats()) == ["email", "sms"] and log.worst() == "sms"
log.record("push", True, 10)
log.record("push", False, 11)
assert log.stats()["push"] == {"ok": 1, "failed": 1, "rate": 50, "avg_ms": 11}
assert list(log.stats()) == ["email", "push", "sms"]
assert log.lines() == ["email: 3 ok, 1 failed, 75%, avg 125 ms", "push: 1 ok, 1 failed, 50%, avg 11 ms", "sms: 1 ok, 2 failed, 33%, avg 20 ms"]
t = DeliveryLog()
t.record("a", True, 0)
t.record("a", True, 0)
t.record("a", False, 0)
assert t.stats()["a"] == {"ok": 2, "failed": 1, "rate": 67, "avg_ms": 0}
u = DeliveryLog()
u.record("b", True, 1)
for _ in range(7):
    u.record("b", False, 2)
assert u.stats()["b"] == {"ok": 1, "failed": 7, "rate": 13, "avg_ms": 2} and u.lines() == ["b: 1 ok, 7 failed, 13%, avg 2 ms"]
v = DeliveryLog()
v.record("c", False, 5)
assert v.stats()["c"] == {"ok": 0, "failed": 1, "rate": 0, "avg_ms": 5}
w = DeliveryLog()
w.record("d", True, 1)
w.record("d", True, 2)
assert w.stats()["d"] == {"ok": 2, "failed": 0, "rate": 100, "avg_ms": 2}
x = DeliveryLog()
x.record("e", True, 1)
x.record("e", True, 1)
x.record("e", True, 2)
x.record("e", True, 2)
assert x.stats()["e"]["avg_ms"] == 2
tie = DeliveryLog()
for name in ("zeta", "alpha", "mid"):
    tie.record(name, True, 1)
    tie.record(name, False, 1)
assert tie.worst() == "alpha"
tie.record("mid", False, 1)
assert tie.worst() == "mid"
tie.record("zeta", False, 1)
tie.record("zeta", False, 1)
tie.record("zeta", True, 1)
tie.record("zeta", True, 1)
assert tie.stats()["zeta"]["rate"] == 50 and tie.stats()["alpha"]["rate"] == 50 and tie.stats()["mid"]["rate"] == 33 and tie.worst() == "mid"
more = DeliveryLog()
for _ in range(2):
    more.record("zbig", True, 1)
    more.record("zbig", False, 1)
more.record("small", True, 1)
more.record("small", False, 1)
assert more.stats()["zbig"]["rate"] == 50 and more.stats()["small"]["rate"] == 50 and more.worst() == "zbig"
alone = DeliveryLog()
alone.record("only", True, 1)
assert alone.worst() == "only"
snapshot = log.stats()
snapshot["email"]["ok"] = 99
assert log.stats()["email"]["ok"] == 3
for bad in ("", 5, None):
    assert raises(ValueError, log.record, bad, True, 1), bad
for bad in (1, 0, "yes", None):
    assert raises(TypeError, log.record, "e", bad, 1), bad
for bad in (-1, 1.5, True, "5", None):
    assert raises(ValueError, log.record, "e", True, bad), bad
assert log.stats()["email"]["ok"] == 3 and len(log.stats()) == 3''',
    solution=r'''class DeliveryLog:
    def __init__(self):
        self._rows = {}

    def record(self, channel, ok, ms):
        if type(channel) is not str or not channel:
            raise ValueError("channel must be a non-empty string")
        if type(ok) is not bool:
            raise TypeError("ok must be a bool")
        if type(ms) is not int or ms < 0:
            raise ValueError("ms must be an int of at least 0")
        row = self._rows.setdefault(channel, [0, 0, 0])
        row[0 if ok else 1] += 1
        row[2] += ms

    def stats(self):
        out = {}
        for channel in sorted(self._rows):
            ok, failed, total_ms = self._rows[channel]
            total = ok + failed
            out[channel] = {
                "ok": ok,
                "failed": failed,
                "rate": (ok * 200 + total) // (2 * total),
                "avg_ms": (total_ms * 2 + total) // (2 * total),
            }
        return out

    def worst(self):
        stats = self.stats()
        if not stats:
            return None
        return min(stats, key=lambda c: (stats[c]["rate"], -stats[c]["failed"], c))

    def lines(self):
        return [f"{c}: {s['ok']} ok, {s['failed']} failed, {s['rate']}%, avg {s['avg_ms']} ms" for c, s in self.stats().items()]''',
    explanation=r'''An aggregate that feeds a decision ("which channel do we fix first?") must be reproducible, so every rule is spelled out: percentages and averages are rounded half up with integer arithmetic (the formula `(x * 2 + n) // (2 * n)` is `x / n` rounded half up), and `worst()` has a total order, `(rate, -failed, name)`, so two channels with the same rate never produce a different answer on another run.

`stats()` builds a fresh dict each call, so a caller who changes the result (the test does) cannot change the log. Keeping the raw counters (`ok`, `failed`, `total_ms`) and computing the rates when asked means nothing is rounded twice.''',
    hints=[
        r'''Store `[ok, failed, total_ms]` per channel and compute rates only in `stats()`.''',
        r'''Round `a / b` half up with `(a * 2 + b) // (2 * b)`.''',
        r'''Use `min(..., key=(rate, -failed, name))` for `worst()`.''',
    ],
),
]
