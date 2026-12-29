> **Track:** [33 · UML Class Diagram Relationships](../README.md) · **Part 3 of 5**

# 33.3 · Inheritance, Realization & Multiplicity

<!-- hero: lld -->
**Low-Level Design · Lecture 33.3 · 25 minutes** · Prerequisites: [33.2 · Dependency, Association, Aggregation & Composition](../02-dependency-association-aggregation-composition/README.md).

> [!sixty]
> 1. **Inheritance**: solid line with a hollow triangle pointing at the parent (`Car` is a `Vehicle`).
> 2. **Realization**: dashed line with a hollow triangle pointing at an interface.
> 3. **Multiplicity** says how many: `1`, `0..1`, `*`, `1..*`.
> 4. A multiplicity is a rule your code must enforce, for example an order needs at least one line.
> 5. Read an arrow aloud as a sentence to check it.

> [!TIP]
> **Study pack** · [UML relationships · shared guide · PDF](/notes/lld-study-pack/oop-05-uml-class-diagram-relationships.pdf)

## Roadmap

The last two relationships describe **kinds**: a class is a kind of another class (inheritance), or promises what an interface demands (realization). Multiplicity then puts numbers on the lines, and those numbers are rules your code has to enforce.

After this lecture you will be able to:

- draw inheritance and realization with the right arrow
- say which arrow points at which class
- write multiplicity as `1`, `0..1`, `*` or `1..*`
- turn a multiplicity into a check in code
- read a diagram aloud, one line per sentence

> [!key] **A number on a line is a rule.** "An order has `1..*` lines" means your code must refuse an order with none.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then change `len(self.lines) < 1` to `< 0` and watch the empty order pass.

## A puzzle: a rule that came from a number on a line

A `Car` extends `Vehicle`. A `Report` has a `print_me` method and is tested against a Protocol. An `Order` with multiplicity `1..*` is validated empty and then with a line. What do you see?

```python
from typing import Protocol, runtime_checkable


class Vehicle:
    pass


class Car(Vehicle):
    pass


@runtime_checkable
class Printable(Protocol):
    def print_me(self) -> str: ...


class Report:                                   # realizes Printable without inheriting it
    def print_me(self):
        return "report"


print(issubclass(Car, Vehicle), issubclass(Vehicle, Car))
print(isinstance(Report(), Printable))


class Order:
    def __init__(self):
        self.lines = []                         # multiplicity: 1 order has 1..* lines

    def add_line(self, line):
        self.lines.append(line)

    def validate(self):
        if len(self.lines) < 1:
            raise ValueError("an order needs at least 1 line")
        return True


o = Order()
try:
    o.validate()
except ValueError as e:
    print(e)
o.add_line("pen")
print(o.validate())
```

<details>
<summary>Answer</summary>

```text
True False
True
an order needs at least 1 line
True
```

Inheritance goes one way: a car is a vehicle (`True`) but a vehicle is not necessarily a car (`False`). `Report` realizes `Printable` without inheriting it, so the check is `True`. The multiplicity `1..*` becomes a rule: the empty order raises `an order needs at least 1 line`, and after adding one line it validates (`True`).

</details>


## 8. Inheritance (generalisation): "A is a kind of B"

| | |
| :--- | :--- |
| **Arrow** | solid line with a **hollow triangle** at the parent, `Parent <\|-- Child` |
| **Meaning** | Child **is a** Parent. It inherits attributes and methods and may override them. |
| **Lifecycle question** | None. It is a relation between *classes*, not between objects. One object is both. |
| **Real world** | A car is a vehicle. A bicycle is a vehicle. |
| **In code** | `class Car(Vehicle)` in Python, `class Car : Vehicle` in C#. |

```mermaid
classDiagram
  class Vehicle {
    #int wheels
    +describe() String
  }
  class Car {
    +describe() String
  }
  class Bicycle
  Vehicle <|-- Car
  Vehicle <|-- Bicycle
```

