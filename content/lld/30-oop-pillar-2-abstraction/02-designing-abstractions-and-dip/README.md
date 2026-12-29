> **Track:** [30 · OOP Pillar 2: Abstraction](../README.md) · **Part 2 of 4**

# 30.2 · Designing Abstractions & Dependency Inversion

<!-- hero: lld -->
**Low-Level Design · Lecture 30.2 · 30 minutes** · Prerequisites: [30.1 · Contracts, Side-by-Side Code & Visual Diagrams](../01-contracts-and-visual-diagrams/README.md).

> [!sixty]
> 1. **Dependency inversion**: high-level code depends on an abstraction it owns, and details implement it.
> 2. The service says "I need something that can `send`", not "I need SMTP".
> 3. Inject the implementation from outside, so a fake can replace it in tests.
> 4. Design the abstraction from the **caller's needs**, not from one vendor's API.
> 5. Do not abstract until there is a second implementation or a test that needs a fake.

> [!TIP]
> **Study pack** · [Abstraction · shared guide · PDF](/notes/lld-study-pack/oop-02-abstraction.pdf)

## Roadmap

Knowing what a contract is does not tell you how to design a good one. This lecture gives five habits for a small, stable contract in the caller's language, shows how an abstraction leaks, explains the Dependency Inversion Principle with a fake for tests, and says when not to abstract at all.

After this lecture you will be able to:

- name five habits of a good abstraction
- spot a leaky abstraction and fix it
- explain dependency inversion and draw the before and after
- inject an implementation so a fake can replace it in a test
- say when an interface is premature

> [!key] **The high-level code owns the contract; the details plug into it.** Design the abstraction from the caller's needs, not from one vendor's API.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Take a class of yours that creates its own `EmailSender` inside. Change it to receive a `Channel` through the constructor, and write a fake that records what it was sent.

## A puzzle: one service, three notifiers

An order service receives a notifier. It is wired with email, then SMS, then a fake. What happens each time?

```python
class Notifier:                            # the abstraction owned by the high-level code
    def send(self, to, text):
        raise NotImplementedError


class EmailNotifier(Notifier):
    def send(self, to, text):
        return f"email to {to}: {text}"


class SmsNotifier(Notifier):
    def send(self, to, text):
        return f"sms to {to}: {text}"


class OrderService:                        # depends on the abstraction, not a vendor
    def __init__(self, notifier):
        self.notifier = notifier

    def place(self, user):
        return self.notifier.send(user, "order placed")


print(OrderService(EmailNotifier()).place("ann"))
print(OrderService(SmsNotifier()).place("ann"))


class FakeNotifier(Notifier):
    def __init__(self):
        self.sent = []

    def send(self, to, text):
        self.sent.append((to, text))


fake = FakeNotifier()
OrderService(fake).place("bob")
print(fake.sent)
```

<details>
<summary>Answer</summary>

```text
email to ann: order placed
sms to ann: order placed
[('bob', 'order placed')]
```

The same `OrderService` code produces an email message, then an SMS message, then records the call in the fake (`[('bob', 'order placed')]`). The service never names a vendor class and never changes. The abstraction (`Notifier.send`) is owned by the service side, and each implementation adapts to it.

</details>

## 6. Designing a good abstraction

### 6.1 Five habits

1. **Keep it small.** Fewer methods mean fewer ways to break and fewer things for implementers to write.
2. **Keep it stable.** The contract is the part that many callers depend on. Changing it costs everyone.
3. **Name by "what", not "how".** `store.save(key, data)` beats `store.write_to_disk(path, bytes)`.
4. **Talk in the caller's language.** Take and return domain values, not SMTP settings or SQL strings.
5. **Write down the promises.** Say what a method does when input is bad or the resource is missing. Implementers must all behave the same way.

### 6.2 Leaky abstractions

An abstraction **leaks** when callers must know the hidden detail to use it correctly.

