# Interfaces, Abstract Classes and Static

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 112 of 182 · Day 122** · Prerequisites: [Inheritance and Polymorphism](../04-inheritance-and-polymorphism/README.md).

> **Shared workbook** [Objects and dispatch · PDF](/notes/sde-program/09-lld-object-oriented-design/01-introduction-to-oop-and-lld.pdf) · See case 05, “A printer contract and a shared workflow”.

> [!sixty]
> 1. **Interface.** Describe the operation the dispatch desk needs.
> 2. **Abstract class.** Share a workflow while leaving a step to subclasses.
> 3. **Static member.** Attach a helper to a type when it needs no instance state.
> 4. **Watch for this.** A mutable static default printer couples all requests in a process. Printing one warehouse’s order could use another warehouse’s device.
> 5. **Try it.** Only the render step varies. Send the same padded destination through each printer.

## Roadmap

A warehouse prints paper labels. A second warehouse wants PDFs. Both must reject blank destinations before rendering. Which part should a new implementation have to share?

> [!key] An interface tells the caller what a printer promises. A shared base class is useful when several printers also need the same sequence of steps.

## Full lessons and diagrams

- [Abstract Class vs Interface](../../../lld/24-oop-interview-questions/03-abstract-class-vs-interface/README.md)
- [Static Members, Static Classes, and When Static Is a Smell](../../../lld/24-oop-interview-questions/07-static-members-and-static-classes/README.md)
- [Contracts, Side-by-Side Code & Visual Diagrams](../../../lld/30-oop-pillar-2-abstraction/01-contracts-and-visual-diagrams/README.md)

## A printer contract and a shared workflow

The desk needs printLabel(destination) to return printable text. A contract can be satisfied by unrelated classes. A base class can also trim the destination, reject blanks and call a rendering hook. Those are separate decisions. A third-party printer can satisfy the contract through an adapter without inheriting your workflow.

![The workflow rejects a blank line before either renderer runs.](images/case.svg)

*The workflow rejects a blank line before either renderer runs.*

### By hand

| Need | Tool | Why |
| --- | --- | --- |
| Call a printer | Interface | Small caller contract |
| Reuse validation | Base workflow | One checked path |
| Trim a string | Static helper | No printer state |
| Remember a tray | Instance field | Varies by device |

Can the trimming helper read the selected printer’s tray automatically?

<details><summary>Check your reasoning</summary>

No. A static helper has no implicit printer instance. Pass the tray explicitly if the operation is still a pure calculation, or make it an instance operation.

</details>

### How it works

In C# an abstract class can own instance state and constructors. A class can implement multiple interfaces but inherit from one class. In Python a protocol can express the shape a caller needs. The examples below implement the shared workflow with a required hook that fails if omitted. A language-level abstract method can enforce that requirement earlier.

### Run the example

Only the render step varies. Send the same padded destination through each printer.

````carousel

```python
class Printer:
    @staticmethod
    def clean(text):
        return text.strip()

    def print_label(self, destination):
        value = self.clean(destination)
        if not value:
            raise ValueError("empty")
        return self.render(value)

    def render(self, value):
        raise NotImplementedError

class Paper(Printer):
    def render(self, value):
        return "Paper " + value

class Pdf(Printer):
    def render(self, value):
        return "PDF " + value

for printer in [Paper(), Pdf()]:
    print(printer.print_label("  Hub  "))
```

```text
Paper Hub
PDF Hub
```

<!-- slide -->

```javascript
class Printer {
  static clean(text) { return text.trim(); }

  printLabel(destination) {
    const value = Printer.clean(destination);
    if (!value) throw new Error("empty");
    return this.render(value);
  }

  render(value) { throw new Error("missing renderer"); }
}

class Paper extends Printer {
  render(value) { return "Paper " + value; }
}
class Pdf extends Printer {
  render(value) { return "PDF " + value; }
}

for (const printer of [new Paper(), new Pdf()]) {
  console.log(printer.printLabel("  Hub  "));
}
```

```text
Paper Hub
PDF Hub
```

````

> [!pitfall] A mutable static default printer couples all requests in a process. Printing one warehouse’s order could use another warehouse’s device.

## Practice

A partner device already has a required base class. How can it join?

<details><summary>Reveal the answer</summary>

Wrap the device in an adapter that exposes printLabel and delegates to the partner API. Extract validation into a shared function if it must apply to both families.

</details>

## Project

Create a recording renderer. Send spaces and confirm it receives zero calls. Send a padded address and confirm it receives the trimmed address exactly once.

## Interview questions

> [!interview] Why not require every printer to expose a paper tray?
> A PDF renderer cannot sensibly answer that question. Only clients that manage paper need a separate tray capability.

## Quiz

- [OOP interview: abstract class vs interface](/practice/quiz/lld-oop-abstract-class-vs-interface/)
- [OOP interview: static members and static classes](/practice/quiz/lld-oop-static-members-classes/)

## Cheat sheet

- **Interface** — Describe the operation the dispatch desk needs.
- **Abstract class** — Share a workflow while leaving a step to subclasses.
- **Static member** — Attach a helper to a type when it needs no instance state.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Abstract Class: A Channel With Shared State | Beginner | [Solve it now](/practice/code/abstract-channel-template/) |
| Static: A Counter for Each Class | Intermediate | [Solve it now](/practice/code/static-ticket-ids/) |
| Static: Replace the Clock You Cannot Control | Beginner | [Solve it now](/practice/code/static-injected-clock/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Abstract Class vs Interface](../../../lld/24-oop-interview-questions/03-abstract-class-vs-interface/README.md).

## Next

Previous: [Inheritance and Polymorphism](../04-inheritance-and-polymorphism/README.md) · Next: [Method Overloading and Overriding](../06-method-overloading-and-overriding/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
