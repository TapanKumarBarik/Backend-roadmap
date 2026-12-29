# 20 · Anti-Patterns & Code Smells: Name It, Then Fix It

<!-- hero: lld -->
**Low-Level Design · Lecture 20 · 60 minutes** · Prerequisites: [02 · OOP & UML](../02-oop-foundations-and-uml/README.md), [04 · SOLID](../04-solid-principles/README.md) and [05 · Core Design Principles](../05-core-design-principles/README.md).

> [!sixty]
> 1. **A smell is a symptom, not a verdict.** Name the principle it breaks first (SRP, encapsulation, Law of Demeter), then pick the matching refactoring.
> 2. **Five smells carry most interviews:** God Object, Anemic Domain Model, Train Wreck, Primitive Obsession, Flag Argument.
> 3. **Answer in three beats:** smell, principle, refactoring ("a God Object with four reasons to change; I'd extract a hasher and a repository").
> 4. **Refactor under a test, one smell at a time.** No tests means write a characterisation test first.
> 5. **Say what you would not touch.** DTOs may be anemic, small classes need no split, and fewer reasons to change beats more files.

## Roadmap

*"Here is a 300-line `OrderManager`. Review it."* Or, mid-design: *"Your `Order` is just getters and setters and `OrderService` has all the rules. Is that okay?"* The interviewer wants a short list of high-signal smells, the principle each one violates, the smallest fix, and the judgement to leave the rest alone. This lecture builds that habit with runnable code: a value object, a rich order, and a smell detector.

After this lecture you will be able to:

- spot the five common smells in ten seconds
- name the violated principle before proposing a fix
- turn a primitive into a value object and an anemic bag into a rich entity
- flatten a train wreck without breaking Demeter's real meaning
- refactor under a characterisation test
- say when a refactoring is over-correcting

> [!key] **Smell, then principle, then the smallest refactoring, under a test.**

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Paste the "before" `UserManager` into [LLD Studio](/tools/lld-studio/) as a class diagram and count the arrows out of it. PDF: [Anti-Patterns & Code Smells](/notes/lld-study-pack/lld-20-anti-patterns-and-code-smells.pdf) or the [Complete Guide](/notes/lld-study-pack/lld-concurrency-and-interview-guide.pdf).

## A puzzle: the status anyone can set

An `Order` is a bag of fields, and the rules live in a service. A caller skips the service. What does the order look like afterwards?

```python
class Order:
    def __init__(self):
        self.status = "NEW"
        self.total = 100


order = Order()
order.status = "SHIPPED"          # never paid
print(order.status, order.total)
```

<details>
<summary>Answer</summary>

```text
SHIPPED 100
```

Nothing stopped it: an unpaid order is now `SHIPPED`. When state is public and rules live elsewhere, **every caller is a chance to break an invariant**. That is the **Anemic Domain Model**. The fix is to make the entity own its rules, so `order.ship()` raises unless the order is paid, and the invalid state cannot be reached.

</details>

## When this shows up in an interview

Three ways you meet it:

1. **Code review round:** "Review this 300-line class."
2. **Design round:** "Is it okay that `Order` has only getters and setters?"
3. **Follow-up:** "How would you test this without a database?"

The expected move: scan for a few high-signal smells, name the principle, say what you would extract, and say what you would **not** touch yet.

| Clarifying question | Why it matters |
| :--- | :--- |
| Are there tests today? | No tests means characterisation tests come before any refactoring |
| Is this a domain entity or a DTO? | DTOs and read models are allowed to be data bags |
| What changes most often? | Split along the real change pressure, not by taste |
| Is the code on a hot or shared path? | Risk decides step size and rollout |

```mermaid
flowchart TD
  God["UserManager: validate, hash, SQL, email"] -. "Extract Class" .-> Orch["UserRegistration (orchestrates)"]
  Orch --> V["EmailAddress"]
  Orch --> H["PasswordHasher"]
  Orch --> R["UserRepository"]
  Orch --> N["Notifier"]
```

