# Structural Patterns — Adapter, Decorator, Facade, Proxy, Composite

<!-- hero: lld -->
**Low-Level Design · Lecture 7 · 55 minutes** · Prerequisites: [02 · OOP & UML](../02-oop-foundations-and-uml/README.md), [04 · SOLID](../04-solid-principles/README.md) and [06 · Creational Patterns](../06-creational-patterns/README.md).

> [!sixty]
> 1. **Structural patterns are wrappers, and the wrappers look alike.** What differs is the **intent**, and interviewers grade the intent: say *why* you wrap before you say which pattern it is.
> 2. **Adapter changes the interface.** A vendor SDK with the wrong shape becomes the interface *your* domain owns (`charge(user, cents)`), and the SDK's types and exceptions never leave the adapter.
> 3. **Decorator keeps the interface and adds a behaviour** (logging, retries, a cache). Decorators stack, **the order matters**, and each one only ever calls *inward*.
> 4. **Proxy keeps the interface and controls access** (cache, lazy load, auth, remote). **Facade gives one simple door to many classes**, and is not a transaction.
> 5. **Composite lets a tree answer one interface.** A file and a directory both have `size()`, so the client never branches on "leaf or group", and the group must refuse cycles.

## Roadmap

Creational patterns decide who makes the object. Structural patterns decide **how objects fit together without the caller noticing**. They show up when an interviewer says *"We must call Stripe's SDK but our checkout only knows `PaymentGateway`"*, *"Add timing and retries without editing the repository class"*, or *"How would you model files and folders so size works on both?"* The trap is the same every time: five patterns that share a shape, and a candidate who names the wrong one. We build each from a small example and run it.

After this lecture you will be able to:

- pick between Adapter, Decorator, Facade, Proxy and Composite from the *intent*
- write an adapter that keeps a vendor's types and errors out of your domain
- stack decorators and predict what changes when the order changes
- say why a Facade is not a transaction, and what a Proxy adds that a Decorator does not
- write a composite that refuses a cycle
- name the war story behind "decorators only call inward"

> [!key] Ask **"what changes: the interface, the behaviour, the surface area, or the access?"** Interface: Adapter. Behaviour: Decorator. Surface area: Facade. Access: Proxy. Trees: Composite.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw the four wrapper shapes (Adapter, Decorator, Facade, Proxy) side by side, then run the Python demos below.

> [!tip] **PDF Study Pack (Python Edition):** [Structural Design Patterns — Complete Guide (Python PDF)](/notes/lld-study-pack/patterns-structural-complete-guide.pdf). One pattern per lesson with full UML: [25 · Design Patterns One at a Time](../25-design-patterns-one-at-a-time/README.md).

## A puzzle: same two wrappers, other order

Two decorators wrap the same function: `exclaim` adds `"!"`, and `cut` keeps the first three characters. What do these two lines print?

```python
def exclaim(f):
    return lambda s: f(s) + "!"


def cut(f):
    return lambda s: f(s)[:3]


def base(s):
    return s


print(cut(exclaim(base))("hello"))
print(exclaim(cut(base))("hello"))
```

Same two decorators, same input. Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
hel
hel!
```

`cut(exclaim(base))` runs `exclaim` first and then cuts, so the `"!"` is added to `"hello!"` and then removed. `exclaim(cut(base))` cuts first and then adds, so the `"!"` survives. **Decorators compose, but they do not commute**: the outermost one sees the call first and the result last. Every real stack (retry, cache, logging, auth) has an order that matters.

</details>

## When this shows up in an interview

```mermaid
flowchart TD
  Q["Wrap something"] --> A{"Shape differs?"}
  A -->|yes| AD["Adapter"]
  A -->|no| B{"Add behaviour?"}
  B -->|yes| DE["Decorator"]
  B -->|no| C{"Control access?"}
  C -->|yes| PR["Proxy"]
  C -->|no| D{"Many to one?"}
  D -->|yes| FA["Facade"]
  D -->|no| CO["Composite (a tree)"]
