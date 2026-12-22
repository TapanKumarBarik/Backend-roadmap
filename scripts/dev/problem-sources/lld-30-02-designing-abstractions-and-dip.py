# LLD 30.2 (Designing abstractions and dependency inversion): a service that depends only on a clock and a channel contract, an adapter that hides a leaky mail API behind a clean one, and two wrappers that satisfy the same contract.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-30-02-designing-abstractions-and-dip.py
LECTURE = 'lld/30-oop-pillar-2-abstraction/02-designing-abstractions-and-dip/README.md'

PROBLEMS = [
P(
    slug='dip-reminder-service', title='Dependency Inversion: A Reminder Service Tested With Fakes', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='A service that never reads the real time and never names a vendor: it receives a clock and a channel, sends what is due, keeps what failed, and gives up after three tries.',
    related=[
        {'slug': 'python-solid-dip-notification-port', 'why': 'The smaller version: one injected notifier.'},
        {'slug': 'lld-testable-report-mailer', 'why': 'Another service made testable by injection.'},
    ],
    statement=r'''Write `ReminderService(clock, channel)`. It depends only on two **contracts**, which you receive from outside:

- a **clock**: any object with a method `now()` that returns the current time as an `int` (for example minutes);
- a **channel**: any object with a method `send(to, text)`.

The constructor raises `TypeError` if either object does not have its callable method. The service must **not** import or use the real time, `print`, or any vendor class.

Behaviour:

- `schedule(user, text, at)`: `user` and `text` non-blank `str`, `at` an `int` `>= 0` (no `bool`), else `ValueError`. It returns the reminder's **id**: `1` for the first, `2` for the next, and so on (ids are never reused).
- `tick()` calls `clock.now()` **exactly once**, then handles every pending reminder with `at <= now`, ordered by `(at, id)`: it calls `channel.send(user, text)`.
  - If `send` returns normally, the reminder is **done** (never sent again).
  - If `send` raises **any** exception, the reminder stays pending and counts one failed attempt, and `tick` carries on with the others. After the **third** failed attempt the reminder is **dead**: it leaves the pending list for good and is never tried again.
  - `tick` returns the list of ids that were sent in this call, in the order they were sent.
- `pending` is a tuple of the ids still waiting (due or not), in id order. `dead` is a tuple of dead ids, in the order they died. Both are read-only.

**Examples**

```python
service = ReminderService(clock, channel)    # fakes in the tests
service.schedule("ann", "stand up", at=10)   # 1
service.tick()                               # [1] once the clock says 10 or later
```''',
    starter=r'''class ReminderService:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Clock:
    def __init__(self, t=0):
        self.t = t
        self.calls = 0
    def now(self):
        self.calls += 1
        return self.t

class Channel:
    def __init__(self):
        self.sent = []
        self.fail = set()
        self.tries = []
    def send(self, to, text):
        self.tries.append((to, text))
        if text in self.fail:
            raise ConnectionError("down")
        self.sent.append((to, text))

clock, ch = Clock(0), Channel()
s = ReminderService(clock, ch)
assert s.pending == () and s.dead == ()
assert s.schedule("ann", "a", 10) == 1 and s.schedule("bob", "b", 5) == 2 and s.schedule("cy", "c", 5) == 3 and s.schedule("di", "d", 99) == 4
assert s.pending == (1, 2, 3, 4)
assert s.tick() == [] and clock.calls == 1 and ch.sent == []
clock.t = 5
assert s.tick() == [2, 3] and clock.calls == 2 and ch.sent == [("bob", "b"), ("cy", "c")]
assert s.pending == (1, 4)
clock.t = 10
assert s.tick() == [1] and ch.sent[-1] == ("ann", "a") and s.pending == (4,)
assert s.tick() == [] and len(ch.sent) == 3 and clock.calls == 4
clock.t = 1000
assert s.tick() == [4] and s.pending == () and s.dead == () and clock.calls == 5
assert s.tick() == [] and len(ch.sent) == 4 and s.schedule("x", "y", 0) == 5
order = Channel()
c2 = Clock(50)
s2 = ReminderService(c2, order)
s2.schedule("u", "late", 30)
s2.schedule("u", "early", 10)
s2.schedule("u", "same-1", 20)
s2.schedule("u", "same-2", 20)
assert s2.tick() == [2, 3, 4, 1] and [t for _, t in order.sent] == ["early", "same-1", "same-2", "late"]
f_clock, f_ch = Clock(10), Channel()
f_ch.fail = {"bad"}
s3 = ReminderService(f_clock, f_ch)
s3.schedule("a", "good1", 1)
s3.schedule("a", "bad", 1)
s3.schedule("a", "good2", 1)
assert s3.tick() == [1, 3] and s3.pending == (2,) and s3.dead == ()
assert f_ch.sent == [("a", "good1"), ("a", "good2")]
assert s3.tick() == [] and s3.pending == (2,) and s3.dead == ()
assert s3.tick() == [] and s3.pending == () and s3.dead == (2,)
tries_before = len(f_ch.tries)
assert s3.tick() == [] and s3.tick() == [] and len(f_ch.tries) == tries_before
assert [t for _, t in f_ch.tries].count("bad") == 3
f_ch.fail = set()
assert s3.tick() == [] and s3.dead == (2,)
heal_clock, heal = Clock(5), Channel()
heal.fail = {"flaky"}
s4 = ReminderService(heal_clock, heal)
s4.schedule("a", "flaky", 5)
assert s4.tick() == [] and s4.tick() == []
heal.fail = set()
assert s4.tick() == [1] and s4.pending == () and s4.dead == ()
d_clock, d_ch = Clock(1), Channel()
d_ch.fail = {"x", "y"}
s5 = ReminderService(d_clock, d_ch)
s5.schedule("a", "x", 1)
s5.schedule("a", "y", 1)
for _ in range(3):
    s5.tick()
assert s5.dead == (1, 2) and s5.pending == ()
late = Clock(0)
s6 = ReminderService(late, Channel())
s6.schedule("a", "not yet", 1)
for _ in range(5):
    assert s6.tick() == []
assert s6.pending == (1,) and s6.dead == ()
class Boom:
    def send(self, to, text):
        raise KeyError("any exception counts")
s7 = ReminderService(Clock(9), Boom())
s7.schedule("a", "t", 0)
s7.tick()
s7.tick()
s7.tick()
assert s7.dead == (1,)
assert raises(AttributeError, setattr, s, "pending", ()) and raises(AttributeError, setattr, s, "dead", ())
class NoNow:
    pass
class NoSend:
    send = 5
for bad in (NoNow(), None, 5, "clock", NoSend()):
    assert raises(TypeError, ReminderService, bad, Channel()), bad
    assert raises(TypeError, ReminderService, Clock(), bad), bad
for bad in (("", "t", 1), ("  ", "t", 1), (5, "t", 1), ("a", "", 1), ("a", None, 1), ("a", "t", -1), ("a", "t", 1.5), ("a", "t", True), ("a", "t", "1"), ("a", "t", None)):
    assert raises(ValueError, s.schedule, *bad), bad
assert s.schedule("ok", "ok", 0) == 6 and s.pending == (5, 6)
a, b = ReminderService(Clock(5), Channel()), ReminderService(Clock(5), Channel())
a.schedule("u", "t", 1)
assert b.pending == () and b.schedule("u", "t", 1) == 1''',
    solution=r'''class ReminderService:
    def __init__(self, clock, channel):
        if not callable(getattr(clock, "now", None)):
            raise TypeError("clock needs a now() method")
        if not callable(getattr(channel, "send", None)):
            raise TypeError("channel needs a send(to, text) method")
        self._clock = clock
        self._channel = channel
        self._next_id = 1
        self._waiting = {}
        self._failures = {}
        self._dead = []

    @property
    def pending(self):
        return tuple(sorted(self._waiting))

    @property
    def dead(self):
        return tuple(self._dead)

    def schedule(self, user, text, at):
        for value in (user, text):
            if not isinstance(value, str) or not value.strip():
                raise ValueError("user and text must be non-blank strings")
        if type(at) is not int or at < 0:
            raise ValueError("at must be a whole number, 0 or more")
        reminder_id = self._next_id
        self._next_id += 1
        self._waiting[reminder_id] = (user, text, at)
        return reminder_id

    def tick(self):
        now = self._clock.now()
        due = sorted((at, rid) for rid, (user, text, at) in self._waiting.items() if at <= now)
        sent = []
        for at, rid in due:
            user, text, _ = self._waiting[rid]
            try:
                self._channel.send(user, text)
            except Exception:
                self._failures[rid] = self._failures.get(rid, 0) + 1
                if self._failures[rid] >= 3:
                    del self._waiting[rid]
                    self._dead.append(rid)
                continue
            del self._waiting[rid]
            sent.append(rid)
        return sent''',
    explanation=r'''`ReminderService` is a **high-level** rule ("send what is due, retry what failed, give up after three"). Everything it needs from the outside world comes in through two small contracts, `now()` and `send(to, text)`, which it receives in the constructor. That is dependency inversion in one picture: the rule owns the sockets, and a real clock, an email sender or a test fake plugs into them. The proof is in the tests: they run the whole three-strike story with a `Clock` whose time is a plain field and a `Channel` that records calls, and no sleeping, no network and no real time are involved.

Design choices worth saying aloud in an interview. The constructor checks the **shape** of its collaborators (a callable `now`, a callable `send`) and fails at wiring time with a `TypeError` instead of deep inside `tick`. `tick` reads the clock exactly once, so every reminder in a tick is judged against the same moment. Failures are counted per reminder and catch any `Exception`, because the service does not know which errors a vendor throws; that is also why the channel contract needs no vendor exception class. A reminder is removed from `_waiting` only after a successful send or its third failure, so there is no state where it is both pending and done.''',
    hints=[
        r'''Check `callable(getattr(obj, "now", None))` for the clock and the same for `send` on the channel, and raise `TypeError`.''',
        r'''Keep waiting reminders in a dict by id and failure counts in another; sort due ones by `(at, id)`.''',
        r'''Catch `Exception` around `channel.send`; count a failure, and move the reminder to the dead list on the third one.''',
    ],
),
P(
    slug='abs-adapter-clean-channel', title='Abstraction: Hide a Leaky Mail API Behind a Clean Channel', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The vendor API wants host, port, TLS flag and returns status strings. Write the adapter whose send(to, text) takes only what the caller knows and speaks in domain errors.',
    related=[
        {'slug': 'lld-payment-adapters', 'why': 'Adapters in front of payment providers.'},
        {'slug': 'abstract-channel-template', 'why': 'A channel contract with a template method.'},
    ],
    statement=r'''A vendor class has a **leaky** API: every call must carry its configuration.

```python
mailer.send_mail(host, port, use_tls, recipient, body)
# returns a status string: "250 OK" on success, anything else (like "550 no such user") on rejection;
# raises ConnectionError when the server cannot be reached
```

Write the **clean contract** that callers use, `send(to, text)`, as the class `SmtpChannel`, plus the error type `DeliveryError`.

- `DeliveryError` is a subclass of `Exception`.
- `SmtpChannel(mailer, host, port=25, use_tls=False)`:
  - `mailer` must have a callable `send_mail` (else `TypeError`);
  - `host` is a non-blank `str` (stored stripped); `port` an `int` from `1` to `65535` (no `bool`); `use_tls` a `bool`; else `ValueError`.
- `send(to, text)` takes **exactly these two parameters** (the configuration must not leak into the contract):
  - `to` must be a `str` with exactly one `@` and something before and after it, and no spaces (else `ValueError`); `text` a non-blank `str` (else `ValueError`). Nothing is sent when the input is bad.
  - It calls `mailer.send_mail` **once**, with the stored host, port and TLS flag, the recipient and the `text` after `strip()`.
  - A status starting with `"250"` means success: return `None`. Any other status raises `DeliveryError("rejected: <status>")`.
  - A `ConnectionError` from the mailer raises `DeliveryError("unreachable")` (the original error is kept as the cause). Any other exception passes through unchanged.
- The channel offers **no public attribute** for host, port or the TLS flag.

**Examples**

```python
channel = SmtpChannel(mailer, "mail.example.com", 587, True)
channel.send("ann@example.com", "hello")      # calls mailer.send_mail("mail.example.com", 587, True, "ann@example.com", "hello")
```''',
    starter=r'''class DeliveryError(Exception):
    ...


class SmtpChannel:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

import inspect

class LeakyMailer:
    def __init__(self, status="250 OK", error=None):
        self.status = status
        self.error = error
        self.calls = []
    def send_mail(self, host, port, use_tls, recipient, body):
        self.calls.append((host, port, use_tls, recipient, body))
        if self.error is not None:
            raise self.error
        return self.status

m = LeakyMailer()
ch = SmtpChannel(m, "mail.example.com", 587, True)
assert ch.send("ann@example.com", "hello") is None
assert m.calls == [("mail.example.com", 587, True, "ann@example.com", "hello")]
assert ch.send("bob@x.io", "  padded text \n") is None and m.calls[-1] == ("mail.example.com", 587, True, "bob@x.io", "padded text")
d = SmtpChannel(m, " relay.local ")
d.send("c@d", "hi")
assert m.calls[-1] == ("relay.local", 25, False, "c@d", "hi")
assert list(inspect.signature(ch.send).parameters) == ["to", "text"]
assert issubclass(DeliveryError, Exception)
for name in ("host", "port", "use_tls", "tls", "mailer"):
    assert not hasattr(ch, name), name
rejected = SmtpChannel(LeakyMailer("550 no such user"), "h")
try:
    rejected.send("ghost@x.io", "hi")
except DeliveryError as error:
    assert str(error) == "rejected: 550 no such user"
else:
    raise AssertionError("no error")
assert raises(DeliveryError, SmtpChannel(LeakyMailer("451 try later"), "h").send, "a@b", "t")
assert raises(DeliveryError, SmtpChannel(LeakyMailer(""), "h").send, "a@b", "t")
assert raises(DeliveryError, SmtpChannel(LeakyMailer("OK 250"), "h").send, "a@b", "t")
assert raises(DeliveryError, SmtpChannel(LeakyMailer("25"), "h").send, "a@b", "t")
assert SmtpChannel(LeakyMailer("250"), "h").send("a@b", "t") is None and SmtpChannel(LeakyMailer("250-extra"), "h").send("a@b", "t") is None
down = LeakyMailer(error=ConnectionError("refused"))
try:
    SmtpChannel(down, "h").send("a@b", "t")
except DeliveryError as error:
    assert str(error) == "unreachable" and isinstance(error.__cause__, ConnectionError)
else:
    raise AssertionError("no error")
assert len(down.calls) == 1
boom = LeakyMailer(error=KeyError("other"))
assert raises(KeyError, SmtpChannel(boom, "h").send, "a@b", "t") and not raises(DeliveryError, SmtpChannel(boom, "h").send, "a@b", "t")
clean = LeakyMailer()
cc = SmtpChannel(clean, "h")
for bad in ("", "no-at", "a@", "@b", "a@b@c", "a b@c", "a@b c", 5, None, ["a@b"], " "):
    assert raises(ValueError, cc.send, bad, "text"), bad
for bad in ("", "   ", 5, None, b"x"):
    assert raises(ValueError, cc.send, "a@b", bad), bad
assert clean.calls == []
class NoMail:
    pass
class WrongMail:
    send_mail = "no"
for bad in (NoMail(), None, 5, WrongMail()):
    assert raises(TypeError, SmtpChannel, bad, "h"), bad
for bad in ("", "  ", 5, None):
    assert raises(ValueError, SmtpChannel, clean, bad), bad
for bad in (0, -1, 65536, 1.5, "25", None, True):
    assert raises(ValueError, SmtpChannel, clean, "h", bad), bad
for bad in (1, 0, "yes", None):
    assert raises(ValueError, SmtpChannel, clean, "h", 25, bad), bad
assert SmtpChannel(clean, "h", 1).send("a@b", "t") is None and SmtpChannel(clean, "h", 65535).send("a@b", "t") is None
assert clean.calls[-1][1] == 65535 and clean.calls[-2][1] == 1''',
    solution=r'''class DeliveryError(Exception):
    pass


class SmtpChannel:
    def __init__(self, mailer, host, port=25, use_tls=False):
        if not callable(getattr(mailer, "send_mail", None)):
            raise TypeError("mailer needs a send_mail method")
        if not isinstance(host, str) or not host.strip():
            raise ValueError("host must be a non-blank string")
        if type(port) is not int or not 1 <= port <= 65535:
            raise ValueError("port must be from 1 to 65535")
        if type(use_tls) is not bool:
            raise ValueError("use_tls must be True or False")
        self._mailer = mailer
        self._host = host.strip()
        self._port = port
        self._tls = use_tls

    def send(self, to, text):
        if not isinstance(to, str) or " " in to or to.count("@") != 1:
            raise ValueError("to must look like name@domain")
        name, _, domain = to.partition("@")
        if not name or not domain:
            raise ValueError("to must look like name@domain")
        if not isinstance(text, str) or not text.strip():
            raise ValueError("text must be a non-blank string")
        try:
            status = self._mailer.send_mail(self._host, self._port, self._tls, to, text.strip())
        except ConnectionError as error:
            raise DeliveryError("unreachable") from error
        if not str(status).startswith("250"):
            raise DeliveryError(f"rejected: {status}")''',
    explanation=r'''The vendor API is a textbook **leaky abstraction**: to send one mail, the caller must know the host, the port, whether to use TLS, and how to read a status string. The adapter moves all of that **inside**: the constructor takes the configuration once, and `send(to, text)` takes only what the caller actually has. The test `list(inspect.signature(ch.send).parameters) == ["to", "text"]` checks exactly the lesson's rule "configuration lives inside the implementation", and the `hasattr` checks make sure the settings did not simply reappear as public attributes.

The second half of a good abstraction is **speaking the caller's language** in failures. A caller of `send` should not have to know that "550" means a rejected recipient or that the vendor raises `ConnectionError`; it catches one `DeliveryError`, with a readable message, and `raise ... from error` keeps the original cause for debugging. Unexpected errors (a `KeyError` from a bug in the vendor code) are *not* translated, because hiding them would hide real problems. Input is validated before the mailer is called, so a bad address costs nothing and no half-sent mail exists.''',
    hints=[
        r'''Store host, port and the TLS flag in private attributes and pass them to `send_mail` yourself.''',
        r'''`raise DeliveryError("unreachable") from error` translates the vendor error and keeps the cause.''',
        r'''Check `to` before you call the mailer: one `@`, text on both sides, no spaces.''',
    ],
),
P(
    slug='abs-composed-channels', title='Abstraction: Wrappers That Keep the Same Contract', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='A retrying channel and a fan-out channel both look exactly like a channel from the outside, so they can wrap each other, and the code that sends never changes.',
    related=[
        {'slug': 'python-pattern-chain-middleware', 'why': 'Wrapping a handler in more handlers.'},
        {'slug': 'lld-notification-factory', 'why': 'Building channels from a name.'},
    ],
    statement=r'''A **channel** is any object with a method `send(to, text)` that returns `None` and raises `DeliveryError` when it could not deliver. Write `DeliveryError` (a subclass of `Exception`) and two wrappers that are themselves channels.

`RetryingChannel(inner, attempts=3)`:

- `inner` must have a callable `send` (else `TypeError`); `attempts` is an `int >= 1` (no `bool`, else `ValueError`).
- `send(to, text)` calls `inner.send(to, text)` up to `attempts` times, stopping at the first success. Only `DeliveryError` is retried; any other exception passes through at once, with no retry. If every attempt fails, the **last** `DeliveryError` is raised.
- `last_calls` (read-only) is how many times `inner.send` was called by the most recent `send` (`0` before any send).

`FanoutChannel(channels)`:

- `channels` is a non-empty list or tuple (`ValueError` if empty, `TypeError` if it is not a list or tuple); every item must have a callable `send` (else `TypeError`). It keeps its **own copy** of the list.
- `send(to, text)` calls **every** channel in order, even after one fails. `DeliveryError` from a channel is recorded; any other exception passes through at once.
- If at least one channel delivered, `send` returns `None`. If none did, it raises `DeliveryError("all channels failed")`.
- `last_failed` (read-only) is a tuple of the **indexes** of the channels that failed in the most recent `send` (empty before any send).

Because both wrappers look like a channel, they can be nested in any order.

**Examples**

```python
channel = RetryingChannel(FanoutChannel([email, sms]), attempts=2)
channel.send("ann", "hello")
```''',
    starter=r'''class DeliveryError(Exception):
    ...


class RetryingChannel:
    ...


class FanoutChannel:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Fake:
    """A channel that fails the first `fail_times` calls."""
    def __init__(self, fail_times=0, error=None):
        self.fail_times = fail_times
        self.error = error
        self.calls = []
    def send(self, to, text):
        self.calls.append((to, text))
        if len(self.calls) <= self.fail_times:
            raise self.error if self.error is not None else DeliveryError("fail %d" % len(self.calls))

assert issubclass(DeliveryError, Exception)
ok = Fake()
r = RetryingChannel(ok)
assert r.last_calls == 0 and r.send("a", "t") is None and r.last_calls == 1 and ok.calls == [("a", "t")]
r.send("a", "t")
assert r.last_calls == 1 and len(ok.calls) == 2
flaky = Fake(fail_times=2)
r2 = RetryingChannel(flaky, attempts=3)
assert r2.send("a", "t") is None and r2.last_calls == 3 and len(flaky.calls) == 3
dead = Fake(fail_times=99)
r3 = RetryingChannel(dead, attempts=3)
try:
    r3.send("a", "t")
except DeliveryError as error:
    assert str(error) == "fail 3"
else:
    raise AssertionError("no error")
assert r3.last_calls == 3 and len(dead.calls) == 3
one = Fake(fail_times=99)
assert raises(DeliveryError, RetryingChannel(one, attempts=1).send, "a", "t") and len(one.calls) == 1
default = Fake(fail_times=99)
assert raises(DeliveryError, RetryingChannel(default).send, "a", "t") and len(default.calls) == 3
odd = Fake(fail_times=5, error=KeyError("bug"))
r4 = RetryingChannel(odd, attempts=5)
assert raises(KeyError, r4.send, "a", "t") and len(odd.calls) == 1 and r4.last_calls == 1
r5 = RetryingChannel(Fake(), attempts=2)
assert r5.send("x", "y") is None and r5.last_calls == 1
assert raises(AttributeError, setattr, r5, "last_calls", 9)
a, b, c = Fake(), Fake(fail_times=99), Fake()
f = FanoutChannel([a, b, c])
assert f.last_failed == () and f.send("u", "hi") is None
assert a.calls == [("u", "hi")] and b.calls == [("u", "hi")] and c.calls == [("u", "hi")] and f.last_failed == (1,)
f.send("u2", "again")
assert f.last_failed == (1,) and len(a.calls) == 2
allbad = FanoutChannel([Fake(fail_times=9), Fake(fail_times=9)])
try:
    allbad.send("u", "t")
except DeliveryError as error:
    assert str(error) == "all channels failed"
else:
    raise AssertionError("no error")
assert allbad.last_failed == (0, 1)
good = FanoutChannel([Fake()])
good.send("u", "t")
assert good.last_failed == ()
order = []
class Named:
    def __init__(self, name):
        self.name = name
    def send(self, to, text):
        order.append(self.name)
FanoutChannel([Named("x"), Named("y"), Named("z")]).send("u", "t")
assert order == ["x", "y", "z"]
stop = [Fake(), Fake(fail_times=9, error=ValueError("bug")), Fake()]
assert raises(ValueError, FanoutChannel(stop).send, "u", "t") and len(stop[0].calls) == 1 and len(stop[2].calls) == 0
a1, b1, c1 = Fake(), Fake(), Fake()
channels = [a1, b1]
copy_test = FanoutChannel(channels)
channels.append(c1)
channels.pop(0)
copy_test.send("u", "t")
assert len(a1.calls) == 1 and len(b1.calls) == 1 and len(c1.calls) == 0
fresh = [Fake(), Fake()]
FanoutChannel(tuple(fresh)).send("u", "t")
assert all(len(x.calls) == 1 for x in fresh)
assert raises(AttributeError, setattr, f, "last_failed", ())
inner_flaky = Fake(fail_times=1)
nested = RetryingChannel(FanoutChannel([inner_flaky, Fake(fail_times=99)]), attempts=2)
assert nested.send("u", "t") is None and nested.last_calls == 2 and len(inner_flaky.calls) == 2
only_flaky = Fake(fail_times=1)
nested2 = RetryingChannel(FanoutChannel([only_flaky]), attempts=2)
assert nested2.send("u", "t") is None and nested2.last_calls == 2 and len(only_flaky.calls) == 2
nested3 = FanoutChannel([RetryingChannel(Fake(fail_times=2), attempts=3), Fake(fail_times=99)])
assert nested3.send("u", "t") is None and nested3.last_failed == (1,)
nested4 = FanoutChannel([RetryingChannel(Fake(fail_times=9), attempts=2), Fake(fail_times=99)])
assert raises(DeliveryError, nested4.send, "u", "t") and nested4.last_failed == (0, 1)
class NoSend:
    pass
class BadSend:
    send = 3
for bad in (NoSend(), None, 5, BadSend()):
    assert raises(TypeError, RetryingChannel, bad), bad
    assert raises(TypeError, FanoutChannel, [Fake(), bad]), bad
for bad in (0, -1, 1.5, "3", None, True):
    assert raises(ValueError, RetryingChannel, Fake(), bad), bad
assert raises(ValueError, FanoutChannel, []) and raises(ValueError, FanoutChannel, ())
for bad in (Fake(), None, "ab", 5, {Fake()}, iter([Fake()])):
    assert raises(TypeError, FanoutChannel, bad), bad''',
    solution=r'''class DeliveryError(Exception):
    pass


def _check_channel(obj):
    if not callable(getattr(obj, "send", None)):
        raise TypeError("a channel needs a send(to, text) method")


class RetryingChannel:
    def __init__(self, inner, attempts=3):
        _check_channel(inner)
        if type(attempts) is not int or attempts < 1:
            raise ValueError("attempts must be a whole number, 1 or more")
        self._inner = inner
        self._attempts = attempts
        self._last_calls = 0

    @property
    def last_calls(self):
        return self._last_calls

    def send(self, to, text):
        self._last_calls = 0
        last_error = None
        for _ in range(self._attempts):
            self._last_calls += 1
            try:
                self._inner.send(to, text)
                return None
            except DeliveryError as error:
                last_error = error
        raise last_error


class FanoutChannel:
    def __init__(self, channels):
        if not isinstance(channels, (list, tuple)):
            raise TypeError("channels must be a list or a tuple")
        if not channels:
            raise ValueError("at least one channel is needed")
        for channel in channels:
            _check_channel(channel)
        self._channels = list(channels)
        self._last_failed = ()

    @property
    def last_failed(self):
        return self._last_failed

    def send(self, to, text):
        failed = []
        for index, channel in enumerate(self._channels):
            try:
                channel.send(to, text)
            except DeliveryError:
                failed.append(index)
        self._last_failed = tuple(failed)
        if len(failed) == len(self._channels):
            raise DeliveryError("all channels failed")
        return None''',
    explanation=r'''Both wrappers keep the **same contract** as the thing they wrap: `send(to, text)`, `None` on success, `DeliveryError` on failure. That is why they can be nested in any order (the last tests build `Retrying(Fanout(...))` and `Fanout(Retrying(...))`) and why the code that calls `send` never changes: it depends on the contract, not on a class. Each wrapper takes a collaborator by shape, with a `TypeError` at construction when `send` is missing, which is how Python lets you check a contract without inheritance.

Each wrapper adds one behaviour and decides exactly which errors it owns. `RetryingChannel` retries only `DeliveryError`: a `KeyError` is a bug, and retrying a bug five times only hides it, so it passes through at once (the tests check that the inner channel was called once). `FanoutChannel` keeps going after a failure, because the point of fan-out is that one dead channel must not stop the others, but it also lets bugs through immediately. It copies the list it was given, the same defensive copy as in the encapsulation pillar. The two read-only properties (`last_calls`, `last_failed`) are a small window for monitoring without exposing any internals.''',
    hints=[
        r'''Write one helper `_check_channel(obj)` that raises `TypeError` unless `obj.send` is callable, and use it in both constructors.''',
        r'''In `RetryingChannel`, catch only `DeliveryError`; let every other exception escape the loop at once.''',
        r'''In `FanoutChannel`, record the index of each failure, keep calling the rest, then raise only when all of them failed.''',
    ],
),
]
