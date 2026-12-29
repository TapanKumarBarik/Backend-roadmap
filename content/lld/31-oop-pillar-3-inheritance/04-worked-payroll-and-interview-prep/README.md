> **Track:** [31 · OOP Pillar 3: Inheritance](../README.md) · **Part 4 of 4**

# 31.4 · Worked Payroll, Practice & Interview Q&A

<!-- hero: lld -->
**Low-Level Design · Lecture 31.4 · 30 minutes** · Prerequisites: [31.3 · LSP, Fragile Base Class & Composition](../03-lsp-fragile-base-and-composition/README.md).

> [!sixty]
> 1. The base class defines the shared part (`name`, `summary`) and the one varying method (`pay`).
> 2. Each subclass overrides only `pay`; callers loop over employees without type checks.
> 3. `Manager` extends `Salaried` with `super().pay() + 500`.
> 4. Use integer money (here whole units) to avoid float rounding.
> 5. Explain: base, what varies, the loop that does not change.

> [!TIP]
> **Study pack** · [Inheritance · shared guide · PDF](/notes/lld-study-pack/oop-03-inheritance.pdf)

## Roadmap

This lecture pulls the whole pillar into one worked example, a payroll with three kinds of employee, then drills the edge cases and questions interviewers push on. The goal is a design you can explain in order: **base, what varies, the loop that does not change**.

After this lecture you will be able to:

- build a base class and two subclasses that override one method
- loop over mixed employees without a type check
- extend a subclass with `super()` instead of copying
- name the edge cases and anti-patterns of inheritance
- give the two-minute spoken answer on inheritance

> [!key] **Put the shared part in the base class and override only what varies.** The calling loop never changes when you add a type.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then add a `Contractor` class paid per hour and check the loop is untouched.

## A puzzle: one loop over three kinds of employee

A salaried, an hourly (with overtime) and a manager employee are put in one list. What does the loop print and what is the total?

```python
class Employee:
    def __init__(self, name):
        self.name = name

    def pay(self):
        raise NotImplementedError

    def summary(self):
        return f"{self.name}: {self.pay()}"


class Salaried(Employee):
    def __init__(self, name, annual):
        super().__init__(name)
        self.annual = annual

    def pay(self):
        return self.annual // 12


class Hourly(Employee):
    def __init__(self, name, rate, hours):
        super().__init__(name)
        self.rate, self.hours = rate, hours

    def pay(self):
        overtime = max(0, self.hours - 160)
        return (self.hours - overtime) * self.rate + overtime * self.rate * 3 // 2


class Manager(Salaried):
    def pay(self):
        return super().pay() + 500


team = [Salaried("ann", 60000), Hourly("bob", 20, 170), Manager("cy", 72000)]
for e in team:
    print(e.summary())
print(sum(e.pay() for e in team))
```

<details>
<summary>Answer</summary>

```text
ann: 5000
bob: 3500
cy: 6500
15000
```

The same `summary()` works for all of them. Ann earns `60000 // 12 = 5000`, Bob worked 170 hours at 20 with 10 hours of overtime at 1.5 times (`160 x 20 + 10 x 30 = 3500`), and Cy earns `72000 // 12 + 500 = 6500`. The total is `15000`. Adding a new employee type means adding a class; the loop never changes.

</details>


## 16. Full worked walkthrough: employees and payroll

Requirement: three kinds of employee. Everyone has a name and base salary. A manager gets a bonus per report. An engineer gets a level multiplier. An intern has a fixed stipend. A `Payroll` totals everything and does not care which kind it holds.

**Employee Hierarchy (Manager & Engineer):**

```mermaid
classDiagram
  direction TB
  class Employee {
    <<abstract>>
    +str name
    #float base
    +monthly_pay()* float
    +describe() str
  }
  class Manager {
    -int reports
    +monthly_pay() float
  }
  class Engineer {
    -int level
    +monthly_pay() float
  }
  Employee <|-- Manager
  Employee <|-- Engineer
```

**Employee Hierarchy (Intern):**

```mermaid
classDiagram
  direction LR
  class Employee {
    <<abstract>>
    +str name
    #float base
    +monthly_pay()* float
  }
  class Intern {
    +monthly_pay() float
  }
  Employee <|-- Intern
```

