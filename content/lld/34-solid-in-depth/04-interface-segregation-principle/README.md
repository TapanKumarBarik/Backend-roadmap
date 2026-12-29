> **Track:** [34 · SOLID in Depth](../README.md) · **Part 4 of 6**

# 34.4 · Interface Segregation Principle (ISP)

<!-- hero: lld -->
**Low-Level Design · Lecture 34.4 · 25 minutes** · Prerequisites: [03 · Liskov Substitution Principle](../03-liskov-substitution-principle/README.md) and [30 · OOP Pillar 2: Abstraction](../../30-oop-pillar-2-abstraction/README.md).

> [!sixty]
> 1. **ISP**: no class should be forced to depend on methods it does not use.
> 2. A fat interface (`print`, `scan`, `fax`) forces a simple printer to implement empty or failing methods.
> 3. Split into small roles (`Printer`, `Scanner`); callers ask only for the role they need.
> 4. In Python, small Protocols make this cheap.
> 5. A caller should type its argument as the smallest role it uses.

## Roadmap

A class that has to write `raise NotImplementedError` for half of an interface is telling you the interface is too big. ISP says no client should depend on methods it does not use. This lecture shows how to cut a fat interface by what callers need, and how small is small enough.

After this lecture you will be able to:

- recognise a fat interface by the methods that are stubbed
- cut an interface into roles shaped by its callers
- show how a fat interface hurts the callers too
- decide how small an interface should be
- compose roles on one class that does several jobs

> [!key] **Shape interfaces by what callers need, not by what one class has.** If an implementer stubs a method, the interface asks too much.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Read the puzzle at the top and predict its output before you open the answer.

> [!TIP]
> **PDF Study Pack (Python Edition):** Download [Interface Segregation Principle (Python PDF)](/notes/lld-study-pack/solid-04-interface-segregation-principle.pdf) or get the [Complete Study Guide](/notes/lld-study-pack/solid-complete-guide.pdf).


## A puzzle: a printer forced to scan

An old printer inherits a fat machine class and must implement `scan`. A small printer implements only the printer role. What happens when each is used?

```python
class FatMachine:
    def print(self, doc): ...
    def scan(self, doc): ...
    def fax(self, doc): ...


class OldPrinter(FatMachine):
    def print(self, doc):
        return f"printed {doc}"

    def scan(self, doc):
        raise NotImplementedError("no scanner")

    def fax(self, doc):
        raise NotImplementedError("no fax")


try:
    OldPrinter().scan("x")
except NotImplementedError as e:
    print("forced to implement:", e)

from typing import Protocol


class Printer(Protocol):
    def print(self, doc): ...


class Scanner(Protocol):
    def scan(self, doc): ...


class SmallPrinter:
    def print(self, doc):
        return f"printed {doc}"


def print_job(p: Printer, doc):
    return p.print(doc)


print(print_job(SmallPrinter(), "x"))
print(hasattr(SmallPrinter(), "scan"))
```

<details>
<summary>Answer</summary>

```text
forced to implement: no scanner
printed x
False
```

The old printer is forced to carry methods it cannot support, so `scan` raises `forced to implement: no scanner`. The small printer works with `print_job(p, doc)` (`printed x`) and has no `scan` at all (`False`). The caller depends on the one role it uses.

</details>

---

---

## 1. Lesson map

| Step | What you do | Section |
| :--- | :--- | :--- |
| 1 | See a fat interface and its empty methods | 2 |
| 2 | Learn why the callers suffer too | 3 |
| 3 | Split it, in Python, C#, Go, and TypeScript | 4 |
| 4 | Learn how small is small enough | 5 |
| 5 | Drills | 6 |
| 6 | Interview answers | 7 |

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

In naive code, a single fat `Machine` interface declares `print_doc()`, `scan()`, and `fax()`. When `BasicPrinter` implements `Machine`, it is forced to stub `scan()` and `fax()` with `raise NotImplementedError`. Any caller holding `Machine` can crash at runtime, and a signature change to `fax()` forces print-only clients to recompile, retest, and redeploy even though they never fax.

### Real-World Analogy

