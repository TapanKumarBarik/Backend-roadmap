> **Track:** [40 · C# Basics Step-by-Step](../README.md) · **Part 1 of 3**

# 40.1 · Syntax, Types, `record`s & Nullability

<!-- hero: lld -->
**Low-Level Design · Lecture 40.1 · 25 minutes** · Prerequisites: the [Python Refresher](/learn/00-python-refresher/).

> [!sixty]
> 1. A C# `record` compares by **value**: two `Money(500, "USD")` are `==`, while two plain-class objects with the same fields are not.
> 2. A `with` expression copies a record and changes some fields, so records stay immutable.
> 3. `decimal` keeps `0.1m + 0.2m` exactly `0.3m`; `double` does not, so money uses `decimal` or integer cents.
> 4. With nullable reference types on, `string?` may be `null` and `string` may not; the compiler warns before a dereference can fail.
> 5. `?.` means "only if not null" and `??` means "otherwise this"; they are the C# counterparts of `T | None` checks.

> [!TIP]
> **Study pack** · [Related C# interview cases · PDF](/notes/lld-study-pack/csharp-language-and-runtime.pdf)

## Roadmap

This lecture is for readers who know Python and need to read the C# in the rest of the LLD curriculum. It covers the four ideas that cause most first-week bugs: a `record` is compared by value, a copy is made with `with`, money belongs in `decimal`, and nullable reference types make the compiler check for `null`. **The judged problems run in Python**: each is the Python version of one of these ideas.

After this lecture you will be able to:

- write a `sealed record` and say how it differs from a plain class
- copy a record with `with` without changing the original
- choose `decimal` or integer cents for money, never `double`
- read and write nullable types (`string?`) with the `?.` and `??` operators
- map each idea to its Python counterpart (`dataclass(frozen=True)`, `Decimal`, `T | None`)

> [!key] **`sealed record` for value objects, `decimal` for money, `<Nullable>enable</Nullable>` for null safety.** Each has a Python counterpart: a frozen dataclass, `Decimal`, and `T | None`.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the C# puzzle below with `dotnet run file.cs`, then write the same checks in Python with a frozen dataclass and `Decimal`.

## A puzzle: a record, a class and two kinds of number

A `record` and a plain class hold the same two fields. Two of each are compared and put in a set, then `double` and `decimal` add `0.1 + 0.2`, a midpoint is rounded two ways, and a `null` string is measured. What does each line print?

```csharp
using System;
using System.Collections.Generic;

public sealed record Money(long Cents, string Currency);

public sealed class MoneyClass
{
    public long Cents { get; }
    public string Currency { get; }
    public MoneyClass(long cents, string currency) { Cents = cents; Currency = currency; }
}

public static class Program
{
    public static void Main()
    {
        var a = new Money(500, "USD");
        var b = new Money(500, "USD");
        Console.WriteLine(a == b);
        Console.WriteLine(ReferenceEquals(a, b));
        var c = a with { Cents = 999 };
        Console.WriteLine(c);
        Console.WriteLine(a);
        Console.WriteLine(new HashSet<Money> { a, b }.Count);

        var x = new MoneyClass(500, "USD");
        var y = new MoneyClass(500, "USD");
        Console.WriteLine(x == y);
        Console.WriteLine(new HashSet<MoneyClass> { x, y }.Count);

        Console.WriteLine(0.1 + 0.2 == 0.3);
        Console.WriteLine(0.1m + 0.2m == 0.3m);
        Console.WriteLine(Math.Round(2.5m));
        Console.WriteLine(Math.Round(2.5m, MidpointRounding.AwayFromZero));

        string? email = null;
        Console.WriteLine(email?.Length ?? -1);
    }
}
```

<details>
<summary>Answer</summary>

```text
True
False
Money { Cents = 999, Currency = USD }
Money { Cents = 500, Currency = USD }
1
False
2
False
True
2
3
-1
```

The two records are `==` (`True`) even though they are two objects (`ReferenceEquals` is `False`), so a `HashSet` keeps one of them (`1`). `a with { Cents = 999 }` makes a **new** record `c` and leaves `a` as it was. The two plain-class objects are not `==` and a set keeps both (`False`, `2`). `double` gives `False` for `0.1 + 0.2 == 0.3` and `decimal` gives `True`. `Math.Round(2.5m)` rounds a midpoint to the nearest **even** number (`2`), and `MidpointRounding.AwayFromZero` gives `3`. A `null` string measured with `?.` gives `null`, and `?? -1` turns that into `-1`. (Run with .NET 10 using `dotnet run file.cs`.)

</details>

## Why Naive C# Code Breaks in Production

### The "Billion-Dollar `NullReferenceException` & Reference-Equality" Bug

A fintech team porting a Python billing service to .NET hit two production outages in their first week:

1. **Reference Equality Trap:** They modeled `Money` as a regular `class Money { public int Amount; public string Currency; }` instead of a `record`. When checking `if (expectedFee == actualFee)` or using `Money` as a `Dictionary<Money, int>` key, C# compared **heap memory addresses** instead of values—causing every idempotency check to fail and double-charging customers.
2. **Silent `null` Dereference:** Nullable Reference Types (NRTs) were disabled in `.csproj`. A partner webhook occasionally omitted `CustomerEmail`, which compiled cleanly but threw `NullReferenceException` in production at 2 AM, crashing the payment confirmation worker.
3. **Floating-Point Penny Drift:** A developer used `double` (`0.1 + 0.2`) for tax calculation instead of `decimal` (`0.1m + 0.2m`), causing reconciliation mismatches against Stripe's ledger.
4. **The Verified Fix:**
   - Replace plain DTO/Value-Object classes with `public sealed record Money(...)`—getting structural value equality, `GetHashCode()`, `init`-only immutability, `with` expressions, and clean `ToString()` for free.
   - Enable `<Nullable>enable</Nullable>` and `<WarningsAsErrors>CS8600;CS8602;CS8604</WarningsAsErrors>` in `.csproj` so unguarded dereferences of `string?` fail the build.
   - Use `decimal` (`19.99m`) or integer minor units (`long cents`) for all financial math.

| Concept | Python (`3.12+`) | C# (`12 / .NET 8+`) | Why It Matters |
| :--- | :--- | :--- | :--- |
| **Immutable Value Object** | `@dataclass(frozen=True)` | `public sealed record` | Structural `==`, non-destructive `with` copies |
| **Small Stack Value** | `@dataclass(frozen=True, slots=True)` | `public readonly record struct` | Zero heap allocation for $\le 16$-byte values |
| **Nullable Type** | `str \| None` | `string?` (with NRT enabled) | Compiler enforces null checks before dereference |
| **Pattern Matching** | `match x: case ...` | `x switch { ... }` / `is not null` | Exhaustive, expression-based branching |
| **Decimal Precision** | `Decimal("19.99")` | `decimal` (`19.99m`) | Never use `float`/`double` for currency |
| **String Interpolation** | `f"{x:.2f}"` | `$"{x:F2}"` | Compile-time checked formatting |

---

## First-Principles Mental Model: Stack vs. Heap & NRTs

In Python, *every* value (`int`, `str`, `Money`) is a heap-allocated `PyObject` accessed via reference. In C#, the CLR separates **Value Types** (`int`, `decimal`, `bool`, `struct`, `enum`)—which live inline on the stack or inside parent objects—from **Reference Types** (`class`, `record`, `string`)—which live on the managed heap.

- `record` (short for `record class`) is a **reference type** that auto-generates value-based `Equals()`, `GetHashCode()`, `==`, `!=`, and `ToString()`.
- `readonly record struct` is a **value type** with value equality and zero GC overhead—ideal for tiny coordinates or timestamps.
- Enabling `<Nullable>enable</Nullable>` splits every reference type `T` into **non-nullable `T`** (compiler warns if `null` might be assigned) and **nullable `T?`** (compiler warns if you dereference without checking).

**Types & Nullability:**

```mermaid
flowchart TD
    PY_DC["Python @dataclass(frozen=True)"] -->|"Structural == & immutable"| CS_REC["C# sealed record"]
    PY_OPT["Python T | None"] -->|"Compile-time NRT check"| CS_NRT["C# T? (Nullable)"]

    style PY_DC fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style CS_REC fill:#065f46,stroke:#34d399,color:#f8fafc
    style PY_OPT fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style CS_NRT fill:#065f46,stroke:#34d399,color:#f8fafc
```

**Control Flow & Precision:**

```mermaid
flowchart LR
    PY_MATCH["Python match/case"] -->|"Exhaustive expression"| CS_SW["C# switch expression"]
    PY_DEC["Python decimal.Decimal"] -->|"128-bit base-10"| CS_DEC["C# decimal (m suffix)"]

    style CS_SW fill:#312e81,stroke:#a78bfa,color:#f8fafc
    style CS_DEC fill:#78350f,stroke:#fbbf24,color:#f8fafc
```

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Developer
    participant Roslyn as C# Compiler (NRT Enabled)
    participant Runtime as .NET Runtime

    Dev->>Roslyn: string? email = req.Email · 
    Dev->>Roslyn: return email.Length · 
    Roslyn-->>Dev: CS8602 Error: Dereference of a possibly null reference!
    Dev->>Roslyn: return email?.Length ?? 0 · 
    Roslyn-->>Runtime: Safe IL emitted (null-checked)
    Runtime-->>Dev: Returns 0 when email is null (No crash)
```

---

## Side-by-Side Production Code (Python & C#)

### Python (`3.12+`)

```python
from __future__ import annotations

from dataclasses import dataclass, replace
from decimal import Decimal
from enum import Enum


class OrderStatus(str, Enum):
    PENDING = "PENDING"
    PAID = "PAID"
    REFUNDED = "REFUNDED"


@dataclass(frozen=True)
class Money:
    amount: Decimal
    currency: str = "USD"

    def __post_init__(self) -> None:
        if self.amount < 0:
            raise ValueError("amount cannot be negative")
        if len(self.currency) != 3:
            raise ValueError("currency must be ISO-4217 3-letter code")

    def add(self, other: Money) -> Money:
        if self.currency != other.currency:
            raise ValueError(f"Currency mismatch: {self.currency} vs {other.currency}")
        return replace(self, amount=self.amount + other.amount)


@dataclass(frozen=True)
class Invoice:
    invoice_id: str
    total: Money
    status: OrderStatus
    customer_email: str | None = None


def format_receipt(inv: Invoice) -> str:
    email_label = inv.customer_email.strip().lower() if inv.customer_email is not None else "guest"
    match inv.status:
        case OrderStatus.PAID:
            badge = "PAID"
        case OrderStatus.REFUNDED:
            badge = "REFUNDED"
        case OrderStatus.PENDING:
            badge = "ACTION_REQUIRED"
    return f"[{badge}] {inv.invoice_id} ({email_label}): {inv.total.amount:.2f} {inv.total.currency}"


if __name__ == "__main__":
    m1 = Money(Decimal("19.99"))
    m2 = Money(Decimal("19.99"))
    assert m1 == m2
    inv = Invoice("INV-101", m1.add(Money(Decimal("5.01"))), OrderStatus.PAID, None)
    print(format_receipt(inv))
```

### C# (`12 / .NET 8+`)

```csharp
using System;

public enum OrderStatus { Pending, Paid, Refunded }

public sealed record Money
{
    public decimal Amount { get; }
    public string Currency { get; }

    public Money(decimal amount, string currency = "USD")
    {
        if (amount < 0)
            throw new ArgumentOutOfRangeException(nameof(amount), "Amount cannot be negative.");
        if (string.IsNullOrWhiteSpace(currency) || currency.Length != 3)
            throw new ArgumentException("Currency must be a 3-letter ISO-4217 code.", nameof(currency));

        Amount = amount;
        Currency = currency.ToUpperInvariant();
    }

    public Money Add(Money other) =>
        Currency == other.Currency
            ? new Money(Amount + other.Amount, Currency)
            : throw new InvalidOperationException($"Currency mismatch: {Currency} vs {other.Currency}");
}

public sealed record Invoice(
    string InvoiceId,
    Money Total,
    OrderStatus Status,
    string? CustomerEmail = null);

public static class ReceiptFormatter
{
    public static string Format(Invoice inv)
    {
        ArgumentNullException.ThrowIfNull(inv);

        string emailLabel = inv.CustomerEmail is not null
            ? inv.CustomerEmail.Trim().ToLowerInvariant()
            : "guest";

        string badge = inv.Status switch
        {
            OrderStatus.Paid => "PAID",
            OrderStatus.Refunded => "REFUNDED",
            OrderStatus.Pending => "ACTION_REQUIRED",
            _ => throw new ArgumentOutOfRangeException(nameof(inv.Status))
        };

        return $"[{badge}] {inv.InvoiceId} ({emailLabel}): {inv.Total.Amount:F2} {inv.Total.Currency}";
    }

    public static string ClassifyTier(Money total) => total.Amount switch
    {
        < 10m => "Micro",
        < 100m => "Standard",
        _ => "HighValue"
    };
}
```

---

## Production Anti-Patterns & Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Using `class` for Value Objects** | `m1 == m2` compares memory references, breaking dictionary keys and tests | Use `sealed record` (or `readonly record struct` for hot-path small values) |
| **Using `double` for money** | `0.1 + 0.2 == 0.30000000000000004` causes penny drift in ledgers | Always use `decimal` (`19.99m`) or integer minor units (`long cents`) |
| **Silencing NRTs with `!` everywhere** | `req.Email!` bypasses compiler checks and throws `NullReferenceException` | Handle `null` explicitly with `is not null`, `?.`, `??`, or `ArgumentNullException.ThrowIfNull` |
| **Mutable `set;` on domain records** | Callers mutate `Amount` after validation, corrupting invariants | Use `init;` or constructor-only `get;` properties on `sealed record` |

---

## Exercises & Interview Follow-Ups

1. **Easy — `record` vs `record struct`:**
   When should you use `sealed record` (reference type) vs `readonly record struct` (value type) in C#?
   <details><summary>Show Solution</summary>
   Use `sealed record` by default for domain Value Objects (`Money`, `Address`, `OrderId`)—it avoids large stack copies and supports inheritance if ever needed. Use `readonly record struct` only for tiny, high-frequency objects ($\le 16$ bytes, e.g., `Point2D`, `Timestamp`) in hot loops to eliminate heap allocations and GC pressure.
   </details>

2. **Medium — Non-Destructive Mutation (`with`):**
   If `Money` uses positional parameters `public sealed record Money(decimal Amount, string Currency)` with constructor validation, what happens if someone writes `var invalid = m1 with { Amount = -5m };`? How do you prevent that?
   <details><summary>Show Solution</summary>
   A `with` expression clones the record via a compiler-generated copy constructor and then runs property `init` setters—bypassing the primary constructor! To enforce invariants even on `with`, either omit `init;` setters (as shown in `Money` above, using `get;` only) or validate inside the `init` accessor.
   </details>

3. **Hard / Architecture — Primary Constructors & Nullability in `.NET 8`:**
   Why should `.csproj` include `<Nullable>enable</Nullable>` and `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` in production microservices?
   <details><summary>Show Solution</summary>
   Without `TreatWarningsAsErrors`, `CS8602` (possible null dereference) is only a compiler warning that developers ignore in CI. Promoting NRT warnings to build errors turns null-safety into a hard compile-time contract across every service boundary.
   </details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers. The lecture code is C#, but the judged problems run in Python: each statement says it is the Python version of the idea.

- **[C# Record in Python: An Immutable Money Value Object](/practice/code/csharp40-record-money/):** the Python version of a sealed record: frozen, equal by value, with a `with`-style copy.
- **[C# Nullable in Python: ?. and ?? and a Required-Value Guard](/practice/code/csharp40-null-safe-access/):** the Python version of null-conditional access, null-coalescing and a required check.
- **[C# decimal in Python: Exact Prices and Midpoint Rounding](/practice/code/csharp40-decimal-money/):** the Python version of decimal arithmetic and the two midpoint rounding rules.

More practice on the same ideas:

- **[Money as a Value Object](/practice/code/lld-money-value-object/):** a Money class with its own rules.
- **[Equality: An Immutable Coordinate](/practice/code/equality-immutable-coordinate/):** equality and immutability on a small value.
- **[Email Value Object](/practice/code/email-value-object/):** a value object that is valid from the moment it exists.

For more practice, take the full quiz set [OOP interview: value vs reference equality and immutability](/practice/quiz/lld-oop-equality-immutability/) (16 questions).

## What you'd say in two minutes

> "A record is a class with value equality, a matching hash and a copy-with-changes expression, so I use a sealed record for value objects like Money. A plain class compares by reference, which breaks dictionary keys and idempotency checks. For money I use decimal or integer cents, never double, and I know Math.Round rounds a midpoint to even by default. I turn on nullable reference types so a possible null dereference is a compiler warning, and I use ?. and ?? for the null cases. In Python the same ideas are a frozen dataclass, Decimal and T | None."

## One-page cheat sheet

```text
record            value equality, hash, with, ToString; reference type
readonly record struct   same, but a value type (tiny values only)
a with { X = 1 }  copy + change (the constructor does NOT run, so its checks are skipped)
decimal / long cents     money;  double 0.1+0.2 != 0.3
Math.Round(2.5m)  = 2 (to even)   AwayFromZero = 3
<Nullable>enable</Nullable>   string = never null, string? = maybe null
?.  null-conditional     ??  null-coalescing     is not null  test
Python:  @dataclass(frozen=True)   Decimal   T | None
```

---

## Check yourself

> [!cheatsheet] C# Syntax, Types, `record`s & Nullability — Master Cheat Sheet
> ### 1. Records, Money & Null Safety
> - **`sealed record` vs `class`:** Records compare by **value** (fields), generate `GetHashCode()` and `ToString()`, and support non-destructive `with` copies (`a with { Cents = 999 }`). Plain classes compare by reference.
> - **`with` & Invariants:** `a with { ... }` uses a copy constructor + `init` setters, bypassing the primary constructor—use `get`-only properties or validate inside `init` if invariants must hold.
> - **`decimal` for Money:** `0.1m + 0.2m == 0.3m` is exact; `double` is binary floating-point (`0.1 + 0.2 != 0.3`). Note `Math.Round(2.5m)` defaults to banker's rounding (`ToEven` = `2`); pass `MidpointRounding.AwayFromZero` for `3`.
> - **Nullable Reference Types:** With `<Nullable>enable</Nullable>`, `string` is non-null and `string?` may be `null`; use `?.` (null-conditional) and `??` (null-coalescing).
>
> ### 2. Design & Interview Checklist
> - [ ] Use `sealed record` for domain value objects (`Money`, `OrderId`); reserve `readonly record struct` for tiny ($\le 16$-byte) hot-path values
> - [ ] Enable `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` so `CS8602` null warnings fail the build
> - [ ] Map C# to Python: `sealed record` $\leftrightarrow$ `@dataclass(frozen=True)`, `decimal` $\leftrightarrow$ `Decimal`, `string?` $\leftrightarrow$ `str | None`

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question C# Syntax, Types & Records Quiz](/practice/quiz/lld-sys-40-01-csharp-syntax-records/).

<details>
<summary><strong>1. What is the difference between <code>==</code> on a C# <code>record</code> versus a plain <code>class</code>?</strong></summary>

A <code>record</code> compares by <strong>value</strong> (all fields equal) and generates a matching <code>GetHashCode()</code>, whereas a plain <code>class</code> compares by <strong>reference</strong> (whether both variables point to the same heap object).
</details>

<details>
<summary><strong>2. What subtle validation trap exists when using <code>with</code> expressions on a positional <code>record</code>?</strong></summary>

A <code>with</code> expression clones the record via a compiler-generated copy constructor and invokes <code>init</code> property setters, bypassing constructor body validation. Validate inside <code>init</code> accessors or omit <code>init</code> setters to protect invariants.
</details>

<details>
<summary><strong>3. Why must financial amounts use <code>decimal</code> (or <code>long</code> cents) instead of <code>double</code>?</strong></summary>

<code>double</code> is base-2 floating-point where <code>0.1 + 0.2 != 0.3</code>. <code>decimal</code> is base-10, so <code>0.1m + 0.2m == 0.3m</code> is exact.
</details>

<details>
<summary><strong>4. What does <code>Math.Round(2.5m)</code> return by default in C#?</strong></summary>

<code>2</code>, because C# defaults to <code>MidpointRounding.ToEven</code> (banker's rounding). To get <code>3</code>, pass <code>MidpointRounding.AwayFromZero</code>.
</details>

<details>
<summary><strong>5. What does <code>email?.Length ?? -1</code> evaluate to when <code>email</code> is <code>null</code>?</strong></summary>

<code>?.</code> short-circuits to <code>null</code> without throwing a <code>NullReferenceException</code>, and <code>??</code> supplies the fallback value <code>-1</code>.
</details>

<details>
<summary><strong>6. What are the Python equivalents of C#'s <code>sealed record</code>, <code>decimal</code>, and <code>string?</code>?</strong></summary>

<code>@dataclass(frozen=True)</code>, <code>decimal.Decimal</code>, and <code>str | None</code>.
</details>

---

## Summary

- **Value objects with `record`:** `sealed record` gives value equality, hashing, and `with` copying; protect invariants in `init` accessors or `get`-only properties.
- **Exact money math:** Store money in `decimal` or integer `long` cents, and specify `MidpointRounding` explicitly when rounding.
- **Compile-time null safety:** Enable `<Nullable>enable</Nullable>` (and warnings-as-errors) and handle `T?` cleanly with `?.` and `??`.
- **Direct Python mapping:** Frozen dataclasses, `Decimal`, and `T | None` express the exact same design guarantees in Python.

> [!check]
> - I can write a `sealed record` and say how it differs from a plain class
> - I can copy a record with `with` without changing the original
> - I can choose `decimal` or integer cents for money, never `double`
> - I can read and write nullable types (`string?`) with the `?.` and `??` operators
> - I can map each idea to its Python counterpart (`dataclass(frozen=True)`, `Decimal`, `T | None`)

## Go deeper on the site

- [40.2 · Collections, LINQ & Generics](../02-collections-linq-and-generics/README.md): the next lecture
- [Track 40 overview](../README.md)

## Further reading

- [Microsoft Learn: records (C# reference)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/record)
- [Microsoft Learn: nullable reference types](https://learn.microsoft.com/en-us/dotnet/csharp/nullable-references)
- [Microsoft Learn: floating-point types and `decimal`](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/floating-point-numeric-types)
- [Python docs: the `decimal` module](https://docs.python.org/3/library/decimal.html)

## Next

**[40.2 · Collections, LINQ & Generics](../02-collections-linq-and-generics/README.md)**: lazy LINQ queries, grouping, and generic collections.
