> **Track:** [32 · OOP Pillar 4: Polymorphism](../README.md) · **Part 3 of 4**

# 32.3 · Pitfalls, Anti-Patterns & Spoken Answer

<!-- hero: lld -->
**Low-Level Design · Lecture 32.3 · 20 minutes** · Prerequisites: [32.2 · Visual Diagrams & Replacing if/elif Ladders](../02-diagrams-and-replacing-if-elif/README.md).

> [!sixty]
> 1. An `isinstance` ladder silently mishandles a new subclass (it returned `?` for a bird).
> 2. An override must accept everything the parent accepts: same or wider arguments, never narrower.
> 3. A narrower signature fails only when a caller uses the parent's full interface.
> 4. Do not rely on the runtime type of an argument to branch behaviour unless necessary.
> 5. Spoken answer: define it, give one example, name the benefit, name one pitfall.

> [!TIP]
> **Study pack** · [Polymorphism · shared guide · PDF](/notes/lld-study-pack/oop-04-polymorphism.pdf)

## Roadmap

Polymorphism fails quietly. A ladder that has not heard of a new subclass returns `?`; an override that accepts less than its parent breaks only when a caller uses the parent's full interface. This lecture lists the pitfalls and ends with the answer you can say out loud.

After this lecture you will be able to:

- see why an `isinstance` ladder mishandles a new subclass
- write an override that accepts everything the parent accepts
- explain why a narrower signature breaks callers
- avoid calling an overridable method in a constructor
- give a spoken answer: define, example, benefit, one pitfall

> [!key] **An override may accept more than the parent, never less.** Anything narrower breaks the caller who trusts the parent's contract.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then add a new bird and see which function needs an edit.

> [!TIP]
> **The Golden Rule:** Polymorphism only works when callers depend on a **behavioral contract** (Liskov Substitution), never on concrete type checks (`isinstance` / `is`). Never call an overridable method from a constructor, never use C# `new` to silence compiler warnings instead of `override`, and treat compiler warning `CS0108` as a build-breaking error.

## A puzzle: a bird the ladder did not know

A function with `isinstance` checks sees a new `Bird` class, while the object itself says `speak()`. A child also narrows the parent's `save` signature. What happens?

```python
class Animal:
    def speak(self):
        return "..."


class Dog(Animal):
    def speak(self):
        return "woof"


class Cat(Animal):
    def speak(self):
        return "meow"


def bad(a):
    if isinstance(a, Dog):
        return "woof"
    elif isinstance(a, Cat):
        return "meow"
    return "?"


class Bird(Animal):
    def speak(self):
        return "tweet"


print(bad(Bird()), Bird().speak())                 # the ladder missed the new type


class Base:
    def save(self, data, retries=1):
        return f"base save {data} x{retries}"


class Child(Base):
    def save(self, data):                          # narrower signature
        return f"child save {data}"


for obj in (Base(), Child()):
    try:
        print(obj.save("d", retries=3))
    except TypeError as e:
        print("TypeError:", e)
```

<details>
<summary>Answer</summary>

```text
? tweet
base save d x3
TypeError: Child.save() got an unexpected keyword argument 'retries'
```

The ladder returns `?` for the bird while `Bird().speak()` gives `tweet`: new types are only right if each carries its own behaviour. The parent accepts `retries`, so `Base().save("d", retries=3)` works (`base save d x3`), but the child dropped that argument and the same call raises `TypeError: Child.save() got an unexpected keyword argument 'retries'`. A child that cannot be called like its parent breaks polymorphism.

</details>


## 1. Visual Mental Model: How Dispatch Breaks vs. Works

**Broken Dispatch Patterns:**

```mermaid
flowchart TD
    Caller["Caller: process(shape / report)"] --> Check(["Broken selection?"])
    Check -- "isinstance / type-code" --> Fragile["Fragile Branching\n(Violates Open/Closed)"]
    Check -- "C# 'new' hiding" --> Split["Two Slots in Class\n(Base ref runs Base!)"]

    classDef bad fill:#ef4444,stroke:#b91c1c,stroke-width:2px,color:#fff;
    classDef warn fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class Fragile,Split bad;
    class Check warn;
```

**Safe Dynamic Dispatch:**

