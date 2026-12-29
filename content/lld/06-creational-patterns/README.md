# Creational Patterns — Factory, Builder, Prototype, Singleton

<!-- hero: lld -->
**Low-Level Design · Lecture 6 · 50 minutes** · Prerequisites: [04 · SOLID](../04-solid-principles/README.md) and [05 · Core Design Principles](../05-core-design-principles/README.md).

> [!sixty]
> 1. **Creational patterns move `new ConcreteThing()` out of business logic.** The caller says *what* it needs; something else decides *which class* and *how it is assembled*. That is what lets you swap, extend or share instances without editing the callers.
> 2. **Factory = choose the subtype.** An interface, plus a registry or function that maps a name to a recipe. Adding Slack is one new class and one registration; `Checkout` is never edited. **Abstract Factory** is the same idea for a *family* that must match (Windows button with Windows checkbox).
> 3. **Builder = assemble with one gate.** Many optional fields, validated together. The setters only store; `build()` is the single place that decides "valid", and the product is immutable, so a half-built object never escapes.
> 4. **Prototype = clone, and say shallow or deep.** A shallow copy shares its children: change the clone and you have changed the original.
> 5. **Singleton is a lifetime, not a class.** A static `Instance` hides dependencies and races on first use. Let a container own "one per process"; the class itself stays ordinary and testable.

## Roadmap

SOLID and the core principles told you *what good code looks like*. Creational patterns answer one narrow question: **who calls `new`, and how do you stop that from spreading through the code?** They show up when an interviewer says *"How would you create the right notification channel from config, without an if-else chain in the service?"*, *"This message has ten optional fields, what would you do?"*, or *"Is a Singleton fine for the database pool?"* They want a named pattern, a reason, and the **trap** for each (the race in a Singleton, the shared children in a Prototype). We build each pattern from a small example and run it.

After this lecture you will be able to:

- replace an `if channel == ...` chain with a registry of factories
- say when Abstract Factory earns its keep, and when it is overkill
- write a builder whose `build()` is the only gate and whose product is immutable
- explain shallow versus deep copies, and the bug in each
- explain why a naive Singleton races, and use a container lifetime instead
- say when *not* to use any of them

> [!key] **Creation behind an interface; assembly with a builder; sharing with a lifetime.** If creation does not vary and assembly is simple, plain `new` is the right design.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Checkout → SenderRegistry → NotificationSender` and then the three senders under it, and run the Python demos below.

> [!tip] **PDF Study Pack (Python Edition):** [Creational Design Patterns — Complete Guide (Python PDF)](/notes/lld-study-pack/patterns-creational-complete-guide.pdf). Want each pattern one at a time with full UML? See [25 · Design Patterns One at a Time](../25-design-patterns-one-at-a-time/README.md).

## A puzzle: the copy that was not a copy

A team keeps a prototype schema and clones it for every new order type. One clone adds a field. What does the original print, and are the two fields lists the same list?

```python
import copy

base = {"name": "order", "fields": ["id", "total"]}
clone = copy.copy(base)
clone["fields"].append("coupon")

print(base["fields"])
print(clone is base, clone["fields"] is base["fields"])
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
['id', 'total', 'coupon']
False True
```

`clone` is a different dictionary (`clone is base` is `False`), but a **shallow** copy copies only the top level: both dictionaries point at the **same** `fields` list. Appending through the clone changed the original too. This is the classic Prototype bug, and it is why the pattern always comes with the question *shallow or deep?*

</details>

## When this shows up in an interview

```mermaid
flowchart TD
  Need["Need an object"] --> Vary{"Type varies?"}
  Vary -->|yes| F["Factory"]
  Vary -->|no| Many{"Many options?"}
  Many -->|yes| B["Builder"]
  Many -->|no| Clone{"Clone cheaper?"}
  Clone -->|yes| P["Prototype"]
  Clone -->|no| One{"Only one?"}
  One -->|yes| S["Lifetime"]
  One -->|no| N["Constructor"]