Imagine handing a **30-function Swiss Army knife** to someone who only asked for a **screwdriver**, or forcing a **pocket flashlight** to include a fake, glued-shut bottle opener just to qualify as a "Tool". Callers should only depend on the exact capability they use, and devices should only promise what they actually do.

### Visual Problem -> Solution Diagram

**Before: Fat Interface Forces Lies**

```mermaid
flowchart LR
  PC1["Print Client"] --> FAT["Machine (print, scan, fax)"]
  BP1["BasicPrinter (scan throws!)"] --> FAT
```

**After: Role Interfaces**

```mermaid
flowchart LR
  PC2["Print Client"] --> IP["Printer (print_doc)"]
  SC2["Scan Client"] --> IS["Scanner (scan)"]
  BP2["BasicPrinter"] --> IP
  AIO["OfficeAllInOne"] --> IP
  AIO --> IS
```

### Where It Is Used (Production & LLD Interviews)

| Ecosystem / Context | Concrete Application of ISP |
| :--- | :--- |
| **.NET** | `IReadOnlyList<T>` vs `IList<T>`, `IEnumerable<T>` vs `ICollection<T>`, `IDisposable` |
| **Python** | Small `typing.Protocol` interfaces (`SupportsRead`, `SupportsWrite`), `collections.abc` granular ABCs |
| **Go** | Idiomatic 1-method interfaces (`io.Reader`, `io.Writer`, `io.Closer`, `fmt.Stringer`) composed as `io.ReadCloser` |
| **TypeScript** | Narrow `Pick<T, K>` / role interfaces (`Readable`, `Writable`) for React props and service dependencies |
| **LLD Interviews** | **Smart Home Devices** (`Switchable`, `Dimmable`, `Thermostat`), **Repository Split** (`UserReader` vs `UserWriter`), **Parking Lot Display** (`TicketIssuer`, `GateController`) |

---

> [!TIP]
> **Hands-on Checkpoint (ISP Role Protocols):** Split a fat `Machine` interface into focused `Printer` and `Scanner` roles: [SOLID ISP: Segregated Printer & Scanner Roles](/practice/code/python-solid-isp-role-protocols/).

## 2. The smell: the printer that cannot scan

```python
from abc import ABC, abstractmethod


class Machine(ABC):
    @abstractmethod
    def print_doc(self, doc): ...
    @abstractmethod
    def scan(self): ...
    @abstractmethod
    def fax(self, doc): ...


class OfficeAllInOne(Machine):
    def print_doc(self, doc):
        return f"printed {doc}"

    def scan(self):
        return "scanned page"

    def fax(self, doc):
        return f"faxed {doc}"


class BasicPrinter(Machine):
    def print_doc(self, doc):
        return f"printed {doc}"

    def scan(self):
        raise NotImplementedError("this printer cannot scan")

    def fax(self, doc):
        raise NotImplementedError("this printer cannot fax")


try:
    BasicPrinter().scan()
except NotImplementedError as e:
    print("error:", e)
```

Output:

```text
error: this printer cannot scan
```

`BasicPrinter` is forced to carry two methods that lie. Any code holding a `Machine` can call `scan()` and crash. That also means `BasicPrinter` is not a safe substitute, so ISP problems often show up as [LSP](../03-liskov-substitution-principle/README.md) problems.

---

## 3. Why the callers suffer too

A client that only prints still depends on `Machine`. If the `fax` signature changes, that client must be rebuilt, retested and sometimes redeployed, although it never faxes. The wider the interface, the larger the **blast radius** of any change.

```mermaid
flowchart LR
  subgraph Fat["One fat interface"]
    M["Machine: print, scan, fax"]
  end
  A["Print client"] --> M
  B["Scan client"] --> M
  C["Fax client"] --> M
```

A change to `fax` reaches all three clients. With segregated interfaces, only the fax client is affected.

---

## 4. The fix in Python, C#, Go, and TypeScript

Split by **role**: what a particular client wants from the object.

