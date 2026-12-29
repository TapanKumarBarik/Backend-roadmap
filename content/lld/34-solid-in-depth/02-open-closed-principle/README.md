> **Track:** [34 · SOLID in Depth](../README.md) · **Part 2 of 6**

# 34.2 · Open/Closed Principle (OCP)

<!-- hero: lld -->
**Low-Level Design · Lecture 34.2 · 30 minutes** · Prerequisites: [01 · Single Responsibility Principle](../01-single-responsibility-principle/README.md).

> [!sixty]
> 1. **OCP**: open for extension, closed for modification.
> 2. A ladder of `if kind == ...` must be edited for every new kind; a table or strategy objects need only a new entry.
> 3. The stable function (`apply_discount`) never changes.
> 4. Decide how an unknown kind fails.
> 5. Do not build the extension point before you see variation.

## Roadmap

Every sprint someone adds one more `elif` to the same method, and the method that worked yesterday is reopened and retested. OCP says the next case should be code you **add**, not code you edit. This lecture shows the registry and strategy fixes and the price of them.

After this lecture you will be able to:

- spot the method that grows with every new case
- add a case by adding a class or a registry entry
- say what "open" and "closed" each mean
- name the cost of an abstraction built too early
- decide when a plain `if` is the better answer

> [!key] **A new case should be a new class or entry, not an edit to tested code.** Only open the variation that really changes.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Read the puzzle at the top and predict its output before you open the answer.

> [!TIP]
> **PDF Study Pack (Python Edition):** Download [Open-Closed Principle (Python PDF)](/notes/lld-study-pack/solid-02-open-closed-principle.pdf) or get the [Complete Study Guide](/notes/lld-study-pack/solid-complete-guide.pdf).


## A puzzle: adding half-price without editing

A ladder and a table both compute the ten percent discount. A `half` rule is added to the table, and the ladder is asked for `half` too. What happens?

```python
def discount_ladder(kind, amount):
    if kind == "none":
        return amount
    if kind == "ten":
        return amount * 90 // 100
    raise ValueError(kind)


RULES = {"none": lambda a: a, "ten": lambda a: a * 90 // 100}


def apply_discount(kind, amount):
    return RULES[kind](amount)


print(discount_ladder("ten", 200), apply_discount("ten", 200))
RULES["half"] = lambda a: a // 2                  # extension: no existing line edited
print(apply_discount("half", 200))
try:
    discount_ladder("half", 200)
except ValueError as e:
    print("ladder had to be edited for:", e)
```

<details>
<summary>Answer</summary>

```text
180 180
100
ladder had to be edited for: half
```

Both give `180` for ten percent of 200. After `RULES["half"] = ...` the table version gives `100` without touching any existing line. The ladder raises `ValueError`: it **had to be edited** for `half`. That edit is the risk OCP avoids, because every edit to working code can break it.

</details>

---

---

## 1. Lesson map

| Step | What you do | Section |
| :--- | :--- | :--- |
| 1 | See the `if/else` chain that grows | 2 |
| 2 | Understand "open" and "closed" | 3 |
| 3 | Refactor it with polymorphism, in Python, C#, Go, and TypeScript | 4 |
| 4 | Know the price and when not to pay it | 5 |
| 5 | Practise on three drills | 6 |
| 6 | Interview answers | 7 |

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

In naive code, `shipping_cost(order_kind, weight_kg)` is an `if-elif` ladder that grows every sprint (`standard`, `express`, `pickup`, `same_day`, `drone`). Every new delivery option forces you to reopen and edit a tested function, risking regressions in existing branches—and worse, the exact same `if-elif` chain is often duplicated in invoice generation and analytics.

### Real-World Analogy

Think of a **standard wall outlet**. You do not tear open the drywall and rewire your house every time you buy a new appliance. The outlet exposes a stable contract (shape and voltage), so a lamp, a laptop charger, or a coffee maker can all plug in without modifying the wiring behind the wall.

### Visual Problem -> Solution Diagram

**Before: Edit Tested Code Every Sprint**

