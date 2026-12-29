> **Track:** [24 · OOP Interview Questions](../README.md) · **Part 3 of 11**

# 24.3 · Abstract Class vs Interface

<!-- hero: lld -->
**Low-Level Design · Lecture 24.3 · 25 minutes** · Prerequisites: [24.2 · Classes, Objects, Constructors and Object Lifetime](../02-classes-objects-constructors-and-lifetime/README.md).

> [!sixty]
> 1. **Interface / Protocol** = a capability ("can do"): no state, no constructor, any number per class.
> 2. **Abstract class** = a core identity ("is a"): shared fields, constructor invariants and a template method, one base only in C#.
> 3. Prefer the interface; reach for an abstract class only when subclasses really share state or an algorithm.
> 4. Python checks `Protocol` by shape and `ABC` by inheritance; an ABC with a missing method cannot be instantiated.
> 5. Do not answer with keywords: C# 8 added default interface methods, so say coupling and evolution.

> [!TIP]
> **Study pack** · [Case 24.03 · A narrow interface for storage · PDF](/notes/lld-study-pack/lld-object-design-interviews.pdf)

## Roadmap

"Abstract class or interface?" sounds like a keyword question, but the interviewer wants a design reason. An interface says what something **can do**; an abstract class says what something **is** and shares real code. This lecture gives you a decision rule, the Python version (`Protocol` against `ABC`) and the C# version.

After this lecture you will be able to:

- state the difference between a capability contract and a partial implementation
- choose between them with a rule you can say in one sentence
- show that a Python `ABC` with a missing method cannot be created
- explain `Protocol` as a check by shape, not by inheritance
- mention C# default interface methods without turning the answer into trivia

> [!key] **Prefer the interface.** Reach for an abstract class only when subclasses really share state, a constructor rule or a template algorithm.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw a `Notifier` protocol next to a `Channel` abstract base and mark what is shared in one and promised in the other.


## A puzzle: the notifier that was never a Channel

`Slack` has a `notify()` method but inherits nothing. `Email` inherits `Channel` but forgot `deliver()`. What does each check say?

```python
from abc import ABC, abstractmethod
from typing import Protocol, runtime_checkable


@runtime_checkable
class Notifier(Protocol):
    def notify(self, message: str) -> None: ...


class Channel(ABC):
    @abstractmethod
    def deliver(self, message: str) -> None: ...


class Slack:                       # no base class, but it has notify()
    def notify(self, message):
        print("slack:", message)


class Email(Channel):              # inherits, but forgot deliver()
    pass


print(isinstance(Slack(), Notifier))        # structural: the shape is enough
print(isinstance(Slack(), Channel))         # nominal: it never inherited
try:
    Email()
except TypeError as e:
    print("blocked:", e)
```

<details>
<summary>Answer</summary>

```text
True
False
blocked: Can't instantiate abstract class Email without an implementation for abstract method 'deliver'
```

A `Protocol` is checked by **shape**, so `Slack` counts as a `Notifier` without inheriting anything; it is not a `Channel` because that is a base class it never inherited. The ABC is enforced at **instantiation**: `Email()` fails until it implements `deliver`. That is the whole difference in one run: an interface says what you can do, an abstract class says what you are and what you must fill in.

</details>

---

## 1. Why This Matters: The Interview Trap

"What is the difference between an abstract class and an interface, and when do you choose which?" is asked in nearly every senior backend and LLD interview. 

A junior candidate recites syntax trivia:
> *"An abstract class has the `abstract` keyword and can have method implementations, while an interface only has method declarations without code."*

This answer is both outdated and shallow:
1. Since C# 8, interfaces **can** have method bodies (Default Interface Methods).
2. Python didn't historically have formal interfaces at all—it uses Abstract Base Classes (`abc.ABC`), duck typing, and structural subtyping (`typing.Protocol`).
3. It fails to answer the actual architectural question: **how do they impact coupling, memory, and evolution?**

A senior candidate answers with **structural capability and evolution**:
- **Interface:** Defines an **is-capable-of** contract. A class can implement multiple interfaces without inheriting implementation baggage. It has no instance fields, no constructors, and promotes loose coupling.
- **Abstract Class:** Defines an **is-a** core identity. A class can only inherit from one base class. It can maintain protected state, enforce constructor validation, and execute template method workflows.

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Breaks)

