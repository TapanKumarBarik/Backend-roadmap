> **Track:** [32 · OOP Pillar 4: Polymorphism](../README.md) · **Part 1 of 4**

# 32.1 · Concepts & Side-by-Side Polymorphic Code

<!-- hero: lld -->
**Low-Level Design · Lecture 32.1 · 35 minutes** · Prerequisites: [31.4 · Worked Payroll, Practice & Interview Q&A](../../31-oop-pillar-3-inheritance/04-worked-payroll-and-interview-prep/README.md).

> [!sixty]
> 1. **Polymorphism**: the same call (`shape.area()`) does the right thing for each kind of object.
> 2. Python uses **duck typing**: if it has the method, it works; no common base is needed.
> 3. A function written once (`total_area`) keeps working when a new type appears.
> 4. Built-ins are polymorphic too: `len()` works on strings, lists and dicts.
> 5. The opposite smell is an `if isinstance` ladder in the caller.

> [!TIP]
> **Study pack** · [Polymorphism · shared guide · PDF](/notes/lld-study-pack/oop-04-polymorphism.pdf)

## Roadmap

Polymorphism is one idea: **the caller asks, the object decides**. You write `shape.area()` once and each kind of shape does the right thing. This lecture shows the idea in Python and C#, side by side, including duck typing and the built-ins you already use.

After this lecture you will be able to:

- explain polymorphism as "same call, different behaviour"
- write a function that works for any new shape without edits
- say what duck typing is and when it is enough
- list the built-ins that are already polymorphic
- name the `isinstance` ladder as the opposite smell

> [!key] **Write the caller once against a method name, and let each object supply its own version.** A new type then costs a new class, not a new branch.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then add a `Triangle` class and confirm `total_area` needs no change.

## A puzzle: adding a shape without touching the caller

`total_area` sums `s.area()` for circles and rectangles. A triangle class is added later. What happens, and what does `len` do on different objects?

```python
class Circle:
    def __init__(self, r):
        self.r = r

    def area(self):
        return round(3.14159 * self.r ** 2, 2)


class Rect:
    def __init__(self, w, h):
        self.w, self.h = w, h

    def area(self):
        return self.w * self.h


def total_area(shapes):
    return sum(s.area() for s in shapes)          # no type checks


print(total_area([Circle(1), Rect(2, 3)]))


class Triangle:                                     # new type: total_area unchanged
    def __init__(self, b, h):
        self.b, self.h = b, h

    def area(self):
        return self.b * self.h / 2


print(total_area([Circle(1), Rect(2, 3), Triangle(4, 5)]))
print(len("abc"), len([1, 2]), len({1: 2}))        # len() is polymorphic too
```

<details>
<summary>Answer</summary>

```text
9.14
19.14
3 2 1
```

The first total is `9.14` (3.14 + 6). Adding `Triangle` required no change to `total_area`; the total becomes `19.14`. The function relied only on the `area()` method, not on the type. `len("abc")`, `len([1, 2])` and `len({1: 2})` print `3 2 1`: one built-in, three different objects.

</details>


## The smell: the `if/elif` ladder

Prompt: *"Add a Black Friday discount without touching checkout."*

The smell in the first draft: a function with `if kind == "student": ... elif kind == "vip": ...`, or an `isinstance` chain, copied into reports, emails and invoices. Every new rule means opening working code in several files and hoping you did not break a branch. The fix is one class per branch behind one method, so the runtime picks the branch. Section 6 shows the refactor.


## What you will learn

The word "polymorphism" is Greek for "many forms". It sounds scary, but the idea is small. By the end of this chapter you will be able to:

1. Explain polymorphism in one sentence and with the `speak()` example.
2. Name the **two kinds**: compile-time (overloading, operators, generics) and runtime (overriding).
3. Explain why Python has no overloading and what you write instead.
4. Use `virtual`, `override`, `new` and `sealed` in C# and know what each one does to the call.
5. Describe **dynamic dispatch**: how the program finds the right method at runtime.
6. Overload operators (`+`, `==`, `<`, `len()`) on a `Money` class in both languages.
7. Use duck typing and `typing.Protocol` for polymorphism without inheritance.
8. Replace an `if/elif` ladder with classes, and connect it to the open/closed principle and the strategy pattern.
9. Avoid the classic traps: `isinstance` chains, LSP violations, and calling overridable methods in constructors.