| Smell | Symptom in ten seconds | Principle | Refactoring |
| :--- | :--- | :--- | :--- |
| **God Object** | 30+ methods, unrelated fields, named `Manager`/`Helper`/`Util` | SRP, cohesion | **Extract Class**, inject collaborators |
| **Anemic Domain Model** | Entity is fields and setters; rules live in `*Service` | Encapsulation | **Move Method** into the entity |
| **Train Wreck** | `a.b().c().d().zip()` | Law of Demeter | **Hide Delegate**, Tell Don't Ask |
| **Primitive Obsession** | `str` for email, `float` for money | Type safety, DRY validation | **Value Object** |
| **Flag Argument** | `process(user, is_vip)` with `if is_vip` everywhere | SRP | Split the method or use polymorphism |
| Shotgun Surgery | One feature needs edits in 12 files | Cohesion, OCP | Gather the logic (Strategy, one module) |
| Feature Envy | A method uses another class's data more than its own | Information Expert | Move it to the data owner |
| Speculative Generality | 14 abstract classes for one console logger | YAGNI, KISS | Delete; abstract at the second use |

| | Anemic | Rich |
| :--- | :--- | :--- |
| Entity | Data bag with public set/get | Private state plus behaviour methods |
| Rules live | In `OrderService`, `OrderHelper` | Next to the data they protect |
| Invariants | Any caller can set `status = "SHIPPED"` | `order.ship()` raises unless paid |
| Test | Mock five collaborators to test one rule | A plain unit test |

## Step 1: primitive obsession becomes a value object

### By hand

An email is a `str` in five places, so it is validated in five places (and forgotten in a sixth). Make **one** `EmailAddress` class: it validates **once**, at construction, normalises to lower case, is immutable, and compares by value. Everywhere else, holding an `EmailAddress` is proof the text was checked.

### Step 1: validate once, compare by value

```python
import re


class EmailAddress:
    __slots__ = ("_text",)
    _SHAPE = re.compile(r"[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+")

    def __init__(self, text):
        text = text.strip().lower()
        if not self._SHAPE.fullmatch(text):
            raise ValueError("not an email: " + repr(text))
        object.__setattr__(self, "_text", text)

    def __setattr__(self, name, value):
        raise AttributeError("EmailAddress is immutable")

    def __eq__(self, other):
        return isinstance(other, EmailAddress) and self._text == other._text

    def __hash__(self):
        return hash(self._text)

    def __str__(self):
        return self._text


a, b = EmailAddress("Ann@Example.com"), EmailAddress(" ann@example.com ")
print(a == b, a == "ann@example.com", len({a, b}), str(a))
for bad in ("ann", "ann@x"):
    try:
        EmailAddress(bad)
    except ValueError as error:
        print("rejected:", error)
```

```text
True False 1 ann@example.com
rejected: not an email: 'ann'
rejected: not an email: 'ann@x'
```

Two spellings of one address are **equal**, they collapse in a set, and they are never equal to a plain string, so a raw `str` cannot sneak past the check. The editor problem adds the full rules (length limits, dots, domain labels).

## Step 2: anemic model becomes a rich entity

### By hand

Move the rules onto the data. `Order` keeps `status` private and exposes **verbs**: `pay(amount)` only from `NEW`, `ship()` only from `PAID`, `cancel()` from `NEW` or `PAID` (a refund only if it was paid). Every illegal call raises **before** anything changes, so a rejected request leaves the order exactly as it was.

### Step 1: the entity owns its transitions

```python
class IllegalState(Exception):
    pass


class Order:
    def __init__(self, total):
        self._total, self._status, self._history = total, "NEW", ["NEW"]

    @property
    def status(self):
        return self._status

    def _move(self, allowed, new):
        if self._status not in allowed:
            raise IllegalState(f"cannot go from {self._status} to {new}")
        self._status = new
        self._history.append(new)

    def pay(self, amount):
        if self._status != "NEW":
            raise IllegalState("cannot pay in state " + self._status)
        if amount != self._total:
            raise ValueError("wrong amount")
        self._move(("NEW",), "PAID")

    def ship(self):
        self._move(("PAID",), "SHIPPED")


order = Order(100)
try:
    order.ship()
except IllegalState as error:
    print("blocked:", error)
order.pay(100)
order.ship()
print(order.status, order._history)
try:
    order.status = "NEW"
except AttributeError as error:
    print("read-only:", type(error).__name__)
```

```text
blocked: cannot go from NEW to SHIPPED
SHIPPED ['NEW', 'PAID', 'SHIPPED']
read-only: AttributeError
```

The bug from the puzzle is now unrepresentable: the only way to `SHIPPED` is through `pay()` then `ship()`. The editor problem adds `cancel()` with a refund, an items list and copies of the lists it hands out.

