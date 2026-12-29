> **Track:** [34 · SOLID in Depth](../README.md) · **Part 6 of 6**

# 34.6 · SOLID Refactoring Drills

<!-- hero: lld -->
**Low-Level Design · Lecture 34.6 · 45 minutes** · Prerequisites: lessons [01](../01-single-responsibility-principle/README.md) to [05](../05-dependency-inversion-principle/README.md) of this track.

> [!sixty]
> 1. Start with one class that prices, discounts and stores an order.
> 2. **SRP**: split pricing and storage.
> 3. **OCP**: replace the discount ladder with a table of rules.
> 4. **DIP**: let the order service receive pricing and storage instead of creating them.
> 5. Check that the old and new code give the same answers before you celebrate.

## Roadmap

Knowing the five names is not the skill; the skill is to read messy code, say which principle it breaks and fix it without changing what it does. This lecture records the behaviour of one messy class, refactors it in five steps and checks after every step.

After this lecture you will be able to:

- diagnose which principle a smell points to
- record behaviour before refactoring
- fix a class in a safe order: SRP, DIP, OCP, then ISP and LSP
- prove after each step that nothing changed
- keep the result from being over-engineered

> [!key] **Change the structure, never the behaviour.** Record the output first and run the same check after every step.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Read the puzzle at the top and predict its output before you open the answer.

> [!TIP]
> **PDF Study Pack (Python Edition):** Download [SOLID Refactoring Drills (Python PDF)](/notes/lld-study-pack/solid-06-solid-refactoring-drills.pdf) or get the [Complete Study Guide](/notes/lld-study-pack/solid-complete-guide.pdf).


## A puzzle: the same order before and after the refactor

An order class does pricing, discount and storage in one method. The refactored version has a pricing class, a store and a service that receives both. A new discount is added afterwards. What do the totals show?

```python
class OrderGod:
    def __init__(self):
        self.rows = []

    def place(self, price, qty, kind):
        total = price * qty
        if kind == "ten":
            total = total * 90 // 100
        elif kind == "half":
            total = total // 2
        self.rows.append(total)
        return f"order total {total}"


DISCOUNTS = {"none": lambda t: t, "ten": lambda t: t * 90 // 100, "half": lambda t: t // 2}


class Pricing:                                    # SRP + OCP
    def total(self, price, qty, kind="none"):
        return DISCOUNTS[kind](price * qty)


class Store:                                      # SRP: storage
    def __init__(self):
        self.rows = []

    def save(self, total):
        self.rows.append(total)


class OrderService:                               # DIP: collaborators injected
    def __init__(self, pricing, store):
        self.pricing, self.store = pricing, store

    def place(self, price, qty, kind="none"):
        total = self.pricing.total(price, qty, kind)
        self.store.save(total)
        return f"order total {total}"


print(OrderGod().place(100, 3, "ten"))
store = Store()
svc = OrderService(Pricing(), store)
print(svc.place(100, 3, "ten"), svc.place(100, 3, "half"), store.rows)
DISCOUNTS["fifth"] = lambda t: t * 80 // 100
print(svc.place(100, 3, "fifth"))
```

<details>
<summary>Answer</summary>

```text
order total 270
order total 270 order total 150 [270, 150]
order total 240
```

Both give `order total 270` for three items at 100 with ten percent off. With the new service, `half` gives `150`, and the store holds `[270, 150]`. Adding a `fifth` rule (80%) later needs one new dictionary entry and gives `240`; no existing class changes. Same behaviour, but each change now lands in one place.

</details>

---

---

## 1. Lesson map

| Step | What you do | Section |
| :--- | :--- | :--- |
| 1 | Learn to diagnose: which principle is this? | 2 |
| 2 | Run the messy class and record its behaviour | 3 |
| 3 | Refactor in five small steps | 4 |
| 4 | Check that nothing changed | 5 |
| 5 | Drills with answers | 6 |
| 6 | Interview practice | 7 |

---

## 2. Diagnose first: the symptom table

**Phase 1: Isolate & Decouple**

```mermaid
flowchart TD
    REC["0. Record Output"] --> SRP["1. Split by Actor (SRP)"]
    SRP --> DIP["2. Inject Collaborators (DIP)"]
    DIP --> OCP["3. Replace Switch w/ Registry (OCP)"]
```

**Phase 2: Narrow & Verify**

```mermaid
flowchart TD
    OCP["3. Replace Switch w/ Registry (OCP)"] --> ISP["4. Slim Interfaces (ISP)"]
    ISP --> LSP["5. Contract Tests (LSP)"]
    LSP --> VER["6. Re-run Recording"]
```