**Payroll Consumer:**

```mermaid
classDiagram
  direction LR
  class Payroll {
    +total(staff) float
  }
  class Employee {
    <<abstract>>
    +monthly_pay()* float
    +describe() str
  }
  Payroll ..> Employee : uses
```

````carousel
```python
from abc import ABC, abstractmethod

class Employee(ABC):
    def __init__(self, name, base):
        if base < 0:
            raise ValueError("base must not be negative")
        self.name = name
        self._base = base

    @abstractmethod
    def monthly_pay(self):
        ...

    def describe(self):
        return f"{self.name}: {self.monthly_pay():.2f}"


class Manager(Employee):
    def __init__(self, name, base, reports):
        super().__init__(name, base)
        self._reports = reports
    def monthly_pay(self):
        return self._base + 100 * self._reports


class Engineer(Employee):
    def __init__(self, name, base, level):
        super().__init__(name, base)
        self._level = level
    def monthly_pay(self):
        return self._base * (1 + 0.1 * self._level)


class Intern(Employee):
    def monthly_pay(self):
        return 500.0


class Payroll:
    def total(self, staff):
        return sum(e.monthly_pay() for e in staff)


# ---- tests ----
staff = [Manager("Ira", 3000, 4), Engineer("Kai", 2000, 3), Intern("Zed", 0)]
assert Payroll().total(staff) == 6500          # 3400 + 2600 + 500
assert staff[0].describe() == "Ira: 3400.00"
try:
    Employee("x", 1)
    raise SystemExit("abstract class was instantiated")
except TypeError:
    pass
print("all payroll tests passed")
```

<!-- slide -->

```csharp
public abstract class Employee
{
    public string Name { get; }
    protected decimal Base { get; }
    protected Employee(string name, decimal baseSalary)
    {
        if (baseSalary < 0) throw new ArgumentOutOfRangeException(nameof(baseSalary));
        Name = name; Base = baseSalary;
    }
    public abstract decimal MonthlyPay();
    public string Describe() => $"{Name}: {MonthlyPay():F2}";
}

public sealed class Manager(string name, decimal b, int reports) : Employee(name, b)
{
    public override decimal MonthlyPay() => Base + 100 * reports;
}

public sealed class Engineer(string name, decimal b, int level) : Employee(name, b)
{
    public override decimal MonthlyPay() => Base * (1 + 0.1m * level);
}

public sealed class Intern(string name, decimal b) : Employee(name, b)
{
    public override decimal MonthlyPay() => 500m;
}

public class Payroll
{
    public decimal Total(IEnumerable<Employee> staff) => staff.Sum(e => e.MonthlyPay());
}
```
````

What to notice:

- `Payroll.total` never mentions a concrete kind. Add `Contractor` and it still works. That is subtyping paying off.
- `Employee` is abstract, so you cannot build a half-defined employee.
- Validation lives once, in the base constructor, and every child inherits it by calling `super().__init__`.
- Every child can stand in for `Employee`, so LSP holds: nobody throws "not supported".

**Extension point.** Interviewer says "add a `Contractor`." One new subclass that overrides `monthly_pay`; `Payroll` is untouched. If the contractor is paid hourly and needs a different constructor shape, stop. Inheritance is now straining, so compose a pay rule object instead (section 15).


## 17. Edge cases interviewers push on

- **Does Python call the parent `__init__` automatically?** No. If the child defines `__init__`, you must call `super().__init__()` yourself. If the child defines none, the parent's is used.
- **Is `super()` the parent?** No, it is the next class in the MRO. Under multiple inheritance it can be a sibling.
- **`virtual` forgotten in C#.** Defining the same method in the child *hides* it (`new`). Calls through a parent variable run the parent method. Always add `virtual` and `override` on purpose.
- **Calling an overridable method in a constructor.** The child override can run before the child's fields exist.
- **Diamond and `__init__` arguments.** Under cooperative `super()` every class must accept `*args, **kwargs` and pass them on, or the chain breaks.
- **`isinstance` versus `type()`.** `type(x) == Parent` is False for a child. Usually you want `isinstance`.


## 18. Anti-patterns

