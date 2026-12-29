> **Track:** [34 · SOLID in Depth](../README.md) · **Part 1 of 6**

# 34.1 · Single Responsibility Principle (SRP)

<!-- hero: lld -->
**Low-Level Design · Lecture 34.1 · 30 minutes** · Prerequisites: [01 · Classes & Objects](../../01-classes-objects-and-oop-building-blocks/README.md) and the one-page [SOLID overview](../../04-solid-principles/README.md).

> [!sixty]
> 1. **SRP**: a class should have one reason to change.
> 2. A class that computes, stores and formats changes whenever any of the three does.
> 3. Split by reason: business rule, storage, presentation.
> 4. A good split makes each piece testable on its own.
> 5. Do not split just to have small classes; split when reasons differ.

## Roadmap

SRP is the most quoted and most misread principle. "A class does one thing" is not the rule; the rule is **one reason to change**, and a reason to change is a person or team who can ask for it. This lecture shows how to find the seams in a class and when to stop cutting.

After this lecture you will be able to:

- name the actors who would change a class
- split a class along its reasons to change
- tell a real split from over-splitting into tiny classes
- explain how SRP makes tests need fewer fakes
- review a class for an SRP problem in an interview

> [!key] **Count the groups of people who would edit the class, not the methods.** One actor per class is the target.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Take the quiz [SRP: Single Responsibility Principle](/practice/quiz/srp-single-responsibility/) first, without reading on, then read this lecture and take it again.

> [!TIP]
> **PDF Study Pack (Python Edition):** Download [Single Responsibility Principle (Python PDF)](/notes/lld-study-pack/solid-01-single-responsibility-principle.pdf) or get the [Complete Study Guide](/notes/lld-study-pack/solid-complete-guide.pdf).


## A puzzle: an invoice that did three jobs

One class computes a total, saves it and renders it. The same work is done with three small pieces. What do both produce?

```python
class InvoiceGod:
    def __init__(self, items):
        self.items = items

    def total(self):
        return sum(p * q for p, q in self.items)

    def save(self, db):
        db.append(self.total())

    def render(self):
        return f"TOTAL: {self.total()}"


class Invoice:                              # one reason to change: the business rule
    def __init__(self, items):
        self.items = items

    def total(self):
        return sum(p * q for p, q in self.items)


class InvoiceRepository:                    # one reason to change: storage
    def __init__(self):
        self.rows = []

    def save(self, invoice):
        self.rows.append(invoice.total())


def render(invoice):                        # one reason to change: presentation
    return f"TOTAL: {invoice.total()}"


items = [(100, 2), (50, 1)]
db = []
InvoiceGod(items).save(db)
repo = InvoiceRepository()
inv = Invoice(items)
repo.save(inv)
print(db, repo.rows, render(inv), InvoiceGod(items).render())
```

<details>
<summary>Answer</summary>

```text
[250] [250] TOTAL: 250 TOTAL: 250
```

Both designs produce the same result: the god class saved `[250]` and printed `TOTAL: 250`, and the split version saved `[250]` and printed `TOTAL: 250`. SRP does not change what the code does; it changes **what must be edited** when the business rule, the database or the layout changes.

</details>

---

---

## 1. Lesson map

| Step | What you do | Section |
| :--- | :--- | :--- |
| 1 | See a class that does too much | 2 |
| 2 | State the principle precisely | 3 |
| 3 | Split it, in Python, C#, Go, and TypeScript | 4 |
| 4 | Learn when to stop splitting | 5 |
| 5 | Practise on three drills with answers | 6 |
| 6 | Say it in an interview | 7 |

After this lesson you can find the responsibilities in a class by naming its **actors**, split it without creating a pile of one-method classes, and explain why a split made the code easier to change and to test.

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

In naive codebases, a single `Invoice` or `UserManager` class accumulates every operation that touches an invoice: tax calculation, SQL persistence, and receipt formatting. Three different teams (Finance, Platform, Design) end up editing the same file. A rounding-rule tweak by Finance triggers merge conflicts with Design's layout PR, and unit-testing `total()` forces developers to spin up or mock a database connection.