Before fixing, name the problem. Most smells point at one principle:

| What you see | Likely principle |
| :--- | :--- |
| A class edited by several teams, many unrelated imports | **S**RP |
| An `if/elif` chain over a type, copied in many places | **O**CP |
| `isinstance` checks on a parent type, overrides that raise `NotImplementedError` | **L**SP |
| Implementing classes with empty methods, fakes with many stubs | **I**SP |
| `new ConcreteClass()` or `datetime.now()` inside business code | **D**IP |

A single class often breaks several at once. Fix them in the order that reduces risk: **SRP first** (split the jobs), then **DIP** (make each job replaceable), then **OCP** (open the variation), keeping **LSP** and **ISP** in mind whenever you introduce an interface.

---

## 3. The messy class, and its recorded behaviour

An order processor that does everything:

```python
class OrderProcessor:
    def __init__(self):
        self.sent = []

    def process(self, order):
        # validation
        if not order["items"]:
            raise ValueError("empty order")
        # pricing
        subtotal = sum(q * p for q, p in order["items"])
        if order["customer"] == "gold":
            subtotal *= 0.90
        elif order["customer"] == "silver":
            subtotal *= 0.95
        # payment
        if order["payment"] == "card":
            fee = subtotal * 0.02
        elif order["payment"] == "cash":
            fee = 0
        else:
            raise ValueError("unknown payment")
        total = round(subtotal + fee, 2)
        # notification
        self.sent.append(f"email: order total {total}")
        return total


def record(factory):
    cases = [
        {"items": [(2, 10.0), (1, 5.0)], "customer": "gold", "payment": "card"},
        {"items": [(1, 100.0)], "customer": "silver", "payment": "cash"},
        {"items": [(3, 9.99)], "customer": "regular", "payment": "card"},
    ]
    out = []
    for c in cases:
        p = factory()
        out.append(p.process(c))
    return out


print(record(OrderProcessor))
```

Output:

```text
[22.95, 95.0, 30.57]
```

This list is our **safety net**. Every refactoring step must print exactly the same numbers.

**Diagnose it:**

| Line | Problem | Principle |
| :--- | :--- | :--- |
| Validation, pricing, payment and notification in one method | Four reasons to change | SRP |
| `if customer == ...` and `if payment == ...` | A new tier or method edits the method | OCP |
| `self.sent.append("email...")` | A hard-coded notification channel | DIP |

---

## 4. Refactor in five small steps

### Step 1: SRP, split the jobs

Each concern becomes a small class, and `process` becomes the workflow:

```python
class Validator:
    def check(self, order):
        if not order["items"]:
            raise ValueError("empty order")


class Pricer:
    def subtotal(self, order):
        s = sum(q * p for q, p in order["items"])
        if order["customer"] == "gold":
            s *= 0.90
        elif order["customer"] == "silver":
            s *= 0.95
        return s


class PaymentFees:
    def fee(self, order, subtotal):
        if order["payment"] == "card":
            return subtotal * 0.02
        if order["payment"] == "cash":
            return 0
        raise ValueError("unknown payment")
```

The numbers still have to match, so check after each step (section 5).

### Step 2: OCP, open the two chains

The tier and the payment method are the axes of change. Replace each chain with a registry of small classes:

```python
from abc import ABC, abstractmethod


class Discount(ABC):
    @abstractmethod
    def apply(self, amount): ...


class NoDiscount(Discount):
    def apply(self, amount): return amount

class Silver(Discount):
    def apply(self, amount): return amount * 0.95

class Gold(Discount):
    def apply(self, amount): return amount * 0.90

DISCOUNTS = {"regular": NoDiscount(), "silver": Silver(), "gold": Gold()}


class FeeRule(ABC):
    @abstractmethod
    def fee(self, subtotal): ...


class CardFee(FeeRule):
    def fee(self, subtotal): return subtotal * 0.02

class CashFee(FeeRule):
    def fee(self, subtotal): return 0

FEES = {"card": CardFee(), "cash": CashFee()}
```

A new tier or payment method is now one class and one registry line.

### Step 3: ISP, keep each interface to what its caller needs

`Pricer` needs only `apply`, and the payment code only needs `fee`. Two one-method interfaces are the right size: nobody is forced to depend on the other's method. (If you had merged them into one `Rules` interface with both, the pricer would depend on fees it never uses.)

### Step 4: DIP, the notification becomes a dependency

