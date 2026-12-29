# Generics, Exceptions & Value Objects

<!-- hero: lld -->
**Low-Level Design · Lecture 3 · 50 minutes** · Prerequisites: [01 · Classes & Objects](../01-classes-objects-and-oop-building-blocks/README.md) and [02 · OOP & UML](../02-oop-foundations-and-uml/README.md).

> [!sixty]
> 1. **Wrap raw strings and numbers in small types.** `Email` and `Money` replace `str` and `float`: they check themselves **once, in the constructor**, so a valid one can never become invalid and nobody re-validates downstream. This is the cure for *primitive obsession*.
> 2. **A value object is immutable and equal by value.** No ID, no setters; a "change" builds a new object. An **entity** has an ID that survives changes and is equal by ID.
> 3. **Decide bug or normal outcome.** Bugs, broken invariants and broken infrastructure **raise**. Outcomes a correct caller should expect (bad form input, not found, declined) are **returned** as a typed result with a reason, so the failure is visible in the signature.
> 4. **Use a small error hierarchy, carry data, keep the cause.** Never `raise Exception("error")`. Put `balance` or `entity_id` on the exception, chain with `raise X from e` (C#: `throw;`, never `throw ex;`), and catch broadly only at a boundary.
> 5. **Generics write one repository for every entity.** `Repository[T]` bound to "has an `id`" removes copy-paste and casts. Python checks it statically and erases it at runtime; C# enforces it at runtime. Do not make everything generic.

> [!TIP]
> **Study pack** · [Case 03 · Money that cannot mix currencies · PDF](/notes/lld-study-pack/lld-object-design-interviews.pdf)

## Roadmap

Lectures 01 and 02 made one class safe and showed how classes fit together. This lecture is about what **crosses the boundaries** between them: the values you pass around, the errors you report, and the containers you reuse. The running example is the one you will be asked: *"Register a customer with an email. What happens on invalid input? Store them in a repository that works for any entity."* We build it one step at a time and run every step.

After this lecture you will be able to:

- turn a raw `str` or `float` into a value object that validates itself
- tell an entity from a value object, and say how each is compared
- choose between an exception and a returned result, and defend the choice
- design a small error hierarchy whose errors carry data and keep their cause
- write one generic repository for any entity, and say what a bound is for

> [!key] Bugs and broken infrastructure → **exceptions**. Expected outcomes (bad input, not found, declined) → **a typed result**. Never let a raw `str` or `decimal` carry domain meaning across a method boundary.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Model `Customer → Email` and `Money` in [LLD Studio](/tools/lld-studio/), then run the registration example below and feed it a bad email.

## A puzzle: frozen, but not safe

An interviewer shows you a "value object" and asks what the last line does:

```python
# raises
from dataclasses import dataclass


@dataclass(frozen=True)
class Order:
    id: str
    items: list


a = Order("o1", ["pen"])
a.items.append("book")
print(a.items)
print(hash(a))
```

It is `frozen=True`. Is it immutable? Is it usable as a dictionary key? Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
TypeError: unhashable type: 'list'
```

**No to both.** `frozen=True` only stops you *rebinding* the field (`a.items = []` fails); the list inside is still a mutable list, so `a.items.append("book")` worked silently, and because a list cannot be hashed, hashing the object fails with a `TypeError`. A value object that holds a collection must hold an **immutable** one: a `tuple` (C#: `ImmutableArray`). That is one of the things this lecture is about: a value object is only as immutable as everything inside it.

</details>

## When this shows up in an interview

The smells that cost you points:

- `email: str` passed through six layers, validated in two of them.
- `float price` and `"USD"` as separate parameters (**primitive obsession**).
- `raise Exception("error")` / `throw new Exception("error")`: callers cannot catch precisely.
- `except Exception: pass`, or returning `None` / `null` with no reason.
- `throw ex;` (C#) destroying the stack trace.
- A `Repository` that takes and returns `object`, followed by casts.
- A value object with setters or a mutable list inside (the puzzle).

The design we are heading towards:

```mermaid
classDiagram
  direction TB
  class Customer {
    <<entity>>
    +string id
    +Email email
  }
  class Email {
    <<value object>>
    +string value
    +parse(raw) Result
  }
  class Money {
    <<value object>>
    +Decimal amount
    +string currency
    +add(other) Money
    +times(qty) Money
  }
  class Repository~TEntity~ {
    +add(entity) void
    +get(id) TEntity
  }
  Customer *-- Email
  Repository~TEntity~ ..> Customer : T = Customer
```

## Value objects and entities

| Dimension | Entity | Value object |
| :--- | :--- | :--- |
| **Identity** | Has an ID that survives changes | None; defined by its values |
| **Equality** | By ID | By all fields |
| **Mutability** | Changes over its lifetime | **Immutable**; a change creates a new object |
| **Examples** | `Customer(id)`, `Order(id)`, `Account(id)` | `Money`, `Email`, `Address`, `DateRange`, `Coordinates` |
| **Validation** | On every transition | **Once, in the constructor**: a valid `Email` can never be invalid |
| **Python tool** | Plain class | `@dataclass(frozen=True)` |
| **C# tool** | `class` with `Id` | `sealed record` (class) or `readonly record struct` |

Why immutable? If two objects share a mutable `Location` and one "moves", the other moves too. A value object is **replaced, not edited**.

## Step 1: stop passing raw strings

### By hand

Look at what a raw `str` costs. Every function that receives an email must ask "is this an email?", and each one asks a little differently. The fix is to ask **once**, at the door, and give the answer a type: `Email`. After that, holding an `Email` *means* it is valid.

### Step 1: the before

```python
def register(customer_id, email, price, currency):
    if "@" not in email:
        return None                      # why? the caller cannot tell
    total = price * 3                    # float; the currency is forgotten
    return {"id": customer_id, "email": email, "total": total}


print(register("c1", "asha@example.com", 19.99, "USD"))
print(register("c2", "not-an-email", 19.99, "USD"))
```

```text
{'id': 'c1', 'email': 'asha@example.com', 'total': 59.97}
None
```

The second call returns `None` with no reason, the total is a float (it happens to print `59.97` here, but floats drift), and the currency is dropped on the floor. Three problems, all caused by passing primitives.

### Step 2: an `Email` that cannot be invalid

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Email:
    value: str

    def __post_init__(self):
        text = self.value
        if text.count("@") != 1 or " " in text or text != text.lower():
            raise ValueError(f"invalid email: {text!r}")
        local, domain = text.split("@")
        if not local or "." not in domain or domain.startswith(".") or domain.endswith("."):
            raise ValueError(f"invalid email: {text!r}")


a = Email("asha@example.com")
b = Email("asha@example.com")
print(a == b)
print(a is b)
print(len({a, b}))
try:
    Email("not-an-email")
except ValueError as e:
    print("refused:", e)
try:
    a.value = "other@example.com"
except Exception as e:
    print("cannot change:", type(e).__name__)
```

```text
True
False
1
refused: invalid email: 'not-an-email'
cannot change: FrozenInstanceError
```

Two different objects, **equal by value**; the `set` holds one of them; a bad string never becomes an `Email`; and a good one cannot be edited. `@dataclass(frozen=True)` gave us `__eq__`, `__hash__` and the no-setter rule in one line, and `__post_init__` is the constructor check.

## Step 2: `Money` that carries its currency

### By hand

A price is **an amount and a currency together**. `19.99` alone is meaningless; `19.99 USD + 5.00 EUR` is a bug. Make the pair one object, store the amount exactly (`Decimal`, or whole cents), and make mixing currencies fail loudly.

### Step 1: the value object

```python
from dataclasses import dataclass
from decimal import Decimal


class CurrencyMismatch(ValueError):
    pass


@dataclass(frozen=True)
class Money:
    amount: Decimal
    currency: str

    def __post_init__(self):
        if not isinstance(self.amount, Decimal):
            raise TypeError("amount must be Decimal")
        if self.amount < 0:
            raise ValueError("amount cannot be negative")
        if len(self.currency) != 3 or not self.currency.isalpha() or not self.currency.isupper():
            raise ValueError("currency must be a 3-letter upper-case code")

    def add(self, other):
        if other.currency != self.currency:
            raise CurrencyMismatch(f"{self.currency} vs {other.currency}")
        return Money(self.amount + other.amount, self.currency)

    def times(self, qty):
        if qty < 0:
            raise ValueError("qty cannot be negative")
        return Money(self.amount * qty, self.currency)


price = Money(Decimal("19.99"), "USD")
print(price.times(3))
print(price.times(3) == Money(Decimal("59.97"), "USD"))
try:
    price.add(Money(Decimal("1"), "EUR"))
except CurrencyMismatch as e:
    print("programmer error:", e)
```

```text
Money(amount=Decimal('59.97'), currency='USD')
True
programmer error: USD vs EUR
```

Equality is by value (`price.times(3) == Money(...)`), `times` and `add` return **new** objects, and mixing currencies raises a named error. Why does it raise instead of returning an error value? Because adding USD to EUR is a bug in the calling code, not something a correct caller should expect. That leads to the next question.

## Step 3: bug or normal outcome?

### By hand

Every failure belongs in one of three boxes, and the box decides the tool:

```mermaid
flowchart TD
  F["Something went wrong"] --> Q1["A caller bug or a broken invariant?"]
  Q1 -->|yes| EX1["Raise: fail fast"]
  Q1 -->|no| Q2["An expected outcome of valid use?"]
  Q2 -->|yes| RES["Return a Result / Optional"]
  Q2 -->|no| Q3["Infrastructure: DB, network, disk?"]
  Q3 -->|yes| EX2["Raise: translate and retry at the boundary"]
  Q3 -->|no| EX1
```

A form that sends `"not-an-email"` is **normal**: users do that every day, so the caller should be forced to see the possibility. A currency mismatch is a **bug**: nobody should be doing it. The database being down is **infrastructure**: raise, and handle it once at the edge.

### Step 1: bare `Exception` versus a hierarchy

```python
class DomainError(Exception):
    """Base for everything the business rules can refuse."""


class InsufficientFunds(DomainError):
    def __init__(self, balance, requested):
        super().__init__(f"balance {balance}, requested {requested}")
        self.balance = balance
        self.requested = requested


def withdraw(balance, amount):
    if amount > balance:
        raise InsufficientFunds(balance, amount)
    return balance - amount


try:
    withdraw(100, 500)
except InsufficientFunds as e:
    print("short by", e.requested - e.balance)
except DomainError:
    print("some other rule")
```

```text
short by 400
```

The caller catches **exactly** the error it can handle, and reads the numbers from the exception instead of parsing a message. A bare `raise Exception("error")` allows neither.

### Step 2: keep the cause

When you translate a low-level error into a domain error, keep the original attached, so the traceback tells the whole story:

```python
class ConfigError(Exception):
    pass


def read_port(text):
    try:
        return int(text)
    except ValueError as e:
        raise ConfigError(f"port must be a number, got {text!r}") from e


try:
    read_port("eighty")
except ConfigError as e:
    print(e)
    print(type(e.__cause__).__name__)
```

```text
port must be a number, got 'eighty'
ValueError
```

`raise ... from e` keeps the cause in `__cause__`. In C# the same is `throw new DomainException("...", inner)`, and to rethrow the *same* error you write `throw;`: `throw ex;` resets the stack trace and hides where it began.

## Step 4: return a result for expected failures

### By hand

A function that can fail in a normal way should say so **in its return value**. Two simple shapes: a pair `(value, error)` (as in Go), or two tiny classes `Ok(value)` and `Err(error)` so the caller has to look at which one it got. We use the second.

### Step 1: `Ok` and `Err`

```python
import re
from dataclasses import dataclass

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@dataclass(frozen=True)
class Ok:
    value: object


@dataclass(frozen=True)
class Err:
    error: str


def parse_email(raw):
    candidate = raw.strip().lower()
    if not _EMAIL.match(candidate):
        return Err("invalid email")
    return Ok(candidate)


print(parse_email("  Asha@Example.com "))
print(parse_email("not-an-email"))

result = parse_email("asha@example.com")
if isinstance(result, Ok):
    print("welcome", result.value)
else:
    print("show the user:", result.error)
```

```text
Ok(value='asha@example.com')
Err(error='invalid email')
welcome asha@example.com
```

The signature of `parse_email` is now honest: it returns **either** `Ok` or `Err`, and the caller cannot use the value without first looking. Compare that with the `None` of Step 1, which said nothing.

### Exception or result?

| Aspect | Exception | `Result<T, E>` / `TryX` |
| :--- | :--- | :--- |
| **Intent** | "This should not happen" | "This can happen; handle it" |
| **Visibility** | Hidden in the signature | Visible in the return type |
| **Caller burden** | Easy to forget; surfaces at runtime | The caller must look at success vs error |
| **Best for** | Bugs, invariant violations, infrastructure | Parsing, validation, lookups, business refusals |
| **Idiom** | Both languages | Natural in C# (`TryParse`) and Go-like styles; unusual if overused in Python |

**Interview honesty:** many shops use exceptions for domain failures too. Either choice is acceptable if you **state the contract** and apply it consistently.

> [!pitfall] **Be honest about cost.** In .NET and Java throwing is slow (microseconds, a stack trace captured), so exceptions as normal flow on a hot path hurt at thousands per second: use `TryParse` / `TryGetValue`. In Python, `try/except KeyError` is idiomatic and cheap when the case is rare; there the rule is *clarity*, not speed.

## Step 5: generics, one repository for every entity

### By hand

Imagine three repositories, `CustomerRepository`, `OrderRepository` and `ProductRepository`, that differ only in the word before `Repository`. Copy-paste. A **generic** repository is written once, for "any entity that has an `id`". The *bound* is how you say what the type must offer.

| | Python | C# |
| :--- | :--- | :--- |
| **Declare** | `T = TypeVar("T")`; `class Box(Generic[T])` (3.12+: `class Box[T]:`) | `class Box<T>` |
| **Constrain** | `TypeVar("T", bound=HasId)` or a `Protocol` | `where T : class, IHasId, new()` |
| **Checked by** | A static checker (`mypy`, `pyright`). **Erased at runtime** | The compiler **and** the runtime: `List<int>` and `List<string>` are distinct types |
| **Variance** | Declared on the `TypeVar` (`covariant=True`) | `out T` (producer, covariant), `in T` (consumer, contravariant) |
| **Typical uses** | `Repository[T]`, `Result[T, E]`, `Cache[K, V]` | `IRepository<T>`, `Result<T, E>`, `Cache<TKey, TValue>` |

### Step 1: one repository, two kinds of entity

```python
from typing import Generic, TypeVar


class DuplicateId(Exception):
    def __init__(self, entity_id):
        super().__init__(f"duplicate id {entity_id}")
        self.entity_id = entity_id


T = TypeVar("T")


class Repository(Generic[T]):
    def __init__(self):
        self._items = {}

    def add(self, entity):
        if entity.id in self._items:
            raise DuplicateId(entity.id)
        self._items[entity.id] = entity

    def get(self, entity_id):
        return self._items.get(entity_id)

    def all(self):
        return tuple(self._items.values())


class Customer:
    def __init__(self, id, name):
        self.id, self.name = id, name


class Product:
    def __init__(self, id, title):
        self.id, self.title = id, title


customers = Repository()
products = Repository()
customers.add(Customer("c1", "Asha"))
products.add(Product("p1", "Pen"))
print(customers.get("c1").name, products.get("p1").title)
try:
    customers.add(Customer("c1", "Ravi"))
except DuplicateId as e:
    print("refused:", e.entity_id)
print(len(customers.all()), len(products.all()))
```

```text
Asha Pen
refused: c1
1 1
```

One class, two repositories, no casts, no copies. The error is a bug-or-race signal (the caller was supposed to check), so it raises, with the id attached.

### Step 2: what "erased" means in Python

```python
from typing import Generic, TypeVar

T = TypeVar("T")


class Box(Generic[T]):
    def __init__(self, item):
        self.item = item


boxed = Box[int]("this is not an int")
print(boxed.item)
print(type(boxed).__name__)
```

```text
this is not an int
Box
```

`Box[int]` is a promise to the **checker** (`mypy` would flag this line); at runtime it is not enforced, so the program runs. In C#, `new Box<int>("text")` does not compile at all. That difference is a classic interview question.

> [!pitfall] **Do not make everything generic.** One implementation for one entity? Write the concrete class. `Repository<T, TKey, TContext, TSpec>` for a two-entity app is abstraction before need.

## The complete program

Everything together: `Email` and `Money` as value objects, `Ok` / `Err` for expected failures, and a generic repository bound to "has an id". The Python runs on the page; the C# beside it is the same design.

````carousel
```python
from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from typing import Callable, Generic, Protocol, TypeVar, Union

T = TypeVar("T")
E = TypeVar("E")
U = TypeVar("U")


# ── Result ──────────────────────────────────────────────────────────────
@dataclass(frozen=True)
class Ok(Generic[T]):
    value: T

    def map(self, fn: Callable[[T], U]) -> "Ok[U]":
        return Ok(fn(self.value))


@dataclass(frozen=True)
class Err(Generic[E]):
    error: E

    def map(self, fn: Callable[[object], object]) -> "Err[E]":
        return self


Result = Union[Ok[T], Err[E]]


# ── Value objects ───────────────────────────────────────────────────────
class CurrencyMismatch(ValueError):
    pass


@dataclass(frozen=True)
class Money:
    amount: Decimal
    currency: str

    def __post_init__(self) -> None:
        if not isinstance(self.amount, Decimal):
            raise TypeError("amount must be Decimal")
        if self.amount < 0:
            raise ValueError("amount cannot be negative")
        if len(self.currency) != 3 or not self.currency.isalpha() or not self.currency.isupper():
            raise ValueError("currency must be a 3-letter upper-case code")

    def add(self, other: "Money") -> "Money":
        if other.currency != self.currency:
            raise CurrencyMismatch(f"{self.currency} vs {other.currency}")
        return Money(self.amount + other.amount, self.currency)

    def times(self, qty: int) -> "Money":
        if qty < 0:
            raise ValueError("qty cannot be negative")
        return Money(self.amount * qty, self.currency)


_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@dataclass(frozen=True)
class Email:
    value: str

    def __post_init__(self) -> None:
        if not _EMAIL.match(self.value) or self.value != self.value.lower():
            raise ValueError(f"invalid email: {self.value!r}")

    @staticmethod
    def parse(raw: str) -> Result["Email", str]:
        candidate = raw.strip().lower()
        if not _EMAIL.match(candidate):
            return Err("invalid email")
        return Ok(Email(candidate))


# ── Entity + generic repository ─────────────────────────────────────────
class HasId(Protocol):
    @property
    def id(self) -> str: ...


TEntity = TypeVar("TEntity", bound=HasId)


class DuplicateId(Exception):
    pass


class InMemoryRepository(Generic[TEntity]):
    def __init__(self) -> None:
        self._items: dict[str, TEntity] = {}

    def add(self, entity: TEntity) -> None:
        if entity.id in self._items:
            raise DuplicateId(entity.id)
        self._items[entity.id] = entity

    def get(self, entity_id: str) -> TEntity | None:
        return self._items.get(entity_id)

    def all(self) -> tuple[TEntity, ...]:
        return tuple(self._items.values())


@dataclass(frozen=True)
class Customer:
    id: str
    email: Email


def register(repo: InMemoryRepository[Customer], customer_id: str, raw_email: str) -> Result[Customer, str]:
    parsed = Email.parse(raw_email)
    if isinstance(parsed, Err):
        return parsed
    if repo.get(customer_id) is not None:
        return Err("customer id already exists")
    customer = Customer(customer_id, parsed.value)
    repo.add(customer)
    return Ok(customer)


if __name__ == "__main__":
    repo: InMemoryRepository[Customer] = InMemoryRepository()
    print(register(repo, "c1", "  Asha@Example.com "))      # Ok(value=Customer(id='c1', email=Email(value='asha@example.com')))
    print(register(repo, "c2", "not-an-email"))              # Err(error='invalid email')
    print(register(repo, "c1", "other@example.com"))         # Err(error='customer id already exists')

    price = Money(Decimal("19.99"), "USD")
    assert price.times(3) == Money(Decimal("59.97"), "USD")  # value equality
    try:
        price.add(Money(Decimal("1"), "EUR"))
    except CurrencyMismatch as exc:
        print("programmer error:", exc)
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

// ── Result ──────────────────────────────────────────────────────────────
public abstract record Result<T, TError>
{
    private Result() { }
    public sealed record Ok(T Value) : Result<T, TError>;
    public sealed record Err(TError Error) : Result<T, TError>;
}

// ── Value objects ───────────────────────────────────────────────────────
public sealed class CurrencyMismatchException : InvalidOperationException
{
    public CurrencyMismatchException(string a, string b) : base($"{a} vs {b}") { }
}

public sealed record Money
{
    public decimal Amount { get; }
    public string Currency { get; }

    public Money(decimal amount, string currency)
    {
        if (amount < 0m) throw new ArgumentOutOfRangeException(nameof(amount), "amount cannot be negative");
        if (currency is null || currency.Length != 3 || !currency.All(c => c is >= 'A' and <= 'Z'))
            throw new ArgumentException("currency must be a 3-letter upper-case code", nameof(currency));
        Amount = amount;
        Currency = currency;
    }

    public Money Add(Money other)
    {
        if (other.Currency != Currency) throw new CurrencyMismatchException(Currency, other.Currency);
        return new Money(Amount + other.Amount, Currency);
    }

    public Money Times(int qty)
    {
        if (qty < 0) throw new ArgumentOutOfRangeException(nameof(qty));
        return new Money(Amount * qty, Currency);
    }
}

public sealed record Email
{
    private static readonly Regex Pattern = new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.Compiled);

    public string Value { get; }
    private Email(string value) => Value = value;

    public static Result<Email, string> Parse(string? raw)
    {
        var candidate = (raw ?? "").Trim().ToLowerInvariant();
        return Pattern.IsMatch(candidate)
            ? new Result<Email, string>.Ok(new Email(candidate))
            : new Result<Email, string>.Err("invalid email");
    }
}

// ── Entity + generic repository ─────────────────────────────────────────
public interface IHasId { string Id { get; } }

public sealed record Customer(string Id, Email Email) : IHasId;

public sealed class InMemoryRepository<TEntity> where TEntity : class, IHasId
{
    private readonly Dictionary<string, TEntity> _items = new();

    public void Add(TEntity entity)
    {
        if (!_items.TryAdd(entity.Id, entity))
            throw new InvalidOperationException($"duplicate id {entity.Id}");
    }

    public TEntity? Get(string id) => _items.GetValueOrDefault(id);
    public IReadOnlyList<TEntity> All() => _items.Values.ToList();
}

public static class Registration
{
    public static Result<Customer, string> Register(
        InMemoryRepository<Customer> repo, string customerId, string rawEmail)
    {
        switch (Email.Parse(rawEmail))
        {
            case Result<Email, string>.Err err:
                return new Result<Customer, string>.Err(err.Error);
            case Result<Email, string>.Ok ok:
                if (repo.Get(customerId) is not null)
                    return new Result<Customer, string>.Err("customer id already exists");
                var customer = new Customer(customerId, ok.Value);
                repo.Add(customer);
                return new Result<Customer, string>.Ok(customer);
            default:
                throw new InvalidOperationException("unreachable");
        }
    }
}

public static class Program
{
    public static void Main()
    {
        var repo = new InMemoryRepository<Customer>();
        Console.WriteLine(Registration.Register(repo, "c1", "  Asha@Example.com "));
        Console.WriteLine(Registration.Register(repo, "c2", "not-an-email"));
        Console.WriteLine(Registration.Register(repo, "c1", "other@example.com"));

        var price = new Money(19.99m, "USD");
        Console.WriteLine(price.Times(3) == new Money(59.97m, "USD"));   // True: value equality
        try { price.Add(new Money(1m, "EUR")); }
        catch (CurrencyMismatchException ex) { Console.WriteLine($"programmer error: {ex.Message}"); }
    }
}
```
````

**What each piece buys you**

| Piece | Benefit |
| :--- | :--- |
| `Email` can only exist in valid, normalised form | No `if "@" in …` scattered across layers |
| `Result` return type | The caller *sees* that registration can fail, and why |
| `Money` carries currency | No float, no "forgot the currency" bug; equality by value |
| `Repository[T]` with a `HasId` bound | One implementation for every entity, still type-safe |
| Exceptions only for bugs | `CurrencyMismatch` and `DuplicateId` signal broken assumptions |

## Which tool?

| You need | Use | Why |
| :--- | :--- | :--- |
| A value defined only by its contents | A frozen dataclass / `record` value object | Equal by value, safe to share |
| Something with an identity that outlives its data | An entity (a plain class with an `id`) | Compared by ID |
| To report bad user input | A returned `Result` / `(value, error)` / `TryParse` | It is a normal outcome |
| To report a violated rule or a bug | A named exception in a small hierarchy | It must not be ignored by accident |
| To handle a database or network failure | Raise, and translate or retry at the boundary | Infrastructure is not the domain's business |
| One container for many entity types | A generic repository with a bound | No copies, no casts |
| A collection inside a value object | A `tuple` / `ImmutableArray` | A list inside makes it mutable and unhashable |

## A recipe

For any new domain value or operation, in this order:

```mermaid
flowchart TD
  A["1. Is it a raw string/number with a rule? Make a value object"] --> B["2. Validate once, in the constructor"]
  B --> C["3. Make it immutable; changes return a new object"]
  C --> D["4. For each way it can fail: bug or normal outcome?"]
  D --> E["5. Bug: raise a named error with data"]
  D --> F["6. Normal: return a Result with a reason"]
  E --> G["7. Catch broadly only at the boundary"]
  F --> G
```

## Tricks and traps

| Edge | What to say |
| :--- | :--- |
| **`throw ex;` vs `throw;`** | `throw ex;` resets the stack trace; use `throw;` to rethrow, or wrap with an inner exception |
| **`raise X from e`** | Keeps the original as `__cause__`; use `from None` only to hide noise deliberately |
| **Swallowed exceptions** | `except: pass` hides bugs. Log with context, or let it propagate to the boundary |
| **`finally` that returns** | A `return` in `finally` (Python) silently swallows an in-flight exception: do not |
| **Async errors** | C#: `async void` can crash the process; await your tasks. Python: unawaited tasks log "never retrieved" |
| **Atomicity on failure** | Validate first, then change; or roll back. A half-applied operation is worse than a rejected one |
| **Generic erasure** | Python's `list[int]` is not enforced at runtime; C# generics are reified and enforced |
| **Variance** | `List<Dog>` is **not** a `List<Animal>` (writes would break it); `IEnumerable<Dog>` **is** an `IEnumerable<Animal>` (read-only, `out T`) |
| **Value object holding a collection** | A frozen dataclass with a `list` field is still mutable and unhashable (the puzzle): use `tuple` / `ImmutableArray` |
| **`decimal` equality** | `1.0m == 1.00m` is `true` but they format differently; normalise before display or hashing |
| **`default(Money)` for structs** | Skips your constructor. If invariants matter, use a `sealed record` class (as above) |
| **Overusing `Result`** | In Python, chains of `Ok/Err` can be less idiomatic than exceptions; pick the project convention and stay consistent |
| **Normalisation** | Lowercasing the whole email is a policy choice (the local part is technically case-sensitive); say so |

Anti-patterns to name out loud: **primitive obsession**; `raise Exception("…")`; exceptions as normal flow on hot paths (.NET/Java); returning `None` / `null` for "failed" with no reason; catch-all-and-continue; `throw ex;`; mutable value objects; and **generic everything** (`Repository<T, TKey, TContext, TSpec>` for a two-entity app).

## Real-world examples

- **Money and units:** every serious payments codebase has a `Money` (amount plus currency) because bare floats lose cents and bare numbers lose units.
- **Validated identifiers:** `Email`, `PhoneNumber`, `Iban`, `OrderId` as value objects, so a function that takes an `OrderId` cannot be handed a customer id by mistake.
- **Login and search:** a wrong password or a missing item is a normal result (`AuthResult.InvalidCredentials`, `NotFound`), while "the database is down" raises.
- **Data access:** a generic repository base with specific repositories on top for the queries that differ.

## Practice

Try each item before opening the answer.

### 1. By hand

For each, say whether it is an entity or a value object, and what it is compared by: (a) `Customer`, (b) `Money(5, "USD")`, (c) `Address`, (d) `Order`, (e) `DateRange`.

<details>
<summary>Answer</summary>

(a) **Entity**, by ID. (b) **Value object**, by amount and currency. (c) Usually a **value object**, by all fields (an entity only if it has its own lifecycle, such as a tracked warehouse location). (d) **Entity**, by ID. (e) **Value object**, by its two dates.

</details>

### 2. Predict the output

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Point:
    x: int
    y: int


p = Point(1, 2)
q = Point(1, 2)
print(p == q, p is q, hash(p) == hash(q))
print({p: "a"}[q])
```

<details>
<summary>Answer</summary>

```text
True False True
a
```

A frozen dataclass is equal by value and hashes by value, so `q` finds the key that `p` stored, even though they are different objects.

</details>

### 3. Find the bug

```python
def to_port(text):
    try:
        return int(text)
    except Exception:
        pass


print(to_port("80"))
print(to_port("eighty"))
```

What is wrong with the design, and how do you fix it?

<details>
<summary>Answer</summary>

```text
80
None
```

`except Exception: pass` swallows **every** error, and the function quietly returns `None`, which the caller will use later as if it were a port. Catch only `ValueError`, and either raise a clearer error (`raise ConfigError(...) from e`) or, because bad input is an expected outcome, return a result with a reason.

</details>

### 4. Make it a value object

Turn `(10, "kg")` (a tuple used as a weight) into a value object that refuses negative values and cannot be edited.

<details>
<summary>Answer</summary>

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Weight:
    value: int
    unit: str

    def __post_init__(self):
        if self.value < 0:
            raise ValueError("weight cannot be negative")


w = Weight(10, "kg")
print(w, w == Weight(10, "kg"))
try:
    Weight(-1, "kg")
except ValueError as e:
    print("refused:", e)
```

```text
Weight(value=10, unit='kg') True
refused: weight cannot be negative
```

</details>

### 5. Exception or result?

Decide for each: (a) a user types a wrong password, (b) `Money.add` gets USD and EUR, (c) the database connection drops, (d) a search finds nothing.

<details>
<summary>Answer</summary>

(a) **Result**: an expected outcome (`InvalidCredentials`). (b) **Exception**: a programmer error. (c) **Exception**: infrastructure, translated or retried at the boundary. (d) **Result** (empty list, `None`, or `NotFound`): finding nothing is normal.

</details>

### 6. Why a bound?

What does `TypeVar("TEntity", bound=HasId)` let `Repository` do that a plain `TypeVar("T")` does not?

<details>
<summary>Answer</summary>

It tells the checker that every `TEntity` has an `id`, so `entity.id` inside `add` is allowed and type-checked. With a plain `T` the checker would reject `entity.id`, because `T` could be anything. The bound is compile-time documentation of "I need an ID to key this by".

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Email Value Object](/practice/code/email-value-object/):** valid from the first line, equal by value, with a `parse` that reports a reason instead of raising.
- **[Money Value Object](/practice/code/money-value-object/):** an immutable amount in cents with a currency, and an error type for mixing currencies.
- **[Typed Repository](/practice/code/typed-repository/):** one repository for any entity, with errors that carry the id, where a failed add changes nothing.