````carousel
```python
from abc import ABC, abstractmethod


# LEAKY: the contract exposes how email works
class LeakyChannel(ABC):
    @abstractmethod
    def send(self, smtp_host: str, port: int, use_tls: bool, to: str, text: str): ...


# CLEAN: configuration lives inside the implementation
class Channel(ABC):
    @abstractmethod
    def send(self, to: str, text: str) -> None: ...


class EmailChannel(Channel):
    def __init__(self, smtp_host: str, port: int = 587, use_tls: bool = True) -> None:
        self.smtp_host, self.port, self.use_tls = smtp_host, port, use_tls

    def send(self, to: str, text: str) -> None:
        print(f"email via {self.smtp_host}:{self.port} to {to}: {text}")


class SmsChannel(Channel):
    def send(self, to: str, text: str) -> None:
        print(f"sms to {to}: {text}")


for channel in [EmailChannel("mail.example.com"), SmsChannel()]:
    channel.send("ana", "Your order shipped")
```
<!-- slide -->
```csharp
using System;

// LEAKY: the contract exposes how email works
public interface ILeakyChannel
{
    void Send(string smtpHost, int port, bool useTls, string to, string text);
}

// CLEAN: configuration lives inside the implementation
public interface IChannel
{
    void Send(string to, string text);
}

public class EmailChannel : IChannel
{
    private readonly string _host;
    private readonly int _port;

    public EmailChannel(string host, int port = 587) { _host = host; _port = port; }

    public void Send(string to, string text) =>
        Console.WriteLine($"email via {_host}:{_port} to {to}: {text}");
}

public class SmsChannel : IChannel
{
    public void Send(string to, string text) =>
        Console.WriteLine($"sms to {to}: {text}");
}

public class Program
{
    public static void Main()
    {
        IChannel[] channels = { new EmailChannel("mail.example.com"), new SmsChannel() };
        foreach (var channel in channels) channel.Send("ana", "Your order shipped");
    }
}
```
````

**Expected output (both languages):**

```text
email via mail.example.com:587 to ana: Your order shipped
sms to ana: Your order shipped
```

The leaky version cannot even be implemented by `SmsChannel`: SMS has no SMTP host. A contract that only fits one implementation is not an abstraction. It is that one class wearing a costume.

Other signs of a leak: methods that must be called in a secret order, exceptions that only one implementation throws, `isinstance` checks in the caller, and comments like "only works for the database version".

### 6.3 Interface Segregation: small contracts

The **Interface Segregation Principle** (the "I" in SOLID) says: **no class should be forced to depend on methods it does not use**. Prefer several small contracts over one fat contract.

````carousel
```python
from typing import Protocol


class Reader(Protocol):
    def read(self) -> str: ...


class Writer(Protocol):
    def write(self, text: str) -> None: ...


class Clock:  # can only be read
    def read(self) -> str:
        return "12:00"


class Notebook:  # can do both
    def __init__(self) -> None:
        self.text = ""

    def read(self) -> str:
        return self.text

    def write(self, text: str) -> None:
        self.text += text


def copy(source: Reader, target: Writer) -> None:
    target.write(source.read())


book = Notebook()
copy(Clock(), book)
print(book.read())
```
<!-- slide -->
```csharp
using System;

public interface IReader { string Read(); }
public interface IWriter { void Write(string text); }

public class Clock : IReader { public string Read() => "12:00"; }

public class Notebook : IReader, IWriter
{
    private string _text = "";
    public string Read() => _text;
    public void Write(string text) { _text += text; }
}

public class Program
{
    public static void Copy(IReader source, IWriter target) => target.Write(source.Read());
    public static void Main()
    {
        var book = new Notebook();
        Copy(new Clock(), book);
        Console.WriteLine(book.Read());
    }
}
```
````

**Expected output (both languages):** `12:00`

One fat `IReaderWriter` would force `Clock` to implement `Write` and throw "not supported". Small contracts keep every implementer honest.

### 6.4 Program to an interface

"Program to an interface, not an implementation" means: **declare your variables, parameters and fields with the abstract type**, and create the concrete object in only one place (often at the program start).

- Good: `def archive(store: BlobStore)` and `void Archive(IBlobStore store)`.
- Weak: `def archive(store: FileStore)`.

The first works with any store, today and tomorrow. The second welds your function to one.

---

## 7. Dependency inversion in one page

The **Dependency Inversion Principle** (the "D" in SOLID, by Robert C. Martin) has two parts:

1. High-level code should not depend on low-level code. **Both should depend on abstractions.**
2. Abstractions should not depend on details. **Details should depend on abstractions.**

"High-level" means your business rule (send a welcome message). "Low-level" means a tool (SMTP, a database, a file). Without the abstraction, your rule is chained to one tool. With it, the arrow flips: the tool plugs into a socket your rule defined.

**Before: rule depends on the tool**

```mermaid
flowchart LR
  N1["Notifier"] --> E1["EmailSender<br/>(SMTP)"]
```

**After: both depend on the contract**

```mermaid
flowchart TD
  N2["Notifier"] --> C["Channel<br/>(abstraction)"]
  E2["EmailChannel"] -.->|implements| C
  F["FakeChannel<br/>(tests)"] -.->|implements| C
```

### 7.1 Before and after, with a fake for tests

````carousel
```python
from abc import ABC, abstractmethod


# ---------- BEFORE: Notifier builds and depends on EmailSender ----------
class EmailSender:
    def send_email(self, to: str, text: str) -> None:
        print(f"SMTP -> {to}: {text}")


class NotifierBefore:
    def __init__(self) -> None:
        self.sender = EmailSender()  # hard-wired; a test would send real email

    def welcome(self, user: str) -> None:
        self.sender.send_email(user, "Welcome!")


# ---------- AFTER: Notifier depends on a Channel contract ----------
class Channel(ABC):
    @abstractmethod
    def send(self, to: str, text: str) -> None: ...


class EmailChannel(Channel):
    def send(self, to: str, text: str) -> None:
        print(f"SMTP -> {to}: {text}")


class FakeChannel(Channel):  # for tests: records, sends nothing
    def __init__(self) -> None:
        self.sent: list[tuple[str, str]] = []

    def send(self, to: str, text: str) -> None:
        self.sent.append((to, text))


class Notifier:
    def __init__(self, channel: Channel) -> None:  # injected from outside
        self.channel = channel

    def welcome(self, user: str) -> None:
        self.channel.send(user, "Welcome!")


NotifierBefore().welcome("ana@x.com")      # works, but untestable without SMTP
Notifier(EmailChannel()).welcome("bo@x.com")

fake = FakeChannel()                        # the test
Notifier(fake).welcome("cy@x.com")
assert fake.sent == [("cy@x.com", "Welcome!")]
print("test passed:", fake.sent)
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;

// ---------- BEFORE ----------
public class EmailSender
{
    public void SendEmail(string to, string text) => Console.WriteLine($"SMTP -> {to}: {text}");
}

public class NotifierBefore
{
    private readonly EmailSender _sender = new EmailSender();   // hard-wired
    public void Welcome(string user) => _sender.SendEmail(user, "Welcome!");
}

// ---------- AFTER ----------
public interface IChannel
{
    void Send(string to, string text);
}

public class EmailChannel : IChannel
{
    public void Send(string to, string text) => Console.WriteLine($"SMTP -> {to}: {text}");
}

public class FakeChannel : IChannel   // for tests: records, sends nothing
{
    public List<(string To, string Text)> Sent { get; } = new();
    public void Send(string to, string text) => Sent.Add((to, text));
}

public class Notifier
{
    private readonly IChannel _channel;
    public Notifier(IChannel channel) { _channel = channel; }   // injected
    public void Welcome(string user) => _channel.Send(user, "Welcome!");
}

public class Program
{
    public static void Main()
    {
        new NotifierBefore().Welcome("ana@x.com");
        new Notifier(new EmailChannel()).Welcome("bo@x.com");

        var fake = new FakeChannel();
        new Notifier(fake).Welcome("cy@x.com");
        Console.WriteLine(fake.Sent.Count == 1 && fake.Sent[0] == ("cy@x.com", "Welcome!")
            ? "test passed: [(cy@x.com, Welcome!)]"
            : "test FAILED");
    }
}
```
````

**Expected output (Python):**

```text
SMTP -> ana@x.com: Welcome!
SMTP -> bo@x.com: Welcome!
test passed: [('cy@x.com', 'Welcome!')]
```

