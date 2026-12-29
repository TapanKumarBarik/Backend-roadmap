# SOLID Principles

<!-- hero: lld -->
**Low-Level Design · Lecture 4 · 55 minutes** · Prerequisites: [01 · Classes & Objects](../01-classes-objects-and-oop-building-blocks/README.md), [02 · OOP & UML](../02-oop-foundations-and-uml/README.md) and [03 · Generics, Exceptions & Value Objects](../03-generics-exceptions-and-value-objects/README.md).

> [!sixty]
> 1. **SOLID is five rules that keep change cheap**, not a completeness badge. Use them where change is actually coming.
> 2. **S: one reason to change.** Split a class by *who asks for the change* (the actor), not by method count. A class serving Payroll *and* HR reporting has two responsibilities; a query builder with 15 methods can have one.
> 3. **O and D: extend by adding, depend on abstractions.** A growing `if provider == ...` ladder is the smell. Put a small interface in front (`PaymentGateway`, `TaxStrategy`), add one class per variant, and hand the concrete parts to the high-level class from outside (constructor injection).
> 4. **L: a subtype keeps the base contract.** No surprise throws, no weaker promises. Test it with **one contract test run against every implementation**. `Square` extending a mutable `Rectangle` breaks it.
> 5. **I: small role interfaces.** Clients depend only on the methods they call. Say out loud that you would not apply all five to a three-class problem.

> [!note] **Quick overview vs deep dive:** this lecture covers all five principles in about an hour. For one dedicated lesson per principle plus refactoring drills, continue to [34 · SOLID in Depth](../34-solid-in-depth/README.md).

## Roadmap

Lecture 02 ended with a `Dispatcher` that gained a channel without being edited. SOLID is the name for that instinct, split into five checks you can run on any design. The interviewer's favourite prompt is *"Design a checkout that can add new payment providers without rewriting the service."* They are probing **Open/Closed and Dependency Inversion**; a strong answer names the smell, proposes an interface, shows one new class for the new provider, and says where the wiring happens. We build each principle from a small broken example, run it, and fix it.

After this lecture you will be able to:

- split a class by actor and explain why method count is the wrong test
- replace an `if`/`elif` ladder with an interface and one class per variant
- write a contract test that checks every implementation for Liskov substitution
- turn a fat interface into role interfaces that each client takes only what it calls
- inject collaborators so a service can be tested with fakes, and say where the real ones are wired

> [!key] Name the change that will hurt, put an interface in front of it, add one class per variant, and wire the concrete ones at the edge, never inside the business code.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Sketch the class diagram in [LLD Studio](/tools/lld-studio/), then implement the order example below and run it.

> [!tip] **PDF Study Pack (Python Edition):** [SOLID Principles, Complete Study Guide (Python)](/notes/lld-study-pack/solid-complete-guide.pdf).

## A puzzle: the square that was a rectangle

An interviewer shows you a `Square` that "is a" `Rectangle`, and a helper that works on any rectangle. What do the two calls print?

```python
class Rectangle:
    def __init__(self, w, h):
        self.w, self.h = w, h

    def set_width(self, w):
        self.w = w

    def set_height(self, h):
        self.h = h

    def area(self):
        return self.w * self.h


class Square(Rectangle):
    def set_width(self, w):
        self.w = self.h = w

    def set_height(self, h):
        self.w = self.h = h


def stretch(r):
    r.set_width(5)
    r.set_height(4)
    return r.area()


print(stretch(Rectangle(1, 1)))
print(stretch(Square(1, 1)))
```

Which principle does this break, and who is at fault: `stretch` or `Square`? Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
20
16
```

`stretch` is fine: it trusts the `Rectangle` contract, "setting the width does not change the height", and gets `20`. `Square` is at fault: it silently weakens that promise (setting one side changes the other), so the same call gives `16`. That is a **Liskov substitution** violation, and the fix is in the model: immutable shapes, or a shared `Shape` type, not `Square(Rectangle)` with mutable setters.

</details>

## When SOLID shows up in an interview

Interviewer: *"Design a checkout that can add new payment providers without rewriting the service."* The shape of the answer:

```mermaid
flowchart LR
  Checkout["CheckoutService"] --> PG["PaymentGateway"]
  Stripe["StripeGateway"] -.->|implements| PG
  PayPal["PayPalGateway"] -.->|implements| PG
  Crypto["CryptoGateway"] -.->|implements| PG