```

### Cheat view

| Pattern | Use when | Skip when |
| :--- | :--- | :--- |
| **Factory / registry** | The subtype comes from a name or config | One concrete class, forever |
| **Abstract Factory** | Products must **match each other** (a family) | A single product type |
| **Builder** | 4+ optional fields, or checks across several fields | 2-3 required fields: a constructor is enough |
| **Prototype** | Cloning a configured object beats rebuilding it | Cheap plain objects |
| **Singleton (as a lifetime)** | One shared resource per process (a pool, a config) | "It is convenient to reach from anywhere" |

## Step 1: Factory, pick the subtype

### By hand

Look at the code that creates the object. If a `switch` on a name sits inside business logic, every new type means editing that logic. Move the **choice** into data: a table from a name to a *recipe* (a callable that makes the object). The business logic only asks the table.

### Step 1: the if-chain in the service

```python
class EmailSender:
    def send(self, to, body):
        return f"email -> {to}: {body}"


class SmsSender:
    def send(self, to, body):
        return f"sms -> {to}: {body}"


class Checkout:
    def notify(self, channel, to, body):
        if channel == "email":
            sender = EmailSender()
        elif channel == "sms":
            sender = SmsSender()
        else:
            raise ValueError(f"unknown channel: {channel}")
        return sender.send(to, body)


print(Checkout().notify("sms", "+91 99", "paid"))
try:
    Checkout().notify("slack", "#ops", "paid")
except ValueError as e:
    print(e)
```

```text
sms -> +91 99: paid
unknown channel: slack
```

It works, and that is the trap: the day Slack arrives you must edit `Checkout`, the hot path that is already tested and shipped. Every channel touches the same function.

### Step 2: a registry of recipes

```python
class EmailSender:
    def send(self, to, body):
        return f"email -> {to}: {body}"


class SmsSender:
    def send(self, to, body):
        return f"sms -> {to}: {body}"


class SenderRegistry:
    def __init__(self):
        self._factories = {}

    def register(self, channel, factory):
        key = channel.strip().lower()
        if key in self._factories:
            raise ValueError(f"already registered: {key}")
        self._factories[key] = factory

    def create(self, channel):
        factory = self._factories.get(channel.strip().lower())
        if factory is None:
            raise ValueError(f"unknown channel: {channel}")
        return factory()                       # a NEW sender each time


class Checkout:
    def __init__(self, registry):
        self._registry = registry

    def notify(self, channel, to, body):
        return self._registry.create(channel).send(to, body)   # no channel names here


registry = SenderRegistry()
registry.register("email", EmailSender)
registry.register("sms", SmsSender)
print(Checkout(registry).notify("SMS", "+91 99", "paid"))


class SlackSender:
    def send(self, to, body):
        return f"slack -> {to}: {body}"


registry.register("slack", SlackSender)                        # the ONLY line that changes
print(Checkout(registry).notify("slack", "#ops", "paid"))
```

```text
sms -> +91 99: paid
slack -> #ops: paid
```

`Checkout` knows no channel names and was not edited. Adding a channel is a new class and one `register` line: that is the open/closed idea from [04](../04-solid-principles/README.md) applied to **creation**. Two details to say aloud: the key is normalised in one place (so `"SMS"` finds `sms`), and a duplicate registration is an **error**, because a second `register("email", ...)` that quietly replaced the first is a bug nobody can find.

### Step 3: Abstract Factory, a whole matching family

Use it when products must be **consistent with each other**. The factory is the guarantee: a client that holds a `WinFactory` cannot be handed a Mac checkbox.

```python
from abc import ABC, abstractmethod


class Button(ABC):
    @abstractmethod
    def render(self): ...


class Checkbox(ABC):
    @abstractmethod
    def render(self): ...


class WinButton(Button):
    def render(self):
        return "[ OK ]"


class MacButton(Button):
    def render(self):
        return "( OK )"


class WinCheckbox(Checkbox):
    def render(self):
        return "[x]"


class MacCheckbox(Checkbox):
    def render(self):
        return "(x)"


class UiFactory(ABC):
    @abstractmethod
    def create_button(self): ...

    @abstractmethod
    def create_checkbox(self): ...


class WinFactory(UiFactory):
    def create_button(self):
        return WinButton()

    def create_checkbox(self):
        return WinCheckbox()


class MacFactory(UiFactory):
    def create_button(self):
        return MacButton()

    def create_checkbox(self):
        return MacCheckbox()


def render_form(factory):
    # The client never names a concrete class, and cannot mix families by accident.
    return f"{factory.create_button().render()} {factory.create_checkbox().render()}"


