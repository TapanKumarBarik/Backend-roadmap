> **Track:** [33 · UML Class Diagram Relationships](../README.md) · **Part 3 of 5**

# 33.3 · Inheritance, Realization & Multiplicity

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

---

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

---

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

---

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

---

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

---



---

**Next:** [33.4 · Requirements to UML & Sequence Diagrams](../04-requirements-to-uml-and-sequence-diagrams/README.md)