```

### Cheat view

| Pattern | Intent | Interface vs inner | Smell it fixes |
| :--- | :--- | :--- | :--- |
| **Adapter** | Make an incompatible API fit yours | **Different** (target is not adaptee) | `if vendor == stripe: call it differently` |
| **Decorator** | Add a responsibility | **Same** | A subclass per combination (`LoggedCachedRepo`) |
| **Facade** | Hide a subsystem behind one door | **New, simpler** | A God client calling 8 services |
| **Proxy** | Control access (cache, lazy, auth, remote) | **Same** | Clients build expensive objects eagerly |
| **Composite** | Part-whole tree, uniform API | Leaf and group share a type | `if isDirectory: ... else: ...` everywhere |
| **Bridge** | Vary abstraction and implementation independently | Two hierarchies | `WindowsButton`, `MacButton`, `WindowsCheckbox`... |
| **Flyweight** | Share immutable intrinsic state | Shared + context passed in | A million identical glyph objects |

```text
Adapter   incompatible -> compatible     (translate)
Decorator same -> same + extras          (stack features)
Facade    many -> one simple             (orchestrate)
Proxy     same -> same + gate            (control / virtualize)
```

## Step 1: Adapter, change the interface

### By hand

Write down two columns: **the interface your code wants** and **the interface the vendor gives**. Everything that differs (names, units, argument order, return type, error type) goes into one class that sits between them. Nothing else in the program may import the vendor.

### Step 1: the vendor leaks into checkout

```python
class StripeSdk:
    def make_transaction(self, token, dollars):
        return "tx_success_99"


class PayPalSdk:
    def send_money(self, usd, email):
        return 200


class Checkout:
    def __init__(self, vendor):
        self.vendor = vendor

    def pay(self, user, cents):
        if hasattr(self.vendor, "make_transaction"):
            return self.vendor.make_transaction("tok_" + user, cents / 100).startswith("tx_success")
        elif hasattr(self.vendor, "send_money"):
            return self.vendor.send_money(cents / 100, user + "@example.com") == 200
        raise ValueError("unknown vendor")


print(Checkout(StripeSdk()).pay("asha", 1999), Checkout(PayPalSdk()).pay("asha", 1999))
```

```text
True True
```

It works, and every vendor adds another branch to `Checkout`: the checkout now knows tokens, dollars, emails and status codes. Add a third vendor and you edit the hot path again.

### Step 2: one adapter per vendor, one port for the domain

```python
from abc import ABC, abstractmethod


class VendorError(Exception):
    """Belongs to the vendor SDK."""


class PaymentError(Exception):
    """Belongs to OUR domain."""


class PaymentGateway(ABC):                       # the port: owned by us
    @abstractmethod
    def charge(self, user_id, amount_cents): ...


class StripeSdk:                                 # the SDK: not ours
    def make_transaction(self, token, dollars):
        if dollars > 1000:
            raise VendorError("limit exceeded")
        return "tx_success_99"


class StripeAdapter(PaymentGateway):
    def __init__(self, sdk):
        self._sdk = sdk

    def charge(self, user_id, amount_cents):
        try:
            result = self._sdk.make_transaction("tok_" + user_id, amount_cents / 100)
        except VendorError as e:
            raise PaymentError("vendor failed: " + str(e)) from None   # the SDK's error stops here
        return result.startswith("tx_success")


class PayPalSdk:
    def send_money(self, usd, email):
        return 200


class PayPalAdapter(PaymentGateway):
    def __init__(self, sdk):
        self._sdk = sdk

    def charge(self, user_id, amount_cents):
        return self._sdk.send_money(amount_cents / 100, user_id + "@example.com") == 200


class Checkout:
    def __init__(self, gateway):
        self._gateway = gateway                  # knows only the port

    def pay(self, user, cents):
        return self._gateway.charge(user, cents)


for gateway in (StripeAdapter(StripeSdk()), PayPalAdapter(PayPalSdk())):
    print(type(gateway).__name__, Checkout(gateway).pay("asha", 1999))

try:
    Checkout(StripeAdapter(StripeSdk())).pay("asha", 200_000)
except PaymentError as e:
    print("PaymentError:", e)
```

```text
StripeAdapter True
PayPalAdapter True
PaymentError: vendor failed: limit exceeded
```

`Checkout` never imports a vendor type, and the vendor's `VendorError` turns into **our** `PaymentError` at the boundary. A new vendor is a new adapter; nothing else is edited (dependency inversion from [04](../04-solid-principles/README.md)). Keep the adapter to **translation only**: if it also logs, caches and retries, it has become three patterns in one class.

## Step 2: Decorator, same interface, more behaviour

### By hand

If you need logging and caching and retries in every combination, subclassing gives you `LoggedRepo`, `CachedRepo`, `LoggedCachedRepo`, `CachedRetryRepo`... a class per combination. A decorator is **one class per behaviour** that holds an inner object with the same interface and forwards to it. You then stack them like layers.

### Step 1: two decorators, two orders

```python
from abc import ABC, abstractmethod