```

### The five principles (cheat view)

| Letter | Name | Smell | Fix |
| :--- | :--- | :--- | :--- |
| **S** | Single Responsibility | God class: validate + save + email + PDF | Split by *who* asks for the change (actor) |
| **O** | Open / Closed | Growing `switch` / `if type ==` | Strategy / new class behind an interface |
| **L** | Liskov Substitution | Subclass throws or weakens guarantees | Same contract for every subtype; prefer composition |
| **I** | Interface Segregation | 25-method interface, callers stub 20 | Role interfaces (`Reader`, `Writer`) |
| **D** | Dependency Inversion | `new PostgresRepo()` inside business code | Depend on interfaces; inject at the composition root |

**SRP is about actors, not "one method".** A query builder with 15 fluent methods can still be one responsibility. A class that serves Payroll *and* HR reporting has two.

## S: one reason to change

### By hand

Take a class that does three jobs. Ask of each job: *who would ask me to change it?* The accountant changes how totals are computed; the designer changes how the receipt looks; the DBA changes how it is stored. Three people, three reasons to change, one class that all three of them have to edit.

### Step 1: the God class

```python
class Invoice:
    def __init__(self, items):
        self.items = items                      # list of (name, cents)

    def total(self):                            # the accountant's rule
        return sum(price for _, price in self.items)

    def render(self):                           # the designer's layout
        lines = [f"{name:<8}{price / 100:>7.2f}" for name, price in self.items]
        return "\n".join(lines + [f"{'TOTAL':<8}{self.total() / 100:>7.2f}"])

    def save(self, store):                      # the DBA's storage
        store.append(self.items)


invoice = Invoice([("pen", 150), ("book", 1200)])
print(invoice.render())
store = []
invoice.save(store)
print(len(store))
```

```text
pen        1.50
book      12.00
TOTAL     13.50
1
```

It works, and one class now changes for three different reasons. A change to the receipt layout means editing, re-testing and re-deploying the class that also holds the tax rule.

### Step 2: split by actor

```python
class Invoice:
    """Business data and the business rule: the accountant's."""
    def __init__(self, items):
        self.items = tuple(items)

    def total(self):
        return sum(price for _, price in self.items)


class InvoiceRenderer:
    """The designer's: layout only."""
    def render(self, invoice):
        lines = [f"{name:<8}{price / 100:>7.2f}" for name, price in invoice.items]
        return "\n".join(lines + [f"{'TOTAL':<8}{invoice.total() / 100:>7.2f}"])


class InvoiceStore:
    """The DBA's: storage only."""
    def __init__(self):
        self.rows = []

    def save(self, invoice):
        self.rows.append(invoice.items)


invoice = Invoice([("pen", 150), ("book", 1200)])
print(InvoiceRenderer().render(invoice))
store = InvoiceStore()
store.save(invoice)
print(len(store.rows))
```

```text
pen        1.50
book      12.00
TOTAL     13.50
1
```

The output is identical, and nothing was added except boundaries: now each class has exactly one person who can ask for it to change. Counting methods would have told you nothing; asking *who* told you everything.

## O: extend by adding, not editing

### By hand

An `if` ladder over a *kind* is a promise to edit this function forever. Each new kind means opening code that already works, which is how old kinds break. The fix you met in Lecture 02: a small contract, one class per kind, and the caller holds the contract.

### Step 1: the ladder

```python
def tax(region, subtotal):
    if region == "US":
        return subtotal * 8 // 100
    elif region == "DE":
        return subtotal * 19 // 100
    raise ValueError(f"unknown region {region!r}")


print(tax("US", 10000))
print(tax("DE", 10000))
try:
    tax("AE", 10000)
except ValueError as e:
    print("error:", e)
```

```text
800
1900
error: unknown region 'AE'
```

Adding the UAE means editing `tax`. Adding fifty regions means a fifty-way ladder that every caller drags along.

### Step 2: a strategy per rule

```python
from abc import ABC, abstractmethod


class TaxStrategy(ABC):
    @abstractmethod
    def calculate_tax(self, subtotal):
        ...


class PercentTax(TaxStrategy):
    def __init__(self, percent):
        self.percent = percent

    def calculate_tax(self, subtotal):
        return subtotal * self.percent // 100


class ZeroTax(TaxStrategy):
    def calculate_tax(self, subtotal):
        return 0


def price_with_tax(subtotal, strategy):
    return subtotal + strategy.calculate_tax(subtotal)


print(price_with_tax(10000, PercentTax(8)))
print(price_with_tax(10000, PercentTax(19)))
print(price_with_tax(10000, ZeroTax()))          # a new rule: one new class, no edits
```

```text
10800
11900
10000
```

`ZeroTax` was added without touching `price_with_tax` or any other strategy. "Closed for edits, open for extension" is that, nothing more: the *anticipated* axis of change (a new tax rule) is a new class.

## L: subtypes keep the contract

### By hand

A contract is more than method names. It is what callers may **rely on**: what the method returns, what it never throws, what it needs. A subtype may do *more* than its base, but never ask for more or promise less. The practical test: write the contract down once, and run it against every implementation.

### Step 1: a contract test

```python
from abc import ABC, abstractmethod