print(render_form(WinFactory()), "|", render_form(MacFactory()))
```

```text
[ OK ] [x] | ( OK ) (x)
```

The price: adding a new *product* (a `Slider`) touches every factory. That is why Abstract Factory is for a **family** that really must match, and a plain registry is right for a single product type.

## Step 2: Builder, assemble with one gate

### By hand

A constructor with six positional arguments is unreadable (`Notification("a", "b", None, "high", (), True)`: what is `True`?), and it lets invalid combinations through (a high-priority message with no subject). A builder fixes both: **named steps** to read, and **one method** that checks everything.

### Step 1: the constructor lets a half-valid object out

```python
class Notification:
    def __init__(self, recipient, body, subject=None, priority="normal", tags=()):
        self.recipient, self.body, self.subject = recipient, body, subject
        self.priority, self.tags = priority, tags


n = Notification("asha@x.com", "", priority="high")        # no body, no subject
print(repr(n.body), n.subject, n.priority)
n.priority = "whenever"                                     # and anyone can break it later
print(n.priority)
```

```text
'' None high
whenever
```

A message with no body, marked `high` with no subject, exists and travels through the system. The checks are nowhere, because the constructor is the only door and it checks nothing.

### Step 2: setters store, `build()` decides

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Notification:
    recipient: str
    body: str
    subject: object
    priority: str
    tags: tuple


class NotificationBuilder:
    def __init__(self, recipient):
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

    def build(self):                                       # the ONLY gate
        if not self._body or not self._body.strip():
            raise ValueError("body required")
        if self._priority not in ("low", "normal", "high"):
            raise ValueError("priority must be low, normal or high")
        if self._priority == "high" and not self._subject:
            raise ValueError("a high priority notification needs a subject")
        return Notification(self._recipient, self._body, self._subject,
                            self._priority, tuple(self._tags))   # a COPY of the tags


builder = NotificationBuilder("asha@x.com").with_body("Thanks").with_tag("billing")
first = builder.build()
builder.with_tag("eu")
second = builder.build()
print(first.tags, second.tags)

try:
    NotificationBuilder("asha@x.com").with_body("Thanks").with_priority("high").build()
except ValueError as e:
    print("refused:", e)

try:
    first.body = "changed"
except AttributeError as e:
    print("frozen:", type(e).__name__)
```

```text
('billing',) ('billing', 'eu')
refused: a high priority notification needs a subject
frozen: FrozenInstanceError
```

Three rules make a builder interview-proof, and each is visible above: **`build()` is the only gate** (the high-priority rule involves two fields, so it can only be checked at the end); **the product is immutable** (a frozen dataclass, so no one edits it later); and **`build()` copies** (`tuple(self._tags)`), so `with_tag("eu")` after the first build cannot reach into a message that was already handed out.

In Python a `@dataclass(frozen=True)` with defaults and keyword arguments is often the whole builder. Reach for the fluent class when the validation or the assembly is real.

## Step 3: Prototype, clone expensive state

### By hand

Copy a configured object instead of rebuilding it from scratch: a parsed schema, a warm cache entry, a game unit with a heavy setup. Then ask the one question that decides the design: **do the clone and the original share their children?** A shallow copy shares them. A deep copy does not.

### Step 1: shallow versus deep

```python
import copy


class Schema:
    def __init__(self, name, fields):
        self.name, self.fields = name, fields

    def clone(self, deep=True):
        return copy.deepcopy(self) if deep else copy.copy(self)


base = Schema("order", ["id", "total"])
shallow = base.clone(deep=False)
shallow.fields.append("coupon")
print("shallow leaks:", base.fields)

base = Schema("order", ["id", "total"])
deep = base.clone()
deep.fields.append("coupon")
print("deep is safe :", base.fields, deep.fields)
```

```text
shallow leaks: ['id', 'total', 'coupon']
deep is safe : ['id', 'total'] ['id', 'total', 'coupon']
```

The interview line: *"I would expose `clone()` only if construction cost is proven; otherwise a factory is clearer. If I do, I make the copy deep, or make the children immutable (a tuple instead of a list) so sharing them is harmless."*

## Step 4: Singleton, one instance done right

### By hand

Two questions, in order. **Do you really need exactly one?** (A connection pool, a config object: maybe. A "convenient logger": no.) **Who creates it, and when?** If the answer is "whoever calls `instance()` first", then two threads can both be first.

### Step 1: the race

