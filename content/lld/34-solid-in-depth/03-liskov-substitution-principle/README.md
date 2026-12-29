> **Track:** [34 · SOLID in Depth](../README.md) · **Part 3 of 6**

# 34.3 · Liskov Substitution Principle (LSP)

<!-- hero: lld -->
**Low-Level Design · Lecture 34.3 · 35 minutes** · Prerequisites: [02 · Open/Closed Principle](../02-open-closed-principle/README.md) and [31 · OOP Pillar 3: Inheritance](../../31-oop-pillar-3-inheritance/README.md).

> [!sixty]
> 1. **LSP**: code written for the parent must keep working with any child.
> 2. A `Penguin` that raises on `fly()` breaks every caller of `Bird.fly`.
> 3. The fix is a better hierarchy: only `Flyer` has `fly`.
> 4. Look for children that raise `NotImplementedError` or return nonsense.
> 5. Test the parent's contract against every child.

## Roadmap

A subclass that has the same method names is not necessarily a substitute. LSP is about **promises**: the caller wrote code against the parent type and expects the parent contract to hold for any child. This lecture shows the penguin, the rules for contracts and how to test them.

After this lecture you will be able to:

- state the contract rules for preconditions and postconditions
- spot a subclass that surprises its caller
- write one contract test that every subtype must pass
- replace a wrong inheritance with composition
- explain why `isinstance` checks are a smell

> [!key] **A subtype may accept more and promise more, never less.** If a caller must ask which subclass it holds, the hierarchy is wrong.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Read the puzzle at the top and predict its output before you open the answer.

> [!TIP]
> **PDF Study Pack (Python Edition):** Download [Liskov Substitution Principle (Python PDF)](/notes/lld-study-pack/solid-03-liskov-substitution-principle.pdf) or get the [Complete Study Guide](/notes/lld-study-pack/solid-complete-guide.pdf).


## A puzzle: the penguin that could not fly

A function migrates a list of birds by calling `fly()` on each. First with a sparrow, then with a sparrow and a penguin. Then the hierarchy is redesigned. What happens?

```python
class Bird:
    def fly(self):
        return "flies"


class Sparrow(Bird):
    pass


class Penguin(Bird):
    def fly(self):
        raise NotImplementedError("penguins cannot fly")


def migrate(birds):
    return [b.fly() for b in birds]


print(migrate([Sparrow()]))
try:
    migrate([Sparrow(), Penguin()])
except NotImplementedError as e:
    print("LSP broken:", e)


class Bird2:
    def move(self):
        return "moves"


class Flyer(Bird2):
    def fly(self):
        return "flies"


class Penguin2(Bird2):
    pass


print(Penguin2().move(), Flyer().fly())
```

<details>
<summary>Answer</summary>

```text
['flies']
LSP broken: penguins cannot fly
moves flies
```

With a sparrow the list is `['flies']`. With the penguin the call raises `penguins cannot fly` (printed as `LSP broken: penguins cannot fly`): the function trusted `Bird.fly` and the child broke the promise. In the redesign `Penguin2` only has `move`, and `Flyer` has `fly`, so no caller can ask a penguin to fly (`moves flies`).

</details>

---

---

## 1. Lesson map

| Step | What you do | Section |
| :--- | :--- | :--- |
| 1 | Watch the Rectangle/Square break a caller | 2 |
| 2 | Learn the contract rules | 3 |
| 3 | Fix it in Python, C#, Go, and TypeScript | 4 |
| 4 | Test for it with a contract test | 5 |
| 5 | Drills | 6 |
| 6 | Interview answers | 7 |

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

In naive OOP, developers model real-world taxonomy directly: `Square` extends mutable `Rectangle`. A caller `stretch(rect)` sets `rect.width = 5` and `rect.height = 4`, expecting `rect.area() == 20`. Because `Square` forces both sides to stay equal, setting `height = 4` silently overwrites `width` to `4` and returns `16`. No compiler error, no exception—just silent invariant corruption in production.

### Real-World Analogy

Think of a **charging-only USB-C cable** versus a **full-featured USB-C data/display cable**. Both have the exact same physical plug, so both fit into your laptop's USB-C port. Yet if your monitor expects a video signal and you substitute the charging-only cable, the connection silently fails. Substitutability requires keeping the **promised behaviour**, not just matching the plug shape.