class PaymentGateway(ABC):
    """Contract: charge(user_id, cents) -> bool.
    A business decline returns False. It never raises for a 'normal' failure."""

    @abstractmethod
    def charge(self, user_id, cents):
        ...


class StripeGateway(PaymentGateway):
    def charge(self, user_id, cents):
        return 0 < cents <= 500_000


class PayPalGateway(PaymentGateway):
    def charge(self, user_id, cents):
        return 0 < cents <= 100_000


class CryptoGateway(PaymentGateway):        # added "later": zero edits anywhere else
    def charge(self, user_id, cents):
        return user_id.startswith("kyc_") and cents > 0     # a decline, not a raise


class BadCryptoGateway(PaymentGateway):     # the LSP violator
    def charge(self, user_id, cents):
        if not user_id.startswith("kyc_"):
            raise RuntimeError("KYC missing")                # a surprise precondition
        return True


def gateway_contract_test(gw):
    for user_id, cents in [("kyc_1", 100), ("anon", 100), ("kyc_1", 10**9), ("anon", 0)]:
        try:
            result = gw.charge(user_id, cents)
        except Exception as exc:
            return f"FAIL raised {exc!r} for ({user_id!r}, {cents})"
        if not isinstance(result, bool):
            return f"FAIL returned {result!r}"
    return "ok"


for gw in (StripeGateway(), PayPalGateway(), CryptoGateway(), BadCryptoGateway()):
    print(f"{type(gw).__name__:17} {gateway_contract_test(gw)}")
```

```text
StripeGateway     ok
PayPalGateway     ok
CryptoGateway     ok
BadCryptoGateway  FAIL raised RuntimeError('KYC missing') for ('anon', 100)
```

The first three keep the promise; `BadCryptoGateway` raises where the base promised a `bool`, so the contract test names the exact input that broke it. One unhandled raise inside a loop of hedges aborts the rest: that is the war story below.

### Step 2: back to the puzzle, fixed

```python
class Shape:
    def area(self):
        raise NotImplementedError


class Rectangle(Shape):
    def __init__(self, w, h):
        self.w, self.h = w, h

    def with_width(self, w):
        return Rectangle(w, self.h)

    def with_height(self, h):
        return Rectangle(self.w, h)

    def area(self):
        return self.w * self.h


class Square(Shape):
    def __init__(self, side):
        self.side = side

    def area(self):
        return self.side * self.side


def stretch(r):
    return r.with_width(5).with_height(4).area()


print(stretch(Rectangle(1, 1)))
shapes = [Rectangle(2, 3), Square(4)]
print([s.area() for s in shapes])
```

```text
20
[6, 16]
```

The shapes are **immutable**, so there are no setters to couple. `Square` is no longer a `Rectangle`, so nobody can pass one to `stretch` and be surprised; both are `Shape`s and any code that only needs `area()` takes either.

> [!pitfall] **War story (compressed).** A portfolio rebalancer called `OrderExecutor.Execute` for many asset types. `CryptoOrderExecutor` threw `InvalidOperationException("KYC missing")`, a precondition the base type never advertised. One unhandled throw aborted the loop, and the remaining hedges never ran. That is exactly `BadCryptoGateway`. **Fix:** make failure part of the contract (a `Result`, or a pre-check `IKycGate`), or put KYC assets behind a different interface. Never surprise callers with new throws.

## I: small role interfaces

### By hand

A fat interface forces every client to know about methods it never calls, and every implementer to stub the ones it cannot do. Split it by **client**: what does the report job need? Only to read. What does the importer need? Only to write.

### Step 1: fat to roles

```python
from typing import Protocol


class FatUserStore(Protocol):               # before: every client sees everything
    def find(self, user_id): ...
    def save(self, user): ...
    def export_pdf(self, user_id): ...
    def post_to_slack(self, user_id): ...


class UserReader(Protocol):                  # after: one role each
    def find(self, user_id): ...


class UserWriter(Protocol):
    def save(self, user): ...


class MemoryUsers:
    """One class may implement several roles."""
    def __init__(self):
        self._users = {}

    def save(self, user):
        self._users[user["id"]] = user

    def find(self, user_id):
        return self._users.get(user_id)


def greeting(reader, user_id):                # takes ONLY the reading role
    user = reader.find(user_id)
    return f"Hello, {user['name']}" if user else "Hello, stranger"


class ReadOnlyFake:                           # no save(), and it does not need one
    def find(self, user_id):
        return {"id": user_id, "name": "Asha"}