```mermaid
flowchart TD
    Caller["Caller: process(shape / report)"] --> VTable["Single Dispatch Slot\n(vtable in C# / __mro__ in Python)"]
    VTable --> Safe["Runtime Type Wins\n(Zero caller edits for new types)"]

    classDef good fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    class VTable,Safe good;
```


## 2. Production War Story: The Silent Constructor & `new`-Hiding Billing Bug

### The Incident
A fintech invoicing pipeline had a base `TaxCalculator` in C# and a `Report` base class in Python:
1. In Python, `SalesReport.__init__` called `super().__init__()`, which invoked `self.make_title()` before `self.region` was assigned—crashing batch PDF generation with `AttributeError` at 02:00 UTC.
2. In C#, an engineer added `public decimal Calculate(Order o)` to `EuVatCalculator : TaxCalculator` **without** `override` (triggering ignored warning `CS0108`). Because the checkout service held `List<TaxCalculator>`, every EU order silently executed the base `0%` tax method for 6 hours before finance caught the discrepancy.

```mermaid
sequenceDiagram
    autonumber
    participant Checkout as CheckoutService (List~TaxCalculator~)
    participant Base as TaxCalculator (vtable slot 0)
    participant Child as EuVatCalculator (hidden 'new' method)

    Note over Checkout,Child: Bug: EuVatCalculator omitted 'override' -> C# defaulted to 'new' hiding
    Checkout->>Base: calc.Calculate(euOrder) via TaxCalculator ref
    Note over Base: vtable slot 0 still points to TaxCalculator.Calculate!
    Base-->>Checkout: Returns 0.00 (Base implementation!)
    Note over Child: EuVatCalculator.Calculate (20% VAT) is never called!
```

### The Verified Fix
1. **Eliminate virtual calls in constructors:** Initialize all subclass state first, then compute derived values lazily or via a static factory method (`Create()`).
2. **Enforce `override` + `TreatWarningsAsErrors`:** Enable `<WarningsAsErrors>CS0108</WarningsAsErrors>` in `.csproj` so accidental method hiding fails CI immediately.


## 3. Core Pitfalls & Edge Cases

### 5 Classic Polymorphism Pitfalls

1. **`isinstance` / `is` chains:** The `if/elif` ladder in a different costume—every new subtype forces you to reopen existing business logic. Give each type its own method behind a shared interface.
2. **Liskov Substitution Principle (LSP) violations:** A child must work anywhere its parent works. If `Penguin(Bird)` raises `NotImplementedError` inside `fly()`, any caller iterating `list[Bird]` crashes. Model capabilities separately (`FlyingBird` vs `Bird`, or composition).
3. **Overriding with a different meaning:** If `Stack.add()` pushes onto the top but `SafeStack.add()` appends to the bottom, the name lies. Overrides may accept broader inputs and promise stricter guarantees, never the reverse.
4. **Calling an overridable method from a constructor:** The parent constructor runs *before* the child initializes its fields—raising `AttributeError` in Python or silently reading default `null`/`0` in C#.
5. **Forgetting `override` in C#:** Missing `override` compiles with `CS0108` and silently becomes `new` hiding. A base-typed collection then runs the base code.

### Edge Cases Interviewers Push On

- **Can you override a static method?** No. Static methods belong to the type, not an instance, so there is no object to dispatch on. A child can only hide it.
- **Can you override a private method?** In C# no (invisible to the child). In Python, leading `__name` is name-mangled to `_Class__name`, so a child defining `__name` creates an unrelated method.
- **Does the return type take part in overload resolution?** Not in C#—only the parameter list does.
- **Which overload runs when a `string` is stored in an `object` variable?** The `object` overload, because overload resolution uses the **declared** (compile-time) type. Runtime types only matter for `virtual` calls (or `dynamic`).
- **What if both `__add__` and `__radd__` exist?** Python tries the left operand's `__add__` first. If it returns `NotImplemented`, Python tries the right operand's `__radd__` (or tries the right first if it is a strict subclass of the left).
- **`__eq__` without `__hash__`:** Defining `__eq__` in Python sets `__hash__` to `None`, making the object unhashable (cannot be a `dict` key or `set` member). Use `@dataclass(frozen=True)` or define both.


