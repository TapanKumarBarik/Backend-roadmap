# OOP Foundations & UML Class Diagrams

<!-- hero: lld -->
**Low-Level Design · Lecture 2 · 50 minutes** · Prerequisites: [01 · Classes & Objects](../01-classes-objects-and-oop-building-blocks/README.md): encapsulation, invariants and constructors.

> [!sixty]
> 1. **OOP is four ideas:** encapsulation (hide state, expose checked behaviour), abstraction (depend on a contract, not on how it is done), inheritance (a subtype reuses a supertype) and polymorphism (one call, the object's own behaviour).
> 2. **The skill is knowing when not to inherit.** Inherit for a true *is-a* with the **same contract**. For everything else, **compose**: hold a collaborator behind a small interface.
> 3. **A kind flag is a bug waiting to happen.** `if kind == "email" ... elif kind == "sms"` means every new kind edits the old class. A `Channel` contract plus one class per kind means a new kind is a new class, and the caller never changes.
> 4. **If a subclass must throw `NotImplemented`, do nothing in an override, or you reach for `isinstance`, the hierarchy is lying.** Model the *capability* (`Flyer`), not the taxonomy (`Bird`).
> 5. **Draw only what carries meaning.** Dependency `..>`, association `-->`, aggregation `o--`, composition `*--`, realization `<|..`, generalization `<|--`, with multiplicity where it matters, and ask: *if I delete the whole, does the part survive?*

## Roadmap

In Lecture 01 you made one class safe. Real designs have **many** classes, so now the questions are how they fit together and how to draw them. The running example is the one you will be asked: *"Design a notification system: email and SMS now, push next quarter. Draw the class diagram."* We start with the version that hurts, find out *why* it hurts, and fix it one step at a time, running every step.

After this lecture you will be able to:

- name the four pillars and say what each one buys you and how each one breaks
- decide between inheritance and composition, and between an abstract class and an interface
- replace an `if kind == ...` ladder with a contract and one class per kind
- read and draw the six UML relationships, with multiplicity, and say the lifecycle test aloud
- turn a small diagram (`Order *-- OrderLine`) into code, and the other way round

> [!key] Inherit for **is-a with the same contract**; compose for everything else. If you have to special-case a subclass, the hierarchy is lying.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Draw the notification model below in [LLD Studio](/tools/lld-studio/), then add `SlackChannel` and confirm `Dispatcher` does not change.

> [!tip] **PDF Study Pack (Python Edition):** [Object-Oriented Programming, Complete Study Guide (Python)](/notes/lld-study-pack/oop-complete-guide.pdf).

## A puzzle: the bird that cannot fly

An interviewer shows you this and asks what the last line does:

```python
# raises
class Bird:
    def fly(self):
        return "flapping"


class Penguin(Bird):
    def fly(self):
        raise NotImplementedError("penguins can't fly")


def migrate(flock):
    return [bird.fly() for bird in flock]


print(migrate([Bird(), Penguin()]))
```

Is this a bug in `Penguin`, in `migrate`, or in `Bird`? Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
NotImplementedError: penguins can't fly
```

It crashes with a `NotImplementedError` raised inside `migrate`, a function that did nothing wrong: it trusted the **contract** of `Bird` ("a bird can `fly()`"). The bug is in the **hierarchy**. `Bird` promises something not every subtype can do, so a `Penguin` is not substitutable for a `Bird`. Neither a `try` in `migrate` nor an `isinstance` check fixes it; changing the model does (Step 3 below).

</details>

## When this shows up in an interview

The smells that cost you points:

- `class Notification` with `send(kind)` and an `if kind == "email" … elif kind == "sms"` ladder.
- A deep tree: `Notification → EmailNotification → UrgentEmailNotification → UrgentHtmlEmailNotification`.
- `Penguin extends Bird` where `fly()` throws.
- A diagram with every association drawn as a plain line, no multiplicities, no direction.
- Fifteen classes on the board before one use case has been traced.

The design we are heading towards (a `Message` value object is passed to `send`, and is left out to keep the picture narrow):

```mermaid
classDiagram
  direction TB
  class Dispatcher {
    -channels
    +broadcast(msg)
  }
  class Channel {
    <<interface>>
    +send(message) void
  }
  class EmailChannel
  class SmsChannel
  class SlackChannel
  Dispatcher o-- "1..*" Channel : holds
  Channel <|.. EmailChannel
  Channel <|.. SmsChannel
  Channel <|.. SlackChannel
```

## The four pillars

| Pillar | Meaning | What it buys | How it breaks |
| :--- | :--- | :--- | :--- |
| **Encapsulation** | Hide state; expose validated behaviour ([01](../01-classes-objects-and-oop-building-blocks/README.md)) | Invariants hold | Public mutable fields, leaked collections |
| **Abstraction** | Callers depend on *what* (a contract), not *how* | Swap implementations; test with fakes | Leaky abstraction: `Channel.send` exposes SMTP settings |
| **Inheritance** | A subtype reuses and extends a supertype | Shared contract and shared code | Fragile base class; deep trees; forced overrides |
| **Polymorphism** | One call, behaviour chosen by the runtime type | No `if type ==` ladders | Subtypes that violate the base contract (the Liskov rule) |

**Static vs dynamic polymorphism.** *Static* (compile time): overloading, generics. *Dynamic* (runtime): overriding and interface implementation, resolved by the object's actual type. In Python every method is looked up at call time, so **duck typing** gives you this without declaring a base type.

## Step 1: the ladder that hurts

### By hand

Imagine you must add Slack next quarter. With a `kind` flag, which file do you open? The **same** file that already handles email and SMS, so you re-read, re-edit and re-test code that was fine. That is the cost this whole lecture removes.

### Step 1: a kind flag

```python
class Notification:
    def send(self, kind, to, body):
        if kind == "email":
            return f"[email] to {to}: {body}"
        elif kind == "sms":
            if len(body) > 160:
                raise ValueError("sms body too long")
            return f"[sms] to {to}: {body}"
        raise ValueError(f"unknown kind {kind!r}")


n = Notification()
print(n.send("email", "asha", "Your order shipped"))
print(n.send("sms", "asha", "Your order shipped"))
try:
    n.send("slack", "asha", "Your order shipped")
except ValueError as e:
    print("error:", e)
```

```text
[email] to asha: Your order shipped
[sms] to asha: Your order shipped
error: unknown kind 'slack'
```

It works, and that is the trap. The unknown `"slack"` is a runtime error, found by a user, and the fix is an edit to `send`. Every new kind makes the ladder longer and every old kind riskier.

## Step 2: inheritance for variation, and why it gets deep

### By hand

The textbook answer is "make a subclass per kind". That works for **one** axis of variation. But real notifications vary by channel **and** by urgency **and** by format, and each axis wants its own subclass level.

```text
Notification
  EmailNotification
    UrgentEmailNotification
      UrgentHtmlEmailNotification      <- three axes welded into one chain
```

Adding "SMS, urgent, plain" now needs a *second* chain, and the two chains copy code. When you see more than two levels, you are usually looking at several axes glued together. They should be separate collaborators, not one tree.

## Step 3: model the capability, not the taxonomy

### By hand

Back to the puzzle. The base contract promised `fly()`, which not every bird can honour. Remove the promise from the base, and name the capability separately: only birds that fly are `Flyer`s.

### Step 1: the fix

```python
class Bird:
    def __init__(self, name):
        self.name = name


class Sparrow(Bird):
    def fly(self):
        return f"{self.name} is flapping"


class Penguin(Bird):
    def swim(self):
        return f"{self.name} is swimming"


def migrate(flock):
    """Only things that can fly are asked to fly: duck typing as the contract."""
    return [bird.fly() for bird in flock if hasattr(bird, "fly")]


print(migrate([Sparrow("Pip"), Penguin("Pingu")]))
```

```text
['Pip is flapping']
```

`Penguin` is not asked to do what it cannot. In a typed language the same idea is an interface `IFlyer` that only `Sparrow` implements, and `migrate` takes `IEnumerable<IFlyer>`, so the compiler stops you from passing a penguin at all. This is the same move as the `Channel` below: a small **role**, with many implementers.

## Step 4: a contract and one class per kind

### By hand

Write down the **one thing** every channel must do, and put that on a contract. Callers then depend on the contract. In Python the strict version is an abstract base class (`ABC`); the loose version is just "any object with a `send` method".

### Step 1: the contract and three implementations

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class Message:
    recipient: str
    body: str


class Channel(ABC):
    """Contract: deliver the message or raise. Do not change the message."""
    name: str

    @abstractmethod
    def send(self, message: Message) -> None: ...


class EmailChannel(Channel):
    name = "email"

    def send(self, message):
        print(f"[email] to {message.recipient}: {message.body}")


class SmsChannel(Channel):
    name = "sms"
    MAX_LEN = 160

    def send(self, message):
        if len(message.body) > self.MAX_LEN:
            raise ValueError("sms body too long")
        print(f"[sms] to {message.recipient}: {message.body}")


class Incomplete(Channel):
    name = "incomplete"          # forgot to write send


EmailChannel().send(Message("asha", "Your order shipped"))
SmsChannel().send(Message("asha", "Your order shipped"))
try:
    Incomplete()
except TypeError as e:
    print("cannot build it:", type(e).__name__)
```

```text
[email] to asha: Your order shipped
[sms] to asha: Your order shipped
cannot build it: TypeError
```

An abstract method is a promise the class checks for you: a subclass that forgets `send` cannot even be created, so the mistake shows up at construction, not in production.

## Step 5: compose, so a new kind is a new class

### By hand

The `Dispatcher` **has** channels (a list of them) and calls `send` on each. It never asks what kind of channel it is holding. That is **composition** (has-a) instead of inheritance (is-a), and it is why adding Slack changes nothing that already works.

### Step 1: the dispatcher

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class Message:
    recipient: str
    body: str


class Channel(ABC):
    name: str

    @abstractmethod
    def send(self, message): ...


class EmailChannel(Channel):
    name = "email"

    def send(self, message):
        print(f"[email] to {message.recipient}: {message.body}")


class SmsChannel(Channel):
    name = "sms"

    def send(self, message):
        if len(message.body) > 160:
            raise ValueError("sms body too long")
        print(f"[sms] to {message.recipient}: {message.body}")


class SlackChannel(Channel):          # added later: Dispatcher is untouched
    name = "slack"

    def send(self, message):
        print(f"[slack] #{message.recipient}: {message.body}")


class Dispatcher:
    """Has-a list of channels. Knows only the Channel contract."""

    def __init__(self, channels):
        self._channels = tuple(channels)          # defensive copy, immutable

    def broadcast(self, message):
        failed = []
        for channel in self._channels:
            try:
                channel.send(message)
            except Exception:                      # isolate failure per channel
                failed.append(channel.name)
        return failed


dispatcher = Dispatcher([EmailChannel(), SmsChannel(), SlackChannel()])
print(dispatcher.broadcast(Message("asha", "Your order shipped")))
print(dispatcher.broadcast(Message("asha", "x" * 200)))
```

```text
[email] to asha: Your order shipped
[sms] to asha: Your order shipped
[slack] #asha: Your order shipped
[]
[email] to asha: xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
[slack] #asha: xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
['sms']
```

The second broadcast shows both properties: the SMS channel refused the long body (`['sms']`), but email and Slack **still** delivered, because the `try` sits inside the loop. A failing channel is isolated.

### Step 2: the same design in both languages

````carousel
```python
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Sequence


@dataclass(frozen=True)
class Message:
    recipient: str
    body: str


class Channel(ABC):
    """Contract: deliver the message or raise. Do not mutate the message."""
    name: str

    @abstractmethod
    def send(self, message: Message) -> None: ...


class EmailChannel(Channel):
    name = "email"

    def send(self, message: Message) -> None:
        print(f"[email] to {message.recipient}: {message.body}")


class SmsChannel(Channel):
    name = "sms"
    MAX_LEN = 160

    def send(self, message: Message) -> None:
        if len(message.body) > self.MAX_LEN:
            raise ValueError("sms body too long")
        print(f"[sms] to {message.recipient}: {message.body}")


class SlackChannel(Channel):          # added later: Dispatcher is untouched
    name = "slack"

    def send(self, message: Message) -> None:
        print(f"[slack] #{message.recipient}: {message.body}")


class Dispatcher:
    """Has-a list of channels. Knows only the Channel contract."""

    def __init__(self, channels: Sequence[Channel]) -> None:
        self._channels = tuple(channels)          # defensive copy, immutable

    def broadcast(self, message: Message) -> list[str]:
        failed: list[str] = []
        for channel in self._channels:
            try:
                channel.send(message)
            except Exception:                      # isolate failure per channel
                failed.append(channel.name)
        return failed


if __name__ == "__main__":
    dispatcher = Dispatcher([EmailChannel(), SmsChannel(), SlackChannel()])
    print(dispatcher.broadcast(Message("asha", "Your order shipped")))   # []
    long_body = "x" * 200
    print(dispatcher.broadcast(Message("asha", long_body)))              # ['sms']
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public sealed record Message(string Recipient, string Body);

public interface IChannel
{
    string Name { get; }
    /// <summary>Deliver the message or throw. Must not mutate shared state it does not own.</summary>
    void Send(Message message);
}

public sealed class EmailChannel : IChannel
{
    public string Name => "email";
    public void Send(Message message) =>
        Console.WriteLine($"[email] to {message.Recipient}: {message.Body}");
}

public sealed class SmsChannel : IChannel
{
    private const int MaxLen = 160;
    public string Name => "sms";
    public void Send(Message message)
    {
        if (message.Body.Length > MaxLen) throw new ArgumentException("sms body too long");
        Console.WriteLine($"[sms] to {message.Recipient}: {message.Body}");
    }
}

public sealed class SlackChannel : IChannel        // added later: Dispatcher is untouched
{
    public string Name => "slack";
    public void Send(Message message) =>
        Console.WriteLine($"[slack] #{message.Recipient}: {message.Body}");
}

public sealed class Dispatcher
{
    private readonly IChannel[] _channels;

    public Dispatcher(IEnumerable<IChannel> channels)
    {
        _channels = (channels ?? throw new ArgumentNullException(nameof(channels))).ToArray();
    }

    public IReadOnlyList<string> Broadcast(Message message)
    {
        var failed = new List<string>();
        foreach (var channel in _channels)
        {
            try { channel.Send(message); }
            catch (Exception) { failed.Add(channel.Name); }   // isolate failure per channel
        }
        return failed;
    }
}

public static class Program
{
    public static void Main()
    {
        var dispatcher = new Dispatcher(new IChannel[] { new EmailChannel(), new SmsChannel(), new SlackChannel() });
        Console.WriteLine(dispatcher.Broadcast(new Message("asha", "Your order shipped")).Count);   // 0
        var failed = dispatcher.Broadcast(new Message("asha", new string('x', 200)));
        Console.WriteLine(string.Join(",", failed));                                               // sms
    }
}
```
````

**What this gave you**

| Principle | Where |
| :--- | :--- |
| Abstraction | `Dispatcher` sees only `Channel` |
| Polymorphism | `channel.send(...)` picks Email / SMS / Slack at runtime |
| Composition | `Dispatcher` **has** channels; no base-class coupling |
| Open for extension | Slack = one new class (see [04 · SOLID](../04-solid-principles/README.md)) |
| Encapsulation | Dispatcher copies the channel list; `Message` is immutable |

## Inheritance or composition?

```mermaid
flowchart TD
  Start["Reuse or vary?"] --> Q1["True is-a and the same contract?"]
  Q1 -->|no| Comp["Compose via an interface"]
  Q1 -->|yes| Q2["Does any subtype weaken the base?"]
  Q2 -->|yes| Comp
  Q2 -->|no| Q3["More than 2 levels, or more than 1 axis?"]
  Q3 -->|yes| Comp
  Q3 -->|no| Inh["Inheritance is acceptable"]
```

### Abstract class or interface?

| | Abstract base class | Interface / protocol |
| :--- | :--- | :--- |
| **Holds state / shared code** | Yes | Python `Protocol`: no. C#: no fields; default interface methods exist, use them sparingly |
| **Inheritance count** | Python: many (MRO). C#: **one** base class | Many interfaces |
| **Use when** | Shared implementation is part of the concept (template method) | You want a small role or contract (`Channel`, `Repository`) |
| **Python tools** | `abc.ABC` + `@abstractmethod` | `typing.Protocol` (structural), or an ABC used as a pure interface |
| **C# tools** | `abstract class` | `interface`; classes implement it explicitly or implicitly |

**Rule of thumb:** start with an interface that describes *the role*; add an abstract base only when several implementations genuinely share code.

## Step 6: reading and drawing UML

### By hand

A class box has three parts: the name (with a `<<stereotype>>` if useful), the fields, and the methods. Prefix `-` means private, `+` public, `#` protected.

```text
┌──────────────────────────┐
│ Dispatcher               │   name  (+ <<stereotype>> if useful)
├──────────────────────────┤
│ - channels: Channel[]    │   fields    (- private, + public, # protected, ~ package)
├──────────────────────────┤
│ + broadcast(m): string[] │   methods
└──────────────────────────┘
```

### The six relationships

| Relationship | Mermaid | Meaning | Lifecycle | Code smell if wrong |
| :--- | :--- | :--- | :--- | :--- |
| **Dependency** | `A ..> B` | A uses B briefly (parameter, local) | None | Drawing it as a field |
| **Association** | `A --> B` | A holds a reference to B | Independent | Drawing both directions when only one side knows |
| **Aggregation** | `A o-- B` | A has B; B can outlive A | Independent | Using it everywhere "just in case" |
| **Composition** | `A *-- B` | A owns B; B dies with A | Tied | Marking `Airplane *-- Flight` when planes get swapped |
| **Realization** | `I <\|.. C` | C implements interface I | n/a | n/a |
| **Generalization** | `P <\|-- C` | C is-a P | Tight | Using it for code reuse only |

**Multiplicity:** `1`, `0..1`, `1..*`, `*`. Put it at both ends when it clarifies (`Order "1" *-- "1..*" OrderLine`).

**The lifecycle test, said aloud:** *"If I delete the whole, does the part still make sense? Order lines: no (composition). Customer: yes (association)."* Many teams treat aggregation and composition loosely; interviewers mainly want the ownership reasoning.

**What to put on a whiteboard:** names, the key fields that show relationships, the 2 to 4 methods that carry the use case. **Leave out** getters and setters, constructors and helpers.

### From a diagram to code

`Order "1" *-- "1..*" OrderLine` and `OrderLine --> Product` say: the order **creates and owns** its lines, there is at least one line, and a line points at a product that exists on its own.

```python
class Order:
    def __init__(self):
        self._lines = []                    # owned: created here, never handed out

    def add_line(self, product, qty):
        if qty < 1:
            raise ValueError("qty must be at least 1")
        self._lines.append((product, qty))  # a plain tuple the order made itself

    def lines(self):
        return tuple(self._lines)           # a copy, so the owner stays in charge


o = Order()
o.add_line("pen", 4)
o.add_line("book", 1)
print(o.lines())
```

```text
(('pen', 4), ('book', 1))
```

The order builds each line from plain values (`add_line(product, qty)`), instead of accepting a ready-made line object from outside. That is what the filled diamond means in code: **whoever owns it creates it**. Deleting the order drops its lines; the product (just a name here) is untouched.

## Which tool?

| You need | Use | Why |
| :--- | :--- | :--- |
| A new variation without editing the caller | An interface plus a new class | Open for extension, closed for edits |
| A true is-a with identical behaviour rules, one level deep | Inheritance | Shared contract and shared code |
| Several things that vary at once (channel, urgency, format) | Composition: one collaborator per axis | Axes stay independent |
| Shared code inside several implementations | An abstract base with a template method | The shared part lives in one place |
| A small role many unrelated types can play | An interface / `Protocol` | No common ancestor needed |
| "Is a ... but cannot do ..." | Do not inherit; split the capability | A refused bequest means the base is too fat |

## A recipe

When you meet "design X with several kinds of Y", go in this order:

```mermaid
flowchart TD
  A["1. What varies? Name each axis"] --> B["2. Write the ONE method callers need"]
  B --> C["3. Put it behind a small interface"]
  C --> D["4. One class per variant"]
  D --> E["5. The caller HOLDS the interface (composition)"]
  E --> F["6. Trace one use case; only then draw"]
  F --> G["7. Add multiplicity and ownership to the arrows"]
```

## Tricks and traps

| Edge | Python | C# | What to say |
| :--- | :--- | :--- | :--- |
| **Override rules** | Every method is overridable; no keyword needed | Methods are non-virtual by default: need `virtual` + `override` | "C# makes extension points explicit; I seal what is not designed for inheritance." |
| **`override` vs `new`** | n/a | `new` **hides**: a base-typed reference still calls the base version | Hiding breaks polymorphism; avoid it |
| **Multiple inheritance / diamond** | Allowed; resolved by the **MRO** (C3 linearisation); `super()` follows it | One base **class**; many interfaces; no diamond for state | Prefer composition, or small interfaces and mixins without state |
| **Constructor + virtual call** | An overridden method sees a half-initialised subclass | Same hazard | Do not call overridable methods in constructors |
| **Abstract with state** | `ABC` can hold fields | `abstract class` can hold fields | Interfaces cannot; decide whether state is part of the role |
| **Type tests (`isinstance`, `is`)** | A smell when used to special-case subtypes | Same | Push the difference into a polymorphic method |
| **Substitutability** | A subtype must keep the base's preconditions and postconditions | Same | The SMS length limit is a contract question: document it on `Channel` or pre-validate |
| **Equality in hierarchies** | `__eq__` across subclasses can be asymmetric | `Equals` overrides likewise | Avoid equality across a hierarchy; use value objects |
| **UML direction** | The arrow points to what is depended on | Same | From the class that *knows* to the class that is *known* |
| **Diagram bloat** | n/a | n/a | State a budget aloud: "five classes first; detail only for the use case we trace" |

Anti-patterns to name out loud: **inheritance for code reuse** (`Stack extends ArrayList` exposes methods that break the stack's invariants; wrap it instead); **deep hierarchies**; **refused bequest** (subclasses that throw `NotSupportedException`); **`isinstance` ladders**; a **God base class** (`BaseEntity` with `save()`, `audit()`, `serialize()`: one change ripples everywhere, the [fragile base class](https://en.wikipedia.org/wiki/Fragile_base_class)); an **interface per class** with one implementation and no second consumer; a diagram that is a data dump; **wrong arrows** (composition between things with independent lives, bidirectional associations by default).

## Real-world examples

- **Payments:** a `PaymentMethod` contract with `CardPayment`, `UpiPayment`, `WalletPayment`; the checkout holds one and never asks which.
- **Notifications:** exactly this lecture: channels behind one contract, a dispatcher that isolates failures.
- **Pricing and discounts:** a `Discount` object the cart holds, so a new promotion is a new class (you build this in the problems below).
- **File and storage backends:** local disk, S3 and an in-memory fake all behind one `Storage` interface, which is also what makes tests fast.

## Practice

Try each item before opening the answer.

### 1. By hand

Which relationship would you draw for each pair, and why? (a) `Order` and `OrderLine`. (b) `Department` and `Employee`. (c) `Dispatcher` and `Message`. (d) `EmailChannel` and `Channel`.

<details>
<summary>Answer</summary>

(a) **Composition** `*--`: lines are created with the order and die with it. (b) **Aggregation** `o--`: employees outlive the department. (c) **Dependency** `..>`: the dispatcher only receives a message as a parameter, it does not keep one. (d) **Realization** `<|..`: the class implements an interface.

</details>

### 2. Predict the output

```python
class Shape:
    def area(self):
        return 0


class Square(Shape):
    def __init__(self, side):
        self.side = side

    def area(self):
        return self.side * self.side


class Circle(Shape):
    def __init__(self, r):
        self.r = r

    def area(self):
        return 3 * self.r * self.r


shapes = [Square(2), Circle(1), Shape()]
print([s.area() for s in shapes])
```

<details>
<summary>Answer</summary>

```text
[4, 3, 0]
```

One call, three behaviours, chosen by the object's own class: that is polymorphism. No `if` on the type was needed.

</details>

### 3. Find the bug

```python
class Stack(list):
    def push(self, x):
        self.append(x)

    def pop_top(self):
        return self.pop()


s = Stack()
s.push(1)
s.push(2)
s.insert(0, 99)
print(s)
```

What is wrong with the design?

<details>
<summary>Answer</summary>

```text
[99, 1, 2]
```

`Stack` **is a** `list`, so it inherits `insert`, `sort`, `remove` and the rest, and anyone can put an item at the bottom of a "stack". That is inheritance for code reuse. **Compose** instead: keep a private list inside the class and expose only `push`, `pop` and `peek`.

</details>

### 4. Make it pluggable

Replace this ladder so that a new kind needs no edit to `price`:

```python
def price(kind, base):
    if kind == "student":
        return base * 50 // 100
    elif kind == "senior":
        return base * 70 // 100
    return base
```

<details>
<summary>Answer</summary>

```python
class Student:
    def apply(self, base):
        return base * 50 // 100


class Senior:
    def apply(self, base):
        return base * 70 // 100


class Regular:
    def apply(self, base):
        return base


def price(plan, base):
    return plan.apply(base)


print(price(Student(), 200), price(Senior(), 200), price(Regular(), 200))
```

```text
100 140 200
```

A new plan is a new class with an `apply` method; `price` never changes.

</details>

### 5. Abstract class or interface?

You have `PdfReport` and `CsvReport`. Both build a title, then a body, then a footer, and only the body differs. Which do you use?

<details>
<summary>Answer</summary>

An **abstract base class** with a template method `render()` that does the shared title and footer and calls an abstract `body()`. The shared code is part of the concept. If instead they only had to *be renderable* and shared nothing, a small interface (`Protocol`) would be right.

</details>

### 6. Draw it

Write the Mermaid for: a `Library` owns many `Book`s; a `Member` borrows `Book`s but they exist without the member.

<details>
<summary>Answer</summary>

```mermaid
classDiagram
  direction TB
  class Library
  class Book
  class Member
  Library "1" *-- "0..*" Book : owns
  Member "0..*" --> "0..*" Book : borrows
```

Ownership is composition (the library creates and removes its books); borrowing is a plain association because the book is independent of the member.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** hold channels behind a contract, and never let one failing channel stop the rest.
- **[Pluggable Discount](/practice/code/pluggable-discount/):** a `Cart` that works with any discount object, so a new promotion never changes it.
- **[Order with Lines](/practice/code/order-with-lines/):** `Order "1" *-- "1..*" OrderLine` as code: the owner creates, checks and locks its parts.

## What you'd say in two minutes

> "I'd model a `Channel` interface with a single `send(message)`, with `EmailChannel`, `SmsChannel` and later `SlackChannel` realizing it. The `Dispatcher` holds a list of channels, which is composition and not inheritance, so adding a channel is a new class and not an edit to the dispatcher. `Message` is an immutable value object. Each send is isolated, so one failing channel cannot block the others, and I'd say aloud that the contract has to cover failure: channels either deliver or raise. On the UML: realization with a dashed hollow arrow, `Dispatcher` aggregates channels with multiplicity one-or-more, and the dispatcher depends on `Message` only as a parameter. I'd avoid an `EmailNotification extends Notification` tree because it couples variation axes (channel, urgency, template) into one hierarchy. If you push on inheritance, I'd use it only for a true is-a with an identical contract, never for code reuse alone."

## Mini interview Q&A

<details>
<summary><strong>1. Name the four pillars and what each buys you. [BASIC]</strong></summary>

Encapsulation: invariants stay true. Abstraction: callers depend on a contract, so implementations swap and tests use fakes. Inheritance: shared contract and code along a true is-a. Polymorphism: one call, behaviour chosen at runtime, with no type ladders.

</details>

<details>
<summary><strong>2. Abstract class vs interface? [BASIC]</strong></summary>

An abstract class can carry state and shared code, and (in C#) you inherit only one. An interface is a pure role or contract that many types can implement. Start with an interface; reach for an abstract class when implementations share real code (for example a template method).

</details>

<details>
<summary><strong>3. Aggregation vs composition: how do you tell on a whiteboard? [BASIC]</strong></summary>

Ask: *does the part make sense without the whole?* `Order *-- OrderLine`: no, so composition, created and deleted with the order. `Department o-- Employee`: yes, employees survive the department closing. In code, composition usually means the whole creates and owns the part; aggregation means it receives a reference.

</details>

<details>
<summary><strong>4. Overloading vs overriding? [BASIC]</strong></summary>

Overloading: same name, different parameter lists, chosen at **compile time** (C#; Python has no overloading, so use defaults or `functools.singledispatch`). Overriding: a subtype replaces a base method with the same signature, chosen at **runtime**.

</details>

<details>
<summary><strong>5. `Penguin extends Bird`, `Bird.fly()`. Fix it. [SCENARIO]</strong></summary>

The base contract promises something not all subtypes can do. Remove `fly()` from `Bird` and introduce a `Flyer` interface implemented only by flying birds, or model movement as a composed strategy (`FlyingMovement`, `WalkingMovement`). Callers that need flight depend on `Flyer`, so there are no surprise throws.

</details>

<details>
<summary><strong>6. Add push notifications and per-user channel preferences without editing `Dispatcher`. [SCENARIO]</strong></summary>

Add `PushChannel : Channel`. For preferences, keep the dispatcher dumb: a `PreferenceResolver` (or a `UserChannels` repository) returns the `Channel` list for a user, and `Dispatcher` is constructed per call or takes `broadcast(message, channels)`. Registration is a DI concern ([19 · API, Library Design & DI](../19-api-library-design-and-di/README.md)).

</details>

<details>
<summary><strong>7. Turn `Order "1" *-- "1..*" OrderLine` and `OrderLine --> Product` into code. [SCENARIO]</strong></summary>

`Order` owns a non-empty collection of `OrderLine` it creates itself (`add_line(product, qty)`), validates "at least one line", and does not expose the raw list. `OrderLine` holds a reference (or just an ID plus a price snapshot) to `Product`; deleting an order deletes its lines, deleting a line never deletes a product.

</details>

<details>
<summary><strong>8. In C#, what does `new` do on a method and why is it dangerous? [TRICKY]</strong></summary>

`new` **hides** a base member instead of overriding it. Through a base-typed reference the *base* method runs; through the derived type the derived one runs, so the same object behaves differently depending on the variable's static type. That breaks substitutability; use `virtual` / `override` or rename.

</details>

## Quiz

1. When is inheritance the right tool?
   - A) Whenever two classes share some code
   - B) When you want fewer files
   - C) Whenever a class has more than one method
   - D) For a true is-a with the same contract, one or two levels deep