**Expected output (C#):**

```text
SMTP -> ana@x.com: Welcome!
SMTP -> bo@x.com: Welcome!
test passed: [(cy@x.com, Welcome!)]
```

What improved:

- **Testing.** The `Notifier` test needs no network, no SMTP server, no mail in someone's inbox.
- **Change.** Adding `SmsChannel` means adding one class. `Notifier` does not change.
- **Where the tool is chosen.** One place, at the edge of the program, instead of inside every class.

Dependency *inversion* is the principle. Dependency *injection* (passing the channel in through the constructor) is the technique that makes it easy. They are related, but they are not the same thing.

---

## 8. When NOT to abstract

Abstraction costs something: an extra file, an extra jump when reading, an extra name to learn. Pay that cost only when it buys something.

| Smell | What it looks like | What to do |
| :--- | :--- | :--- |
| **Premature abstraction** | `IUserService` with exactly one class `UserService`, and no tests that fake it | Delete the interface. Add it the day a second implementation or a fake is needed |
| **Speculative generality** | "We might add PayPal one day", so you build a plugin system for one provider | Build for today. Refactor when the second case arrives (it is cheap if the code is clean) |
| **Wrong abstraction** | Two classes look alike, so you force a shared base, then keep adding flags and `if` branches to it | Duplicate the code, wait for a third case, then abstract what is truly common |
| **Abstraction for its own sake** | Every class has an interface, a factory and a manager | Ask: "What breaks if I delete this layer?" If nothing, delete it |

A useful rule: **wait for the second real case**. One example tells you nothing about what varies. Two or three examples show you where the seams are. Many experienced engineers repeat this as "duplication is cheaper than the wrong abstraction".


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Dependency Inversion: A Reminder Service Tested With Fakes](/practice/code/dip-reminder-service/):** a service that receives a clock and a channel, retries three times and never touches the real time.
- **[Abstraction: Hide a Leaky Mail API Behind a Clean Channel](/practice/code/abs-adapter-clean-channel/):** an adapter whose `send(to, text)` carries no configuration and speaks in domain errors.
- **[Abstraction: Wrappers That Keep the Same Contract](/practice/code/abs-composed-channels/):** a retrying channel and a fan-out channel that can wrap each other.

More practice on the same ideas:

- **[SOLID DIP: Injected Notifier Port](/practice/code/python-solid-dip-notification-port/):** depend on an injected port.
- **[Order Processor with Injected Parts](/practice/code/order-processor-di/):** inject collaborators.
- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** dispatch through an abstraction.
- **[Billing Service: Injected Gateway, Retries, Idempotency Key](/practice/code/constructor-injection-billing/):** inject a gateway.

For more practice, take the full quiz set [OOP pillar 2: designing abstractions and dependency inversion](/practice/quiz/oop-abstraction-designing-dip/) (16 questions).

## What you'd say in two minutes

> "Dependency inversion means the business rule depends on an abstraction that it owns, and the details, like SMTP or a database, implement that abstraction. So the order service says "I need something that can send", not "I need SMTP". I inject the implementation through the constructor, so a test can pass a fake that records calls. I design the contract from the caller's needs, keep it small, and I do not abstract until there is a second implementation or a test that needs a fake, because an interface with one class behind it is just extra files."

## One-page cheat sheet

```text
Good contract   small, stable, named by WHAT not HOW, in the caller's language, promises written down
Leaky           the caller must know SMTP host / SQL / HTTP codes to use it correctly
DIP             high-level and low-level code both depend on an abstraction the HIGH level owns
Inversion       is the principle; injection (constructor parameter) is the technique
Fake            a test double that records calls; possible only because the contract is small
Before          Notifier -> EmailSender (SMTP)
After           Notifier -> Channel <- EmailChannel, FakeChannel
Not yet         one implementation and no fake = delete the interface; wait for the second case
Smells          premature abstraction, speculative generality, wrong abstraction
```

## Quiz

1. **What does the Dependency Inversion Principle (DIP) actually invert?**
   <details><summary>Show Answer</summary>It inverts the source-code dependency arrow: instead of high-level policy depending on low-level details (`Notifier -> EmailSender`), both depend on an abstraction owned by the high-level policy (`Notifier -> Channel <- EmailChannel`).</details>