class Repo(ABC):
    @abstractmethod
    def get(self, key): ...


class SqlRepo(Repo):
    def __init__(self):
        self.reads = 0

    def get(self, key):
        self.reads += 1                           # stand-in for a slow query
        return {"id": key}


class LoggedRepo(Repo):
    def __init__(self, inner, log):
        self._inner, self._log = inner, log

    def get(self, key):
        self._log.append("get " + key)
        return self._inner.get(key)               # only ever calls INWARD


class CachedRepo(Repo):
    def __init__(self, inner):
        self._inner, self._cache = inner, {}

    def get(self, key):
        if key not in self._cache:
            self._cache[key] = self._inner.get(key)
        return self._cache[key]


log_a, db_a = [], SqlRepo()
cached_over_logged = CachedRepo(LoggedRepo(db_a, log_a))
cached_over_logged.get("a")
cached_over_logged.get("a")
print("cache outside:", log_a, "db reads", db_a.reads)

log_b, db_b = [], SqlRepo()
logged_over_cached = LoggedRepo(CachedRepo(db_b), log_b)
logged_over_cached.get("a")
logged_over_cached.get("a")
print("log outside  :", log_b, "db reads", db_b.reads)
```

```text
cache outside: ['get a'] db reads 1
log outside  : ['get a', 'get a'] db reads 1
```

Same two decorators, same two calls, two different logs. With the cache **outside**, the second call is answered before the logger sees it, so the log records only the calls that reached the database. With the log **outside**, it records every call the application made. Neither is wrong: they answer different questions, so pick the order on purpose and say which question you are answering.

> [!pitfall] **War story (compressed).** A payments HTTP stack was `Retry -> AuthToken -> HttpClient`. When the token refresh failed, `AuthToken` called the *outer* pipeline again, which called `AuthToken` again: infinite recursion, a `StackOverflowError` across the pods. **Fix:** decorators call **inward only**. Retry belongs in an outer policy or in a linear middleware pipeline, never "run the whole chain again" from the inside.

### Step 2: both languages

````carousel
```python
from abc import ABC, abstractmethod


class UserRepository(ABC):
    @abstractmethod
    def get_user(self, user_id): ...


class SqlUserRepository(UserRepository):
    def get_user(self, user_id):
        return {"id": user_id, "name": "Asha"}


class LoggingUserRepository(UserRepository):
    def __init__(self, inner, log):
        self._inner, self._log = inner, log

    def get_user(self, user_id):
        self._log.append("get_user " + user_id)
        return self._inner.get_user(user_id)


if __name__ == "__main__":
    log = []
    repo = LoggingUserRepository(SqlUserRepository(), log)
    print(repo.get_user("42"), log)
```
<!-- slide -->
```csharp
public interface IUserRepository
{
    UserDto GetUser(string userId);
}

public sealed class LoggingUserRepository : IUserRepository
{
    private readonly IUserRepository _inner;
    private readonly ILogger _log;

    public LoggingUserRepository(IUserRepository inner, ILogger log)
    {
        _inner = inner;
        _log = log;
    }

    public UserDto GetUser(string userId)
    {
        _log.LogInformation("get_user {UserId}", userId);
        return _inner.GetUser(userId);        // inward only
    }
}

// Wiring: services.Decorate<IUserRepository, LoggingUserRepository>();   (Scrutor)
```
````

Run the Python slide and it prints `{'id': '42', 'name': 'Asha'} ['get_user 42']`: the caller got the user, and the decorator recorded the call without the SQL class being edited.

**Extension points:** a new vendor is a new Adapter; a new cross-cutting concern is a new Decorator on the same interface. A decorator must keep the contract: one that swallows errors or changes what a method *means* breaks substitution ([04](../04-solid-principles/README.md)).

## Step 3: Facade, Proxy and Composite

### By hand

Three smaller questions. **Is the caller juggling many collaborators?** Give it one method (Facade). **Should the caller be unable to tell a gate exists?** Same interface with a gate in front (Proxy). **Is the data a tree?** Make the leaf and the group answer the same question (Composite).

### Step 1: Facade, one door

```python
from dataclasses import dataclass


class Inventory:
    def in_stock(self, sku):
        return sku != "sold-out"