| Anti-pattern | Why it hurts | Better |
| :--- | :--- | :--- |
| **Inheritance for reuse only** (`Stack(list)`) | Stack now exposes `insert`, `sort`, and every list method. | Hold a list inside. |
| **Deep trees** (5+ levels) | You must read every level to know what a call does. | Keep to 2 or 3, or compose. |
| **Child that disables parent behaviour** | Violates LSP. | Move the method down, or compose. |
| **Type-checking ladders** (`if isinstance(x, A) ... elif isinstance(x, B)`) | Polymorphism is missing; every new child edits the ladder. | Put the behaviour on the class. |
| **Multiple inheritance of stateful classes** | Initialisation order and MRO surprises. | One real parent plus small stateless mixins. |


## 21. Practice exercises

Try each one before opening the answer. Then run it as code in the practice pages listed after the exercises.

**Exercise 1.** `Animal` has `speak()` returning `"..."`. Write `Dog` and `Cat` that override it, and a function `chorus(animals)` that returns all their sounds.

<details>
<summary>Answer</summary>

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

def chorus(animals):
    return [a.speak() for a in animals]

print(chorus([Dog(), Cat(), Animal()]))   # ['woof', 'meow', '...']
```

`chorus` works for any `Animal`, including ones written later.
</details>

**Exercise 2.** `Vehicle(wheels)` stores `wheels`. `Car` is a vehicle with 4 wheels and a `doors` count; `Bike` has 2 wheels. Use `super().__init__`.

<details>
<summary>Answer</summary>

```python
class Vehicle:
    def __init__(self, wheels):
        self.wheels = wheels

class Car(Vehicle):
    def __init__(self, doors):
        super().__init__(4)
        self.doors = doors

class Bike(Vehicle):
    def __init__(self):
        super().__init__(2)

print(Car(4).wheels, Bike().wheels)   # 4 2
```
</details>

**Exercise 3.** Without running it, what is the MRO of `class X(A, B)` where `A(Base)` and `B(Base)`? Then check it.

<details>
<summary>Answer</summary>

`X, A, B, Base, object`. `merge([A, Base, object], [B, Base, object], [A, B])`: take `A`; `Base` is in the tail of the second list, so take `B`; then `Base`, then `object`.

```python
class Base: pass
class A(Base): pass
class B(Base): pass
class X(A, B): pass
print([k.__name__ for k in X.__mro__])   # ['X', 'A', 'B', 'Base', 'object']
```
</details>

**Exercise 4.** This code prints twice the right count. Find the bug and fix it without touching `Basket`.

```python
class Basket:
    def __init__(self): self.items = []
    def add(self, x): self.items.append(x)
    def add_all(self, xs):
        for x in xs: self.add(x)

class Counting(Basket):
    count = 0
    def add(self, x):
        self.count += 1
        super().add(x)
    def add_all(self, xs):
        self.count += len(xs)
        super().add_all(xs)
```

<details>
<summary>Answer</summary>

`super().add_all` calls `self.add`, which is the child's `add`, which counts again. Remove the extra count from `add_all` (let it just call `super().add_all`), or better, wrap a `Basket` instead of inheriting.

```python
class Counting(Basket):
    def __init__(self):
        super().__init__()
        self.count = 0
    def add(self, x):
        self.count += 1
        super().add(x)
    # no add_all override needed: the parent calls our add()

c = Counting()
c.add_all([1, 2, 3])
print(c.count)   # 3
```
</details>

**Exercise 5.** Make a `LoudMixin` that upper-cases the result of `speak()` of whatever class it is mixed into.

<details>
<summary>Answer</summary>

```python
class Dog:
    def speak(self):
        return "woof"

class LoudMixin:
    def speak(self):
        return super().speak().upper()

class LoudDog(LoudMixin, Dog):
    pass