**Compile-time (static) polymorphism:**

```mermaid
flowchart LR
  S["Compile-time (static)"] --> O["Method overloading"]
  S --> OP["Operator overloading"]
  S --> G["Generics"]
```

**Runtime (dynamic) polymorphism:**

```mermaid
flowchart LR
  R["Runtime (dynamic)"] --> OV["Overriding via inheritance"]
  R --> IF["Implementing an interface"]
  R --> DT["Duck typing (Python)"]
```

Before this chapter, you learned that inheritance lets a subclass reuse and change what a parent class does. Polymorphism is the **payoff**: because a `Dog` *is an* `Animal`, any code that works with an `Animal` also works with a `Dog`, and the `Dog` gets to answer in its own way.


## 2. Concept: one interface, many forms

> [!key]
> **Polymorphism** lets the same call (`shape.area()`, `animal.speak()`, `a + b`) run **different code** depending on the **type of the thing you call it on**. The caller depends on a *contract* (the method name and meaning), never on a *concrete class*.

### The `speak()` example

Imagine a farm program. Every animal can `speak()`, but a dog says "Woof" and a cat says "Meow". Without polymorphism you would write:

```python
def make_noise(animal):
    if animal.kind == "dog":
        return "Woof"
    elif animal.kind == "cat":
        return "Meow"
    # add a cow? edit this function. Again. And again.
```

With polymorphism each class owns its own answer, and the caller is one line: `animal.speak()`. A new `Cow` class appears and `make_noise` stays exactly as it is.

### Two kinds of polymorphism

Languages decide *which code runs* at one of two moments. That moment is the whole difference.