## Step 3: the train wreck and tell-don't-ask

### By hand

`order.customer.profile.address.zip` couples the caller to three classes' structure, and a missing address crashes it. Add `order.delivery_zip()`: each object hides the next hop and returns a safe default. The caller **tells** instead of **asking**.

### Step 1: hide the delegate

```python
class Address:
    def __init__(self, zip_code):
        self.zip_code = zip_code


class Customer:
    def __init__(self, address=None):
        self._address = address

    def postal_code(self):
        return self._address.zip_code if self._address else "unknown"


class Delivery:
    def __init__(self, customer):
        self._customer = customer

    def zip(self):
        return self._customer.postal_code()


print(Delivery(Customer(Address("560001"))).zip())
print(Delivery(Customer()).zip())          # a digital-only customer: no crash
```

```text
560001
unknown
```

The caller depends on one method, and the "no address" case is handled in the one place that knows about it. (A fluent chain over the **same** type, such as `text.strip().split()`, is not a train wreck: Demeter is about collaborators.)

## Step 4: say it in code, a smell detector

### By hand

The three-beat answer is mechanical enough to write down: given a class's measurements, report each smell with its principle and fix, **in a fixed order**. The editor problem builds the full version with validation.

### Step 1: rules in a fixed order

```python
RULES = [
    ("God Object", "SRP", "Extract Class", lambda c: c["methods"] >= 30 or c["responsibilities"] >= 4),
    ("Train Wreck", "Law of Demeter", "Hide Delegate", lambda c: c["max_chain"] >= 4),
    ("Flag Argument", "SRP", "Split Method", lambda c: c["flag_params"] >= 1),
]


def review(name, measures):
    return [f"{name}: {smell} ({principle}) -> {fix}" for smell, principle, fix, test in RULES if test(measures)]


print(review("UserManager", {"methods": 34, "responsibilities": 5, "max_chain": 1, "flag_params": 2}))
print(review("Money", {"methods": 6, "responsibilities": 1, "max_chain": 1, "flag_params": 0}))
```

```text
['UserManager: God Object (SRP) -> Extract Class', 'UserManager: Flag Argument (SRP) -> Split Method']
[]
```

A clean class reports nothing, which is the point: the answer includes **what you would leave alone**.

## Step 5: the full code