### Visual Problem -> Solution Diagram

**Before: Mutable Square Breaks Rectangle**

```mermaid
flowchart TD
  CAL1["stretch(rect): w=5, h=4, expect 20"] --> R1["Rectangle (w, h independent)"]
  SQ1["Square extends Rectangle (couples w, h)"] -.breaks invariant.-> R1
```

**After: Shared Immutable Shape Contract**

```mermaid
flowchart LR
  CAL2["totalArea(shapes)"] --> SH["Shape / IShape (area)"]
  R2["Rectangle (Width, Height)"] --> SH
  SQ2["Square (Side)"] --> SH
```

### Where It Is Used (Production & LLD Interviews)

| Ecosystem / Context | Concrete Application of LSP |
| :--- | :--- |
| **.NET** | `IReadOnlyList<T>` vs `IList<T>` (so read-only collections never throw `NotSupportedException` on `Add`), covariant return types |
| **Python** | `collections.abc.Sequence` vs `MutableSequence`; `Protocol` contracts verified by `mypy` and shared pytest contract suites |
| **Go** | `io.Reader` / `io.Writer` implementations honouring exact EOF and byte-count contracts (`bytes.Buffer`, `os.File`, `net.Conn`) |
| **TypeScript** | `ReadonlyArray<T>` vs `Array<T>`, discriminated unions instead of subclass overrides that throw `NotImplementedError` |
| **LLD Interviews** | **Parking Lot / Vehicle** (separating `ElectricVehicle` vs `FuelVehicle` instead of `charge()` throwing on gas cars), **Chess** (`Piece.validMoves()`), **Payment Gateway** (consistent error contracts across Stripe/PayPal) |

---

> [!TIP]
> **Hands-on Checkpoint (LSP Shapes):** Fix the classic `Square(Rectangle)` LSP violation in Python: [SOLID LSP: Immutable Rectangle & Square](/practice/code/python-solid-lsp-shapes/).

## 2. The smell: the subclass that surprises its caller

The classic example, in Python:

```python
class Rectangle:
    def __init__(self, width, height):
        self.width = width
        self.height = height

    def area(self):
        return self.width * self.height


class Square(Rectangle):
    def __init__(self, side):
        super().__init__(side, side)

    # A square must stay square, so setting one side sets both.
    def __setattr__(self, name, value):
        if name in ("width", "height"):
            object.__setattr__(self, "width", value)
            object.__setattr__(self, "height", value)
        else:
            object.__setattr__(self, name, value)


def stretch(rect):
    rect.width = 5
    rect.height = 4
    return rect.area()


print(stretch(Rectangle(1, 1)))
print(stretch(Square(1)))
```

Output:

```text
20
16
```

`stretch` is written against `Rectangle` and assumes width and height change **independently**. With a `Square` the second assignment overwrites the first, so the area is 16, not 20. The code compiles and runs, and it gives a wrong answer.

A square *is a* rectangle in geometry, but a **mutable** `Square` is not a substitutable `Rectangle` in code. The relationship in the real world is not what matters; the **behaviour callers rely on** is.

---

## 3. The principle, and the contract rules

Barbara Liskov stated it in 1987, and with Jeannette Wing formalised it in 1994 as *behavioural subtyping*: a property that holds for the parent's objects must also hold for the subtype's objects.

Think of each method as a contract with three parts:

| Part | Meaning | A subtype may |
| :--- | :--- | :--- |
| **Precondition** | What the caller must provide | Keep it or **weaken** it (accept more) |
| **Postcondition** | What the method promises on return | Keep it or **strengthen** it (promise more) |
| **Invariant** | What is always true of the object | Keep it |

And two more practical rules:

- **No new surprises:** a subtype must not throw an exception type the parent's callers do not expect.
- **No removed behaviour:** an override that does nothing, or throws "not supported", breaks the promise that the method works.

```mermaid
flowchart TD
  C["Caller written against Parent"] --> P["Parent contract"]
  P --> S1["Subtype A: same or looser input, same or stronger output"]
  P --> S2["Subtype B: stricter input or weaker output: BREAKS the caller"]
```

---

## 4. The fix in Python, C#, Go, and TypeScript

Do not make `Square` a mutable `Rectangle`. Two honest designs:

**Option 1: make shapes immutable, with one shared interface.**