2. What is the problem with `if kind == "email" ... elif kind == "sms"`?
   - A) It is slow
   - B) Every new kind edits and re-risks the existing class
   - C) Python forbids `elif`
   - D) It cannot raise errors
3. Why does `Penguin extends Bird` with a throwing `fly()` break `migrate(flock)`?
   - A) `migrate` has a typo
   - B) Penguins are not objects
   - C) The base contract promised `fly()`, and a subtype did not keep that promise
   - D) Lists cannot hold subclasses
4. In `Dispatcher.broadcast`, why is the `try` inside the loop?
   - A) So one failing channel does not stop the others
   - B) It is faster
   - C) Python requires it
   - D) So the loop runs twice
5. What does a filled diamond (`*--`) mean?
   - A) A uses B briefly
   - B) B implements A
   - C) A owns B, and B dies with A
   - D) B is a subclass of A
6. What happens when you try to create a subclass of an `ABC` that forgot an `@abstractmethod`?
   - A) It works, and the method returns `None`
   - B) A `TypeError` when you create the object
   - C) A `SyntaxError` when the file loads
   - D) Nothing until the method is called
7. Why is `class Stack(list)` a poor design?
   - A) Lists are slow
   - B) Subclasses cannot add methods
   - C) It cannot be printed
   - D) It inherits `insert`, `sort` and more, which break the stack's rules