class Billing:
    def __init__(self):
        self.refunds = 0

    def charge(self, cents):
        return cents > 0

    def refund(self, cents):
        self.refunds += 1


class Shipping:
    def schedule(self, sku):
        if sku == "bulky":
            raise RuntimeError("no carrier")
        return "trk-" + sku


@dataclass(frozen=True)
class CheckoutResult:
    ok: bool
    tracking: object = None
    reason: str = ""


class CheckoutFacade:
    """Thin orchestration. Business rules stay in the subsystems."""

    def __init__(self, inventory, billing, shipping):
        self._inventory, self._billing, self._shipping = inventory, billing, shipping

    def checkout(self, sku, cents):
        if not self._inventory.in_stock(sku):
            return CheckoutResult(False, reason="out of stock")
        if not self._billing.charge(cents):
            return CheckoutResult(False, reason="payment declined")
        try:
            return CheckoutResult(True, tracking=self._shipping.schedule(sku))
        except Exception:                          # a facade is NOT a transaction
            self._billing.refund(cents)            # so compensate explicitly
            return CheckoutResult(False, reason="shipping failed, refunded")


billing = Billing()
shop = CheckoutFacade(Inventory(), billing, Shipping())
print(shop.checkout("book", 1500))
print(shop.checkout("sold-out", 1500))
print(shop.checkout("bulky", 1500), "refunds:", billing.refunds)
```

```text
CheckoutResult(ok=True, tracking='trk-book', reason='')
CheckoutResult(ok=False, tracking=None, reason='out of stock')
CheckoutResult(ok=False, tracking=None, reason='shipping failed, refunded') refunds: 1
```

One product action over three subsystems. **Edges:** a Facade is **not a transaction**: when billing succeeded and shipping threw, the facade must compensate (the refund above), or you have charged for a parcel that never left. And facades drift into God objects: keep it orchestration, with the rules inside the subsystems. A facade that just forwards every subsystem method is not a facade.

### Step 2: Proxy, a cache that callers never see

```python
class SlowProductService:
    def __init__(self):
        self.calls = 0

    def get(self, product_id):
        self.calls += 1                            # stand-in for a slow database
        return {"id": product_id, "price_cents": 1999}


class CachingProductProxy:
    def __init__(self, inner, ttl_s, clock):
        self._inner, self._ttl, self._clock = inner, ttl_s, clock
        self._cache = {}

    def get(self, product_id):
        now = self._clock()
        hit = self._cache.get(product_id)
        if hit and now - hit[0] < self._ttl:
            return dict(hit[1])                    # a copy: callers cannot corrupt the cache
        value = self._inner.get(product_id)
        self._cache[product_id] = (now, value)
        return dict(value)


slow = SlowProductService()
now = [0.0]
cached = CachingProductProxy(slow, ttl_s=30, clock=lambda: now[0])
cached.get("p1")
cached.get("p1")                                   # a hit
print("calls after two reads :", slow.calls)
now[0] = 31.0                                      # the TTL passes
cached.get("p1")
print("calls after the expiry:", slow.calls)

item = cached.get("p1")
item["price_cents"] = 0                            # the caller edits its copy
print(cached.get("p1")["price_cents"])
```

```text
calls after two reads : 1
calls after the expiry: 2
1999
```

Client code still calls `service.get(id)` and never learns a cache exists. The clock is **injected**, so the test needs no `sleep`, and the proxy returns **copies** so a caller cannot corrupt the cache. What it still lacks (say so in the interview): a lock when threads share it, protection against a **stampede** (many threads miss at once), and a size limit with eviction; see [18 · LRU/LFU Cache](../18-lru-lfu-cache-and-rate-limiter/README.md).

| Proxy kind | Behaviour |
| :--- | :--- |
| Virtual | Create the expensive subject on first use |
| Cache | Return a stored result; refresh on a miss or after a TTL (the demo) |
| Protection | Check authorisation before forwarding |
| Remote | A local stub that talks over the network |

**Decorator or Proxy?** Both keep the interface. If the **client asked** for the extra behaviour ("log every call"), it is a Decorator. If the client should not know a gate exists (a cache, a lazy load, an auth check), it is a Proxy. When in doubt, defend your answer by intent.

### Step 3: Composite, a tree with one interface

```python
from abc import ABC, abstractmethod


class FsNode(ABC):
    @abstractmethod
    def size(self): ...