### Real-World Analogy

Imagine a restaurant where one person is simultaneously the **Head Chef**, the **Bookkeeper**, and the **Sign Painter**. Changing the tax rate forces the kitchen to stop cooking; repainting the menu board risks corrupting the ledger. Splitting those roles means the Chef only cares about recipes, the Bookkeeper only cares about ledgers, and the Sign Painter only cares about presentation.

### Visual Problem -> Solution Diagram

**Before: 1 Class, 3 Actors**

```mermaid
flowchart LR
  F1["Finance Team"] --> INV["Invoice (total, save, render)"]
  P1["Platform Team"] --> INV
  D1["Design Team"] --> INV
```

**After: Finance Actor (`Invoice`):**

```mermaid
flowchart LR
  F2["Finance Team"] --> I2["Invoice (lines, total)"]
```

**After: Platform & Design Actors:**

```mermaid
flowchart TD
  P2["Platform Team"] --> R2["InvoiceRepository (save)"] --> I2["Invoice"]
  D2["Design Team"] --> PR2["InvoicePrinter (render)"] --> I2
```

### Where It Is Used (Production & LLD Interviews)

| Ecosystem / Context | Concrete Application of SRP |
| :--- | :--- |
| **.NET (ASP.NET Core)** | Thin Controllers (HTTP translation), Services/Handlers (domain rules), Repositories/EF Core `DbContext` (persistence) |
| **Python (FastAPI / Django)** | Pydantic schemas (validation), domain services (business rules), SQLAlchemy repositories (storage) |
| **Go** | Small structs per concern (`OrderCalculator`, `OrderStore`, `ReceiptFormatter`) composed in `main` |
| **TypeScript (NestJS / Express)** | Route handlers, domain services, and TypeORM/Prisma repositories separated into distinct modules |
| **LLD Interviews** | **Splitwise** (splitting `ExpenseCalculator`, `BalanceSheetRepository`, `StatementFormatter`); **Parking Lot** (separating `ParkingSpotAllocator`, `TicketPricingService`, `GateDisplay`) |

---

> [!TIP]
> **Hands-on Checkpoint (SRP Refactor):** Stop and refactor a God `Invoice` class into 3 cohesive classes right now: [SOLID SRP: Split Invoice Calculation, Storage & Formatting](/practice/code/python-solid-srp-invoice-split/).

## 2. The smell: one class, three bosses

An `Invoice` class that totals the lines, saves itself to a database and prints itself as text:

```python
class Invoice:
    def __init__(self, lines):
        self.lines = lines            # list of (name, qty, unit_price)

    def total(self):                  # the finance team owns this rule
        return sum(q * p for _, q, p in self.lines)

    def save(self, db):               # the platform team owns storage
        db.append({"lines": self.lines, "total": self.total()})

    def render(self):                 # the design team owns the layout
        rows = [f"{n} x{q} @ {p:.2f}" for n, q, p in self.lines]
        return "\n".join(rows + [f"TOTAL {self.total():.2f}"])


db = []
inv = Invoice([("pen", 2, 1.5), ("book", 1, 12.0)])
inv.save(db)
print(inv.render())
print(len(db))
```

Output:

```text
pen x2 @ 1.50
book x1 @ 12.00
TOTAL 15.00
1
```

It works. The trouble shows up later:

- Finance changes the rounding rule, and the same edit risks the layout.
- Design adds a column to the print-out, and a merge conflict appears with the database change.
- A test of `total()` has to build an object that also knows about databases and layout.
- Each team deploys the same file, so each team can break the others.

---

## 3. The principle, stated precisely

The principle comes from Robert C. Martin. His wording changed over the years, and the later wording is the useful one:

> *A module should be responsible to one, and only one, actor.* (Clean Architecture, 2017)