8. In C#, why is `new` on a method dangerous?
   - A) It allocates memory
   - B) It hides the base method, so behaviour depends on the variable's static type
   - C) It makes the method private
   - D) It makes the method static

<details>
<summary>Show Answer Key</summary>

1. **D**: shared code alone is not enough; the contract must match.
2. **B**: the ladder grows, and every edit risks the old kinds.
3. **C**: a refused bequest breaks substitutability.
4. **A**: isolate the failure per channel.
5. **C**: composition means ownership.
6. **B**: the abstract method makes the class abstract, and instantiation fails.
7. **D**: inheritance for reuse leaks methods that break invariants.
8. **B**: hiding is not overriding.

</details>

For more practice, take the full quiz set [OOP foundations and UML](/practice/quiz/lld-oop-foundations-and-uml/) (16 questions).

## Glossary

- **Abstraction:** depending on a contract (what) instead of an implementation (how).
- **Polymorphism:** one call whose behaviour depends on the object's own type.
- **Inheritance:** a subtype reusing and extending a supertype (is-a).
- **Composition:** an object holding collaborators (has-a).
- **Interface / protocol:** a small contract of methods a type promises to provide.
- **Abstract class:** a base class that cannot be created itself and may have shared code.
- **Substitutability:** a subtype can stand in for its base without surprising callers.
- **Refused bequest:** a subclass that cannot honour what its base promises.
- **Multiplicity:** how many objects sit at each end of a relationship (`1`, `0..1`, `1..*`, `*`).
- **MRO:** Python's method resolution order for multiple inheritance.