````carousel
```python
class Vehicle:
    def __init__(self, wheels: int) -> None:
        self._wheels = wheels

    def describe(self) -> str:
        return f"A vehicle with {self._wheels} wheels"


class Car(Vehicle):
    def __init__(self) -> None:
        super().__init__(4)

    def describe(self) -> str:                  # override
        return "A car. " + super().describe()


class Bicycle(Vehicle):
    def __init__(self) -> None:
        super().__init__(2)


for v in (Car(), Bicycle()):
    print(v.describe())
print(isinstance(Car(), Vehicle))   # True: a Car IS a Vehicle
```

<!-- slide -->

```csharp
public class Vehicle
{
    protected readonly int Wheels;
    public Vehicle(int wheels) => Wheels = wheels;

    public virtual string Describe() => $"A vehicle with {Wheels} wheels";
}

public class Car : Vehicle
{
    public Car() : base(4) { }

    public override string Describe() => "A car. " + base.Describe();
}

public class Bicycle : Vehicle
{
    public Bicycle() : base(2) { }
}
```
````

**The "is-a" test.** Say it aloud: *"A Car is a Vehicle."* True. *"A Stack is a List."* Only if a stack can do everything a list can, which it cannot. Then use composition (a stack **has** a list).

> [!TIP]
> **Common mistake:** Inheriting just to reuse code (`class Order(list)`). Inherit when the child can stand in anywhere the parent is expected. Otherwise hold the other class as a field. Practice: [UML: Inheritance](/practice/code/uml-inheritance-vehicles/).


## 9. Realization: "A promises what B demands"

| | |
| :--- | :--- |
| **Arrow** | **dotted** line with a **hollow triangle** at the interface, `Interface <\|.. Class` |
| **Meaning** | The class **implements** the interface: it keeps the promise. |
| **Lifecycle question** | None. It is a relation between types. |
| **Real world** | A plug socket (interface) and every device that fits it. |
| **In code** | Python: an abstract base class or a `Protocol`. C#: `class Pdf : IPrintable`. |

```mermaid
classDiagram
  class Printable {
    <<interface>>
    +print() String
  }
  class Invoice {
    +print() String
  }
  class Photo {
    +print() String
  }
  Printable <|.. Invoice
  Printable <|.. Photo
```

**How do you show an interface?** Two ways: put `<<interface>>` above the name, or draw it as a small circle (a "lollipop") on the class. Mermaid uses the stereotype.

````carousel
```python
from abc import ABC, abstractmethod


class Printable(ABC):               # <<interface>>
    @abstractmethod
    def print(self) -> str: ...


class Invoice(Printable):           # realization
    def print(self) -> str:
        return "Invoice #1"


class Photo(Printable):
    def print(self) -> str:
        return "Photo of a cat"


def print_all(items: list[Printable]) -> None:
    for item in items:                # depends on the interface only
        print(item.print())


print_all([Invoice(), Photo()])
```

<!-- slide -->

```csharp
public interface IPrintable            // <<interface>>
{
    string Print();
}

public class Invoice : IPrintable      // realization
{
    public string Print() => "Invoice #1";
}

public class Photo : IPrintable
{
    public string Print() => "Photo of a cat";
}

public static class Printing
{
    public static void PrintAll(IEnumerable<IPrintable> items)
    {
        foreach (var item in items) Console.WriteLine(item.Print());
    }
}
```
````

> [!TIP]
> **Common mistake:** Drawing a solid line with a triangle (inheritance) to an interface. Interface means **dotted**. Practice: [UML: Interface and Realization](/practice/code/uml-realization-printable/).


## 10. The strength ladder and multiplicity

### Strength ladder: from weakest to strongest

```text
Dependency   ..>    A uses B for one call           (weakest: no field)
Association  -->    A keeps a reference to B
Aggregation  o--    A has B as a part, B survives
Composition  *--    A owns B, B dies with A         (strongest whole-part)
Inheritance  <|--   A is a B                        (a different axis: tightest)
Realization  <|..   A keeps B's promise             (loose: depends on a contract)
```

**Rule:** always draw the **weakest** line that is true. Weaker coupling is easier to change.

### Multiplicity: how many?