print(LoudDog().speak())   # WOOF
```

The mixin comes first, so its `speak` runs first and `super()` reaches `Dog`.
</details>

### Practice problems on the site

Solve these in the browser. They run real tests.

- [Person, Student and Teacher](/practice/code/oop-person-student-teacher/)
- [Vehicle, Car and Bike](/practice/code/oop-vehicle-super/)
- [Multilevel Inheritance](/practice/code/oop-multilevel-inheritance/)
- [Multiple Inheritance and MRO](/practice/code/oop-multiple-inheritance-mro/)
- [Employees and Payroll](/practice/code/oop-employee-payroll/)
- [UML: Inheritance](/practice/code/uml-inheritance-vehicles/)


## 22. Mini project: a plugin-style report generator

Build a small system that uses inheritance where it fits and composition where it does not.

**Requirements**

1. An abstract `Report` with `title`, an abstract `body()` method, and a concrete `render()` that returns the title, a line of dashes, then the body (a template method).
2. Three children: `SalesReport`, `InventoryReport`, `AuditReport`, each with its own `body()`.
3. A mixin `TimestampMixin` that adds `generated_at` to the rendered output. Use a fixed clock in tests (inject a function, do not call the real time).
4. An `Exporter` held **by composition**: `TextExporter` and `JsonExporter`, so adding a format never adds a report subclass.
5. A test that renders every report with every exporter (3 x 2 = 6 combinations), and a test that `Report("x")` cannot be created.

**Stretch:** an `AppError` hierarchy (`ReportError`, `ExportError`) and a test that catches the family.

**Design check:** draw the class diagram. If any arrow means has-a but is drawn as inheritance, fix it.


## 23. Interview questions

<details>
<summary><strong>1. What is inheritance and why use it? [BASIC]</strong></summary>

It is a relationship where a child class reuses and extends a parent class. It gives code reuse and subtyping (a child can be used wherever the parent is expected). Subtyping is the more important benefit because it lets one piece of code work with many kinds of objects.
</details>

<details>
<summary><strong>2. What is the difference between overriding and extending? [BASIC]</strong></summary>

Overriding replaces the parent method. Extending overrides it but also calls `super().method()` (or `base.Method()` in C#) so the parent's behaviour still runs and the child adds to it.
</details>

<details>
<summary><strong>3. What does `super()` do in Python? [BASIC]</strong></summary>

It returns a proxy to the next class in the object's MRO after the current class. In single inheritance that is the parent. In multiple inheritance it may be a sibling, which is what lets mixins cooperate.
</details>

<details>
<summary><strong>4. Explain the diamond problem and how Python and C# handle it. [TRICKY]</strong></summary>

It is when `D` inherits from `B` and `C`, which both inherit from `A`, so a call could reach `A` along two paths, with possible double initialisation or an unclear winner. Python builds one flat, repeat-free MRO using C3 linearisation (children before parents, declared order kept), so each class appears once. C# avoids it by allowing one base class only; interfaces may form a diamond and clashing default methods must be resolved explicitly.
</details>

<details>
<summary><strong>5. Compute the MRO of <code>class D(B, C)</code>, with B and C both children of A. [TRICKY]</strong></summary>

`L[D] = D + merge([B, A, object], [C, A, object], [B, C])`. Take `B`. `A` is blocked (in the tail of the second list), so take `C`. Then `A`, then `object`. Result: `D, B, C, A, object`.
</details>

<details>
<summary><strong>6. State the Liskov Substitution Principle with an example. [BASIC]</strong></summary>

Objects of a subtype must be usable wherever the supertype is expected without breaking correctness. A `Square` that makes `set_width` also change the height breaks code written for `Rectangle` that sets width and height independently. A `Penguin` whose `fly()` throws breaks code that trusts `Bird`.
</details>

<details>
<summary><strong>7. What is the fragile base class problem? [TRICKY]</strong></summary>

A change inside a parent that keeps its public interface can still break children, because they depend on the parent's internal calls (for example `add_all` calling `add`). It happens because inheritance exposes the parent's implementation to the child. Shallow trees, documented self-use, sealing and composition reduce it.
</details>

<details>
<summary><strong>8. Why prefer composition over inheritance? When is inheritance still right? [SCENARIO]</strong></summary>

Composition couples only to a public interface, can be swapped at run time, is easy to test with fakes, and avoids class explosions when there are several axes of variation. Inheritance is right for a true stable is-a, framework base classes, exception hierarchies, and abstract bases with a template method.
</details>

Practise out loud with the interview sets [Inheritance, Abstraction and Polymorphism](/practice/interview/oop-inheritance-and-polymorphism/) and [OOP four pillars questions](/practice/interview/oop-four-pillars/).


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Payroll: Four Kinds of Employee, Paid in Whole Cents](/practice/code/payroll-pay-in-cents/):** override only pay(), with integer cents and half-up rounding.
- **[Payroll: Report Plugins That Register Themselves](/practice/code/payroll-report-plugins-register-themselves/):** a template method and a subclass hook: adding a report is one class.
- **[Payroll: One Bad Employee Must Not Stop the Run](/practice/code/payroll-run-isolates-failures/):** duck-typed run that records each failure and pays the rest.

More practice on the same ideas:

- **[Employees and Payroll](/practice/code/oop-employee-payroll/):** a payroll hierarchy.
- **[Employee Payroll Class Hierarchy](/practice/code/lld-employee-payroll/):** the full interview version.
- **[Vehicle Hierarchy with super()](/practice/code/oop-vehicle-super/):** extend with super().
- **[Multilevel Inheritance](/practice/code/oop-multilevel-inheritance/):** a Manager built on a Salaried.

For more practice, take the full quiz set [OOP pillar 3: worked payroll and interview prep](/practice/quiz/oop-inheritance-worked-payroll/) (16 questions).

## What you'd say in two minutes


> "Inheritance lets a child class build on a parent class: it gets the parent's attributes and methods, adds its own, and overrides what it needs. It gives code reuse and subtyping, so a child can be used wherever the parent is expected.
>
> In Python a lookup goes instance, class, then the parents in MRO order. I call `super().__init__()` so the parent half is built first. `super()` means 'the next class in the MRO', which is what makes mixins and the diamond work; C3 linearisation gives one flat order with children before parents. C# allows one base class plus interfaces, so it avoids the diamond by design.
>
> I inherit only for a true is-a where the child keeps every promise of the parent (Liskov). A Square that breaks Rectangle's setters or a Penguin that throws in `fly()` is a violation. Inheritance also couples children to the parent's internals, the fragile base class problem, so I keep trees shallow and prefer composition for has-a and for several axes of variation. I still use inheritance for framework bases, exception hierarchies and abstract bases with a template method."

## One-page cheat sheet


| Topic | Python | C# |
| :--- | :--- | :--- |
| Declare | `class B(A):` | `class B : A` |
| Parent constructor | `super().__init__(...)` | `: base(...)` |
| Call parent method | `super().m()` | `base.M()` |
| Allow override | automatic | `virtual` / `abstract` |
| Override | redefine | `override` |
| Forbid override or inherit | `@final` hint only | `sealed` |
| Multiple parents | yes, MRO by C3 | classes no, interfaces yes |
| Abstract | `ABC` + `@abstractmethod` | `abstract` |
| Type check | `isinstance`, `issubclass` | `is`, `as`, `IsAssignableFrom` |
| Order of resolution | `Class.__mro__` | single chain |
| Protected | `_name` by convention | `protected` |
| Root class | `object` | `System.Object` |

**Five habits:** keep trees shallow; call the parent constructor; override with the same contract; make bases abstract; reach for composition when in doubt.

## Quiz

1. **What belongs in the `Employee` base class vs. its subclasses?**
   <details><summary>Show Answer</summary>The base class holds shared state/formatting (`name`, `summary()`) and the abstract `pay()` contract; each subclass (`Salaried`, `Hourly`, `Manager`) implements only `pay()`.</details>
2. **How does `Manager` reuse `Salaried`'s pay calculation cleanly?**
   <details><summary>Show Answer</summary>By inheriting from `Salaried` and returning `super().pay() + self._bonus` (C#: `base.Pay() + _bonus`).</details>
3. **Why does `total_payroll(employees)` never need an `isinstance` check?**
   <details><summary>Show Answer</summary>Every employee honours the `Employee.pay()` contract, so `sum(e.pay() for e in employees)` works for all current and future subclasses.</details>
4. **When should you switch from an `Employee` inheritance tree to composition (`PayStrategy`)?**
   <details><summary>Show Answer</summary>When an employee's pay model needs to change dynamically at runtime or when roles combine independently.</details>
5. **Why does the payroll example use integer money units?**
   <details><summary>Show Answer</summary>To avoid binary floating-point rounding drift when summing payroll across many employees.</details>
6. **How should you structure your explanation of an inheritance design in an interview?**
   <details><summary>Show Answer</summary>1) The **base contract** and shared invariants, 2) **what varies** in each subclass, and 3) the **caller loop** that stays unchanged.</details>

For more practice, take the full quiz set [LLD: Worked Payroll, Practice & Interview Q&A](/practice/quiz/lld-core-31-04-worked-payroll/) (16 questions).

> [!cheatsheet] Worked Payroll & Inheritance Interview — Master Cheat Sheet
> ### 1. Payroll & Template Method Structure
> - **Base (`ABC`):** Owns shared fields (`name`), shared helpers (`summary()`), and `@abstractmethod def pay()`.
> - **Subclasses:** Override only `pay()`; `Manager(Salaried)` extends with `super().pay() + self._bonus`.
> - **Caller Loop:** `sum(e.pay() for e in employees)` has zero `isinstance` branches.
>
> ### 2. Python vs. C# Quick Reference
> - **Inherit / Chain:** `class B(A):` + `super().__init__(...)` vs. `class B : A` + `: base(...)`.
> - **Override:** Automatic in Python vs. `virtual`/`abstract` + `override` in C#.
> - **Integer Money:** Store cents/whole units as `int` (or `Decimal`)—never `float`.
>
> ### 3. Interview Checklist
> - [ ] Explain base contract -> varying subclasses -> unchanged caller loop
> - [ ] Enforce invariants (e.g. `hours >= 0`, `rate >= 0`) in every constructor
> - [ ] Use composition (`PayStrategy`) if roles must change at runtime
> - [ ] Never inherit if the child would raise `NotImplementedError` on a base method

## Check yourself

> [!check]
> - I can build a base class and two subclasses that override one method
> - I can loop over mixed employees without a type check
> - I can extend a subclass with `super()` instead of copying
> - I can name the edge cases and anti-patterns of inheritance
> - I can give the two-minute spoken answer on inheritance

## Go deeper on the site

- [31.3 · LSP, Fragile Base Class & Composition](../03-lsp-fragile-base-and-composition/README.md): the previous lecture
- [Track 31 overview](../README.md)

## Further reading


- [Python docs: `super()`](https://docs.python.org/3/library/functions.html#super), the built-in reference, including the note on multiple inheritance.
- [The Python 2.3 Method Resolution Order](https://docs.python.org/3/howto/mro.html), the official essay explaining C3 linearisation with worked examples.
- [Python tutorial: Inheritance](https://docs.python.org/3/tutorial/classes.html#inheritance) and [Multiple Inheritance](https://docs.python.org/3/tutorial/classes.html#multiple-inheritance).
- [Python docs: `abc`, Abstract Base Classes](https://docs.python.org/3/library/abc.html).
- [Raymond Hettinger: Python's super() considered super!](https://rhettinger.wordpress.com/2011/05/26/super-considered-super/), a practical guide to cooperative inheritance.
- [Microsoft Learn: Inheritance in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/inheritance), the official C# guide.
- [Microsoft Learn: `sealed` modifier](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/keywords/sealed) and [`base` keyword](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/keywords/base).
- [Wikipedia: Liskov substitution principle](https://en.wikipedia.org/wiki/Liskov_substitution_principle) and [Fragile base class](https://en.wikipedia.org/wiki/Fragile_base_class).

## Summary

- **Centralize shared structure, isolate what varies:** Put `name`, `summary()`, and abstract `pay()` in `Employee`, and override only `pay()` in subclasses.
- **Extend via `super()`:** `Manager(Salaried)` adds its bonus with `super().pay() + self._bonus` without duplicating salary logic.
- **Keep callers branch-free:** `total_payroll(employees)` loops over `e.pay()` with no `isinstance` checks and exact integer money.
- **Know when to compose:** If an employee's pay rule must swap at runtime, compose a `PayStrategy` instead of a rigid class tree.

## Next

**[32 · OOP Pillar 4: Polymorphism](../../32-oop-pillar-4-polymorphism/README.md)**: inheritance lets many classes share a contract; the next pillar shows what that buys you, one call and many behaviours.