> [!cheatsheet] OOP Foundations & UML Class Diagrams — Master Cheat Sheet
> ### 1. Pillars & Inheritance vs Composition
> - **Four Pillars:** Encapsulation (invariants) · Abstraction (contracts) · Inheritance (*is-a*) · Polymorphism (runtime dispatch).
> - **Inherit When:** True *is-a*, identical behavioral contract, `<= 2` levels deep, and subtype never weakens the base.
> - **Compose When:** Everything else—hold collaborators behind a small role interface (`Channel`). Use abstract classes only for shared implementation.
>
> ### 2. UML Relationships & Language Notes
> - **Arrows:** `..>` dependency | `-->` association | `o--` aggregation | `*--` composition | `<|..` realization | `<|--` generalization.
> - **Lifecycle Test:** "Delete the whole: does the part survive?" Yes = aggregation/association; No = composition (`*--`). Always mark multiplicity where it matters.
> - **Python / C#:** MRO + duck typing vs single-class inheritance + `virtual`/`override` (avoid `new` method hiding).
>
> ### 3. Design & Interview Checklist
> - [ ] Replace `isinstance` / `if kind ==` ladders with a contract and one class per variant
> - [ ] Reject hierarchies like `Penguin extends Bird` if a subtype must throw `NotSupported`
> - [ ] Confirm composition vs aggregation using the lifecycle deletion test
> - [ ] Translate UML multiplicities (e.g., `Order "1" *-- "1..*" OrderLine`) directly into constructor/collection invariants

