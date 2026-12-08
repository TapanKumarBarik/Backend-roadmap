> **Track:** [40 · C# Basics Step-by-Step](../README.md) · **Part 1 of 3**

# 40.1 · Syntax, Types, `record`s & Nullability

> **Prerequisites:** [28 · Python Basics Step-by-Step](../../28-python-basics-step-by-step/README.md)  
> **Reading time:** ~25 minutes

> [!TIP]
> **Golden Rule:** Use **`sealed record`** for immutable domain Value Objects (just like Python `@dataclass(frozen=True)`), and enable **`<Nullable>enable</Nullable>`** so the C# compiler catches `NullReferenceException` risks at build time.

---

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

---

**Next:** [40.2 · Collections, LINQ & Generics](../02-collections-linq-and-generics/README.md)