class File(FsNode):
    def __init__(self, name, size_bytes):
        self.name, self._size = name, size_bytes

    def size(self):
        return self._size


class Directory(FsNode):
    def __init__(self, name):
        self.name = name
        self._children = []

    def add(self, node):
        if node is self:
            raise ValueError("a directory cannot contain itself")   # a cycle would recurse forever
        self._children.append(node)
        return self

    def size(self):
        return sum(child.size() for child in self._children)         # no leaf-or-group branching


root = Directory("root").add(File("a.txt", 100)).add(Directory("docs").add(File("b.md", 50)))
print("size:", root.size())

try:
    root.add(root)
except ValueError as e:
    print("refused:", e)
```

```text
size: 150
refused: a directory cannot contain itself
```

Files and directories both implement `size()`; a directory sums its children, and each child decides for itself, so the tree can be any depth. UI widgets and org charts use the same idea. **Interview line:** *"The client recurses on the component interface; it never branches on leaf versus group."* **Edges:** refuse cycles (including a directory that contains one of its ancestors), and decide whether `add` and `remove` live on the shared interface (transparent) or only on the group (safe). You write the full version, with ancestors and duplicate names, in the code editor below.

### Step 4: Bridge and Flyweight, when they earn a mention

**Bridge:** two axes vary independently (a notification *kind* times a delivery *transport*). Prefer it to a Cartesian product of subclasses. Unlike an Adapter, which wraps an existing foreign type after the fact, a Bridge is a deliberate split from day one. **Flyweight:** share *immutable* intrinsic state (glyph metrics, tile textures) and pass the extrinsic state (position) in. Wrong use: sharing mutable user entities.

## When not to use them

| Temptation | Better |
| :--- | :--- |
| An Adapter that also logs, caches and retries | Adapter for shape; Decorators or a Proxy for the rest |
| A Decorator that changes what a method means | Keep the contract; add a parallel method |
| A Facade that exposes every subsystem method | That is a pass-through; redesign it |
| A Proxy that adds unrelated features | That is a Decorator wearing a Proxy name |
| A wrapper around a class you own and can just change | Change the class |
| A shared Flyweight with mutable fields | Race bugs; keep the shared state immutable |

## Which tool?

| You see | Pattern | Do this |
| :--- | :--- | :--- |
| Vendor SDK names, units or errors differ from yours | Adapter | Implement your port; translate inside |
| "Add logging / metrics / retries without editing the class" | Decorator | One wrapper per concern, same interface |
| Clients calling inventory, billing and shipping separately | Facade | One `checkout()`; compensate on failure |
| "Cache reads, callers must not change" | Proxy | Same interface, TTL, a copy on return |
| Files and folders, UI widgets, an org chart | Composite | Leaf and group share one interface |
| Two independent axes of variation | Bridge | Two hierarchies joined by composition |

## A recipe

```mermaid
flowchart TD
  A["1. Fixed thing"] --> B{"2. Shape differs?"}
  B -->|yes| D["3. Adapter"]
  B -->|no| E{"4. Extra or gate?"}
  E -->|"wanted"| F["5. Decorator"]
  E -->|"hidden"| G["6. Proxy"]
  D --> H{"7. Many classes?"}
  F --> H
  G --> H
  H -->|yes| I["8. Facade"]
  H -->|no| J["9. Say the order"]
  I --> J
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| Vendor types in the domain (`StripeError` caught in checkout) | Replacing the vendor edits everything | Translate in the adapter; raise your own error |
| An Adapter that also retries and logs | Three patterns in one class | Adapter for shape, Decorators for the rest |
| A Decorator that calls the outer chain | Infinite recursion | Call inward only |
| Stacking decorators without thinking about order | Logs and retries mean different things | Choose the order, and say why |
| A Facade treated as a transaction | Billing succeeded, shipping failed, no compensation | Compensate explicitly (refund, undo) |
| A caching Proxy that returns its own mutable dict | A caller edits the cache for everyone | Return a copy, or an immutable value |
| A Composite that allows cycles | `size()` recurses until the stack overflows | Refuse `add` when it would create a cycle |

## Real-world examples

- **Payment and SMS vendors:** one port (`PaymentGateway`), an adapter per vendor, and the vendor's errors turned into yours at the boundary.
- **HTTP clients and middleware:** retry, auth, metrics and logging as stacked layers (ASP.NET and Express middleware are Decorators in a pipeline).
- **A caching layer in front of a database:** a Proxy with a TTL, so no caller changes.
- **File systems, UI trees and org charts:** a Composite, so "total size" or "render" works on a leaf and a whole branch alike.