Your notification service starts with an abstract class `NotificationSender` holding `smtpHost`, `retryCount`, and `send()`. Two quarters later, you need a `SlackWebhookNotifier` (no SMTP host, just an HTTP URL) and a `MockNotifier` for unit tests. Because `SlackWebhookNotifier` is forced to inherit `NotificationSender`, it carries dead `smtpHost` fields and overrides half the base methods with no-ops—or worse, you want `AuditLogger` to also be `HealthCheckable`, which single-inheritance forbids.

### Real-World Analogy

Think of **a Swiss Army Knife vs. a USB-C Port**:
- **Abstract Class ("is-a"):** A **Passenger Vehicle** chassis—every car/truck shares an engine bay, VIN, and ignition sequence (`template method`) built into its physical frame. You can only be built on one chassis.
- **Interface ("can-do"):** A **USB-C Port**—a laptop, a desk lamp, a microphone, and a power bank share zero chassis ancestry, yet all support the `IChargeable` capability contract.

### Visual Problem -> Solution Diagram

**Before: Forced Inheritance Hierarchy**

```mermaid
flowchart TD
    B1["Abstract NotificationSender holds SMTP state"] --> B2["SlackWebhook forced to inherit unused SMTP fields"]
    B2 --> B3["Cannot add IHealthCheckable to unrelated types"]
```

**After: Capability Interfaces + Shared Base**

```mermaid
flowchart TD
    A1["INotifier & IHealthCheckable interfaces (can-do)"] --> A3["EmailChannel extends Channel;\nSlackWebhook implements INotifier"]
    A2["Abstract Channel holds shared retry state (is-a)"] --> A3
```

### Where It Is Used & Progressive Buildup

| Ecosystem / Context | Real-World Usage |
| :--- | :--- |
| **.NET** | Interfaces: `IEnumerable<T>`, `IDisposable`, `ILogger`. Abstract classes: `Stream`, `DbConnection`, `BackgroundService`. |
| **Python** | `typing.Protocol` for structural interfaces (`SupportsRead`); `abc.ABC` for template bases (`collections.abc.Sequence`). |
| **Go** | Pure interfaces (`io.Reader`, `io.Writer`, `error`) everywhere; struct embedding for shared mechanics (no abstract classes). |
| **TypeScript** | `interface` for zero-runtime-cost contracts and DI tokens; `abstract class` for shared base controllers/repositories. |
| **LLD Interviews** | Notification Service, Plugin/Middleware Pipeline, Document Exporter (`IExportable`), Smart Home Devices (`ISwitchable`, `IDimmable`). |

**Progressive Buildup:**
1. **Simple:** Start with an interface (`INotifier`) so callers depend on a pure capability contract with zero state coupling.
2. **Shared Mechanics:** Introduce an abstract class (`Channel`) only when 2+ closely related implementations share protected state, constructor invariants, or a template workflow.
3. **Production:** Compose small capability interfaces (`INotifier`, `IHealthCheckable`, `IDisposable`) across independent classes while keeping base inheritance trees shallow (1-2 levels max).

---

## 2. Taxonomic Comparison: Decision Matrix

