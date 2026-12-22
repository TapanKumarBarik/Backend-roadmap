# LLD 34.5 (Dependency Inversion): a cache that takes its clock as a dependency, a composition root that wires named parts, and an adapter from a vendor SDK to a port the policy owns.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-34-05-dip.py
LECTURE = 'lld/34-solid-in-depth/05-dependency-inversion-principle/README.md'

PROBLEMS = [
P(
    slug='dip-ttl-cache-clock', title='DIP: A Cache That Is Handed the Clock', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a time-to-live cache that never calls time.time() itself: it takes a clock function, so a test moves time by assigning a number.',
    related=[
        {'slug': 'static-injected-clock', 'why': 'Another class that is handed its clock.'},
        {'slug': 'di-rate-limiter-injected-clock', 'why': 'The same idea in a rate limiter.'},
    ],
    statement=r'''A cache that calls `time.time()` inside cannot be tested without sleeping. Make time a **dependency**: the cache is given a `clock`, a function that returns the current time as a number.

`TtlCache(clock, ttl)`

- `clock` must be callable (`TypeError`). `ttl` must be an `int` or `float` that is not a `bool` (`TypeError`) and greater than 0 (`ValueError`).
- `set(key, value, ttl=None)`: stores the value, which expires `ttl` after **now**. A `ttl` given here replaces the default for this key, with the same checks. Setting a key again replaces the value and restarts its time.
- `get(key, default=None)`: the value, or `default` if the key is missing or **expired**. An entry is expired when `clock() >= stored_at + ttl` (the exact moment of expiry already counts as expired). Reading an expired key removes it.
- `len(cache)`: the number of entries that are **not** expired.
- `purge()`: removes every expired entry and returns how many it removed.

The cache must use only the `clock` it was given.

**Example**

```python
now = [0]
cache = TtlCache(lambda: now[0], ttl=10)
cache.set("a", 1)
now[0] = 9;  cache.get("a")     # 1
now[0] = 10; cache.get("a")     # None
```''',
    starter=r'''class TtlCache:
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
    def __init__(self, now=0):
        self.now = now

    def __call__(self):
        return self.now

clock = Clock()
c = TtlCache(clock, ttl=10)
assert len(c) == 0 and c.get("a") is None and c.get("a", "d") == "d" and c.purge() == 0
assert c.set("a", 1) is None
assert c.get("a") == 1 and len(c) == 1
clock.now = 9
assert c.get("a") == 1 and len(c) == 1
clock.now = 10
assert c.get("a") is None and c.get("a", "gone") == "gone" and len(c) == 0
clock.now = 20
c.set("b", 2)
clock.now = 25
c.set("b", 22)
clock.now = 31
assert c.get("b") == 22
clock.now = 35
assert c.get("b") is None
clock.now = 100
c.set("short", "s", ttl=2)
c.set("long", "l", ttl=50)
c.set("plain", "p")
clock.now = 101
assert c.get("short") == "s" and c.get("long") == "l" and c.get("plain") == "p" and len(c) == 3
clock.now = 102
assert c.get("short") is None and c.get("long") == "l" and c.get("plain") == "p" and len(c) == 2
clock.now = 110
assert c.get("plain") is None and c.get("long") == "l"
c.set("zero", 0)
c.set("none", None)
c.set("empty", "")
assert c.get("zero", "d") == 0 and c.get("empty", "d") == "" and c.get("none", "d") is None
assert len(c) == 4
clock.now = 150
c.set("p1", 1)
c.set("p2", 2)
c.set("p3", 3, ttl=100)
clock.now = 160
assert c.purge() == 6 and c.purge() == 0
assert len(c) == 1 and c.get("p3") == 3
d = TtlCache(Clock(5), ttl=1.5)
d.set("k", "v")
assert d.get("k") == "v"
e_clock = Clock(0)
e = TtlCache(e_clock, 0.5)
e.set("k", 1)
e_clock.now = 0.5
assert e.get("k") is None
f_clock = Clock(0)
f = TtlCache(f_clock, 10)
f.set("x", 1)
f.set("y", 2, ttl=3)
f_clock.now = 5
assert f.purge() == 1 and f.get("x") == 1 and len(f) == 1
assert f.purge() == 0
h_clock = Clock(0)
h = TtlCache(h_clock, 50)
h.set("a", 1, ttl=5)
h.set("b", 2)
h_clock.now = 10
assert len(h) == 1 and h.get("b") == 2
g_clock = Clock(0)
g1, g2 = TtlCache(g_clock, 10), TtlCache(g_clock, 10)
g1.set("only", 1)
assert g2.get("only") is None and len(g2) == 0 and len(g1) == 1
assert raises(TypeError, TtlCache, "clock", 10) and raises(TypeError, TtlCache, None, 10)
assert raises(TypeError, TtlCache, clock, "10") and raises(TypeError, TtlCache, clock, True) and raises(TypeError, TtlCache, clock, None)
assert raises(ValueError, TtlCache, clock, 0) and raises(ValueError, TtlCache, clock, -1) and raises(ValueError, TtlCache, clock, 0.0)
assert raises(ValueError, c.set, "k", 1, 0) and raises(ValueError, c.set, "k", 1, -5) and raises(TypeError, c.set, "k", 1, "9") and raises(TypeError, c.set, "k", 1, True)
assert c.get("k") is None''',
    solution=r'''class TtlCache:
    def __init__(self, clock, ttl):
        if not callable(clock):
            raise TypeError("clock must be callable")
        self._clock = clock
        self._ttl = self._check_ttl(ttl)
        self._data = {}

    @staticmethod
    def _check_ttl(ttl):
        if type(ttl) not in (int, float):
            raise TypeError("ttl must be a number")
        if ttl <= 0:
            raise ValueError("ttl must be positive")
        return ttl

    def set(self, key, value, ttl=None):
        life = self._ttl if ttl is None else self._check_ttl(ttl)
        self._data[key] = (value, self._clock() + life)

    def _live(self, key):
        entry = self._data.get(key)
        if entry is None:
            return None
        if self._clock() >= entry[1]:
            del self._data[key]
            return None
        return entry

    def get(self, key, default=None):
        entry = self._live(key)
        return default if entry is None else entry[0]

    def __len__(self):
        return sum(1 for key in list(self._data) if self._live(key) is not None)

    def purge(self):
        removed = 0
        for key in list(self._data):
            if self._live(key) is None:
                removed += 1
        return removed''',
    explanation=r'''If the cache called `time.time()` itself, the only way to test expiry would be `sleep(10)`, and the result would depend on how loaded the machine is. The cache needs **time**, not the module that happens to provide it, so it asks for a `clock` function in the constructor. In production you pass `time.monotonic`; in a test you pass a few lines that return a number you control, and a ten-second expiry takes a microsecond.

That is the whole of Dependency Inversion for this class: the policy ("an entry lives for `ttl`") depends on an abstraction it defines ("something I can call to get the time"), and the real clock is plugged in from outside. Note the boundary rule is part of the policy and needs a test of its own: an entry is dead **at** `stored_at + ttl`, not after it.''',
    hints=[
        r'''Store the expiry time (`clock() + ttl`) with each value, and compare `clock() >= expiry`.''',
        r'''Make one helper that returns a live entry or removes an expired one; `get`, `len` and `purge` can all use it.''',
        r'''Validate `ttl` in one place and use it both in the constructor and in `set`.''',
    ],
),
P(
    slug='dip-composition-root', title='DIP: Wire the Parts at the Edge, Not Inside the Class', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a service that receives its store and notifier, and one build function that picks the real parts by name from a config, the only place that knows the concrete types.',
    related=[
        {'slug': 'python-solid-dip-notification-port', 'why': 'Inject a notification port.'},
        {'slug': 'order-processor-di', 'why': 'A processor built from injected parts.'},
    ],
    statement=r'''Business code should not create its own collaborators. Write the service so it **receives** them, and one function that wires the real parts from a config.

**`App(store, notifier)`**

- `store` must have the methods `has(user)` and `add(user)`; `notifier` must have `notify(user, text)`. If either object lacks a method, raise `TypeError`. `App` never creates a store or a notifier itself.
- `register(user)`: `user` is a non-empty string (`ValueError`). If the store already `has` the user, raise `ValueError` and send nothing. Otherwise `add` the user to the store, then call `notifier.notify(user, "welcome " + user)`, and return `True`.
- If `notify` raises, the exception reaches the caller, but the user **stays registered**.

**`build_app(config, factories)`**: the composition root.

- `config` is a dict with the keys `"store"` and `"notifier"`, each a name (`ValueError` if a key is missing).
- `factories` is `{"store": {name: factory}, "notifier": {name: factory}}`; a factory is called with no arguments and returns a new part.
- Return `App(store, notifier)` built from the named factories. A name with no factory raises `ValueError` whose message contains the name. Every call builds **new** parts.''',
    starter=r'''class App:
    ...


def build_app(config, factories):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class MemoryStore:
    def __init__(self):
        self.users = []

    def has(self, user):
        return user in self.users

    def add(self, user):
        self.users.append(user)

class RecordingNotifier:
    def __init__(self):
        self.sent = []

    def notify(self, user, text):
        self.sent.append((user, text))

class FailingNotifier:
    def notify(self, user, text):
        raise RuntimeError("mail down")

store, notifier = MemoryStore(), RecordingNotifier()
app = App(store, notifier)
assert app.register("ann") is True
assert store.users == ["ann"] and notifier.sent == [("ann", "welcome ann")]
assert app.register("bob") is True and notifier.sent[-1] == ("bob", "welcome bob") and store.users == ["ann", "bob"]
assert raises(ValueError, app.register, "ann") and notifier.sent == [("ann", "welcome ann"), ("bob", "welcome bob")] and store.users == ["ann", "bob"]
assert raises(ValueError, app.register, "") and raises(ValueError, app.register, None) and raises(ValueError, app.register, 7)
assert store.users == ["ann", "bob"] and len(notifier.sent) == 2
s2 = MemoryStore()
bad = App(s2, FailingNotifier())
assert raises(RuntimeError, bad.register, "cy") and s2.users == ["cy"]
assert raises(ValueError, bad.register, "cy")
class NoHas:
    def add(self, user): pass
class NoAdd:
    def has(self, user): return False
class NoNotify:
    pass
assert raises(TypeError, App, NoHas(), RecordingNotifier()) and raises(TypeError, App, NoAdd(), RecordingNotifier())
assert raises(TypeError, App, MemoryStore(), NoNotify()) and raises(TypeError, App, MemoryStore(), None) and raises(TypeError, App, None, RecordingNotifier())

made = []
def make_store():
    made.append("store")
    return MemoryStore()
def make_notifier():
    made.append("notifier")
    return RecordingNotifier()
def make_quiet():
    return RecordingNotifier()
factories = {"store": {"memory": make_store}, "notifier": {"recording": make_notifier, "failing": FailingNotifier}}
cfg = {"store": "memory", "notifier": "recording"}
built = build_app(cfg, factories)
assert isinstance(built, App) and made == ["store", "notifier"]
assert built.register("zed") is True
again = build_app(cfg, factories)
assert made == ["store", "notifier", "store", "notifier"] and again.register("zed") is True
failing = build_app({"store": "memory", "notifier": "failing"}, factories)
assert raises(RuntimeError, failing.register, "q")
assert raises(ValueError, build_app, {"store": "disk", "notifier": "recording"}, factories)
assert raises(ValueError, build_app, {"store": "memory", "notifier": "sms"}, factories)
try:
    build_app({"store": "disk", "notifier": "recording"}, factories)
except ValueError as err:
    assert "disk" in str(err)
try:
    build_app({"store": "memory", "notifier": "sms"}, factories)
except ValueError as err:
    assert "sms" in str(err)
assert raises(ValueError, build_app, {"store": "memory"}, factories) and raises(ValueError, build_app, {"notifier": "recording"}, factories) and raises(ValueError, build_app, {}, factories)
assert raises(ValueError, build_app, {"store": "memory", "notifier": "recording"}, {"store": {"memory": make_store}, "notifier": {}})
assert raises(ValueError, build_app, {"store": "memory", "notifier": "recording"}, {"store": {}, "notifier": {"recording": make_notifier}})
assert raises(ValueError, build_app, {"store": "memory", "notifier": "recording"}, {})''',
    solution=r'''class App:
    def __init__(self, store, notifier):
        if not (callable(getattr(store, "has", None)) and callable(getattr(store, "add", None))):
            raise TypeError("store needs has(user) and add(user)")
        if not callable(getattr(notifier, "notify", None)):
            raise TypeError("notifier needs notify(user, text)")
        self._store = store
        self._notifier = notifier

    def register(self, user):
        if not isinstance(user, str) or not user:
            raise ValueError("user must be a non-empty string")
        if self._store.has(user):
            raise ValueError("already registered")
        self._store.add(user)
        self._notifier.notify(user, "welcome " + user)
        return True


def build_app(config, factories):
    parts = {}
    for kind in ("store", "notifier"):
        if kind not in config:
            raise ValueError("config needs " + kind)
        name = config[kind]
        factory = factories.get(kind, {}).get(name)
        if factory is None:
            raise ValueError("unknown " + kind + ": " + str(name))
        parts[kind] = factory()
    return App(parts["store"], parts["notifier"])''',
    explanation=r'''`App` is the high-level policy: "a user registers once and gets a welcome message". It depends on two **abstractions it defines by use** (`has/add` and `notify`) and never says `MemoryStore()` or `SmtpMailer()`. That is what makes the first group of tests possible: a recording fake stands in for the mail server, and a failing one proves what happens when mail is down.

Somebody still has to create the real parts, and that is the **composition root**: `build_app` is the one place that knows which concrete classes exist. Keeping all of the `new` calls there means the rest of the program never changes when a part is swapped, and a wrong config name fails at start-up with a clear message instead of deep inside a request.''',
    hints=[
        r'''Check the three methods with `callable(getattr(obj, "name", None))`.''',
        r'''Add the user to the store before you notify, so a failing notifier leaves the user registered.''',
        r'''In `build_app`, loop over `("store", "notifier")`, look the factory up by name, and include the name in the error.''',
    ],
),
P(
    slug='dip-vendor-sms-adapter', title='DIP: An Adapter From a Vendor SDK to a Port You Own', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='The alert policy defines the sender it needs; write the adapter that makes a differently shaped vendor SDK fit that port, translating its replies into the policy errors.',
    related=[
        {'slug': 'python-solid-dip-notification-port', 'why': 'The notification port, without a vendor.'},
        {'slug': 'notification-dispatcher', 'why': 'Sending through several channels.'},
    ],
    statement=r'''The **policy** says what it needs: a sender with `send(user, text)` that returns a message id and raises `DeliveryError` when delivery fails. A vendor SDK has a different shape. Write the adapter, and the policy that uses the port.

**`DeliveryError(Exception)`**: defined by you; part of the port.

**`VendorAdapter(sdk)`**: `sdk.push(payload)` takes a dict and returns a dict.

- `send(user, text)`: `user` and `text` must be non-empty strings (`ValueError`). Call `sdk.push({"to": user, "body": text})`. If the reply has `"status": "ok"`, return the reply's `"id"`. Any other status raises `DeliveryError` with the reply's `"reason"` (or `"unknown"`) in the message. If `sdk.push` itself raises any exception, raise `DeliveryError` as well.

**`AlertService(sender)`** (the policy; it knows nothing of the vendor)

- `alert(users, text)`: for each user in order call `sender.send(user, text)`, and return a list of `(user, "sent")` or `(user, "failed")` pairs. A `DeliveryError` for one user does not stop the others. Any other exception is a bug and is **not** caught. `users` must be a list or tuple (`TypeError`); an empty one gives `[]`.''',
    starter=r'''class DeliveryError(Exception):
    pass


class VendorAdapter:
    ...


class AlertService:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class FakeSdk:
    def __init__(self, replies=None):
        self.payloads = []
        self.replies = list(replies or [])

    def push(self, payload):
        self.payloads.append(payload)
        if self.replies:
            reply = self.replies.pop(0)
            if isinstance(reply, Exception):
                raise reply
            return reply
        return {"status": "ok", "id": "m" + str(len(self.payloads))}

sdk = FakeSdk()
adapter = VendorAdapter(sdk)
assert adapter.send("ann", "hi") == "m1" and adapter.send("bob", "yo") == "m2"
assert sdk.payloads == [{"to": "ann", "body": "hi"}, {"to": "bob", "body": "yo"}]
rej = VendorAdapter(FakeSdk([{"status": "rejected", "reason": "blocked"}]))
try:
    rej.send("ann", "hi")
    assert False
except DeliveryError as err:
    assert "blocked" in str(err)
anon = VendorAdapter(FakeSdk([{"status": "error"}]))
try:
    anon.send("ann", "hi")
    assert False
except DeliveryError as err:
    assert "unknown" in str(err)
assert raises(DeliveryError, VendorAdapter(FakeSdk([{"status": "queued", "id": "q1"}])).send, "a", "b")
assert raises(DeliveryError, VendorAdapter(FakeSdk([{"id": "x"}])).send, "a", "b")
assert raises(DeliveryError, VendorAdapter(FakeSdk([RuntimeError("timeout")])).send, "a", "b")
assert raises(DeliveryError, VendorAdapter(FakeSdk([ConnectionError("down")])).send, "a", "b")
assert issubclass(DeliveryError, Exception)
assert raises(ValueError, adapter.send, "", "hi") and raises(ValueError, adapter.send, "ann", "") and raises(ValueError, adapter.send, None, "hi") and raises(ValueError, adapter.send, "ann", 5)
assert len(sdk.payloads) == 2

class FakeSender:
    def __init__(self, fail_for=(), crash_for=()):
        self.fail_for, self.crash_for, self.calls = fail_for, crash_for, []

    def send(self, user, text):
        self.calls.append((user, text))
        if user in self.fail_for:
            raise DeliveryError("no")
        if user in self.crash_for:
            raise KeyError("bug")
        return "id-" + user

svc = AlertService(FakeSender())
assert svc.alert(["a", "b"], "fire") == [("a", "sent"), ("b", "sent")]
assert svc.alert([], "fire") == [] and svc.alert(("z",), "t") == [("z", "sent")]
sender = FakeSender(fail_for=("b",))
mixed = AlertService(sender)
assert mixed.alert(["a", "b", "c"], "go") == [("a", "sent"), ("b", "failed"), ("c", "sent")]
assert sender.calls == [("a", "go"), ("b", "go"), ("c", "go")]
assert AlertService(FakeSender(fail_for=("a", "b"))).alert(["a", "b"], "x") == [("a", "failed"), ("b", "failed")]
assert raises(KeyError, AlertService(FakeSender(crash_for=("b",))).alert, ["a", "b", "c"], "x")
assert raises(TypeError, svc.alert, "ab", "x") and raises(TypeError, svc.alert, None, "x") and raises(TypeError, svc.alert, {"a"}, "x")
real = AlertService(VendorAdapter(FakeSdk([{"status": "ok", "id": "1"}, {"status": "rejected", "reason": "x"}, RuntimeError("t")])))
assert real.alert(["u1", "u2", "u3"], "hello") == [("u1", "sent"), ("u2", "failed"), ("u3", "failed")]
assert real.alert(["u4"], "hello") == [("u4", "sent")]''',
    solution=r'''class DeliveryError(Exception):
    pass


class VendorAdapter:
    def __init__(self, sdk):
        self._sdk = sdk

    def send(self, user, text):
        if not isinstance(user, str) or not user:
            raise ValueError("user must be a non-empty string")
        if not isinstance(text, str) or not text:
            raise ValueError("text must be a non-empty string")
        try:
            reply = self._sdk.push({"to": user, "body": text})
        except Exception as err:
            raise DeliveryError("vendor failed: " + str(err))
        if reply.get("status") != "ok":
            raise DeliveryError("rejected: " + str(reply.get("reason", "unknown")))
        return reply["id"]


class AlertService:
    def __init__(self, sender):
        self._sender = sender

    def alert(self, users, text):
        if not isinstance(users, (list, tuple)):
            raise TypeError("users must be a list or a tuple")
        results = []
        for user in users:
            try:
                self._sender.send(user, text)
                results.append((user, "sent"))
            except DeliveryError:
                results.append((user, "failed"))
        return results''',
    explanation=r'''Look at who owns the interface. The vendor's `push(payload)` is shaped by the vendor; if `AlertService` called it directly, the policy would depend on a detail it does not control, and every vendor change would reach the business code. So the **policy** defines what it needs (`send(user, text)` and `DeliveryError`) and the **adapter** bends the vendor to fit. The arrow of dependency points from the detail to the policy, which is the inversion.

The adapter's other job is translation: the vendor's status strings and arbitrary exceptions become the one error the policy understands. The policy then catches only `DeliveryError`: anything else is a bug in our code and should stay loud, which the `KeyError` test pins down.''',
    hints=[
        r'''`DeliveryError` belongs to the port, so the policy catches it and the adapter raises it.''',
        r'''Wrap `sdk.push` in `try/except Exception` and re-raise as `DeliveryError`.''',
        r'''In `alert`, catch only `DeliveryError`; let other exceptions through.''',
    ],
),
]