users = MemoryUsers()
users.save({"id": "u1", "name": "Ravi"})
print(greeting(users, "u1"))
print(greeting(users, "zz"))
print(greeting(ReadOnlyFake(), "u1"))
```

```text
Hello, Ravi
Hello, stranger
Hello, Asha
```

`greeting` can be tested with a two-line fake, because it asks for the **reader** role only. Split by client, not by method: one-method interfaces everywhere is the opposite smell.

## D: depend on abstractions, wire at the edge

### By hand

High-level code (checkout) should not know *which* database or mail service it uses. It should receive something that behaves like one. The place where the real parts are created and passed in is called the **composition root**: usually `main`, or the DI container's setup.

### Step 1: tightly coupled

```python
class BadCheckout:
    def process(self, order_id, email, subtotal):
        tax = subtotal * 8 // 100          # hard-coded; every region edit touches this class
        total = subtotal + tax
        # a real database client created right here: cannot be tested without a database
        print(f"save {order_id}={total}; email {email}")
        return total


print(BadCheckout().process("o-1", "a@b.com", 10000))
```

```text
save o-1=10800; email a@b.com
10800
```

### Step 2: injected parts, tested with fakes

```python
from abc import ABC, abstractmethod


class TaxStrategy(ABC):
    @abstractmethod
    def calculate_tax(self, subtotal):
        ...


class StandardTax(TaxStrategy):
    def calculate_tax(self, subtotal):
        return subtotal * 8 // 100


class ZeroTax(TaxStrategy):
    def calculate_tax(self, subtotal):
        return 0


class OrderProcessor:
    """S: one actor, checkout orchestration. D: depends only on abstractions."""

    def __init__(self, repository, notifier, tax):
        self._repo = repository
        self._notifier = notifier
        self._tax = tax

    def process(self, order_id, email, subtotal):
        if subtotal < 0:
            raise ValueError("subtotal must be non-negative")
        total = subtotal + self._tax.calculate_tax(subtotal)
        self._repo.save(order_id, total)
        self._notifier.send(email, f"Order {order_id} confirmed for {total}")
        return total


class MemoryRepo:                              # test doubles; production wires real adapters
    def __init__(self):
        self.saved = {}

    def save(self, order_id, amount):
        self.saved[order_id] = amount


class RecordingNotifier:
    def __init__(self):
        self.sent = []

    def send(self, recipient, message):
        self.sent.append((recipient, message))


repo, notifier = MemoryRepo(), RecordingNotifier()
print(OrderProcessor(repo, notifier, StandardTax()).process("o-1", "a@b.com", 10000))
print(OrderProcessor(repo, notifier, ZeroTax()).process("o-2", "a@b.com", 10000))
print(repo.saved)
print(notifier.sent[0])
```

```text
10800
10000
{'o-1': 10800, 'o-2': 10000}
('a@b.com', 'Order o-1 confirmed for 10800')
```

No database, no mail server, and the whole checkout was exercised and asserted. A new region is a new strategy, `OrderProcessor` is untouched, and the real Postgres and SES adapters are chosen once, at start-up.

> [!pitfall] **DIP does not mean "an interface for everything".** Depend on a stable concrete you own (a `Money` value object) directly. Introduce an interface where the detail varies or must be faked: the database, the network, the clock.

## The complete program

The same checkout in both languages: tax as a strategy, the repository and notifier as roles, the processor receiving all three. The Python runs on the page.

````carousel
```python
from abc import ABC, abstractmethod
from decimal import ROUND_HALF_UP, Decimal
from typing import Protocol

class OrderRepository(Protocol):
    def save(self, order_id: str, amount: Decimal) -> None: ...

class NotificationSender(Protocol):
    def send(self, recipient: str, message: str) -> None: ...

class TaxStrategy(ABC):
    @abstractmethod
    def calculate_tax(self, subtotal: Decimal) -> Decimal: ...

CENT = Decimal("0.01")

class StandardTax(TaxStrategy):
    def calculate_tax(self, subtotal: Decimal) -> Decimal:
        # Money: Decimal + explicit rounding, never float.
        return (subtotal * Decimal("0.08")).quantize(CENT, rounding=ROUND_HALF_UP)

class ZeroTax(TaxStrategy):
    def calculate_tax(self, subtotal: Decimal) -> Decimal:
        return Decimal("0.00")