```mermaid
flowchart TD
  C1["Checkout"] --> IF["if standard / elif express / elif same_day"]
  NEW1["New Drone Delivery"] -.reopens & edits.-> IF
```

**After: Extend via Interface**

```mermaid
flowchart LR
  C2["Checkout"] --> IP["IShippingPolicy (cost)"]
  ST["Standard"] --> IP
  EX["Express"] --> IP
  DR["Drone (no Checkout edit)"] --> IP
```

### Where It Is Used (Production & LLD Interviews)

| Ecosystem / Context | Concrete Application of OCP |
| :--- | :--- |
| **.NET (ASP.NET Core)** | Middleware pipeline, `IAuthenticationHandler`, and `IEnumerable<IStrategy>` injected via DI |
| **Python (FastAPI / Django)** | Strategy registries (`dict[str, Policy]`), Django custom storage backends, Pytest plugin hooks |
| **Go** | `http.Handler` middleware wrapping, `io.Reader` / `io.Writer` decorators, registered driver maps (`database/sql`) |
| **TypeScript (NestJS / Express)** | Express/Fastify middleware chains, passport.js authentication strategies, plugin registries |
| **LLD Interviews** | **E-commerce Pricing / Discount Engine** (`DiscountPolicy`), **Notification System** (`NotificationChannel`), **Payment Gateway** (`PaymentProcessor`) |

---

> [!TIP]
> **Hands-on Checkpoint (OCP Strategy Registry):** Replace an `if/elif` discount chain with an extensible Strategy Registry: [SOLID OCP: Extensible Discount Registry](/practice/code/python-solid-strategy-registry/).

## 2. The smell: the method that grows every sprint

```python
def shipping_cost(order_kind, weight_kg):
    if order_kind == "standard":
        return 5 + 0.5 * weight_kg
    elif order_kind == "express":
        return 12 + 1.0 * weight_kg
    elif order_kind == "pickup":
        return 0
    else:
        raise ValueError(f"unknown kind: {order_kind}")


print(shipping_cost("standard", 4))
print(shipping_cost("express", 4))
print(shipping_cost("pickup", 4))
```

Output:

```text
7.0
16.0
0
```

Every new delivery option (same-day, drone, locker) forces another edit to this function. Each edit re-risks the three branches that already work, and each one needs the full test suite run again. Often the same `if` chain is copied in a second place, such as the invoice, and now two places must be edited in step.

---

## 3. What "open" and "closed" mean

Bertrand Meyer coined the idea in 1988, and Robert C. Martin restated it for interfaces in the 1990s. The modern reading:

- **Open for extension:** you can add new behaviour.
- **Closed for modification:** you add it without editing the source of the code that already works.

The mechanism is **polymorphism**: the stable code depends on an interface, and each variant is a class that implements it.

```mermaid
classDiagram
  class Checkout {
    +total(order, policy)
  }
  class ShippingPolicy {
    <<interface>>
    +cost(weight_kg)
  }
  class Standard
  class Express
  class Pickup
  Checkout --> ShippingPolicy
  ShippingPolicy <|.. Standard
  ShippingPolicy <|.. Express
  ShippingPolicy <|.. Pickup
```

`Checkout` is closed: it never changes when a new policy appears. The set of policies is open: add a class and register it.

---

## 4. The fix in Python, C#, Go, and TypeScript