````carousel
```python
import threading
import time


class NaivePool:
    _instance = None
    created = 0

    def __init__(self):
        time.sleep(0.05)                  # stand-in for opening connections
        NaivePool.created += 1

    @classmethod
    def instance(cls):
        if cls._instance is None:         # every thread passes this check together
            cls._instance = cls()
        return cls._instance


class SafePool:
    _instance = None
    _lock = threading.Lock()
    created = 0

    def __init__(self):
        time.sleep(0.05)
        SafePool.created += 1

    @classmethod
    def instance(cls):
        if cls._instance is None:                 # fast path, no lock
            with cls._lock:
                if cls._instance is None:         # re-check inside the lock
                    cls._instance = cls()
        return cls._instance


def hammer(get):
    threads = [threading.Thread(target=get) for _ in range(20)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()


hammer(NaivePool.instance)
hammer(SafePool.instance)
print("naive created", NaivePool.created, "| safe created", SafePool.created)
```
<!-- slide -->
```csharp
public sealed class DbPool
{
    // Lazy<T> with ExecutionAndPublication: exactly one construction, thread-safe.
    private static readonly Lazy<DbPool> _instance =
        new(() => new DbPool(), LazyThreadSafetyMode.ExecutionAndPublication);

    public static DbPool Instance => _instance.Value;
    private DbPool() { }
}

// Better: no static at all. The container owns the lifetime.
// services.AddSingleton<IDbPool, DbPool>();
```
<!-- slide -->
```go
var (
	pool     *DbPool
	poolOnce sync.Once
)

// Pool returns the process-wide pool; sync.Once guarantees a single init.
func Pool() *DbPool {
	poolOnce.Do(func() { pool = newDbPool() })
	return pool
}
```
````

Run the Python slide and it prints `naive created 20 | safe created 1`: twenty threads, twenty pools, versus exactly one. The naive pool reliably misbehaves here because `__init__` sleeps; in production the window is smaller but the bug is the same. **War story (compressed):** 80 boot threads all saw `null`, each opened a 50-connection pool, and Postgres refused thousands of connections: a SEV-1 caused by one unlocked `if`. The fix is a language primitive (`Lazy<T>`, `sync.Once`, a module import) **or**, better, no static at all.

### Step 2: the lifetime belongs to a container

```python
class Container:
    def __init__(self):
        self._entries = {}
        self._cache = {}

    def register(self, name, factory, lifetime="transient"):
        self._entries[name] = (factory, lifetime)

    def resolve(self, name):
        factory, lifetime = self._entries[name]
        if lifetime == "singleton" and name in self._cache:
            return self._cache[name]
        instance = factory(self)                      # the factory may resolve its own needs
        if lifetime == "singleton":
            self._cache[name] = instance
        return instance


class Pool:
    opened = 0

    def __init__(self):
        Pool.opened += 1


class Repo:
    def __init__(self, pool):
        self.pool = pool


c = Container()
c.register("pool", lambda c: Pool(), "singleton")
c.register("repo", lambda c: Repo(c.resolve("pool")))         # transient
r1, r2 = c.resolve("repo"), c.resolve("repo")
print(r1 is r2, r1.pool is r2.pool, Pool.opened)

other = Container()                                            # a fresh container, a fresh pool
other.register("pool", lambda c: Pool(), "singleton")
print(other.resolve("pool") is c.resolve("pool"), Pool.opened)
```

```text
False True 1
False 2
```

`Pool` and `Repo` are ordinary classes: no `instance()`, no static state. The **registration** says "one of these", so a test builds its own `Container` and gets its own pool, and nothing hides behind a global. The next step adds what a real container also needs: a name can be registered only once, and a cycle (`a` needs `b`, `b` needs `a`) must fail loudly instead of recursing forever. You write exactly that in the code editor below.

**Edges:** a singleton is shared by every thread, so its *state* must be thread-safe, not just its construction. And a singleton whose value is falsy (`0`, an empty list) is still a singleton: test the cache with `name in cache`, never with `if cache.get(name)`.

### Step 3: the whole thing, wired in one place

The whole program, in two languages: the senders come from a registry, the message from a builder, and **one composition root** wires them, so no class reaches for a global.

