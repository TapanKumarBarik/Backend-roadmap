# How to Approach Design Problems: Design a Pen

<!-- hero: lld -->
**Track 10: LLD: Practical Software Engineering and Design · Lecture 120 of 182 · Day 134** · Prerequisites: [Introduction to OOP and LLD](../../09-lld-object-oriented-design/01-introduction-to-oop-and-lld/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/10-lld-practical-design/01-how-to-approach-design-problems-design-a-pen.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Scope.** Ask whether the stroke may be partial.
> 2. **Invariant.** Ink stays nonnegative after every operation.
> 3. **Ownership.** The pen checks its cap and authorizes each stroke.
> 4. **Watch for this.** Starting with a hierarchy of gel, rollerball and fountain pens creates distinctions the first use case never exercises.
> 5. **Try it.** Predict what happens after a failed long stroke. The shorter stroke should still fit.

## Roadmap

An interviewer hands you a pen and asks for its design. You have five minutes before the first follow-up. Start with one action a writer can see. If the pen has one unit of ink left and the next stroke needs two, should it draw half a line?

After this lecture you will be able to do four things.

- Clarify what a partial stroke means.
- Classify state and behavior.
- Trace a rejected write.
- Decide when to extract a cartridge.

> [!key] Design a pen by defining one stroke, identifying the state it changes and proving a rejected request leaves the ink supply untouched.

## Full lessons and diagrams

- [Requirements to Class Diagrams — The Whiteboard Playbook](../../../lld/11-requirements-to-class-diagrams/README.md)
- [LLD Interview Playbook: The 45-Minute Protocol](../../../lld/21-lld-interview-playbook/README.md)
- [Class Boxes & Class vs. Object](../../../lld/33-uml-class-diagram-relationships/01-class-boxes-and-objects/README.md)

## How much ink does a failed stroke use?

Assume a capped pen with one ink supply, whole units and all-or-nothing strokes. List the nouns in the request. Pen has identity and changes state. Ink remaining is a quantity. Cap position is a two-state value. A stroke is a request. Giving each noun a class would make the first example harder to trace. Introduce a separate cartridge when it can move from one pen to another.

![A rejected stroke leaves the previous ink level intact.](images/case.svg)

*A rejected stroke leaves the previous ink level intact.*

### By hand

| Action | Result | Ink left |
| --- | --- | --- |
| Write 1 while capped | Capped | 3 |
| Uncap and write 2 | Written | 1 |
| Write 2 | Rejected | 1 |
| Write 1 | Written | 0 |

Why check the last stroke if the previous one already returned an error?

<details><summary>Check your reasoning</summary>

An implementation could subtract ink before checking the result. The final successful stroke proves that the rejection preserved the one unit still available.

</details>

### How it works

Write down the contract before choosing a pattern. With the cap off, accept a positive request only if there is enough ink. Keep the check and decrement in the same operation. In this sketch callers supply whole numbers and use the open flag to uncap. A public API could instead expose cap and uncap methods and hide the quantity behind a read-only property.

### Run the example

Predict what happens after a failed long stroke. The shorter stroke should still fit.

````carousel

```python
class Pen:
    def __init__(self, ink):
        if ink < 0:
            raise ValueError("negative ink")
        self.ink = ink
        self.open = False

    def write(self, units):
        if not self.open:
            return "capped"
        if units <= 0 or units > self.ink:
            return "rejected"
        self.ink -= units
        return "written"

pen = Pen(3)
print(pen.write(1), pen.ink)
pen.open = True
for length in [2, 2, 1]:
    print(pen.write(length), pen.ink)
```

```text
capped 3
written 1
rejected 1
written 0
```

<!-- slide -->

```javascript
class Pen {
  constructor(ink) {
    if (ink < 0) throw new Error("negative ink");
    this.ink = ink;
    this.open = false;
  }
  write(units) {
    if (!this.open) return "capped";
    if (units <= 0 || units > this.ink) return "rejected";
    this.ink -= units;
    return "written";
  }
}

const pen = new Pen(3);
console.log(pen.write(1), pen.ink);
pen.open = true;
for (const length of [2, 2, 1]) {
  console.log(pen.write(length), pen.ink);
}
```

```text
capped 3
written 1
rejected 1
written 0
```

````

> [!pitfall] Starting with a hierarchy of gel, rollerball and fountain pens creates distinctions the first use case never exercises.

## Practice

Now a customer wants a capped pen and a retractable pen. What changes?

<details><summary>Reveal the answer</summary>

Give each mechanism a way to report whether writing is enabled. Share the stroke rule. Keep click behavior inside the retractable mechanism so callers cannot request a nonexistent cap.

</details>

## Project

Add a replaceable cartridge. Move it between two pens after one stroke. Show that only one pen can use it at a time and the remaining ink travels with it.

## Interview questions

> [!interview] How would you structure the first five minutes of an LLD interview?
> Ask who uses the object and which actions matter. Agree on one successful and one rejected action. Assign the state to an owner, draw the call and trace both outcomes before discussing extensions.

## Quiz

- [LLD: requirements to class diagrams](/practice/quiz/lld-requirements-to-class-diagrams/)
- [LLD: the interview playbook](/practice/quiz/lld-interview-playbook/)

## Glossary and cheat sheet

- **Scope** — Ask whether the stroke may be partial.
- **Invariant** — Ink stays nonnegative after every operation.
- **Ownership** — The pen checks its cap and authorizes each stroke.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| The 45-Minute Clock: Split Any Length into Whole Minutes | Intermediate | [Solve it now](/practice/code/interview-time-plan/) |
| UML: One Class, Two Objects | Beginner | [Solve it now](/practice/code/uml-class-and-objects/) |
| Encapsulated Wallet | Beginner | [Solve it now](/practice/code/oop-wallet-encapsulation/) |

## Go deeper on the site

- [Track 10 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Requirements to Class Diagrams — The Whiteboard Playbook](../../../lld/11-requirements-to-class-diagrams/README.md).

## Next

Next: [Design Tic-Tac-Toe](../02-design-tic-tac-toe/README.md) · Track overview: [Track: LLD: Practical Software Engineering and Design](../README.md)
