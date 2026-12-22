# LLD 37.1 (In-memory pub-sub): a topic matcher with wildcards, an append-only log with consumer offsets, and delivery from a snapshot with errors kept apart.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-37-01-in-memory-pub-sub.py
LECTURE = 'lld/37-pub-sub-and-task-scheduler/01-in-memory-pub-sub/README.md'

PROBLEMS = [
P(
    slug='pubsub-topic-matcher', title='Pub-Sub: Match a Topic Against a Wildcard Pattern', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Decide whether a dotted topic matches a subscription pattern where * is exactly one segment and # is any number of segments, including none.',
    related=[
        {'slug': 'lld-pubsub-broker', 'why': 'The broker that uses the matcher to route.'},
        {'slug': 'wildcard-matching', 'why': 'The same recursion on characters.'},
    ],
    statement=r'''A subscriber often wants a whole family of topics: `orders.*` or `orders.#`. Write `matches(pattern, topic)`.

Topics and patterns are dotted paths such as `"orders.eu.created"`; the parts between dots are **segments**. In a **pattern**:

- a plain segment matches exactly the same segment (case-sensitive);
- `*` matches **exactly one** segment;
- `#` matches **zero or more** segments, anywhere in the pattern.

The whole topic must be matched (no partial matches).

Validation: both arguments must be strings (`TypeError`), non-empty, with no empty segment (`"a..b"`, `".a"`, `"a."` are `ValueError`). A **topic** is concrete: a segment that is exactly `*` or `#` in a topic is a `ValueError`.

**Examples**

```python
matches("orders.*", "orders.created")        # True
matches("orders.*", "orders.eu.created")     # False
matches("orders.#", "orders")                # True
matches("#.created", "orders.eu.created")    # True
```''',
    starter=r'''def matches(pattern, topic):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert matches("a.b", "a.b") is True and matches("a", "a") is True
assert matches("a.b", "a.c") is False and matches("a.b", "a") is False and matches("a", "a.b") is False and matches("a.b", "b.a") is False
assert matches("a", "ab") is False and matches("a.b", "ab.b") is False and matches("orders", "orders2") is False
assert matches("A", "a") is False and matches("orders", "Orders") is False
assert matches("orders.*", "orders.created") is True and matches("orders.*", "orders.eu.created") is False and matches("orders.*", "orders") is False
assert matches("*.b", "a.b") is True and matches("*.b", "a.c") is False and matches("*.b", "b") is False
assert matches("*", "a") is True and matches("*", "a.b") is False
assert matches("a.*.c", "a.x.c") is True and matches("a.*.c", "a.c") is False and matches("a.*.c", "a.x.y.c") is False and matches("a.*.c", "a.x.d") is False
assert matches("*.*", "a.b") is True and matches("*.*", "a") is False and matches("*.*", "a.b.c") is False
assert matches("#", "a") is True and matches("#", "a.b.c") is True
assert matches("orders.#", "orders") is True and matches("orders.#", "orders.eu.created") is True and matches("orders.#", "orders.x") is True
assert matches("orders.#", "payments") is False and matches("orders.#", "payments.orders") is False and matches("orders.#", "order") is False
assert matches("#.created", "orders.eu.created") is True and matches("#.created", "created") is True and matches("#.created", "orders.eu") is False and matches("#.created", "created.orders") is False
assert matches("a.#.c", "a.c") is True and matches("a.#.c", "a.x.c") is True and matches("a.#.c", "a.x.y.c") is True and matches("a.#.c", "a.x.y") is False and matches("a.#.c", "x.c") is False
assert matches("#.#", "a") is True and matches("a.#.#", "a") is True and matches("#.a.#", "x.a.y") is True and matches("#.a.#", "x.y") is False
assert matches("*.#", "a") is True and matches("*.#", "a.b.c") is True and matches("*.*.#", "a") is False and matches("*.*.#", "a.b") is True
assert matches("#.b.#", "a.b.b.c") is True and matches("a.#.a", "a.a") is True and matches("a.#.a", "a.a.a") is True and matches("a.#.a", "a") is False
assert matches("a.#.b.#.c", "a.b.c") is True and matches("a.#.b.#.c", "a.x.b.y.c") is True and matches("a.#.b.#.c", "a.x.y.c") is False
assert matches("a.*.#.z", "a.b.z") is True and matches("a.*.#.z", "a.z") is False and matches("a.*.#.z", "a.b.c.d.z") is True
assert matches("x*", "x*") is True and matches("x*", "xy") is False
assert matches("a.b.c.d.e.f", "a.b.c.d.e.f") is True and matches("#.#.#.#.#.x", "a.b.c.d.e.f.g") is False
assert raises(TypeError, matches, 5, "a") and raises(TypeError, matches, "a", None) and raises(TypeError, matches, None, None) and raises(TypeError, matches, b"a", "a")
assert raises(ValueError, matches, "", "a") and raises(ValueError, matches, "a", "") and raises(ValueError, matches, "a..b", "a.b") and raises(ValueError, matches, "a.b", "a..b")
assert raises(ValueError, matches, ".a", "a") and raises(ValueError, matches, "a.", "a") and raises(ValueError, matches, "a", ".a") and raises(ValueError, matches, "a", "a.")
assert raises(ValueError, matches, "a.*", "a.*") and raises(ValueError, matches, "#", "#") and raises(ValueError, matches, "a.#", "a.#.b") and raises(ValueError, matches, "*", "*")
assert matches("*", "ab") is True''',
    solution=r'''def _parts(text, allow_wildcards):
    if not isinstance(text, str):
        raise TypeError("a topic and a pattern are strings")
    parts = text.split(".")
    if "" in parts:
        raise ValueError("no empty segment allowed")
    if not allow_wildcards and any(part in ("*", "#") for part in parts):
        raise ValueError("a topic cannot contain a wildcard")
    return parts


def matches(pattern, topic):
    pat = _parts(pattern, True)
    top = _parts(topic, False)

    def walk(i, j):
        if i == len(pat):
            return j == len(top)
        if pat[i] == "#":
            return any(walk(i + 1, k) for k in range(j, len(top) + 1))
        if j == len(top):
            return False
        if pat[i] == "*" or pat[i] == top[j]:
            return walk(i + 1, j + 1)
        return False

    return walk(0, 0)''',
    explanation=r'''The two wildcards differ in one important way. `*` consumes exactly one segment, so it is a one-step move. `#` can consume **any number**, including none, so it has to try every possible length: that is the `any(...)` over `range(j, len(top) + 1)`, and it is why `orders.#` matches plain `orders`. The recursion walks the pattern and the topic together and succeeds only when both end at the same moment, which is what "match the whole topic" means.

Real brokers compile patterns into a tree to avoid trying every subscriber on every publish, but the rule they implement is exactly this one. The validation matters too: a topic that contains a wildcard would be a pattern in disguise, and an empty segment (`a..b`) is nearly always a bug in the caller that should be caught at the door.''',
    hints=[
        r'''Split both strings on `"."` and walk them with two indexes.''',
        r'''For `#`, try to continue the pattern from every possible position in the topic, from the current one to the end.''',
        r'''The match succeeds only when the pattern and the topic are both used up.''',
    ],
),
P(
    slug='pubsub-offset-log', title='Pub-Sub: An Append-Only Log With Consumer Offsets', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Store messages in an append-only log and let each consumer keep its own offset, with poll, commit, redelivery before commit, seek and lag.',
    related=[
        {'slug': 'lld-pubsub-broker', 'why': 'The broker built on top of such a log.'},
        {'slug': 'event-bus', 'why': 'A bus without replay, for comparison.'},
    ],
    statement=r'''For replay, a topic keeps every message in an append-only log, and each consumer remembers **how far it has read**. Write `TopicLog` and `Consumer`.

**`TopicLog`**

- `append(message)`: adds any value and returns its **offset** (0 for the first message, 1 for the next, and so on).
- `end()`: the offset the next message will get (the number of messages).
- `read(offset, limit=None)`: the list of messages from `offset` on, at most `limit` of them (all when `limit` is `None`). `offset` must be an `int` from 0 to `end()` inclusive (`ValueError` otherwise; a `bool` is a `TypeError`); `limit` must be an `int` of at least 1 or `None` (`ValueError`).

**`Consumer(log)`** starts at offset 0.

- `poll(limit=None)`: returns the messages from the consumer's offset (like `read`). It does **not** move the offset, so polling again without committing returns the same messages (and any new ones): at-least-once delivery.
- `commit()`: moves the offset past the messages returned by the **last** poll, then forgets them. A commit when nothing is pending changes nothing.
- `seek(offset)`: moves the offset to `offset` (0 to `log.end()` inclusive, else `ValueError`) and forgets any pending poll.
- `offset`: the current offset (a plain attribute). `lag()`: how many messages are in the log beyond the offset.''',
    starter=r'''class TopicLog:
    ...


class Consumer:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

log = TopicLog()
assert log.end() == 0 and log.read(0) == []
assert log.append("a") == 0 and log.append("b") == 1 and log.append(None) == 2 and log.end() == 3
assert log.read(0) == ["a", "b", None] and log.read(1) == ["b", None] and log.read(3) == [] and log.read(0, 2) == ["a", "b"] and log.read(2, 5) == [None]
assert log.read(1, 1) == ["b"]
r = log.read(0)
r.append("junk")
assert log.read(0) == ["a", "b", None] and log.end() == 3
assert raises(ValueError, log.read, -1) and raises(ValueError, log.read, 4) and raises(ValueError, log.read, 0, 0) and raises(ValueError, log.read, 0, -2)
assert raises(TypeError, log.read, True) and raises(TypeError, log.read, "0") and raises(TypeError, log.read, 1.0) and raises(TypeError, log.read, 0, "2") and raises(TypeError, log.read, 0, True)

c = Consumer(log)
assert c.offset == 0 and c.lag() == 3
assert c.poll() == ["a", "b", None] and c.offset == 0 and c.lag() == 3
assert c.poll() == ["a", "b", None]
c.commit()
assert c.offset == 3 and c.lag() == 0 and c.poll() == []
c.commit()
assert c.offset == 3
log.append("d")
assert c.lag() == 1 and c.poll() == ["d"]
c.commit()
assert c.offset == 4 and c.lag() == 0
two = Consumer(log)
assert two.offset == 0 and two.poll(2) == ["a", "b"] and two.offset == 0
two.commit()
assert two.offset == 2 and two.lag() == 2 and c.offset == 4
assert two.poll(1) == [None]
assert two.poll() == [None, "d"]
two.commit()
assert two.offset == 4 and two.lag() == 0
three = Consumer(log)
three.poll(1)
log.append("e")
three.commit()
assert three.offset == 1 and three.lag() == 4
assert three.poll() == ["b", None, "d", "e"]
three.commit()
three.commit()
assert three.offset == 5
four = Consumer(log)
four.poll(3)
four.seek(1)
four.commit()
assert four.offset == 1
assert four.poll(1) == ["b"]
four.seek(5)
assert four.offset == 5 and four.poll() == [] and four.lag() == 0
four.seek(0)
assert four.poll(1) == ["a"] and four.lag() == 5
four.seek(0)
four.commit()
assert four.offset == 0
five = Consumer(log)
five.poll(2)
five.poll(1)
five.commit()
assert five.offset == 1
six = Consumer(log)
six.poll()
log.append("f")
six.commit()
assert six.offset == 5 and six.lag() == 1
assert raises(ValueError, c.seek, -1) and raises(ValueError, c.seek, 99) and raises(TypeError, c.seek, "1") and raises(TypeError, c.seek, True)
assert c.offset == 4
assert raises(ValueError, c.poll, 0) and raises(ValueError, c.poll, -1) and raises(TypeError, c.poll, "x")
other_log = TopicLog()
oc = Consumer(other_log)
other_log.append("only here")
assert oc.poll() == ["only here"] and Consumer(TopicLog()).poll() == [] and log.end() == 6
assert raises(TypeError, Consumer, None) and raises(TypeError, Consumer, [1, 2])''',
    solution=r'''class TopicLog:
    def __init__(self):
        self._messages = []

    def append(self, message):
        self._messages.append(message)
        return len(self._messages) - 1

    def end(self):
        return len(self._messages)

    def read(self, offset, limit=None):
        if type(offset) is not int:
            raise TypeError("offset must be an int")
        if not 0 <= offset <= len(self._messages):
            raise ValueError("offset out of range")
        if limit is not None:
            if type(limit) is not int:
                raise TypeError("limit must be an int or None")
            if limit < 1:
                raise ValueError("limit must be at least 1")
        stop = None if limit is None else offset + limit
        return self._messages[offset:stop]


class Consumer:
    def __init__(self, log):
        if not isinstance(log, TopicLog):
            raise TypeError("a consumer reads a TopicLog")
        self._log = log
        self.offset = 0
        self._pending = 0

    def poll(self, limit=None):
        messages = self._log.read(self.offset, limit)
        self._pending = len(messages)
        return messages

    def commit(self):
        self.offset += self._pending
        self._pending = 0

    def seek(self, offset):
        self._log.read(offset)
        self.offset = offset
        self._pending = 0

    def lag(self):
        return self._log.end() - self.offset''',
    explanation=r'''The log is the single source of truth and never forgets; a consumer is only a **number** pointing into it. That is what makes replay cheap: a new consumer starts at 0 and sees everything, a slow consumer simply has a bigger lag, and a crashed consumer resumes from its last committed offset. Nothing is copied per subscriber, and one slow reader cannot hold up another.

`poll` and `commit` are separate on purpose. If the offset moved at poll time, a consumer that crashed halfway through its batch would lose the messages it had not finished; moving it only at `commit`, after the work is done, gives **at-least-once** delivery, where the cost is that a batch may be seen twice and the handler has to be idempotent. Note that `commit` moves past exactly what the last poll returned, not past messages that arrived afterwards.''',
    hints=[
        r'''A message's offset is its index in a list; `append` returns the index it used.''',
        r'''`poll` should remember how many messages it returned; `commit` adds that number to the offset.''',
        r'''Let `seek` reuse `TopicLog.read` to validate the offset, then reset the pending count.''',
    ],
),
P(
    slug='pubsub-snapshot-delivery', title='Pub-Sub: Deliver From a Snapshot and Keep the Errors Apart', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Publish to a snapshot of the subscribers so a handler may unsubscribe or subscribe during delivery, and report which handlers failed without stopping the rest.',
    related=[
        {'slug': 'lld-pubsub-broker', 'why': 'The broker without the delivery report.'},
        {'slug': 'observer-event-bus', 'why': 'The Observer pattern behind it.'},
    ],
    statement=r'''Write `Bus`, a small in-memory publish-subscribe bus where one bad subscriber cannot hurt the others.

- `subscribe(topic, handler)`: `topic` is a non-empty string (`ValueError`), `handler` a callable (`TypeError`). Returns a **token**: an `int`, 1 for the first subscription, then 2, 3, and so on across all topics.
- `unsubscribe(token)`: removes that subscription and returns `True`; an unknown or already removed token returns `False`.
- `publish(topic, message)`: calls `handler(message)` for each subscriber of exactly `topic`, in the order they subscribed, and returns a report `{"delivered": n, "errors": [(token, "ExceptionName"), ...]}`.
  - Delivery goes through a **snapshot** of the subscribers taken when `publish` starts: a handler that unsubscribes someone (even itself) does not stop that subscriber from getting **this** message, and a handler that subscribes someone does not make them receive this message.
  - An exception from a handler is caught, recorded as `(token, type name)` in call order, and does not stop the others. `delivered` counts the handlers that returned normally.
  - Publishing to a topic with no subscribers is not an error: `{"delivered": 0, "errors": []}`.''',
    starter=r'''class Bus:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

bus = Bus()
got = []
t1 = bus.subscribe("news", lambda m: got.append(("a", m)))
t2 = bus.subscribe("news", lambda m: got.append(("b", m)))
t3 = bus.subscribe("sport", lambda m: got.append(("c", m)))
assert (t1, t2, t3) == (1, 2, 3)
assert bus.publish("news", "hello") == {"delivered": 2, "errors": []} and got == [("a", "hello"), ("b", "hello")]
assert bus.publish("sport", 7) == {"delivered": 1, "errors": []} and got[-1] == ("c", 7)
assert bus.publish("weather", "x") == {"delivered": 0, "errors": []}
assert bus.publish("new", "x") == {"delivered": 0, "errors": []} and bus.publish("newss", "x") == {"delivered": 0, "errors": []}
assert bus.unsubscribe(t1) is True and bus.unsubscribe(t1) is False and bus.unsubscribe(999) is False
got.clear()
assert bus.publish("news", "again") == {"delivered": 1, "errors": []} and got == [("b", "again")]
assert bus.subscribe("news", lambda m: None) == 4
def bad(m):
    raise KeyError("boom")
def worse(m):
    raise RuntimeError("worse")
order = []
e = Bus()
e.subscribe("t", lambda m: order.append("first"))
tb = e.subscribe("t", bad)
e.subscribe("t", lambda m: order.append("third"))
tw = e.subscribe("t", worse)
e.subscribe("t", lambda m: order.append("fifth"))
assert e.publish("t", 1) == {"delivered": 3, "errors": [(tb, "KeyError"), (tw, "RuntimeError")]}
assert order == ["first", "third", "fifth"]
only = Bus()
ob = only.subscribe("x", bad)
assert only.publish("x", 1) == {"delivered": 0, "errors": [(ob, "KeyError")]}
assert only.publish("x", 1) == {"delivered": 0, "errors": [(ob, "KeyError")]}
s = Bus()
seen = []
holder = {}
def self_removing(m):
    seen.append("self")
    s.unsubscribe(holder["self"])
holder["self"] = s.subscribe("t", self_removing)
holder["other"] = s.subscribe("t", lambda m: seen.append("other"))
assert s.publish("t", 1) == {"delivered": 2, "errors": []} and seen == ["self", "other"]
seen.clear()
assert s.publish("t", 2) == {"delivered": 1, "errors": []} and seen == ["other"]
k = Bus()
log = []
holder2 = {}
def kill_next(m):
    log.append("killer")
    k.unsubscribe(holder2["victim"])
k.subscribe("t", kill_next)
holder2["victim"] = k.subscribe("t", lambda m: log.append("victim"))
assert k.publish("t", 1) == {"delivered": 2, "errors": []} and log == ["killer", "victim"]
log.clear()
assert k.publish("t", 2) == {"delivered": 1, "errors": []} and log == ["killer"]
g = Bus()
late = []
def adder(m):
    late.append("adder")
    g.subscribe("t", lambda x: late.append("newcomer"))
g.subscribe("t", adder)
assert g.publish("t", 1) == {"delivered": 1, "errors": []} and late == ["adder"]
assert g.publish("t", 2) == {"delivered": 2, "errors": []} and late == ["adder", "adder", "newcomer"]
msgs = []
m = Bus()
m.subscribe("t", msgs.append)
m.publish("t", {"k": [1, 2]})
m.publish("t", None)
assert msgs == [{"k": [1, 2]}, None]
n1, n2 = Bus(), Bus()
assert n1.subscribe("t", print) == 1 and n2.subscribe("t", print) == 1
assert n2.publish("other", 1) == {"delivered": 0, "errors": []}
assert raises(ValueError, bus.subscribe, "", print) and raises(ValueError, bus.subscribe, None, print) and raises(ValueError, bus.subscribe, 5, print)
assert raises(TypeError, bus.subscribe, "t", "handler") and raises(TypeError, bus.subscribe, "t", None)
assert bus.subscribe("t", print) == 5''',
    solution=r'''class Bus:
    def __init__(self):
        self._subs = []
        self._next = 1

    def subscribe(self, topic, handler):
        if not isinstance(topic, str) or not topic:
            raise ValueError("topic must be a non-empty string")
        if not callable(handler):
            raise TypeError("handler must be callable")
        token = self._next
        self._next += 1
        self._subs.append((token, topic, handler))
        return token

    def unsubscribe(self, token):
        for index, entry in enumerate(self._subs):
            if entry[0] == token:
                del self._subs[index]
                return True
        return False

    def publish(self, topic, message):
        snapshot = [(token, handler) for token, t, handler in self._subs if t == topic]
        delivered = 0
        errors = []
        for token, handler in snapshot:
            try:
                handler(message)
                delivered += 1
            except Exception as err:
                errors.append((token, type(err).__name__))
        return {"delivered": delivered, "errors": errors}''',
    explanation=r'''If `publish` looped over the live list, a handler that unsubscribes itself (a one-shot subscriber, very common) would shift the list under the loop and silently **skip** the next subscriber. Looping over a **snapshot** taken at the start fixes that and also gives a clear rule: the set of recipients is decided when the message is published, not while it is being delivered.

The second rule is isolation. One handler raising must not stop the rest, so each call is wrapped, the failure is recorded with its token and exception name, and the caller gets a report instead of an exception. A broker that lets a bad subscriber break `publish` has made every publisher depend on the least reliable consumer, which is the exact coupling pub-sub exists to remove.''',
    hints=[
        r'''Copy the matching subscriptions into a new list before calling any handler.''',
        r'''Wrap each handler call in `try/except Exception` and record `(token, type(err).__name__)`.''',
        r'''Hand out tokens from a counter that starts at 1 and never goes back.''',
    ],
),
]
