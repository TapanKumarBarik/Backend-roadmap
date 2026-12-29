> **Track:** [33 · UML Class Diagram Relationships](../README.md) · **Part 4 of 5**

# 33.4 · Requirements to UML & Sequence Diagrams

<!-- hero: lld -->
**Low-Level Design · Lecture 33.4 · 30 minutes** · Prerequisites: [33.3 · Inheritance, Realization & Multiplicity](../03-inheritance-realization-and-multiplicity/README.md).

> [!sixty]
> 1. Read the requirements: **nouns** become classes, **verbs** become methods, "has" becomes a relationship.
> 2. Keep only what the requirements mention; extra classes are noise.
> 3. A **sequence diagram** shows one scenario: who calls whom, in order.
> 4. Class diagrams show structure; sequence diagrams show behaviour over time.
> 5. Mermaid text can be generated from a simple model, so the diagram stays honest.

> [!TIP]
> **Study pack** · [UML relationships · shared guide · PDF](/notes/lld-study-pack/oop-05-uml-class-diagram-relationships.pdf)

## Roadmap

In an interview you rarely get a diagram; you get a paragraph. The noun-and-verb method turns it into classes and relationships in a few minutes, and a **sequence diagram** then shows one scenario over time.

After this lecture you will be able to:

- pick the nouns of a requirement as candidate classes
- turn verbs into methods and "has" into a relationship
- leave out classes the requirement never mentions
- draw one scenario as a sequence diagram
- generate diagram text from a simple model

> [!key] **Nouns become classes, verbs become methods, "has" becomes a relationship.** Keep only what the requirement mentions.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then add a `Loan` class with a "has" link and run `to_mermaid` again.

## A puzzle: a diagram generated from the requirements

A small model lists classes, attributes, methods and "has" links for a library. A function turns it into Mermaid class syntax, and a list holds a borrow scenario. What is printed?

```python
requirements = {
    "Library": {"attrs": [], "methods": ["lend", "return_book"], "has": ["Book", "Member"]},
    "Book": {"attrs": ["title"], "methods": [], "has": []},
    "Member": {"attrs": ["name"], "methods": ["borrow"], "has": []},
}


def to_mermaid(model):
    lines = ["classDiagram"]
    for name, spec in model.items():
        lines.append(f"  class {name} {{")
        lines += [f"    +{a}" for a in spec["attrs"]]
        lines += [f"    +{m}()" for m in spec["methods"]]
        lines.append("  }")
    for name, spec in model.items():
        for part in spec["has"]:
            lines.append(f"  {name} o-- {part}")
    return "\n".join(lines)


print(to_mermaid(requirements))
sequence = ["Member->Library: borrow(book)", "Library->Book: check_available()", "Book-->Library: ok", "Library-->Member: loan"]
print(len(sequence), sequence[0].split(":")[0])
```

<details>
<summary>Answer</summary>

```text
classDiagram
  class Library {
    +lend()
    +return_book()
  }
  class Book {
    +title
  }
  class Member {
    +name
    +borrow()
  }
  Library o-- Book
  Library o-- Member
4 Member->Library
```

The generator prints a `classDiagram` with `Library` (methods `lend`, `return_book`), `Book` (attribute `title`) and `Member` (attribute `name`, method `borrow`), plus two aggregation lines (`Library o-- Book` and `Library o-- Member`). The sequence has `4` messages and the first one is sent by `Member->Library`. The diagram is derived from the same model, so it cannot drift from it.

</details>


## 13. From a requirements paragraph to a diagram (the noun and verb method)

**Method.**

1. Read the paragraph. **Underline the nouns**: candidate classes.
2. **Underline the verbs**: candidate methods, and also hints of relationships.
3. Throw away nouns that are only **attributes** (name, price, date) or are outside the system.
4. For each pair, ask the two questions: *keep or use?* *die together?* Pick the arrow.
5. Add multiplicity. Add `<<interface>>` where behaviour varies.
6. Write the code from the diagram. Check it reads back to the same diagram.