```python
class Notifier(ABC):
    @abstractmethod
    def order_placed(self, total): ...


class EmailNotifier(Notifier):
    def __init__(self):
        self.sent = []

    def order_placed(self, total):
        self.sent.append(f"email: order total {total}")
```

The workflow will receive a `Notifier`, so a test can pass a fake, and production can pass email, SMS or a queue.

### Step 5: LSP, check every implementation against one contract

Every `Discount` must return a number that is not negative and not above the input, and every `FeeRule` must return a number that is not negative:

```python
def check_discounts():
    for name, d in DISCOUNTS.items():
        assert 0 <= d.apply(100.0) <= 100.0, name


def check_fees():
    for name, f in FEES.items():
        assert f.fee(100.0) >= 0, name


check_discounts()
check_fees()
print("contracts hold")
```

Output:

```text
contracts hold
```

Now assemble the workflow:

```python
class OrderProcessor2:
    def __init__(self, notifier):
        self._validator = Validator()
        self._notifier = notifier

    def process(self, order):
        self._validator.check(order)
        subtotal = sum(q * p for q, p in order["items"])
        subtotal = DISCOUNTS[order["customer"]].apply(subtotal)
        try:
            fee = FEES[order["payment"]].fee(subtotal)
        except KeyError:
            raise ValueError("unknown payment")
        total = round(subtotal + fee, 2)
        self._notifier.order_placed(total)
        return total
```

---

## 5. Prove that nothing changed

Run the same recording against the new class:

```python
print(record(lambda: OrderProcessor2(EmailNotifier())))
```

Output:

```text
[22.95, 95.0, 30.57]
```

Identical to the original. The structure changed and the behaviour did not. That is a refactoring.

What you gained, and can now show:

| Before | After |
| :--- | :--- |
| New tier: edit `process` | New tier: add a class and a registry line |
| Test pricing: build a full processor with a notification list | Test `Gold().apply(100.0)` alone |
| Notification is hard-coded | `Notifier` is injected, and a fake records calls |
| One file, four owners | Four small classes, one owner each |

> [!NOTE]
> The workflow still reads the tier through a dictionary. That is acceptable: the registry is the **extension point**, and the workflow stays closed to new tiers.

---

## 6. Practice theory: drills

### Drill 1: name the principle

For each snippet, say which principle is the **primary** problem.

```python
# a
class Bird:
    def fly(self): ...
class Ostrich(Bird):
    def fly(self): raise Exception("cannot fly")

# b
class Report:
    def build(self): ...
    def save_to_s3(self): ...
    def email(self): ...

# c
def price(kind):
    if kind == "a": ...
    elif kind == "b": ...

# d
class Service:
    def __init__(self):
        self.api = HttpClient("https://prod.example.com")
```

<details>
<summary>Answer</summary>

(a) **LSP**: a subtype that cannot do what the parent promises. (b) **SRP**: building, storage and mailing change for different reasons. (c) **OCP**: every new kind edits the function. (d) **DIP**: a hard-coded client and URL inside the service.

</details>

### Drill 2: choose the fix order

A class has a type switch (OCP), builds its own database client (DIP) and does three unrelated jobs (SRP). Which do you fix first, and why?

<details>
<summary>Answer</summary>

SRP first: splitting the jobs gives small pieces to work with. Then DIP, so each piece can be tested alone. Then OCP, where the type switch actually lives. Doing OCP first on a class that still does three jobs produces an interface hierarchy in the wrong place.

</details>

### Drill 3: write the missing test

You introduced `DISCOUNTS` with `NoDiscount`, `Silver` and `Gold`. A teammate adds `Platinum` that returns `amount * 1.1`.

**Question:** What breaks, and how do you catch it before production?

<details>
<summary>Answer</summary>

`Platinum` charges **more** than the original amount, which breaks the contract that a discount never raises the price (an LSP problem). The contract check from step 5 (`0 <= d.apply(100.0) <= 100.0`) fails in a test as soon as `Platinum` is registered.

</details>

### Drill 4: the over-engineered version

A colleague wraps `slugify`, a pure function, in an interface, a factory and a registry "for DIP and OCP".

**Question:** What do you say in the review?

<details>
<summary>Answer</summary>

These principles pay off where change or testing pain exists. `slugify` has neither: it is pure and stable. Keep it as a function. Introduce abstractions when a second variant or a real test difficulty appears.

</details>

### Drill 5: your own class