## What you'd say in two minutes

> "I'd draw a line between three kinds of failure. Bugs and broken invariants, such as a null argument or mixing USD and EUR, throw. Infrastructure failures throw and I'd translate them at the boundary. Expected outcomes like a bad email from a form don't throw: `Email.parse` returns a `Result` with a reason, so the caller sees the failure in the type. `Email` and `Money` are immutable value objects validated in the constructor, with equality by value and no setters, so the rest of the code never re-validates. `Customer` is an entity compared by ID. For storage I'd write a generic repository bound to something with an `id`; that removes duplicate repositories and the casts. Exceptions form a small domain hierarchy and carry data; I rethrow with `throw;`, wrap with a cause, and catch broadly only at the request boundary. In Python generics are checked statically; in C# they're enforced at runtime."

## Mini interview Q&A

<details>
<summary><strong>1. Why use generics? [BASIC]</strong></summary>

One implementation works for many types with compile-time (or static-checker) type safety: no `object` casts, no duplicated `CustomerRepository` / `OrderRepository`. Constraints (`where T : IHasId`, `TypeVar(bound=…)`) state what the type must offer.

</details>

<details>
<summary><strong>2. Entity vs value object? [BASIC]</strong></summary>

An entity has identity that persists as its data changes (`Customer(id)`), compared by ID. A value object has no identity, is defined by its attributes, is immutable, and is compared by all fields (`Money`, `Email`, `Address`). Changing a value object means creating a new one.

