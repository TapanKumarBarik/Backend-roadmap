# LLD 25.16 (Observer): a subject that survives callbacks that unsubscribe or fail, an observable cell with derived cells, and an event hub with priorities and one-shot handlers.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-16-observer.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/16-observer/README.md'

PROBLEMS = [
P(
    slug='observer-safe-subject', title='Observer: A Subject That Survives Its Own Observers', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Notify over a snapshot so callbacks may unsubscribe or subscribe while it runs, and keep one failing observer from stopping the others.',
    related=[
        {'slug': 'python-pattern-observer-bus', 'why': 'A small event bus built on the same idea.'},
        {'slug': 'price-feed-observer', 'why': 'Push updates to subscribers.'},
    ],
    statement=r'''Write `Subject`.

- `subscribe(callback)` adds an observer and returns an **unsubscribe function**. `callback` must be callable (`TypeError`). The same callback may be subscribed twice; it is then called twice, and each unsubscribe function removes only its own subscription. Calling an unsubscribe function a second time does nothing.
- `notify(event)` calls every observer with `event`, in subscription order, and returns a **list of the exceptions** the observers raised (in order; empty when all went well). One failing observer does **not** stop the others and `notify` itself does not raise.
- `notify` works on a **snapshot** of the observers taken when it starts: an observer that unsubscribes itself (or another) while it runs does not break the loop, and the observers removed by it are still called in this round (a change takes effect from the next `notify`). An observer subscribed during a notify is **not** called in that round.
- `count()` is the number of subscriptions now.

**Example**

```python
s = Subject()
off = s.subscribe(print)
s.notify("hello")    # prints hello, returns []
off()
s.count()            # 0
```''',
    starter=r'''class Subject:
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
s = Subject()
assert s.count() == 0 and s.notify("nobody") == []
a = lambda e: log.append(("a", e))
b = lambda e: log.append(("b", e))
off_a = s.subscribe(a)
off_b = s.subscribe(b)
assert callable(off_a) and s.count() == 2
assert s.notify(1) == [] and log == [("a", 1), ("b", 1)]
off_a()
assert s.count() == 1
off_a()
assert s.count() == 1
log.clear()
s.notify(2)
assert log == [("b", 2)]
off_b()
assert s.count() == 0 and s.notify(3) == [] and log == [("b", 2)]
log.clear()
t = Subject()
first = t.subscribe(a)
second = t.subscribe(a)
assert t.count() == 2
t.notify("x")
assert log == [("a", "x"), ("a", "x")]
first()
log.clear()
t.notify("y")
assert log == [("a", "y")] and t.count() == 1
first()
assert t.count() == 1
second()
assert t.count() == 0
log.clear()
u = Subject()
handles = {}
def once(event):
    log.append(("once", event))
    handles["once"]()
handles["once"] = u.subscribe(once)
u.subscribe(lambda e: log.append(("after", e)))
assert u.notify("n1") == [] and log == [("once", "n1"), ("after", "n1")]
log.clear()
u.notify("n2")
assert log == [("after", "n2")] and u.count() == 1
log.clear()
v = Subject()
handles = {}
def remove_next(event):
    log.append("first")
    handles["next"]()
handles["first"] = v.subscribe(remove_next)
handles["next"] = v.subscribe(lambda e: log.append("second"))
v.notify(0)
assert log == ["first", "second"] and v.count() == 1
log.clear()
log.clear()
v.notify(0)
assert log == ["first"]
w = Subject()
def adder(event):
    log.append("adder")
    w.subscribe(lambda e: log.append("late"))
w.subscribe(adder)
log.clear()
w.notify(0)
assert log == ["adder"] and w.count() == 2
log.clear()
w.notify(0)
assert log == ["adder", "late"] and w.count() == 3
x = Subject()
def bad1(e):
    raise ValueError("one")
def bad2(e):
    raise KeyError("two")
x.subscribe(bad1)
x.subscribe(lambda e: log.append("ok1"))
x.subscribe(bad2)
x.subscribe(lambda e: log.append("ok2"))
log.clear()
errors = x.notify("e")
assert log == ["ok1", "ok2"] and len(errors) == 2
assert type(errors[0]) is ValueError and str(errors[0]) == "one" and type(errors[1]) is KeyError
assert isinstance(errors, list)
for bad in (None, 5, "callback"):
    assert raises(TypeError, Subject().subscribe, bad), bad
y, z = Subject(), Subject()
y.subscribe(a)
assert z.count() == 0 and y.count() == 1''',
    solution=r'''class Subject:
    def __init__(self):
        self._subscriptions = []

    def subscribe(self, callback):
        if not callable(callback):
            raise TypeError("an observer must be callable")
        token = [callback]
        self._subscriptions.append(token)

        def unsubscribe():
            for index, existing in enumerate(self._subscriptions):
                if existing is token:
                    del self._subscriptions[index]
                    return

        return unsubscribe

    def notify(self, event):
        errors = []
        for token in list(self._subscriptions):
            try:
                token[0](event)
            except Exception as error:
                errors.append(error)
        return errors

    def count(self):
        return len(self._subscriptions)''',
    explanation=r'''Two things go wrong in a naive subject. If `notify` loops over the live list and an observer removes itself, Python skips the next observer without any error: the classic "lapsed listener" bug in reverse. Looping over a **snapshot** (`list(...)`) fixes it, and it also gives the clean rule that a change made during a notify applies from the next one.

The second problem is trust. The subject does not know its observers, so one of them raising must not decide whether the others hear the event. Collecting the exceptions and returning them gives the caller the information without breaking the loop. The unsubscribe function compares the stored **token** by identity, not the callback by equality, which is why subscribing the same function twice works and each handle removes exactly its own entry.''',
    hints=[
        r'''Store each subscription as its own small object (even a one-item list) and remove it by identity.''',
        r'''Loop over `list(self._subscriptions)` so the live list can change while you loop.''',
        r'''Wrap each call in `try/except Exception` and append the exception to the result.''',
    ],
),
P(
    slug='observer-observable-cell', title='Observer: An Observable Cell With Derived Cells', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='A value that tells its watchers only when it really changes, and derived cells that follow it, the idea behind reactive spreadsheets and UI state.',
    related=[
        {'slug': 'lld-stock-ticker', 'why': 'Many observers of one changing value.'},
        {'slug': 'python-pattern-observer-bus', 'why': 'The same idea through an event bus.'},
    ],
    statement=r'''Write `Cell`, a value that can be watched.

- `Cell(value)` starts with `value`. `cell.value` reads it.
- `set(new)` stores `new`. If `new == self.value` it does nothing and returns `False`. Otherwise it stores the value **first**, then calls every watcher as `watcher(old, new)` in the order they were added, and returns `True`.
- `watch(watcher)` adds a watcher (`TypeError` if not callable) and returns an unsubscribe function; calling it twice is harmless.
- `map(fn)` returns a **derived** cell whose value is `fn(source value)` now and is recomputed whenever the source changes. A derived cell notifies its own watchers only when its computed value really changes. You can map a derived cell again. `map` needs a callable (`TypeError`).
- Calling `set` on a derived cell raises `RuntimeError`.
- If a watcher raises, the error reaches the caller of `set`; the cell already holds the new value.

**Example**

```python
price = Cell(10)
doubled = price.map(lambda p: p * 2)
price.set(15)
doubled.value    # 30
```''',
    starter=r'''class Cell:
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
c = Cell(10)
assert c.value == 10
off = c.watch(lambda old, new: log.append(("w1", old, new)))
c.watch(lambda old, new: log.append(("w2", old, new)))
assert c.set(15) is True and c.value == 15 and log == [("w1", 10, 15), ("w2", 10, 15)]
log.clear()
assert c.set(15) is False and log == []
assert c.set(15.0) is False and c.value == 15 and type(c.value) is int
off()
off()
assert c.set(20) is True and log == [("w2", 15, 20)]
log.clear()
seen = []
d = Cell(1)
d.watch(lambda old, new: seen.append(d.value))
d.set(2)
assert seen == [2]
e = Cell("a")
assert e.set("") is True and e.value == "" and e.set("") is False
f = Cell(None)
assert f.set(0) is True and f.set(None) is True and f.value is None
g = Cell(10)
doubled = g.map(lambda p: p * 2)
assert doubled.value == 20
dlog = []
doubled.watch(lambda old, new: dlog.append((old, new)))
g.set(15)
assert doubled.value == 30 and dlog == [(20, 30)]
g.set(15)
assert dlog == [(20, 30)]
sign = g.map(lambda p: p > 0)
slog = []
sign.watch(lambda old, new: slog.append((old, new)))
g.set(7)
assert sign.value is True and slog == []
g.set(-1)
assert sign.value is False and slog == [(True, False)]
chain = g.map(lambda p: p + 1).map(lambda p: p * 10)
assert chain.value == 0
g.set(4)
assert chain.value == 50 and doubled.value == 8
parity = g.map(lambda p: p % 2)
plog = []
parity.watch(lambda old, new: plog.append(new))
g.set(6)
g.set(8)
g.set(9)
assert plog == [1] and parity.value == 1
assert raises(RuntimeError, doubled.set, 1) and raises(RuntimeError, chain.set, 99) and doubled.value == 18
assert g.set(8) is True
h = Cell(1)
def angry(old, new):
    raise ValueError("watcher failed")
h.watch(angry)
later = []
h.watch(lambda old, new: later.append(new))
assert raises(ValueError, h.set, 2) and h.value == 2 and later == []
k = Cell(0)
klog = []
hk = {}
hk["a"] = k.watch(lambda o, n: (klog.append("a"), hk["a"]()))
k.watch(lambda o, n: klog.append("b"))
k.set(1)
assert klog == ["a", "b"]
k.set(2)
assert klog == ["a", "b", "b"]
order = []
m = Cell(0)
m.watch(lambda o, n: order.append("1"))
off2 = m.watch(lambda o, n: order.append("2"))
off2()
m.set(1)
assert order == ["1"]
i = Cell(0)
m1 = i.map(lambda v: v + 1)
m2 = i.map(lambda v: v + 2)
i.set(5)
assert (m1.value, m2.value) == (6, 7) and m1 is not m2
for bad in (None, 5, "f"):
    assert raises(TypeError, Cell(1).watch, bad), bad
    assert raises(TypeError, Cell(1).map, bad), bad''',
    solution=r'''class Cell:
    def __init__(self, value):
        self._value = value
        self._watchers = []
        self._derived = False

    @property
    def value(self):
        return self._value

    def watch(self, watcher):
        if not callable(watcher):
            raise TypeError("a watcher must be callable")
        token = [watcher]
        self._watchers.append(token)

        def unwatch():
            for index, existing in enumerate(self._watchers):
                if existing is token:
                    del self._watchers[index]
                    return

        return unwatch

    def set(self, new):
        if self._derived:
            raise RuntimeError("a derived cell is read-only")
        return self._update(new)

    def _update(self, new):
        if new == self._value:
            return False
        old = self._value
        self._value = new
        for token in list(self._watchers):
            token[0](old, new)
        return True

    def map(self, fn):
        if not callable(fn):
            raise TypeError("fn must be callable")
        child = Cell(fn(self._value))
        child._derived = True
        self.watch(lambda old, new: child._update(fn(new)))
        return child''',
    explanation=r'''The cell shows the three things that make an observer useful instead of noisy. It notifies **only on a real change** (`new == self.value`), so watchers are not woken for nothing. It stores the new value **before** it calls the watchers, so a watcher that reads `cell.value` sees the value it was told about. And a derived cell is just another observer of the source that feeds its own `_update`, which applies the same "only on change" rule: that is why `sign` stays quiet while the number moves from 7 to 15 but the sign does not change.

Derived cells are read-only on purpose. If you could `set` one, its value would disagree with its source until the next change, and the dependency would silently run backwards. This small mechanism is the core of reactive UI state and of spreadsheet recalculation.''',
    hints=[
        r'''Split `set` (public, refuses derived cells) from `_update` (compares, stores, notifies) so a derived cell can be updated by its source.''',
        r'''Assign `self._value = new` before the loop over the watchers.''',
        r'''`map` creates a child cell and adds a watcher on the source that calls `child._update(fn(new))`.''',
    ],
),
P(
    slug='observer-priority-hub', title='Observer: An Event Hub With Priorities and One-Shot Handlers', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Handlers run by priority then by arrival, a once-handler is consumed before it runs, and an emit that triggers another emit stays correct.',
    related=[
        {'slug': 'lld-pubsub-broker', 'why': 'Topics on top of observers.'},
        {'slug': 'event-bus', 'why': 'A plain event bus to compare with.'},
    ],
    statement=r'''Write `EventHub`.

- `on(event, handler, priority=0)` and `once(event, handler, priority=0)` register a handler for the event name and return an **unsubscribe function** (calling it twice is harmless). `event` is a non-empty string (`ValueError`); `handler` is callable (`TypeError`); `priority` is an `int` that is not a `bool` (`ValueError`).
- `emit(event, payload=None)` calls the handlers of that event as `handler(payload)` and returns **how many** it called (0 when nobody listens). Order: **higher priority first**; handlers with the same priority run in the order they were registered.
- A `once` handler runs for one emit only: it is removed **before** any handler of that emit runs, so an emit started by a handler (for the same event) does not call it again.
- `emit` works on a snapshot taken when it starts: handlers added during it wait for the next emit; handlers removed during it still run in this one.
- Errors raised by a handler pass through to the caller of `emit` and stop that emit; the `once` handlers that were already consumed stay consumed.
- `listeners(event)` is the number of handlers registered now for that event.

**Example**

```python
hub = EventHub()
hub.on("save", audit, priority=5)
hub.once("save", notify_user)
hub.emit("save", doc)    # 2
```''',
    starter=r'''class EventHub:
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
def mk(name):
    return lambda payload: log.append((name, payload))

hub = EventHub()
assert hub.emit("none") == 0 and hub.listeners("none") == 0
hub.on("e", mk("low1"))
hub.on("e", mk("high"), priority=5)
hub.on("e", mk("low2"))
hub.on("e", mk("mid"), priority=1)
hub.on("e", mk("neg"), priority=-1)
hub.on("other", mk("other"))
assert hub.listeners("e") == 5 and hub.listeners("other") == 1
assert hub.emit("e", "p") == 5
assert log == [("high", "p"), ("mid", "p"), ("low1", "p"), ("low2", "p"), ("neg", "p")]
log.clear()
assert hub.emit("e") == 5 and log[0] == ("high", None)
log.clear()
h2 = EventHub()
h2.once("e", mk("once"))
h2.on("e", mk("keep"))
assert h2.listeners("e") == 2
assert h2.emit("e", 1) == 2 and log == [("once", 1), ("keep", 1)]
assert h2.listeners("e") == 1
log.clear()
assert h2.emit("e", 2) == 1 and log == [("keep", 2)]
h3 = EventHub()
depth = []
def reentrant(payload):
    depth.append(payload)
    if payload < 3:
        h3.emit("e", payload + 1)
h3.once("e", reentrant)
h3.on("e", lambda p: depth.append(("seen", p)))
assert h3.emit("e", 1) == 2
assert depth == [1, ("seen", 2), ("seen", 1)]
off_once = EventHub()
hits = []
off = off_once.once("e", lambda p: hits.append(p))
off()
off()
assert off_once.emit("e", 1) == 0 and hits == []
h4 = EventHub()
log.clear()
off_a = h4.on("e", mk("a"))
h4.on("e", mk("b"))
def remover(payload):
    off_a()
h4.on("e", remover, priority=9)
assert h4.emit("e", 1) == 3 and log == [("a", 1), ("b", 1)]
log.clear()
assert h4.emit("e", 2) == 2 and log == [("b", 2)]
h5 = EventHub()
log.clear()
def adder(payload):
    h5.on("e", mk("late"))
h5.on("e", adder)
assert h5.emit("e", 1) == 1 and log == [] and h5.listeners("e") == 2
assert h5.emit("e", 2) == 2 and ("late", 2) in log
h6 = EventHub()
log.clear()
def boom(payload):
    raise ValueError("handler failed")
h6.once("e", mk("first"), priority=3)
h6.once("e", boom, priority=2)
h6.on("e", mk("never"), priority=1)
assert raises(ValueError, h6.emit, "e", 1) and log == [("first", 1)]
assert h6.listeners("e") == 1
log.clear()
assert h6.emit("e", 2) == 1 and log == [("never", 2)]
h7 = EventHub()
h7.on("e", mk("x"))
off = h7.on("e", mk("x"))
assert h7.listeners("e") == 2
off()
assert h7.listeners("e") == 1
for bad in ("", None, 5):
    assert raises(ValueError, h7.on, bad, mk("x")), bad
    assert raises(ValueError, h7.once, bad, mk("x")), bad
for bad in (None, 5, "f"):
    assert raises(TypeError, h7.on, "e", bad), bad
    assert raises(TypeError, h7.once, "e", bad), bad
for bad in (1.5, "1", None, True):
    assert raises(ValueError, h7.on, "e", mk("x"), bad), bad
    assert raises(ValueError, h7.once, "e", mk("x"), bad), bad
assert h7.listeners("e") == 1''',
    solution=r'''class EventHub:
    def __init__(self):
        self._entries = {}
        self._seq = 0

    def _register(self, event, handler, priority, once):
        if type(event) is not str or not event:
            raise ValueError("event must be a non-empty string")
        if not callable(handler):
            raise TypeError("handler must be callable")
        if type(priority) is not int:
            raise ValueError("priority must be an int")
        self._seq += 1
        entry = (-priority, self._seq, handler, once)
        self._entries.setdefault(event, []).append(entry)

        def unsubscribe():
            entries = self._entries.get(event, [])
            if entry in entries:
                entries.remove(entry)

        return unsubscribe

    def on(self, event, handler, priority=0):
        return self._register(event, handler, priority, False)

    def once(self, event, handler, priority=0):
        return self._register(event, handler, priority, True)

    def emit(self, event, payload=None):
        entries = self._entries.get(event, [])
        snapshot = sorted(entries)
        for entry in snapshot:
            if entry[3]:
                entries.remove(entry)
        for _, _, handler, _ in snapshot:
            handler(payload)
        return len(snapshot)

    def listeners(self, event):
        return len(self._entries.get(event, []))''',
    explanation=r'''Ordering is solved by one sort key: `(-priority, sequence)`. Negating the priority puts the highest first, and a global sequence number turns "same priority" into "registered first runs first", so you never need a stable-sort assumption or a second list.

The `once` rule is where hand-written hubs break. If the hub removes a one-shot handler **after** calling it, a handler that emits the same event again calls it a second time (the test builds exactly that). Removing the consumed handlers from the registry **before** running anything fixes it, and it also means the handler is gone even when a later handler raises. The snapshot gives the same stability as in the plain subject: handlers added during an emit wait for the next one.''',
    hints=[
        r'''Store `(-priority, sequence, handler, once)` tuples: sorting them gives the run order for free.''',
        r'''Remove the `once` entries from the registry first, then run the snapshot.''',
        r'''Unsubscribing should remove that exact entry; check it is still there so a second call does nothing.''',
    ],
),
]
