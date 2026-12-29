> **Track:** [32 · OOP Pillar 4: Polymorphism](../README.md) · **Part 2 of 4**

# 32.2 · Visual Diagrams & Replacing if/elif Ladders

<!-- hero: lld -->
**Low-Level Design · Lecture 32.2 · 20 minutes** · Prerequisites: [32.1 · Concepts & Side-by-Side Polymorphic Code](../01-polymorphism-concepts-and-code/README.md).

> [!sixty]
> 1. A ladder that switches on a type name must be edited for every new case.
> 2. Replace it with **classes** that each answer the same method, or with a **table** mapping a key to a rule.
> 3. Adding a case is then adding one entry, not changing a branch.
> 4. Always decide what happens for an unknown key; make it a clear error.
> 5. A UML class diagram shows the shared method on the parent and each override in a child.

> [!TIP]
> **Study pack** · [Polymorphism · shared guide · PDF](/notes/lld-study-pack/oop-04-polymorphism.pdf)

## Roadmap

The most common real use of polymorphism is deleting a ladder. If you edit the same `if/elif` every time a new case appears, the case belongs in a **class** or a **table row**. This lecture shows both replacements and the UML picture that goes with them.

After this lecture you will be able to:

- recognise a ladder that switches on a type name
- replace it with classes that share one method
- replace it with a table that maps a key to a rule
- decide what an unknown key should do
- draw the shared method on the parent and the overrides on the children

> [!key] **A new case should be one new entry, not an edit to a branch.** Whether the entry is a class or a table row, an unknown key must fail loudly.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then add a new discount kind by adding one table entry only.

## A puzzle: a discount ladder versus a table

A ladder and a set of classes both price the student rate. A table of rules is then extended with a new entry, and an unknown key is read. What do you see?

```python
def price_ladder(kind, base):
    if kind == "student":
        return base * 0.5
    elif kind == "senior":
        return base * 0.7
    elif kind == "member":
        return base * 0.9
    return base


class Student:
    def price(self, base):
        return base * 0.5


class Senior:
    def price(self, base):
        return base * 0.7


class Regular:
    def price(self, base):
        return base


print(price_ladder("student", 100), Student().price(100))
RULES = {"student": 0.5, "senior": 0.7}
print({k: 100 * v for k, v in RULES.items()})
RULES["member"] = 0.9                               # one new entry, no new branch
print(100 * RULES["member"])
try:
    RULES["vip"]
except KeyError as e:
    print("unknown:", e)
```

<details>
<summary>Answer</summary>

```text
50.0 50.0
{'student': 50.0, 'senior': 70.0}
90.0
unknown: 'vip'
```

Both the ladder and the class give `50.0` for a student. The table holds `{student: 50.0, senior: 70.0}` for a base of 100. Adding `member` is one new entry (`90.0`), with no new `elif`. An unknown key `vip` raises `KeyError` immediately (`unknown: 'vip'`), which is better than silently returning the base price.

</details>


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


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Polymorphism: Replace an isinstance Ladder With a Registry](/practice/code/polymorphism-describer-dispatch-by-type/):** each type brings its handler; the MRO gives the order.
- **[Polymorphism: An Order Whose States Are Objects](/practice/code/polymorphism-order-states-as-objects/):** no status string, no ladder: each state knows its next state.
- **[Polymorphism: Draw the Class Diagram From the Classes](/practice/code/polymorphism-class-diagram-from-classes/):** generate Mermaid from real classes so the picture cannot drift.

More practice on the same ideas:

- **[Discount Strategies via Polymorphism](/practice/code/oop-discount-polymorphism/):** replace a ladder with strategy objects.
- **[SOLID OCP: Extensible Discount Registry](/practice/code/python-solid-strategy-registry/):** a table of rules.
- **[Shapes with Polymorphism](/practice/code/shapes-polymorphism/):** no type checks.
- **[Animal Sounds](/practice/code/oop-animal-sounds/):** dispatch by object.

For more practice, take the full quiz set [OOP pillar 4: diagrams and replacing if/elif](/practice/quiz/oop-polymorphism-replacing-if-elif/) (16 questions).

## What you'd say in two minutes

> "A ladder that switches on a type name must be edited for every new case, and it is easy to forget one. I replace it either with classes that each implement the same method, or with a table that maps a key to a rule. Adding a case is then adding one entry. I always decide what an unknown key does and make it a clear error instead of a silent default. On a diagram the shared method sits on the parent and each override on a child."

## One-page cheat sheet