| Dimension | Interface (`interface` / `Protocol`) | Abstract Class (`abstract class` / `ABC`) |
| :--- | :--- | :--- |
| **Relationship** | **Can-do** capability (`IPrintable`, `IComparable`). | **Is-a** core identity (`Stream`, `Vehicle`). |
| **Multiple Inheritance** | **Yes:** A class can implement unlimited interfaces in C# and Python. | **No in C#:** Single class inheritance only. (Python allows multiple, but introduces MRO complexity). |
| **State / Fields** | **No instance state.** Cannot define instance fields (`int _count;`). | **Yes:** Can define protected/private instance fields, state, and backing variables. |
| **Constructors** | **No constructors.** Cannot be initialized with parameters. | **Yes:** Can define parameterized constructors to enforce invariant initialization in subclasses. |
| **Access Modifiers** | Historically public only. C# 8+ allows private/internal helper methods for default implementations. | Full support (`public`, `protected`, `private`, `internal`). |
| **Speed / Dispatch** | Interface dispatch (`itable` lookup) has a minor indirection cost compared to direct vtable calls. | Class dispatch (`vtable` slot index) is direct and JIT-optimized. |
| **API Evolution** | Adding a method historically broke all implementers. (C# 8 default methods mitigate this). | Adding a concrete method with a default implementation does not break subclasses. |

---

## 3. Visual Mental Model: Capabilities vs. Core Identity

**Capability Interfaces & Abstract Channel**

```mermaid
classDiagram
    class INotifier {
        <<interface>>
        +Notify(message: string)*
        +NotifyUrgent(message: string)
    }
    class IHealthCheckable {
        <<interface>>
        +IsHealthy() bool*
    }
    class Channel {
        <<abstract>>
        #string Name
        #int MaxRetries
        +Channel(name, maxRetries)
        +Send(recipient, message)
        #Deliver(recipient, message)*
    }
    INotifier <|.. Channel : implements
    IHealthCheckable <|.. Channel : implements
```

**Concrete Implementations**

```mermaid
classDiagram
    class Channel {
        <<abstract>>
    }
    class EmailChannel {
        +string SmtpServer
        +EmailChannel(smtpServer)
        #Deliver(recipient, message)
        +Notify(message)
    }
    class SlackWebhook {
        +Notify(message)
    }
    class INotifier {
        <<interface>>
    }
    Channel <|-- EmailChannel : inherits state
    INotifier <|.. SlackWebhook : capability only
```

Notice how `EmailChannel` is a full-fledged `Channel` (inheriting state, retry logic, and constructor invariants), while `SlackWebhook` is an independent lightweight entity that simply fulfills the `INotifier` capability without inheriting `Channel` state.

---

## 4. Code Implementation: Protocols, ABCs, and Interfaces

````carousel
```python
from abc import ABC, abstractmethod
from typing import Protocol, runtime_checkable


# 1. INTERFACE: Defined via typing.Protocol (PEP 544 Structural Subtyping)
@runtime_checkable
class Notifier(Protocol):
  """Interface contract: any class providing notify() qualifies automatically."""

  def notify(self, message: str) -> None:
    ...


# 2. ABSTRACT BASE CLASS: Encapsulates state, constructor, and template method
class Channel(ABC):

  def __init__(self, name: str, max_retries: int = 3) -> None:
    self.name: str = name  # Abstract classes can hold instance state
    self.max_retries: int = max_retries

  def send(self, recipient: str, message: str) -> None:
    """Concrete template method shared by all subclasses."""
    print(
        f"[{self.name}] Initiating send to {recipient} (max retries:"
        f" {self.max_retries})"
    )
    self._deliver(recipient, message)

  @abstractmethod
  def _deliver(self, recipient: str, message: str) -> None:
    """Abstract hook: subclasses MUST implement."""
    pass


# 3. CONCRETE SUBCLASS: Inherits state from Channel, conforms to Notifier
class EmailChannel(Channel):

  def __init__(self, smtp_server: str) -> None:
    super().__init__("Email", max_retries=2)
    self.smtp_server: str = smtp_server

  def _deliver(self, recipient: str, message: str) -> None:
    print(f"  SMTP {self.smtp_server} -> Sending '{message}' to {recipient}")

  def notify(self, message: str) -> None:
    self.send("admin@company.com", message)


# 4. PURE DUCK-TYPED IMPLEMENTER: Satisfies Notifier with zero inheritance
class SlackWebhook:

  def notify(self, message: str) -> None:
    print(f"[SlackWebhook] Posting to #alerts: '{message}'")


def broadcast(notifiers: list[Notifier], alert: str) -> None:
  for n in notifiers:
    n.notify(alert)


if __name__ == "__main__":
  email = EmailChannel("smtp.corp.internal")
  slack = SlackWebhook()

  # Verify structural subtyping conformance
  print(f"EmailChannel is Notifier: {isinstance(email, Notifier)}")
  print(f"SlackWebhook is Notifier: {isinstance(slack, Notifier)}")

  broadcast([email, slack], "High CPU load detected")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;

// 1. INTERFACE: Pure contract (what to do, no instance fields)
public interface INotifier
{
    void Notify(string message);

    // C# 8+ Default Interface Method (DIM) for non-breaking API evolution
    void NotifyUrgent(string message)
    {
        Notify($"[URGENT] {message}");
    }
}

public interface IHealthCheckable
{
    bool IsHealthy();
}

// 2. ABSTRACT BASE CLASS: Holds state, constructor, and partial template implementation
public abstract class Channel : INotifier, IHealthCheckable
{
    public string Name { get; }
    public int MaxRetries { get; }

    protected Channel(string name, int maxRetries = 3)
    {
        Name = name;
        MaxRetries = maxRetries;
    }

    public void Send(string recipient, string message)
    {
        Console.WriteLine($"[{Name}] Initiating send to {recipient} (max retries: {MaxRetries})");
        Deliver(recipient, message);
    }

    protected abstract void Deliver(string recipient, string message);

    public void Notify(string message)
    {
        Send("admin@company.com", message);
    }

    public virtual bool IsHealthy() => true;
}

// 3. CONCRETE SUBCLASS: Single inheritance from Channel, multiple interfaces allowed
public class EmailChannel : Channel
{
    public string SmtpServer { get; }

    public EmailChannel(string smtpServer) : base("Email", maxRetries: 2)
    {
        SmtpServer = smtpServer;
    }

    protected override void Deliver(string recipient, string message)
    {
        Console.WriteLine($"  SMTP {SmtpServer} -> Sending '{message}' to {recipient}");
    }
}

// 4. ANOTHER IMPLEMENTATION OF INotifier WITHOUT INHERITING Channel
public class SlackWebhook : INotifier
{
    public void Notify(string message)
    {
        Console.WriteLine($"[SlackWebhook] Posting to #alerts: '{message}'");
    }
}

public class Program
{
    public static void Broadcast(IEnumerable<INotifier> notifiers, string alert)
    {
        foreach (var n in notifiers)
        {
            n.Notify(alert);
        }
    }

    public static void Main()
    {
        var email = new EmailChannel("smtp.corp.internal");
        var slack = new SlackWebhook();

        Console.WriteLine($"EmailChannel is Notifier: {email is INotifier}");
        Console.WriteLine($"SlackWebhook is Notifier: {slack is INotifier}");

        Broadcast(new INotifier[] { email, slack }, "High CPU load detected");
    }
}
```
````

**Expected Output (Both Languages):**

```text
EmailChannel is Notifier: True
SlackWebhook is Notifier: True
[Email] Initiating send to admin@company.com (max retries: 2)
  SMTP smtp.corp.internal -> Sending 'High CPU load detected' to admin@company.com
[SlackWebhook] Posting to #alerts: 'High CPU load detected'
```

---

## 5. Where You Already Use It

- **In .NET Framework / Runtime:**
  - `Stream` is an **abstract class**: it holds internal state (buffers, read timeouts) and provides concrete template implementations for `CopyToAsync()` and `ReadByte()`, while leaving `Read()`, `Write()`, and `Seek()` abstract.
  - `IDisposable`, `IEnumerable<T>`, `IComparable<T>` are **interfaces**: they represent cross-cutting capabilities. A struct, class, or record can implement `IDisposable` without becoming a subclass of anything.
  - `HttpMessageHandler` is an abstract class; `DelegatingHandler` subclasses it to build middleware-style HTTP client pipelines.

- **In Python Standard Library:**
  - `io.IOBase` and `io.RawIOBase`: abstract base classes for I/O streams with concrete implementations for readline algorithms.
  - `collections.abc.Iterable`, `Iterator`, `Mapping`: abstract base classes used both for `isinstance()` checks and reusable mixin logic (`Mapping` provides concrete `.get()`, `__contains__()`, and `keys()` once `__getitem__`, `__iter__`, and `__len__` are implemented).
  - `typing.Protocol`: introduced in Python 3.8 (PEP 544) to support static duck typing without explicit inheritance.

---

## 6. Pitfalls & Tricky Edge Cases

### The C# 8 Default Interface Method (DIM) Trap
In C# 8+, you can write concrete method bodies inside an interface:
```csharp
public interface ILogger
{
    void Log(string message);
    void LogError(string err) => Log($"[ERROR] {err}"); // Default implementation
}
```
**The Trap:** Candidates think: *"Interfaces now have method bodies, so they are the same as abstract classes!"*  
**The Reality:** 
1. Interfaces **still cannot have instance fields** (no `private int _retryCount;`).
2. Default interface methods are **not inherited by the implementing class's public surface**. If `class ConsoleLogger : ILogger` does not override `LogError`, you cannot call `new ConsoleLogger().LogError("fail")`. You must cast it to the interface: `((ILogger)logger).LogError("fail")`.

### Can You Instantiate an Abstract Class?
- **In C#:** No. The compiler rejects `new Channel(...)` with error `CS0144: Cannot create an instance of the abstract type or interface 'Channel'`.
- **In Python:** If an `ABC` has at least one `@abstractmethod`, Python raises `TypeError: Can't instantiate abstract class Channel with abstract method _deliver`. However, if you forget the `@abstractmethod` decorator, Python will instantiate the class without warning!

---

## 7. Exercises & Practical Drills

### Exercise 1: Interface or Abstract Class?
Categorize each of the following requirements:
1. You need to enable sorting on any entity in an e-commerce catalog (`Product`, `Customer`, `Order`).
2. You are building an ETL pipeline with `Extract()`, `Transform()`, `Load()`, where the `RunPipeline()` loop and logging are identical across all pipelines, but each source reads differently.
3. You want to inject a caching layer (`RedisCache`, `InMemoryCache`) into your web controllers.

<details>
<summary>Answer</summary>

1. **Interface (`IComparable<T>`):** Cross-cutting capability across unrelated types that share no common domain identity.
2. **Abstract Class (Template Method pattern):** Shared state, common execution orchestration (`RunPipeline()`), and invariant initialization.
3. **Interface (`ICacheService`):** Pure dependency injection contract. Callers only care about `.Get(key)` and `.Set(key, val)`.
</details>

---

## 8. Interview Questions & Model Answers

<details>
<summary><strong>1. What is the difference between an abstract class and an interface? [BASIC]</strong></summary>

An interface defines a **contract of capabilities**—what a class can do—without holding any instance state. A class can implement multiple interfaces, enabling flexible, loose coupling.

An abstract class defines an **identity and base implementation**—what an object is. It can hold instance fields, maintain constructor invariants, define access modifiers, and implement template methods, but a class can only inherit from one abstract base in languages like C# and Java.

</details>

<details>
<summary><strong>2. When would you choose an abstract class over an interface? [SCENARIO]</strong></summary>

I choose an abstract class when:
1. Subclasses share common **mutable instance state** or need **constructor validation** upon initialization.
2. I am implementing the **Template Method pattern**, where an algorithm's high-level workflow is fixed in the base class, and only specific primitive steps are overridden by subclasses.
3. I am developing an internal class hierarchy where the types share a genuine **is-a** relationship (like `Stream` in .NET or `IOBase` in Python).

For public API surfaces and dependency injection boundaries, I default to interfaces.

</details>

<details>
<summary><strong>3. Can an interface have a method body in C#? [BASIC]</strong></summary>

Yes, since C# 8, interfaces support **Default Interface Methods (DIM)**. They were introduced primarily to allow library authors to evolve interfaces by adding new methods with default implementations without breaking existing third-party implementers.

However, an interface is still not an abstract class: it cannot define instance fields, cannot have constructors, and the default method is only accessible when the instance is explicitly referenced through the interface type.

</details>

<details>
<summary><strong>4. Does Python have interfaces? [BASIC]</strong></summary>

Historically, Python relied entirely on **duck typing**—if an object walks like a duck and quacks like a duck, it is treated as a duck, without requiring explicit interface declarations.

In modern Python, there are two formal ways to define interfaces:
1. **Nominal subtyping via `abc.ABC` and `@abstractmethod`:** Requires explicit inheritance, and Python prevents instantiation if any abstract methods are missing.
2. **Structural subtyping via `typing.Protocol` (PEP 544):** Enables static type checkers (like mypy or pyright) to verify that a class matches an interface without requiring explicit inheritance, combining the safety of interfaces with Pythonic duck typing.

</details>

<details>
<summary><strong>5. Can you instantiate an abstract class? [TRICKY]</strong></summary>

No, abstract classes cannot be directly instantiated.
- In C#, attempting to call `new AbstractClass()` produces a compile-time error (`CS0144`).
- In Python, calling `MyABC()` raises a runtime `TypeError` if the class inherits from `abc.ABC` and contains at least one `@abstractmethod`.
An abstract class exists solely as an incomplete blueprint that must be derived and completed by a concrete subclass.

</details>

<details>
<summary><strong>6. You ship a public interface with 40 implementers and must add a method. What do you do? [SCENARIO]</strong></summary>

Adding a member breaks every implementer. In C# use a default interface method, or introduce a new `IFooV2 : IFoo`. With an abstract class you can add a virtual method with a default body safely. This evolution cost is the main practical argument for abstract classes in libraries.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Abstract Class: A Channel With Shared State](/practice/code/abstract-channel-template/):** the case for an abstract class: a shared counter and a fixed send algorithm, with one step left to subclasses.
- **[Interface: Capabilities Checked by Shape](/practice/code/abstract-capabilities-by-shape/):** three tiny interfaces that any class satisfies just by having the method.
- **[Abstract Class: Adding a Default Method Safely](/practice/code/abstract-evolving-exporter/):** a contract that gains a method without breaking the classes that already implement it.

More practice on the same ideas:

- **[Abstract Class With Shared Code](/practice/code/oop-abstract-report/):** shared fields and a template in a base class.
- **[Report Template Method](/practice/code/lld-report-template/):** the base fixes the order, subclasses fill the steps.
- **[SOLID ISP: Segregated Printer & Scanner Roles](/practice/code/python-solid-isp-role-protocols/):** small capability protocols instead of one fat contract.
- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** callers depend on a capability, not a concrete channel.

For more practice, take the full quiz set [OOP interview: abstract class vs interface](/practice/quiz/lld-oop-abstract-class-vs-interface/) (16 questions).

---

## Try it

Run this: the Protocol needs zero inheritance, the ABC refuses instantiation. Then redraw "Notifier (interface) vs Channel (abstract)" in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) lists the decision matrix questions.