````carousel
```python
from abc import ABC, abstractmethod


class ShippingPolicy(ABC):
    @abstractmethod
    def cost(self, weight_kg): ...


class Standard(ShippingPolicy):
    def cost(self, weight_kg):
        return 5 + 0.5 * weight_kg


class Express(ShippingPolicy):
    def cost(self, weight_kg):
        return 12 + 1.0 * weight_kg


class Pickup(ShippingPolicy):
    def cost(self, weight_kg):
        return 0


POLICIES = {"standard": Standard(), "express": Express(), "pickup": Pickup()}


def shipping_cost(order_kind, weight_kg):
    return POLICIES[order_kind].cost(weight_kg)


print(shipping_cost("standard", 4))
print(shipping_cost("express", 4))
print(shipping_cost("pickup", 4))

# A new option arrives. Nothing above is edited: add a class, register it.
class SameDay(ShippingPolicy):
    def cost(self, weight_kg):
        return 20 + 1.5 * weight_kg


POLICIES["same_day"] = SameDay()
print(shipping_cost("same_day", 4))
```
<!-- slide -->
```csharp
public interface IShippingPolicy
{
    decimal Cost(decimal weightKg);
}

public class Standard : IShippingPolicy { public decimal Cost(decimal w) => 5m + 0.5m * w; }
public class Express  : IShippingPolicy { public decimal Cost(decimal w) => 12m + 1.0m * w; }
public class Pickup   : IShippingPolicy { public decimal Cost(decimal w) => 0m; }

public class Checkout
{
    private readonly IReadOnlyDictionary<string, IShippingPolicy> _policies;
    public Checkout(IReadOnlyDictionary<string, IShippingPolicy> policies) => _policies = policies;

    public decimal ShippingCost(string kind, decimal weightKg) => _policies[kind].Cost(weightKg);
}
```
<!-- slide -->
```go
package main

type ShippingPolicy interface {
	Cost(weightKg float64) float64
}

type Standard struct{}

func (Standard) Cost(w float64) float64 { return 5 + 0.5*w }

type Express struct{}

func (Express) Cost(w float64) float64 { return 12 + 1.0*w }

type Pickup struct{}

func (Pickup) Cost(w float64) float64 { return 0 }

type Checkout struct {
	policies map[string]ShippingPolicy
}

func (c Checkout) ShippingCost(kind string, weightKg float64) float64 {
	return c.policies[kind].Cost(weightKg)
}

// Adding SameDay requires zero edits to Checkout or existing policies:
type SameDay struct{}

func (SameDay) Cost(w float64) float64 { return 20 + 1.5*w }
```
<!-- slide -->
```typescript
export interface ShippingPolicy {
  cost(weightKg: number): number;
}

export class Standard implements ShippingPolicy {
  cost(w: number): number { return 5 + 0.5 * w; }
}

export class Express implements ShippingPolicy {
  cost(w: number): number { return 12 + 1.0 * w; }
}

export class Pickup implements ShippingPolicy {
  cost(_w: number): number { return 0; }
}

export class Checkout {
  constructor(private readonly policies: Record<string, ShippingPolicy>) {}

  shippingCost(kind: string, weightKg: number): number {
    return this.policies[kind].cost(weightKg);
  }
}

// A new option arrives without editing Checkout:
export class SameDay implements ShippingPolicy {
  cost(w: number): number { return 20 + 1.5 * w; }
}
```
````

Output:

```text
7.0
16.0
0
26.0
```

The last two lines in the Python run are the point: `SameDay` was added **after** the original code, and `shipping_cost` and the three existing classes were not touched.

> [!NOTE]
> Something still has to know the full list of policies. Here it is the `POLICIES` registry. That is fine: the list lives in a **wiring** place, not in the business logic you wanted to protect.

In ASP.NET Core you would register each implementation in the dependency injection container, and `Checkout` would receive the whole set. Adding a `SameDay` class and one registration line leaves `Checkout` untouched.

---

## 5. The price, and when to skip it

OCP is not free. The abstraction is one more thing to read, and it must guess **the axis of change**.

| Situation | Advice |
| :--- | :--- |
| A tax rule that has changed three times already | Introduce the interface: the axis is proven. |
| A report with five formats and a sixth is requested | Interface, one class per format. |
| A script with one fixed behaviour | Do not. An interface would be noise. |
| Only one variant exists, and a second is a guess | Wait for the second variant (a rule of thumb: abstract on the **second or third** case). |

Another warning: if a new requirement cuts **across** all your variants (every policy now also needs a currency), OCP does not save you. You edit the interface and every class. Closure is always closure *against a kind of change you chose*.

---

## 6. Practice theory: three drills

### Drill 1: spot the violation

```python
def discount(customer_type, amount):
    if customer_type == "regular":
        return amount * 0.0
    if customer_type == "silver":
        return amount * 0.05
    if customer_type == "gold":
        return amount * 0.10
    return 0
```

**Question:** What happens when marketing adds "platinum"? And what if the same chain also appears in the invoice code?