````carousel
```python
from abc import ABC, abstractmethod


class Shape(ABC):
    @abstractmethod
    def area(self): ...


class Rectangle(Shape):
    def __init__(self, width, height):
        self._w, self._h = width, height

    def area(self):
        return self._w * self._h


class Square(Shape):
    def __init__(self, side):
        self._s = side

    def area(self):
        return self._s * self._s


def total_area(shapes):
    return sum(s.area() for s in shapes)


print(total_area([Rectangle(5, 4), Square(3)]))
```
<!-- slide -->
```csharp
public interface IShape { double Area(); }

public record Rectangle(double Width, double Height) : IShape
{
    public double Area() => Width * Height;
}

public record Square(double Side) : IShape
{
    public double Area() => Side * Side;
}

public static class Shapes
{
    public static double TotalArea(IEnumerable<IShape> shapes) => shapes.Sum(s => s.Area());
}
```
<!-- slide -->
```go
package main

type Shape interface {
	Area() float64
}

type Rectangle struct {
	Width, Height float64
}

func (r Rectangle) Area() float64 { return r.Width * r.Height }

type Square struct {
	Side float64
}

func (s Square) Area() float64 { return s.Side * s.Side }

func TotalArea(shapes []Shape) float64 {
	total := 0.0
	for _, s := range shapes {
		total += s.Area()
	}
	return total
}
```
<!-- slide -->
```typescript
export interface Shape {
  area(): number;
}

export class Rectangle implements Shape {
  constructor(
    public readonly width: number,
    public readonly height: number
  ) {}

  area(): number {
    return this.width * this.height;
  }
}

export class Square implements Shape {
  constructor(public readonly side: number) {}

  area(): number {
    return this.side * this.side;
  }
}

export function totalArea(shapes: readonly Shape[]): number {
  return shapes.reduce((sum, s) => sum + s.area(), 0);
}
```
````

Output:

```text
29
```

`total_area` needs only `area()`, and both types keep that promise. The broken part, independent setters, is gone because it was never a shared promise.

In C#, records are immutable by default, which removes the "setting one side changes the other" trap. C# also makes the **return type** rule visible: an override can return a more specific type (covariant returns, since C# 9) but cannot narrow what it accepts.

**Option 2: put optional capabilities in a narrower type.** The famous bird example:

```python
class Bird:
    def eat(self):
        return "eating"


class FlyingBird(Bird):
    def fly(self):
        return "flying"


class Sparrow(FlyingBird):
    pass


class Penguin(Bird):
    pass


def release(bird: FlyingBird):
    return bird.fly()


print(release(Sparrow()))
```

Output:

```text
flying
```

`Penguin` cannot be passed to `release` by mistake, because it is not a `FlyingBird`. The type says what the object can do, so no caller needs an `isinstance` check.

---

## 5. Catching it: a contract test

The most practical defence is to write the parent's expectations once and run them against **every** subtype:

```python
def check_shape_contract(make_shape, expected_area):
    s = make_shape()
    assert s.area() >= 0, "an area is never negative"
    assert s.area() == s.area(), "asking twice gives the same answer"
    assert s.area() == expected_area


check_shape_contract(lambda: Rectangle(5, 4), 20)
check_shape_contract(lambda: Square(3), 9)
print("all subtypes keep the Shape contract")
```

Output:

```text
all subtypes keep the Shape contract
```

Each new subtype adds one line. If a subtype cannot pass the parent's checks, you learn it in a test and not in production.

Other smells to search for in a code base:

- `isinstance` or `is` checks on a parent-typed value.
- Overrides that only `pass`, `return None` or `raise NotImplementedError`.
- A subclass constructor that rejects values the parent accepted.

---

## 6. Practice theory: three drills

### Drill 1: the read-only list

```python
class Stack:
    def push(self, x): ...
    def pop(self): ...

class ReadOnlyStack(Stack):
    def push(self, x):
        raise PermissionError("read only")
```

**Question:** Does `ReadOnlyStack` satisfy LSP?

<details>
<summary>Answer</summary>

No. Every caller of `Stack` expects `push` to work. A subtype that rejects it breaks those callers. Make a `ReadableStack` interface with `peek` and `size`, let `Stack` extend it with `push` and `pop`, and give the read-only code the narrower type.

</details>

### Drill 2: stricter input