````carousel
```python
from abc import ABC, abstractmethod


class Printer(ABC):
    @abstractmethod
    def print_doc(self, doc): ...


class Scanner(ABC):
    @abstractmethod
    def scan(self): ...


class FaxSender(ABC):
    @abstractmethod
    def fax(self, doc): ...


class BasicPrinter(Printer):
    def print_doc(self, doc):
        return f"printed {doc}"


class OfficeAllInOne(Printer, Scanner, FaxSender):
    def print_doc(self, doc):
        return f"printed {doc}"

    def scan(self):
        return "scanned page"

    def fax(self, doc):
        return f"faxed {doc}"


def print_report(device: Printer):
    return device.print_doc("report")


print(print_report(BasicPrinter()))
print(print_report(OfficeAllInOne()))
```
<!-- slide -->
```csharp
public interface IPrinter  { string Print(string doc); }
public interface IScanner  { string Scan(); }
public interface IFaxSender { string Fax(string doc); }

public class BasicPrinter : IPrinter
{
    public string Print(string doc) => $"printed {doc}";
}

public class OfficeAllInOne : IPrinter, IScanner, IFaxSender
{
    public string Print(string doc) => $"printed {doc}";
    public string Scan() => "scanned page";
    public string Fax(string doc) => $"faxed {doc}";
}
```
<!-- slide -->
```go
package main

type Printer interface {
	Print(doc string) string
}

type Scanner interface {
	Scan() string
}

type FaxSender interface {
	Fax(doc string) string
}

type BasicPrinter struct{}

func (BasicPrinter) Print(doc string) string { return "printed " + doc }

type OfficeAllInOne struct{}

func (OfficeAllInOne) Print(doc string) string { return "printed " + doc }
func (OfficeAllInOne) Scan() string            { return "scanned page" }
func (OfficeAllInOne) Fax(doc string) string   { return "faxed " + doc }

func PrintReport(device Printer) string {
	return device.Print("report")
}
```
<!-- slide -->
```typescript
export interface Printer {
  print(doc: string): string;
}

export interface Scanner {
  scan(): string;
}

export interface FaxSender {
  fax(doc: string): string;
}

export class BasicPrinter implements Printer {
  print(doc: string): string {
    return `printed ${doc}`;
  }
}

export class OfficeAllInOne implements Printer, Scanner, FaxSender {
  print(doc: string): string {
    return `printed ${doc}`;
  }
  scan(): string {
    return "scanned page";
  }
  fax(doc: string): string {
    return `faxed ${doc}`;
  }
}

export function printReport(device: Printer): string {
  return device.print("report");
}
```
````

Output:

```text
printed report
printed report
```

`print_report` asks only for a `Printer`, so it works with both devices. `BasicPrinter` has no dishonest methods. The all-in-one device implements all three roles by listing them.

> [!NOTE]
> Python also has `typing.Protocol`, a structural interface: any object with a `print_doc` method satisfies `Printer` without inheriting from it. It is the closest match to Go's small, implicit interfaces.

C# allows a class to implement many interfaces, which makes role interfaces cheap. A method parameter of type `IPrinter` accepts both classes.

A second real-world example is `IReadOnlyList<T>` versus `IList<T>`: a method that only reads should take the read-only one, so callers can pass an array, a list or any read-only view.

---

## 5. How small is small enough?

| Too big | About right | Too small |
| :--- | :--- | :--- |
| `IUserRepository` with 25 methods used by 12 different clients | `IUserReader` (find, list) and `IUserWriter` (add, update, delete) | One interface per method, with no meaning of its own |

A working rule: **group the methods that clients use together**. If every caller of `find` also calls `list`, they belong in the same interface. If some callers only read and others only write, they are two roles.

Look at your callers, not at the implementation. The implementation will often implement several interfaces, and that is fine.

---

## 6. Practice theory: three drills

### Drill 1: the repository

```python
class UserRepository(ABC):
    def find(self, user_id): ...
    def add(self, user): ...
    def delete(self, user_id): ...
    def reindex_all(self): ...
```

A `ProfilePage` only needs `find`.

**Question:** What would you change?

<details>
<summary>Answer</summary>

Define `UserReader` with `find` and have `ProfilePage` depend on it. The concrete repository can still implement `UserReader`, `UserWriter` and an admin-only `UserMaintenance` (for `reindex_all`). In tests, `ProfilePage` now needs a fake with one method, not four.