```python
from abc import ABC, abstractmethod
from typing import Protocol

class Notifier(Protocol):
    def send(self, msg: str) -> str: ...

class Channel(ABC):
    def __init__(self): self.sent = 0           # shared state -> abstract class
    @abstractmethod
    def _deliver(self, msg): ...
    def send(self, msg):                        # template method
        self.sent += 1
        return self._deliver(msg)

class Email(Channel):
    def _deliver(self, msg): return "email:" + msg

class Fake:                                     # duck-typed, no inheritance
    def send(self, msg): return "fake:" + msg

def notify(n: Notifier): return n.send("hi")
assert notify(Email()) == "email:hi" and notify(Fake()) == "fake:hi"
try: Channel()
except TypeError: pass
else: raise AssertionError("abstract class instantiated")
```

---

## What you'd say in two minutes

> "An interface is a capability contract: it says what a class can do, has no state and a class can have many. An abstract class is a partial implementation: it shares fields, a constructor rule or a template method and a class can have only one in C#. I prefer the interface because it couples less, and I choose an abstract class only when subclasses truly share state or an algorithm. In Python I would use a `Protocol` when I only care about the shape, and an `ABC` when I want a missing method to fail at creation."

## One-page cheat sheet

```text
INTERFACE   can-do contract     many per class    no state (C# 8: default methods)
ABSTRACT    is-a foundation     one base class    fields, ctor, template method
Python      ABC (nominal) | Protocol (structural) | duck typing
Choose      capability across unrelated types -> interface
            shared state / ctor / algorithm skeleton -> abstract class
Can't `new` an abstract class; CAN have a ctor (subclasses call it)
Interface evolution: adding a member breaks implementers (use default method)
```