## 4. Production Implementation: Safe Polymorphism (Python & C#)

### Python: `Protocol` + Factory Method (Zero Constructor Virtual Calls)

```python
from __future__ import annotations
from dataclasses import dataclass
from typing import Protocol


class Report(Protocol):
    def render_title(self) -> str: ...
    def body(self) -> str: ...


@dataclass(frozen=True)
class SalesReport:
    region: str
    revenue_cents: int
    title: str

    @classmethod
    def create(cls, region: str, revenue_cents: int) -> SalesReport:
        # Safe: all fields are known before computing derived title
        return cls(region=region, revenue_cents=revenue_cents, title=f"Sales Report ({region})")

    def render_title(self) -> str:
        return self.title

    def body(self) -> str:
        return f"Revenue: ${self.revenue_cents / 100:,.2f}"


def export_reports(reports: list[Report]) -> list[str]:
    return [f"{r.render_title()} -> {r.body()}" for r in reports]


if __name__ == "__main__":
    rpt = SalesReport.create("EU-West", 450_000)
    print(export_reports([rpt]))
```

### C#: `abstract` / `override` + `sealed` + Safe Factory

```csharp
using System;
using System.Collections.Generic;

public interface ITaxCalculator
{
    decimal Calculate(decimal amount);
}

public abstract class BaseTaxCalculator : ITaxCalculator
{
    public decimal Calculate(decimal amount)
    {
        if (amount < 0) throw new ArgumentOutOfRangeException(nameof(amount));
        return ComputeTax(amount);
    }

    protected abstract decimal ComputeTax(decimal amount);
}

public sealed class EuVatCalculator : BaseTaxCalculator
{
    private readonly decimal _rate;
    public EuVatCalculator(decimal rate) => _rate = rate;

    // Explicit 'override' replaces the vtable slot; 'sealed' prevents fragile further subclassing
    protected override decimal ComputeTax(decimal amount) => Math.Round(amount * _rate, 2);
}

public static class TaxDemo
{
    public static void Main()
    {
        IReadOnlyList<ITaxCalculator> calculators = new ITaxCalculator[] { new EuVatCalculator(0.20m) };
        foreach (var calc in calculators)
            Console.WriteLine($"Tax: {calc.Calculate(100.00m)}");
    }
}
```


## 5. Production Anti-Patterns

| Anti-Pattern | Symptom | Why It Hurts | Production Fix |
| :--- | :--- | :--- | :--- |
| **`isinstance` / type-code ladder** | `if isinstance(s, Circle): ... elif ...` | Every new subtype forces edits to existing callers (violates OCP) | Put behavior behind a shared `Protocol` / interface method |
| **Throwing `NotImplementedError` in override** | `Penguin.fly()` raises at runtime | Violates LSP; base-typed loops crash unexpectedly | Split interfaces (`IFlyable`) or use composition |
| **Virtual call inside constructor** | `AttributeError` in Python or `null`/`0` in C# | Base constructor executes before subclass fields are initialized | Pass precomputed values or use a static `Create()` factory |
| **C# `new` instead of `override`** | Base-typed list executes base method | Creates two separate slots; runtime polymorphism is bypassed | Use `virtual`/`override` and enable `CS0108` as error |


## 7. Interview Exercises & Q&A

<details>
<summary><b>Exercise 1 (Easy): Refactoring an `isinstance` Pricing Ladder</b></summary>

**Question:** A billing service computes discounts with `if isinstance(user, VipUser): ... elif isinstance(user, StudentUser): ...`. Why does this fail at scale, and how do you fix it?

**Answer:** Every new tier (`EmployeeUser`, `PartnerUser`) forces edits to the central pricing function, risking regressions. Define a `DiscountPolicy` `Protocol` / `interface` with `apply(cents: int) -> int`, implement one class per tier, and inject a registry `dict[str, DiscountPolicy]` at the edge.
</details>

<details>
<summary><b>Exercise 2 (Medium): Diagnosing a C# `new` vs `override` Incident</b></summary>

**Question:** You have `BaseLogger` with `public virtual void Log(string msg)` and `JsonLogger : BaseLogger` with `public void Log(string msg)` (no `override`). What prints when `BaseLogger l = new JsonLogger(); l.Log("hi");` runs?