````carousel
```python
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional, Protocol


# ── Primitive obsession → value object ──────────────────────────────────
@dataclass(frozen=True)
class EmailAddress:
    value: str

    def __post_init__(self) -> None:
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", self.value):
            raise ValueError(f"invalid email: {self.value!r}")
        object.__setattr__(self, "value", self.value.lower())


# ── God Object → small collaborators behind Protocols ───────────────────
class PasswordHasher(Protocol):
    def hash(self, password: str) -> str: ...


class UserRepository(Protocol):
    def save(self, email: EmailAddress, password_hash: str) -> None: ...


class Notifier(Protocol):
    def welcome(self, email: EmailAddress) -> None: ...


class UserRegistration:
    """Orchestrates only: no SQL, no hashing algorithm, no SMTP."""

    def __init__(self, hasher: PasswordHasher, repo: UserRepository, notifier: Notifier) -> None:
        self._hasher, self._repo, self._notifier = hasher, repo, notifier

    def register(self, raw_email: str, password: str) -> None:
        email = EmailAddress(raw_email)          # fail fast, once
        if len(password) < 8:
            raise ValueError("password too short")
        self._repo.save(email, self._hasher.hash(password))
        self._notifier.welcome(email)


class FakeHasher:
    def hash(self, password: str) -> str:
        return f"h({password})"


class MemoryRepo:
    def __init__(self) -> None:
        self.rows: dict[str, str] = {}

    def save(self, email: EmailAddress, password_hash: str) -> None:
        self.rows[email.value] = password_hash


class PrintNotifier:
    def welcome(self, email: EmailAddress) -> None:
        print(f"welcome sent to {email.value}")


# ── Anemic → rich: the entity protects its own invariants ───────────────
class Order:
    def __init__(self, order_id: str) -> None:
        self.order_id = order_id
        self._items: list[int] = []   # prices in cents
        self._status = "CREATED"

    @property
    def status(self) -> str:
        return self._status

    def add_item(self, price_cents: int) -> None:
        if self._status != "CREATED":
            raise ValueError("cannot modify a non-created order")
        if price_cents <= 0:
            raise ValueError("price must be positive")
        self._items.append(price_cents)

    def pay(self) -> None:
        if self._status != "CREATED" or not self._items:
            raise ValueError("cannot pay for this order")
        self._status = "PAID"

    def ship(self) -> None:
        if self._status != "PAID":
            raise ValueError(f"cannot ship an order in status {self._status}")
        self._status = "SHIPPED"


# ── Train wreck → Tell, Don't Ask ───────────────────────────────────────
@dataclass
class Address:
    postal_code: str


@dataclass
class Customer:
    address: Optional[Address] = None

    def delivery_zip(self) -> str:           # hides Address; handles None
        return self.address.postal_code if self.address else "DIGITAL"


@dataclass
class Shipment:
    customer: Customer = field(default_factory=Customer)

    def delivery_zip(self) -> str:           # caller asks ONE object
        return self.customer.delivery_zip()


if __name__ == "__main__":
    repo = MemoryRepo()
    svc = UserRegistration(FakeHasher(), repo, PrintNotifier())
    svc.register("Ada@Example.com", "s3cret-pass")
    print(repo.rows)

    try:
        svc.register("not-an-email", "s3cret-pass")
    except ValueError as err:
        print("rejected:", err)

    order = Order("o-1")
    try:
        order.ship()
    except ValueError as err:
        print("rejected:", err)
    order.add_item(2500)
    order.pay()
    order.ship()
    print(order.status)

    print(Shipment(Customer(Address("94105"))).delivery_zip(), Shipment().delivery_zip())
```
<!-- slide -->
```csharp
public readonly record struct EmailAddress
{
    public string Value { get; }

    public EmailAddress(string value)
    {
        if (!Regex.IsMatch(value ?? "", @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
            throw new ArgumentException($"invalid email: {value}");
        Value = value.ToLowerInvariant();
    }
}

public interface IPasswordHasher { string Hash(string password); }
public interface IUserRepository { void Save(EmailAddress email, string hash); }
public interface INotifier { void Welcome(EmailAddress email); }

public sealed class UserRegistration(
    IPasswordHasher hasher, IUserRepository repo, INotifier notifier)
{
    public void Register(string rawEmail, string password)
    {
        var email = new EmailAddress(rawEmail);
        if (password.Length < 8) throw new ArgumentException("password too short");
        repo.Save(email, hasher.Hash(password));
        notifier.Welcome(email);
    }
}

public sealed class Order(string id)
{
    private readonly List<int> _items = new();
    public string Id { get; } = id;
    public string Status { get; private set; } = "CREATED";

    public void AddItem(int cents)
    {
        if (Status != "CREATED") throw new InvalidOperationException("order is closed");
        if (cents <= 0) throw new ArgumentOutOfRangeException(nameof(cents));
        _items.Add(cents);
    }

    public void Pay()
    {
        if (Status != "CREATED" || _items.Count == 0)
            throw new InvalidOperationException("cannot pay");
        Status = "PAID";
    }

    public void Ship()
    {
        if (Status != "PAID")
            throw new InvalidOperationException($"cannot ship from {Status}");
        Status = "SHIPPED";
    }
}
```
````

## Edges: where this goes wrong

- **No tests, no refactor.** Add a characterisation test first; otherwise you are changing behaviour blind.
- **Do not extract for tiny classes.** A 40-line class with two reasons to change is fine. Split when change pressure or test pain shows up.
- **DTOs and read models may be anemic.** The smell is domain **rules** living outside the entity.
- **Demeter is about collaborators, not data structures.** `df.groupby(...).sum().head()` is a fluent API, not a train wreck.
- **Null chains.** A nullable `address` (digital-only customers) hits a five-dot chain in a batch job; thousands of exceptions clog the retry queue. Ask the owner (`claim.is_eligible_for_auto_settlement()`) and model absence explicitly (Optional or Null Object).
- **Over-correcting.** Replacing one God class with fourteen one-method classes plus a factory for each is not a fix. Fewer reasons to change, not more files.
- **Concurrency.** Moving rules into entities gives one place to guard invariants with a lock or a version check, but extracting classes does not make shared state thread-safe by itself.

**What you can say about the result**