</details>

<details>
<summary><strong>3. When do you throw and when do you return an error value? [BASIC]</strong></summary>

Throw for programmer errors and broken invariants (null argument, mismatched currencies) and infrastructure failures. Return a `Result` / `TryX` / `Optional` for outcomes a correct caller should expect: invalid user input, not found, payment declined. State the rule and be consistent.

</details>

<details>
<summary><strong>4. `throw;` vs `throw ex;` in C#? [BASIC]</strong></summary>

`throw;` rethrows the current exception preserving its original stack trace. `throw ex;` throws the same object but resets the trace to the current line, hiding where the failure began. To add context, wrap: `throw new DomainException("…", ex)`.

</details>

<details>
<summary><strong>5. Login with wrong password: exception or result? [SCENARIO]</strong></summary>

A wrong password is an **expected** outcome, so return `AuthResult.InvalidCredentials` (or a `Result`). Throwing makes a credential-stuffing attack also a stack-trace-generation load (a real concern in .NET/Java) and blurs "this was a normal refusal" with "something is broken". Use exceptions for the database being down.

</details>

<details>
<summary><strong>6. Build one `Repository<T>` for all entities. What constraints and pitfalls? [SCENARIO]</strong></summary>

Constraint: `T` must expose an ID (`IHasId` / `HasId` protocol), and in C# often `class` to allow `null` returns. Pitfalls: a generic CRUD repository leaks persistence concerns into the domain, makes each aggregate's special queries awkward, and tempts you to expose `IQueryable`. Keep a thin generic base and write specific repositories (`OrderRepository.find_open_for(customer)`) when behaviour differs.