**Answer:** `BaseLogger.Log` prints, **not** `JsonLogger.Log`. Without `override`, C# treats `JsonLogger.Log` as `new` (method hiding), so `BaseLogger`'s vtable slot still points to `BaseLogger.Log`. Fix by adding `override` and enabling `<WarningsAsErrors>CS0108</WarningsAsErrors>`.
</details>

<details>
<summary><b>Exercise 3 (Hard): Why `ReadOnlyList` Inheriting from `MutableList` Breaks LSP</b></summary>

**Question:** In an interview, someone proposes `class ReadOnlyList(MutableList)` that overrides `append()` to raise `PermissionError`. Why is this a classic LSP violation, and what is the right hierarchy?

**Answer:** Callers typed against `MutableList` expect `append()` to succeed (postcondition: length increases by 1). Raising an exception weakens the postcondition and breaks callers. Instead, make `ReadOnlySequence` the base/protocol (with `__getitem__`, `__len__`) and `MutableList(ReadOnlySequence)` the subtype that *adds* `append()`.
</details>


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Polymorphism: Find Overrides That Accept Less Than the Parent](/practice/code/polymorphism-narrowed-override-finder/):** compare signatures to catch a narrowed contract before a caller does.
- **[Polymorphism: Never Call an Overridable Method From __init__](/practice/code/polymorphism-two-phase-construction/):** build the whole object first, then call the hook, children before parents.
- **[Polymorphism: An Unknown Key That Explains Itself](/practice/code/polymorphism-dispatcher-helpful-unknown-key/):** fail with the known keys and the closest name instead of a silent default.

More practice on the same ideas:

- **[Animal Sounds](/practice/code/oop-animal-sounds/):** polymorphism without checks.
- **[Shapes with Polymorphism](/practice/code/shapes-polymorphism/):** one call, many shapes.
- **[SOLID LSP: Interchangeable Shapes](/practice/code/python-solid-lsp-shapes/):** children that substitute.
- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** dispatch by object.

For more practice, take the full quiz set [OOP pillar 4: pitfalls and the spoken answer](/practice/quiz/oop-polymorphism-pitfalls/) (16 questions).

## What you'd say in two minutes


> "Polymorphism means one interface, many forms. I call the same method on different objects and each responds in its own way, so my calling code depends on a contract rather than concrete classes.
>
> There are two kinds. **Compile-time** (static) polymorphism is resolved before execution: method overloading, operator overloading, and generics. **Runtime** (dynamic) polymorphism is resolved from the object's actual type: method overriding and interface dispatch.
>
> Under the hood, C# uses a per-class **vtable**—each object carries a type pointer, and a `virtual` call reads the slot and jumps. `override` replaces that slot, while `new` creates a separate hidden slot, breaking polymorphism. Python has no vtable; every method is virtual and resolved dynamically by walking `__mro__`. Python has no traditional overloading either, so I use default arguments, `*args`, or `functools.singledispatch`.
>
> The practical payoff is replacing `if/elif` ladders with one class per branch behind a shared interface (Open/Closed Principle & Strategy Pattern). The main dangers are Liskov violations—subclasses that throw or weaken contracts—and calling overridable methods from constructors."

## One-page cheat sheet


| Question | Answer |
| :--- | :--- |
| Polymorphism in one line | Same call, different code depending on the runtime object |
| Compile-time vs Runtime | Overloading / generics (compiler) vs overriding / interfaces (vtable / `__mro__`) |
| `new` in C# | Hides base method; declared type decides which method runs |
| Constructor rule | Never call `virtual` / overridable methods inside `__init__` or constructors |
| Python overloading | Not supported; use defaults, `*args`, or `@singledispatch` |

## Quiz

1. **Why do `isinstance` ladders silently break when a new subclass is added?**
   <details><summary>Show Answer</summary>The new subclass falls through to a default `else` branch (or is ignored) instead of running its own polymorphic behaviour.</details>
2. **What is the signature rule when overriding a parent method?**
   <details><summary>Show Answer</summary>An override may accept the **same or wider** arguments (e.g., an extra parameter with a default), never **narrower**—otherwise callers using the parent's full signature crash with `TypeError`.</details>