| Smell fixed | Payoff |
| :--- | :--- |
| Primitive obsession | `EmailAddress` is validated once; everywhere else it is trustworthy |
| God Object | Each collaborator can be faked; an email change cannot break SQL |
| Anemic model | `Order` cannot be forced into `SHIPPED` without `PAID` |
| Train wreck | A missing postal address no longer null-crashes five callers |

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| A short script run once | Leave it; refactoring has a cost |
| A DTO crossing an API boundary | Keep it a plain data holder |
| Two classes with a small overlap | Tolerate the duplication until a third appears |
| No tests and a deadline | Characterise and fix the bug; refactor later |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "`UserManager` does everything" | Extract Class by reason to change |
| "`order.status = ...` from five places" | Move the rule into the entity |
| "`a.b.c.d.zip`" | Add a method that hides the chain |
| "A `str` that must be an email" | A value object |
| "`process(x, True, False)`" | Split the method or inject a strategy |
| "A method envies another class's data" | Move it to the data owner |

## A recipe

```mermaid
flowchart TD
  A["Write a characterisation test"] --> B["Name the smell"]
  B --> C["Name the principle"]
  C --> D["Smallest refactoring"]
  D --> E["Re-run the tests"]
  E --> F["Next smell, or stop"]
```

## Tricks and traps

> [!pitfall]
> **The facade that fixed nothing.** A team renamed a 4,000-line `UserManager` to `UserFacade` and moved its methods into three files that all imported each other. Review looked cleaner, but every change still touched all three, and a bug in email formatting still broke the SQL path. The cause was not the file count: it was **no responsibility had moved**, only the name. **Fix:** extract by reason to change, give each piece its own tests, and judge success by how many files a typical change touches.

| Anti-pattern | Why it hurts | Fix |
| :--- | :--- | :--- |
| "Big bang" rewrite | No safety net, lost behaviour | Small steps under tests |
| Extracting a class per method | Navigation overhead, no cohesion gain | Extract by reason to change |
| Hiding a God Object behind a Facade only | Same coupling, nicer name | Actually move responsibilities |
| Getters and setters everywhere ("it's a bean") | Anemic by construction | Expose behaviour, not fields |
| Boolean flag parameters | A hidden second function | Two methods or polymorphism |
| Abstractions "just in case" | Speculative generality | Wait for the second implementation |

## Real-world examples

- **Fowler's *Refactoring* catalogue:** the names (Extract Class, Hide Delegate, Move Method) used in every code review.
- **Domain-driven design:** value objects such as `Money` and `EmailAddress`, and entities that own their invariants.
- **Static analysers (SonarQube, ESLint, pylint):** flag long classes, long chains and boolean parameters automatically.
- **Pandas and LINQ:** long fluent chains that are fine because they stay on one type.

## Practice

Try each item before opening the answer.

### 1. Name the smell

`class ReportHelper` has 42 methods covering PDF layout, SQL, email and currency formatting. Which smell, which principle, which fix?

<details>
<summary>Answer</summary>

God Object. It violates SRP and cohesion (four reasons to change). Extract Class by responsibility (layout, repository, notifier, formatter), inject them, and keep the original as an orchestrator.

</details>

### 2. Predict the output

```python
class A:
    def __init__(self):
        self._n = 1

    @property
    def n(self):
        return self._n


a = A()
try:
    a.n = 5
except AttributeError:
    print("read-only", a.n)
```

<details>
<summary>Answer</summary>

```text
read-only 1
```

A property without a setter is read-only, so state changes must go through methods that enforce the rules.

</details>

### 3. Find the bug in the refactor

A teammate replaces `if kind == "card"` with a `PaymentFactory` that has one subclass and one caller. What went wrong?

<details>
<summary>Answer</summary>

Speculative generality: an abstraction with a single implementation and no test pain. Delete it, and introduce the factory when the second payment kind arrives.

</details>

### 4. Is this a train wreck?

`rows.filter(...).map(...).sum()` on one collection type.

<details>
<summary>Answer</summary>

No. Each call returns the same kind of thing and none reaches into a collaborator's internals. Law of Demeter targets chains through **different** objects.

</details>

### 5. Where do you start with 2,000 lines and no tests?

<details>
<summary>Answer</summary>

Write characterisation tests around the part you will touch (even coarse ones), refactor in tiny steps (rename, extract method, then extract class), run the tests after each, and never mix refactoring with a feature in one commit.

</details>

### 6. Fix the flag

`ship(order, express)` has `if express:` in six places.

<details>
<summary>Answer</summary>