## Practice

Try each item before opening the answer.

### 1. By hand

Name the pattern: (a) wrap `LegacySoapClient` so the app calls `get_customer(id)`. (b) wrap a repository so every call is timed. (c) one `PlaceOrder.run()` that calls inventory, billing and shipping. (d) a `LazyImage` that downloads the file on first `draw()`.

<details>
<summary>Answer</summary>

(a) **Adapter** (the shape differs). (b) **Decorator** (same interface, added behaviour the client wants). (c) **Facade** (many classes, one door). (d) **Proxy** (virtual: the same interface, the access is deferred).

</details>

### 2. Predict the output

```python
def twice(f):
    return lambda x: f(f(x))


def add_one(x):
    return x + 1


def double(x):
    return x * 2


print(twice(add_one)(5), twice(double)(5), twice(twice(add_one))(0))
```

<details>
<summary>Answer</summary>

```text
7 20 4
```

`twice(add_one)(5)` is `add_one(add_one(5))`, so 7. `twice(double)(5)` is `double(double(5))`, so 20. `twice(twice(add_one))(0)` applies `add_one` four times, so 4. Wrapping a wrapper is fine as long as each layer keeps the same shape (a function from one value to one value), which is exactly the Decorator contract.

</details>

### 3. Find the bug

```python
class CachedRepo:
    def __init__(self, inner):
        self._inner, self._cache = inner, {}

    def get(self, key):
        if key not in self._cache:
            self._cache[key] = self._inner.get(key)
        return self._cache[key]


class Inner:
    def get(self, key):
        return {"tags": ["a"]}


repo = CachedRepo(Inner())
first = repo.get("x")
first["tags"].append("hacked")
print(repo.get("x"))
```

What does it print, and what is the smallest fix?

<details>
<summary>Answer</summary>

```text
{'tags': ['a', 'hacked']}
```

The proxy handed out the **same dictionary it stores**, so one caller's edit changed what everyone else reads. Fix: return a copy (`copy.deepcopy(value)`, because the value holds a list), or store an immutable value (a tuple or a frozen dataclass) so there is nothing to corrupt.

</details>

### 4. Which order?

You wrap an HTTP client with **Retry**, **Metrics** and **Auth** (adds a token header). If Metrics should count *every attempt*, where does it sit relative to Retry? If it should count *user requests*, where?

<details>
<summary>Answer</summary>

Counting every attempt: Metrics **inside** Retry (`Retry(Metrics(Auth(client)))`), because Retry calls it once per attempt. Counting user requests: Metrics **outside** Retry (`Metrics(Retry(Auth(client)))`), because it sees one call however many attempts happen inside. Auth sits closest to the client so each retry gets a fresh header. The order is the design.

</details>

### 5. Adapter or Facade?

Your app must talk to a legacy billing system with 12 methods, but you only ever need `invoice(order)`. A teammate says "adapter", another says "facade". Who is right?

<details>
<summary>Answer</summary>

Both can be, so decide by the *intent*. If the point is to make the legacy API fit **an interface your domain already defines** (`InvoicePort.invoice(order)`), it is an **Adapter**. If the point is to give callers a simpler API over many of its methods, it is a **Facade**. In practice you often write a Facade over the 12 methods and expose it through your own port, and say so out loud.

</details>

### 6. Why must `add` refuse an ancestor?

`a.add(b)` and then `b.add(a)`, where both are directories. What goes wrong without a check, and where does the check have to look?

<details>
<summary>Answer</summary>

`a` now holds `b` and `b` holds `a`, so `a.size()` calls `b.size()`, which calls `a.size()` again: infinite recursion and a stack overflow. The check must look **down from the node being added**: refuse if the node *is* the directory, or if the directory appears anywhere below the node. Checking only `node is self` misses `a.add(b)` after `b.add(a)`.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Payment Adapter](/practice/code/payment-adapter/):** translate a vendor SDK's token, dollars and exceptions into your own interface.
- **[Retry and Logging Decorators](/practice/code/retry-logging-decorators/):** two wrappers with one interface, and the order that changes what is logged.
- **[File Tree (Composite)](/practice/code/file-tree-composite/):** files and directories under one interface, with duplicate names and cycles refused.

## What you'd say in two minutes