<details>
<summary>Answer</summary>

You edit `discount`, and in the second place too. Forgetting one gives two prices for the same customer. Refactor to a `DiscountPolicy` interface with one class per tier, registered in a dictionary. The invoice calls the same lookup, so a new tier is one class and one registration.

</details>

### Drill 2: is this a fair use of an `if`?

```python
def parse_flag(text):
    if text == "yes":
        return True
    return False
```

**Question:** Should this be a class hierarchy?

<details>
<summary>Answer</summary>

No. There is one fixed behaviour and no sign of growth. A hierarchy would be speculative abstraction. OCP asks for extension points where **change keeps coming**, not everywhere.

</details>

### Drill 3: design the extension point

You export reports to CSV and PDF, and Excel is requested next quarter.

**Question:** Sketch the interface and the wiring.

<details>
<summary>Answer</summary>

```python
class Exporter(ABC):
    @abstractmethod
    def export(self, report): ...

EXPORTERS = {"csv": CsvExporter(), "pdf": PdfExporter()}
# Excel: class ExcelExporter(Exporter); EXPORTERS["xlsx"] = ExcelExporter()
```

The caller asks the registry for an exporter by name. The Excel work adds one class and one line, and no existing exporter or test changes.

</details>

---

## 7. Interview corner

**"Explain the Open/Closed Principle."**
Software should be open for extension and closed for modification. I put the varying behaviour behind an interface, so a new case is a new class, and the stable code that uses the interface stays unchanged.

**"Which design pattern supports it most directly?"**
Strategy: each algorithm is a class behind one interface. Others that help are Decorator, Template Method and plugin registries.

**"What is the downside?"**
Indirection, and a wrong guess about what will vary. I wait until a second or third variant before abstracting. A change that cuts across every variant still means editing them all.

**"How does OCP relate to SRP?"**
SRP separates the reasons to change into classes. OCP makes it cheap to add a new variant of one of those reasons, without editing the old ones.

---

## What you'd say in two minutes

> "Open/closed means a module is open for extension and closed for modification: a new case is something I add, not a tested method I reopen. I put the varying behaviour behind one interface or a registry. The cost is more indirection, so I do it for the variation that has already changed twice and leave a stable `if` alone."

## 8. Cheat sheet

| Idea | Remember |
| :--- | :--- |
| The rule | Add behaviour by adding code, not by editing tested code |
| The tool | An interface plus one class per variant |
| The wiring | A registry, a factory or the DI container, outside the stable logic |
| The smell | A `switch` or `if/else` over a type, repeated in several places |
| The warning | Abstract after the second or third variant, not before |

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[OCP: A Validator You Extend by Adding a Check](/practice/code/ocp-validator-pipeline/):** a new rule is one more `add`, never an edit.
- **[OCP: Exporters That Register Themselves](/practice/code/ocp-auto-register-exporters/):** a new format is a new subclass, with no list to edit.
- **[OCP: A Rule Engine Ordered by Priority](/practice/code/ocp-priority-rule-engine/):** rules slot in anywhere without touching the engine.

More practice on the same ideas:

- **[SOLID OCP: Extensible Discount Registry](/practice/code/python-solid-strategy-registry/):** extend by registering.
- **[Discount Strategies via Polymorphism](/practice/code/oop-discount-polymorphism/):** strategies instead of a ladder.
- **[Sender Registry (Factory)](/practice/code/sender-registry/):** add senders by name.
- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** extend with new channels.

For more practice, take the full quiz set [SOLID in depth: open/closed](/practice/quiz/solid-in-depth-ocp/) (16 questions).

---

---

## Check yourself

> [!check]
> - I can spot the method that grows with every new case
> - I can add a case by adding a class or a registry entry
> - I can say what "open" and "closed" each mean
> - I can name the cost of an abstraction built too early
> - I can decide when a plain `if` is the better answer

