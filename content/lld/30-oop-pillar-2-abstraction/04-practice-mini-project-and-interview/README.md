> **Track:** [30 · OOP Pillar 2: Abstraction](../README.md) · **Part 4 of 4**

# 30.4 · Practice, Pluggable Exporter & Interview Q&A

<!-- hero: lld -->
**Low-Level Design · Lecture 30.4 · 40 minutes** · Prerequisites: [30.3 · Worked Storage Abstraction & Anti-Patterns](../03-worked-storage-abstraction/README.md).

> [!sixty]
> 1. A registry maps a format name to an exporter; one `export(rows, fmt)` function uses it.
> 2. Adding a format is adding a function and registering it, with no edit to `export`.
> 3. Unknown formats must raise a clear error, not return `None`.
> 4. A decorator can register exporters when the module loads.
> 5. In the interview: contract, registry, error handling, test per exporter.

> [!TIP]
> **Study pack** · [Abstraction · shared guide · PDF](/notes/lld-study-pack/oop-02-abstraction.pdf)

## Roadmap

This lecture is the practice session for the whole pillar: six exercises, a pluggable exporter mini project built on a template method, a registry that adds formats without editing the caller, and the interview questions with model answers.

After this lecture you will be able to:

- build a pluggable exporter whose formats differ in only a few small steps
- register formats by name and give a clear error for an unknown one
- spot a leaky or too-wide contract in a review
- answer the standard abstraction interview questions in plain words

> [!key] **To add a format you write one new class and register it; the caller does not change.** If you had to edit the caller, the abstraction leaked.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Add a fourth format (say, TSV) to the exporter in the mini project and count how many existing lines you had to change. The answer should be zero.

## A puzzle: two exporters and a missing format

Two exporters register themselves with a decorator. The same rows are exported as CSV and JSON, and then as XML. What do you see?

```python
import json

EXPORTERS = {}


def exporter(name):
    def register(fn):
        EXPORTERS[name] = fn
        return fn
    return register


@exporter("csv")
def to_csv(rows):
    return "\n".join(",".join(str(v) for v in r.values()) for r in rows)


@exporter("json")
def to_json(rows):
    return json.dumps(rows)


def export(rows, fmt):
    try:
        return EXPORTERS[fmt](rows)
    except KeyError:
        raise ValueError(f"unknown format {fmt!r}") from None


rows = [{"a": 1, "b": 2}, {"a": 3, "b": 4}]
print(export(rows, "csv"))
print(export(rows, "json"))
try:
    export(rows, "xml")
except ValueError as e:
    print(e)
print(sorted(EXPORTERS))
```

<details>
<summary>Answer</summary>

```text
1,2
3,4
[{"a": 1, "b": 2}, {"a": 3, "b": 4}]
unknown format 'xml'
['csv', 'json']
```

Both registered functions turn the same rows into different text (`1,2` / `3,4` and a JSON array), found by name in the `EXPORTERS` registry. XML was never registered, so the lookup fails and `export` raises a clear `unknown format 'xml'` error (using `from None` to hide the internal KeyError). The registry holds exactly `csv` and `json`.

</details>

## 14. Practice

Try each one before you open the answer. Then do the hands-on problems:

- [Abstract Payment Methods](/practice/code/oop-abstract-payment/): write an abstract `PaymentMethod` and three subclasses.
- [Abstract Class With Shared Code](/practice/code/oop-abstract-report/): write the template method from section 4.3.
- [UML: Interface and Realization](/practice/code/uml-realization-printable/): draw and code a realization.
- [Shipping Strategies](/practice/code/lld-shipping-strategies/): swap behaviour behind one contract.
- Interview sets: [Inheritance, Abstraction and Polymorphism](/practice/interview/oop-inheritance-and-polymorphism/) and [OOP four pillars questions](/practice/interview/oop-four-pillars/).

### Exercise 1: Abstraction or encapsulation?

For each sentence, say which pillar it mainly describes.