An **actor** is a group of people who want the code to change for the same reason: the finance team, the operations team, a regulator, a design team. So:

- **Responsibility** means *a reason to change*, which comes from an actor.
- **Cohesion** is how strongly the parts of a class belong together. High cohesion means they change together.
- **Coupling** is how much one class must know about another. SRP lowers the accidental coupling between actors.

```mermaid
flowchart LR
  F["Finance"] -->|changes tax rules| T["Invoice total"]
  P["Platform"] -->|changes storage| S["Invoice storage"]
  D["Design"] -->|changes layout| R["Invoice printer"]
```

A class that sits where all three arrows land is a class with three bosses.

> [!NOTE]
> SRP is **not** "a class has one method" and **not** "a function does one thing". A function that does one thing is a good habit (a separate idea). SRP is about **who can ask for a change**.

---

## 4. The fix in Python, C#, Go, and TypeScript

Split by actor. The data stays in a small class, and each concern gets its own collaborator. The shape is identical across all four languages: a small type for the data and the money rule, and one collaborator per other concern.

````carousel
```python
class Invoice:
    """Data and the money rule. Finance owns it."""
    def __init__(self, lines):
        self.lines = lines

    def total(self):
        return sum(q * p for _, q, p in self.lines)


class InvoiceRepository:
    """Storage. The platform team owns it."""
    def __init__(self, db):
        self._db = db

    def save(self, invoice):
        self._db.append({"lines": invoice.lines, "total": invoice.total()})


class InvoicePrinter:
    """Layout. The design team owns it."""
    def render(self, invoice):
        rows = [f"{n} x{q} @ {p:.2f}" for n, q, p in invoice.lines]
        return "\n".join(rows + [f"TOTAL {invoice.total():.2f}"])


db = []
inv = Invoice([("pen", 2, 1.5), ("book", 1, 12.0)])
InvoiceRepository(db).save(inv)
print(InvoicePrinter().render(inv))
print(len(db))
```
<!-- slide -->
```csharp
public record InvoiceLine(string Name, int Qty, decimal UnitPrice);

public class Invoice
{
    public IReadOnlyList<InvoiceLine> Lines { get; }
    public Invoice(IEnumerable<InvoiceLine> lines) => Lines = lines.ToList();

    // Finance owns this rule.
    public decimal Total() => Lines.Sum(l => l.Qty * l.UnitPrice);
}

public class InvoiceRepository
{
    private readonly List<(IReadOnlyList<InvoiceLine> Lines, decimal Total)> _db;
    public InvoiceRepository(List<(IReadOnlyList<InvoiceLine>, decimal)> db) => _db = db;

    // The platform team owns storage.
    public void Save(Invoice invoice) => _db.Add((invoice.Lines, invoice.Total()));
}

public class InvoicePrinter
{
    // The design team owns layout.
    public string Render(Invoice invoice)
    {
        var rows = invoice.Lines.Select(l => $"{l.Name} x{l.Qty} @ {l.UnitPrice:F2}");
        return string.Join("\n", rows.Append($"TOTAL {invoice.Total():F2}"));
    }
}
```
<!-- slide -->
```go
package main

import (
	"fmt"
	"strings"
)

type InvoiceLine struct {
	Name      string
	Qty       int
	UnitPrice float64
}

// Invoice holds data and the money rule. Finance owns it.
type Invoice struct {
	Lines []InvoiceLine
}

func (inv Invoice) Total() float64 {
	total := 0.0
	for _, l := range inv.Lines {
		total += float64(l.Qty) * l.UnitPrice
	}
	return total
}

// InvoiceRepository handles storage. The platform team owns it.
type InvoiceRepository struct {
	db *[]Invoice
}

func (r *InvoiceRepository) Save(inv Invoice) {
	*r.db = append(*r.db, inv)
}

// InvoicePrinter handles layout. The design team owns it.
type InvoicePrinter struct{}

func (p InvoicePrinter) Render(inv Invoice) string {
	rows := make([]string, 0, len(inv.Lines)+1)
	for _, l := range inv.Lines {
		rows = append(rows, fmt.Sprintf("%s x%d @ %.2f", l.Name, l.Qty, l.UnitPrice))
	}
	rows = append(rows, fmt.Sprintf("TOTAL %.2f", inv.Total()))
	return strings.Join(rows, "\n")
}
```
<!-- slide -->
```typescript
export interface InvoiceLine {
  name: string;
  qty: number;
  unitPrice: number;
}

// Finance owns this rule.
export class Invoice {
  constructor(public readonly lines: readonly InvoiceLine[]) {}

  total(): number {
    return this.lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
  }
}

// The platform team owns storage.
export class InvoiceRepository {
  constructor(private readonly db: Array<{ lines: readonly InvoiceLine[]; total: number }>) {}

  save(invoice: Invoice): void {
    this.db.push({ lines: invoice.lines, total: invoice.total() });
  }
}

// The design team owns layout.
export class InvoicePrinter {
  render(invoice: Invoice): string {
    const rows = invoice.lines.map(
      (l) => `${l.name} x${l.qty} @ ${l.unitPrice.toFixed(2)}`
    );
    return [...rows, `TOTAL ${invoice.total().toFixed(2)}`].join("\n");
  }
}
```
````