Take a class from a project you know. Do these four things on paper: list its actors (SRP), find any `if/elif` over a type (OCP), search for `isinstance` or empty overrides (LSP, ISP), and underline every hidden collaborator (DIP). Write the recorded outputs first, as in section 3, then refactor.

---

## 7. Interview corner

**"Walk me through refactoring a class that breaks SOLID."**
I first record its behaviour with a few cases. Then I split the responsibilities (SRP), put the external pieces behind interfaces and inject them (DIP), replace type switches with a registry of small classes (OCP), and add a contract test for the implementations (LSP). I keep interfaces to what callers need (ISP). After every step the recorded outputs must be identical.

**"Which principle do you apply first?"**
SRP, because splitting the jobs gives me small units to put behind interfaces. Applying OCP to a class that still does several jobs puts the abstraction in the wrong place.

**"Can SOLID be overdone?"**
Yes. Interfaces for pure helpers and one-method classes everywhere create indirection with no benefit. I apply a principle where there is a real pain: a team conflict, a type switch that keeps growing, a test that needs a database.

---

## What you'd say in two minutes

> "I do not refactor without a recording, so I run the messy class on a few inputs and save the output. Then I fix it in a safe order: split by actor for SRP, inject collaborators for DIP, replace the switch with a registry for OCP, and slim interfaces and add a contract test for ISP and LSP. After every step I run the recording again."

## 8. Cheat sheet

| Step | Principle | Move |
| :--- | :--- | :--- |
| 0 | None | Record the behaviour with a few cases |
| 1 | SRP | Split by actor, keep a thin workflow |
| 2 | DIP | Inject external collaborators |
| 3 | OCP | Replace the type switch with a registry of classes |
| 4 | ISP | Keep each interface to the methods its caller uses |
| 5 | LSP | One contract test for every implementation |
| 6 | All | Re-run the recording: identical output |

### C# Reference: Clean Refactored Shape (SRP + OCP + DIP)

```csharp
public interface IPriceRule { decimal Apply(decimal amount); }

public sealed class VipRule : IPriceRule
{
    public decimal Apply(decimal amount) => amount * 0.90m;
}

public sealed class CheckoutService
{
    private readonly IReadOnlyDictionary<string, IPriceRule> _rules;
    public CheckoutService(IReadOnlyDictionary<string, IPriceRule> rules) => _rules = rules;

    public decimal Total(string tier, decimal subtotal) =>
        _rules.TryGetValue(tier, out var rule) ? rule.Apply(subtotal) : subtotal;
}
```

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[SOLID Drill: Diagnose the Principle From the Source](/practice/code/solid-smell-scan/):** name the principles a piece of code breaks, in fix order.
- **[SOLID Drill: Record the Behaviour Before You Refactor](/practice/code/solid-behaviour-recording/):** replay recorded calls on the refactored version.
- **[SOLID Drill: Which Classes Were Split Too Far](/practice/code/solid-merge-candidates/):** find classes that always change together.

More practice on the same ideas:

- **[SOLID SRP: Split Invoice Calculation, Storage & Formatting](/practice/code/python-solid-srp-invoice-split/):** split responsibilities.
- **[SOLID OCP: Extensible Discount Registry](/practice/code/python-solid-strategy-registry/):** extend by registering.
- **[SOLID DIP: Injected Notifier Port](/practice/code/python-solid-dip-notification-port/):** inject a port.
- **[Order Processor with Injected Parts](/practice/code/order-processor-di/):** all three together.

For more practice, take the full quiz set [SOLID in depth: refactoring drills](/practice/quiz/solid-in-depth-refactoring-drills/) (16 questions).

---

---

## Check yourself

> [!check]
> - I can diagnose which principle a smell points to
> - I can record behaviour before refactoring
> - I can fix a class in a safe order: SRP, DIP, OCP, then ISP and LSP
> - I can prove after each step that nothing changed
> - I can keep the result from being over-engineered