> "I start from intent. Stripe's methods do not match our `PaymentGateway`, so an Adapter translates the token, the units and the vendor's errors, and the SDK never leaks into checkout. Timing, retries and caching keep the same `Repository` interface, so each is a Decorator, and I choose the order on purpose: retry outside metrics if I want to count attempts. If a caller juggles inventory, billing and shipping, that is a Facade, and I remember it is not a transaction, so I compensate when shipping fails. A caching layer the caller cannot see is a Proxy, with an injected clock and a copy on return. For files and folders I use a Composite so `size()` works on both, and `add` refuses a cycle. And decorators only ever call inward, so we never recurse the way that incident did."

## Mini interview Q&A

<details>
<summary><strong>1. Adapter vs Facade? [BASIC]</strong></summary>

An Adapter makes **one** foreign interface match yours. A Facade gives a **simple API over many** objects. The Adapter changes shape; the Facade reduces surface area.

</details>

<details>
<summary><strong>2. Decorator vs Proxy? [BASIC]</strong></summary>

Both keep the interface. A Decorator adds behaviour the client wants; a Proxy controls access, lifetime or location of the real subject, and the client need not know.

</details>

<details>
<summary><strong>3. When is Composite the right model? [BASIC]</strong></summary>

When clients should treat one object and a group of them the same way: file trees, UI, org charts, one component interface.

</details>

<details>
<summary><strong>4. Why can a Decorator break LSP? [TRICKY]</strong></summary>

If it weakens a guarantee (swallows errors, drops results, adds a new failure), it is not substitutable. Keep the postconditions and add behaviour only.

</details>

<details>
<summary><strong>5. Wrap a legacy SOAP client for a modern port. [SCENARIO]</strong></summary>

Define the port your app owns, and implement an Adapter that maps the DTOs and the errors. SOAP types must not escape the adapter's package.

</details>

<details>
<summary><strong>6. Add auth, metrics and retries around an HTTP client. [SCENARIO]</strong></summary>

A linear pipeline or ordered Decorators that only call `inner`. Retry is outermost if you want to count attempts below it; never let an inner layer call the outer chain.

</details>

<details>
<summary><strong>7. Cache expensive reads without changing callers. [SCENARIO]</strong></summary>

A caching Proxy with the same interface: define the TTL and invalidation, inject the clock, return copies, and say what it lacks (stampede, eviction, locking).

</details>

<details>
<summary><strong>8. Bridge vs Adapter? [TRICKY]</strong></summary>

An Adapter wraps an *existing* foreign type after the fact. A Bridge is a deliberate split so abstraction and implementation evolve independently from day one.

</details>

## Quiz

1. What is the one thing that tells Adapter, Decorator, Facade and Proxy apart?
   - A) Their syntax
   - B) Their intent
   - C) The language
   - D) The number of classes
2. A vendor SDK takes a token and float dollars; your code calls `charge(user, cents)`. Which pattern?
   - A) Adapter
   - B) Decorator
   - C) Composite
   - D) Flyweight
3. What does a Decorator keep the same as the thing it wraps?
   - A) The interface
   - B) The class name
   - C) The constructor only
   - D) Nothing
4. `Cached(Logged(db))` and `Logged(Cached(db))` are called twice with the same key. What differs?
   - A) Nothing
   - B) The database is read twice
   - C) The return value
   - D) What the log records
5. Why must decorators call only inward?
   - A) Python forbids otherwise
   - B) Calling the outer chain can recurse forever
   - C) It is faster
   - D) It saves memory
6. Why is a Facade not a transaction?
   - A) If billing succeeds and shipping fails, nothing undoes the charge unless you compensate
   - B) It cannot call two classes
   - C) Facades are slow
   - D) It rolls back automatically
7. What does a caching Proxy return to stay safe?
   - A) The stored dictionary itself
   - B) A copy, or an immutable value
   - C) `None`
   - D) A new proxy
8. Why must `Directory.add` refuse an ancestor?
   - A) Names would clash
   - B) Sorting would fail
   - C) A cycle makes `size()` recurse until the stack overflows
   - D) Directories must be empty

<details>
<summary>Show Answer Key</summary>

1. **B**: the shapes are alike, so the intent decides.
2. **A**: it changes the interface.
3. **A**: same interface, extra behaviour.
4. **D**: the outer layer sees every call, the inner layer only the ones that reach it.
5. **B**: re-entering the outer chain recurses.
6. **A**: compensate explicitly.
7. **B**: otherwise a caller edits the cache for everyone.
8. **C**: a cycle never ends.