| | Compile-time (static, early binding) | Runtime (dynamic, late binding) |
| :--- | :--- | :--- |
| **Decided** | Before the program runs, by the compiler (or never, in Python) | While the program runs, by looking at the real object |
| **Decided by** | The **declared types** of the arguments | The **actual type** of the object |
| **Main tools** | Method overloading, operator overloading, generics | Overriding (inheritance), interface implementation, duck typing |
| **Keyword (C#)** | Several methods with one name and different parameters | `virtual` / `override`, `abstract`, interfaces |
| **In Python** | No overloading; use default args, `*args`, `singledispatch`. Operators and generics exist | Every method call is dynamic, so it works out of the box |
| **Speed** | A direct jump, no lookup | One extra pointer hop (tiny) |
| **Example** | `Print(int)` vs `Print(string)` | `animal.Speak()` where `animal` is really a `Dog` |

A memory trick: **overload = same name, different parameters, picked by the compiler. Override = same name, same parameters, picked by the object.**


## 3. Explanation

### 3.1 Overloading in C#

C# lets one class hold several methods with the same name, as long as their **signatures** differ (number, types or order of parameters). The return type alone does not count.

The compiler picks the overload at compile time. It looks at the *declared* types of your arguments, finds every method that could accept them, and chooses the **best match**. Roughly: an exact match wins over a widening conversion (`int` to `long`), and a specific type wins over `object`.

Three facts that surprise beginners:

- **The compiler uses the variable's declared type, not the real object.** If `object o = "hi"`, a call `Show(o)` picks `Show(object)`, even though `o` really holds a string.
- **Ambiguity is a compile error.** `Log(null)` with `Log(string)` and `Log(Exception)` fails, because `null` fits both equally well. Cast it: `Log((string?)null)`.
- **Overloading is not inheritance.** It works inside one class, with no parent or child needed.

### 3.2 Overloading in Python (it does not exist)

A Python class body runs top to bottom and fills a dictionary. If you write two methods with the same name, the **second silently replaces the first**. So Python has no overloading. You get the same effect with these tools:

| Need | Tool | Use when |
| :--- | :--- | :--- |
| Optional input | **Default arguments** `def show(text, times=1)` | One behavior, some inputs optional (most cases) |
| Any number of inputs | `*args`, `**kwargs` | Sums, wrappers, pass-through |
| Branch on type | `isinstance` | One small function, two or three types |
| Many types, extensible | `functools.singledispatch` (functions) and `singledispatchmethod` (methods) | Real type-based dispatch that other code can extend |
| Help type checkers | `typing.overload` | Documenting signatures for tools; it changes nothing at runtime |

`singledispatch` looks at the type of the **first argument only**. It is real polymorphism: new types can register new handlers without touching old code.

### 3.3 Overriding in C#: `virtual`, `override`, `new`, `sealed`

In C# a method is **not** overridable by default. You opt in:

- `virtual` in the base class: "children may replace this."
- `override` in the child: "I replace it, and the replacement is used even through a base reference."
- `abstract`: "no body here; every concrete child must provide one."
- `sealed override`: "I replace it, and nobody below me may replace it again." Sealing also lets the runtime skip the lookup and call directly.
- `new`: "I am a **different** method that just happens to share the name." This is **hiding**, not overriding.

The tricky part is `new`. With `override`, the variable's declared type does not matter. With `new`, it does:

| Call | Method is `override` | Method is `new` |
| :--- | :--- | :--- |
| `Base b = new Derived(); b.M()` | Derived's version | **Base's version** |
| `Derived d = new Derived(); d.M()` | Derived's version | Derived's version |

So with `new`, the same object answers differently depending on the variable you hold it in. That breaks the promise of polymorphism, so treat a `new` warning as a bug until proven otherwise.

### 3.4 Overriding in Python: every method is virtual

Python has no `virtual`, no `override` keyword and no `new`. **Every method call is looked up at runtime on the real object.** You just define a method with the same name in the child. Two consequences:

- Hiding cannot happen. A variable annotated `Base` still finds `Derived`'s method, because the annotation is only a hint.
- `super().method()` calls the parent version when you want to extend rather than replace.
- You *can* ask for the parent version on purpose: `Base.hello(obj)`.

### 3.5 How dynamic dispatch works

**Dynamic dispatch** is the step where the program decides, at call time, which method body to run.

**In C# (and Java, C++).** Each class with virtual methods has a table of function addresses called a **vtable** (virtual method table). Every object carries a hidden pointer to its class's table. A virtual call does three small steps: follow the object's pointer to its table, read the entry at a fixed slot number (say slot 0 for `Speak`), and jump to that address. `Dog`'s table has `Dog.Speak` in slot 0; `Cat`'s has `Cat.Speak`. Same slot, different address. That is the whole trick. An `override` **replaces the entry in the inherited slot**. A `new` method gets a **fresh slot** and leaves the old one alone, which is exactly why a base reference still reaches the base method.

**In Python.** There is no fixed table. When you run `obj.speak()`, Python looks for `speak` on the object, then walks the class's **method resolution order** (`type(obj).__mro__`, for example `Loud, Derived, Base, object`) and uses the **first class that defines it**. The method is then bound to `obj` as `self`. Because `self.hello()` inside `Base.greet` also starts the search from the real class of `self`, a parent method can call a child's override. That is the idea behind the *template method* pattern.

### 3.6 Operator overloading

`a + b` is just a method call in disguise. In Python it runs `a.__add__(b)`; in C# it runs a `static operator +`. When you define these for your own class, the class feels built in.

| You write | Python calls | C# defines |
| :--- | :--- | :--- |
| `a + b`, `a - b`, `a * 2` | `__add__`, `__sub__`, `__mul__` | `operator +`, `-`, `*` |
| `3 * a` | `a.__rmul__(3)` | `operator *(int, Money)` |
| `a == b` | `__eq__` (and `__hash__`!) | `operator ==` and `!=` (plus `Equals`, `GetHashCode`) |
| `a < b` | `__lt__` (use `functools.total_ordering` for the rest) | `operator <` and `>` (pairs required) |
| `len(x)` | `__len__` | a `Count` property |
| `x[i]` | `__getitem__` | an indexer `this[int i]` |
| `x(...)` | `__call__` | a method or delegate |
| `str(x)`, `print(x)` | `__str__` (and `__repr__` for debugging) | `ToString()` |

**`NotImplemented` (Python).** If `__add__` receives something it does not understand, do **not** raise an error. Return the special value `NotImplemented`. Python then tries the *other* operand's reflected method (`__radd__`), and only if that also gives up does it raise `TypeError`. That lets two classes you never edited cooperate. For `==`, returning `NotImplemented` makes Python fall back to comparing identity, which gives `False`.

**Use operators only when the meaning is obvious** (money, vectors, dates, matrices). Never make `+` send an email.

### 3.7 Duck typing and structural typing

> "If it walks like a duck and quacks like a duck, it is a duck."

In Python you can pass **any** object to a function if it has the methods the function calls. No shared parent is needed. This is polymorphism with **no inheritance at all**. The risk is that a typo or a missing method only fails when that line runs.

`typing.Protocol` gives duck typing a name that tools can check. You describe the *shape* (`def speak(self) -> str`), and any class with that method matches, without writing `class Robot(Speaker)`. This is **structural typing**: a match by shape. C# interfaces are **nominal**: a class must say `: ISpeaker` on purpose.

### 3.8 Parametric polymorphism (generics)

Sometimes the same *code* works for many types: "return the first item of a list". **Generics** let you write it once with a type placeholder. In C# it is `T First<T>(IList<T> items)`; in Python you annotate with `TypeVar("T")`. The same function works for `int`, `str`, `Order`, and the type checker keeps the types straight: a list of `int` gives back an `int`. This is resolved at compile time (or by the type checker), so it belongs to the static family.


## 4. Code: seeing it work

### 4.1 One call, many forms

Notice that `Duck` has no parent class in Python and implements only an interface in C#. It still works in the same loop.

````carousel
```python
class Animal:
    def speak(self) -> str:
        return "..."


class Dog(Animal):
    def speak(self) -> str:
        return "Woof"


class Cat(Animal):
    def speak(self) -> str:
        return "Meow"


class Duck:  # no Animal parent at all
    def speak(self) -> str:
        return "Quack"


for creature in [Dog(), Cat(), Animal(), Duck()]:
    print(type(creature).__name__, "says", creature.speak())
```

<!-- slide -->

```csharp
using System;
using System.Collections.Generic;

public interface ISpeaker { string Speak(); }

public class Animal : ISpeaker
{
    public virtual string Speak() => "...";
}

public class Dog : Animal { public override string Speak() => "Woof"; }
public class Cat : Animal { public override string Speak() => "Meow"; }

public class Duck : ISpeaker   // not an Animal, still an ISpeaker
{
    public string Speak() => "Quack";
}

public class Program
{
    public static void Main()
    {
        var all = new List<ISpeaker> { new Dog(), new Cat(), new Animal(), new Duck() };
        foreach (var creature in all)
            Console.WriteLine($"{creature.GetType().Name} says {creature.Speak()}");
    }
}
```
````

**Output (both languages):**

```text
Dog says Woof
Cat says Meow
Animal says ...
Duck says Quack
```

### 4.2 Overloading: C# picks at compile time, Python needs tools

The Python side shows each substitute for overloading, and the trap of defining the same name twice.

````carousel
```python
from functools import singledispatch, singledispatchmethod


class Printer:
    def show(self, text, times=1, sep=" "):      # default arguments
        return sep.join([text] * times)

    def total(self, *numbers):                   # *args
        return sum(numbers)

    def size(self, thing):                       # isinstance (small cases only)
        if isinstance(thing, str):
            return len(thing)
        if isinstance(thing, (list, tuple)):
            return len(thing)
        if isinstance(thing, int):
            return thing
        raise TypeError(f"cannot size {type(thing).__name__}")


@singledispatch                                  # dispatch on the first argument
def describe(value):
    return f"something else: {value!r}"


@describe.register
def _(value: int):
    return f"an int: {value}"


@describe.register
def _(value: str):
    return f"a string of length {len(value)}"


@describe.register(list)
def _(value):
    return f"a list with {len(value)} items"


class Formatter:
    @singledispatchmethod                        # same idea for methods
    def fmt(self, value):
        return str(value)

    @fmt.register
    def _(self, value: float):
        return f"{value:.2f}"

    @fmt.register
    def _(self, value: bool):
        return "yes" if value else "no"


p = Printer()
print(p.show("hi"), "|", p.show("hi", 3, "-"))
print(p.total(1, 2, 3), p.total())
print(p.size("abc"), p.size([1, 2]), p.size(7))
print(describe(5))
print(describe("hello"))
print(describe([1, 2, 3]))
print(describe(2.5))
f = Formatter()
print(f.fmt(3.14159), f.fmt(True), f.fmt("text"), f.fmt(10))


class Oops:                                      # the trap: second go() wins
    def go(self, a):
        return "one arg"

    def go(self, a, b):
        return "two args"


try:
    Oops().go(1)
except TypeError as e:
    print("TypeError:", e)
```

<!-- slide -->

```csharp
using System;
using System.Collections.Generic;

public static class Overloads
{
    public static string Show(int x) => "int";
    public static string Show(long x) => "long";
    public static string Show(double x) => "double";
    public static string Show(string s) => "string";
    public static string Show(object o) => "object";

    // Overloads may also differ in count: this is the C# way
    // to give an "optional" argument without a default value.
    public static string Greet(string name) => Greet(name, "Hello");
    public static string Greet(string name, string word) => $"{word}, {name}";
}

public class Program
{
    public static void Main()
    {
        Console.WriteLine(Overloads.Show(5));              // int
        Console.WriteLine(Overloads.Show(5L));             // long
        Console.WriteLine(Overloads.Show(5.0f));           // float widens to double
        Console.WriteLine(Overloads.Show('a'));            // char widens to int
        Console.WriteLine(Overloads.Show("x"));            // string

        object o = "I am really a string";
        Console.WriteLine(Overloads.Show(o));              // declared type object wins
        Console.WriteLine(Overloads.Show(new List<int>())); // object

        Console.WriteLine(Overloads.Greet("Asha"));
        Console.WriteLine(Overloads.Greet("Asha", "Namaste"));

        // Show(null) compiles and picks string (the most specific match).
        // Log(string) vs Log(Exception) with null is a real ambiguity error,
        // because neither type is more specific than the other.
    }
}
```
````

**Python output:**

```text
hi | hi-hi-hi
6 0
3 2 7
an int: 5
a string of length 5
a list with 3 items
something else: 2.5
3.14 yes text 10
TypeError: Oops.go() missing 1 required positional argument: 'b'
```

**C# output:**

```text
int
long
double
int
string
object
object
Hello, Asha
Namaste, Asha
```

### 4.3 Overriding, and the `new` trap

````carousel
```python
class Base:
    def hello(self):
        return "Base.hello"

    def greet(self):
        # self.hello() is looked up on the REAL object at call time
        return "greet -> " + self.hello()


class Derived(Base):
    def hello(self):
        return "Derived.hello"


class Loud(Derived):
    def hello(self):
        return super().hello().upper() + "!"


for obj in (Base(), Derived(), Loud()):
    print(type(obj).__name__, obj.greet())

print([c.__name__ for c in Loud.__mro__])

# Python has no "new": a Base-typed variable still finds Derived's method
b: Base = Derived()
print(b.hello())
print(Base.hello(b))  # you can ask for the base version on purpose
```

<!-- slide -->

```csharp
using System;

public class Base
{
    public virtual string Who() => "Base.Who";
    public string Name() => "Base.Name";          // not virtual
    public string Greet() => "greet -> " + Who(); // Who() is virtual
}

public class Derived : Base
{
    public override string Who() => "Derived.Who";   // replaces the slot
    public new string Name() => "Derived.Name";      // a NEW method, hides
}

public class Loud : Derived
{
    // sealed: nobody below Loud may override Who() again
    public sealed override string Who() => base.Who().ToUpper() + "!";
}

public class Program
{
    public static void Main()
    {
        Base b = new Derived();
        Console.WriteLine(b.Who());                 // Derived.Who (override)
        Console.WriteLine(b.Name());                // Base.Name   (new: base ref!)
        Console.WriteLine(((Derived)b).Name());     // Derived.Name
        Console.WriteLine(b.Greet());               // greet -> Derived.Who

        Base l = new Loud();
        Console.WriteLine(l.Greet());               // greet -> DERIVED.WHO!
    }
}
```
````

**Python output:**

```text
Base greet -> Base.hello
Derived greet -> Derived.hello
Loud greet -> DERIVED.HELLO!
['Loud', 'Derived', 'Base', 'object']
Derived.hello
Base.hello
```

**C# output:**

```text
Derived.Who
Base.Name
Derived.Name
greet -> Derived.Who
greet -> DERIVED.WHO!
```

### 4.4 Operator overloading with `Money`

Store money as whole cents so you avoid floating-point surprises. In both versions `Money` is immutable: every operation returns a **new** `Money`.

````carousel
```python
from dataclasses import dataclass
from functools import total_ordering


@total_ordering
@dataclass(frozen=True)
class Money:
    cents: int
    currency: str = "USD"

    def __add__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        self._same(other)
        return Money(self.cents + other.cents, self.currency)

    def __sub__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        self._same(other)
        return Money(self.cents - other.cents, self.currency)

    def __mul__(self, factor):
        if not isinstance(factor, (int, float)):
            return NotImplemented
        return Money(round(self.cents * factor), self.currency)

    __rmul__ = __mul__  # so 3 * Money works too

    def __lt__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        self._same(other)
        return self.cents < other.cents

    def __str__(self):
        return f"{self.currency} {self.cents / 100:.2f}"

    def _same(self, other):
        if self.currency != other.currency:
            raise ValueError("currency mismatch")


a = Money(1050)
b = Money(250)
print(a + b, "|", a - b, "|", a * 2, "|", 3 * b)
print(a == Money(1050), a < b, a > b, a >= b)
print(sorted([a, b, Money(999)]))
print(a == 10.5)
try:
    a + 5
except TypeError as e:
    print("TypeError:", e)


class Basket:
    def __init__(self, *items):
        self._items = list(items)

    def __len__(self):
        return len(self._items)

    def __getitem__(self, i):
        return self._items[i]

    def __call__(self, extra):
        self._items.append(extra)
        return self

    def __str__(self):
        return "Basket(" + ", ".join(self._items) + ")"


bk = Basket("pen", "ink")
bk("paper")
print(len(bk), bk[0], bk[-1], list(bk), str(bk), "ink" in bk)
```

<!-- slide -->

```csharp
using System;

public readonly record struct Money(long Cents, string Currency = "USD")
    : IComparable<Money>
{
    // record struct already gives == and != based on both fields.

    public static Money operator +(Money a, Money b)
    {
        Same(a, b);
        return new Money(a.Cents + b.Cents, a.Currency);
    }

    public static Money operator -(Money a, Money b)
    {
        Same(a, b);
        return new Money(a.Cents - b.Cents, a.Currency);
    }

    public static Money operator *(Money a, int factor) =>
        new Money(a.Cents * factor, a.Currency);

    public static Money operator *(int factor, Money a) => a * factor;

    // Comparison operators must come in pairs: < with >, <= with >=.
    public static bool operator <(Money a, Money b) { Same(a, b); return a.Cents < b.Cents; }
    public static bool operator >(Money a, Money b) { Same(a, b); return a.Cents > b.Cents; }
    public static bool operator <=(Money a, Money b) => !(a > b);
    public static bool operator >=(Money a, Money b) => !(a < b);

    public int CompareTo(Money other) => Cents.CompareTo(other.Cents);

    public override string ToString() => $"{Currency} {Cents / 100m:F2}";

    private static void Same(Money a, Money b)
    {
        if (a.Currency != b.Currency)
            throw new InvalidOperationException("currency mismatch");
    }
}

public class Program
{
    public static void Main()
    {
        var a = new Money(1050);
        var b = new Money(250);
        Console.WriteLine($"{a + b} | {a - b} | {a * 2} | {3 * b}");
        Console.WriteLine($"{a == new Money(1050)} {a < b} {a > b} {a >= b}");
    }
}
```
````

**Python output:**

```text
USD 13.00 | USD 8.00 | USD 21.00 | USD 7.50
True False True True
[Money(cents=250, currency='USD'), Money(cents=999, currency='USD'), Money(cents=1050, currency='USD')]
False
TypeError: unsupported operand type(s) for +: 'Money' and 'int'
3 pen paper ['pen', 'ink', 'paper'] Basket(pen, ink, paper) True
```

**C# output (the `Basket` part has no C# twin in this snippet):**

```text
USD 13.00 | USD 8.00 | USD 21.00 | USD 7.50
True False True True
```

> [!NOTE]
> `"ink" in bk` works in Python even though `Basket` has no `__contains__`. Python falls back to `__getitem__` with 0, 1, 2 ... until `IndexError`. That is duck typing at work.

### 4.5 Duck typing, Protocol and generics

````carousel
```python
from typing import Generic, Iterable, Protocol, TypeVar


class Speaker(Protocol):
    def speak(self) -> str: ...


class Robot:  # no inheritance, but it fits the shape
    def speak(self) -> str:
        return "Beep"


class Parrot:
    def speak(self) -> str:
        return "Hello!"


def chorus(members: Iterable[Speaker]) -> str:
    return " / ".join(m.speak() for m in members)


print(chorus([Robot(), Parrot()]))

T = TypeVar("T")


def first(items: list[T]) -> T:
    return items[0]


print(first([10, 20]), first(["a", "b"]))


class Box(Generic[T]):
    def __init__(self, item: T) -> None:
        self.item = item

    def get(self) -> T:
        return self.item


print(Box(5).get(), Box("x").get())
```

<!-- slide -->

```csharp
using System;
using System.Collections.Generic;

public interface ISpeaker { string Speak(); }
public class Robot : ISpeaker { public string Speak() => "Beep"; }    // must say : ISpeaker
public class Parrot : ISpeaker { public string Speak() => "Hello!"; }

public class Box<T>
{
    private readonly T _item;
    public Box(T item) { _item = item; }
    public T Get() => _item;
}

public static class Util
{
    public static string Chorus(IEnumerable<ISpeaker> members) =>
        string.Join(" / ", System.Linq.Enumerable.Select(members, m => m.Speak()));

    public static T First<T>(IList<T> items) => items[0];

    // A constraint says what T must be able to do.
    public static T Larger<T>(T a, T b) where T : IComparable<T> =>
        a.CompareTo(b) >= 0 ? a : b;
}

public class Program
{
    public static void Main()
    {
        Console.WriteLine(Util.Chorus(new ISpeaker[] { new Robot(), new Parrot() }));
        Console.WriteLine($"{Util.First(new List<int> { 10, 20 })} {Util.First(new List<string> { "a", "b" })}");
        Console.WriteLine($"{new Box<int>(5).Get()} {new Box<string>("x").Get()}");
        Console.WriteLine($"{Util.Larger(3, 9)} {Util.Larger("pear", "apple")}");
    }
}
```
````

**Python output:**

```text
Beep / Hello!
10 a
5 x
```

**C# output:**

```text
Beep / Hello!
10 a
5 x
9 pear
```


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Polymorphism: A Vector That Works With + and *](/practice/code/polymorphism-vector-operators/):** operators are polymorphic: return NotImplemented and let Python try the other side.
- **[Polymorphism: A Sequence the Built-ins Accept](/practice/code/polymorphism-span-like-range/):** len, in, indexing, slicing and sorted work on your class.
- **[Polymorphism: Find the isinstance Ladders in Source Code](/practice/code/polymorphism-find-isinstance-ladders/):** read source with ast and report the smell polymorphism removes.