class OrderProcessor:
    """S: one actor — checkout orchestration. D: depends only on abstractions."""

    def __init__(
        self,
        repository: OrderRepository,
        notifier: NotificationSender,
        tax: TaxStrategy,
    ) -> None:
        self._repo = repository
        self._notifier = notifier
        self._tax = tax

    def process(self, order_id: str, email: str, subtotal: Decimal) -> Decimal:
        if subtotal < 0:  # guard at the boundary so every TaxStrategy can assume >= 0
            raise ValueError("subtotal must be non-negative")
        total = subtotal + self._tax.calculate_tax(subtotal)
        self._repo.save(order_id, total)
        self._notifier.send(email, f"Order {order_id} confirmed for ${total}")
        return total


# Demo doubles (composition root in real apps wires real adapters)
class MemoryRepo:
    def __init__(self) -> None:
        self.saved: dict[str, Decimal] = {}

    def save(self, order_id: str, amount: Decimal) -> None:
        self.saved[order_id] = amount

class PrintNotifier:
    def send(self, recipient: str, message: str) -> None:
        print(f"→ {recipient}: {message}")

if __name__ == "__main__":
    repo = MemoryRepo()
    print(OrderProcessor(repo, PrintNotifier(), StandardTax()).process("o-1", "a@b.com", Decimal("100.00")))
    # OCP in action: new region = new strategy, OrderProcessor untouched.
    print(OrderProcessor(repo, PrintNotifier(), ZeroTax()).process("o-2", "a@b.com", Decimal("100.00")))
    print(repo.saved)  # {'o-1': Decimal('108.00'), 'o-2': Decimal('100.00')}
```
<!-- slide -->
```csharp
public interface IOrderWriter
{
    Task SaveAsync(string orderId, decimal total);
}

public interface INotifier
{
    Task SendAsync(string recipient, string message);
}

public interface ITaxCalculator
{
    decimal Calculate(decimal subtotal);
}

public sealed class StandardTax : ITaxCalculator
{
    public decimal Calculate(decimal subtotal) =>
        Math.Round(subtotal * 0.08m, 2, MidpointRounding.AwayFromZero);
}

public sealed class OrderService
{
    private readonly IOrderWriter _orders;
    private readonly INotifier _notifier;
    private readonly ITaxCalculator _tax;

    public OrderService(IOrderWriter orders, INotifier notifier, ITaxCalculator tax)
    {
        _orders = orders;
        _notifier = notifier;
        _tax = tax;
    }

    public async Task<decimal> ProcessAsync(string orderId, string email, decimal subtotal)
    {
        var total = subtotal + _tax.Calculate(subtotal);
        await _orders.SaveAsync(orderId, total);
        await _notifier.SendAsync(email, $"Order {orderId} confirmed for ${total}");
        return total;
    }
}
```
````

**What each letter bought you**

| Principle | In this design |
| :--- | :--- |
| S | The processor does not own SQL or SMTP details |
| O | A new tax rule is a new `TaxStrategy` class, not an edit to `process` |
| L | Every tax strategy returns a non-negative decimal for any non-negative subtotal |
| I | Writers and notifiers are separate; a silent batch job need not take `INotifier` |
| D | Tests inject fakes; production wires Postgres / SES at start-up |

## Which tool?

| You see | Principle | Do this |
| :--- | :--- | :--- |
| One class edited by Payroll *and* HR | S | Split by actor |
| A growing `if kind ==` / `switch` | O | Interface plus one class per kind |
| A subclass that throws or returns less | L | Contract test; composition instead of inheritance |
| A client stubbing methods it never calls | I | Role interfaces per client |
| `new PostgresRepo()` inside business code | D | Constructor injection; wire in `main` |
| Three classes and one caller | none | Do nothing: say it is not worth the ceremony |

## A recipe

For any "design X" prompt, in this order:

```mermaid
flowchart TD
  A["1. Name the change that will hurt (a new provider, a new region)"] --> B["2. Put a small interface in front of that axis"]
  B --> C["3. One class per variant: show the NEW class and zero edits elsewhere"]
  C --> D["4. The orchestrating class holds the interface (constructor injection)"]
  D --> E["5. Write the contract down; run one contract test on every variant"]
  E --> F["6. Say where the wiring happens (main / DI container)"]
  F --> G["7. Close: 'and I would not do this for a 3-class problem'"]