### Worked example: a small online shop

> *A **customer** places **orders**. An order has one or more **lines**; each line is for a **product** and a **quantity**. An order is **paid** with a **payment method**: card or cash. The order can **calculate its total**. A customer keeps several **addresses**.*

**Step 1 and 2: nouns and verbs.**

| Noun | Decision |
| :--- | :--- |
| customer | class `Customer` |
| order | class `Order` |
| line | class `OrderLine` |
| product | class `Product` |
| quantity | attribute of `OrderLine` |
| payment method (card, cash) | interface `PaymentMethod` with two classes |
| total | method `total()` on `Order` |
| address | class `Address` |

| Verb | Becomes |
| :--- | :--- |
| places | `Customer` knows its orders |
| has lines | `Order` owns `OrderLine` |
| is for a product | `OrderLine` refers to `Product` |
| is paid | `Order.pay(method)`: a dependency on `PaymentMethod` |
| calculate total | `Order.total()` |

**Step 4: pick each arrow.**

| Pair | Questions | Arrow |
| :--- | :--- | :--- |
| Customer, Order | Keeps? Yes. Dies together? No (audit) | association `-->` |
| Order, OrderLine | Part? Yes. Dies together? Yes | composition `*--` |
| OrderLine, Product | Keeps? Yes. Dies together? No | association `-->` |
| Order, PaymentMethod | Only a parameter of `pay` | dependency `..>` |
| Card/Cash, PaymentMethod | Implements | realization `<\|..` |
| Customer, Address | Part? Yes. One owner, dies together | composition `*--` |

**Step 5: the diagram.**

**Customer, Address, and Order:**

```mermaid
classDiagram
  direction TB
  class Customer {
    -String name
  }
  class Address {
    -String city
  }
  class Order {
    +total() int
    +pay(PaymentMethod m) String
  }
  Customer "1" --> "0..*" Order : places
  Customer "1" *-- "0..*" Address
```

**Order, OrderLine, and Product:**

```mermaid
classDiagram
  direction LR
  class Order {
    +total() int
    +pay(PaymentMethod m) String
  }
  class OrderLine {
    -int qty
  }
  class Product {
    -String name
    -int priceCents
  }
  Order "1" *-- "1..*" OrderLine
  OrderLine "*" --> "1" Product
```

**Payment Strategy:**

```mermaid
classDiagram
  direction TB
  class PaymentMethod {
    <<interface>>
    +pay(int cents) String
  }
  class CardPayment {
    +pay(int cents) String
  }
  class CashPayment {
    +pay(int cents) String
  }
  class Order {
    +pay(PaymentMethod m) String
  }
  PaymentMethod <|.. CardPayment
  PaymentMethod <|.. CashPayment
  Order ..> PaymentMethod : uses
```

(Two small diagrams are easier to read than one big one. Split by theme.)

**Step 6: the code.**