## Check yourself

> [!check]
> - I can name the four pillars and how each one breaks
> - I can turn an `if kind ==` ladder into a contract and one class per kind
> - I can say why `Penguin extends Bird` is a design bug, and fix it
> - I can pick between inheritance and composition with the decision flow
> - I can name the six UML relationships and say the lifecycle test aloud
> - I can turn `Order "1" *-- "1..*" OrderLine` into code

## Go deeper on the site

- [Classes and objects](../01-classes-objects-and-oop-building-blocks/README.md): the previous lecture, on invariants and one door per change
- [Generics, exceptions and value objects](../03-generics-exceptions-and-value-objects/README.md): the next lecture
- [SOLID principles](../04-solid-principles/README.md): the open/closed idea behind the `Dispatcher`
- [Object-oriented programming guide](/topics/oop-python/)

## Further reading

- [UML class diagrams overview](https://www.uml-diagrams.org/class-diagrams-overview.html): notation reference
- [Mermaid class diagram syntax](https://mermaid.js.org/syntax/classDiagram.html)
- [Martin Fowler: UML Distilled](https://martinfowler.com/books/umlDistilled.html)
- [Python `abc`](https://docs.python.org/3/library/abc.html), [`typing.Protocol`](https://docs.python.org/3/library/typing.html#typing.Protocol), [The Python 2.3 Method Resolution Order](https://docs.python.org/3/howto/mro.html)
- [C# interfaces](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/interfaces) and [polymorphism](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/polymorphism)

## Summary

- **Inherit for contract, compose for variation:** Use inheritance only for true *is-a* relationships with `<= 2` levels and identical contracts; compose everything else behind small role interfaces.
- **Eliminate type ladders:** Replace `if kind ==` or `isinstance` chains with a shared contract and one class per variant so adding a new kind requires no changes to callers.
- **Know the six UML relationships:** Distinguish dependency (`..>`), association (`-->`), aggregation (`o--`), composition (`*--`), realization (`<|..`), and generalization (`<|--`).
- **Use the lifecycle test:** If deleting the whole destroys the part, model it as composition (`*--`); if the part survives independently, use aggregation or association.
## Next

**[03 · Generics, Exceptions & Value Objects](../03-generics-exceptions-and-value-objects/README.md)**: type-safe containers, error contracts, and immutable domain values.