1. "A `Wallet` refuses to let `_balance` go below zero."
2. "Callers use `Logger.log(msg)` and never learn whether it writes to a file or the cloud."
3. "The `radius` field is private and only changes through `resize()`."
4. "Our code works with any class that has a `save()` method."

<details>
<summary>Answer</summary>

1. **Encapsulation** (guarding data with a rule).
2. **Abstraction** (a contract that hides the how).
3. **Encapsulation** (hiding a field, controlling change).
4. **Abstraction** (depending on a capability, like a `Protocol`).

</details>

### Exercise 2: What does this print?

```python
from abc import ABC, abstractmethod

class Tool(ABC):
    @abstractmethod
    def use(self): ...

class Hammer(Tool):
    def use(self):
        return "bang"

class Saw(Tool):
    pass

print(Hammer().use())
print(Saw().use())
```

<details>
<summary>Answer</summary>

It prints `bang`, then crashes on the next line with `TypeError: Can't instantiate abstract class Saw without an implementation for abstract method 'use'` (older Pythons: `... with abstract method use`). The error happens at `Saw()`, before `.use()` is called.

</details>

### Exercise 3: The silent decorator

This class is meant to be abstract. What is wrong, and what is the fix?

```python
from abc import abstractmethod

class Animal:
    @abstractmethod
    def speak(self): ...

print(Animal())
```

<details>
<summary>Answer</summary>

`Animal` does not inherit from `ABC`, so `@abstractmethod` is ignored and `Animal()` works (it prints an object). Fix: `class Animal(ABC):`. After that, `Animal()` raises `TypeError`.

</details>

### Exercise 4: Abstract class or interface?

Pick one for each case and say why.

1. Many unrelated types (`Invoice`, `Customer`, `Product`) must be exportable to JSON.
2. Three report types share a fixed layout (title, rows, footer) but differ in the rows.
3. You want to replace the real payment gateway with a fake in tests.

<details>
<summary>Answer</summary>

1. **Interface** (`IExportable`). The types share no identity, only a capability.
2. **Abstract class** with a template method. The fixed layout is shared code.
3. **Interface** (`PaymentGateway`). It is a dependency boundary you inject and fake.

</details>

### Exercise 5: Spot the leak

What is wrong with this contract? Rewrite it.

```python
class Storage(ABC):
    @abstractmethod
    def save(self, bucket_name: str, aws_region: str, key: str, data: bytes): ...
```

<details>
<summary>Answer</summary>

`bucket_name` and `aws_region` are details of one implementation (a cloud bucket). A `FileStore` has neither. Rewrite as `def save(self, key: str, data: bytes) -> None` and pass the bucket and region to the constructor of `BucketStore`.

</details>

### Exercise 6: Should this be abstract?

A teammate writes `IEmailValidator` and `EmailValidator`. There is one class, no tests that fake it, and no other validator planned. What do you say in code review?

<details>
<summary>Answer</summary>

Remove the interface for now. It is premature abstraction: one implementation and no fake. Callers can use `EmailValidator` directly. Introduce the interface the day a second validator or a test double is truly needed. The refactor is small.

</details>

---

## 15. Mini project: a pluggable exporter

**Goal.** Build a small program that exports a list of records in different formats, using abstraction so that new formats can be added without changing the caller.

**Requirements.**

1. Records are plain dictionaries, for example `{"name": "Ana", "score": 90}`.
2. Create an abstract class `Exporter` with:
   - a concrete method `export(records) -> str` that checks the input is not empty, calls the abstract steps below in order, and joins the result (template method);
   - abstract `header(records) -> str`, abstract `row(record) -> str`;
   - an abstract property `extension` (`"csv"`, `"json"`, `"md"`).