3. **Why is C#'s `new` method modifier dangerous for polymorphism?**
   <details><summary>Show Answer</summary>`new` **hides** the base method instead of overriding it, so the variable's declared static type—not the runtime object—decides which method runs.</details>
4. **Why should a base constructor never call a `virtual` / overridable method?**
   <details><summary>Show Answer</summary>When the base constructor runs, the child's constructor has not initialized child fields yet, causing `AttributeError` in Python or `null` bugs in C#.</details>
5. **How does Python handle what other languages do with method overloading?**
   <details><summary>Show Answer</summary>Python does not overload by parameter types in a class (later `def` overwrites earlier `def`); use default arguments, `*args`, or `@functools.singledispatch`.</details>
6. **What are the four beats of a strong spoken interview answer on polymorphism?**
   <details><summary>Show Answer</summary>1) **Define** it ("same call, runtime-chosen behaviour"), 2) give **one concrete example**, 3) state the **benefit** (add variants without editing callers), and 4) name **one pitfall** (`isinstance` ladders or narrowing signatures).</details>

For more practice, take the full quiz set [LLD: Pitfalls, Anti-Patterns & Spoken Answer](/practice/quiz/lld-core-32-03-pitfalls-spoken-answer/) (16 questions).

> [!cheatsheet] Polymorphism Pitfalls & Spoken Answer — Master Cheat Sheet
> ### 1. Common Pitfalls
> - **Silent `isinstance` Fallthrough:** New subclasses hit `else` and return wrong defaults instead of failing or dispatching.
> - **Narrowed Overrides:** Never drop parameters or add required arguments in an override; only widen (e.g. optional defaults).
> - **Overridables in `__init__`:** Base constructors run before child fields exist—never call overridable methods from `__init__`.
>
> ### 2. Language-Specific Traps
> - **C# `new` vs. `override`:** `new` hides statically (declared type wins); `override` dispatches dynamically (runtime type wins).
> - **Python Overloading:** Multiple `def`s with the same name overwrite each other; use defaults, `*args`, or `@singledispatch`.
>
> ### 3. Spoken Interview Answer Checklist
> - [ ] **Define:** Same call, behaviour chosen by the runtime object
> - [ ] **Example:** `total_area(shapes)` or `hub.broadcast(msg)`
> - [ ] **Benefit:** New type = new class; callers stay untouched
> - [ ] **Pitfall:** Avoid `isinstance` ladders, `new` hiding, constructor dispatch, and narrowed overrides

## Check yourself

> [!check]
> - I can see why an `isinstance` ladder mishandles a new subclass
> - I can write an override that accepts everything the parent accepts
> - I can explain why a narrower signature breaks callers
> - I can avoid calling an overridable method in a constructor
> - I can give a spoken answer: define, example, benefit, one pitfall

## Go deeper on the site

- [32.2 · Visual Diagrams & Replacing if/elif Ladders](../02-diagrams-and-replacing-if-elif/README.md): the previous lecture
- [32.4 · Practice, Notification Hub & Interview Q&A](../04-practice-notification-hub-and-interview/README.md): the next lecture
- [Track 32 overview](../README.md)

## Further reading

- [Microsoft Learn: Knowing when to use `override` and `new`](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/knowing-when-to-use-override-and-new-keywords)
- [Python docs: Data model](https://docs.python.org/3/reference/datamodel.html)
- [Wikipedia: Liskov substitution principle](https://en.wikipedia.org/wiki/Liskov_substitution_principle)

## Summary

- **Never narrow override signatures:** An override must accept everything the parent accepts (same or wider arguments), never fewer or stricter.
- **Avoid `new` hiding and constructor dispatch:** In C#, always use `override` (not `new`) for polymorphism, and never call overridable methods inside `__init__` or constructors.
- **Know Python's dispatch tools:** Python has no compile-time method overloading; use default arguments, `*args`, or `@functools.singledispatch`.
- **Deliver a 4-part spoken answer:** Define polymorphism, give one concrete example, state the extensibility benefit, and call out one pitfall.

## Next

**[32.4 · Practice, Notification Hub & Interview Q&A](../04-practice-notification-hub-and-interview/README.md)**: build a notification hub where every channel shares one contract.