| Written | Means | In code |
| :---: | :--- | :--- |
| `1` | exactly one | A **required** argument or field, never null |
| `0..1` | zero or one | An **optional** field: `Optional` / `X \| None` / `X?` |
| `*` or `0..*` | zero or many | A **list** that may be empty |
| `1..*` | one or many | A **list** that must not be empty (check in the constructor) |
| `2..5` | between two and five | A list with a validated size |

Read multiplicity **at the far end**: `Customer "1" --> "0..*" Order` says *one customer has zero or many orders*, and *each order belongs to one customer*.

````carousel
```python
from __future__ import annotations


class Address:
    def __init__(self, city: str) -> None:
        self.city = city


class OrderLine:
    def __init__(self, sku: str, qty: int) -> None:
        self.sku = sku
        self.qty = qty


class Order:
    def __init__(self, customer: str, lines: list[OrderLine],
                 note: str | None = None) -> None:
        if not lines:                                  # 1..*  -> must not be empty
            raise ValueError("an order needs at least one line")
        self.customer = customer                        # 1     -> required
        self.note = note                                # 0..1  -> may be None
        self.lines = list(lines)                        # *     -> a list


o = Order("Amy", [OrderLine("A1", 2)])
print(len(o.lines), o.note)
try:
    Order("Amy", [])
except ValueError as e:
    print("rejected:", e)
```

<!-- slide -->

```csharp
public class OrderLine
{
    public string Sku { get; }
    public int Qty { get; }
    public OrderLine(string sku, int qty) { Sku = sku; Qty = qty; }
}

public class Order
{
    public string Customer { get; }                  // 1    -> required
    public string? Note { get; }                     // 0..1 -> nullable
    private readonly List<OrderLine> _lines;         // *    -> a list

    public Order(string customer, IEnumerable<OrderLine> lines, string? note = null)
    {
        _lines = lines.ToList();
        if (_lines.Count == 0)                       // 1..* -> must not be empty
            throw new ArgumentException("an order needs at least one line");
        Customer = customer;
        Note = note;
    }

    public IReadOnlyList<OrderLine> Lines => _lines;
}
```
````

Practice: [UML: Multiplicity](/practice/code/uml-multiplicity-order-lines/).


## 11. How to decide: aggregation or composition?

Use two questions. Ask both.

1. **Lifecycle test.** *"If I delete the whole, should the part be deleted too?"* Yes: composition. No: aggregation or association.
2. **Ownership test.** *"Can the part belong to two wholes at the same time, or be moved to another whole?"* Yes: **not** composition. No (exactly one owner): composition.

```mermaid
flowchart TD
  A["Does A keep a field of B?"] -->|no| D["Dependency"]
  A -->|yes| B(["Is B a part of A?"])
  B -->|no| C["Association"]
  B -->|yes| E(["Does B die with A and have one owner?"])
  E -->|yes| F["Composition"]
  E -->|no| G["Aggregation"]
```

### Ten labelled examples

| # | Whole and part | Lifecycle test | Ownership test | Answer |
| :-: | :--- | :--- | :--- | :--- |
| 1 | House and Room | Rooms vanish with the house | One house | **Composition** |
| 2 | Order and OrderLine | Lines make no sense without the order | One order | **Composition** |
| 3 | Team and Player | Players survive | Players change teams | **Aggregation** |
| 4 | Library and Book | Books can be given away | Can move libraries | **Aggregation** |
| 5 | Car and Engine | Depends. A factory design: engine built into the car | One car | **Composition** (or aggregation in a repair-shop model where engines are swapped) |
| 6 | University and Department | Departments close with the university | One university | **Composition** |
| 7 | Department and Professor | Professors survive | Can move | **Aggregation** |
| 8 | Student and Course | Both live apart | Many to many | **Association** (not a whole-part) |
| 9 | Playlist and Song | Songs survive | In many playlists | **Aggregation** |
| 10 | Customer and Order | Orders are kept for audit, even if a customer account is closed | Order belongs to one customer | **Association** |

Example 5 shows the real answer: **it depends on the model**. The diagram records *your* design decision. Say your reasoning aloud and an interviewer will accept either.