3. Implement `CsvExporter`, `MarkdownTableExporter` and `JsonLinesExporter`.
4. Write `save_report(exporter: Exporter, store: BlobStore, name, records)` that writes `name + "." + exporter.extension` through the `BlobStore` from section 9.
5. Write a `FakeExporter` and prove with a test that `save_report` works with it and an `InMemoryStore`.
6. Add a fourth format by adding **one new class only**. If you had to edit `save_report`, your abstraction leaked. Find the leak.

**Stretch.**

- Add a `Protocol` called `Sink` with one method `write(text)` and let `save_report` accept anything that matches, including `sys.stdout`.
- Draw the class diagram in [LLD Studio](/tools/lld-studio/) with `<<abstract>>` and `<<interface>>` stereotypes.
- Write a short note: which parts are template method, which are dependency inversion, and which parts you chose not to abstract, and why.

**Done when.** Adding a format touches one new class, the tests use only fakes, and `Exporter()` raises `TypeError` (Python) or fails to compile (C#).

---

## 16. Interview questions and model answers

<details>
<summary><strong>1. What is abstraction, and how is it different from encapsulation? [BASIC]</strong></summary>

Abstraction shows the essential contract and hides the complexity behind it. Encapsulation protects the internal data with access control and validation. Abstraction is about what the outside **sees** (a small, stable set of operations). Encapsulation is about what the outside **cannot touch** (private state). Car example: pedals and steering wheel are the abstraction. The sealed engine bay is the encapsulation.

</details>

<details>
<summary><strong>2. Abstract class or interface? And what is an abstract method? [BASIC]</strong></summary>

An **abstract method** is one operation with a signature and no body. An **abstract class** is incomplete on purpose and cannot be instantiated. It may mix abstract methods with concrete methods, state and a constructor. An **interface** is a pure contract: what a type **can do**, no instance state, and a class can implement many. Use an abstract class when implementations share code or state (template method). Use an interface for a capability across unrelated types or at a dependency boundary. C# allows one base class only. In Python the closest to an interface is a `Protocol` or an ABC with only abstract methods.

</details>

<details>
<summary><strong>3. Can you instantiate an abstract class? Can it have a constructor? [TRICKY]</strong></summary>

No to the first. C# rejects `new Shape()` with CS0144. Python raises `TypeError: Can't instantiate abstract class ...` when the class uses `ABC` and a method is still unimplemented. The same applies to a subclass that skipped one. You can hold a variable of the abstract type that refers to a concrete object: `Shape s = new Circle(1);`. Yes to the second: subclasses call it through `super().__init__(...)` or `: base(...)`, and it is the right place for shared validation. Follow-up: never call an abstract or virtual method from it, because the subclass is not built yet. One more trap: in Python, without `ABC` the `@abstractmethod` decorator is silently ignored.

</details>

<details>
<summary><strong>4. Does Python have interfaces? [BASIC]</strong></summary>

Not as a keyword, but it has three ways to get the same effect. **Duck typing**: call the method and trust the object. **ABCs** (`abc.ABC` plus `@abstractmethod`): nominal, you must inherit, and Python enforces the contract at instantiation. **`typing.Protocol`**: structural, a type checker verifies the methods without inheritance. With `@runtime_checkable`, `isinstance` works too, but it only checks that the methods exist.

</details>

<details>
<summary><strong>5. A teammate's `Storage.save(bucket_name, aws_region, key, data)` feels wrong. What is it, and how do you fix it? [SCENARIO]</strong></summary>

It is a **leaky abstraction**: callers must know a detail of one implementation, and a `FileStore` has no bucket or region. Other signs: `connect()` must be called first, or code does `isinstance(store, FileStore)`. Fix: make the contract speak the caller's language (`save(key, data)`) and push bucket and region into the constructor of `BucketStore`.

</details>

<details>
<summary><strong>6. How does abstraction help testing? [SCENARIO]</strong></summary>

If `Notifier` depends on a `Channel` contract and receives it through its constructor, a test passes a `FakeChannel` that records messages. The test is fast, with no network and no flakiness. If `Notifier` created `EmailSender` itself, you could not test it without side effects. This is Dependency Inversion: high-level code and low-level code both depend on an abstraction.

</details>

<details>
<summary><strong>7. A teammate adds `IEmailValidator` with one implementation and no fake. What do you say in review? [SCENARIO]</strong></summary>

Remove it for now. That is premature abstraction: one implementation, no test double, no realistic second case. It adds files and indirection with no flexibility. Introduce the interface the day a second validator or a fake is truly needed. A wrong abstraction is harder to fix than a little duplication.

</details>

<details>
<summary><strong>8. What is the template method pattern and why does it use an abstract class? [TRICKY]</strong></summary>

A base class defines a fixed algorithm in a concrete method (`generate()`) and leaves some steps abstract (`title()`, `body_lines()`). The order is guaranteed because subclasses do not control it. An abstract class fits because it can hold the algorithm, shared state and the abstract steps in one place. An interface cannot hold shared state, and a default method is a poor home for a real algorithm.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Mini-Project: A Pluggable Exporter With a Template Method](/practice/code/abs-exporter-template/):** one export() fixes the layout, three formats fill in the steps, and save_report works with any exporter and store.
- **[Mini-Project: A Format Registry With No Caller Edits](/practice/code/abs-format-registry/):** register classes by name with a decorator and fail clearly for an unknown name.
- **[Interview Q&A: A Linter That Spots a Leaky Contract](/practice/code/abs-contract-leak-linter/):** flag vendor-specific parameters, very wide methods and god interfaces.