The output is the same as before:

```text
pen x2 @ 1.50
book x1 @ 12.00
TOTAL 15.00
1
```

What changed:

| Before | After |
| :--- | :--- |
| One class, three reasons to change | Three classes, one reason each |
| Testing `total()` needs a database object in scope | `Invoice` is tested with a list, nothing else |
| Layout change edits the money class | Layout change edits only `InvoicePrinter` |
| Storage change risks the printer | Storage change touches only `InvoiceRepository` |

---

## 5. When to stop splitting

Over-applying SRP is as costly as ignoring it. A change that touches ten tiny classes is called **shotgun surgery**, and it is the cost of splitting by method count.

| Signal | What to do |
| :--- | :--- |
| Two classes always change together, for the same reason | Merge them back. They are one responsibility. |
| A class has two reasons to change, and they have both happened | Split now. |
| A class has two possible reasons, and neither has happened | Leave it. Split when the second one arrives. |
| The "split" is a class with one method and one caller | It is probably a function. Keep it as one. |

A useful test: describe the class in one sentence without the word **and**. "It calculates an invoice total" passes. "It calculates totals *and* saves them *and* prints them" does not.

---

## 6. Practice theory: three drills

Try each drill on paper before you open the answer.

### Drill 1: the registration service

```python
class UserService:
    def register(self, email, password):
        if "@" not in email:
            raise ValueError("bad email")
        hashed = "hash:" + password[::-1]
        print("INSERT user", email, hashed)
        print("SMTP send welcome to", email)
        print("AUDIT registered", email)
```

**Question:** Which responsibilities are mixed, and who is the actor for each?

<details>
<summary>Answer</summary>

Four jobs share one method: validation (product rules), password hashing (security team), persistence (platform team), and two side effects (email: marketing; audit: compliance). Keep `register` as the **one workflow** that calls collaborators: a validator, a `PasswordHasher`, a `UserRepository`, a `WelcomeMailer` and an `AuditLog`. The service keeps the order of the steps, and each collaborator changes for its own reason.

</details>

### Drill 2: is this a violation?

```python
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius

    def to_fahrenheit(self):
        return self.celsius * 9 / 5 + 32

    def to_kelvin(self):
        return self.celsius + 273.15
```

**Question:** Should the conversions be split into their own classes?

<details>
<summary>Answer</summary>

No. All three members serve one concern, temperature, and they would change together (for example if you add rounding rules). Splitting into `FahrenheitConverter` and `KelvinConverter` would add classes with no new reason to change. This is the "do not split by method count" case.

</details>

### Drill 3: the report