---

## Check yourself

> [!check]
> - I can state the difference between a capability contract and a partial implementation
> - I can choose between them with a rule you can say in one sentence
> - I can show that a Python `ABC` with a missing method cannot be created
> - I can explain `Protocol` as a check by shape, not by inheritance
> - I can mention C# default interface methods without turning the answer into trivia

> [!cheatsheet] Abstract Class vs Interface — Master Cheat Sheet
> ### 1. Core Distinction
> - **Interface / `Protocol`:** A *can-do* capability contract across unrelated types; no instance state, no constructor, multiple per class.
> - **Abstract Class / `ABC`:** An *is-a* foundation for a family sharing state, constructor invariants, or a Template Method skeleton; single base in C#.
> - **Python Subtyping:** `ABC` checks inheritance nominally; `typing.Protocol` checks shape structurally (static duck typing).
>
> ### 2. Design Decision Checklist
> - [ ] Default to an interface / `Protocol` for capabilities (`Notifier`, `Comparable`, `IRepository`)
> - [ ] Use an abstract class only when subclasses share fields, constructor rules, or a template algorithm
> - [ ] Know that abstract classes cannot be instantiated directly, but *can* have constructors called by subclasses
> - [ ] Mention C# 8+ Default Interface Methods (DIMs) as an interface-evolution tool, not a replacement for state-sharing abstract classes

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Abstract Class vs Interface Quiz](/practice/quiz/lld-oop-03-abstract-class-vs-interface/).

