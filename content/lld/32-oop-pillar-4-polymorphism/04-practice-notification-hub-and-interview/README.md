> **Track:** [32 · OOP Pillar 4: Polymorphism](../README.md) · **Part 4 of 4**

# 32.4 · Practice, Notification Hub & Interview Q&A

<!-- hero: lld -->
**Low-Level Design · Lecture 32.4 · 20 minutes** · Prerequisites: [32.3 · Pitfalls, Anti-Patterns & Spoken Answer](../03-pitfalls-and-spoken-answer/README.md).

> [!sixty]
> 1. A `Channel` contract has one method: `send(user, text)`.
> 2. The hub loops over channels without knowing their type.
> 3. One channel failing is caught and recorded; the others still run.
> 4. Return both the sent messages and the failures so the caller can react.
> 5. Adding a channel is adding a class; the hub never changes.

> [!TIP]
> **Study pack** · [Polymorphism · shared guide · PDF](/notes/lld-study-pack/oop-04-polymorphism.pdf)

## Roadmap

A notification hub is the polymorphism interview question in miniature: many channels, one `send`, and one channel that may fail. This lecture builds it, then gives the questions interviewers ask about the pillar.

After this lecture you will be able to:

- define a `Channel` contract with one method
- write a hub that loops over channels without checking types
- catch a failing channel and still run the others
- return both the sent messages and the failures
- add a channel without changing the hub

> [!key] **The hub knows the contract, never the channels.** Adding a channel is adding a class, and one failure must not stop the rest.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the puzzle above, then put a second `Broken()` at the front of the hub and check the others still send.

## A puzzle: a broken channel in the middle

A hub sends the same message through email, a broken channel and push. What do the two result lists contain?

```python
class Channel:
    def send(self, user, text):
        raise NotImplementedError


class Email(Channel):
    def send(self, user, text):
        return f"mail {user}: {text}"


class Push(Channel):
    def send(self, user, text):
        return f"push {user}: {text}"


class Broken(Channel):
    def send(self, user, text):
        raise ConnectionError("down")


class Hub:
    def __init__(self, *channels):
        self.channels = list(channels)

    def notify(self, user, text):
        sent, failed = [], []
        for ch in self.channels:
            try:
                sent.append(ch.send(user, text))
            except Exception as e:
                failed.append(f"{type(ch).__name__}: {e}")
        return sent, failed


hub = Hub(Email(), Broken(), Push())
sent, failed = hub.notify("ann", "hi")
print(sent)
print(failed)
```

<details>
<summary>Answer</summary>

```text
['mail ann: hi', 'push ann: hi']
['Broken: down']
```

The hub tries each channel in turn. Email and push succeed (`['mail ann: hi', 'push ann: hi']`). The broken channel raises `ConnectionError`, which the hub catches and records as `['Broken: down']`. A failing channel does not stop the others, and the caller gets both lists.

</details>


## 9. Practice

Try each one on paper first, then check your answer. Then do the coding practice online:

- [Animal Sounds](/practice/code/oop-animal-sounds/)
- [Discounts and Polymorphism](/practice/code/oop-discount-polymorphism/)
- [Overloading in Python](/practice/code/oop-overloading-in-python/)
- [Money With Operators](/practice/code/oop-money-operators/)
- [Employees and Payroll](/practice/code/oop-employee-payroll/)
- [Shipping Strategies](/practice/code/lld-shipping-strategies/)

### Exercise 1: predict the output (Python)

```python
class A:
    def who(self):
        return "A"

    def intro(self):
        return "I am " + self.who()


class B(A):
    def who(self):
        return "B"


class C(B):
    pass


print(A().intro(), "|", B().intro(), "|", C().intro())
```

<details>
<summary>Answer</summary>

`I am A | I am B | I am B`

`intro` is defined only in `A`, but `self.who()` is looked up on the real object. `C` has no `who`, so the MRO (`C, B, A`) finds `B.who` first.
</details>

### Exercise 2: predict the output (C#)

