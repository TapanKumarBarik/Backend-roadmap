# LLD 25.22 (Mediator): a request/notification mediator, a form whose rules link fields and stop runaway loops, and an air traffic tower that keeps planes from knowing each other.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-22-mediator.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/22-mediator/README.md'

PROBLEMS = [
P(
    slug='mediator-request-bus', title='Mediator: One Handler per Request, Many for an Event', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Route a request to its single handler and publish an event to every subscriber, so the code that sends never names the code that answers.',
    related=[
        {'slug': 'lld-chat-mediator', 'why': 'A mediator that routes messages between users.'},
        {'slug': 'lld-pubsub-broker', 'why': 'The one-to-many half, by topic.'},
    ],
    statement=r'''Write `Mediator`, the object that senders and handlers both talk to instead of talking to each other.

- `register(request_type, handler)`: `request_type` must be a class (else `TypeError`), `handler` a callable (else `TypeError`). A request type has **one** handler: registering a second raises `ValueError`. Returns the mediator.
- `subscribe(event_type, handler)`: same checks, but an event type may have **many** handlers, kept in subscription order. Returns the mediator.
- `send(request)`: finds the handler for `type(request)` **exactly** (a subclass is not matched by its parent's handler), calls it with the request and returns its result. If there is none raise `LookupError("no handler for <ClassName>")`.
- `publish(event)`: calls every subscriber of `type(event)` exactly, in order, and returns how many ran. If a subscriber raises, the others **still run**; afterwards the **first** exception is re-raised. With no subscribers it returns 0.

**Examples**

```python
class Ping: pass
bus = Mediator().register(Ping, lambda p: "pong")
bus.send(Ping())    # 'pong'
```''',
    starter=r'''class Mediator:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Ping:
    pass

class LoudPing(Ping):
    pass

class Order:
    def __init__(self, n):
        self.n = n

class Placed:
    pass

bus = Mediator()
assert bus.register(Ping, lambda p: "pong") is bus
assert bus.send(Ping()) == "pong"
bus.register(Order, lambda o: o.n * 2)
assert bus.send(Order(21)) == 42
seen = []
bus.register(LoudPing, lambda p: seen.append("loud") or "LOUD")
assert bus.send(LoudPing()) == "LOUD" and seen == ["loud"]
bare = Mediator().register(Ping, lambda p: "base")
try:
    bare.send(LoudPing())
    raise AssertionError("no error")
except LookupError as error:
    assert str(error) == "no handler for LoudPing", str(error)
assert raises(LookupError, Mediator().send, Ping())
assert raises(LookupError, Mediator().send, 5) and raises(LookupError, Mediator().send, None)
assert raises(LookupError, Mediator().subscribe(Placed, lambda e: 1).send, Placed())
assert Mediator().register(Placed, lambda e: 1).publish(Placed()) == 0
assert raises(ValueError, bus.register, Ping, lambda p: "again")
assert bus.send(Ping()) == "pong"
for bad in ("Ping", 5, None, Ping()):
    assert raises(TypeError, bus.register, bad, lambda p: 1), bad
    assert raises(TypeError, bus.subscribe, bad, lambda p: 1), bad
for bad in (5, None, "f"):
    assert raises(TypeError, bus.register, Placed, bad), bad
    assert raises(TypeError, bus.subscribe, Placed, bad), bad

events = Mediator()
log = []
assert events.publish(Placed()) == 0
assert events.subscribe(Placed, lambda e: log.append("mail")) is events
events.subscribe(Placed, lambda e: log.append("stock")).subscribe(Placed, lambda e: log.append("audit"))
assert events.publish(Placed()) == 3 and log == ["mail", "stock", "audit"]
events.subscribe(Ping, lambda e: log.append("ping"))
log.clear()
assert events.publish(LoudPing()) == 0 and log == []
assert events.publish(Ping()) == 1 and log == ["ping"]

class Boom(Exception):
    pass

class Bang(Exception):
    pass

def fail(exc):
    def handler(event):
        log.append("fail " + exc.__name__)
        raise exc("x")
    return handler

shaky = Mediator()
log.clear()
shaky.subscribe(Placed, lambda e: log.append("a")).subscribe(Placed, fail(Boom)).subscribe(Placed, lambda e: log.append("c")).subscribe(Placed, fail(Bang))
assert raises(Boom, shaky.publish, Placed())
assert log == ["a", "fail Boom", "c", "fail Bang"]
single = Mediator().subscribe(Placed, fail(Bang))
assert raises(Bang, single.publish, Placed())
assert raises(KeyError, Mediator().register(Ping, lambda p: {}["x"]).send, Ping())
assert Mediator().register(Ping, lambda p: None).send(Ping()) is None
two = Mediator().register(Ping, lambda p: 1)
other = Mediator()
assert raises(LookupError, other.send, Ping()) and two.send(Ping()) == 1
dup = Mediator().subscribe(Placed, log.append).subscribe(Placed, log.append)
log.clear()
assert dup.publish(Placed()) == 2 and len(log) == 2''',
    solution=r'''class Mediator:
    def __init__(self):
        self._handlers = {}
        self._subscribers = {}

    @staticmethod
    def _check(kind, handler):
        if not isinstance(kind, type):
            raise TypeError("the type must be a class")
        if not callable(handler):
            raise TypeError("the handler must be callable")

    def register(self, request_type, handler):
        self._check(request_type, handler)
        if request_type in self._handlers:
            raise ValueError("a handler is already registered for " + request_type.__name__)
        self._handlers[request_type] = handler
        return self

    def subscribe(self, event_type, handler):
        self._check(event_type, handler)
        self._subscribers.setdefault(event_type, []).append(handler)
        return self

    def send(self, request):
        handler = self._handlers.get(type(request))
        if handler is None:
            raise LookupError("no handler for " + type(request).__name__)
        return handler(request)

    def publish(self, event):
        first_error = None
        ran = 0
        for handler in list(self._subscribers.get(type(event), [])):
            ran += 1
            try:
                handler(event)
            except Exception as error:
                if first_error is None:
                    first_error = error
        if first_error is not None:
            raise first_error
        return ran''',
    explanation=r'''The senders in this design know only the mediator and the message class, never the handler. That is the pattern: many-to-many links turn into many-to-one-to-many, and the rules for routing live in one place.

The two verbs differ on purpose. A **request** has exactly one owner, so a second registration is a bug that must fail loudly, and a missing owner is a `LookupError` rather than a silent `None`. An **event** has any number of listeners, so one broken subscriber must not stop the others from hearing it; the mediator finishes the round and then re-raises the first error so the failure is not hidden. Dispatch is by exact type: a `LoudPing` handler is not found for a `Ping` and vice versa, which keeps routing predictable.''',
    hints=[
        r'''Keep one dict `type -> handler` for requests and another `type -> list` for events.''',
        r'''In `publish`, catch each exception, remember only the first, and raise it after the loop.''',
        r'''Look the handler up with `type(request)`, not `isinstance`.''',
    ],
),
P(
    slug='mediator-form-rules', title='Mediator: A Form That Keeps Its Own Fields in Step', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Fields never touch each other; a mediator runs the rules when one changes, lets rules cascade, ignores no-op changes and stops rules that never settle.',
    related=[
        {'slug': 'lld-chat-mediator', 'why': 'Another mediator that owns the links between parts.'},
        {'slug': 'price-feed-observer', 'why': 'Compare one-way notification with a mediator that coordinates.'},
    ],
    statement=r'''Write `FormMediator`: it holds named field values and a list of rules. A rule is a callable that receives the mediator and may read or set fields.

- `field(name, value=None)`: adds a field; `name` must be a non-empty `str` not used before, else `ValueError`. Returns the mediator.
- `rule(trigger, action)`: runs `action(mediator)` whenever the field `trigger` changes. `trigger` must be an existing field (`ValueError`), `action` callable (`TypeError`). Rules for one field run in the order added. Returns the mediator.
- `get(name)`: the value; an unknown name raises `KeyError`.
- `set(name, value)`: an unknown name raises `KeyError`. If `value == ` the current value, nothing happens and it returns `False`. Otherwise it stores the value, runs the field's rules and returns `True`.

Rules may call `set`, so changes **cascade**. To stop rules that never settle (A changes B, B changes A, again and again), a `set` that is nested more than 20 levels deep raises `RuntimeError("rules do not settle")`. The nesting counter must be back to normal afterwards, so the form still works after such an error.

**Examples**

```python
form = FormMediator().field("country").field("state")
form.rule("country", lambda f: f.set("state", None))
form.set("state", "TX"); form.set("country", "US")
form.get("state")   # None
```''',
    starter=r'''class FormMediator:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

form = FormMediator()
assert form.field("country") is form
form.field("state").field("name", "")
assert form.get("country") is None and form.get("name") == ""
fired = []
assert form.rule("country", lambda f: f.set("state", None)) is form
form.rule("country", lambda f: fired.append(f.get("country")))
assert form.set("state", "TX") is True and form.get("state") == "TX"
assert form.set("country", "US") is True and form.get("state") is None and fired == ["US"]
assert form.set("country", "US") is False and fired == ["US"]
assert form.set("country", "CA") is True and fired == ["US", "CA"]
assert form.set("state", None) is False and form.get("state") is None
assert form.set("name", "Ada") is True and form.get("name") == "Ada" and fired == ["US", "CA"]

order = []
f2 = FormMediator().field("a").field("b").field("c")
f2.rule("a", lambda f: order.append("first")).rule("a", lambda f: order.append("second")).rule("b", lambda f: order.append("b rule"))
f2.set("a", 1)
assert order == ["first", "second"]
f2.rule("a", lambda f: f.set("b", f.get("a") * 10)).rule("b", lambda f: f.set("c", f.get("b") + 1))
order.clear()
f2.set("a", 2)
assert order == ["first", "second", "b rule"] and f2.get("b") == 20 and f2.get("c") == 21

shop = FormMediator().field("qty", 1).field("terms", False).field("email", "").field("submit", False)
def refresh(f):
    f.set("submit", f.get("terms") is True and f.get("email") != "" and f.get("qty") >= 1)
for name in ("terms", "email", "qty"):
    shop.rule(name, refresh)
assert shop.get("submit") is False
shop.set("terms", True)
assert shop.get("submit") is False
shop.set("email", "a@b.c")
assert shop.get("submit") is True
shop.set("qty", 0)
assert shop.get("submit") is False
shop.set("qty", 2)
assert shop.get("submit") is True
shop.set("terms", False)
assert shop.get("submit") is False

clamp = FormMediator().field("qty", 1)
clamp.rule("qty", lambda f: f.set("qty", 10) if f.get("qty") > 10 else None)
assert clamp.set("qty", 50) is True and clamp.get("qty") == 10
assert clamp.set("qty", 7) is True and clamp.get("qty") == 7

loop = FormMediator().field("a", 0).field("b", 0).field("ok", 0)
loop.rule("a", lambda f: f.set("b", f.get("a") + 1))
loop.rule("b", lambda f: f.set("a", f.get("b") + 1))
try:
    loop.set("a", 1)
    raise AssertionError("no error")
except RuntimeError as error:
    assert str(error) == "rules do not settle"
assert loop.set("ok", 1) is True and loop.get("ok") == 1
assert raises(RuntimeError, loop.set, "a", 100)
assert loop.set("ok", 2) is True

chain = FormMediator()
for i in range(25):
    chain.field("f%d" % i)
for i in range(24):
    chain.rule("f%d" % i, lambda f, i=i: f.set("f%d" % (i + 1), 1))
assert raises(RuntimeError, chain.set, "f0", 1)
short = FormMediator()
for i in range(20):
    short.field("g%d" % i)
for i in range(19):
    short.rule("g%d" % i, lambda f, i=i: f.set("g%d" % (i + 1), 1))
assert short.set("g0", 1) is True and short.get("g19") == 1
assert short.set("g0", 2) is True
exact = FormMediator()
for i in range(21):
    exact.field("h%d" % i)
for i in range(20):
    exact.rule("h%d" % i, lambda f, i=i: f.set("h%d" % (i + 1), 1))
assert raises(RuntimeError, exact.set, "h0", 1)

assert raises(KeyError, form.get, "nope") and raises(KeyError, form.set, "nope", 1)
assert raises(ValueError, form.field, "country") and raises(ValueError, form.field, "") and raises(ValueError, form.field, 5) and raises(ValueError, form.field, None)
assert raises(ValueError, form.rule, "nope", lambda f: None)
assert raises(TypeError, form.rule, "country", 5) and raises(TypeError, form.rule, "country", None)
zero = FormMediator().field("n", 0)
assert zero.set("n", False) is False and zero.set("n", 0.0) is False and zero.set("n", 1) is True''',
    solution=r'''class FormMediator:
    MAX_DEPTH = 20

    def __init__(self):
        self._values = {}
        self._rules = {}
        self._depth = 0

    def field(self, name, value=None):
        if type(name) is not str or not name or name in self._values:
            raise ValueError("a field needs a new, non-empty name")
        self._values[name] = value
        self._rules[name] = []
        return self

    def rule(self, trigger, action):
        if trigger not in self._values:
            raise ValueError("unknown field")
        if not callable(action):
            raise TypeError("a rule must be callable")
        self._rules[trigger].append(action)
        return self

    def get(self, name):
        return self._values[name]

    def set(self, name, value):
        if name not in self._values:
            raise KeyError(name)
        if value == self._values[name]:
            return False
        self._values[name] = value
        self._depth += 1
        try:
            if self._depth > self.MAX_DEPTH:
                raise RuntimeError("rules do not settle")
            for action in list(self._rules[name]):
                action(self)
        finally:
            self._depth -= 1
        return True''',
    explanation=r'''The fields never reference each other: "country changed" is the only thing a field can say, and the mediator decides what that means. Adding a rule such as "reset state when country changes" touches no field class.

A mediator that runs rules can create loops the individual rules do not show, so the mediator guards itself. The depth counter is raised before the rules run and lowered in `finally`, so it returns to 0 even when a rule fails, and the form stays usable. Comparing the new value with the stored one before running rules is what lets a "clamp" rule converge: the nested `set("qty", 10)` finds nothing to change the second time and stops.''',
    hints=[
        r'''Return early with `False` when the new value equals the stored one, before any rule runs.''',
        r'''Increase a depth counter before running the rules and decrease it in a `finally` block.''',
        r'''Keep one list of rules per field so they run in the order they were added.''',
    ],
),
P(
    slug='mediator-control-tower', title='Mediator: A Control Tower That Decides Who Lands Next', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Planes only talk to the tower: one runway, a waiting line where emergencies go first, and the next plane cleared when the runway frees.',
    related=[
        {'slug': 'lld-chat-mediator', 'why': 'Participants that only know the mediator.'},
        {'slug': 'lld-smart-home-facade', 'why': 'Compare a mediator with a one-way facade.'},
    ],
    statement=r'''Write `Tower`, a mediator for planes that want to land on **one** runway.

- `request(plane_id, emergency=False)`: `plane_id` is a non-empty `str`, `emergency` a `bool`, else `ValueError`; a plane already on the runway or waiting raises `ValueError`. If the runway is free the plane takes it and the result is `"cleared"`; otherwise the plane joins the waiting line and the result is `"hold"`.
- The waiting line is first come, first served, **except** that an emergency plane goes ahead of every non-emergency plane (but behind emergencies that arrived earlier).
- `landed(plane_id)`: the plane on the runway has landed (any other plane raises `ValueError`). The first plane in the waiting line, if any, now takes the runway. Returns that plane's id, or `None` if nobody was waiting.
- `position(plane_id)`: `0` for the plane on the runway, `1`, `2`, ... for the waiting line, `None` for an unknown plane.
- `waiting()`: a new list of the waiting plane ids in order.

**Examples**

```python
t = Tower()
t.request("A")            # 'cleared'
t.request("B")            # 'hold'
t.request("C", True)      # 'hold'
t.waiting()               # ['C', 'B']
t.landed("A")             # 'C'
```''',
    starter=r'''class Tower:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

t = Tower()
assert t.request("A") == "cleared" and t.position("A") == 0 and t.waiting() == []
assert t.request("B") == "hold" and t.request("C", True) == "hold" and t.request("D") == "hold"
assert t.waiting() == ["C", "B", "D"]
assert [t.position(p) for p in "ABCD"] == [0, 2, 1, 3] and t.position("Z") is None
assert t.request("E", True) == "hold" and t.waiting() == ["C", "E", "B", "D"]
assert t.request("F", emergency=False) == "hold" and t.waiting() == ["C", "E", "B", "D", "F"]
assert t.landed("A") == "C" and t.position("A") is None and t.position("C") == 0 and t.waiting() == ["E", "B", "D", "F"]
assert t.landed("C") == "E" and t.landed("E") == "B" and t.waiting() == ["D", "F"]
assert t.request("G", True) == "hold" and t.waiting() == ["G", "D", "F"]
assert t.landed("B") == "G" and t.landed("G") == "D" and t.landed("D") == "F"
assert t.landed("F") is None and t.waiting() == [] and t.position("F") is None
assert t.request("H") == "cleared" and t.position("H") == 0
w = t.waiting()
w.append("hack")
assert t.waiting() == []
t.request("I")
t.request("J")
snap = t.waiting()
snap.clear()
assert t.waiting() == ["I", "J"]
assert raises(ValueError, t.request, "H") and raises(ValueError, t.request, "I") and raises(ValueError, t.request, "J", True)
assert t.waiting() == ["I", "J"]
for bad in ("", 5, None):
    assert raises(ValueError, t.request, bad), bad
for bad in (1, 0, None, "yes"):
    assert raises(ValueError, t.request, "new", bad), bad
assert t.position("new") is None
assert raises(ValueError, Tower().landed, None) and Tower().position(None) is None and t.position(None) is None
assert raises(ValueError, t.landed, "I") and raises(ValueError, t.landed, "nobody") and raises(ValueError, Tower().landed, "A")
assert t.landed("H") == "I" and t.landed("I") == "J" and t.landed("J") is None
again = Tower()
assert again.request("X") == "cleared" and again.landed("X") is None and again.request("X") == "cleared"
e = Tower()
e.request("run")
for name in ("e1", "n1", "e2", "n2"):
    e.request(name, name.startswith("e"))
assert e.waiting() == ["e1", "e2", "n1", "n2"]
assert [e.landed(p) for p in ("run", "e1", "e2", "n1")] == ["e1", "e2", "n1", "n2"]''',
    solution=r'''class Tower:
    def __init__(self):
        self._runway = None
        self._line = []

    def request(self, plane_id, emergency=False):
        if type(plane_id) is not str or not plane_id:
            raise ValueError("a plane id must be a non-empty string")
        if type(emergency) is not bool:
            raise ValueError("emergency must be a bool")
        if plane_id == self._runway or any(p == plane_id for p, _ in self._line):
            raise ValueError("plane already known")
        if self._runway is None:
            self._runway = plane_id
            return "cleared"
        if emergency:
            index = 0
            while index < len(self._line) and self._line[index][1]:
                index += 1
            self._line.insert(index, (plane_id, True))
        else:
            self._line.append((plane_id, False))
        return "hold"

    def landed(self, plane_id):
        if plane_id != self._runway or plane_id is None:
            raise ValueError("that plane is not on the runway")
        if self._line:
            self._runway = self._line.pop(0)[0]
        else:
            self._runway = None
        return self._runway

    def position(self, plane_id):
        if plane_id == self._runway and plane_id is not None:
            return 0
        for index, (name, _) in enumerate(self._line):
            if name == plane_id:
                return index + 1
        return None

    def waiting(self):
        return [name for name, _ in self._line]''',
    explanation=r'''Planes in this design have no reference to each other: they ask the tower and the tower decides. All the scheduling rules (one runway, the line, emergencies first) live in one class, so changing "emergencies first" to "medical emergencies first" touches only the tower.

The ordering rule is the part worth practising: an emergency is inserted **after the emergencies already waiting** and before the first ordinary plane, which keeps first come, first served inside each group. `landed` is the tower's other job, handing the free runway to the head of the line, and it returns who was cleared so the caller can notify that plane.''',
    hints=[
        r'''Store each waiting plane with its emergency flag, for example as a `(id, emergency)` tuple.''',
        r'''For an emergency, walk past the entries that are already emergencies and insert there.''',
        r'''In `landed`, pop the first waiting plane onto the runway, or empty the runway if the line is empty.''',
    ],
),
]