<details>
<summary><strong>1. When should you choose an interface over an abstract class?</strong></summary>

Default to an interface when defining a capability ("can-do") across unrelated classes that do not share state or a constructor invariant.
</details>

<details>
<summary><strong>2. When is an abstract class the better choice?</strong></summary>

When subclasses share a true <em>is-a</em> identity along with common instance fields, constructor validation, or a Template Method algorithm skeleton.
</details>

<details>
<summary><strong>3. Can an abstract class have a constructor if you cannot instantiate it directly with <code>new</code>?</strong></summary>

Yes. Its constructor initializes shared fields and enforces invariants when called by concrete subclasses via <code>super().__init__()</code> or <code>: base(...)</code>.
</details>

<details>
<summary><strong>4. What happens in Python if a subclass of <code>abc.ABC</code> forgets to implement an <code>@abstractmethod</code>?</strong></summary>

Python raises a <code>TypeError</code> at instantiation time when you try to construct the incomplete subclass.
</details>

<details>
<summary><strong>5. How does Python <code>typing.Protocol</code> differ from <code>abc.ABC</code>?</strong></summary>

<code>Protocol</code> uses structural subtyping (checked by shape/methods without inheriting from it), whereas <code>ABC</code> uses nominal subtyping (explicit inheritance).
</details>

