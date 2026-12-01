> **Track:** [40 · C# Basics Step-by-Step](../README.md) · **Part 2 of 3**

# 40.2 · Collections, LINQ & Generics

> **Prerequisites:** [40.1 · Syntax, Types & Records](../01-syntax-types-and-records/README.md)  
> **Reading time:** ~20 minutes

```mermaid
flowchart LR
    PY["Python List Comprehension + sum()"] --> CS["C# LINQ: .Where().Select().Sum()"]
```

## Side-by-Side: Filtering & Mapping

**Python:**
```python
totals = [o.amount for o in orders if o.paid]
```

**C#:**
```csharp
using System.Collections.Generic;
using System.Linq;

public sealed record Order(int Amount, bool Paid);

public static class LinqDemo
{
    public static int PaidTotal(IEnumerable<Order> orders) =>
        orders.Where(o => o.Paid).Select(o => o.Amount).Sum();
}
```

- `List<T>` $\leftrightarrow$ Python `list`; `Dictionary<K, V>` $\leftrightarrow$ `dict`; `HashSet<T>` $\leftrightarrow$ `set`.
- Expose `IReadOnlyList<T>` / `IReadOnlyDictionary<K, V>` on public getters to enforce encapsulation!

---

**Next:** [40.3 · Interfaces, `async/await` & DI](../03-interfaces-async-and-di/README.md)
