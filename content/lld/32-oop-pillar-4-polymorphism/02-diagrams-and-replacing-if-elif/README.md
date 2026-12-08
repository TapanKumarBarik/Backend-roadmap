> **Track:** [32 · OOP Pillar 4: Polymorphism](../README.md) · **Part 2 of 4**

# 32.2 · Visual Diagrams & Replacing if/elif Ladders

## 5. Visual diagrams

### 5.1 The class model

`Animal` is a normal parent. `Duck` is not an `Animal`, but it fulfils the same `ISpeaker` contract. The `Farm` only knows the contract.

**Hierarchy (`ISpeaker` and `Animal`):**

```mermaid
classDiagram
  direction TB
  class ISpeaker {
    <<interface>>
    +speak() string
  }
  class Animal {
    +speak() string
  }
  class Dog {
    +speak() string
  }
  class Cat {
    +speak() string
  }
  ISpeaker <|.. Animal : realizes
  Animal <|-- Dog : overrides speak
  Animal <|-- Cat : overrides speak
```

**Unrelated Implementer (`Duck`) & Caller (`Farm`):**

```mermaid
classDiagram
  direction TB
  class Farm {
    -ISpeaker[] residents
    +chorus() string
  }
  class ISpeaker {
    <<interface>>
    +speak() string
  }
  class Duck {
    +speak() string
  }
  Farm o-- "0..*" ISpeaker : holds
  ISpeaker <|.. Duck : realizes
```

### 5.2 One dynamic dispatch call

The variable says `ISpeaker`, but the object is a `Dog`. The call goes through the object's own table.

```mermaid
sequenceDiagram
  participant M as Main
  participant O as Dog (as ISpeaker)
  participant T as Dog method table
  M->>O: s.speak()
  Note over M,O: compiler only knows ISpeaker
  O->>T: lookup speak (slot 0)
  T-->>O: address of Dog.speak
  O-->>M: "Woof"
```

---

## 6. Replacing an `if/elif` ladder

This is the refactor interviewers love. Start with the ladder:

```python
def price_before(kind, amount):
    if kind == "regular":
        return amount
    elif kind == "student":
        return amount * 0.9
    elif kind == "vip":
        return amount * 0.8
    else:
        raise ValueError(kind)
```

**What is wrong?** To add `"black_friday"` you must open this function and edit it. Every edit risks breaking the working branches, and the same ladder usually gets copied into reports, emails and invoices. The new feature touches many places.

### The refactor: one class per branch

````carousel
```python
from abc import ABC, abstractmethod


class Discount(ABC):
    @abstractmethod
    def apply(self, amount: float) -> float: ...


class NoDiscount(Discount):
    def apply(self, amount):
        return amount


class Student(Discount):
    def apply(self, amount):
        return amount * 0.9


class Vip(Discount):
    def apply(self, amount):
        return amount * 0.8


def checkout(amount: float, discount: Discount) -> float:
    return discount.apply(amount)


for d in (NoDiscount(), Student(), Vip()):
    print(type(d).__name__, f"{checkout(200.0, d):.2f}")


# NEW RULE: a new class, and nothing above is edited
class BlackFriday(Discount):
    def apply(self, amount):
        return max(amount - 50, 0)


print(f"{checkout(200.0, BlackFriday()):.2f}")
```

<!-- slide -->

```csharp
using System;

public interface IDiscount { decimal Apply(decimal amount); }

public class NoDiscount : IDiscount { public decimal Apply(decimal a) => a; }
public class Student : IDiscount { public decimal Apply(decimal a) => a * 0.9m; }
public class Vip : IDiscount { public decimal Apply(decimal a) => a * 0.8m; }

// Added later, in a new file. Checkout is untouched.
public class BlackFriday : IDiscount
{
    public decimal Apply(decimal a) => Math.Max(a - 50m, 0m);
}

public static class Checkout
{
    public static decimal Total(decimal amount, IDiscount d) => d.Apply(amount);
}

public class Program
{
    public static void Main()
    {
        foreach (IDiscount d in new IDiscount[] { new NoDiscount(), new Student(), new Vip() })
            Console.WriteLine($"{d.GetType().Name} {Checkout.Total(200m, d):F2}");

        Console.WriteLine($"{Checkout.Total(200m, new BlackFriday()):F2}");
    }
}
```
````