````carousel
```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Message:
    to: str
    body: str


class MessageBuilder:
    def __init__(self, to):
        self._to, self._body = to, ""

    def with_body(self, body):
        self._body = body
        return self

    def build(self):
        if not self._body:
            raise ValueError("body required")
        return Message(self._to, self._body)


class EmailSender:
    def send(self, m):
        return f"email -> {m.to}: {m.body}"


class SmsSender:
    def send(self, m):
        return f"sms -> {m.to}: {m.body}"


class SenderRegistry:
    def __init__(self):
        self._factories = {}

    def register(self, channel, factory):
        self._factories[channel] = factory

    def create(self, channel):
        try:
            return self._factories[channel]()
        except KeyError:
            raise ValueError(f"unknown channel: {channel}") from None


class Checkout:
    def __init__(self, registry):
        self._registry = registry

    def notify(self, channel, message):
        return self._registry.create(channel).send(message)


def compose():
    """The composition root: the one place that knows the concrete classes."""
    registry = SenderRegistry()
    registry.register("email", EmailSender)
    registry.register("sms", SmsSender)
    return Checkout(registry)


if __name__ == "__main__":
    checkout = compose()
    message = MessageBuilder("asha@x.com").with_body("Thanks").build()
    print(checkout.notify("email", message))
    print(checkout.notify("sms", message))
    try:
        checkout.notify("fax", message)
    except ValueError as e:
        print("refused:", e)
```
<!-- slide -->
```csharp
public sealed record Message(string To, string Body);

public sealed class MessageBuilder
{
    private readonly string _to;
    private string _body = "";
    public MessageBuilder(string to) => _to = to;
    public MessageBuilder WithBody(string body) { _body = body; return this; }

    public Message Build() =>
        string.IsNullOrEmpty(_body)
            ? throw new InvalidOperationException("body required")
            : new Message(_to, _body);
}

public interface ISender { string Send(Message m); }

public sealed class SenderRegistry
{
    private readonly Dictionary<string, Func<ISender>> _factories = new();
    public void Register(string channel, Func<ISender> factory) => _factories[channel] = factory;

    public ISender Create(string channel) =>
        _factories.TryGetValue(channel, out var make)
            ? make()
            : throw new ArgumentException($"unknown channel: {channel}");
}

public sealed class Checkout
{
    private readonly SenderRegistry _registry;
    public Checkout(SenderRegistry registry) => _registry = registry;
    public string Notify(string channel, Message m) => _registry.Create(channel).Send(m);
}

// Composition root: Program.cs, or the DI container's AddSingleton / AddTransient calls.
```
````

## When not to use creational patterns

| Pattern theater | Better |
| :--- | :--- |
| A factory for one class | Call the constructor |
| A builder for `(id, name)` | A constructor or a dataclass |
| A Singleton logger + config + database | Three small services, injected |
| Abstract Factory "for flexibility" with one family | A simple registry |
| `clone()` on a cheap object | Build a new one |

Creational patterns earn their keep when **creation varies** or **assembly is complex**. Otherwise they are YAGNI ([05](../05-core-design-principles/README.md)).

## Which tool?

| You see | Pattern | Do this |
| :--- | :--- | :--- |
| `if channel == "email" ... elif ...` in a service | Factory | A registry from name to recipe; the service asks it |
| Widgets that must all be Windows *or* all Mac | Abstract Factory | One factory per family |
| A constructor with 7 arguments, some optional | Builder | Named steps, one `build()` gate |
| A heavy configured object you need 100 copies of | Prototype | `deepcopy`, or immutable children |
| `Database.instance` called from everywhere | Singleton as a lifetime | Register it as a singleton in a container; inject it |
| Two classes, one field each | (none) | A constructor |

## A recipe