More practice on the same ideas:

- **[Shapes with Polymorphism](/practice/code/shapes-polymorphism/):** one call, many shapes.
- **[Animal Sounds](/practice/code/oop-animal-sounds/):** the classic polymorphic call.
- **[Discount Strategies via Polymorphism](/practice/code/oop-discount-polymorphism/):** behaviour chosen by the object.
- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** one call, many channels.

For more practice, take the full quiz set [OOP pillar 4: polymorphism concepts and code](/practice/quiz/oop-polymorphism-concepts/) (16 questions).

## What you'd say in two minutes

> "Polymorphism means one interface, many forms: I call the same method on different objects and each responds in its own way. My calling code depends on the method, not on the concrete class, so I can add a new class without touching it. Python does this with duck typing, if the object has the method it works, while C# uses a base class or an interface with `virtual` and `override`. The opposite smell is an `if isinstance` ladder in the caller, which has to be edited for every new type."

## One-page cheat sheet

```text
POLYMORPHISM   same call, behaviour chosen by the object
DUCK TYPING    has the method -> it works; no common base needed (Python)
C#             base class or interface + virtual / override
BUILT-INS      len(), +, sorted() already work on many types
SMELL          if isinstance(x, A) ... elif isinstance(x, B) ... in the caller
WIN            new type = new class; the calling code does not change
RULE           depend on the contract, not on the concrete class
```

