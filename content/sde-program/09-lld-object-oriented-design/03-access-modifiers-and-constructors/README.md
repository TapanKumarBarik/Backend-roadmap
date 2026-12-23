# Access Modifiers and Constructors

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 110 of 182 · Day 104 · Day 120** · Prerequisites: [OOP and Design Principles](../02-oop-and-design-principles/README.md).

> **Shared workbook** [Objects and dispatch · PDF](/notes/sde-program/09-lld-object-oriented-design/01-introduction-to-oop-and-lld.pdf) · See case 03, “Keep a label valid after construction”.

> [!sixty]
> 1. **Constructor.** Establish the rules before returning a usable object.
> 2. **Access.** Expose only operations that preserve those rules.
> 3. **Copy.** Choose which data a new object owns and which it shares.
> 4. **Watch for this.** A shallow copy isolates the outer list. If each line contains a mutable map, editing that map still changes every shallow copy.
> 5. **Try it.** Try changing both the input and the result of a read. The saved strings should survive both edits.

## Roadmap

A customer edits a delivery address after buying postage. The already printed label changes too. The label had private fields, so why did the address move?

> [!key] A constructor can establish a valid address only if later edits cannot bypass its rules. Follow every mutable reference into and out of the label.

## Full lessons and diagrams

- [Access Modifiers, Properties and Encapsulation](../../../lld/24-oop-interview-questions/06-access-modifiers-properties-and-encapsulation/README.md)
- [Properties, Defensive Copies & Immutability](../../../lld/29-oop-pillar-1-encapsulation/02-properties-defensive-copies-immutability/README.md)
- [Classes, Objects, Constructors and Object Lifetime](../../../lld/24-oop-interview-questions/02-classes-objects-constructors-and-lifetime/README.md)

## Keep a label valid after construction

A label needs at least one nonblank address line. The constructor validates and saves a snapshot. A public reader exposes the printable lines. A private backing field keeps ordinary callers from replacing them. A protected formatting hook would also create a contract with subclasses, so add it only when extensions need it.

![Copying on both boundaries protects the saved address.](images/case.svg)

*Copying on both boundaries protects the saved address.*

### By hand

| Access in C# | Who can use it | Example |
| --- | --- | --- |
| public | Ordinary callers | Print |
| private | Declaring type | Saved lines |
| protected | Type and derived types | Formatting hook |

Where can the address still leak if the constructor already copies the list?

<details><summary>Check your reasoning</summary>

The getter can hand out the internal list. Copy on both boundaries or store immutable contents and return an immutable view. A read-only view over another party’s changing list still changes.

</details>

### How it works

A copy constructor accepts an existing instance and chooses how to initialize the new one. Here it can reuse immutable strings while copying the container. Python uses a leading underscore as a convention. JavaScript enforces private fields with a hash prefix. Neither convention nor access control protects a separately retained reference.

### Run the example

Try changing both the input and the result of a read. The saved strings should survive both edits.

````carousel

```python
class Label:
    def __init__(self, lines):
        if not lines or not all(s.strip() for s in lines):
            raise ValueError("missing address")
        self._lines = tuple(lines)

    def lines(self):
        return list(self._lines)

source = ["Hub Road"]
label = Label(source)
source.clear()
label.lines().clear()
print(label.lines()[0])
```

```text
Hub Road
```

<!-- slide -->

```javascript
class Label {
  #lines;
  constructor(lines) {
    if (!lines.length || lines.some(s => !s.trim())) {
      throw new Error("missing address");
    }
    this.#lines = [...lines];
  }
  lines() { return [...this.#lines]; }
}

const source = ["Hub Road"];
const label = new Label(source);
source.length = 0;
label.lines().length = 0;
console.log(label.lines()[0]);
```

```text
Hub Road
```

````

> [!pitfall] A shallow copy isolates the outer list. If each line contains a mutable map, editing that map still changes every shallow copy.

## Practice

A courier asks for an exact reprint and a new shipment. Should both operations copy the tracking ID?

<details><summary>Reveal the answer</summary>

A reprint refers to the original shipment. A new shipment needs a fresh identity even if the address matches. Give these operations separate names to expose that decision.

</details>

## Project

Reject empty and whitespace-only lines. Add a copy operation. Mutate the source list and a returned list separately and verify both labels still print the original address.

## Interview questions

> [!interview] Why validate inside construction if the form already checks inputs?
> Imports, tests and other callers can bypass the form. Keep the invariant at the boundary that creates labels and let the form provide earlier feedback.

## Quiz

- [OOP interview: access modifiers, properties and encapsulation](/practice/quiz/lld-oop-access-properties-encapsulation/)
- [OOP pillar 1: properties, defensive copies and immutability](/practice/quiz/oop-encapsulation-properties-copies-immutability/)

## Cheat sheet

- **Constructor** — Establish the rules before returning a usable object.
- **Access** — Expose only operations that preserve those rules.
- **Copy** — Choose which data a new object owns and which it shares.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Properties: A Speaker With Rules | Beginner | [Solve it now](/practice/code/access-speaker-volume/) |
| Immutable Options Object with Copy-With-Change | Intermediate | [Solve it now](/practice/code/immutable-client-options/) |
| Guarded Locker | Beginner | [Solve it now](/practice/code/guarded-locker/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Access Modifiers, Properties and Encapsulation](../../../lld/24-oop-interview-questions/06-access-modifiers-properties-and-encapsulation/README.md).

## Next

Previous: [OOP and Design Principles](../02-oop-and-design-principles/README.md) · Next: [Inheritance and Polymorphism](../04-inheritance-and-polymorphism/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