```csharp
public class A { public virtual string F() => "A"; public string G() => "A.G"; }
public class B : A { public override string F() => "B"; public new string G() => "B.G"; }

A x = new B();
Console.WriteLine(x.F() + " " + x.G() + " " + ((B)x).G());
```

<details>
<summary>Answer</summary>

`B A.G B.G`

`F` is virtual and overridden, so the real type wins. `G` is hidden with `new`, so through the `A` variable the compiler binds to `A.G`; after the cast to `B` it binds to `B.G`.
</details>

### Exercise 3: fix the fake overload

This was written by someone from C#. It breaks when you call `area(5)`. Make both calls work using the standard library.

```python
class Shapes:
    def area(self, side):
        return side * side

    def area(self, width, height):
        return width * height
```

<details>
<summary>Answer</summary>

The simplest fix is a default argument:

```python
class Shapes:
    def area(self, width, height=None):
        if height is None:
            height = width
        return width * height


print(Shapes().area(5), Shapes().area(2, 3))
```

Output: `25 6`. If the *types* differ (a circle radius vs a rectangle tuple), use `singledispatchmethod` instead. Note that default arguments are the cleanest answer when only the number of inputs varies.
</details>

### Exercise 4: delete the ladder

```python
def ship_cost(method, kg):
    if method == "standard":
        return 5 + kg
    elif method == "express":
        return 12 + 2.5 * kg
    elif method == "pickup":
        return 0
    raise ValueError(method)
```

Refactor so a new method needs no edit to existing code.

<details>
<summary>Answer</summary>

```python
from abc import ABC, abstractmethod


class Shipping(ABC):
    @abstractmethod
    def cost(self, kg): ...


class Standard(Shipping):
    def cost(self, kg):
        return 5 + kg


class Express(Shipping):
    def cost(self, kg):
        return 12 + 2.5 * kg


class Pickup(Shipping):
    def cost(self, kg):
        return 0


METHODS = {"standard": Standard(), "express": Express(), "pickup": Pickup()}


def ship_cost(method, kg):
    return METHODS[method].cost(kg)


print(ship_cost("standard", 2), ship_cost("express", 2), ship_cost("pickup", 2))
```

Output: `7 17.0 0`. The single dictionary lookup at the edge replaces the ladder. A new method is a new class plus one dictionary entry.
</details>

### Exercise 5: a `Vector` with operators

Write `Vector(x, y)` so that `Vector(1, 2) + Vector(3, 4)` gives `Vector(4, 6)`, `Vector(1, 2) * 3` gives `Vector(3, 6)`, `abs(Vector(3, 4))` gives `5.0`, and two equal vectors compare equal.

<details>
<summary>Answer</summary>

```python
import math
from dataclasses import dataclass


@dataclass(frozen=True)
class Vector:
    x: float
    y: float

    def __add__(self, other):
        if not isinstance(other, Vector):
            return NotImplemented
        return Vector(self.x + other.x, self.y + other.y)

    def __mul__(self, k):
        if not isinstance(k, (int, float)):
            return NotImplemented
        return Vector(self.x * k, self.y * k)

    __rmul__ = __mul__

    def __abs__(self):
        return math.hypot(self.x, self.y)


print(Vector(1, 2) + Vector(3, 4))
print(Vector(1, 2) * 3, 3 * Vector(1, 2))
print(abs(Vector(3, 4)))
print(Vector(1, 2) == Vector(1, 2))
```

Output:

```text
Vector(x=4, y=6)
Vector(x=3, y=6) Vector(x=3, y=6)
5.0
True
```

`@dataclass` writes `__eq__` and `__hash__` for you.
</details>

### Exercise 6: repair the constructor trap

Fix `SalesReport` from section 7 so it works, keeping the override.

<details>
<summary>Answer</summary>

Set the child's data **before** calling anything overridable, or compute the title when asked instead of in the constructor:

```python
class Report:
    @property
    def title(self):
        return self.make_title()   # computed on demand

    def make_title(self):
        return "Report"


class SalesReport(Report):
    def __init__(self, region):
        self.region = region

    def make_title(self):
        return f"Sales for {self.region}"


print(SalesReport("EU").title)
```