## Quiz

1. **What is polymorphism in one sentence?**
   <details><summary>Show Answer</summary>The same call (`shape.area()`) invokes different behaviour depending on the runtime object receiving it.</details>
2. **How does Python's duck typing enable polymorphism without inheritance?**
   <details><summary>Show Answer</summary>Any object that provides the expected method (`.area()`) works in `total_area(shapes)`, regardless of its base class—and `typing.Protocol` adds static checking on top.</details>
3. **Why is an `if isinstance(s, Circle) ... elif isinstance(s, Rect)` ladder a smell?**
   <details><summary>Show Answer</summary>Every new shape forces you to edit and re-test every caller that has that ladder, instead of just adding a new class.</details>
4. **How do C# classes and interfaces achieve the same polymorphic dispatch?**
   <details><summary>Show Answer</summary>Through `interface` implementations or `virtual`/`abstract` base methods with `override` in derived classes.</details>
5. **How are Python built-ins like `len()` and `+` polymorphic?**
   <details><summary>Show Answer</summary>They delegate to dunder methods (`__len__`, `__add__`), so one call works uniformly across strings, lists, dicts, and custom classes.</details>
6. **What is the core rule when writing a polymorphic caller?**
   <details><summary>Show Answer</summary>Depend on the **contract** (`Shape` / `.area()`), never on the concrete class.</details>