</details>

<details>
<summary><strong>7. Is `Address` an entity or a value object? [SCENARIO]</strong></summary>

Usually a **value object**: two customers at the same street do not share identity, and a move replaces the whole address. Store it embedded (columns or JSON) in the owning entity. It becomes an entity only if it has its own lifecycle, for example a warehouse location tracked independently with inventory attached.

</details>

<details>
<summary><strong>8. Can you pass a `List<Dog>` where a `List<Animal>` is expected? [TRICKY]</strong></summary>

No: generic collections are **invariant**. If the callee were allowed to `Add(new Cat())`, your `List<Dog>` would contain a cat. A read-only producer like `IEnumerable<out T>` is **covariant**, so `IEnumerable<Dog>` converts to `IEnumerable<Animal>`. In Python the static checker enforces the same rule (`list` is invariant, `Sequence` is covariant) but the runtime does not.

</details>

## Quiz

1. What does `@dataclass(frozen=True)` NOT protect against?
   - A) Rebinding a field with `obj.x = 1`
   - B) Mutating a `list` stored in a field
   - C) Comparing two objects with `==`
   - D) Using the object in a `set`
2. What is primitive obsession?
   - A) Using too many classes
   - B) Using `int` for every loop
   - C) Passing raw strings and numbers (`email: str`, `price: float`) instead of small types that check themselves
   - D) Avoiding generics