</details>

### Drill 2: spot the lie

```python
class Worker(ABC):
    def work(self): ...
    def eat(self): ...

class Robot(Worker):
    def work(self): return "welding"
    def eat(self): raise NotImplementedError
```

**Question:** What is the principle at stake, and the fix?

<details>
<summary>Answer</summary>

ISP (and LSP): `eat` does not apply to a robot. Split into `Workable` and `Eatable`. A `Human` implements both, a `Robot` only `Workable`, and the scheduler that needs workers takes `Workable`.

</details>

### Drill 3: do not overdo it

**Question:** A reviewer asks to split `Stack` with `push`, `pop` and `peek` into three interfaces. Is that a good application of ISP?

<details>
<summary>Answer</summary>

No. Callers use these methods together, and no client wants only `peek` from a stack. Splitting creates three meaningless interfaces. Split when different clients need different **subsets**, not just because a method count is high.

</details>

---

## 7. Interview corner

**"What is the Interface Segregation Principle?"**
Clients should not be forced to depend on methods they do not use. I make interfaces small and role-shaped, so a class implements only what it can honestly provide and a caller sees only what it needs.

**"How is it different from the Single Responsibility Principle?"**
SRP is about a class having one reason to change. ISP is about an **interface** being shaped by the needs of its clients. A class with one responsibility can still be forced to implement a fat interface.

**"How do you spot a violation?"**
Implementations with empty or throwing methods, and test fakes that stub many methods nobody calls.

**"Does ISP mean one method per interface?"**
No. I group methods that clients use together. Go's `io.Reader` has one method because that is the role. A `Stack` interface with push, pop and peek is one role.

---

## What you'd say in two minutes

> "Interface segregation means no client should be forced to depend on methods it does not use. If an implementing class writes `raise NotImplementedError` or an empty method, the interface is too big. I split it into small roles shaped by the callers, and one class can implement several roles. I stop splitting when the roles are one method each and nobody uses them separately."

## 8. Cheat sheet

| Idea | Remember |
| :--- | :--- |
| The rule | Clients depend only on the methods they use |
| The tool | Several role interfaces, implemented together by one class |
| The smell | `NotImplementedError`, empty methods, fakes with many stubs |
| The limit | Group methods that callers use together |
| Related | A fat interface often causes an LSP violation too |

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[ISP: Cut a Fat Interface by Who Uses Each Method](/practice/code/isp-segregate-by-usage/):** group methods used by exactly the same clients into roles.
- **[ISP: Printers, Scanners and an Office That Needs Neither Stub](/practice/code/isp-device-roles/):** two small roles instead of one fat interface.
- **[ISP: Hand a Client Only the Methods It Needs](/practice/code/isp-read-only-view/):** a view that exposes only the allowed methods.

More practice on the same ideas:

- **[SOLID ISP: Segregated Printer & Scanner Roles](/practice/code/python-solid-isp-role-protocols/):** split a fat interface.
- **[Abstract Payment Methods](/practice/code/oop-abstract-payment/):** a focused contract.
- **[Gateway Contract Check](/practice/code/gateway-contract-check/):** check a contract.
- **[SOLID DIP: Injected Notifier Port](/practice/code/python-solid-dip-notification-port/):** a one-method port.

For more practice, take the full quiz set [SOLID in depth: interface segregation](/practice/quiz/solid-in-depth-isp/) (16 questions).

---

---

## Check yourself

> [!check]
> - I can recognise a fat interface by the methods that are stubbed
> - I can cut an interface into roles shaped by its callers
> - I can show how a fat interface hurts the callers too
> - I can decide how small an interface should be
> - I can compose roles on one class that does several jobs