For more practice, take the full quiz set [LLD: Polymorphism Concepts & Side-by-Side Code](/practice/quiz/lld-core-32-01-polymorphism-concepts/) (16 questions).

> [!cheatsheet] Polymorphism Concepts & Code — Master Cheat Sheet
> ### 1. Core Idea & Mechanisms
> - **Polymorphism:** Same call (`shape.area()`), behaviour chosen by the runtime object.
> - **Python Duck Typing:** Has the method -> works; pair with `typing.Protocol` for static checks.
> - **C# Dispatch:** `interface` or `virtual`/`abstract` + `override` on a shared base.
>
> ### 2. Built-ins & Smells
> - **Polymorphic Built-ins:** `len()`, `+`, `sorted()` dispatch via dunder methods (`__len__`, `__add__`, `__lt__`).
> - **The Smell:** `if isinstance(x, A) ... elif isinstance(x, B)` or `if x.kind == ...` in callers.
> - **The Win:** Adding a new variant = adding a new class; existing callers stay untouched.
>
> ### 3. Design Checklist
> - [ ] Write callers against the contract, never concrete types
> - [ ] Replace `isinstance` / `.kind` ladders with polymorphic methods
> - [ ] Use `typing.Protocol` or `ABC` to document the expected method shape
> - [ ] Implement standard dunders (`__len__`, `__repr__`) when building container/value types