```

## Tricks and traps

| Edge | What to say |
| :--- | :--- |
| Money as `float` | Use `Decimal` / `decimal` and round once, explicitly. Tax strategies are only substitutable if they round the same way |
| `None` / null dependency | Validate in the constructor (or let the DI container fail at start-up). Do not null-check on every call |
| Shared strategy instances | Strategies should be stateless so one instance is safe across threads. If a strategy caches, guard it or make it per-request |
| Over-splitting (ISP) | One-method interface per class is a smell too. Split by *client*, not by method |
| Rule changes in OCP | "Closed" means no edits for *anticipated* variation. A truly new axis of change still needs a refactor, and that is fine |

**When not to use it:** three classes and one call site (an interface for every noun is noise: YAGNI, see [05](../05-core-design-principles/README.md)); stable, rarely changing code (do not invent strategies "just in case"); performance-critical tight loops (abstraction cost is rarely the bottleneck, but measure before you claim either way). SOLID is a **cost-of-change** tool, not a completeness badge.

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| `if provider == "stripe" … elif …` in `Checkout` | Every provider edits the hot path (OCP) | `PaymentGateway` plus one class per provider |
| `class Square(Rectangle)` with mutable setters | Breaks base postconditions (LSP) | Immutable shapes, or composition |
| Subclass overrides with `raise NotImplementedError` | Callers crash on a "valid" subtype (LSP + ISP) | Segregate the interface; do not inherit what you cannot honour |
| `new PostgresRepo()` inside a service | Untestable, tied to one DB (DIP) | Constructor-inject an interface; wire in `main` |
| One interface per method, 40 interfaces | Ceremony without change pressure | Group by client role |
| Service Locator (`Container.Get<T>()` inside domain code) | DIP in name only; dependencies are hidden | Constructor injection |

## Real-world examples

- **Payments:** Stripe, PayPal and a bank transfer behind one `PaymentGateway`; a checkout that never names a provider.
- **Notifications:** a dispatcher over a list of channels (Lecture 02), so WhatsApp is one new class.
- **Tax and pricing rules:** regions and promotions as strategies or as registered data, never as a ladder.
- **Testing:** every service that takes its database, clock and mailer as parameters can be tested in milliseconds with fakes.

## Practice

Try each item before opening the answer.

### 1. By hand

For each, name the principle it breaks: (a) a `ReportService` that queries the DB, formats HTML and emails the result. (b) `class Penguin(Bird)` whose `fly()` raises. (c) A checkout containing `if gateway == "stripe"`. (d) A service that creates `PostgresRepo()` itself. (e) A 20-method `IWorker` where most workers stub 15 methods.

<details>
<summary>Answer</summary>

(a) **S**: query, format and email are three actors. (b) **L**: the subtype does not honour the base contract. (c) **O**: a new gateway means editing the checkout. (d) **D**: the high-level code depends on a concrete low-level class. (e) **I**: the interface is too fat for its clients.

</details>

### 2. Predict the output

```python
class Greeter:
    def hello(self, name):
        return f"Hello, {name}"


class Shouter(Greeter):
    def hello(self, name):
        return super().hello(name).upper()


def welcome(g, name):
    return g.hello(name)


print(welcome(Greeter(), "asha"))
print(welcome(Shouter(), "asha"))
```

Does `Shouter` break Liskov?

<details>
<summary>Answer</summary>

```text
Hello, asha
HELLO, ASHA
```

No. `Shouter` still returns a string for any name and never raises where `Greeter` would not, so callers who only rely on "returns a greeting string" are not surprised. A subtype may change *how* it does something; it must not change what callers can rely on.

</details>

### 3. Find the bug

```python
def total_with_tax(subtotal, region):
    if region == "US":
        return subtotal + subtotal * 8 // 100
    if region == "DE":
        return subtotal + subtotal * 19 // 100


