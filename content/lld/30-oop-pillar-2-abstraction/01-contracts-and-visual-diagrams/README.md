> **Track:** [30 · OOP Pillar 2: Abstraction](../README.md) · **Part 1 of 4**

# 30.1 · Contracts, Side-by-Side Code & Visual Diagrams

<!-- hero: lld -->
**Low-Level Design · Lecture 30.1 · 35 minutes** · Prerequisites: [29.4 · Worked Cart, Wallet Mini-Project & Interview Q&A](../../29-oop-pillar-1-encapsulation/04-worked-cart-and-interview-prep/README.md).

> [!sixty]
> 1. An **abstraction** is a contract: what callers can do, without how.
> 2. An **ABC** enforces the contract when you try to create an object.
> 3. A **Protocol** describes the contract by shape; any class with the methods qualifies.
> 4. Callers write `store.load(uid)`; they never name `MemoryStorage`.
> 5. Keep contracts small: a Protocol with one method is easy to satisfy and to fake.

> [!TIP]
> **Study pack** · [Abstraction · shared guide · PDF](/notes/lld-study-pack/oop-02-abstraction.pdf)

## Roadmap

Encapsulation protects the inside of an object; abstraction decides what the outside sees. This lecture explains an abstraction as a contract (what callers can ask for, not how it is done), compares abstract classes, interfaces and Protocols in Python and C#, and gives you two diagrams to draw it.

After this lecture you will be able to:

- explain abstraction as a contract and tell it apart from encapsulation
- say what an abstract method, an abstract class, an interface and a Protocol are
- write an ABC and a Protocol in Python and an abstract class or interface in C#
- explain when "cannot instantiate" is enforced in each language
- draw the class diagram with `<<interface>>` and `<<abstract>>` and use the flowchart to pick a tool

> [!key] **A contract is smaller and simpler than the thing it hides.** Callers write `store.load(uid)`; they never name `MemoryStorage`.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Open [LLD Studio](/tools/lld-studio/) and draw `Shape`, `Circle` and `Printable` with the right arrows: inheritance solid, realization dashed.

## A puzzle: a storage that forgot to load

An abstract `Storage` needs `save` and `load`. One class implements only `save`. A function needs only `load`. What happens?

```python
from abc import ABC, abstractmethod
from typing import Protocol


class Storage(ABC):                        # a contract with required methods
    @abstractmethod
    def save(self, key, value): ...

    @abstractmethod
    def load(self, key): ...


class MemoryStorage(Storage):
    def __init__(self):
        self.d = {}

    def save(self, key, value):
        self.d[key] = value

    def load(self, key):
        return self.d.get(key)


class Half(Storage):
    def save(self, key, value):
        pass


try:
    Half()
except TypeError:
    print("contract broken: load() missing")


class Loader(Protocol):
    def load(self, key): ...


def read_user(store: Loader, uid):
    return store.load(uid) or "unknown"


m = MemoryStorage()
m.save("u1", "ann")
print(read_user(m, "u1"), read_user(m, "u2"))
```

<details>
<summary>Answer</summary>

```text
contract broken: load() missing
ann unknown
```

The half-implemented class cannot be created: `TypeError`, because `load` is still abstract. The function `read_user` asks for something with `load` only (a one-method Protocol), so `MemoryStorage` works and an unknown id falls back to `unknown`. The caller depends on the contract and never on the concrete class.

</details>

## 2. The concept

> [!key]
> **Abstraction** is the act of exposing only the **essential** operations of something and **hiding the details** of how they are done. The caller learns *what* it can ask for. It does not learn, and does not need to learn, *how* the answer is produced.

### 2.1 The car dashboard

You drive a car with a steering wheel, two pedals and a gear stick. That is the **abstraction**. You do not touch the fuel injectors, the spark timing or the gearbox oil pump.

- A petrol car, a diesel car and an electric car have **very different** engines.
- You can drive all three after five minutes, because the **dashboard is the same**.
- A mechanic can swap the engine and you do not need to relearn driving.