3. A form sends `"not-an-email"`. What is the best way to report it?
   - A) `raise Exception("error")`
   - B) Return a result with a reason such as `Err("invalid email")`
   - C) Return `None`
   - D) `except: pass`
4. Adding `Money(1, "USD")` to `Money(1, "EUR")` is a...
   - A) Normal outcome to return as a `Result`
   - B) Network failure
   - C) Validation message for the user
   - D) Programmer error, so it raises a named exception
5. What does `raise DomainError("...") from e` add?
   - A) The original error is kept as `__cause__`
   - B) The error is hidden
   - C) The error is retried
   - D) The error becomes a warning
6. In C#, what is wrong with `catch (Exception ex) { throw ex; }`?
   - A) It cannot compile
   - B) It resets the stack trace, hiding where the failure began
   - C) It swallows the error
   - D) It makes the method async
7. What does a bound such as `TypeVar("T", bound=HasId)` give you?
   - A) A faster repository
   - B) A repository that stores only strings
   - C) Runtime type checking in Python
   - D) The checker knows every `T` has an `id`, so `entity.id` is allowed
8. What is the Python runtime behaviour of `Box[int]("text")`?
   - A) It runs; generics are erased and only a static checker would complain
   - B) A `TypeError` is raised
   - C) A `SyntaxError` is raised
   - D) It converts `"text"` to an int