```mermaid
flowchart TD
  A["1. Who calls new?"] --> B{"2. Type varies?"}
  B -->|yes| C["3. Registry"]
  B -->|no| D{"4. Many options?"}
  D -->|yes| E["5. Builder"]
  D -->|no| F["6. Constructor"]
  C --> G{"7. Only one?"}
  E --> G
  F --> G
  G -->|yes| H["8. Lifetime"]
  G -->|no| I["9. Say what you skipped"]
  H --> I
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| `if channel == ...` inside `Checkout` | Every new channel edits the hot path | Registry + interface |
| `Config.Instance`, `Logger.Instance`, `Db.Instance` everywhere | Hidden dependencies, order-of-init bugs, untestable | Inject interfaces; one composition root |
| A factory that returns `dict[str, object]` | Type safety is lost; callers cast | Return the interface type |
| A builder that returns a half-valid object | Callers find the missing field at runtime | Validate everything in `build()` |
| A builder that hands its own list to the product | A later setter silently edits an old object | Copy in `build()`; freeze the product |
| Prototype with a shallow copy of mutable children | Clone and original share state | Deep copy, or immutable children |
| A duplicate `register` that overwrites | The first registration vanishes silently | Raise on a duplicate |
| Lazy singleton without a lock or `Once` | Several instances under load | `Lazy<T>`, `sync.Once`, or a container |

## Real-world examples

- **Payment and notification channels:** a registry from `"stripe"` or `"sms"` to a factory, wired once at start-up, so the service never branches on a name.
- **Query and request objects:** a builder for a search request with filters, paging and sort, validated in `build()` before anything hits the database.
- **Game and document editors:** prototypes cloned from a configured template, with a deep copy so edits to one unit do not change the template.
- **Connection pools and config:** one per process, but registered as a singleton lifetime in the DI container (ASP.NET, Spring) rather than a static `Instance`.

## Practice

Try each item before opening the answer.

### 1. By hand

Name the pattern: (a) `Notifier.for_channel("sms")` returns an `SmsSender`. (b) `Report().with_title("Q3").with_footer("v2").build()`. (c) `template.clone()` for each new enemy in a game. (d) `services.AddSingleton<IDbPool, DbPool>()`.

<details>
<summary>Answer</summary>

(a) **Factory** (a name picks the subtype). (b) **Builder** (named steps, `build()` last). (c) **Prototype** (copy a configured object; ask shallow or deep). (d) **Singleton as a lifetime**: one pool per container, no static.

</details>

### 2. Predict the output

```python
import copy

row = {"id": 1, "tags": ["a"]}
shallow = copy.copy(row)
deep = copy.deepcopy(row)
row["tags"].append("b")
print(shallow["tags"], deep["tags"])
```

<details>
<summary>Answer</summary>

```text
['a', 'b'] ['a']
```

The shallow copy shares the `tags` list with `row`, so it sees `"b"`. The deep copy was made before the append and owns its own list, so it does not.

</details>

### 3. Find the bug

```python
class Builder:
    def __init__(self):
        self._tags = []

    def with_tag(self, tag):
        self._tags.append(tag)
        return self

    def build(self):
        return {"tags": self._tags}


b = Builder().with_tag("one")
first = b.build()
b.with_tag("two")
print(first["tags"])
```

What does it print, and what is the smallest fix?

<details>
<summary>Answer</summary>

```text
['one', 'two']
```

`first` was built when there was only `"one"`, but it prints both: `build()` handed out the builder's **own list**, so the next `with_tag` changed an object that was already delivered. Fix: copy in `build()`, `{"tags": tuple(self._tags)}` (or `list(self._tags)`), and make the product immutable so nobody edits it afterwards.

</details>

### 4. Factory without the chain

Rewrite this so adding `"ios"` does not edit `send_push`:

```python
def send_push(platform, token):
    if platform == "android":
        return "fcm:" + token
    elif platform == "web":
        return "webpush:" + token
    raise ValueError("unknown platform")
```

<details>
<summary>Answer</summary>

```python
SENDERS = {
    "android": lambda token: "fcm:" + token,
    "web": lambda token: "webpush:" + token,
}


def send_push(platform, token):
    try:
        return SENDERS[platform](token)
    except KeyError:
        raise ValueError("unknown platform") from None