More practice on the same ideas:

- **[Sender Registry (Factory)](/practice/code/sender-registry/):** register senders by name.
- **[SOLID OCP: Extensible Discount Registry](/practice/code/python-solid-strategy-registry/):** extend by registering.
- **[Notification Channel Factory](/practice/code/lld-notification-factory/):** choose an implementation by key.
- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** route through one interface.

For more practice, take the full quiz set [OOP pillar 2: pluggable exporter mini project](/practice/quiz/oop-abstraction-pluggable-exporter/) (16 questions).

## What you'd say in two minutes

> "An abstraction shows the caller what it can do and hides how. I write the contract first, put the fixed algorithm in a template method, and let each format fill in a few steps. A registry maps names to classes, so a new format is one class and one line, and the caller never changes. An unknown name raises a clear error. I test the contract once and run it against every implementation, and I watch for leaks such as vendor names in parameters."

## One-page cheat sheet

```text
Contract     = what callers may rely on (names, types, errors), not how it is done
Template     = base class fixes the order; subclasses fill the abstract steps
Registry     = name -> class; add a format = new class + one register line
Unknown name = raise a clear error that lists the known names, never return None
Leak         = vendor words (bucket, region, host) in the contract; fix with a neutral name
God contract = too many methods; split into small roles (ISP)
Test         = one contract test, run against the real class and the fake
```

## Quiz

1. **How does a registry let you add a new export format without editing `export(rows, fmt)`?**
   <details><summary>Show Answer</summary>`export()` looks up `fmt` in a dictionary mapping format names to exporters, so adding a format only requires writing and registering the new exporter.</details>
2. **What should happen when someone passes an unknown format to `export(rows, fmt)`?**
   <details><summary>Show Answer</summary>Raise a clear error (such as `ValueError`) that names the unknown format and lists the supported formats—never return `None` silently.</details>
3. **What is the gotcha with decorator-based registration (`@register_exporter("csv")`)?**
   <details><summary>Show Answer</summary>The decorator only runs when the module containing that exporter is imported, so the app must import its exporter modules at startup.</details>
4. **When is Template Method (`ABC` with a fixed workflow) better than a plain function registry?**
   <details><summary>Show Answer</summary>When all formats share the same multi-step skeleton (such as validate, format header, format rows) and differ in only one or two abstract steps.</details>
5. **Why run both per-exporter tests and a shared contract test?**
   <details><summary>Show Answer</summary>Per-exporter tests check exact output (CSV/JSON syntax), while the shared contract test proves every exporter handles edge cases (like empty rows) consistently.</details>
