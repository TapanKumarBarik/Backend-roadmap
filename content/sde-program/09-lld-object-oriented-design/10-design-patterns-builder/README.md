# Design Patterns: Builder

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 117 of 182 · Day 127** · Prerequisites: [Design Patterns: Introduction and Singleton](../09-design-patterns-introduction-and-singleton/README.md).

> **Shared workbook** [SOLID and creational patterns · PDF](/notes/sde-program/09-lld-object-oriented-design/07-solid-1-single-responsibility-and-open-closed.pdf) · See case 10, “Build a shipping label in stages”.

> [!sixty]
> 1. **Builder.** Collect choices through named operations.
> 2. **Validation.** Check relationships between fields when the product is built.
> 3. **Snapshot.** Detach the product from mutable construction state.
> 4. **Watch for this.** A fluent chain only makes calls easy to read. It says nothing about validation or whether the result can change afterward.
> 5. **Try it.** Build once, then edit the draft and build again. Check both snapshots.

## Roadmap

A warehouse form collects a destination, optional instructions and a pickup locker. Home delivery and locker pickup are mutually exclusive. Ten positional arguments make this rule hard to see at the call site.

> [!key] The draft may be incomplete. A successful build checks the whole combination and gives the product its own copy of all editable instructions.

## Full lessons and diagrams

- [Builder](../../../lld/25-design-patterns-one-at-a-time/05-builder/README.md)
- [Value vs Reference, Equality and Immutability](../../../lld/24-oop-interview-questions/08-value-vs-reference-equality-and-immutability/README.md)

## Build a shipping label in stages

Use a builder when construction has meaningful steps or cross-field rules. The finished label needs exactly one destination, either a home address or a locker ID. A builder can temporarily hold an incomplete draft. Only build may publish a valid product.

![Exactly one nonblank destination produces a valid label.](images/case.svg)

*Exactly one nonblank destination produces a valid label.*

### By hand

| Home | Locker | Build result |
| --- | --- | --- |
| Empty | Empty | Reject |
| Hub Road | Empty | Home label |
| Empty | L7 | Locker label |
| Hub Road | L7 | Reject |

When should the builder reject setting both destinations?

<details><summary>Check your reasoning</summary>

It can reject the conflicting setter immediately or defer to build. Here build checks the complete draft so a form can replace or clear a field before submitting.

</details>

### How it works

Normalize strings at the boundary, then count nonempty destination choices. Copy the list of instructions and keep the finished product independent. Returning the builder’s own list would allow later steps to rewrite labels already queued for printing. Document whether a builder can be reused or create one per label.

### Run the example

Build once, then edit the draft and build again. Check both snapshots.

````carousel

```python
class LabelBuilder:
    def __init__(self):
        self.home = self.locker = ""
        self.notes = []

    def add(self, text):
        self.notes.append(text)
        return self

    def build(self):
        home, locker = self.home.strip(), self.locker.strip()
        if bool(home) == bool(locker):
            raise ValueError("choose one destination")
        return (home or locker, tuple(self.notes))

draft = LabelBuilder()
draft.locker = "L7"
first = draft.add("fragile").build()
second = draft.add("upright").build()
print(first[0], len(first[1]), len(second[1]))
```

```text
L7 1 2
```

<!-- slide -->

```javascript
class LabelBuilder {
  home = "";
  locker = "";
  notes = [];

  add(text) {
    this.notes.push(text);
    return this;
  }

  build() {
    const home = this.home.trim(), locker = this.locker.trim();
    if (Boolean(home) === Boolean(locker)) {
      throw new Error("choose one destination");
    }
    return [home || locker, [...this.notes]];
  }
}

const draft = new LabelBuilder();
draft.locker = "L7";
const first = draft.add("fragile").build();
const second = draft.add("upright").build();
console.log(first[0], first[1].length, second[1].length);
```

```text
L7 1 2
```

````

> [!pitfall] A fluent chain only makes calls easy to read. It says nothing about validation or whether the result can change afterward.

## Practice

If the label only needs a mandatory address and one optional note, would you keep the builder?

<details><summary>Reveal the answer</summary>

Usually a constructor with named options is easier. Revisit the builder if drafts, conditional requirements or reusable construction sequences become important.

</details>

## Project

Support a fragile instruction and a required contact for locker pickup. Verify that an invalid draft creates no label and that editing a second label leaves the first unchanged.

## Interview questions

> [!interview] How do you test the moment a draft becomes a product?
> Cover all four destination combinations. Then build a valid label, edit the draft and compare the original output to a saved value. Include whitespace-only input.

## Quiz

- [Design patterns: Builder](/practice/quiz/lld-pattern-builder/)

## Cheat sheet

- **Builder** — Collect choices through named operations.
- **Validation** — Check relationships between fields when the product is built.
- **Snapshot** — Detach the product from mutable construction state.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Builder: An HTTP Request That Cannot Change Afterwards | Intermediate | [Solve it now](/practice/code/builder-http-request/) |
| Builder: Say Exactly What Is Missing | Intermediate | [Solve it now](/practice/code/builder-profile-missing-fields/) |
| Server Config Builder | Intermediate | [Solve it now](/practice/code/lld-config-builder/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Builder](../../../lld/25-design-patterns-one-at-a-time/05-builder/README.md).

## Next

Previous: [Design Patterns: Introduction and Singleton](../09-design-patterns-introduction-and-singleton/README.md) · Next: [Design Patterns: Prototype and Registry](../11-design-patterns-prototype-and-registry/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