> [!cheatsheet] SOLID Refactoring Drills — Master Cheat Sheet
> ### 1. Safe Refactoring Sequence
> - **Step 0 — Record Baseline:** Capture outputs on representative inputs (`[22.95, 95.0, 30.57]`) as a regression safety net before touching structure.
> - **Step 1 — SRP:** Split mixed concerns (validation, pricing, fees, notification) by actor so each unit is small.
> - **Step 2 — DIP:** Inject external side effects (`Notifier`, store) via constructor instead of hard-coding them.
> - **Step 3 — OCP:** Replace `if/elif` type ladders with a registry of polymorphic strategies (`DISCOUNTS`, `FEES`).
> - **Step 4 & 5 — ISP & LSP:** Keep each interface narrow (`Discount.apply`, `FeeRule.fee`) and run shared contract assertions across all implementations.
> - **Step 6 — Re-run Recording:** Confirm identical output after every step.
>
> ### 2. Smell-to-Principle Quick Map
> - **Multi-team edits / unrelated imports** -> SRP; **Repeated `if/elif` on type** -> OCP; **`isinstance` / `NotImplementedError`** -> LSP; **Stubbed methods / fat fakes** -> ISP; **`new Concrete()` / `datetime.now()`** -> DIP.
>
> ### 3. Design & Interview Checklist
> - [ ] Always record baseline behaviour before refactoring
> - [ ] Fix **SRP before OCP** so abstractions are placed on the right units
> - [ ] Add a contract check whenever you register a new strategy (catch LSP bugs like `Platinum` raising prices)

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question SOLID Refactoring Drills Quiz](/practice/quiz/lld-solid-06-refactoring-drills/).

<details>
<summary><strong>1. What is Step 0 before refactoring a messy class, and why is it non-negotiable?</strong></summary>

Record the existing behaviour on representative inputs (e.g., <code>[22.95, 95.0, 30.57]</code>) and re-run that exact check after every step to prove the structure changed without altering behaviour.
</details>

<details>
<summary><strong>2. Why should you apply SRP before OCP when a class breaks multiple SOLID principles?</strong></summary>

Splitting the mixed responsibilities first gives you small, cohesive units. Applying OCP before SRP risks building an interface hierarchy around a class that is still doing three unrelated jobs.
</details>

<details>
<summary><strong>3. In the <code>OrderProcessor</code> refactor, how were ISP and OCP satisfied together?</strong></summary>

Pricing and payment fees were given separate one-method interfaces (<code>Discount.apply</code> and <code>FeeRule.fee</code>) backed by registries (<code>DISCOUNTS</code>, <code>FEES</code>), so neither caller depends on methods it doesn't use and new variants add one class + one entry.
</details>

<details>
<summary><strong>4. In Drill 3, a teammate registers <code>Platinum</code> returning <code>amount * 1.1</code>. Which principle catches this and how?</strong></summary>

<strong>LSP</strong>, caught by the shared contract test (<code>assert 0 &lt;= d.apply(100.0) &lt;= 100.0</code>), because a discount must never increase the price.
</details>

<details>
<summary><strong>5. How do you know whether a refactoring is over-engineered?</strong></summary>

When pure, stable helpers (like <code>slugify</code>) are wrapped in interfaces, factories, and registries without any variation or testing pain, or when classes that always change together are split apart.
</details>

<details>
<summary><strong>6. In what order do you refactor a tangled class that has mixed actors, a type switch, and a hard-coded HTTP client?</strong></summary>

1) Record baseline outputs, 2) Split by actor (<strong>SRP</strong>), 3) Inject the external client behind a port (<strong>DIP</strong>), 4) Replace the type switch with a registry (<strong>OCP</strong>), and 5) Verify narrow interfaces and contract tests (<strong>ISP &amp; LSP</strong>).
</details>

---

## Summary

- **Baseline first:** record outputs on representative cases before refactoring and verify identical results after every step.
- **Refactor in order:** apply **SRP** (split by actor) -> **DIP** (inject external boundaries) -> **OCP** (open proven axes with registries) -> **ISP/LSP** (narrow roles and shared contract tests).
- **Diagnose accurately:** map symptoms like `if/elif` ladders, `NotImplementedError`, stubbed fakes, and `new Concrete()` to the exact principle they violate.
- **Stay pragmatic:** stop adding abstractions once real change and testing pain are solved; leave pure, stable helpers as plain functions.

## Go deeper on the site

- [34.5 · Dependency Inversion Principle (DIP)](../05-dependency-inversion-principle/README.md): the previous lecture
- [Quiz: SOLID refactoring drills](/practice/quiz/solid-in-depth-refactoring-drills/)
- [Track 34 overview](../README.md)

## Further reading

- Martin Fowler, *Refactoring*, 2nd ed. (2018): the catalogue of small behaviour-preserving steps.
- Robert C. Martin, *Clean Architecture* (2017), part III, "Design Principles".

## Next

Practise on real problems: [Practice: Low-level design](/practice/), or continue with [25 · Design Patterns, One at a Time](../../25-design-patterns-one-at-a-time/README.md), where the same ideas appear as named patterns.