> [!cheatsheet] Open/Closed Principle (OCP) — Master Cheat Sheet
> ### 1. Core Mechanism
> - **Open for Extension:** Add new variants (e.g., `SameDay` shipping, `Platinum` discount) as new classes or registry entries.
> - **Closed for Modification:** Tested core logic (`Checkout.shipping_cost`) stays untouched when a new variant is added.
> - **Tools:** Polymorphic interfaces (`ShippingPolicy`), Strategy pattern, Decorator, Template Method, and plugin registries (`POLICIES` dict / DI container).
>
> ### 2. Smells & Trade-Offs
> - **Smell:** A growing `if/elif` or `switch` ladder on a type tag—especially when duplicated across pricing, invoicing, and analytics.
> - **Cost:** Indirection and guessing the wrong axis of change (a cross-cutting change still edits every class).
>
> ### 3. Design & Interview Checklist
> - [ ] Wait until the second or third variant before introducing an interface (avoid speculative abstraction)
> - [ ] Keep the registry/wiring at the edge or DI container, not inside domain logic
> - [ ] Define explicit failure behaviour for unknown keys (e.g., `KeyError` / `ValueError`)
> - [ ] Leave simple, stable `if` checks (like `parse_flag`) as plain functions

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Open/Closed Principle Quiz](/practice/quiz/lld-solid-02-ocp/).

<details>
<summary><strong>1. What do "open for extension" and "closed for modification" mean in practice?</strong></summary>

You can add new behaviour (extension) by writing a new class or registering a new entry, without reopening and editing the source code of existing, tested modules (closed for modification).
</details>

<details>
<summary><strong>2. What is the classic code smell that signals an OCP violation?</strong></summary>

A growing <code>if/elif</code> or <code>switch</code> ladder branching on a type string (like <code>order_kind</code> or <code>customer_type</code>) that must be edited every sprint—and is often duplicated across multiple functions.
</details>

<details>
<summary><strong>3. In the <code>ShippingPolicy</code> example, where does the mapping of variant names to classes live?</strong></summary>

In a wiring place such as a <code>POLICIES</code> registry or the DI container at startup, keeping the stable <code>Checkout</code> logic completely unaware of concrete variants.
</details>

<details>
<summary><strong>4. Why should you wait for the second or third variant before introducing an OCP abstraction?</strong></summary>

Every abstraction adds indirection and locks in a guessed axis of change. If there is only one fixed behaviour (like <code>parse_flag</code>), an interface is speculative noise.
</details>

<details>
<summary><strong>5. What kind of requirement change can still force edits across all classes even in an OCP-compliant design?</strong></summary>

A cross-cutting change—for example, requiring every <code>ShippingPolicy</code> to also accept a <code>currency</code> parameter—cuts across the axis of closure and requires updating the interface and all implementations.
</details>

<details>
<summary><strong>6. How do SRP and OCP work together?</strong></summary>

SRP separates distinct reasons to change into separate classes, and OCP makes it cheap to add new variants along one of those axes without editing existing tested code.
</details>

---

## Summary

- **Extend by adding, not editing:** replace growing `if/elif` type ladders with a polymorphic interface and a registry or DI wiring.
- **Keep core logic closed:** `Checkout` or `apply_discount` depends only on the abstraction (`ShippingPolicy`), so adding `SameDay` never risks existing branches.
- **Isolate the registry:** some place must know the available variants; keep that mapping in wiring/startup code rather than domain rules.
- **Avoid premature abstraction:** apply OCP along proven axes of change (usually on the second or third variant), not for stable one-off conditionals.

## Go deeper on the site

- [34.1 · Single Responsibility Principle (SRP)](../01-single-responsibility-principle/README.md): the previous lecture
- [34.3 · Liskov Substitution Principle (LSP)](../03-liskov-substitution-principle/README.md): the next lecture
- [Quiz: OCP, open and closed](/practice/quiz/solid-in-depth-ocp/)
- [Track 34 overview](../README.md)

## Further reading

- Bertrand Meyer, *Object-Oriented Software Construction* (1988), the original statement of the principle.
- Robert C. Martin, *Clean Architecture* (2017), chapter 8, "OCP: The Open-Closed Principle".

## Next

**[34.3 · Liskov Substitution Principle (LSP)](../03-liskov-substitution-principle/README.md)**: when a subclass may stand in for its parent.