```python
class Parser:
    def parse(self, text: str): ...   # accepts any string

class StrictParser(Parser):
    def parse(self, text: str):
        if not text.isascii():
            raise ValueError("ASCII only")
        ...
```

**Question:** What rule is broken?

<details>
<summary>Answer</summary>

The precondition was **strengthened**: the parent accepted any string, and the subtype rejects some. A caller written against `Parser` can now crash. The fix is to accept the same input (handle non-ASCII text) or not to make `StrictParser` a `Parser`.

</details>

### Drill 3: the safe direction

```python
class Report:
    def build(self, rows: list) -> str: ...

class SummaryReport(Report):
    def build(self, rows) -> str:   # accepts any iterable now
        ...
```

**Question:** Is accepting more than the parent allowed?

<details>
<summary>Answer</summary>

Yes. Weakening a precondition (accepting any iterable instead of only lists) cannot break a caller who passes a list. LSP forbids accepting **less**, not more.

</details>

---

## 7. Interview corner

**"State the Liskov Substitution Principle."**
Objects of a subtype must be usable anywhere the parent is expected, without changing the correctness of the program. In practice a subtype keeps the parent's contract: it accepts at least the same inputs, promises at least the same results, and keeps its invariants.

**"Why is Square extending Rectangle a classic violation?"**
Callers of `Rectangle` assume width and height change independently. A mutable `Square` couples them, so code that sets both and expects `w * h` gets a different answer. The geometry is right and the behaviour is wrong.

**"How do you detect LSP violations?"**
Contract tests run against all subtypes, plus a search for `isinstance` checks, empty overrides and `NotImplementedError` in subclasses.

**"Is it only about inheritance?"**
No, it applies to any substitution behind an interface: two implementations of `PaymentGateway` must keep the same promises, including how they fail.

---

## What you'd say in two minutes

> "Liskov says code that works with a parent type must keep working with any subtype. A subclass may accept more and promise more than the parent, never less, so it must not tighten a precondition or weaken a postcondition. I check it with one contract test run against every implementation, and when a subclass cannot keep the promise I stop inheriting and use composition."

## 8. Cheat sheet

| Rule | Subtype may |
| :--- | :--- |
| Preconditions | Be the same or weaker (accept more) |
| Postconditions | Be the same or stronger (promise more) |
| Invariants | Be kept |
| Exceptions | Not add types callers do not expect |
| Smell | `isinstance` in callers, empty or throwing overrides |
| Defence | One contract test, run on every subtype |

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[LSP: Find the Inputs Where a Child Breaks the Parent](/practice/code/lsp-find-contract-violations/):** report where a child tightens a precondition or weakens a promise.
- **[LSP: A Bounded Stack That Never Refuses a Push](/practice/code/lsp-bounded-stack/):** subclass without strengthening the contract.
- **[LSP: Read-Only Base, Editable Child](/practice/code/lsp-readonly-inventory/):** move the write methods down so nothing has to raise.

More practice on the same ideas:

- **[SOLID LSP: Interchangeable Shapes](/practice/code/python-solid-lsp-shapes/):** children that substitute.
- **[Vehicle Hierarchy with super()](/practice/code/oop-vehicle-super/):** a healthy hierarchy.
- **[Multilevel Inheritance](/practice/code/oop-multilevel-inheritance/):** check each level.
- **[Shapes with Polymorphism](/practice/code/shapes-polymorphism/):** safe polymorphism.

For more practice, take the full quiz set [SOLID in depth: Liskov substitution](/practice/quiz/solid-in-depth-lsp/) (16 questions).

---

---

## Check yourself

> [!check]
> - I can state the contract rules for preconditions and postconditions
> - I can spot a subclass that surprises its caller
> - I can write one contract test that every subtype must pass
> - I can replace a wrong inheritance with composition
> - I can explain why `isinstance` checks are a smell

