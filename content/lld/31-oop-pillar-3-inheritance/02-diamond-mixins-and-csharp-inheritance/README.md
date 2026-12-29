> **Track:** [31 · OOP Pillar 3: Inheritance](../README.md) · **Part 2 of 4**

# 31.2 · Diamond Problem, Mixins & C# Inheritance

<!-- hero: lld -->
**Low-Level Design · Lecture 31.2 · 20 minutes** · Prerequisites: [31.1 · Lookup, Constructors & Overriding](../01-lookup-constructors-and-overriding/README.md).

> [!sixty]
> 1. A **mixin** adds one small ability (logging, saving) and is not meant to stand alone.
> 2. Python allows several parents; the **C3 MRO** gives each class exactly one place in the order.
> 3. With cooperative `super()`, a diamond runs every parent once: `B>C>A`.
> 4. C# allows one base class but many interfaces, so no diamond of state.
> 5. Prefer a mixin or composition over a deep tree.

> [!TIP]
> **Study pack** · [Inheritance · shared guide · PDF](/notes/lld-study-pack/oop-03-inheritance.pdf)

## Roadmap

Python lets a class have several parents, which raises one question: when two parents share a grandparent, **who runs first, and how many times**? This lecture answers it with the C3 order, then shows the safe uses (mixins, abstract bases) and how C# avoids the problem.

After this lecture you will be able to:

- draw a diamond and say its method resolution order
- write a mixin that adds one small ability
- make cooperative `super()` calls run every parent once
- explain why C# allows one base class but many interfaces
- build an abstract base with shared code and concrete children

> [!key] **A diamond is safe when every class calls `super()`.** C3 gives each class exactly one place in the order, so each parent runs once.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then make `B.who` return just `"B"` and see what `D().who()` prints.

## A puzzle: a diamond that visits each parent once

A `User` takes `LogMixin` and `SaveMixin`. Then `D(B, C)` both extend `A` and each calls `super()`. What are the MRO and the output?

```python
class LogMixin:
    def log(self, msg):
        self.logs = getattr(self, "logs", []) + [f"{type(self).__name__}: {msg}"]


class SaveMixin:
    def save(self):
        return f"saved {self.name}"


class User(LogMixin, SaveMixin):
    def __init__(self, name):
        self.name = name


u = User("ann")
u.log("created")
print(u.save(), u.logs)
print([c.__name__ for c in User.__mro__])


class A:
    def who(self):
        return "A"


class B(A):
    def who(self):
        return "B>" + super().who()


class C(A):
    def who(self):
        return "C>" + super().who()


class D(B, C):
    pass


print(D().who())
```

<details>
<summary>Answer</summary>

```text
saved ann ['User: created']
['User', 'LogMixin', 'SaveMixin', 'object']
B>C>A
```

The user can log and save (`saved ann ['User: created']`), and its MRO is `User, LogMixin, SaveMixin, object`. In the diamond each `who()` calls `super()`, so the chain visits `B`, then `C`, then `A` exactly once (`B>C>A`). Without cooperative `super()` the shared parent would run twice or be skipped.

</details>


## 9. Multiple inheritance and the diamond problem

Python lets a class have several parents. The danger appears when two parents share a grandparent: the **diamond**.

```mermaid
classDiagram
  direction TB
  class A {
    +who() str
  }
  class B {
    +who() str
  }
  class C {
    +who() str
  }
  class D
  A <|-- B
  A <|-- C
  B <|-- D
  C <|-- D
```

If `D` calls `who()`, which one runs: `B`'s, `C`'s or `A`'s? And if `B` and `C` both call `super().who()`, does `A` run once or twice? Languages that copy parents naively run `A` twice. Python solves it with the **MRO**, a single flat list of every ancestor with no repeats.

### C3 linearisation, by hand

Python builds the MRO with the **C3** algorithm. The rule:

`L[X] = X + merge(L[parent1], L[parent2], ..., [parent1, parent2, ...])`

`merge` repeatedly takes the first head that does **not** appear in the tail (the rest) of any list, adds it to the result, and removes it everywhere.

For `class D(B, C)` with `B(A)` and `C(A)`:

1. `L[object] = [object]`
2. `L[A] = [A, object]`
3. `L[B] = [B, A, object]` and `L[C] = [C, A, object]`
4. `L[D] = [D] + merge([B, A, object], [C, A, object], [B, C])`

Now merge:

| Step | Candidate (head of first list) | In some tail? | Action | Result so far |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `B` | no | take `B` | `D, B` |
| 2 | `A` (first list now `[A, object]`) | yes, in tail of `[C, A, object]` | skip, try next list head `C` | |
| 2 | `C` | no | take `C` | `D, B, C` |
| 3 | `A` | no (tails are `[object]`) | take `A` | `D, B, C, A` |
| 4 | `object` | no | take `object` | `D, B, C, A, object` |

So the MRO is **D, B, C, A, object**. Two guarantees: a child always comes before its parents, and the order you wrote the parents in, `(B, C)`, is respected. If no such order exists, Python raises `TypeError` at class definition time.

```mermaid
flowchart TD
  D["1. D"] --> B["2. B"] --> C["3. C"] --> A["4. A"] --> O["5. object"]
```

````carousel
```python
class A:
    def who(self):
        return ["A"]

class B(A):
    def who(self):
        return ["B"] + super().who()

class C(A):
    def who(self):
        return ["C"] + super().who()

class D(B, C):
    def who(self):
        return ["D"] + super().who()

print(D().who())                          # ['D', 'B', 'C', 'A']
print([k.__name__ for k in D.__mro__])    # ['D', 'B', 'C', 'A', 'object']

# B's super() is C when the object is a D. That is cooperation.
print(B().who())                          # ['B', 'A']  (plain B: no C)

# An impossible order is rejected
try:
    class Bad(A, B):   # A before B, but B is a child of A
        pass
except TypeError as e:
    print("TypeError:", str(e)[:44])
```

<!-- slide -->

```csharp
// C# classes: ONE base class only. This does not compile:
// public class D : B, C { }   // error CS1721

// Interfaces CAN form a diamond. Default methods that clash
// must be resolved by the class.
public interface IA { string Who() => "A"; }
public interface IB : IA { string IA.Who() => "B"; }
public interface IC : IA { string IA.Who() => "C"; }

public class D : IB, IC
{
    // IB and IC both override IA.Who, so D must say which wins.
    string IA.Who() => "D";
}
```
````

> [!NOTE]
> C# avoids the diamond by design: one base class means one chain. You get the "many abilities" benefit from interfaces, and you resolve clashes yourself.


## 10. Mixins and cooperative `super()`

A **mixin** is a small class that adds one ability and is not meant to stand alone. You list it first, before the main parent. The trick that makes mixins combine safely is that **every class calls `super()`** and passes along what it does not understand.

````carousel
```python
import json

class JsonMixin:
    def to_json(self):
        return json.dumps(self.__dict__, sort_keys=True)

class LogMixin:
    def __init__(self, *args, **kwargs):
        self.log = []                       # own state, then pass the rest on
        super().__init__(*args, **kwargs)

    def note(self, text):
        self.log.append(text)

class Person:
    def __init__(self, name):
        self.name = name

class Customer(JsonMixin, LogMixin, Person):
    pass

c = Customer("Asha")
c.note("created")
print(c.to_json())   # {"log": ["created"], "name": "Asha"}
print([k.__name__ for k in Customer.__mro__])
# ['Customer', 'JsonMixin', 'LogMixin', 'Person', 'object']
```

<!-- slide -->

```csharp
// C# has no class mixins. Use interfaces plus composition,
// or default interface methods for small shared behaviour.
public interface IJsonable
{
    string ToJson() => System.Text.Json.JsonSerializer.Serialize(this, GetType());
}
public class Person { public string Name { get; set; } = ""; }
public class Customer : Person, IJsonable { }
// C# has no class mixins: use interfaces with default methods, or hold a helper.
```
````

Mixin rules of thumb:

- One job per mixin. No domain identity.
- Put mixins **before** the real base in the parent list.
- Always call `super().__init__(*args, **kwargs)` in mixin constructors.
- If a mixin needs something from the host (`self.name`), say so in a docstring.


## 11. C#: single inheritance, interfaces, `sealed`

C# gives you a clean split.

| Need | Tool |
| :--- | :--- |
| Share code and state along one chain | one base class |
| Promise an ability | any number of interfaces |
| Stop anyone inheriting or overriding | `sealed` |
| Force children to fill a gap | `abstract` |

````carousel
```python
# Python has no final keyword. Options:
from typing import final   # a hint for type checkers only

@final
class Money:
    pass

class Cheat(Money):        # runs fine; only mypy / pyright complain
    pass

# A runtime block, if you really need one:
class Locked:
    def __init_subclass__(cls, **kwargs):
        raise TypeError("Locked cannot be subclassed")

try:
    class Child(Locked):
        pass
except TypeError as e:
    print(e)     # Locked cannot be subclassed
```

