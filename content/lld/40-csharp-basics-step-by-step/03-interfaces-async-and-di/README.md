> **Track:** [40 · C# Basics Step-by-Step](../README.md) · **Part 3 of 3**

# 40.3 · Interfaces, `async/await` & Dependency Injection

> **Prerequisites:** [40.2 · Collections, LINQ & Generics](../02-collections-linq-and-generics/README.md)  
> **Reading time:** ~20 minutes

```mermaid
flowchart LR
    SVC["OrderService(IPaymentGateway)"] -->|"await"| GW["IPaymentGateway.ChargeAsync()"]
    GW -.-> STRIPE["StripeGateway"]
```

## Side-by-Side: Async Interfaces

**Python:**
```python
from typing import Protocol

class PaymentGateway(Protocol):
    async def charge(self, cents: int) -> bool: ...
```

**C#:**
```csharp
using System.Threading.Tasks;

public interface IPaymentGateway
{
    Task<bool> ChargeAsync(int cents);
}

public sealed class CheckoutService
{
    private readonly IPaymentGateway _gw;
    public CheckoutService(IPaymentGateway gw) => _gw = gw;
    public Task<bool> PayAsync(int cents) => _gw.ChargeAsync(cents);
}
```

- Prefer `interface` + constructor injection in C# just like `Protocol` / `ABC` + constructor injection in Python.

---

**Back to track:** [40 · C# Basics Step-by-Step](../README.md)