> [!cheatsheet] Liskov Substitution Principle (LSP) — Master Cheat Sheet
> ### 1. Behavioural Subtyping Rules
> - **Preconditions:** A subtype may keep or **weaken** them (accept more inputs), never strengthen them.
> - **Postconditions:** A subtype may keep or **strengthen** them (promise more), never weaken them.
> - **Invariants & Exceptions:** Preserve all base invariants and never throw unexpected exception types or `NotImplementedError`.
>
> ### 2. Classic Violations & Fixes
> - **Mutable `Square(Rectangle)`:** Couples `width` and `height`, breaking `stretch(rect)`. Fix: immutable `Shape` interface (`Rectangle` and `Square` as siblings).
> - **`Penguin(Bird).fly()`:** Raises `NotImplementedError`. Fix: move `fly()` to `FlyingBird` so `Penguin` never inherits an unfulfillable promise.
>
> ### 3. Design & Interview Checklist
> - [ ] Write one shared **contract test** against the base type and run it on every implementation
> - [ ] Audit for `isinstance` checks in callers and empty/throwing overrides in subclasses
> - [ ] Apply LSP to interface implementations (e.g., `PaymentGateway` error contracts), not just class inheritance

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Liskov Substitution Principle Quiz](/practice/quiz/lld-solid-03-lsp/).

<details>
<summary><strong>1. Why does mutable <code>Square</code> inheriting from <code>Rectangle</code> violate LSP?</strong></summary>

Callers of <code>Rectangle</code> rely on <code>width</code> and <code>height</code> changing independently. <code>Square</code> couples both sides, so <code>stretch(rect)</code> sets <code>width=5, height=4</code> and gets area <code>16</code> instead of <code>20</code>—silently breaking the base contract.
</details>

<details>
<summary><strong>2. What are the precondition and postcondition rules for a valid subtype?</strong></summary>

A subtype may <strong>weaken</strong> preconditions (accept at least everything the parent accepts, or more) and <strong>strengthen</strong> postconditions (promise at least what the parent promises, or more), while preserving invariants.
</details>

<details>
<summary><strong>3. Which code smells commonly indicate an LSP violation?</strong></summary>

<code>isinstance</code> / type checks in callers, overrides that <code>pass</code>, return <code>None</code>, or raise <code>NotImplementedError</code>, and subclass constructors or methods that reject inputs the parent accepted.
</details>

<details>
<summary><strong>4. How do you fix the <code>Penguin(Bird)</code> flying problem without breaking callers?</strong></summary>

Keep general behaviour like <code>move()</code> or <code>eat()</code> on <code>Bird</code>, and introduce a narrower <code>FlyingBird</code> (or <code>Flyer</code>) type that defines <code>fly()</code>, so <code>Penguin</code> never promises to fly.
</details>

<details>
<summary><strong>5. How does a contract test defend against LSP regressions?</strong></summary>

You write one test function against the base contract (e.g., <code>check_shape_contract(make_shape, expected_area)</code>) and run every new subtype through it; any broken promise fails immediately in CI.
</details>

<details>
<summary><strong>6. Does LSP apply to interfaces/protocols as well as class inheritance?</strong></summary>

Yes. Any two implementations of an interface (such as two <code>PaymentGateway</code> adapters) must honour the same behavioral and error contracts so callers can substitute them transparently.
</details>

---

## Summary

- **Behavioural subtyping:** a subtype must honour the parent's contract—accepting the same or wider inputs, promising the same or stronger outputs, and preserving invariants.
- **Real-world taxonomy != code subtyping:** a mutable `Square` is not a substitutable `Rectangle`, and a `ReadOnlyStack` is not a substitutable `Stack`; model shared capabilities with narrower interfaces or immutable siblings.
- **Eliminate surprise failures:** never override a method to `pass` or raise `NotImplementedError`, and never force callers into `isinstance` branching.
- **Verify with contract tests:** run one shared contract test suite against every implementation of a base type or interface.

## Go deeper on the site

- [34.2 · Open/Closed Principle (OCP)](../02-open-closed-principle/README.md): the previous lecture
- [34.4 · Interface Segregation Principle (ISP)](../04-interface-segregation-principle/README.md): the next lecture
- [Quiz: LSP, substitution](/practice/quiz/solid-in-depth-lsp/)
- [Track 34 overview](../README.md)

## Further reading

- Barbara Liskov and Jeannette Wing, [A Behavioral Notion of Subtyping](https://www.cs.cmu.edu/~wing/publications/LiskovWing94.pdf), ACM TOPLAS, 1994.
- Robert C. Martin, *Clean Architecture* (2017), chapter 9, "LSP: The Liskov Substitution Principle".

## Next

**[34.4 · Interface Segregation Principle (ISP)](../04-interface-segregation-principle/README.md)**: keeping an interface to what its callers need.