Output: `Sales for EU`. By the time `.title` is read, the object is fully built.
</details>


## 10. Mini project: Notification Hub

**Goal:** build a hub that sends one message through many channels, then add a new channel **without editing any existing class**.

**Requirements**

1. A `Channel` abstraction with `send(recipient, text) -> str` that returns a receipt string.
2. Three channels: `Email`, `Sms`, `Push`. Each formats its receipt differently (for example `email to ann: Hi`).
3. A `Hub` that holds a list of channels and has `broadcast(recipient, text) -> list[str]`.
4. If one channel raises an error, the others still run and the hub records `"<ChannelName> failed"` in that slot.
5. Add `Slack` last, as a new class only. Prove `Hub` and the old channels were not edited.
6. Add a `Message` class with `__str__`, `__len__` and `+` (joining two messages with a blank line).

**Steps**

1. Draw the class diagram first (use [LLD Studio](/tools/lld-studio/)).
2. Write `Channel` as an `ABC`, then the three channels.
3. Write `Hub`, depending only on `Channel`.
4. Write checks (below), then add `Slack`.

**Self-check**

```python
hub = Hub([Email(), Sms()])
assert hub.broadcast("ann", "Hi") == ["email to ann: Hi", "sms to ann: Hi"]
hub.channels.append(Slack())
assert hub.broadcast("ann", "Hi")[-1] == "slack to ann: Hi"
assert len(Message("ab") + Message("cd")) == len("ab\n\ncd")
```

**Stretch goals:** a `Protocol` version of `Channel`; a `singledispatch` function `render(message)` that handles `str`, `Message` and `dict`; a retry strategy passed into `Hub`.

Hint: give `Channel` an `@abstractmethod send`, wrap each `ch.send(...)` in `try/except Exception`, and make `Message.__add__` return `NotImplemented` for non-messages. The self-check above is your test.


## 11. Interview questions

<details>
<summary><strong>1. Compile-time vs runtime polymorphism? Overloading vs overriding? [BASIC]</strong></summary>

Compile-time (static, early binding) is resolved from the **declared types** of the arguments: overloading, operator overloading, generics (parametric polymorphism). Runtime (dynamic, late binding) is resolved from the **actual type** of the object: overriding and interfaces. Compile-time picks *which signature*; runtime picks *which implementation* of one signature. Overloading: same name, **different parameters**, no inheritance needed. Overriding: same name and **same parameters** in a child class. A return type alone never distinguishes overloads.

</details>

<details>
<summary><strong>2. Does Python support method overloading? [TRICKY]</strong></summary>

Not directly: a class body fills a dictionary, so a second `def` with the same name replaces the first. Use default arguments, `*args`/`**kwargs`, `functools.singledispatch` / `singledispatchmethod` for type-based dispatch on the first argument, and `typing.overload` only to describe signatures to type checkers. Operator overloading is fully supported through dunder methods.

</details>

<details>
<summary><strong>3. What is dynamic dispatch? [BASIC]</strong></summary>

Choosing the method body at call time from the object's real type. In C# each class has a vtable and each object points to it; a virtual call reads a fixed slot and jumps, and `override` swaps that address. In Python the interpreter searches the object and then `type(obj).__mro__` and uses the first match, so a base method calling `self.hook()` reaches the child's override.

</details>

<details>
<summary><strong>4. What is the difference between `override` and `new` in C#? [TRICKY]</strong></summary>

`override` replaces the inherited virtual slot, so every caller gets the child's code. `new` hides: it adds a separate method, so a base-typed variable runs the base method and a child-typed variable runs the child one. One object, two answers, which breaks substitutability.

</details>

<details>
<summary><strong>5. You see a ladder of `if kind == ...`. How does polymorphism remove it? [SCENARIO]</strong></summary>

Each branch becomes a class behind one interface; the runtime picks the branch. Adding a case means adding a class and editing no tested code, which is the **open/closed principle**. The choice of which class to create still exists, but is made once at the edge (a factory or dictionary).

</details>