print(total_with_tax(10000, "US"))
print(total_with_tax(10000, "AE"))
```

What is wrong, and which principles does the fix serve?

<details>
<summary>Answer</summary>

```text
10800
None
```

An unknown region falls off the end and returns `None`, which the caller will add to something later. The ladder is also an **Open/Closed** problem (every region is an edit). Fix both with a registered table or a strategy per region, where an unknown region is a clear `KeyError`.

</details>

### 4. Split it

A `UserStore` has `find`, `save`, `export_pdf`, `post_to_slack`. A nightly report job only reads users. What do you give it?

<details>
<summary>Answer</summary>

A **reader role** (`UserReader` with just `find`), injected into the report job. The concrete store may still implement all the roles, but the job's constructor asks for the smallest one, so it can be tested with a two-line fake and never breaks when `export_pdf` changes.

</details>

### 5. Where does the wiring go?

Your `OrderProcessor` needs a `PostgresRepo` in production and `MemoryRepo` in tests. Where is each created?

<details>
<summary>Answer</summary>

In the **composition root**: `main` (or the DI container setup) creates `PostgresRepo` and passes it in; each test creates `MemoryRepo` and passes it in. `OrderProcessor` never creates either, and never imports a concrete repository.

</details>

### 6. Write the contract test

For a `Notifier` whose `send(email, message)` must not raise for a malformed address (it returns `False`), what does the contract test do?

<details>
<summary>Answer</summary>

It runs the same probes (a good address, an empty string, a missing `@`, `None`) against **every** `Notifier` implementation, and fails any that raises or returns a non-bool. A new notifier is accepted only when it passes the same test, which is how you check Liskov in practice.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Order Processor with Injected Parts](/practice/code/order-processor-di/):** the checkout from this lecture, tested with fakes, where a failing save stops the notification.
- **[Gateway Contract Check](/practice/code/gateway-contract-check/):** the Liskov contract test, run against any gateway.
- **[Tax by Region](/practice/code/tax-by-region/):** a calculator where a new region is a call, never an edit.

## What you'd say in two minutes

> "I'd start from the change that will hurt: new payment providers. That points to a `PaymentGateway` interface and a checkout that only depends on it, which is Open/Closed and Dependency Inversion. Checkout stays responsible for orchestration only, which is Single Responsibility, and tax and notifications get their own small interfaces so clients don't take methods they never call, which is Interface Segregation. Every gateway must honour the same contract: a decline returns false, it doesn't throw a surprise, so I'd write one contract test and run it against every provider, which is how I enforce Liskov. Concretes are wired in `main` or the DI container, never inside the domain. And I'd say out loud that I wouldn't apply all five to a three-class problem: SOLID pays off where change is actually coming."

## Mini interview Q&A

<details>
<summary><strong>1. What does SRP actually mean? [BASIC]</strong></summary>

A module should be responsible to **one actor** (one reason to change). It is not "one function does one thing". A fluent SQL builder with many methods can still be one responsibility.

</details>

<details>
<summary><strong>2. Why is Square-extends-Rectangle an LSP smell? [BASIC]</strong></summary>

Base mutators promise independent width and height. A square that couples them breaks callers' postconditions. Prefer immutable shapes or a shared `Shape` type.

</details>

<details>
<summary><strong>3. DIP vs IoC vs DI? [BASIC]</strong></summary>

**DIP** = depend on abstractions. **IoC** = a framework owns the flow. **DI** = how you supply the concretes (usually constructor injection). DIP does *not* mean "interface for everything": depend on a stable concrete you own (a `Money` value object) and introduce interfaces where the detail varies or must be faked (DB, network, clock).

</details>

<details>
<summary><strong>4. Add WhatsApp and Slack without editing the dispatcher. [SCENARIO]</strong></summary>

`INotificationChannel` plus a dispatcher over `IEnumerable<INotificationChannel>`. Register the new channel classes in DI; leave the dispatcher alone.

</details>

<details>
<summary><strong>5. Fat `IUserRepository` with Save, PDF, Slack. [SCENARIO]</strong></summary>

Split into role interfaces; keep the concrete class implementing all of them during migration; inject only what each client needs; deprecate the fat interface.

</details>

<details>
<summary><strong>6. A subclass throws a KYC exception from `Execute`. [SCENARIO]</strong></summary>

LSP break (a stronger precondition). Pre-validate, return a result type, or use a separate KYC-aware API so the base contract stays honest.

</details>

<details>
<summary><strong>7. Can SRP allow 15 public methods? [TRICKY]</strong></summary>

Yes, if every method serves the same actor. Method count is not responsibility count.

</details>

<details>
<summary><strong>8. How do you actually test Liskov? [TRICKY]</strong></summary>

Write one **contract test** against the base type and run it for every implementation (see `gateway_contract_test`). If a subtype needs its own special-case test to pass, or throws where the base promised a return value, it is not substitutable.

</details>

## Quiz

1. What does the Single Responsibility Principle mean?
   - A) Each class has exactly one method
   - B) Each class is responsible to one actor, so it has one reason to change
   - C) Each file holds one class
   - D) Each function is under ten lines
2. What is the main smell that Open/Closed points at?
   - A) A growing `if kind == ...` ladder that every new kind edits
   - B) A class with a long name
   - C) A function with default arguments
   - D) A module that imports too many libraries
3. In the puzzle, why does `stretch(Square(1, 1))` give 16?
   - A) `stretch` has a bug
   - B) Squares have no area
   - C) `Square` weakened the base promise that setting the width does not change the height
   - D) Python rounds the result
4. What is a contract test?
   - A) One set of checks run against every implementation of an interface
   - B) A test that signs a legal contract
   - C) A test that runs only in production
   - D) A test of the interface file's size
5. What does the Interface Segregation Principle ask for?
   - A) One interface for the whole program
   - B) An interface per method
   - C) Small role interfaces, so a client depends only on the methods it calls
   - D) No interfaces at all
6. What is the composition root?
   - A) The base class of a hierarchy
   - B) The one place (usually `main`) where the real parts are created and passed in
   - C) A database table
   - D) A file named `root.py`
7. In `OrderProcessor`, why must `save` failing stop the notification?
   - A) Notifications are slow
   - B) Python forbids two calls in a row
   - C) The customer must never be told about an order that was not stored
   - D) Exceptions are always swallowed
8. When is it right NOT to apply SOLID?
   - A) A tiny, stable design (three classes, one caller) where no change is coming
   - B) Never; always apply all five
   - C) Only in Python
   - D) Only in tests

<details>
<summary>Show Answer Key</summary>

1. **B**: one actor, one reason to change.
2. **A**: the ladder is edited for every new kind.
3. **C**: a Liskov violation caused by the subtype.
4. **A**: the same checks for every implementation.
5. **C**: split by client.
6. **B**: wiring happens at the edge.
7. **C**: order of effects matters.
8. **A**: SOLID is a cost-of-change tool.

</details>

For more practice, take the full quiz set [SOLID principles](/practice/quiz/lld-solid-principles/) (16 questions).

## Glossary

- **Actor:** a person or role who can ask for a change; the "reason to change" in SRP.
- **Open/Closed:** add behaviour by adding code, not by editing working code.
- **Liskov substitution:** a subtype can stand in for its base without callers noticing.
- **Contract:** what callers may rely on: returns, errors, and preconditions.
- **Interface segregation:** small interfaces shaped by what each client needs.
- **Dependency inversion:** high-level code depends on abstractions, not on concrete details.
- **Dependency injection:** passing the collaborators in (usually through the constructor).
- **Composition root:** the place where concrete parts are created and wired.
- **Strategy:** an object that carries one interchangeable rule (a tax rule, a gateway).
- **Service locator:** code that asks a global container for its dependencies; DIP in name only.

> [!cheatsheet] SOLID Principles — Master Cheat Sheet
> ### 1. The Five Principles
> - **S — Single Responsibility:** One actor / one reason to change; split God classes by stakeholder.
> - **O — Open/Closed:** Extend behavior by adding new classes behind an interface, not growing `switch`/`if` ladders.
> - **L — Liskov Substitution:** Subtypes honor the base contract—no surprise throws or `NotImplemented` overrides.
> - **I — Interface Segregation:** Small, focused role interfaces so clients depend only on methods they actually call.
> - **D — Dependency Inversion:** High-level business logic depends on abstractions; wire concrete implementations at the composition root.
>
> ### 2. Testing & Domain Guardrails
> - **LSP Verification:** Write one shared contract test suite and run it against every implementation.
> - **Safety:** Use `Decimal` with explicit rounding for money, and fail fast on null dependencies in constructors.
>
> ### 3. Design & Interview Checklist
> - [ ] Name the axis of change, name the interface, show the new class, and state where DI binds it
> - [ ] Verify every subtype passes the base class contract test without special cases
> - [ ] Keep concrete instantiation at the application edge, never inside domain services
> - [ ] Skip heavy abstractions when a problem has only a few stable classes

## Check yourself

> [!check]
> - I can split a class by actor, and say why method count is the wrong test
> - I can replace an `if` ladder with an interface and one class per variant
> - I can write a contract test and say what it proves about Liskov
> - I can turn a fat interface into role interfaces for each client
> - I can inject collaborators and say where the real ones are wired
> - I can say when not to apply SOLID

## Go deeper on the site

- [SOLID in Depth](../34-solid-in-depth/README.md): one lesson per principle with refactoring drills
- [Core Design Principles](../05-core-design-principles/README.md): the next lecture
- [Parking Lot & Elevator](../12-parking-lot-and-elevator/README.md): the first classic problem where all five show up
- [Object-oriented programming guide](/topics/oop-python/)

## Further reading

- [Robert C. Martin: Principles of OOD](https://web.archive.org/web/20150906155800/http://www.objectmentor.com/resources/articles/Principles_and_Patterns.pdf)
- [Clean Architecture (Martin)](https://www.oreilly.com/library/view/clean-architecture-a/9780134494272/)

## Summary

- **Split by actor, not by size (SRP & ISP):** Group responsibilities that change for the same stakeholder and keep interfaces narrow to the methods each caller needs.
- **Extend without editing (OCP & LSP):** Put an interface in front of varying behavior so new variants are added as new classes, and enforce behavioral compatibility with a shared contract test.
- **Wire at the edge (DIP):** Keep high-level domain rules coupled only to abstractions, binding concrete implementations at the composition root.
- **Apply pragmatically:** Name the change that hurts before introducing an interface, and avoid over-engineering simple 3-class problems.
## Next

**[05 · Core Design Principles](../05-core-design-principles/README.md)**: DRY, KISS, YAGNI, Law of Demeter, composition over inheritance.