**Output (both languages):**

```text
NoDiscount 200.00
Student 180.00
Vip 160.00
150.00
```

The ladder was **replaced by the object's type**. The decision still happens, but it happens once (when you pick which `Discount` to create) instead of everywhere.

### Open/closed principle

> Software should be **open for extension** and **closed for modification**.

Adding `BlackFriday` was an *extension*: new code in a new class. Nothing already tested was *modified*. A ladder fails this principle, because every new case reopens old code.

### Strategy pattern: polymorphism in disguise

The **strategy pattern** is exactly what you just built: a family of interchangeable algorithms (`Discount`) behind one interface, with the caller holding one and not caring which. The only twist is that it is sometimes drawn as a named pattern with a context object (`Order` holds a `Shipping` strategy). In Python a strategy can even be a plain function, since functions are objects with a call shape:

```python
def sort_by(items, key_fn):
    return sorted(items, key=key_fn)

print(sort_by(["pear", "fig", "banana"], len))
print(sort_by(["pear", "fig", "banana"], lambda s: s[-1]))
```

Output:

```text
['fig', 'pear', 'banana']
['banana', 'fig', 'pear']
```

> [!NOTE]
> Where does the ladder go? Somewhere must still choose *which* class to create ("the user clicked VIP"). Keep that in **one** place: a factory function or a dictionary such as `{"vip": Vip(), "student": Student()}`. A single lookup at the edge of your program is fine. A type check in the middle of your logic is the smell.

### Worked walkthrough: shipping costs

**Requirement:** orders ship by Standard, Express or Pickup. Later, the business asks for Overnight. Show that adding Overnight edits no existing class.

```python
from abc import ABC, abstractmethod


class Shipping(ABC):
    @abstractmethod
    def cost(self, weight_kg: float) -> float: ...


class Standard(Shipping):
    def cost(self, weight_kg):
        return 5.0 + 1.0 * weight_kg


class Express(Shipping):
    def cost(self, weight_kg):
        return 12.0 + 2.5 * weight_kg


class Pickup(Shipping):
    def cost(self, weight_kg):
        return 0.0


class Order:
    def __init__(self, weight_kg, shipping: Shipping):
        self.weight_kg = weight_kg
        self.shipping = shipping

    def shipping_cost(self):
        return self.shipping.cost(self.weight_kg)


for s in (Standard(), Express(), Pickup()):
    print(type(s).__name__, Order(2.0, s).shipping_cost())


class Overnight(Shipping):   # added later; nothing above is edited
    def cost(self, weight_kg):
        return 30.0 + 3.0 * weight_kg


print(Order(2.0, Overnight()).shipping_cost())
```

```text
Standard 7.0
Express 17.0
Pickup 0.0
36.0
```

Walk through it step by step:

1. `Order` depends on `Shipping`, the abstraction. It never imports `Standard` or `Express`.
2. `Order.shipping_cost()` calls `self.shipping.cost(...)`. At that moment Python looks at the real object and runs its `cost`.
3. `Overnight` arrives. It inherits `Shipping`, fills in `cost`, and the old code never learns it exists.
4. `Shipping()` itself cannot be created, because `ABC` plus `@abstractmethod` blocks it. The base class is a contract, not a product.

**Extension point.** Interviewer says "add Black Friday." One new `Discount` subclass, and `checkout` is untouched. The only place that may change is the single spot that maps a name or rule to a class (a dict or factory). Keep that mapping in one place, or the ladder just moves.

---



---

**Next:** [32.3 · Pitfalls, Anti-Patterns & Spoken Answer](../03-pitfalls-and-spoken-answer/README.md)
