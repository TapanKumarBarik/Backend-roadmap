> **Track:** [40 · C# Basics Step-by-Step](../README.md) · **Part 2 of 3**

# 40.2 · Collections, LINQ & Generics

<!-- hero: lld -->
**Low-Level Design · Lecture 40.2 · 25 minutes** · Prerequisites: [40.1 · Syntax, Types & Records](../01-syntax-types-and-records/README.md).

> [!sixty]
> 1. A LINQ query (`Where`, `Select`, `OrderBy`) is a **lazy recipe**: nothing runs until you enumerate it with `foreach`, `ToList()` or `Count()`.
> 2. Each enumeration runs the recipe **again** on the data as it is now; `ToList()` takes one snapshot.
> 3. `GroupBy` gathers every item with the same key, wherever they are; Python's `itertools.groupby` only joins neighbours, so sort first.
> 4. Generics are checked by the compiler: a `List<int>` cannot hold a string, and nothing is boxed.
> 5. Expose `IReadOnlyList<T>` from a class, not `List<T>`, so callers cannot change your list from outside.

> [!TIP]
> **Study pack** · [Related C# interview cases · PDF](/notes/lld-study-pack/csharp-language-and-runtime.pdf)

## Roadmap

LINQ is the part of C# that Python developers misjudge most, because a LINQ query looks like a list but is a **recipe** that runs again every time you enumerate it. This lecture covers deferred execution, `GroupBy`, generic collections and read-only views. **The judged problems run in Python**: each is the Python version of one of these ideas.

After this lecture you will be able to:

- say that a LINQ query is lazy and runs again on every enumeration
- use `ToList()` once when you need a snapshot
- write a GroupBy, Sum and OrderByDescending query, and avoid the `itertools.groupby` trap in Python
- explain why a generic `List<T>` is checked at compile time
- expose `IReadOnlyList<T>` instead of a mutable list

> [!key] **A LINQ query is a recipe, not a result.** Nothing runs until you enumerate it, every enumeration runs it again, and `ToList()` takes a snapshot.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the C# puzzle below with `dotnet run file.cs`, then change the order of the `nums.Add(...)` calls and predict the output before you run it.

## A puzzle: a query that runs three times

A query filters a list, then the list grows and the query is used twice, and the same orders are grouped and ranked. What does the program print, and when does the filter actually run?

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public static class Program
{
    public static void Main()
    {
        var nums = new List<int> { 1, 2, 3 };
        var query = nums.Where(n => { Console.WriteLine($"test {n}"); return n > 1; });
        Console.WriteLine("query built");
        nums.Add(4);
        var snapshot = query.ToList();
        Console.WriteLine(string.Join(",", snapshot));
        nums.Add(5);
        Console.WriteLine(snapshot.Count);
        Console.WriteLine(query.Count());

        var orders = new[] { ("bo", 500), ("al", 300), ("bo", 100), ("al", 300) };
        var rows = orders.GroupBy(o => o.Item1)
            .Select(g => (Name: g.Key, Total: g.Sum(o => o.Item2), Count: g.Count()))
            .OrderByDescending(r => r.Total).ThenBy(r => r.Name);
        foreach (var r in rows) Console.WriteLine($"{r.Name} {r.Total} {r.Count}");
    }
}
```

<details>
<summary>Answer</summary>

```text
query built
test 1
test 2
test 3
test 4
2,3,4
3
test 1
test 2
test 3
test 4
test 5
4
al 600 2
bo 600 2
```

Building the query prints only `query built`: the filter has **not** run. `ToList()` runs it, and because `4` was added first the filter sees `1, 2, 3, 4` and the snapshot is `2,3,4`. Adding `5` later does not change the snapshot (`3`), but `query.Count()` runs the whole recipe **again** over `1..5` and prints five `test` lines and `4`. In the second half both customers total `600`, so `ThenBy` puts `al` before `bo`. (Run with .NET 10 using `dotnet run file.cs`.)

</details>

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

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers. The lecture code is C#, but the judged problems run in Python: each statement says it is the Python version of the idea.

- **[LINQ in Python: A Lazy Query Chain](/practice/code/csharp40-lazy-query/):** the Python version of deferred execution with Where, Select, OrderBy and Take.
- **[LINQ in Python: Group, Sum and Order the Customers](/practice/code/csharp40-group-summary/):** the Python version of GroupBy, Sum, Count and OrderByDescending.
- **[C# Generics in Python: A Typed List With a Read-Only View](/practice/code/csharp40-typed-list/):** the Python version of `List<T>` inside a class and `IReadOnlyList<T>` outside it.

More practice on the same ideas:

- **[ISP: Hand a Client Only the Methods It Needs](/practice/code/isp-read-only-view/):** a read-only view of a class.
- **[Sessionize Events](/practice/code/sessionize-events/):** grouping events into runs.
- **[Middleware Pipeline](/practice/code/middleware-pipeline/):** a chain of small steps around a handler.

For more practice, take the full quiz set [LLD: generics, exceptions and value objects](/practice/quiz/lld-generics-exceptions-and-value-objects/) (16 questions).

## What you'd say in two minutes

> "A LINQ query is a lazy recipe: Where and Select build it, and nothing runs until I enumerate it. Every enumeration runs the recipe again on the data as it is at that moment, so if I need a stable result I call ToList once. GroupBy collects all items with the same key anywhere in the input, unlike Python's itertools.groupby, which only joins neighbours. Generic collections are checked at compile time, so a List of int cannot hold a string, and I return IReadOnlyList from a class so callers cannot edit my list."

## One-page cheat sheet

```text
Where / Select / OrderBy / Take   build a recipe (nothing runs)
foreach / ToList() / Count() / First()   run it (again, every time)
ToList()          snapshot; later changes to the source do not show
GroupBy(k).Select(g => (g.Key, g.Sum(..), g.Count())).OrderByDescending(..).ThenBy(..)
Python itertools.groupby: only neighbours, so sorted(..) first
List<T>  checked at compile time, no boxing for value types
return IReadOnlyList<T> / IReadOnlyDictionary<K,V>, never the raw List<T>
```

---

## Check yourself

> [!cheatsheet] C# Collections, LINQ & Generics — Master Cheat Sheet
> ### 1. Deferred Execution, Grouping & Generics
> - **Lazy LINQ:** `Where`, `Select`, and `OrderBy` build a query recipe without executing; `foreach`, `ToList()`, `Count()`, and `First()` trigger execution—and re-running `query` re-evaluates it against current source data.
> - **Snapshots:** Call `.ToList()` once when you need a stable snapshot or want to avoid multiple passes over a sequence.
> - **`GroupBy` vs Python `itertools.groupby`:** C# `GroupBy` groups all matching keys anywhere in the input; Python's `itertools.groupby` only groups adjacent items, so always `sorted(..., key=...)` first.
> - **Reified Generics & Read-Only Views:** `.NET` `List<int>` stores unboxed 32-bit ints in a contiguous array; expose `_items.AsReadOnly()` (`ReadOnlyCollection<T>`) as `IReadOnlyList<T>` so callers cannot cast back to `List<T>` and mutate.
>
> ### 2. Design & Interview Checklist
> - [ ] Materialize with `.ToList()` when enumerating a LINQ query more than once
> - [ ] Use `dict.TryGetValue(key, out var val)` instead of `ContainsKey` + indexer (1 hash probe instead of 2)
> - [ ] Return `_list.AsReadOnly()` rather than raw `_list` behind `IReadOnlyList<T>`
> - [ ] Remember to sort before `itertools.groupby` in Python

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question C# Collections, LINQ & Generics Quiz](/practice/quiz/lld-sys-40-02-csharp-linq-generics/).

<details>
<summary><strong>1. When does a LINQ query like <code>nums.Where(n =&gt; n &gt; 1)</code> actually execute?</strong></summary>

Only when it is <strong>enumerated</strong> (e.g., by <code>foreach</code>, <code>ToList()</code>, <code>Count()</code>, or <code>First()</code>)—not when the query variable is constructed.
</details>

<details>
<summary><strong>2. If you add an item to <code>nums</code> after building <code>var q = nums.Where(...)</code> and then call <code>q.Count()</code>, is the new item included?</strong></summary>

Yes. Because LINQ uses deferred execution, every enumeration runs the query again over the current contents of <code>nums</code> unless you previously materialized a snapshot with <code>ToList()</code>.
</details>

<details>
<summary><strong>3. What is the key difference between C#'s <code>GroupBy</code> and Python's <code>itertools.groupby</code>?</strong></summary>

C#'s <code>GroupBy</code> gathers all elements with the same key regardless of position. Python's <code>itertools.groupby</code> only groups consecutive elements with the same key, so you must sort by the key first.
</details>

<details>
<summary><strong>4. Why is <code>dict.TryGetValue(k, out var v)</code> preferred over <code>ContainsKey(k)</code> followed by <code>dict[k]</code>?</strong></summary>

<code>ContainsKey</code> + <code>dict[k]</code> hashes and probes the dictionary twice; <code>TryGetValue</code> performs a single lookup.
</details>

<details>
<summary><strong>5. If a property returns <code>IReadOnlyList&lt;T&gt;</code> backed directly by <code>_items</code> (a <code>List&lt;T&gt;</code>), how can a caller still mutate it, and how do you prevent that?</strong></summary>

A caller can cast <code>((List&lt;T&gt;)obj.Items).Clear()</code>. Returning <code>_items.AsReadOnly()</code> wraps it in a <code>ReadOnlyCollection&lt;T&gt;</code> that throws <code>NotSupportedException</code> on mutation attempts.
</details>

<details>
<summary><strong>6. Why does <code>List&lt;int&gt;</code> in .NET use less memory than <code>list[int]</code> in Python or <code>List&lt;Integer&gt;</code> in Java?</strong></summary>

.NET generics are <strong>reified</strong>, so <code>List&lt;int&gt;</code> stores raw unboxed 32-bit integers in a contiguous <code>int[]</code> rather than heap-allocated boxed objects/pointers.
</details>

---

## Summary

- **Deferred execution:** LINQ operators build lazy pipelines that re-run on every enumeration; use `ToList()` once for a snapshot.
- **Grouping trap:** C# `GroupBy` is global, while Python `itertools.groupby` is adjacency-based and requires sorting first.
- **Efficient lookups:** Prefer `TryGetValue` over `ContainsKey` + indexer to avoid double hashing.
- **Safe, reified collections:** .NET generics avoid boxing, and returning `_list.AsReadOnly()` protects internal state even against casts.

> [!check]
> - I can say that a LINQ query is lazy and runs again on every enumeration
> - I can use `ToList()` once when you need a snapshot
> - I can write a GroupBy, Sum and OrderByDescending query, and avoid the `itertools.groupby` trap in Python
> - I can explain why a generic `List<T>` is checked at compile time
> - I can expose `IReadOnlyList<T>` instead of a mutable list

## Go deeper on the site

- [40.1 · Syntax, Types, `record`s & Nullability](../01-syntax-types-and-records/README.md): the previous lecture
- [40.3 · Interfaces, `async/await` & Dependency Injection](../03-interfaces-async-and-di/README.md): the next lecture
- [Track 40 overview](../README.md)

## Further reading

- [Microsoft Learn: Language Integrated Query (LINQ)](https://learn.microsoft.com/en-us/dotnet/csharp/linq/)
- [Microsoft Learn: generics in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/generics)
- [Python docs: `itertools` (including `groupby`)](https://docs.python.org/3/library/itertools.html)

## Next

**[40.3 · Interfaces, `async/await` & Dependency Injection](../03-interfaces-async-and-di/README.md)**: interfaces, fakes, dependency injection, async and cancellation.