SENDERS["ios"] = lambda token: "apns:" + token          # the only line that changes
print(send_push("ios", "abc"))
```

```text
apns:abc
```

The choice became **data**. `send_push` never changes again; a new platform is one new entry. (For classes with state, store the class or a factory in the dictionary, as the registry above does.)

</details>

### 5. Singleton or not?

Your service has a `Logger`, a `Config`, a `DbPool` and a `RateLimiter`. A teammate makes all four Singletons with a static `instance()`. What do you say?

<details>
<summary>Answer</summary>

"One per process" is a **lifetime**, not a property of the class. The pool and the config may well be singleton *lifetimes*, but registered in a container and **injected**, so tests can pass a fake and nothing hides behind a global. The logger is usually provided by the framework. The rate limiter is probably per user or per key, so it is not a singleton at all. A static `instance()` on all four hides the dependencies and makes tests leak state into each other.

</details>

### 6. Why does the registry reject a duplicate?

`registry.register("email", EmailSender)` is called twice. Why raise instead of overwrite?

<details>
<summary>Answer</summary>

A silent overwrite means whichever call ran *last* wins, and the order of start-up code decides production behaviour. The first registration vanishes without a trace, and the bug appears as "emails go out the wrong way" with no error to point at. Raising makes the conflict visible at start-up, where it is cheap to fix.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Sender Registry (Factory)](/practice/code/sender-registry/):** a registry that creates the right sender, so `Checkout` never names a channel.
- **[Notification Builder](/practice/code/notification-builder/):** a builder with one gate and an immutable product that a later call cannot change.
- **[Lifetime Container (Singleton)](/practice/code/lifetime-container/):** singleton and transient lifetimes, dependencies resolved by the container, and a cycle that fails loudly.

## What you'd say in two minutes

> "I'd keep business code free of concrete `new` for anything that varies: a small registry maps `email` or `sms` to a factory, so Checkout depends only on the sender interface and Slack is one registration. If a message has many optional fields I'd use a builder where the setters only store and `build()` is the single gate, returning an immutable object and copying the lists. For a prototype I'd say shallow or deep out loud, and default to deep. I would not write a classic Singleton: a static `Instance` hides dependencies and races on first use, so I'd register the pool as a singleton lifetime in the container and inject an interface, with the constructor guarded by a lock or `Lazy` if there is no container. And if creation does not vary, I'd just call the constructor."

## Mini interview Q&A

<details>
<summary><strong>1. Factory Method vs Simple Factory? [BASIC]</strong></summary>

A simple factory is one function or registry that picks a subtype from a name. Factory Method is a creator hierarchy where subclasses override `create()`. Interviews usually accept a registry-based simple factory.

</details>

<details>
<summary><strong>2. When is Builder better than a constructor? [BASIC]</strong></summary>

When there are many optional fields, a readable fluent setup is wanted, or checks span several fields so they can only run at the end.

</details>

<details>
<summary><strong>3. Why are naive singletons dangerous? [BASIC]</strong></summary>

Lazy init races and creates several instances; they hide dependencies; and tests cannot replace them. Use `Lazy`, `Once` or, better, a container lifetime.

</details>

<details>
<summary><strong>4. Abstract Factory vs Factory? [BASIC]</strong></summary>

Abstract Factory creates a **family** of related products that must match. A factory (registry) creates one product type.

</details>

<details>
<summary><strong>5. Add Slack without editing Checkout. [SCENARIO]</strong></summary>

A `SlackSender` class and one `register("slack", SlackSender)` line. Checkout depends only on the sender interface.

</details>

<details>
<summary><strong>6. A connection pool under a traffic spike at start-up. [SCENARIO]</strong></summary>

Create it exactly once with a thread-safe primitive or a container singleton, cap its size, inject an interface, and never construct a pool in an unlocked `if null`.

</details>

<details>
<summary><strong>7. Is a Python module a singleton? [TRICKY]</strong></summary>

In practice yes: imports are cached, so a module-level object exists once per process. Still prefer explicit injection for stateful resources, so tests can substitute them.

</details>

<details>
<summary><strong>8. Prototype or factory for config-heavy objects? [TRICKY]</strong></summary>

Prototype when cloning is much cheaper than rebuilding and you can show it. A factory when construction from parameters is clear and cheap. If you clone, make it deep, or make the children immutable.

</details>

## Quiz

1. What is the point of a creational pattern?
   - A) To make classes shorter
   - B) To keep concrete `new` calls out of business logic
   - C) To remove interfaces
   - D) To avoid tests
2. A service has `if channel == "email" ... elif channel == "sms" ...`. What is the usual fix?
   - A) A longer if-chain
   - B) A global variable
   - C) A registry that maps a channel to a factory
   - D) A subclass per customer
3. When is Abstract Factory the right choice?
   - A) For one product type
   - B) When products must match as a family
   - C) Whenever you use an interface
   - D) Never
4. In a builder, where should the validation live?
   - A) In every setter
   - B) In the product's getters
   - C) Nowhere
   - D) In `build()`, the single gate
5. Why should `build()` copy the builder's list?
   - A) A later setter would otherwise change an object that was already delivered
   - B) Lists are slow
   - C) Python requires it
   - D) To save memory
6. What does a shallow copy of a dictionary holding a list share?
   - A) Nothing
   - B) The list
   - C) The dictionary
   - D) The interpreter
7. Why does `if instance is None: instance = Pool()` fail under threads?
   - A) Python forbids it
   - B) The check is too slow
   - C) Several threads can pass the check before any assigns
   - D) `None` is not comparable
8. What is the better way to get "one per process"?
   - A) A static `Instance` property
   - B) A container lifetime, with the interface injected
   - C) A global variable
   - D) A class with no constructor

<details>
<summary>Show Answer Key</summary>

1. **B**: callers stop naming concrete classes.
2. **C**: the choice becomes data.
3. **B**: a family that must stay consistent.
4. **D**: one gate, so one place to read.
5. **A**: otherwise the product shares the builder's state.
6. **B**: the top level is copied, the children are shared.
7. **C**: check-then-act is a race.
8. **B**: the registration owns the lifetime.

</details>

For more practice, take the full quiz set [Creational patterns](/practice/quiz/lld-creational-patterns/) (16 questions).

## Glossary

- **Factory:** code that chooses and creates the right subtype for a caller.
- **Registry:** a table from a name to a factory, so adding a type is data, not an edit.
- **Abstract Factory:** one factory that creates a whole family of matching products.
- **Builder:** step-by-step assembly where one `build()` method checks and returns the product.
- **Prototype:** creating an object by copying a configured one.
- **Shallow copy:** copies the top level; children are shared.
- **Deep copy:** copies the whole graph; nothing is shared.
- **Singleton:** exactly one instance per process (or per container).
- **Lifetime:** how long an instance lives and who shares it: singleton, transient, scoped.
- **Composition root:** the one place that knows the concrete classes and wires them.

> [!cheatsheet] Creational Patterns — Master Cheat Sheet
> ### 1. Pattern Selection
> - **Factory (Registry):** `name -> recipe` map; the service asks by key and never branches on `if/elif`. Reject duplicate registrations with an error.
> - **Abstract Factory:** A family of products that must match together (note: costly to add a new product type).
> - **Builder:** Setters store fields, `build()` validates in one gate, returns an immutable product, and copies mutable lists.
> - **Prototype:** Clone expensive pre-built state; state shallow vs deep explicitly and default to deep copy.
> - **Singleton:** Treat as a DI container lifetime, not a global `static Instance`.
>
> ### 2. Concurrency & Simplicity
> - **Race Protection:** Guard lazy check-then-create with a lock, `Lazy<T>`, or `sync.Once`.
> - **Default Rule:** If creation does not vary and assembly is simple, call `new` / the constructor directly.
>
> ### 3. Design & Interview Checklist
> - [ ] Replace `if channel == ...` chains with a factory registry so adding a type takes one registration
> - [ ] Validate all cross-field invariants in `Builder.build()` and return a frozen product
> - [ ] Default `Prototype.clone()` to deep copy so cloned objects never share mutable internals
> - [ ] Manage shared singletons via DI lifetimes instead of global static state

## Check yourself

> [!check]
> - I can replace an `if channel == ...` chain with a registry, and add a type by one line
> - I can say when Abstract Factory is worth it and when a registry is enough
> - I can write a builder with one gate, an immutable product and a copy in `build()`
> - I can explain shallow versus deep with an example of the bug
> - I can explain the singleton race and use a container lifetime instead
> - I can say when to just call the constructor

## Go deeper on the site

- [Core Design Principles](../05-core-design-principles/README.md): the previous lecture, and the YAGNI test for "do I need a factory yet?"
- [Structural Patterns](../07-structural-patterns/README.md): the next lecture
- [Design Patterns One at a Time](../25-design-patterns-one-at-a-time/README.md): each pattern with full UML
- [Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md): vehicle and spot creation under real requirements

## Further reading

- [Refactoring.Guru: Creational patterns](https://refactoring.guru/design-patterns/creational-patterns)
- [Python docs: copy, shallow and deep copy operations](https://docs.python.org/3/library/copy.html)
- [Microsoft Learn: dependency injection service lifetimes](https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection#service-lifetimes)
- [Go: sync.Once](https://pkg.go.dev/sync#Once)

## Summary

- **Creation behind an interface (Factory):** Use a registry (`name -> recipe`) so services create variants without `if/elif` chains, and fail loudly on duplicate registrations.
- **Assembly with one gate (Builder):** Collect optional parameters via setters, validate all invariants once in `build()`, copy mutable lists, and return an immutable product.
- **Clone and share safely (Prototype & Singleton):** Default Prototype to deep copy to prevent aliased state, and express Singleton as a thread-safe DI lifetime (`Lazy<T>`, `sync.Once`) rather than a global static.
- **Know when to skip patterns:** If creation does not vary and assembly is simple, plain `new` / constructor calls are the cleanest design.
## Next

**[07 · Structural Patterns](../07-structural-patterns/README.md)**: Adapter, Decorator, Facade, Proxy, Composite.