````carousel
```python
from __future__ import annotations
from abc import ABC, abstractmethod


class PaymentMethod(ABC):                       # <<interface>>
    @abstractmethod
    def pay(self, cents: int) -> str: ...


class CardPayment(PaymentMethod):
    def __init__(self, last4: str) -> None:
        self._last4 = last4

    def pay(self, cents: int) -> str:
        return f"Paid {cents} by card ending {self._last4}"


class CashPayment(PaymentMethod):
    def pay(self, cents: int) -> str:
        return f"Paid {cents} in cash"


class Product:
    def __init__(self, name: str, price_cents: int) -> None:
        self.name = name
        self.price_cents = price_cents


class OrderLine:
    def __init__(self, product: Product, qty: int) -> None:
        self._product = product                  # association: field
        self._qty = qty

    def subtotal(self) -> int:
        return self._product.price_cents * self._qty


class Order:
    def __init__(self, items: list[tuple[Product, int]]) -> None:
        if not items:
            raise ValueError("an order needs at least one line")
        # composition: the order creates its own lines
        self._lines = [OrderLine(p, q) for p, q in items]

    def total(self) -> int:
        return sum(line.subtotal() for line in self._lines)

    def pay(self, method: PaymentMethod) -> str:   # dependency: parameter only
        return method.pay(self.total())


class Address:
    def __init__(self, city: str) -> None:
        self.city = city


class Customer:
    def __init__(self, name: str, cities: list[str]) -> None:
        self.name = name
        self._addresses = [Address(c) for c in cities]   # composition
        self._orders: list[Order] = []                    # association

    def place(self, order: Order) -> None:
        self._orders.append(order)

    def order_count(self) -> int:
        return len(self._orders)


pen = Product("Pen", 150)
book = Product("Book", 1200)
order = Order([(pen, 2), (book, 1)])
amy = Customer("Amy", ["Pune"])
amy.place(order)
print(order.total(), amy.order_count())
print(order.pay(CardPayment("4242")))
print(order.pay(CashPayment()))
```

<!-- slide -->

```csharp
public interface IPaymentMethod
{
    string Pay(int cents);
}

public class CardPayment : IPaymentMethod
{
    private readonly string _last4;
    public CardPayment(string last4) => _last4 = last4;
    public string Pay(int cents) => $"Paid {cents} by card ending {_last4}";
}

public class CashPayment : IPaymentMethod
{
    public string Pay(int cents) => $"Paid {cents} in cash";
}

public record Product(string Name, int PriceCents);

public class OrderLine
{
    private readonly Product _product;          // association: field
    private readonly int _qty;

    public OrderLine(Product product, int qty)
    {
        _product = product;
        _qty = qty;
    }

    public int Subtotal() => _product.PriceCents * _qty;
}

public class Order
{
    private readonly List<OrderLine> _lines;

    public Order(IEnumerable<(Product Product, int Qty)> items)
    {
        // composition: the order creates its own lines
        _lines = items.Select(i => new OrderLine(i.Product, i.Qty)).ToList();
        if (_lines.Count == 0)
            throw new ArgumentException("an order needs at least one line");
    }

    public int Total() => _lines.Sum(l => l.Subtotal());

    // dependency: the payment method is a parameter only
    public string Pay(IPaymentMethod method) => method.Pay(Total());
}

public class Address
{
    public string City { get; }
    public Address(string city) => City = city;
}

public class Customer
{
    public string Name { get; }
    private readonly List<Address> _addresses;              // composition
    private readonly List<Order> _orders = new();           // association

    public Customer(string name, IEnumerable<string> cities)
    {
        Name = name;
        _addresses = cities.Select(c => new Address(c)).ToList();
    }

    public void Place(Order order) => _orders.Add(order);
    public int OrderCount() => _orders.Count;
}
```
````

Notice how each arrow shows up in the code: **dependency** = parameter, **association** = field set from outside, **composition** = `new` inside the constructor, **realization** = `extends` an interface.

**Extension point.** Requirement changes: "add gift cards." That is one new class realizing `PaymentMethod`; `Order.pay` and the diagram's existing lines do not change. "An order can have several shipments" means one new `Order *-- Shipment` composition with multiplicity `*`. If a change forces you to redraw old arrows, your first arrows were wrong.


## 14. From code back to a diagram

You will often get code and be asked to draw it. Use this table.

| You see in the code | Draw |
| :--- | :--- |
| `class A(B)` / `class A : B` where B is a class | `B <\|-- A` |
| `class A(B)` / `class A : IB` where B is an interface | `IB <\|.. A` |
| A field of type B, passed in | `A --> B` (or `o--` if it is a part) |
| A field of type `list[B]`, parts passed in | `A "1" o-- "*" B` |
| A field created with `new B()` inside A | `A *-- B` |
| B appears only in a parameter, local variable or return | `A ..> B` |
| Field type is a primitive (`int`, `str`) | An attribute in the box, no line |