Split it (`ship_standard`, `ship_express`) or inject a shipping strategy, so the decision is made once at the edge instead of in every branch.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Email Value Object](/practice/code/strict-email-address/):** validate once, immutable, equal by value.
- **[Rich Order Lifecycle](/practice/code/rich-order-lifecycle/):** the entity owns every transition, and a refused call changes nothing.
- **[Smell Report](/practice/code/smell-report/):** apply the five smell rules in a fixed order.

## What you'd say in two minutes

> "First I'd look for the three or four smells that matter. Here `UserManager` validates, hashes, persists and sends email: a God Object with four reasons to change, so Extract Class: a hasher, a repository and a notifier injected through the constructor, with the manager keeping only orchestration. The email is a raw string validated in five places, which is primitive obsession, so I'd add an `EmailAddress` value object that validates at construction. `Order` is just getters and setters while `OrderService` enforces the rules, an anemic model, so I'd move `pay()` and `ship()` onto `Order` so an invalid state cannot be created. And `order.customer.profile.address.zip` breaks the Law of Demeter, so I'd add `order.delivery_zip()`. I'd do this under a characterisation test, one smell at a time, and I wouldn't split things that don't hurt yet."

## Mini interview Q&A

<details>
<summary><strong>1. What is a God Object and how do you fix it? [BASIC]</strong></summary>

A class that knows and does too much: many unrelated fields and methods, many reasons to change. Fix with **Extract Class** by responsibility, inject the collaborators, and leave the original as an orchestrator. Verify under tests as you go.

</details>

<details>
<summary><strong>2. What is an anemic domain model and why is it a smell? [BASIC]</strong></summary>

Entities with only data and accessors, with the business rules in services. Invariants cannot be enforced because any caller can set any state. Move behaviour onto the entity (`order.ship()` checks `PAID`) so invalid states are unrepresentable.

</details>

<details>
<summary><strong>3. What does "Tell, Don't Ask" mean? [BASIC]</strong></summary>

Tell an object what to do instead of reading its state and deciding for it: `order.ship()` instead of `if order.status == "PAID": order.status = "SHIPPED"`. It keeps the rule in one place.

</details>

<details>
<summary><strong>4. Is `a.b.c.d` always a Law of Demeter violation? [TRICKY]</strong></summary>

No. It is a violation when each hop is a different collaborator whose structure you couple to. Fluent APIs and chains over the **same** type (`"a b".strip().split()`, builders, LINQ) are fine.

</details>

<details>
<summary><strong>5. Spot the smell: `process(user, is_vip)` with eight `if is_vip` blocks. [SCENARIO]</strong></summary>

A flag argument: the method does two things. Split into `process_standard` and `process_vip`, or inject a strategy or use subtypes. The decision moves from every branch to one place at the edge.

</details>

<details>
<summary><strong>6. You must refactor a 2,000-line class with no tests. First move? [SCENARIO]</strong></summary>

Add characterisation tests around the behaviour you intend to touch, then refactor in tiny steps (rename, extract method, then extract class), running the tests after each. Never mix refactoring with feature changes in one commit.

</details>

<details>
<summary><strong>7. When is an interface or abstract class over-engineering? [TRICKY]</strong></summary>

When there is exactly one implementation, no test pain and no architectural boundary. Introduce the abstraction at the second use, or at a boundary you must fake (network, clock, disk).

</details>

<details>
<summary><strong>8. Feature Envy: what is it and what is the fix? [BASIC]</strong></summary>

A method that uses another class's data more than its own (an `InvoiceCalculator` looping over `order.items` and reading each item's tax rate). Move it to the data owner (`item.tax()`, `order.total_tax()`), which also removes train-wreck access.

</details>

## Quiz

1. What is the first step before refactoring risky code?
   - A) Rewrite it
   - B) Add a characterisation test
   - C) Rename the file
   - D) Delete the comments
2. Which smell is "an entity that is fields and setters, with rules in a service"?
   - A) God Object
   - B) Train Wreck
   - C) Anemic Domain Model
   - D) Flag Argument
3. Which principle does a train wreck violate?
   - A) Law of Demeter
   - B) Liskov Substitution
   - C) Open/Closed
   - D) Interface Segregation
4. What does a value object give you?
   - A) Faster loops
   - B) A global registry
   - C) Mutable state
   - D) One place that validates, compared by value
5. A method `process(user, is_vip)` is which smell?
   - A) Feature Envy
   - B) Flag Argument
   - C) Shotgun Surgery
   - D) Primitive Obsession