<!-- slide -->

```csharp
public sealed class Money { }       // nobody may inherit from Money

public class Mid : Base
{
    public sealed override string Name() => "mid";   // no further overrides
}
```
````

Why seal? Every class you leave open is a promise that someone may inherit from it, and that you will not break them. Sealing by default is a sensible habit. Python trusts you: there is no final, so document your intent instead.


## 12. Abstract base class plus concrete children

An **abstract** class is incomplete on purpose. It declares what every child must provide and may share the rest. You cannot create an instance of it.

````carousel
```python
from abc import ABC, abstractmethod
import math

class Shape(ABC):
    @abstractmethod
    def area(self) -> float: ...

    def describe(self):                      # shared code uses the hole
        return f"{type(self).__name__} with area {self.area():.2f}"

class Circle(Shape):
    def __init__(self, r):
        self.r = r
    def area(self):
        return math.pi * self.r ** 2

class Rect(Shape):
    def __init__(self, w, h):
        self.w, self.h = w, h
    def area(self):
        return self.w * self.h

class Lazy(Shape):
    pass                                     # forgot area()

print(Circle(1).describe())   # Circle with area 3.14
print(Rect(2, 3).describe())  # Rect with area 6.00
try:
    Shape()
except TypeError as e:
    print("TypeError:", e)
try:
    Lazy()
except TypeError as e:
    print("TypeError:", e)
```

<!-- slide -->

```csharp
public abstract class Shape
{
    public abstract double Area();                 // no body
    public string Describe() => $"{GetType().Name} with area {Area():F2}";
}

public class Circle : Shape
{
    private readonly double _r;
    public Circle(double r) => _r = r;
    public override double Area() => Math.PI * _r * _r;
}

public class Rect : Shape
{
    private readonly double _w, _h;
    public Rect(double w, double h) { _w = w; _h = h; }
    public override double Area() => _w * _h;
}
// new Shape();   // compile error: cannot create an instance of abstract class
```
````

The abstract base is the safe, common form of inheritance. The shared `describe()` is a small **template method**: the parent fixes the steps and the children fill in one of them.


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Inheritance: Check C#-Style Declarations](/practice/code/inheritance-csharp-declaration-checker/):** one base class, many interfaces, base first, no sealed parents.
- **[Inheritance: Write an Abstract Base Class by Hand](/practice/code/inheritance-abstract-base-by-hand/):** refuse to build until every abstract method has an override.
- **[Inheritance: Collect Fields Across a Diamond](/practice/code/inheritance-fields-across-the-diamond/):** parents first, each field once, in lookup order.

More practice on the same ideas:

- **[Multiple Inheritance and MRO](/practice/code/oop-multiple-inheritance-mro/):** read a diamond order.
- **[Multilevel Inheritance](/practice/code/oop-multilevel-inheritance/):** a chain of parents.
- **[Vehicle Hierarchy with super()](/practice/code/oop-vehicle-super/):** cooperative super() calls.
- **[Abstract Class With Shared Code](/practice/code/oop-abstract-report/):** shared code in a base class.