<details>
<summary>Show Answer Key</summary>

1. **B**: `frozen` stops rebinding, not mutation of a mutable object inside.
2. **C**: wrap the primitive in a type that validates itself.
3. **B**: bad user input is expected, so return a result with a reason.
4. **D**: a bug in the calling code.
5. **A**: the cause is kept in `__cause__`.
6. **B**: use `throw;` instead.
7. **D**: the bound documents and checks what `T` must offer.
8. **A**: Python erases generics at runtime.

</details>

For more practice, take the full quiz set [Generics, exceptions and value objects](/practice/quiz/lld-generics-exceptions-and-value-objects/) (16 questions).

## Glossary

- **Value object:** an immutable object defined by its values, compared by all fields.
- **Entity:** an object with an identity that survives changes, compared by ID.
- **Primitive obsession:** using raw strings and numbers where a domain type belongs.
- **Result / Either:** a return value that is either a success or an error with a reason.
- **Domain error:** an exception that belongs to the business rules, not to a library.
- **Generic:** a type or function written once for many types.
- **Bound / constraint:** the rule that limits which types a generic accepts (`bound=`, `where T :`).
- **Erasure:** generics checked at build time and forgotten at runtime (Python), versus kept at runtime (C#).
- **Variance:** whether `Box<Dog>` can stand in for `Box<Animal>` (covariant, contravariant, invariant).
- **Repository:** an object that stores and fetches entities, hiding where they live.

> [!cheatsheet] Generics, Exceptions & Value Objects — Master Cheat Sheet
> ### 1. Value Objects, Entities & Generics
> - **Value Object:** Immutable, validated in constructor, equal by all fields (`Money`, `Email`, `Address`, `DateRange`).
> - **Entity:** Has a stable identity, equal by ID, and mutates over time.
> - **Generics:** One definition, many types, no casts. Constrain with `bound=` (Python) or `where T :` (C#); Python erases generics at runtime while C# reifies them (with `out`/`in` variance).
>
> ### 2. Exceptions vs Typed Results
> - **Exceptions:** Bugs, broken invariants, and infrastructure failures → throw a domain exception carrying context and preserving the cause (`raise ... from e` / `throw;`). Catch broadly only at the boundary.
> - **Result / TryX:** Expected domain outcomes (bad input, not found, declined) → return a typed result with a reason, never `None`-as-failure.
> - **Repository:** Generic base bound to "has an ID"; specific repositories add domain queries.
>
> ### 3. Design & Interview Checklist
> - [ ] Replace raw `str` and `decimal` primitives at method boundaries with validated value objects
> - [ ] Decide "bug or normal outcome?" before choosing exception vs typed `Result`
> - [ ] Preserve original stack traces when rethrowing (`throw;` / `raise ... from e`)
> - [ ] Keep value objects strictly immutable so aliasing never corrupts callers

## Check yourself

> [!check]
> - I can turn a raw string or number into a value object that validates itself
> - I can say why `frozen=True` is not enough when a field holds a list
> - I can tell an entity from a value object, and how each is compared
> - I can decide between an exception and a returned result, and defend the choice
> - I can write an error type that carries data and keeps its cause
> - I can explain what a bound is for, and what erasure means

## Go deeper on the site

- [OOP Foundations & UML](../02-oop-foundations-and-uml/README.md): the previous lecture
- [SOLID principles](../04-solid-principles/README.md): the next lecture, which builds on all three
- [Python Refresher: errors, files and modules](/learn/00-python-refresher/07-errors-files-and-modules/): the basics of `try`, `except` and `raise`
- [Object-oriented programming guide](/topics/oop-python/)

## Further reading

- [Python tutorial: Errors and Exceptions](https://docs.python.org/3/tutorial/errors.html) and [`typing` generics](https://docs.python.org/3/library/typing.html#generics)
- [.NET: Best practices for exceptions](https://learn.microsoft.com/en-us/dotnet/standard/exceptions/best-practices-for-exceptions)
- [C# generics](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/generics) and [constraints on type parameters](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/generics/constraints-on-type-parameters)
- [Martin Fowler: ValueObject](https://martinfowler.com/bliki/ValueObject.html)
- [Python `dataclasses`](https://docs.python.org/3/library/dataclasses.html) and [C# records](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/record)

## Summary

- **Stop primitive obsession:** Wrap domain concepts like `Email`, `Money`, and `DateRange` in immutable value objects that validate themselves in the constructor and compare by value.
- **Separate entities from value objects:** Entities have identity and change over time; value objects have no identity and are defined solely by their fields.
- **Match error mechanism to failure type:** Throw domain exceptions for bugs, invariant violations, and infrastructure errors; return typed `Result` objects for expected outcomes like validation errors or declined payments.
- **Use bounded generics:** Write reusable components like `Repository<T>` with type constraints (`bound=` / `where T :`) so callers get compile-time safety without casts.
## Next

**[04 · SOLID Principles](../04-solid-principles/README.md)**: one reason to change, extend by adding, honest subtypes, small interfaces, and dependency inversion.
