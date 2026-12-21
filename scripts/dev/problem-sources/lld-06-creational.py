# LLD 06 (Creational patterns): three problems on a factory registry, a builder with one gate, and singleton lifetimes owned by a container.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-06-creational.py
LECTURE = 'lld/06-creational-patterns/README.md'

PROBLEMS = [
P(
    slug='sender-registry', title='Sender Registry (Factory)', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a registry that creates the right notification sender from a channel name, so Checkout never names a concrete class.',
    related=[
        {'slug': 'notification-builder', 'why': 'Also about creation, for a message with many optional parts.'},
        {'slug': 'lifetime-container', 'why': 'Also about who creates an object and how long it lives.'},
    ],
    statement=r'''Checkout must send a message on whatever channel the customer chose, without an `if channel == "email"` chain. Write a **factory registry**:

- `EmailSender().send(recipient, body)` returns `"email:<recipient>:<body>"`. `SmsSender().send(recipient, body)` returns `"sms:<recipient>:<body>"`.
- `SenderRegistry()` starts empty.
  - `register(channel, factory)`: `channel` is a non-empty string, stored **lower-cased with surrounding spaces removed** (otherwise `ValueError`). `factory` must be callable (otherwise `ValueError`). Registering a channel that already exists raises `ValueError`.
  - `create(channel)`: looks the channel up the same way (so `" EMAIL "` finds `email`) and returns a **new** sender by calling the factory. An unknown channel raises `ValueError` whose message starts with `unknown channel`.
  - `channels()` returns a **sorted tuple** of the registered names.
- `default_registry()` returns a registry with `email` and `sms` registered.
- `Checkout(registry).notify(channel, recipient, body)` asks the registry for a sender and returns what its `send` returns. `Checkout` must not mention any channel name. A `None` registry raises `ValueError`.

**Examples**

```python
registry = default_registry()
Checkout(registry).notify("SMS", "+91 99", "paid")     # 'sms:+91 99:paid'
registry.register("slack", lambda: SlackSender())      # one new line, nothing else edited
registry.channels()                                    # ('email', 'slack', 'sms')
```''',
    starter=r'''class EmailSender:
    def send(self, recipient, body):
        ...


class SmsSender:
    def send(self, recipient, body):
        ...


class SenderRegistry:
    def __init__(self):
        ...

    def register(self, channel, factory):
        ...

    def create(self, channel):
        ...

    def channels(self):
        ...


def default_registry():
    ...


class Checkout:
    def __init__(self, registry):
        ...

    def notify(self, channel, recipient, body):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert EmailSender().send("a@x.com", "hi") == "email:a@x.com:hi"
assert SmsSender().send("+91 99", "hi") == "sms:+91 99:hi"
reg = default_registry()
assert reg.channels() == ("email", "sms") and isinstance(reg.channels(), tuple)
assert isinstance(reg.create("email"), EmailSender) and isinstance(reg.create("sms"), SmsSender)
assert isinstance(reg.create("EMAIL"), EmailSender) and isinstance(reg.create("  Sms "), SmsSender)
assert reg.create("email") is not reg.create("email")
assert raises(ValueError, reg.create, "fax") and raises(ValueError, reg.create, "")
try:
    reg.create("fax")
except ValueError as e:
    assert str(e).startswith("unknown channel")
assert Checkout(reg).notify("SMS", "+91 99", "paid") == "sms:+91 99:paid"
assert Checkout(reg).notify("email", "a@x.com", "paid") == "email:a@x.com:paid"
assert raises(ValueError, Checkout(reg).notify, "fax", "x", "y")
assert raises(ValueError, Checkout, None)
class SlackSender:
    def send(self, recipient, body):
        return "slack:" + recipient + ":" + body
reg.register("slack", SlackSender)
assert reg.channels() == ("email", "slack", "sms")
assert Checkout(reg).notify("Slack", "#ops", "up") == "slack:#ops:up"
assert raises(ValueError, reg.register, "email", EmailSender) and raises(ValueError, reg.register, " EMAIL ", EmailSender)
assert raises(ValueError, reg.register, "", SlackSender) and raises(ValueError, reg.register, "   ", SlackSender)
assert raises(ValueError, reg.register, 5, SlackSender) and raises(ValueError, reg.register, "push", "not callable")
assert reg.channels() == ("email", "slack", "sms")
reg.register("  Push ", SlackSender)
assert reg.channels() == ("email", "push", "slack", "sms")
assert isinstance(reg.create("PUSH"), SlackSender)
empty = SenderRegistry()
assert empty.channels() == () and raises(ValueError, empty.create, "email")
other = default_registry()
other.register("slack", SlackSender)
assert default_registry().channels() == ("email", "sms")
calls = []
def make():
    calls.append(1)
    return EmailSender()
counted = SenderRegistry()
counted.register("mail", make)
assert calls == []
counted.create("mail")
counted.create("mail")
assert len(calls) == 2''',
    solution=r'''class EmailSender:
    def send(self, recipient, body):
        return "email:" + recipient + ":" + body


class SmsSender:
    def send(self, recipient, body):
        return "sms:" + recipient + ":" + body


class SenderRegistry:
    def __init__(self):
        self._factories = {}

    @staticmethod
    def _key(channel):
        if type(channel) is not str or not channel.strip():
            raise ValueError("channel must be a non-empty string")
        return channel.strip().lower()

    def register(self, channel, factory):
        key = self._key(channel)
        if not callable(factory):
            raise ValueError("factory must be callable")
        if key in self._factories:
            raise ValueError("already registered: " + key)
        self._factories[key] = factory

    def create(self, channel):
        try:
            key = self._key(channel)
            factory = self._factories[key]
        except (ValueError, KeyError):
            raise ValueError("unknown channel: " + str(channel)) from None
        return factory()

    def channels(self):
        return tuple(sorted(self._factories))


def default_registry():
    registry = SenderRegistry()
    registry.register("email", EmailSender)
    registry.register("sms", SmsSender)
    return registry


class Checkout:
    def __init__(self, registry):
        if registry is None:
            raise ValueError("a registry is required")
        self._registry = registry

    def notify(self, channel, recipient, body):
        return self._registry.create(channel).send(recipient, body)''',
    explanation=r'''The `if channel == ...` chain moved out of `Checkout` into **data**: a dictionary from a channel name to a factory (a callable that makes a sender). `Checkout` asks `create(channel)` and calls `send`, so it knows no channel names, and adding Slack is one `register` line (the open/closed idea from SOLID, applied to creation).

Two details are the ones interviewers poke at. The key is normalised once (`strip().lower()`) in one helper, so `register`, `create` and the duplicate check all agree. And `create` calls the factory **every time**, so each caller gets its own sender; the registry stores recipes, not instances. A duplicate registration is an error rather than a silent overwrite, because a second `register("email", ...)` that quietly replaces the first is a bug that is very hard to find.''',
    hints=[
        r'''Keep a dictionary `{name: factory}` and one small helper that turns a channel into its key, used by every method.''',
        r'''`create` calls `factory()` each time. Do not cache the sender.''',
        r'''A bad or missing channel in `create` should look the same to the caller: `ValueError("unknown channel: ...")`.''',
    ],
),
P(
    slug='notification-builder', title='Notification Builder', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a fluent builder whose build() is the only gate, producing an immutable notification that a later builder call cannot change.',
    related=[
        {'slug': 'sender-registry', 'why': 'Also about creation, for choosing the type instead of assembling the fields.'},
        {'slug': 'lifetime-container', 'why': 'Also about who creates an object and how long it lives.'},
    ],
    statement=r'''A notification has a recipient, a body, and optional extras. Write the **builder** so a half-built message can never escape.

- `Notification` is **immutable** (a frozen dataclass) with fields `recipient`, `body`, `subject`, `priority`, `tags` (a tuple).
- `NotificationBuilder(recipient)`: `recipient` must be a non-empty string, otherwise `ValueError`.
- Setters return the builder so calls chain: `with_subject(text)`, `with_body(text)`, `with_priority(level)`, `with_tag(tag)` (adds one tag; call it again for more). Setters only **store**; they do not validate.
- `build()` is the **only gate** and returns a `Notification`, or raises `ValueError` when:
  - the body is missing or blank,
  - the priority is not one of `low`, `normal`, `high` (default `normal`),
  - the priority is `high` and there is no subject,
  - a tag is not a non-empty string.
- Building twice gives two independent objects: calling `with_tag` **after** `build()` must not change the notification that was already built.

**Examples**

```python
n = (NotificationBuilder("asha@x.com").with_subject("Paid")
     .with_body("Thanks").with_priority("high").with_tag("billing").build())
n.tags            # ('billing',)
NotificationBuilder("asha@x.com").build()      # ValueError: body required
```''',
    starter=r'''from dataclasses import dataclass


@dataclass(frozen=True)
class Notification:
    ...


class NotificationBuilder:
    def __init__(self, recipient):
        ...

    def with_subject(self, subject):
        ...

    def with_body(self, body):
        ...

    def with_priority(self, priority):
        ...

    def with_tag(self, tag):
        ...

    def build(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

n = NotificationBuilder("asha@x.com").with_body("Thanks").build()
assert n.recipient == "asha@x.com" and n.body == "Thanks" and n.subject is None and n.priority == "normal" and n.tags == ()
full = (NotificationBuilder("asha@x.com").with_subject("Paid").with_body("Thanks")
        .with_priority("high").with_tag("billing").with_tag("eu").build())
assert full.subject == "Paid" and full.priority == "high" and full.tags == ("billing", "eu") and isinstance(full.tags, tuple)
assert raises(AttributeError, setattr, full, "body", "changed")
assert raises(AttributeError, setattr, full, "tags", ())
b = NotificationBuilder("asha@x.com")
assert b.with_subject("s") is b and b.with_body("x") is b and b.with_priority("low") is b and b.with_tag("t") is b
assert raises(ValueError, NotificationBuilder("a@x.com").build)
assert raises(ValueError, NotificationBuilder("a@x.com").with_body("").build)
assert raises(ValueError, NotificationBuilder("a@x.com").with_body("   ").build)
assert raises(ValueError, NotificationBuilder("a@x.com").with_body(5).build)
assert raises(ValueError, NotificationBuilder, "") and raises(ValueError, NotificationBuilder, None) and raises(ValueError, NotificationBuilder, 7)
assert NotificationBuilder("a@x.com").with_body("x").with_priority("low").build().priority == "low"
assert NotificationBuilder("a@x.com").with_body("x").with_priority("normal").build().priority == "normal"
assert raises(ValueError, NotificationBuilder("a@x.com").with_body("x").with_priority("urgent").build)
assert raises(ValueError, NotificationBuilder("a@x.com").with_body("x").with_priority("HIGH").build)
assert raises(ValueError, NotificationBuilder("a@x.com").with_body("x").with_priority("high").build)
assert raises(ValueError, NotificationBuilder("a@x.com").with_body("x").with_priority("high").with_subject("").build)
assert NotificationBuilder("a@x.com").with_body("x").with_priority("high").with_subject("Hi").build().subject == "Hi"
assert NotificationBuilder("a@x.com").with_body("x").with_priority("low").build().subject is None
assert raises(ValueError, NotificationBuilder("a@x.com").with_body("x").with_tag("").build)
assert raises(ValueError, NotificationBuilder("a@x.com").with_body("x").with_tag(3).build)
assert raises(ValueError, NotificationBuilder("a@x.com").with_body("x").with_tag("ok").with_tag("   ").build)
shared = NotificationBuilder("a@x.com").with_body("x").with_tag("one")
first = shared.build()
shared.with_tag("two")
second = shared.build()
assert first.tags == ("one",) and second.tags == ("one", "two")
assert first is not shared.build()
assert shared.with_body("y").build().body == "y" and first.body == "x"
late = NotificationBuilder("a@x.com").with_priority("urgent").with_tag("")
late.with_priority("low").with_body("ok")
assert raises(ValueError, late.build)''',
    solution=r'''from dataclasses import dataclass


@dataclass(frozen=True)
class Notification:
    recipient: str
    body: str
    subject: object
    priority: str
    tags: tuple


class NotificationBuilder:
    _PRIORITIES = ("low", "normal", "high")

    def __init__(self, recipient):
        if type(recipient) is not str or not recipient:
            raise ValueError("recipient must be a non-empty string")
        self._recipient = recipient
        self._body = None
        self._subject = None
        self._priority = "normal"
        self._tags = []

    def with_subject(self, subject):
        self._subject = subject
        return self

    def with_body(self, body):
        self._body = body
        return self

    def with_priority(self, priority):
        self._priority = priority
        return self

    def with_tag(self, tag):
        self._tags.append(tag)
        return self

    def build(self):
        if type(self._body) is not str or not self._body.strip():
            raise ValueError("body required")
        if self._priority not in self._PRIORITIES:
            raise ValueError("priority must be low, normal or high")
        if self._priority == "high" and (type(self._subject) is not str or not self._subject.strip()):
            raise ValueError("a high priority notification needs a subject")
        for tag in self._tags:
            if type(tag) is not str or not tag.strip():
                raise ValueError("a tag must be a non-empty string")
        return Notification(self._recipient, self._body, self._subject, self._priority, tuple(self._tags))''',
    explanation=r'''The setters are dumb on purpose: they store a value and return `self`, so a call chain reads like a sentence. All the rules live in `build()`, the **one gate**, so there is exactly one place to read to know what a valid notification is, and a `Notification` that exists is always valid.

Two protections make the product safe. It is a **frozen** dataclass, so nobody can edit it after the fact. And `build()` turns the tag list into a **tuple copy**, so the builder can keep going (`with_tag("two")`) without reaching into a notification that was already handed out. A builder that passed its own list to the product would let a later call silently change an old message.''',
    hints=[
        r'''The setters only store the value and `return self`. Put every check in `build()`.''',
        r'''Make `Notification` a frozen dataclass, and pass `tuple(self._tags)` so the builder's list is copied.''',
        r'''The high-priority rule needs both the priority and the subject, so it can only be checked at the end.''',
    ],
),
P(
    slug='lifetime-container', title='Lifetime Container (Singleton)', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a small container that creates objects lazily as singleton or transient, resolves dependencies, and detects cycles.',
    related=[
        {'slug': 'sender-registry', 'why': 'Also about handing out objects by name through a factory.'},
        {'slug': 'notification-builder', 'why': 'Also about creation that must stay valid.'},
    ],
    statement=r'''A global `Database.instance` is a hidden dependency. A **container** owns the lifetime instead: the class is not a singleton, the *registration* says so. Write `Container`:

- `register(name, factory, lifetime="transient")`:
  - `name` must be a non-empty string, `factory` must be callable, `lifetime` must be `"singleton"` or `"transient"`, and a name can be registered only once. Anything else raises `ValueError`.
  - Registering does **not** call the factory.
- `resolve(name)`:
  - An unknown name raises `KeyError`.
  - The factory is called with the container itself as its only argument (`factory(container)`), so it can resolve its own dependencies.
  - `"singleton"`: the factory runs on the **first** resolve, and every later resolve returns that same object, even if the object is falsy (for example `0` or an empty list).
  - `"transient"`: the factory runs on **every** resolve and returns a new object.
  - A factory that is being built and asks for itself again (directly or through others) is a cycle: raise `ValueError` whose message starts with `circular dependency`.
  - If a factory raises, the error passes through, nothing is remembered, and a later resolve may try again.
- `lifetime(name)` returns the registered lifetime (`KeyError` if unknown).

**Examples**

```python
c = Container()
c.register("pool", lambda c: object(), "singleton")
c.register("repo", lambda c: ("repo", c.resolve("pool")))      # transient, uses the pool
c.resolve("pool") is c.resolve("pool")                         # True
c.resolve("repo") is c.resolve("repo")                         # False (new tuple each time)
```''',
    starter=r'''class Container:
    def __init__(self):
        ...

    def register(self, name, factory, lifetime="transient"):
        ...

    def resolve(self, name):
        ...

    def lifetime(self, name):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

c = Container()
built = []
def make_pool(container):
    built.append("pool")
    return object()
c.register("pool", make_pool, "singleton")
assert built == []
p1 = c.resolve("pool")
assert built == ["pool"] and c.resolve("pool") is p1 and built == ["pool"]
c.register("repo", lambda container: ["repo", container.resolve("pool")])
r1, r2 = c.resolve("repo"), c.resolve("repo")
assert r1 is not r2 and r1[1] is p1 and r2[1] is p1
assert c.lifetime("pool") == "singleton" and c.lifetime("repo") == "transient"
c.register("explicit", lambda container: object(), "transient")
assert c.resolve("explicit") is not c.resolve("explicit")
c.register("zero", lambda container: 0, "singleton")
zeros = []
c.register("zero2", lambda container: (zeros.append(1), [])[1], "singleton")
assert c.resolve("zero") == 0
first = c.resolve("zero2")
assert c.resolve("zero2") is first and zeros == [1]
c.register("nothing", lambda container: (zeros.append(2), None)[1], "singleton")
assert c.resolve("nothing") is None and c.resolve("nothing") is None and zeros == [1, 2]
assert raises(KeyError, c.resolve, "missing") and raises(KeyError, c.lifetime, "missing")
assert raises(ValueError, c.register, "pool", make_pool) and raises(ValueError, c.register, "pool", make_pool, "singleton")
assert raises(ValueError, c.register, "", make_pool) and raises(ValueError, c.register, 5, make_pool)
assert raises(ValueError, c.register, "x", "not callable") and raises(ValueError, c.register, "x", make_pool, "scoped")
assert raises(KeyError, c.resolve, "x")
d = Container()
d.register("a", lambda container: container.resolve("b"))
d.register("b", lambda container: container.resolve("c"))
d.register("c", lambda container: container.resolve("a"))
for name in ("a", "b", "c"):
    assert raises(ValueError, d.resolve, name)
try:
    d.resolve("a")
except ValueError as e:
    assert str(e).startswith("circular dependency") and "a" in str(e)
d.register("self", lambda container: container.resolve("self"), "singleton")
assert raises(ValueError, d.resolve, "self") and raises(ValueError, d.resolve, "self")
e = Container()
state = {"fail": True}
def flaky(container):
    if state["fail"]:
        raise RuntimeError("db down")
    return "connected"
e.register("db", flaky, "singleton")
assert raises(RuntimeError, e.resolve, "db")
state["fail"] = False
assert e.resolve("db") == "connected" and e.resolve("db") == "connected"
e.register("x", lambda container: container.resolve("db") + "!", "singleton")
assert e.resolve("x") == "connected!"
f = Container()
f.register("one", lambda container: [], "singleton")
f.register("two", lambda container: container.resolve("one"))
assert f.resolve("two") is f.resolve("one")
g = Container()
g.register("pool", lambda container: object(), "singleton")
assert g.resolve("pool") is not c.resolve("pool")''',
    solution=r'''class Container:
    _LIFETIMES = ("singleton", "transient")

    def __init__(self):
        self._entries = {}
        self._cache = {}
        self._building = []

    def register(self, name, factory, lifetime="transient"):
        if type(name) is not str or not name:
            raise ValueError("name must be a non-empty string")
        if not callable(factory):
            raise ValueError("factory must be callable")
        if lifetime not in self._LIFETIMES:
            raise ValueError("lifetime must be singleton or transient")
        if name in self._entries:
            raise ValueError("already registered: " + name)
        self._entries[name] = (factory, lifetime)

    def resolve(self, name):
        factory, lifetime = self._entries[name]
        if lifetime == "singleton" and name in self._cache:
            return self._cache[name]
        if name in self._building:
            raise ValueError("circular dependency: " + " -> ".join(self._building + [name]))
        self._building.append(name)
        try:
            instance = factory(self)
        finally:
            self._building.pop()
        if lifetime == "singleton":
            self._cache[name] = instance
        return instance

    def lifetime(self, name):
        return self._entries[name][1]''',
    explanation=r'''The class being built (a pool, a repository) is an **ordinary class** with no `instance()` and no static state. The *registration* decides whether there is one of it or many, so a test can build a fresh `Container` and get a fresh singleton, and nothing hides behind a global.

The four details: the cache is checked with `name in self._cache` (not truthiness), so a singleton that is `0`, `[]` or `None` is still cached and built once. The factory result is stored **after** it succeeds, so a failed construction leaves nothing behind and can be retried. `self._building` is a stack of names in progress; seeing a name that is already on it means a cycle, and the `finally` pops it even when the factory raises, so one failure does not poison later calls. And `"singleton"` here means one per container, which is exactly what a DI lifetime means.''',
    hints=[
        r'''Keep two dictionaries: the registrations `{name: (factory, lifetime)}` and the singleton cache `{name: instance}`.''',
        r'''Test the cache with `name in self._cache`, not with `if self._cache.get(name)`: a singleton may be falsy.''',
        r'''A list of names currently being built finds cycles; remove the name in a `finally` so a failing factory cannot leave it behind.''',
    ],
),
]