## Check yourself

> [!check]
> - I can explain polymorphism as "same call, different behaviour"
> - I can write a function that works for any new shape without edits
> - I can say what duck typing is and when it is enough
> - I can list the built-ins that are already polymorphic
> - I can name the `isinstance` ladder as the opposite smell

## Go deeper on the site

- [32.2 · Visual Diagrams & Replacing if/elif Ladders](../02-diagrams-and-replacing-if-elif/README.md): the next lecture
- [Track 32 overview](../README.md)

## Further reading

- [Python docs: Data model, special method names](https://docs.python.org/3/reference/datamodel.html#special-method-names)
- [Python docs: `typing.Protocol`](https://docs.python.org/3/library/typing.html#typing.Protocol)
- [Microsoft Learn: Polymorphism in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/polymorphism)
- [PEP 544: Protocols, structural subtyping](https://peps.python.org/pep-0544/)

## Summary

- **Same call, different behaviour:** Polymorphism lets one caller (`shape.area()`) work uniformly across many object types.
- **Python duck typing vs. C# contracts:** Python dispatches on method presence (optionally checked statically with `Protocol`), while C# uses `interface` or `virtual`/`override`.
- **Built-ins are polymorphic:** `len()`, `+`, and `sorted()` work across types via dunder methods.
- **Eliminate type ladders:** Replace `isinstance` and `.kind` branches in callers with a shared contract so new types require zero caller edits.

## Next

**[32.2 · Visual Diagrams & Replacing if/elif Ladders](../02-diagrams-and-replacing-if-elif/README.md)**: how to see the diagram and replace an `if/elif` ladder.
