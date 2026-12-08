> **Track:** [40 · C# Basics Step-by-Step](../README.md) · **Part 2 of 3**

# 40.2 · Collections, LINQ & Generics

> **Prerequisites:** [40.1 · Syntax, Types & Records](../01-syntax-types-and-records/README.md)  
> **Reading time:** ~25 minutes

> [!TIP]
> **Golden Rule:** Expose **`IReadOnlyList<T>`** / **`IReadOnlyDictionary<K, V>`** on public domain properties (never raw `List<T>`), and remember that **LINQ queries are lazy** (`IEnumerable<T>`)—materialize once with `.ToList()` before iterating multiple times.

---

## Why Naive Collections & LINQ Break in Production

### The "Multiple Enumeration & Exposed List" Incident

An e-commerce order-fulfillment service in .NET suffered **duplicate database queries and corrupted cart invariants**:

1. **Multiple Enumeration of `IEnumerable<T>`:** A service method returned `orders.Where(o => FetchEligibilityFromDb(o))` as `IEnumerable<Order>`. The caller checked `if (eligible.Any())` and then iterated `foreach (var o in eligible)`—executing the entire database-backed filter **twice** for every request! Even worse, when `eligible` wrapped a non-deterministic generator, `.Count()` and `foreach` saw different items.
2. **Broken Encapsulation:** `Order.Items` was exposed as `public List<OrderItem> Items { get; }`. A downstream controller called `order.Items.Clear()` directly, bypassing `Order.RecalculateTotal()` and shipping `$0.00` orders.
3. **O(N) Lookup Inside Loops:** A developer wrote `users.FirstOrDefault(u => u.Id == order.UserId)` inside a `foreach (var order in orders)` loop—turning an $O(N)$ batch job into an $O(N^2)$ CPU spike when orders hit 50,000 rows.
4. **The Verified Fix:**
   - Store a private `readonly List<OrderItem> _items = new();` and expose `public IReadOnlyList<OrderItem> Items => _items.AsReadOnly();`.
   - Materialize deferred LINQ queries once with `.ToList()` or `.ToArray()` before branching (`Any()` + `foreach`).
   - Pre-index lookups with `.ToDictionary(u => u.Id)` for $O(1)$ joins.

| Concept | Python (`3.12+`) | C# (`12 / .NET 8+`) | Key Difference |
| :--- | :--- | :--- | :--- |
| **Dynamic Array** | `list[T]` | `List<T>` | Contiguous `T[]` backing array |
| **Read-Only View** | `tuple[T, ...]` / `Sequence[T]` | `IReadOnlyList<T>` | Prevents `.Add()` / `.Clear()` by callers |
| **Hash Map** | `dict[K, V]` | `Dictionary<TKey, TValue>` | `TryGetValue` avoids double lookup |
| **Hash Set** | `set[T]` | `HashSet<T>` | $O(1)$ membership (`Add` returns `bool`) |
| **Lazy Pipeline** | Generator `(x for x in ...)` | `IEnumerable<T>` + LINQ | Re-executes on every `foreach` unless `.ToList()` |
| **Generics** | `TypeVar("T")` / `def f[T](...)` | `class Repo<T> where T : notnull` | Reified at runtime in .NET (zero boxing!) |

---

## First-Principles Mental Model: Deferred Execution & Reified Generics

In Python, list comprehensions `[x * 2 for x in items]` are **eager** (they allocate a list immediately), while generator expressions `(x * 2 for x in items)` are **single-use lazy iterators**. In C#, **LINQ** (`Where`, `Select`, `OrderBy`) returns `IEnumerable<T>`, which is a **re-executable lazy recipe**: every `foreach`, `.Count()`, or `.Any()` restarts the pipeline from the beginning!

Meanwhile, .NET generics are **reified**: `List<int>` stores raw 32-bit integers contiguously in memory, whereas Java erases generics to `Object` and Python stores arrays of `PyObject*` pointers.

**Step 1: Lazy Deferred Execution**

```mermaid
flowchart TD
    SRC["List<Order> (In-Memory)"] -->|"Where(o => o.Paid)"| DEFER["IEnumerable<Order> (Lazy Recipe)"]
    DEFER -->|"First foreach"| RUN1["Executes Predicate"]
    DEFER -->|"Second .Count()"| RUN2["Re-Executes Predicate!"]

    style SRC fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style DEFER fill:#78350f,stroke:#fbbf24,color:#f8fafc
    style RUN2 fill:#7f1d1d,stroke:#f87171,color:#f8fafc
```

**Step 2: Materialized Cache (`.ToList()`)**

```mermaid
flowchart TD
    DEFER["IEnumerable<Order> (Lazy Recipe)"] -->|".ToList()"| MAT["Materialized List<Order> (Cached)"]
    MAT -->|"Any() + foreach"| SAFE["Iterates Cached Memory O(1) setup"]

    style DEFER fill:#78350f,stroke:#fbbf24,color:#f8fafc
    style MAT fill:#065f46,stroke:#34d399,color:#f8fafc
    style SAFE fill:#14532d,stroke:#4ade80,color:#f8fafc
```

```mermaid
sequenceDiagram
    autonumber
    participant Caller
    participant Cart as Cart (Aggregate)
    participant Backing as _lines (private List)

    Caller->>Cart: cart.Lines (IReadOnlyList)
    Cart-->>Caller: _lines.AsReadOnly() wrapper
    Note over Caller: Even casting to IList throws NotSupportedException!
    Caller->>Cart: cart.AddLine(sku, priceCents)
    Cart->>Backing: _lines.Add(item)
    Cart->>Cart: PaidTotalCents += priceCents (Invariant preserved)
```

---

## Side-by-Side Production Code (Python & C#)

### Python (`3.12+`)

```python
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Generic, Sequence, TypeVar

K = TypeVar("K")
V = TypeVar("V")


@dataclass(frozen=True)
class OrderLine:
    sku: str
    amount_cents: int
    paid: bool


class Repository(Generic[K, V]):
    def __init__(self) -> None:
        self._store: dict[K, V] = {}

    def save(self, key: K, entity: V) -> None:
        self._store[key] = entity

    def get(self, key: K) -> V | None:
        return self._store.get(key)

    def all(self) -> tuple[V, ...]:
        return tuple(self._store.values())


class Cart:
    def __init__(self) -> None:
        self._lines: list[OrderLine] = []
        self._paid_total_cents: int = 0

    @property
    def lines(self) -> tuple[OrderLine, ...]:
        return tuple(self._lines)

    @property
    def paid_total_cents(self) -> int:
        return self._paid_total_cents

    def add_line(self, line: OrderLine) -> None:
        self._lines.append(line)
        if line.paid:
            self._paid_total_cents += line.amount_cents

    def summarize_paid_by_sku(self) -> dict[str, int]:
        totals: dict[str, int] = defaultdict(int)
        for line in self._lines:
            if line.paid:
                totals[line.sku] += line.amount_cents
        return dict(totals)


def top_paid_skus(lines: Sequence[OrderLine], limit: int = 3) -> list[str]:
    totals: dict[str, int] = defaultdict(int)
    for line in lines:
        if line.paid:
            totals[line.sku] += line.amount_cents
    return [sku for sku, _ in sorted(totals.items(), key=lambda kv: kv[1], reverse=True)[:limit]]


if __name__ == "__main__":
    cart = Cart()
    cart.add_line(OrderLine("BOOK-1", 1500, True))
    cart.add_line(OrderLine("BOOK-1", 2000, True))
    cart.add_line(OrderLine("PEN-9", 300, False))
    assert cart.paid_total_cents == 3500
    print("Summary:", cart.summarize_paid_by_sku(), "Top:", top_paid_skus(cart.lines))
```

### C# (`12 / .NET 8+`)

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public sealed record OrderLine(string Sku, int AmountCents, bool Paid);

public sealed class Repository<TKey, TValue> where TKey : notnull
{
    private readonly Dictionary<TKey, TValue> _store = new();

    public void Save(TKey key, TValue entity) => _store[key] = entity;

    public TValue? GetOrDefault(TKey key) =>
        _store.TryGetValue(key, out var val) ? val : default;

    public IReadOnlyList<TValue> All() => _store.Values.ToList();
}

public sealed class Cart
{
    private readonly List<OrderLine> _lines = new();
    public IReadOnlyList<OrderLine> Lines => _lines.AsReadOnly();
    public int PaidTotalCents { get; private set; }

    public void AddLine(OrderLine line)
    {
        ArgumentNullException.ThrowIfNull(line);
        _lines.Add(line);
        if (line.Paid) PaidTotalCents += line.AmountCents;
    }

    public IReadOnlyDictionary<string, int> SummarizePaidBySku() =>
        _lines
            .Where(l => l.Paid)
            .GroupBy(l => l.Sku)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.AmountCents));

    public IReadOnlyList<string> TopPaidSkus(int limit = 3) =>
        _lines
            .Where(l => l.Paid)
            .GroupBy(l => l.Sku)
            .OrderByDescending(g => g.Sum(x => x.AmountCents))
            .Take(limit)
            .Select(g => g.Key)
            .ToList();
}
```

---

## Production Anti-Patterns & Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Exposing `public List<T> Items`** | Callers mutate collection directly, bypassing domain invariants | Store `private readonly List<T> _items` and expose `_items.AsReadOnly()` |
| **Multiple enumeration of `IEnumerable<T>`** | Duplicate DB/HTTP calls or inconsistent `.Count()` vs `foreach` | Materialize once with `.ToList()` or accept `IReadOnlyCollection<T>` |
| **`dict[key]` without checking existence** | Throws `KeyNotFoundException` in production | Use `_dict.TryGetValue(key, out var val)` or `GetValueOrDefault` |
| **`.Count() > 0` on `IEnumerable<T>`** | Iterates the entire sequence instead of stopping at element 1 | Use `.Any()` for `IEnumerable<T>` or `.Count > 0` on `IReadOnlyCollection<T>` |

---

## Exercises & Interview Follow-Ups

1. **Easy — `TryGetValue` vs `ContainsKey`:**
   Why is `if (dict.TryGetValue(k, out var v))` preferred over `if (dict.ContainsKey(k)) return dict[k];`?
   <details><summary>Show Solution</summary>
   `ContainsKey` followed by `dict[k]` hashes the key and probes the hash table **twice**. `TryGetValue` performs a single hash lookup and returns both the boolean presence flag and the value.
   </details>

2. **Medium — `IReadOnlyList<T>` Casting Bypass:**
   If `public IReadOnlyList<OrderLine> Lines => _lines;` returns the raw `_lines` reference, can a malicious caller cast `(List<OrderLine>)cart.Lines` and call `.Clear()`? How do you prevent it?
   <details><summary>Show Solution</summary>
   Yes! Returning `_lines.AsReadOnly()` wraps `_lines` in a `ReadOnlyCollection<T>` that throws `NotSupportedException` on any mutation attempt even if cast to `IList<T>`.
   </details>

3. **Hard / Architecture — Reified Generics (.NET) vs Type Erasure (Java/Python):**
   Why does `List<int>` in C# have drastically lower memory overhead and GC pressure than `List<Integer>` in Java or `list[int]` in Python?
   <details><summary>Show Solution</summary>
   .NET generics are **reified** by the JIT compiler: `List<int>` allocates a contiguous `int[]` of raw 32-bit integers with zero boxing and zero per-element heap headers. Java erases generics to `Object` (requiring boxed `Integer` objects on the heap), and Python `list[int]` stores an array of pointers to heap-allocated `PyObject` structs.
   </details>

---

**Next:** [40.3 · Interfaces, `async/await` & DI](../03-interfaces-async-and-di/README.md)