<details>
<summary><strong>6. Why not call an overridable method in a constructor? [TRICKY]</strong></summary>

The base constructor runs before the child sets its fields, so the override runs on a half-built object: `AttributeError` in Python, silent default values in C#. Set data first, use lazy properties, or use a factory method.

</details>

<details>
<summary><strong>7. Duck typing vs interface polymorphism? [BASIC]</strong></summary>

An interface must be **declared** and can be enforced; duck typing only needs the right methods and fails at the call. `typing.Protocol` checks the shape statically without inheritance (structural typing), unlike C# interfaces (nominal typing).

</details>

<details>
<summary><strong>8. Your `Money` class needs `+` and `==`. How do you do it safely? [SCENARIO]</strong></summary>

Overload operators only when the meaning is obvious (money, vectors, dates) and the type is immutable. In Python return `NotImplemented` for operands you do not understand; Python then tries the other side's reflected method (`__radd__`) before raising `TypeError`. Define `__hash__` with `__eq__`. In C#, overload `==` with `!=` and `<` with `>`, and also override `Equals` and `GetHashCode`.

</details>

Practice these out loud with the interview sets [Inheritance, Abstraction and Polymorphism](/practice/interview/oop-inheritance-and-polymorphism/) and [OOP four pillars questions](/practice/interview/oop-four-pillars/).


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Notification Hub: Try the Next Channel When One Fails](/practice/code/polymorphism-hub-fallback-chain/):** retries per channel, then fall back to the next, and report every failure.
- **[Notification Hub: Respect Each User's Channel Preferences](/practice/code/polymorphism-hub-user-preferences/):** enabled channels, a mute switch, and sent / skipped / failed.
- **[Notification Hub: Which Channel Is Failing?](/practice/code/polymorphism-hub-delivery-stats/):** per-channel success rate and average time, with exact rounding.

More practice on the same ideas:

- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** route a message through channels.
- **[Sender Registry (Factory)](/practice/code/sender-registry/):** register channels.
- **[Discount Strategies via Polymorphism](/practice/code/oop-discount-polymorphism/):** behaviour per object.
- **[SOLID DIP: Injected Notifier Port](/practice/code/python-solid-dip-notification-port/):** depend on a port.

For more practice, take the full quiz set [OOP pillar 4: notification hub mini project](/practice/quiz/oop-polymorphism-notification-hub/) (16 questions).

## What you'd say in two minutes

> "A notification hub holds a list of channels that all have one method, `send(user, text)`. The hub loops over them and never checks their type, so adding SMS or push is adding a class. I wrap each call so that one failing channel is recorded and the others still run, and I return both the messages that were sent and the failures so the caller can react. The design is polymorphism plus a clear failure policy."

## One-page cheat sheet

```text
CONTRACT   Channel.send(user, text), nothing else
HUB        for ch in channels: ch.send(...)   no isinstance, no if
FAILURE    catch per channel, record it, keep going
RESULT     return (sent, failures) so the caller can decide
EXTEND     new channel = new class; the hub never changes
TEST       use a fake channel that records or raises on purpose
SMELL      the hub importing every channel class
```

## Quiz

1. **What is the `Channel` contract in the Notification Hub, and why keep it to one method?**
   <details><summary>Show Answer</summary>`Channel.send(user, text)`. A single-method contract is trivial for real providers to implement and trivial to replace with fakes in tests.</details>
2. **Why must `try/except` sit *inside* the `for ch in channels:` loop?**
   <details><summary>Show Answer</summary>If `try` is outside the loop, the first failing channel aborts the loop and skips every remaining channel. Inside the loop, one failure is recorded and the rest still run.</details>
3. **What should `NotificationHub.broadcast()` return?**
   <details><summary>Show Answer</summary>Both the **sent** deliveries and the **failures** (e.g., `(sent, failures)` or a result object) so the caller can inspect, log, or retry.</details>
4. **Why is importing concrete channels inside `NotificationHub` a smell?**
   <details><summary>Show Answer</summary>The hub should depend only on the `Channel` contract; concrete channels are injected from outside so adding a new channel never touches the hub.</details>
5. **How do you test `NotificationHub` without sending real emails or SMS?**
   <details><summary>Show Answer</summary>Inject a `FakeChannel` that records `(user, text)` and a `FailingChannel` that raises an exception, then assert both `sent` and `failures`.</details>
6. **Why should every `Channel` obey the same failure convention (e.g., raise on error)?**
   <details><summary>Show Answer</summary>If one channel returns `False` and another raises, the hub cannot reliably detect failures without special-casing each channel.</details>

For more practice, take the full quiz set [LLD: Practice, Notification Hub & Interview Q&A](/practice/quiz/lld-core-32-04-notification-hub/) (16 questions).

> [!cheatsheet] Notification Hub & Polymorphism Interview — Master Cheat Sheet
> ### 1. Hub & Channel Architecture
> - **Contract:** `Channel.send(user, text)`—small, uniform, zero concrete imports in the hub.
> - **Broadcast Loop:** `for ch in self._channels:` with `try/except Exception` *inside* the loop.
> - **Structured Result:** Return both `sent` and `failures` so callers can log or retry partial failures.
>
> ### 2. Extensibility & Testing
> - **Open/Closed:** New channel = new class implementing `Channel`; `NotificationHub` never changes.
> - **Fakes:** Test delivery and fault isolation deterministically with recording and raising fake channels.
> - **Defensive Copy:** Store `self._channels = tuple(channels)` in `__init__`.
>
> ### 3. Interview Checklist
> - [ ] Define the single-method `Channel` contract first
> - [ ] Place `try/except` inside the broadcast loop to isolate per-channel failures
> - [ ] Return both successes and failures rather than swallowing errors or aborting early
> - [ ] Verify all channels share one consistent failure contract (e.g., raise on error)

## Check yourself

> [!check]
> - I can define a `Channel` contract with one method
> - I can write a hub that loops over channels without checking types
> - I can catch a failing channel and still run the others
> - I can return both the sent messages and the failures
> - I can add a channel without changing the hub

## Go deeper on the site

- [32.3 · Pitfalls, Anti-Patterns & Spoken Answer](../03-pitfalls-and-spoken-answer/README.md): the previous lecture
- [Track 32 overview](../README.md)

## Further reading


- [Python docs: Data model, special method names](https://docs.python.org/3/reference/datamodel.html#special-method-names) (`__add__`, `__eq__`, `__lt__`, `__len__`, `__getitem__`, `__call__`, `NotImplemented`)
- [Python docs: `functools.singledispatch` and `singledispatchmethod`](https://docs.python.org/3/library/functools.html#functools.singledispatch)
- [Python docs: `typing.Protocol`](https://docs.python.org/3/library/typing.html#typing.Protocol)
- [Python docs: `abc`, Abstract Base Classes](https://docs.python.org/3/library/abc.html)
- [Microsoft Learn: Polymorphism in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/object-oriented/polymorphism)
- [Microsoft Learn: Knowing when to use `override` and `new`](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/knowing-when-to-use-override-and-new-keywords)
- [Microsoft Learn: Operator overloading](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/operator-overloading)
- [Microsoft Learn: Generics in .NET](https://learn.microsoft.com/en-us/dotnet/standard/generics/)
- [PEP 544: Protocols, structural subtyping](https://peps.python.org/pep-0544/)

## Summary

- **Depend on one small contract:** `Channel.send(user, text)` lets `NotificationHub` broadcast across any channel without concrete imports or `isinstance` checks.
- **Isolate failures inside the loop:** Wrap each `ch.send()` in `try/except Exception` inside the `for` loop so one broken channel never stops the rest.
- **Return full visibility:** Return both `sent` and `failures` so callers can react to partial failures.
- **Add channels without editing the hub:** New channels are new classes; test both delivery and failure paths with lightweight in-memory fakes.

## Next

**[33 · UML Class Diagram Relationships](../../33-uml-class-diagram-relationships/README.md)**: polymorphism is built; next you learn to draw it. UML class diagrams show the classes and relationships you have been writing.