Software works the same way. The dashboard is the **contract**. The engine is the **implementation**. When callers only touch the dashboard, the engine can change.

### 2.2 Abstraction in one tiny example

You call `sorted(items)` every day. You do not know if it uses merge sort, insertion sort or something else. You only know "give me a sorted list". That is abstraction. The people who maintain Python can improve the algorithm and your code keeps working.

### 2.3 Abstraction vs encapsulation

Beginners mix these up, and interviewers love to ask about it. They are **related but different**.

| | **Abstraction** | **Encapsulation** |
| :--- | :--- | :--- |
| **Question it answers** | *What* should the outside world see? | *How* do we protect the inside? |
| **Main idea** | Hide **complexity** behind a simple contract | Hide **data** and guard it with rules |
| **Works at** | Design level (what the class promises) | Implementation level (fields, access modifiers) |
| **Typical tools** | Abstract classes, interfaces, protocols, good names | `private` / `_name`, properties, validation |
| **Failure looks like** | A leaky contract that exposes the how | A public field anyone can set to garbage |
| **Example** | `PaymentMethod.pay(amount)` | `_balance` cannot go below zero |
| **Short phrase** | "Show the essentials." | "Protect the internals." |

> Encapsulation is how you **build** the wall. Abstraction is deciding what the **window** looks like. You normally need both.

---

## 3. Explanation

### 3.1 Levels of abstraction

Abstraction is not only about classes. You use it at every size.

| Level | What is hidden | What the caller sees | Example |
| :--- | :--- | :--- | :--- |
| **Function** | The steps inside | A name, inputs and an output | `calculate_tax(order)` |
| **Class** | Fields and helper methods | A few public methods | `Cart.add(item)`, `Cart.total()` |
| **Module / package** | Many classes and files | A small public API (`__init__.py`, public types) | `requests.get(url)` |
| **Service** | Databases, queues, servers | A network contract (HTTP, gRPC) | `POST /payments` |

The same rule applies at each level: **the contract should be smaller and simpler than the thing it hides**. If the contract is as complicated as the implementation, you have not abstracted anything. You have just renamed it.

### 3.2 Four tools you will meet

People say "abstract thing" loosely. Four tools exist and they are not the same.

- **Abstract method.** A method with a name and a signature but **no body** (or a placeholder body). Subclasses *must* supply one.
- **Abstract class.** A class that is **incomplete on purpose**. It cannot be instantiated. It may mix abstract methods, concrete methods and state.
- **Interface.** A **pure contract**: a list of members a type promises to offer. No constructors, no instance state.
- **Protocol (Python only).** A contract checked by **shape**. If your class has the right methods, it matches, with no inheritance.

### 3.3 Comparison table: Python and C#