> [!NOTE]
> **Shortcut for code.** If the whole's constructor does `new Part(...)` and no outside code ever holds a part, you have composition. If parts come in through the constructor or an `add` method, you have aggregation (or association).

Practice: [UML: Choose the Relationship](/practice/code/uml-choose-the-relationship/).


## 12. Reading a diagram aloud

Turn every line into one plain sentence. Do this for every diagram you draw.

```mermaid
classDiagram
  direction LR
  class Customer
  class Order
  class OrderLine
  class Product
  Customer "1" --> "0..*" Order : places
  Order "1" *-- "1..*" OrderLine : contains
  OrderLine "*" --> "1" Product : refers to
```

| Line | Say it |
| :--- | :--- |
| `Customer "1" --> "0..*" Order : places` | "One customer places zero or more orders. The customer knows its orders." |
| `Order "1" *-- "1..*" OrderLine` | "An order owns one or more lines. Delete the order and its lines go too." |
| `OrderLine "*" --> "1" Product` | "Each line refers to exactly one product. Many lines may refer to the same product. The product lives on if the line is deleted." |

If you cannot say the sentence, the line is wrong or missing something.


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[UML: Parse a Multiplicity and Check a Count](/practice/code/uml-multiplicity-ranges/):** turn 1, 0..1, * and 2..5 into rules.
- **[UML: Parse a Mermaid Relation Line](/practice/code/uml-parse-mermaid-relation/):** source, kind, target, both multiplicities and the label.
- **[UML: Say the Relationship Out Loud](/practice/code/uml-relationships-read-aloud/):** turn relationship tuples into the sentences you would say.

More practice on the same ideas:

- **[UML Inheritance: Vehicles](/practice/code/uml-inheritance-vehicles/):** draw an is-a hierarchy.
- **[UML Realization: Printable](/practice/code/uml-realization-printable/):** a class that meets an interface.
- **[UML Multiplicity: Orders and Lines](/practice/code/uml-multiplicity-order-lines/):** turn a count into a rule.
- **[UML: Pick the Right Relationship](/practice/code/uml-choose-the-relationship/):** choose between all six.

For more practice, take the full quiz set [UML: inheritance, realization and multiplicity](/practice/quiz/uml-inheritance-realization-multiplicity/) (16 questions).

## What you'd say in two minutes

> "Inheritance is a solid line with a hollow triangle pointing at the parent, used for a real is-a. Realization is the same triangle on a dotted line, pointing at the interface a class implements. Multiplicity goes at the ends of a line: `1` exactly one, `0..1` optional, `*` zero or many, `1..*` at least one. I treat each number as a rule the code must enforce, for example an order needs at least one line. Then I read every line aloud as a sentence to check it."

## One-page cheat sheet

```text
INHERITANCE  P <|-- C    solid line, hollow triangle at the parent
REALIZATION  I <|.. C    dotted line, hollow triangle at the interface
MULTIPLICITY 1 exactly one | 0..1 optional | * zero or more | 1..* at least one
AS CODE      1..* -> list must not be empty;  0..1 -> None allowed
READ ALOUD   "A Car is a Vehicle"   "An Order has one or more Lines"
ORDER        weakest true line first; inheritance only for a real is-a
```

## Check yourself

> [!check]
> - I can draw inheritance and realization with the right arrow
> - I can say which arrow points at which class
> - I can write multiplicity as `1`, `0..1`, `*` or `1..*`
> - I can turn a multiplicity into a check in code
> - I can read a diagram aloud, one line per sentence