```text
LADDER      if kind == "a" ... elif kind == "b" ... edit per new case
CLASSES     one class per case, all answer the same method
TABLE       {key: rule}; adding a case = adding an entry
UNKNOWN     raise a clear error, never fall through to a default
DIAGRAM     parent holds the method; each child overrides it
CHOOSE      behaviour + state -> classes; one small rule -> table or function
MERMAID     Parent <|-- Child draws the inheritance arrow
```

## Quiz

1. **What are the two main ways to replace an `if/elif` type ladder?**
   <details><summary>Show Answer</summary>**Polymorphic classes** (one class per case implementing a shared method) or a **dispatch table** (`{key: rule}` mapping keys to functions/values).</details>
2. **When should you pick a dispatch table over polymorphic classes?**
   <details><summary>Show Answer</summary>When each case is a small, stateless rule or formula. Pick **classes** when variants hold state or coordinate multiple methods (e.g., discount + shipping + badge).</details>
3. **Why must an unknown key in a dispatch table or factory fail loudly?**
   <details><summary>Show Answer</summary>Falling through to a silent default or returning `None` hides typos and missing cases until a mysterious failure happens downstream.</details>
4. **In Mermaid class diagrams, how do you draw inheritance vs. interface realization?**
   <details><summary>Show Answer</summary>`Parent <|-- Child` (solid line) for inheritance; `Interface <|.. Child` (dashed line) for interface realization.</details>
5. **What is the signal that multiple `if/elif` ladders belong in polymorphic classes rather than a single table?**
   <details><summary>Show Answer</summary>When the same type key (`gold`, `silver`) drives 2–3 different operations (`discount`, `shipping`, `badge`) across the codebase.</details>
6. **Why does replacing an `if/elif` ladder reduce regression risk?**
   <details><summary>Show Answer</summary>Adding case #11 is one new class or table entry—you never touch the code for cases #1–10.</details>

For more practice, take the full quiz set [LLD: Visual Diagrams & Replacing if/elif Ladders](/practice/quiz/lld-core-32-02-replacing-if-elif/) (16 questions).

> [!cheatsheet] Diagrams & Replacing if/elif Ladders — Master Cheat Sheet
> ### 1. Classes vs. Dispatch Tables
> - **Dispatch Table (`{key: rule}`):** Best for small, stateless rules; adding a case = adding one dict entry.
> - **Polymorphic Classes:** Best when variants carry state or multiple coordinated methods.
> - **Fail Loudly:** Always raise a clear `ValueError` for unknown keys—never silent `None` or accidental fallback.
>
> ### 2. UML & Mermaid Diagrams
> - **Contract on Parent:** Put the shared method on the parent/interface and each override in the children.
> - **Mermaid Arrows:** `Parent <|-- Child` (inheritance) and `Interface <|.. Child` (realization).
>
> ### 3. Refactoring Checklist
> - [ ] Spot `if kind == ... elif kind == ...` ladders that grow with every new variant
> - [ ] Pick a `{key: fn}` table for pure rules; pick classes for stateful or multi-method variants
> - [ ] Raise an explicit error naming the unknown key when lookup misses
> - [ ] Keep the caller completely free of type branches

## Check yourself

> [!check]
> - I can recognise a ladder that switches on a type name
> - I can replace it with classes that share one method
> - I can replace it with a table that maps a key to a rule
> - I can decide what an unknown key should do
> - I can draw the shared method on the parent and the overrides on the children

## Go deeper on the site

- [32.1 · Concepts & Side-by-Side Polymorphic Code](../01-polymorphism-concepts-and-code/README.md): the previous lecture
- [32.3 · Pitfalls, Anti-Patterns & Spoken Answer](../03-pitfalls-and-spoken-answer/README.md): the next lecture
- [Track 32 overview](../README.md)

## Further reading

- [Python docs: `functools.singledispatch`](https://docs.python.org/3/library/functools.html#functools.singledispatch)
- [Mermaid class diagrams](https://mermaid.js.org/syntax/classDiagram.html)
- [Microsoft Learn: Polymorphism in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/polymorphism)
- [Python docs: `abc`, Abstract Base Classes](https://docs.python.org/3/library/abc.html)

## Summary

- **Two clean exits from `if/elif` ladders:** Use a `{key: rule}` dispatch table for simple stateless rules, or polymorphic classes when variants carry state or multiple methods.
- **Fail loudly on unknown keys:** Raise a clear error naming the unknown key rather than falling through to a silent default.
- **Adding a case = adding an entry:** Both tables and classes let you add new variants without editing existing branch logic.
- **Diagram the contract clearly:** Show the shared method on the parent/interface with `<|--` (inheritance) or `<|..` (realization) to each child.

## Next

**[32.3 · Pitfalls, Anti-Patterns & Spoken Answer](../03-pitfalls-and-spoken-answer/README.md)**: the pitfalls that break dispatch, and the spoken answer.