### Exercise: read this and draw it

````carousel
```python
class Engine:
    def start(self) -> str:
        return "vroom"


class Driver:
    def __init__(self, name: str) -> None:
        self.name = name


class Garage:
    def inspect(self, car: "Car") -> str:
        return car.model


class Car:
    def __init__(self, model: str, driver: Driver) -> None:
        self.model = model
        self._engine = Engine()      # created inside
        self._driver = driver        # passed in

    def start(self) -> str:
        return self._engine.start()
```

<!-- slide -->

```csharp
public class Engine
{
    public string Start() => "vroom";
}

public class Driver
{
    public string Name { get; }
    public Driver(string name) => Name = name;
}

public class Garage
{
    public string Inspect(Car car) => car.Model;
}

public class Car
{
    public string Model { get; }
    private readonly Engine _engine = new();   // created inside
    private readonly Driver _driver;           // passed in

    public Car(string model, Driver driver)
    {
        Model = model;
        _driver = driver;
    }

    public string Start() => _engine.Start();
}
```
````

**Answer:** `Car *-- Engine` (created inside), `Car --> Driver` (passed in, kept), `Garage ..> Car` (parameter only).

```mermaid
classDiagram
  direction LR
  class Car
  class Engine
  class Driver
  class Garage
  Car "1" *-- "1" Engine
  Car "*" --> "1" Driver
  Garage ..> Car : inspects
```

Practice: [UML and Code: Mini Library](/practice/code/uml-library-capstone/).


## 15. A companion: the sequence diagram

A class diagram shows the **structure**. A **sequence diagram** shows **one scenario over time**: who calls whom, in what order. Use it for "what happens when the user pays?".

- Each participant has a vertical **lifeline**.
- `->>` is a call. `-->>` is a reply.
- Time flows **down**.

```mermaid
sequenceDiagram
  participant C as Customer
  participant O as Order
  participant P as PaymentMethod
  C->>O: pay(card)
  O->>O: total()
  O->>P: pay(cents)
  P-->>O: "Paid ..."
  O-->>C: receipt
```

Read it: *The customer asks the order to pay with a card. The order works out its total. It asks the payment method to pay that amount. The payment method answers, and the order returns a receipt.*

Every arrow in the sequence diagram must match a **method** on the class diagram. If the order calls `P.pay()`, then `PaymentMethod` must list `pay()`. That is the best check you have that both diagrams agree.


## 16. Common mistakes and anti-patterns

| Mistake | Why it hurts | Fix |
| :--- | :--- | :--- |
| Every association drawn as a plain line | Reader cannot tell field from parameter | Use `-->` with direction, and `..>` for parameters |
| Everything is composition | Hides the real lifecycle; hard to reuse parts | Apply the lifecycle and ownership tests |
| Aggregation everywhere "just in case" | The diamond carries no information | Use plain association unless there is a real whole-part |
| Both directions drawn without need | Two things to keep in sync | One direction by default |
| No multiplicity | `1` or many? Nobody knows | Add `1`, `0..1`, `*`, `1..*` |
| Getters and setters in boxes | Noise hides the behaviour | Show only the methods that carry the story |
| Too many classes (20+ on the board) | Reader gets lost | Split by theme. 5 to 8 boxes per diagram |
| Inheritance used only for code reuse | Breaks substitution | Compose instead |
| Solid triangle line to an interface | Wrong arrow | Dotted line with hollow triangle |
| Diagram and code disagree | The diagram is a lie | Redraw from the code, or fix the code |
| Drawing `Customer --> String` | Primitives are attributes | Put `name : String` inside the box |


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[UML: Write the Mermaid Class Diagram From a Spec](/practice/code/uml-mermaid-class-diagram/):** classes, members and relations with multiplicities and labels.
- **[UML: Write a Sequence Diagram From a Call Trace](/practice/code/uml-sequence-from-trace/):** calls and returns with participants and activation bars.
- **[UML: Does the Diagram Still Match the Code?](/practice/code/uml-diagram-drift-check/):** list every stale or missing class, attribute and method.

