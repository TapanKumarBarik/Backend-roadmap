> **Track:** [40 · C# Basics Step-by-Step](../README.md) · **Part 1 of 3**

# 40.1 · Syntax, Types, `record`s & Nullability

> **Prerequisites:** [28 · Python Basics Step-by-Step](../../28-python-basics-step-by-step/README.md)  
> **Reading time:** ~20 minutes

```mermaid
flowchart LR
    PY["Python @dataclass(frozen=True)"] --> CS["C# sealed record"]
    PY2["Python str | None"] --> CS2["C# string? (Nullable Reference Type)"]
```

## Side-by-Side: Value Objects & Null Safety

**Python:**
```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Money:
    amount: int
    currency: str = "USD"
```

**C#:**
```csharp
public sealed record Money(int Amount, string Currency = "USD");

public static class Demo
{
    public static string Format(Money? m) => m is null ? "N/A" : $"{m.Amount} {m.Currency}";
}
```

- `record` gives you value equality (`==`), `ToString()`, and immutability (`init`-only properties) in one line.
- `Money?` explicitly opts into nullability so the compiler warns if you forget a null check.

---

**Next:** [40.2 · Collections, LINQ & Generics](../02-collections-linq-and-generics/README.md)