<details>
<summary><strong>6. Why did C# 8 introduce Default Interface Methods (DIMs), and what is their trap?</strong></summary>

DIMs let library authors add a new method to an existing interface with a default body so existing implementers do not break; however, interfaces still lack instance fields and can introduce diamond-like ambiguity.
</details>

---

## Summary

- **Prefer interfaces** (`interface` / `typing.Protocol`) for *can-do* capabilities and decoupled contracts across unrelated types.
- **Reach for an abstract class** (`abstract class` / `abc.ABC`) only when subclasses truly share state, constructor invariants, or a Template Method skeleton.
- Python's `ABC` enforces nominal inheritance at instantiation, while `Protocol` enables structural subtyping without coupling.
- C# 8+ Default Interface Methods help evolve published interfaces without breaking implementers, but do not turn interfaces into stateful base classes.

## Go deeper on the site

- [24.2 · Classes, Objects, Constructors and Object Lifetime](../02-classes-objects-constructors-and-lifetime/README.md): the previous lecture
- [24.4 · Overloading, Overriding and Polymorphism](../04-overloading-overriding-and-polymorphism/README.md): the next lecture
- [Track 24 overview](../README.md)

## Further reading

- [Microsoft Learn: Abstract and Sealed Classes and Class Members](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/abstract-and-sealed-classes-and-class-members)
- [Microsoft Learn: Interfaces - Define behavior for multiple types](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/interfaces)
- [Microsoft Learn: Default Interface Methods](https://learn.microsoft.com/en-us/dotnet/csharp/advanced-topics/interface-cycle/default-interface-methods-versions)
- [Python 3 Documentation: abc — Abstract Base Classes](https://docs.python.org/3/library/abc.html)
- [PEP 544: Protocols: Structural subtyping (static duck typing)](https://peps.python.org/pep-0544/)


## Next

**[24.4 · Overloading, Overriding and Polymorphism](../04-overloading-overriding-and-polymorphism/README.md)**: how overloading and overriding differ and what polymorphism really dispatches on.