More practice on the same ideas:

- **[UML Capstone: Library System](/practice/code/uml-library-capstone/):** requirements to a whole diagram.
- **[UML: Pick the Right Relationship](/practice/code/uml-choose-the-relationship/):** choose the arrow.
- **[UML: One Class, Two Objects](/practice/code/uml-class-and-objects/):** the class box.
- **[UML Multiplicity: Orders and Lines](/practice/code/uml-multiplicity-order-lines/):** counts and rules.

For more practice, take the full quiz set [UML: from requirements to class and sequence diagrams](/practice/quiz/uml-requirements-to-class-sequence/) (16 questions).

## What you'd say in two minutes


> "A class diagram has boxes for classes and lines for relationships. I draw the weakest line that is true. If a class only takes another as a parameter, that is a **dependency**, a dotted arrow. If it keeps a reference in a field, that is an **association**, a solid arrow, with multiplicity. If the reference is a *part of a whole* and the part can live on its own, like players in a team, that is **aggregation**, a hollow diamond. If the whole creates the part and the part dies with it, like rooms in a house, that is **composition**, a filled diamond. **Inheritance** is a solid line with a hollow triangle, for a real is-a. **Realization** is the same triangle on a dotted line, for a class that implements an interface. I add multiplicity at the ends and read every line back as a sentence. In code: composition means the whole does `new Part()`; aggregation means the parts are passed in; dependency means the other class is only a parameter."

## One-page cheat sheet


| Relationship | Mermaid | Line look | Lifecycle | In code | Example |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Dependency | `A ..> B` | dotted, open arrow | none | parameter / local | Printer uses Report |
| Association | `A --> B` | solid, open arrow | independent | field set from outside | Student and Course |
| Aggregation | `A o-- B` | hollow diamond | parts outlive whole | list, parts passed in | Team and Player |
| Composition | `A *-- B` | filled diamond | parts die with whole | `new` in constructor | House and Room |
| Inheritance | `P <\|-- C` | solid, hollow triangle | n/a | `class C(P)` / `C : P` | Car is a Vehicle |
| Realization | `I <\|.. C` | dotted, hollow triangle | n/a | implements interface | Invoice is Printable |

| Multiplicity | Meaning | Code |
| :---: | :--- | :--- |
| `1` | exactly one | required field |
| `0..1` | optional | `None` / `null` allowed |
| `*` | zero or many | list |
| `1..*` | at least one | non-empty list |

| Visibility | `+` public | `-` private | `#` protected | `~` package |
| :--- | :---: | :---: | :---: | :---: |

## Check yourself

> [!check]
> - I can pick the nouns of a requirement as candidate classes
> - I can turn verbs into methods and "has" into a relationship
> - I can leave out classes the requirement never mentions
> - I can draw one scenario as a sequence diagram
> - I can generate diagram text from a simple model

> [!cheatsheet] Requirements to UML & Sequence Diagrams — Master Cheat Sheet
> ### 1. Noun-and-Verb Extraction
> - **Nouns -> Classes or Attributes:** Domain entities become classes (`Order`, `Customer`); scalar values (`quantity`, `name`) become attributes inside boxes.
> - **Verbs -> Methods or Links:** Actions become methods (`Order.total()`); ownership/usage verbs (`has`, `places`, `uses`) become UML arrows.
> - **Varying Behaviour -> `<<interface>>`:** Extract an interface (e.g., `PaymentMethod`) where variants plug in.
>
> ### 2. Code-to-Diagram & Sequence Diagrams
> - **Code -> Diagram:** Parameter = `..>`; passed field = `-->` / `o--`; `new` inside constructor = `*--`; class extends = `<|--`; interface = `<|..`.
> - **Sequence Diagram:** Lifelines show one scenario over time (`->>` call, `-->>` reply); every call arrow must match a method on the class diagram.
>
> ### 3. Design & Interview Checklist
> - [ ] Keep diagrams focused (5–8 boxes per diagram, split by theme if larger)
> - [ ] Never draw arrows to primitives (`Customer --> String`); put primitives inside the box
> - [ ] Cross-check sequence diagram messages against class diagram methods so neither drifts

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Requirements to UML & Sequence Diagrams Quiz](/practice/quiz/lld-uml-04-requirements-sequence/).