</details>

For more practice, take the full quiz set [Structural patterns](/practice/quiz/lld-structural-patterns/) (16 questions).

## Glossary

- **Adapter:** a wrapper that makes one interface look like another.
- **Port:** the interface your domain owns and the adapters implement.
- **Decorator:** a wrapper with the same interface that adds a behaviour.
- **Facade:** one simple entry point over several subsystems.
- **Proxy:** a stand-in with the same interface that controls access.
- **Composite:** a tree where a leaf and a group share one interface.
- **Cross-cutting concern:** logging, metrics, retries, auth: behaviour that cuts across many classes.
- **Stampede:** many callers missing a cache together and all hitting the backend.
- **Bridge:** splitting abstraction from implementation so each varies on its own.
- **Flyweight:** sharing immutable state across many objects.

> [!cheatsheet] Structural Patterns — Master Cheat Sheet
> ### 1. Pattern Selection by What Changes
> - **Adapter:** Foreign API → your interface (*compatibility*).
> - **Decorator:** Same interface + stacked behavior (*features*).
> - **Facade:** Many collaborators → one simplified method (*surface area*).
> - **Proxy:** Same interface + gate, lazy init, or cache (*access control*).
> - **Composite:** Leaf + group share one interface (*trees*).
> - **Bridge & Flyweight:** Vary abstraction/implementation independently (Bridge); share immutable intrinsic state (Flyweight).
>
> ### 2. Ordering & Boundary Rules
> - **Decorator Order Matters:** `Cached(Logged(x))` behaves differently from `Logged(Cached(x))`.
> - **Inward Calls Only:** Decorators delegate inward and never reach around the stack.
> - **Facade != Transaction:** Simplifying a multi-service call does not make it atomic.
>
> ### 3. Design & Interview Checklist
> - [ ] Ask "what changes: interface, behavior, surface area, or access?" before picking a pattern
> - [ ] Document and test decorator stacking order when combining caching, logging, and retries
> - [ ] Keep Composite leaves and groups interchangeable under one interface
> - [ ] Avoid wrapping simple classes in unnecessary Facades or Proxies

## Check yourself

> [!check]
> - I can choose between Adapter, Decorator, Facade, Proxy and Composite from the intent
> - I can write an adapter that keeps the vendor's types and errors out of the domain
> - I can stack decorators and say what the order changes
> - I can say why a Facade is not a transaction, and what a caching Proxy must return
> - I can write a composite that refuses duplicates and cycles
> - I can retell the "decorators call inward only" incident

## Go deeper on the site

- [Creational Patterns](../06-creational-patterns/README.md): the previous lecture, where the wrappers get built
- [Behavioral Patterns I](../08-behavioral-patterns-i/README.md): the next lecture
- [Design Patterns One at a Time](../25-design-patterns-one-at-a-time/README.md): each pattern with full UML
- [LRU/LFU Cache and Rate Limiter](../18-lru-lfu-cache-and-rate-limiter/README.md): the eviction a real caching proxy needs
- [Library & Vending Machine](../13-library-and-vending-machine/README.md): the wrappers in a full problem

## Further reading

- [Refactoring.Guru: Structural patterns](https://refactoring.guru/design-patterns/structural-patterns)
- [Refactoring.Guru: Decorator vs Proxy](https://refactoring.guru/design-patterns/proxy)
- [Martin Fowler: Gateway](https://martinfowler.com/eaaCatalog/gateway.html)
- [Microsoft Learn: ASP.NET Core middleware](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/)

## Summary

- **Match the pattern to what changes:** Use **Adapter** to translate an interface, **Decorator** to stack behavior, **Facade** to simplify a subsystem, **Proxy** to control access, and **Composite** for uniform trees.
- **Decorator order is behavioral:** Wrapping `Cached(Logged(x))` vs `Logged(Cached(x))` changes what gets logged on cache hits, and decorators should only delegate inward.
- **Know the limits of Facade:** A Facade reduces surface area for callers, but it does not automatically provide transactional atomicity across collaborators.
- **Reserve Bridge and Flyweight for real scaling needs:** Use Bridge when abstraction and implementation vary independently, and Flyweight to share immutable intrinsic state.
## Next

**[08 · Behavioral Patterns I](../08-behavioral-patterns-i/README.md)**: Strategy, Observer, Command, State, Template Method.