6. **What four points should you hit when explaining this design in an interview?**
   <details><summary>Show Answer</summary>1) The **contract**, 2) the **registry** (open/closed extension), 3) **unknown-format error handling**, and 4) **contract + unit tests**.</details>

For more practice, take the full quiz set [LLD: Practice, Pluggable Exporter & Interview Q&A](/practice/quiz/lld-core-30-04-practice-mini-project/) (16 questions).

> [!cheatsheet] Pluggable Exporter & Abstraction Interview — Master Cheat Sheet
> ### 1. Pluggable Registry Architecture
> - **Dispatcher:** `export(rows, fmt)` looks up `fmt` in a registry and calls the `Exporter` contract—no `if/elif`.
> - **Registration:** Register via `register(name, exporter)` or `@register_exporter(name)` (ensure modules are imported).
> - **Template Method:** Use an `ABC` when implementations share a fixed step-by-step skeleton with small varying hooks.
>
> ### 2. Error Handling & Contract Discipline
> - **Fail Loudly:** Unknown format names raise a clear `ValueError` listing known formats, never `None`.
> - **Consistent Return:** Every exporter honours the exact same input/output types and edge-case rules.
> - **ISP:** Keep the `Exporter` contract minimal so new formats are trivial to add.
>
> ### 3. Interview Checklist
> - [ ] State the `Exporter` contract first (input, output, error promises)
> - [ ] Show how a registry eliminates `if/elif` edits when adding formats
> - [ ] Handle unknown keys explicitly with a helpful error message
> - [ ] Test each exporter's format AND run a shared contract test across all of them

## Check yourself

> [!check]
> - I can build a pluggable exporter whose formats differ in only a few small steps
> - I can register formats by name and give a clear error for an unknown one
> - I can spot a leaky or too-wide contract in a review
> - I can answer the standard abstraction interview questions in plain words

## Go deeper on the site

- [30.3 · Worked Storage Abstraction & Anti-Patterns](../03-worked-storage-abstraction/README.md): the previous lecture
- [31 · OOP Pillar 3: Inheritance](../../31-oop-pillar-3-inheritance/README.md): the next lecture
- [Track 30 overview](../README.md)

## Further reading

- [Python docs: `abc` - Abstract Base Classes](https://docs.python.org/3/library/abc.html)
- [Python docs: `typing.Protocol`](https://docs.python.org/3/library/typing.html#typing.Protocol)
- [PEP 544: Protocols, structural subtyping (static duck typing)](https://peps.python.org/pep-0544/)
- [Microsoft Learn: Abstract and sealed classes and class members (C#)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/abstract-and-sealed-classes-and-class-members)
- [Microsoft Learn: Interfaces, define behavior for multiple types (C#)](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/interfaces)
- [Dependency Inversion Principle (Robert C. Martin's SOLID principle)](https://en.wikipedia.org/wiki/Dependency_inversion_principle)
- [Refactoring Guru: Template Method](https://refactoring.guru/design-patterns/template-method)
- [Joel Spolsky: The Law of Leaky Abstractions](https://www.joelonsoftware.com/2002/11/11/the-law-of-leaky-abstractions/)

## Summary

- **Replace `if/elif` with a registry:** Map format names to `Exporter` implementations so adding a format never requires editing `export()`.
- **Fail loudly on unknown keys:** Raise a clear error listing known formats instead of returning `None` or silently falling back.
- **Use Template Method for shared skeletons:** When formats share a multi-step pipeline, fix the order in an `ABC` and leave only the varying steps abstract.
- **Verify both format and contract:** Pair format-specific unit tests with a shared contract test suite, and explain contract, registry, errors, and tests in interviews.

## Next

**[31 · OOP Pillar 3: Inheritance](../../31-oop-pillar-3-inheritance/README.md)**: inheritance: reusing and specialising behaviour, and when not to.