```python
class SalesReport:
    def __init__(self, rows):
        self.rows = rows

    def monthly_totals(self): ...
    def to_csv(self): ...
    def to_pdf(self): ...
    def email_to_manager(self, smtp): ...
```

**Question:** Name the actors and propose the split.

<details>
<summary>Answer</summary>

Actors: analysts (the numbers in `monthly_totals`), the people who consume spreadsheets (`to_csv`), the design team (`to_pdf`), and the people who send mail (`email_to_manager`). Keep `SalesReport` as data plus the calculation. Make `CsvExporter`, `PdfExporter` and `ReportMailer` take a `SalesReport`. A bonus: the exporters now share a small `Exporter` interface, which prepares the next principle, [Open/Closed](../02-open-closed-principle/README.md).

</details>

---

## 7. Interview corner

**"What is the Single Responsibility Principle?"**
A class should have one reason to change, meaning one actor who can ask for a change. I find the responsibilities by listing who would edit the class: finance, operations, design. If it is more than one group, I split along those lines.

**"Does SRP mean one method per class?"**
No. A class with many methods can follow it if they serve one concern. I do not split by method count, because that creates shotgun surgery, where one business change edits many tiny classes.

**"How does SRP help testing?"**
A class with one job needs few collaborators, so its test needs few fakes. If a unit test needs a database, a mailer and a clock to check one rule, the class has too many jobs.

**"Give an example of a violation you would see in a code review."**
A controller method that parses the request, applies business rules, runs SQL and builds JSON. I would move the rule into a service and the SQL into a repository, so the controller only translates HTTP.

---

## What you'd say in two minutes

> "A class should have one reason to change, which means one actor who can ask for a change. I find the responsibilities by listing who would edit the class: finance, operations, design. If it is more than one group I split along those lines, but I do not split by method count, because tiny classes that always change together are shotgun surgery."

## 8. Cheat sheet

| Idea | Remember |
| :--- | :--- |
| The rule | One reason to change, which means one actor |
| Finding it | List who would ask for a change, and say the class in one sentence without "and" |
| Smells | Many unrelated constructor dependencies, merge conflicts between teams, tests that need many fakes |
| Over-splitting | Tiny classes that always change together: merge them back |
| Related | Cohesion (belongs together), shotgun surgery (the over-split cost) |

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[SRP: Readings That Compute, a Formatter That Prints](/practice/code/srp-readings-stats/):** split a class so the maths and the layout change separately.
- **[SRP: Find the Hidden Classes by the Fields They Share](/practice/code/srp-cohesion-groups/):** group the methods of a class by the state they share.
- **[SRP: Which Files Do Two Teams Keep Editing](/practice/code/srp-team-hot-spots/):** find the files that hold more than one reason to change.

More practice on the same ideas:

- **[SOLID SRP: Split Invoice Calculation, Storage & Formatting](/practice/code/python-solid-srp-invoice-split/):** split a god class.
- **[Design Smell Report](/practice/code/smell-report/):** spot the smells.
- **[Order Processor with Injected Parts](/practice/code/order-processor-di/):** pieces wired together.
- **[Shopping Cart Class](/practice/code/lld-shopping-cart/):** a class with one job.

For more practice, take the full quiz set [SOLID in depth: single responsibility](/practice/quiz/solid-in-depth-srp/) (16 questions).

---

---

## Check yourself

> [!check]
> - I can name the actors who would change a class
> - I can split a class along its reasons to change
> - I can tell a real split from over-splitting into tiny classes
> - I can explain how SRP makes tests need fewer fakes
> - I can review a class for an SRP problem in an interview