<details>
<summary><strong>1. In the noun-and-verb method, how do you separate a class from an attribute?</strong></summary>

Nouns with their own behaviour or multiple fields become classes (e.g., <code>Order</code>, <code>Product</code>), while scalar values like <code>quantity</code> or <code>priceCents</code> become attributes inside a class box.
</details>

<details>
<summary><strong>2. In the online shop example, why is <code>Order ..&gt; PaymentMethod</code> a dependency while <code>Order *-- OrderLine</code> is composition?</strong></summary>

<code>Order.pay(method)</code> only receives <code>PaymentMethod</code> as a parameter for one call (dependency), whereas <code>Order</code> creates its <code>OrderLine</code> objects inside its constructor and owns their lifecycle (composition).
</details>

<details>
<summary><strong>3. When reading code back into a UML diagram, what does <code>self._engine = Engine()</code> inside <code>Car.__init__</code> indicate?</strong></summary>

Instantiating the part inside the whole's constructor without accepting it from outside indicates <strong>composition</strong> (<code>Car "1" *-- "1" Engine</code>).
</details>

<details>
<summary><strong>4. What is the difference between what a class diagram shows and what a sequence diagram shows?</strong></summary>

A class diagram shows static <strong>structure</strong> (classes, attributes, methods, relationships), while a sequence diagram shows dynamic <strong>behaviour over time</strong> for a single scenario (participants, lifelines, and ordered calls/replies).
</details>

<details>
<summary><strong>5. How do you verify that a sequence diagram and a class diagram agree?</strong></summary>

Every synchronous call arrow (<code>-&gt;&gt;</code>) targeting a participant in the sequence diagram must correspond to a method defined on that class (or interface) in the class diagram.
</details>

<details>
<summary><strong>6. Why should you split a 20-class diagram into smaller themed diagrams?</strong></summary>

A 20+ box diagram overwhelms readers. Splitting by theme (5–8 boxes each, such as Customer/Order vs. Payment Strategy) keeps each diagram readable and focused.
</details>

---

## Summary

- **Noun-and-verb extraction** turns requirements into candidate classes, scalar attributes, methods, and relationships while filtering out noise not mentioned in the spec.
- **Code-to-diagram mapping** translates parameters into `..>`, passed fields into `-->`/`o--`, internal `new` calls into `*--`, and inheritance/interfaces into `<|--`/`<|..`.
- **Sequence diagrams** trace one runtime scenario top-to-bottom using lifelines, `->>` calls, and `-->>` replies.
- **Diagram consistency** requires every sequence call to match a method on the class diagram and keeping diagrams small (5–8 boxes per view).

## Go deeper on the site

- [33.3 · Inheritance, Realization & Multiplicity](../03-inheritance-realization-and-multiplicity/README.md): the previous lecture
- [33.5 · Practice, Mini Library & Interview Q&A](../05-practice-mini-library-and-interview/README.md): the next lecture
- [Track 33 overview](../README.md)

## Further reading

- [Mermaid sequence diagrams](https://mermaid.js.org/syntax/sequenceDiagram.html)
- [Mermaid class diagrams](https://mermaid.js.org/syntax/classDiagram.html)
- [UML Distilled (Martin Fowler)](https://martinfowler.com/books/umlDistilled.html)

## Next

**[33.5 · Practice, Mini Library & Interview Q&A](../05-practice-mini-library-and-interview/README.md)**: a mini library you model, draw and code.