For more practice, take the full quiz set [OOP pillar 3: diamond, mixins and C# inheritance](/practice/quiz/oop-inheritance-diamond-mixins/) (16 questions).

## What you'd say in two minutes

> "With several parents Python must pick one order, so it uses C3 linearisation: every class appears once, children before parents, and the parents keep the order I wrote them in. If every class calls `super()`, a diamond runs each parent exactly once. A mixin is a small class that adds one ability, like logging, and is not meant to stand alone. C# avoids the diamond by allowing one base class and many interfaces, so only behaviour contracts are inherited, not competing state. For shared code I use an abstract base with one varying method."

## One-page cheat sheet

```text
MRO        Class.__mro__ is the one flat lookup order (C3)
DIAMOND    B(A), C(A), D(B, C) -> D, B, C, A, object
COOP       every class calls super() -> each parent runs once
MIXIN      one small ability, no state of its own, listed before the main base
C#         one base class + many interfaces, so no diamond of state
ABSTRACT   ABC + @abstractmethod: base has shared code, children fill the gap
PREFER     mixin or composition over a deep tree
```

## Quiz

1. **For `class D(B, C)` where both `B` and `C` inherit from `A`, what is the MRO?**
   <details><summary>Show Answer</summary>`D -> B -> C -> A -> object`. Python's C3 linearization keeps `B` before `C` and places `A` once after both.</details>
2. **How does cooperative `super()` prevent `A` from running twice in a diamond?**
   <details><summary>Show Answer</summary>Each class delegates to `super()` (the next class in `D.__mro__`), so execution flows linearly `D -> B -> C -> A` and `A` runs exactly once.</details>
3. **What is a mixin, and where should it sit in the inheritance list?**
   <details><summary>Show Answer</summary>A **mixin** adds one small, focused ability (like logging or serialization) without standing alone. List it to the **left** of the main base class (`class Order(LogMixin, Base):`) so it appears earlier in the MRO.</details>
4. **How does C# prevent the diamond problem?**
   <details><summary>Show Answer</summary>C# allows only **one base class** (no diamond of state) while allowing **many interfaces** for capabilities.</details>
5. **What does `sealed` do in C# compared to `@final` in Python?**
   <details><summary>Show Answer</summary>C# `sealed` is enforced by the compiler to forbid subclassing or overriding. Python's `@final` is a static type-checker hint only.</details>
6. **Why prefer a mixin or composition over a deep inheritance tree?**
   <details><summary>Show Answer</summary>Deep trees create fragile coupling and confusing MROs; shallow trees, mixins, or composition keep each piece independent.</details>

For more practice, take the full quiz set [LLD: Diamond Problem, Mixins & C# Inheritance](/practice/quiz/lld-core-31-02-diamond-mixins/) (16 questions).

> [!cheatsheet] Diamond Problem, Mixins & C# Inheritance — Master Cheat Sheet
> ### 1. MRO & Cooperative `super()`
> - **C3 Linearization:** `D(B, C)` with `B(A), C(A)` resolves as `D -> B -> C -> A -> object`.
> - **Cooperative `super()`:** Every class in the hierarchy calls `super()` (and forwards `**kwargs` if needed) so `A` runs once.
> - **Broken Chain:** If any class skips `super()`, the rest of the MRO is cut off.
>
> ### 2. Mixins & C# Inheritance
> - **Mixin:** One small capability, no standalone state, listed *before* the main base class.
> - **C# Model:** Single base class + multiple interfaces; no diamond of state.
> - **`sealed` / `@final`:** C# `sealed` blocks subclassing at compile time; Python `@final` is a type-checker hint.
>
> ### 3. Design Checklist
> - [ ] Check `Class.__mro__` whenever using multiple inheritance
> - [ ] Call `super()` cooperatively in every class of a diamond
> - [ ] Keep mixins small, focused, and free of heavy state
> - [ ] Prefer a mixin or composition over a deep inheritance tree

## Check yourself

> [!check]
> - I can draw a diamond and say its method resolution order
> - I can write a mixin that adds one small ability
> - I can make cooperative `super()` calls run every parent once
> - I can explain why C# allows one base class but many interfaces
> - I can build an abstract base with shared code and concrete children

## Go deeper on the site

- [31.1 · Lookup, Constructors & Overriding](../01-lookup-constructors-and-overriding/README.md): the previous lecture
- [31.3 · LSP, Fragile Base Class & Composition](../03-lsp-fragile-base-and-composition/README.md): the next lecture
- [Track 31 overview](../README.md)

## Further reading

- [The Python 2.3 Method Resolution Order](https://docs.python.org/3/howto/mro.html)
- [Raymond Hettinger: Python's super() considered super!](https://rhettinger.wordpress.com/2011/05/26/super-considered-super/)
- [Python docs: `abc`, Abstract Base Classes](https://docs.python.org/3/library/abc.html)
- [Microsoft Learn: Interfaces in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/interfaces)

## Summary

- **C3 MRO orders diamonds cleanly:** `D(B, C)` with `B(A), C(A)` resolves to `D -> B -> C -> A -> object`, visiting each parent once.
- **Cooperative `super()` is mandatory:** Every class in a multiple-inheritance chain must call `super()` so no ancestor is skipped or run twice.
- **Mixins add focused capabilities:** Keep mixins small and stateless, and list them to the left of the main base class.
- **C# avoids state diamonds:** C# allows one base class (`sealed` to stop inheritance) plus multiple interfaces.

## Next

**[31.3 · LSP, Fragile Base Class & Composition](../03-lsp-fragile-base-and-composition/README.md)**: when a child honours its parent, and when to compose instead.