> [!cheatsheet] Interface Segregation Principle (ISP) — Master Cheat Sheet
> ### 1. Role Interfaces & Blast Radius
> - **Rule:** Clients should not be forced to depend on methods they do not use.
> - **Fat Interface Smell:** Implementers stubbing methods with `raise NotImplementedError`, empty bodies, or test fakes mocking unused methods.
> - **Blast Radius:** A change to `fax()` on a fat `Machine` interface forces print-only clients to recompile/retest.
>
> ### 2. Sizing & Language Idioms
> - **Right Granularity:** Group methods that callers use *together* (e.g., `UserReader` vs. `UserWriter`, `IReadOnlyList<T>` vs. `IList<T>`); avoid splitting cohesive types like `Stack` (`push`, `pop`, `peek`) into 1-method fragments unless callers use them separately.
> - **Composition:** One concrete class (`OfficeAllInOne`) can implement multiple small role interfaces (`Printer`, `Scanner`, `FaxSender`); Python `typing.Protocol` and Go interfaces make this structural.
>
> ### 3. Design & Interview Checklist
> - [ ] Shape interfaces from the **caller's** perspective, not the implementer's
> - [ ] Type function parameters with the narrowest role they actually call (`device: Printer`)
> - [ ] Watch how ISP prevents LSP violations (no dishonest `NotImplementedError` stubs)

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Interface Segregation Principle Quiz](/practice/quiz/lld-solid-04-isp/).

<details>
<summary><strong>1. How can you spot an ISP violation in an existing codebase?</strong></summary>

Look for implementations that stub out methods with <code>raise NotImplementedError</code> or empty bodies (like <code>BasicPrinter.scan()</code>), or unit-test fakes that have to stub several methods the caller never invokes.
</details>

<details>
<summary><strong>2. Why does a fat interface hurt callers that only use one method of it?</strong></summary>

Any change to an unused method on the fat interface (e.g., changing <code>fax()</code>'s signature) widens the blast radius, forcing print-only clients to rebuild, retest, and redeploy.
</details>

<details>
<summary><strong>3. How does a class like <code>OfficeAllInOne</code> work once <code>Machine</code> is split into <code>Printer</code>, <code>Scanner</code>, and <code>FaxSender</code>?</strong></summary>

It implements all three role interfaces at once, while <code>BasicPrinter</code> implements only <code>Printer</code> and callers like <code>print_report(device: Printer)</code> ask only for the role they need.
</details>

<details>
<summary><strong>4. How is ISP different from SRP?</strong></summary>

SRP is about keeping a <strong>class</strong> focused on one reason to change (one actor), whereas ISP is about keeping an <strong>interface</strong> focused on the specific subset of methods a client uses.
</details>

<details>
<summary><strong>5. Does ISP mean every interface must have only one method?</strong></summary>

No. Group methods that clients use together (like <code>push</code>, <code>pop</code>, and <code>peek</code> on a <code>Stack</code>). Split only when different clients need different subsets of methods.
</details>

<details>
<summary><strong>6. Why does Python's <code>typing.Protocol</code> make ISP especially ergonomic?</strong></summary>

<code>Protocol</code> uses structural subtyping (static duck typing), so any class that defines <code>print(self, doc)</code> satisfies <code>Printer</code> without needing explicit inheritance.
</details>

---

## Summary

- **Caller-shaped roles:** split fat interfaces into focused role interfaces (`Printer`, `Scanner`, `UserReader`) so clients depend only on methods they call.
- **No dishonest stubs:** eliminating unused methods from an implementer's contract prevents runtime `NotImplementedError` crashes and related LSP violations.
- **Smaller blast radius & easier fakes:** narrow interfaces isolate callers from unrelated signature changes and keep test doubles minimal.
- **Group by usage, not method count:** keep methods used together in one role and let multi-capability classes implement multiple interfaces.

## Go deeper on the site

- [34.3 · Liskov Substitution Principle (LSP)](../03-liskov-substitution-principle/README.md): the previous lecture
- [34.5 · Dependency Inversion Principle (DIP)](../05-dependency-inversion-principle/README.md): the next lecture
- [Quiz: ISP, interface segregation](/practice/quiz/solid-in-depth-isp/)
- [Track 34 overview](../README.md)

## Further reading

- Robert C. Martin, *Clean Architecture* (2017), chapter 10, "ISP: The Interface Segregation Principle".
- Python documentation, [`typing.Protocol`](https://docs.python.org/3/library/typing.html#typing.Protocol).

## Next

**[34.5 · Dependency Inversion Principle (DIP)](../05-dependency-inversion-principle/README.md)**: depending on an interface you own.