2. **How do Dependency Inversion and Dependency Injection differ?**
   <details><summary>Show Answer</summary>**Dependency Inversion** is the design principle (depend on abstractions); **Dependency Injection** is the technique of passing the concrete or fake implementation in from outside (e.g. via the constructor).</details>
3. **Why should you design an abstraction from the caller's needs rather than a vendor's SDK?**
   <details><summary>Show Answer</summary>Vendor-shaped contracts leak transport details (SMTP hosts, HTTP codes, SQL) into callers and break when you swap providers.</details>
4. **What makes an abstraction "leaky"?**
   <details><summary>Show Answer</summary>When callers must know implementation details—such as file paths, SQL errors, or HTTP status codes—to use the contract correctly.</details>
5. **When is it wrong to add an interface or abstraction?**
   <details><summary>Show Answer</summary>When there is only **one** implementation and no test fake or second variant needed; wait for the second real case before adding indirection.</details>
6. **How does DIP make unit testing fast and deterministic?**
   <details><summary>Show Answer</summary>Because the contract is small and injected, tests can pass an in-memory **fake** that records calls instead of hitting real networks or databases.</details>

For more practice, take the full quiz set [LLD: Designing Abstractions & Dependency Inversion](/practice/quiz/lld-core-30-02-abstractions-dip/) (16 questions).

> [!cheatsheet] Designing Abstractions & DIP — Master Cheat Sheet
> ### 1. Dependency Inversion & Injection
> - **DIP:** High-level policy owns the abstraction; low-level details implement it (`Notifier -> Channel <- EmailChannel`).
> - **DI (Technique):** Pass collaborators in via constructor/parameters—no `new EmailSender()` hardcoded inside `Notifier`.
> - **Test Fakes:** Small, caller-owned contracts make in-memory fakes trivial to inject.
>
> ### 2. Good vs. Leaky Contracts
> - **Caller Language:** Name operations by *what* the caller wants (`send(user, text)`), not *how* (`post_sendgrid_json`).
> - **No Leaks:** Do not expose SMTP hosts, SQL errors, or HTTP status codes in the contract.
> - **Rule of Two:** Wait for a second real implementation or a test seam before introducing an interface.
>
> ### 3. Design Checklist
> - [ ] Define the contract in the high-level module using the caller's domain terms
> - [ ] Inject dependencies through `__init__` / constructor parameters
> - [ ] Translate vendor-specific exceptions into domain errors at the adapter boundary
> - [ ] Delete speculative interfaces that only have one concrete class and no test fake

## Check yourself

> [!check]
> - I can name five habits of a good abstraction
> - I can spot a leaky abstraction and fix it
> - I can explain dependency inversion and draw the before and after
> - I can inject an implementation so a fake can replace it in a test
> - I can say when an interface is premature

## Go deeper on the site

- [30.1 · Contracts, Side-by-Side Code & Visual Diagrams](../01-contracts-and-visual-diagrams/README.md): the previous lecture
- [30.3 · Worked Storage Abstraction & Anti-Patterns](../03-worked-storage-abstraction/README.md): the next lecture
- [Track 30 overview](../README.md)

## Further reading

- [Martin Fowler: Dependency Injection (the pattern)](https://martinfowler.com/articles/injection.html)
- [Joel Spolsky: The Law of Leaky Abstractions](https://www.joelonsoftware.com/2002/11/11/the-law-of-leaky-abstractions/)
- [Python docs: `unittest.mock` and test doubles](https://docs.python.org/3/library/unittest.mock.html)
- [Microsoft Learn: Dependency injection in .NET](https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection)

## Summary

- **Invert the dependency:** High-level code owns the abstraction (`Channel`) and low-level adapters (`EmailChannel`, `FakeChannel`) plug into it.
- **Inject from outside:** Pass dependencies into constructors so production code and fast in-memory test fakes share the exact same seam.
- **Design from caller needs:** Keep contracts small, stable, and free of vendor leaks like SMTP hosts, SQL, or HTTP status codes.
- **Avoid premature abstraction:** Wait until you have a second real implementation or a testing need before adding an interface.

## Next

**[30.3 · Worked Storage Abstraction & Anti-Patterns](../03-worked-storage-abstraction/README.md)**: a worked storage abstraction with a template method and a fake, and the anti-patterns.