6. Which of these is allowed to be anemic?
   - A) A DTO or read model
   - B) A domain entity with invariants
   - C) A payment aggregate
   - D) An order state machine
7. What does renaming a God Object to a Facade fix?
   - A) Cohesion
   - B) Coupling
   - C) Nothing: no responsibility moved
   - D) Testability
8. When should you add an abstraction?
   - A) Always, up front
   - B) At the second implementation or a boundary you must fake
   - C) Never
   - D) Only for databases

<details>
<summary>Show Answer Key</summary>

1. **B**: pin current behaviour first.
2. **C**: rules outside the entity.
3. **A**: collaborators' structure leaks.
4. **D**: validate once, equal by value.
5. **B**: a hidden second function.
6. **A**: data holders are fine.
7. **C**: only the name changed.
8. **B**: not speculatively.

</details>

For more practice, take the full quiz set [Anti-patterns and code smells](/practice/quiz/lld-anti-patterns-code-smells/) (16 questions).

## Glossary

- **Code smell:** a surface symptom of a deeper design problem.
- **God Object:** a class with too many responsibilities.
- **Anemic domain model:** entities that hold data while services hold the rules.
- **Law of Demeter:** talk to your direct collaborators, not to their internals.
- **Value object:** an immutable object compared by value that validates itself.
- **Characterisation test:** a test that pins what the code does today.
- **Extract Class / Hide Delegate / Move Method:** the refactorings that fix the smells above.

## One-page cheat sheet

> [!cheatsheet] Anti-Patterns & Code Smells — Master Cheat Sheet
> ### 1. Structural & Domain Smells
> - **God Object → Extract Class:** Split by reason-to-change, inject small collaborators behind `Protocol`s, and keep the outer service as an orchestrator.
> - **Anemic Domain Model → Rich Entity:** Move validation and state transitions into the entity so invalid states become unrepresentable.
> - **Primitive Obsession → Value Object:** Wrap `Email`, `Money`, and `UserId` in immutable value objects that validate at construction.
>
> ### 2. Coupling & Over-Abstraction Smells
> - **Train Wreck → Tell, Don't Ask:** Replace `a.b().c().d()` chains with `a.do_it()` (Hide Delegate).
> - **Shotgun Surgery & Feature Envy:** Gather scattered branching into a `Strategy` or single module; move methods to the class that owns the data.
> - **Flag Arguments & Speculative Generality:** Replace boolean flags with split methods or polymorphism; delete unused abstractions and abstract at the second real use.
>
> ### 3. Refactoring Verification Checklist
> - [ ] Write or run characterization tests *before* touching code
> - [ ] Name the smell and the violated principle aloud
> - [ ] Apply the smallest safe refactoring, then re-run tests

## Check yourself

> [!check]
> - I can name the five common smells and the principle each breaks
> - I can write a value object that validates once
> - I can move a rule from a service into an entity
> - I can hide a delegate without over-applying Demeter
> - I can start a refactor of untested code safely
> - I can say what I would leave alone

## Go deeper on the site

- [SOLID Principles](../04-solid-principles/README.md): SRP and OCP
- [Core Design Principles](../05-core-design-principles/README.md): Demeter, Tell Don't Ask, YAGNI
- [OOP & UML](../02-oop-foundations-and-uml/README.md): encapsulation

## Further reading

- [Refactoring.Guru: Code smells catalogue](https://refactoring.guru/refactoring/smells)
- [Martin Fowler: Anemic Domain Model](https://martinfowler.com/bliki/AnemicDomainModel.html)
- [Law of Demeter (Wikipedia)](https://en.wikipedia.org/wiki/Law_of_Demeter)

## Summary

- **Test-backed diagnosis:** Always lock behavior with a test, name the specific smell and principle, and apply the smallest refactoring.
- **Protect invariants inside types:** Replace primitive obsession with self-validating value objects and anemic models with rich entities that own their state transitions.
- **Break coupling:** Split God Objects by reason-to-change behind small interfaces, hide train-wreck chains behind *Tell, Don't Ask*, and move envious methods to their data owner.
- **Resist premature abstraction:** Eliminate flag arguments via polymorphism or split methods, and delete speculative generality until a second concrete use appears.

## Next

**[21 · LLD Interview Playbook](../21-lld-interview-playbook/README.md)**: the 45-minute clock: clarify, model, code, extend, and talk through trade-offs.