> [!cheatsheet] Single Responsibility Principle (SRP) — Master Cheat Sheet
> ### 1. Core Definition & Seams
> - **Actor-Based Rule:** A module should be responsible to one, and only one, **actor** (a stakeholder group such as Finance, Platform, or Design).
> - **Typical Split:** Separate domain rules (`Invoice.total()`), persistence (`InvoiceRepository.save()`), and presentation (`InvoicePrinter.render()`).
> - **Cohesion vs. Coupling:** High cohesion groups members that change together for the same actor; SRP reduces accidental coupling and merge conflicts across teams.
>
> ### 2. Guardrails Against Over-Splitting
> - **Shotgun Surgery:** Splitting by method count creates tiny one-method classes that always change together—merge them back.
> - **The "And" Test:** Describe the class in one sentence without the word "and" ("calculates an invoice total" passes; "calculates totals *and* saves *and* prints" fails).
>
> ### 3. Design & Interview Checklist
> - [ ] Identify the distinct actors who can request edits to the class
> - [ ] Split only when two different reasons to change actually exist or have occurred
> - [ ] Keep cohesive helpers (like `Temperature.to_fahrenheit` and `to_kelvin`) together
> - [ ] Verify unit tests of domain logic require zero database or formatter fakes

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Single Responsibility Principle Quiz](/practice/quiz/lld-solid-01-srp/).

<details>
<summary><strong>1. What does "one reason to change" mean in Robert C. Martin's modern definition of SRP?</strong></summary>

It means a class or module should be responsible to <strong>one actor</strong>—one group of stakeholders (like Finance, Platform, or Design) who would request changes for the same business reason.
</details>

<details>
<summary><strong>2. Why is "one method per class" a misreading of SRP?</strong></summary>

A cohesive class like <code>Temperature</code> (with <code>to_fahrenheit</code> and <code>to_kelvin</code>) can have multiple methods that serve one actor and change together. Splitting by method count causes <strong>shotgun surgery</strong>.
</details>

<details>
<summary><strong>3. In the Invoice example, how does splitting into <code>Invoice</code>, <code>InvoiceRepository</code>, and <code>InvoicePrinter</code> improve testing?</strong></summary>

<code>Invoice.total()</code> can be unit-tested with just a list of line items—no database connection, mock repository, or layout assertions needed.
</details>

<details>
<summary><strong>4. In the <code>UserService.register</code> drill, how do you preserve the workflow without violating SRP?</strong></summary>

Keep <code>register</code> as a thin orchestrator that coordinates collaborators (validator, <code>PasswordHasher</code>, <code>UserRepository</code>, <code>WelcomeMailer</code>, <code>AuditLog</code>), so each actor's concern changes independently.
</details>

<details>
<summary><strong>5. What is "shotgun surgery" and when should you merge classes back together?</strong></summary>

Shotgun surgery happens when a single conceptual change forces edits across many tiny classes. If two classes always change together for the same reason, merge them back into one cohesive unit.
</details>

<details>
<summary><strong>6. What is the quick sentence test for spotting an SRP violation?</strong></summary>

Try describing what the class does in one sentence without using the word <strong>"and"</strong>. If you have to say "it calculates totals <em>and</em> saves to SQL <em>and</em> renders text," it has multiple responsibilities.
</details>

---

## Summary

- **One actor per class:** SRP groups code that changes for the same stakeholder, preventing cross-team merge conflicts and accidental regressions.
- **Separate domain, storage, and presentation:** keep business calculations independent of persistence and formatting so each piece is easy to change and test.
- **Avoid shotgun surgery:** do not split by method count or create speculative one-method wrappers when members change together.
- **Workflow orchestration:** a thin service method can coordinate multiple collaborators as long as each collaborator owns its own reason to change.

## Go deeper on the site

- [34.2 · Open/Closed Principle (OCP)](../02-open-closed-principle/README.md): the next lecture
- [Quiz: SRP, single responsibility](/practice/quiz/solid-in-depth-srp/)
- [Track 34 overview](../README.md)

## Further reading

- Robert C. Martin, *Clean Architecture* (2017), chapter 7, "SRP: The Single Responsibility Principle".
- Robert C. Martin, [The Single Responsibility Principle](https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html), Clean Coder blog, 2014.

## Next

**[34.2 · Open/Closed Principle (OCP)](../02-open-closed-principle/README.md)**: adding a case without reopening tested code.