> [!cheatsheet] Inheritance, Realization & Multiplicity — Master Cheat Sheet
> ### 1. Inheritance vs. Realization
> - **Inheritance (`Parent <|-- Child`):** Solid line with hollow triangle at the parent; true *is-a* specialization (`Car` is a `Vehicle`).
> - **Realization (`Interface <|.. Class`):** Dotted line with hollow triangle at the `<<interface>>`; class fulfills a contract (`Invoice` implements `Printable`).
>
> ### 2. Multiplicity & Code Rules
> - **`1`:** Required field/argument, never null.
> - **`0..1`:** Optional/nullable (`X | None` / `X?`).
> - **`*` / `0..*`:** List that may be empty.
> - **`1..*`:** Non-empty list—enforce in constructor (raise if empty).
>
> ### 3. Verification Checklist
> - [ ] Run the *is-a* substitutability test before using inheritance (otherwise compose)
> - [ ] Use a dotted triangle (`<|..`) for interfaces, never a solid inheritance line
> - [ ] Enforce every `1..*` or bounded range (`2..5`) in constructor/mutator validation
> - [ ] Read every diagram line aloud as a plain sentence to verify direction and multiplicity

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Inheritance, Realization & Multiplicity Quiz](/practice/quiz/lld-uml-03-inheritance-multiplicity/).

<details>
<summary><strong>1. How do the UML arrows for inheritance and realization differ?</strong></summary>

Both use a hollow triangle pointing at the supertype, but <strong>inheritance</strong> uses a <strong>solid line</strong> (<code>Parent &lt;|-- Child</code>) while <strong>realization</strong> uses a <strong>dotted line</strong> (<code>Interface &lt;|.. Class</code>).
</details>

<details>
<summary><strong>2. Why should <code>Stack</code> NOT inherit from <code>List</code> even though a stack can reuse list methods?</strong></summary>

Inheritance models a true <em>is-a</em> relationship where the child can stand in anywhere the parent is expected. A <code>Stack</code> cannot safely expose arbitrary list operations like <code>insert(0, x)</code>, so it should use composition instead.
</details>

<details>
<summary><strong>3. How does a multiplicity of <code>1..*</code> translate into constructor code?</strong></summary>

It becomes a validation rule: the constructor must check that the collection is non-empty (e.g., <code>if not lines: raise ValueError(...)</code>) and reject an empty list.
</details>

<details>
<summary><strong>4. In <code>Customer "1" --&gt; "0..*" Order</code>, how do you read the multiplicity?</strong></summary>

Read multiplicity at the far end: one <code>Customer</code> places zero or many <code>Order</code>s, and each <code>Order</code> belongs to exactly one <code>Customer</code>.
</details>

<details>
<summary><strong>5. What two questions decide between aggregation and composition when a class holds parts?</strong></summary>

1) <strong>Lifecycle test:</strong> if the whole is deleted, do the parts die too? 2) <strong>Ownership test:</strong> does each part belong to at most one whole? "Yes" to both means composition; otherwise aggregation.
</details>

<details>
<summary><strong>6. What does it mean if you cannot read a UML relationship line aloud as a clear sentence?</strong></summary>

It signals that the arrow direction, relationship type, or multiplicity is wrong or underspecified—fix the line before writing code.
</details>

---

## Summary

- **Inheritance (`<|--`)** models a true *is-a* hierarchy with a solid line and hollow triangle at the parent; prefer composition when inheriting solely for code reuse.
- **Realization (`<|..`)** connects an implementing class to an `<<interface>>` (or `ABC`/`Protocol`) with a dotted line and hollow triangle.
- **Multiplicity** (`1`, `0..1`, `*`, `1..*`) encodes domain invariants that must be enforced in constructors and mutators.
- **Reading aloud** and applying the **lifecycle + ownership** flowchart ensures every line on the diagram represents the weakest accurate coupling.

## Go deeper on the site

- [33.2 · Dependency, Association, Aggregation & Composition](../02-dependency-association-aggregation-composition/README.md): the previous lecture
- [33.4 · Requirements to UML & Sequence Diagrams](../04-requirements-to-uml-and-sequence-diagrams/README.md): the next lecture
- [Track 33 overview](../README.md)

## Further reading

- [UML class diagrams](https://www.uml-diagrams.org/class-diagrams-overview.html)
- [Mermaid class diagrams](https://mermaid.js.org/syntax/classDiagram.html)
- [abc: Abstract Base Classes](https://docs.python.org/3/library/abc.html)

## Next

**[33.4 · Requirements to UML & Sequence Diagrams](../04-requirements-to-uml-and-sequence-diagrams/README.md)**: turn a written requirement into a diagram and a sequence diagram.