| Idea | Python | C# |
| :--- | :--- | :--- |
| **Abstract method** | `@abstractmethod` inside a class that inherits `ABC` | `abstract` keyword, no body: `public abstract double Area();` |
| **Abstract class** | `class Shape(ABC):` with at least one `@abstractmethod` | `public abstract class Shape` |
| **When is "cannot instantiate" enforced?** | At **runtime**: `TypeError` when you call `Shape()` | At **compile time**: error `CS0144` |
| **Forgetting to implement a method** | `TypeError` when you create the subclass instance | Compile error `CS0534` |
| **Interface** | No keyword. Use an ABC with only abstract methods, or a `Protocol` | `interface IShape { ... }` |
| **Structural ("duck") matching** | Yes: `typing.Protocol` (checked by tools like mypy; `@runtime_checkable` allows `isinstance`) | No. A class must declare `: IShape` |
| **Multiple inheritance of contracts** | Yes (any number of bases) | Many interfaces, but **one** base class |
| **State and constructors** | ABC can have both. Protocol should not | Abstract class: yes. Interface: no instance fields, no constructor |
| **Default bodies in the contract** | Normal concrete methods on an ABC | Abstract class concrete methods, or **default interface methods** (C# 8+) |
| **Duck typing, no declaration at all** | Works. Just call the method | Not possible with static types (only `dynamic`) |

Two warnings to remember:

1. In Python, `@abstractmethod` only works if the class uses `ABC` (or `metaclass=ABCMeta`). Without it, the decorator does **nothing** and the class can be created.
2. A C# default interface method is only reachable through the interface type, not through the class variable. It is useful for evolving a library, but it does not turn an interface into an abstract class.

---

## 4. Code: the contract, side by side

### 4.1 The four tools in code

````carousel
```python
from abc import ABC, abstractmethod
from typing import Protocol, runtime_checkable


class Greeter(ABC):  # nominal: a class must inherit to count
    @abstractmethod
    def greet(self, name: str) -> str: ...


@runtime_checkable
class CanGreet(Protocol):  # structural: the right shape is enough
    def greet(self, name: str) -> str: ...


class Duck:  # no inheritance at all
    def greet(self, name):
        return f"Quack, {name}"


class Polite(Greeter):
    def greet(self, name):
        return f"Hello, {name}"


print(isinstance(Duck(), CanGreet))    # shape matches
print(isinstance(Duck(), Greeter))     # did not inherit
print(isinstance(Polite(), Greeter))
print(isinstance(Polite(), CanGreet))
```
<!-- slide -->
```csharp
using System;

public interface IGreeter
{
    string Greet(string name);

    // Default interface method (C# 8+): has a body, no fields allowed
    string Shout(string name) => Greet(name).ToUpper() + "!";
}

public class Polite : IGreeter
{
    public string Greet(string name) => $"Hello, {name}";
}

public class Program
{
    public static void Main()
    {
        IGreeter g = new Polite();
        Console.WriteLine(g.Greet("Ana"));
        Console.WriteLine(g.Shout("Ana"));
        Console.WriteLine(new Polite() is IGreeter);
    }
}
```
````

**Expected output (Python):**

```text
True
False
True
True
```

**Expected output (C#):**

```text
Hello, Ana
HELLO, ANA!
True
```

Notice the Python `Duck` has no relationship with `Greeter`, yet it matches the `Protocol`. C# has no such thing: `Polite` had to write `: IGreeter`.

### 4.2 An abstract class and the exact errors

An abstract class is a blueprint with a hole in it. You must fill the hole in a subclass before you can build anything.

````carousel
```python
import math
from abc import ABC, abstractmethod


class Shape(ABC):
    @abstractmethod
    def area(self) -> float:
        """Every shape must say how to compute its area."""

    def describe(self) -> str:  # concrete method, shared by all
        return f"{type(self).__name__} with area {self.area():.2f}"


class Circle(Shape):
    def __init__(self, radius: float) -> None:
        self.radius = radius

    def area(self) -> float:
        return math.pi * self.radius ** 2


class Square(Shape):
    def __init__(self, side: float) -> None:
        self.side = side

    def area(self) -> float:
        return self.side ** 2


class Broken(Shape):  # forgot to implement area()
    pass


for shape in [Circle(1), Square(2)]:
    print(shape.describe())

for cls in (Shape, Broken):
    try:
        cls()
    except TypeError as error:
        print("TypeError:", error)
```
<!-- slide -->
```csharp
using System;

public abstract class Shape
{
    public abstract double Area();  // no body

    public string Describe() =>      // concrete, shared by all
        $"{GetType().Name} with area {Area():F2}";
}

public class Circle : Shape
{
    private readonly double _radius;
    public Circle(double radius) { _radius = radius; }
    public override double Area() => Math.PI * _radius * _radius;
}

public class Square : Shape
{
    private readonly double _side;
    public Square(double side) { _side = side; }
    public override double Area() => _side * _side;
}

// public class Broken : Shape { }          // CS0534: does not implement 'Shape.Area()'
// var s = new Shape();                     // CS0144: Cannot create an instance of the abstract type

public class Program
{
    public static void Main()
    {
        foreach (Shape shape in new Shape[] { new Circle(1), new Square(2) })
        {
            Console.WriteLine(shape.Describe());
        }
    }
}
```
````

**Expected output (Python 3.13):**

```text
Circle with area 3.14
Square with area 4.00
TypeError: Can't instantiate abstract class Shape without an implementation for abstract method 'area'
TypeError: Can't instantiate abstract class Broken without an implementation for abstract method 'area'
```

**Expected output (C#):**

```text
Circle with area 3.14
Square with area 4.00
```

**The exact errors, in one place:**

| Situation | Python | C# |
| :--- | :--- | :--- |
| `Shape()` on an abstract class | `TypeError: Can't instantiate abstract class Shape without an implementation for abstract method 'area'` (Python 3.12+; older versions say `... with abstract method area`) | `error CS0144: Cannot create an instance of the abstract type or interface 'Shape'` |
| Subclass forgot a method | Same `TypeError`, raised when you write `Broken()` | `error CS0534: 'Broken' does not implement inherited abstract member 'Shape.Area()'` |
| Class claims an interface but misses a member | Not an error for a plain Protocol (a type checker complains). ABC: the `TypeError` above | `error CS0535: 'X' does not implement interface member 'IShape.Area()'` |

> [!NOTE]
> Python tells you at **runtime**, at the moment you create the object. C# tells you at **compile time**, before the program runs. This is a real difference in feedback speed. In Python, run a type checker (mypy or pyright) to get C#-style early warnings.

### 4.3 Abstract class with shared code: the template method

An abstract class is more than a list of holes. It can also hold the **fixed steps** and let subclasses fill in only the **varying steps**. This is the **template method** pattern. It is the main reason to choose an abstract class over an interface.

````carousel
```python
from abc import ABC, abstractmethod


class Report(ABC):
    def generate(self) -> str:  # the template: fixed order of steps
        lines = [self.title(), "-" * len(self.title())]
        lines.extend(self.body_lines())
        lines.append(f"({len(lines) - 2} rows)")
        return "\n".join(lines)

    @abstractmethod
    def title(self) -> str: ...

    @abstractmethod
    def body_lines(self) -> list[str]: ...


class SalesReport(Report):
    def __init__(self, sales: dict[str, int]) -> None:
        self.sales = sales

    def title(self) -> str:
        return "Sales"

    def body_lines(self) -> list[str]:
        return [f"{region}: {amount}" for region, amount in self.sales.items()]


print(SalesReport({"north": 120, "south": 80}).generate())
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;

public abstract class Report
{
    public string Generate()  // the template: fixed order of steps
    {
        var lines = new List<string> { Title(), new string('-', Title().Length) };
        lines.AddRange(BodyLines());
        lines.Add($"({lines.Count - 2} rows)");
        return string.Join("\n", lines);
    }

    protected abstract string Title();
    protected abstract List<string> BodyLines();
}

public class SalesReport : Report
{
    private readonly List<(string Region, int Amount)> _sales;
    public SalesReport(List<(string Region, int Amount)> sales) { _sales = sales; }

    protected override string Title() => "Sales";

    protected override List<string> BodyLines()
    {
        var result = new List<string>();
        foreach (var (region, amount) in _sales) result.Add($"{region}: {amount}");
        return result;
    }
}

public class Program
{
    public static void Main()
    {
        var report = new SalesReport(new() { ("north", 120), ("south", 80) });
        Console.WriteLine(report.Generate());
    }
}
```
````

**Expected output (both languages):**

```text
Sales
-----
north: 120
south: 80
(2 rows)
```

The subclass never touches `generate()`. It cannot forget the title underline or the row count. The abstract class **guards the order**, and the subclass **fills the blanks**. Practise this in [Abstract Class With Shared Code](/practice/code/oop-abstract-report/).

### 4.4 Abstract properties

A contract can ask for **data**, not just actions. In Python you stack `@property` and `@abstractmethod`. In C# you declare an `abstract` property.

````carousel
```python
from abc import ABC, abstractmethod


class Vehicle(ABC):
    @property
    @abstractmethod
    def wheels(self) -> int: ...

    def describe(self) -> str:
        return f"{type(self).__name__} has {self.wheels} wheels"


class Bike(Vehicle):
    @property
    def wheels(self) -> int:
        return 2


class Trike(Vehicle):
    wheels = 3  # a plain class attribute also satisfies the contract


print(Bike().describe())
print(Trike().describe())
```
<!-- slide -->
```csharp
using System;

public abstract class Vehicle
{
    public abstract int Wheels { get; }

    public string Describe() => $"{GetType().Name} has {Wheels} wheels";
}

public class Bike : Vehicle
{
    public override int Wheels => 2;
}

public class Trike : Vehicle
{
    public override int Wheels { get; } = 3;
}

public class Program
{
    public static void Main()
    {
        Console.WriteLine(new Bike().Describe());
        Console.WriteLine(new Trike().Describe());
    }
}
```
````

**Expected output (both languages):**

```text
Bike has 2 wheels
Trike has 3 wheels
```

### 4.5 Abstract class vs a base class that raises `NotImplementedError`

Python programmers often write a "fake abstract" base: `def run(self): raise NotImplementedError`. A subclass that forgets `run()` can still be created. The error only appears when `run()` is **called**, maybe in production. With `@abstractmethod`, the same mistake fails at `B()`. C# has the same split: a `virtual` method that throws `NotImplementedException` compiles, while an `abstract` method that is not overridden gives CS0534.

| | Base with `NotImplementedError` | Real abstract method |
| :--- | :--- | :--- |
| **Error appears** | When the method is **called** (maybe in production) | When the object is **created** (Python) or the code is **built** (C#) |
| **Can you create the base itself?** | Yes, and it is useless | No |
| **Tools and IDEs** | Do not know the method is required | Mark it as required, list missing members |
| **Use it when** | A method is *optionally* overridable and the default is "not supported" (rare) | A method is **mandatory** (almost always) |

---

## 5. Visual diagrams

### 5.1 Class diagram: interface, abstract class, concrete classes

```mermaid
classDiagram
  direction TB
  class Printable {
    <<interface>>
    +print_out() void
  }
  class Shape {
    <<abstract>>
    +area() float*
    +describe() string
  }
  class Circle {
    -radius float
    +area() float
  }
  class Square {
    -side float
    +area() float
  }
  class Report {
    +print_out() void
  }
  Shape <|-- Circle : extends
  Shape <|-- Square : extends
  Printable <|.. Report : realizes
  Printable <|.. Circle : realizes
```

How to read it:

- `<<abstract>>` and the `*` after `area()` mean "abstract class, abstract method".
- A **solid** line with a hollow triangle (`<|--`) is **inheritance**: `Circle` is a `Shape`.
- A **dashed** line with a hollow triangle (`<|..`) is **realization**: `Report` and `Circle` promise to provide what `Printable` lists.
- `Circle` can extend one `Shape` and also realize `Printable`. That is "one identity, many capabilities". Try the drawing in [UML: Interface and Realization](/practice/code/uml-realization-printable/).

### 5.2 Flowchart: which tool do I need?

**Step 1: Do implementations share state or real code?**

```mermaid
flowchart TD
  Start["Depend on stable contract"] --> Q1(["Share state/code?"])
  Q1 -->|yes| Q2(["Fixed algorithm?"])
  Q2 -->|yes| Abs["Abstract class (template)"]
  Q2 -->|no| Comp["Interface + helper"]
  Q1 -->|no| Pure["Go to Step 2"]
```

**Step 2: Pure contracts (no shared state or code)**

```mermaid
flowchart TD
  Pure["No shared state/code"] --> Q3(["Unrelated types?"])
  Q3 -->|yes| Iface["Interface or Protocol"]
  Q3 -->|no| Q4(["Multiple impls or fake?"])
  Q4 -->|yes| Iface
  Q4 -->|no| Plain["Plain class (no abstraction)"]
```

The last box is important. Not every class needs an interface in front of it.


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Contracts: Read a Contract Without Creating the Object](/practice/code/abs-contract-checker/):** a shape check for a protocol and the abstract names an ABC still owes, with no constructor call.
- **[Contracts: A Template Method That Cannot Be Overridden](/practice/code/abs-template-job/):** fixed order setup, execute, teardown; teardown always runs; run() is final.
- **[Contracts: Shapes Behind One Abstract Class](/practice/code/abs-shape-abc/):** an abstract method, an abstract property and a function that accepts any Shape.

More practice on the same ideas:

- **[Abstract Payment Methods](/practice/code/oop-abstract-payment/):** an abstract contract with implementations.
- **[Abstract Class With Shared Code](/practice/code/oop-abstract-report/):** a contract plus shared code.
- **[Gateway Contract Check](/practice/code/gateway-contract-check/):** check that an implementation obeys a contract.
- **[SOLID ISP: Segregated Printer & Scanner Roles](/practice/code/python-solid-isp-role-protocols/):** small protocols.

For more practice, take the full quiz set [OOP pillar 2: contracts and visual diagrams](/practice/quiz/oop-abstraction-contracts/) (16 questions).

## What you'd say in two minutes

> "Abstraction means exposing only the essential operations and hiding how they are done, so callers depend on a contract instead of an implementation and I can swap, extend and test the implementation. In Python I use an ABC when implementations share code or state, and a Protocol for a contract by shape; in C# an interface or an abstract class. An abstract class cannot be created until every abstract method is implemented: Python raises TypeError at runtime, C# refuses to compile. And I keep the contract small, because a one-method contract is easy to satisfy and easy to fake."

## One-page cheat sheet

```text
Abstraction     = show the essentials (the contract), hide how it is done
Encapsulation   = protect the inside (private fields + rules)
Abstract method = name and signature, no body; subclasses must supply one
Abstract class  = incomplete on purpose; cannot be created; may hold state and code
Interface       = pure contract (C#: interface; Python: ABC of only abstract methods)
Protocol        = Python contract by SHAPE: right methods => it matches, no inheritance
Python          @abstractmethod needs ABC; TypeError when you create the object
C#              abstract / interface: compile errors CS0144 and CS0534
Rule            the contract must be smaller than what it hides; keep it to a few methods
Not always      a plain class with one implementation needs no interface
```

## Quiz

1. **How do abstraction and encapsulation complement each other?**
   <details><summary>Show Answer</summary>**Abstraction** defines the simplified external contract (what callers can ask for), while **encapsulation** hides and protects the internal state and invariants (how it stays valid).</details>
2. **When does Python's `ABC` catch a missing `@abstractmethod` compared to C#?**
   <details><summary>Show Answer</summary>Python raises `TypeError` at **runtime when you instantiate** the incomplete subclass; C# catches it at **compile time** (`CS0534`).</details>
3. **What is the key difference between `ABC` and `typing.Protocol` in Python?**
   <details><summary>Show Answer</summary>`ABC` uses nominal inheritance (`class Disk(Storage)`) and enforces at instantiation; `Protocol` uses structural typing (any class with matching methods qualifies without inheriting).</details>
4. **In UML / Mermaid class diagrams, how do inheritance and realization arrows differ?**
   <details><summary>Show Answer</summary>**Inheritance** uses a solid line with a hollow triangle (`--|>`); **interface realization** uses a dashed line with a hollow triangle (`..|>`).</details>
5. **When should you pick an abstract class vs. an interface / Protocol?**
   <details><summary>Show Answer</summary>Pick an **abstract class** when subclasses share state, constructors, or template logic; pick an **interface / Protocol** for a capability shared across unrelated classes or easy test fakes.</details>
6. **Why should a contract stay small?**
   <details><summary>Show Answer</summary>A small contract (1–2 methods) is easier for new implementations to satisfy and trivial to replace with a fake in unit tests.</details>

For more practice, take the full quiz set [LLD: Contracts, Side-by-Side Code & Visual Diagrams](/practice/quiz/lld-core-30-01-contracts-diagrams/) (16 questions).

> [!cheatsheet] Contracts & Visual Diagrams — Master Cheat Sheet
> ### 1. Python & C# Contract Tools
> - **Python `ABC`:** Nominal inheritance + `@abstractmethod`; raises `TypeError` on instantiation if incomplete.
> - **Python `Protocol`:** Structural subtyping—no inheritance required; checked statically by type checkers.
> - **C# `abstract` / `interface`:** Compile-time enforcement (`CS0144` on instantiation, `CS0534` on missing override).
>
> ### 2. UML & Mermaid Notation
> - **Stereotypes:** Mark interfaces `<<interface>>` and abstract classes `<<abstract>>`.
> - **Arrows:** Solid hollow triangle (`--|>`) = inheritance; dashed hollow triangle (`..|>`) = realization.
> - **Caller Rule:** Callers depend only on the contract (`store.load(uid)`), never `MemoryStorage`.
>
> ### 3. Design Checklist
> - [ ] Keep contracts smaller than the implementations they hide
> - [ ] Inherit from `ABC` (not just `@abstractmethod`) when runtime enforcement is needed
> - [ ] Prefer `Protocol` or `interface` for small capabilities and test fakes
> - [ ] Skip creating an interface when there is only one implementation and no test seam needed

## Check yourself

> [!check]
> - I can explain abstraction as a contract and tell it apart from encapsulation
> - I can say what an abstract method, an abstract class, an interface and a Protocol are
> - I can write an ABC and a Protocol in Python and an abstract class or interface in C#
> - I can explain when "cannot instantiate" is enforced in each language
> - I can draw the class diagram with `<<interface>>` and `<<abstract>>` and use the flowchart to pick a tool

## Go deeper on the site

- [30.2 · Designing Abstractions & Dependency Inversion](../02-designing-abstractions-and-dip/README.md): the next lecture
- [29.1 · Invariants & Access Control (encapsulation)](../../29-oop-pillar-1-encapsulation/01-invariants-and-access-control/README.md)
- [Track 30 overview](../README.md)

## Further reading

- [Python docs: `abc` (abstract base classes)](https://docs.python.org/3/library/abc.html)
- [Python docs: `typing.Protocol`](https://docs.python.org/3/library/typing.html#typing.Protocol)
- [PEP 544: Protocols (structural subtyping)](https://peps.python.org/pep-0544/)
- [Real Python: Python interfaces and abstract base classes](https://realpython.com/python-interface/)
- [Microsoft Learn: Abstract and sealed classes](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/abstract-and-sealed-classes-and-class-members)
- [Microsoft Learn: Interfaces in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/interfaces)

## Summary

- **Abstraction is a contract:** Expose what callers need (`save`, `load`) while hiding how concrete backends work.
- **Python offers `ABC` and `Protocol`:** `ABC` enforces abstract methods at instantiation time; `Protocol` matches by structural shape without inheritance.
- **C# enforces contracts at compile time:** `abstract` classes and `interface` types trigger `CS0144` / `CS0534` before code even runs.
- **Keep contracts small and diagrams accurate:** Use `<<interface>>` and dashed realization arrows (`..|>`) in UML, and avoid interfaces for single-implementation classes.

## Next

**[30.2 · Designing Abstractions & Dependency Inversion](../02-designing-abstractions-and-dip/README.md)**: design a good abstraction and invert the dependency.
