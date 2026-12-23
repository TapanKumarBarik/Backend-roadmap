# Design Patterns: Prototype and Registry

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 118 of 182 · Day 108 · Day 109 · Day 128** · Prerequisites: [Design Patterns: Builder](../10-design-patterns-builder/README.md).

> **Shared workbook** [SOLID and creational patterns · PDF](/notes/sde-program/09-lld-object-oriented-design/07-solid-1-single-responsibility-and-open-closed.pdf) · See case 11, “Reuse a fragile-parcel template”.

> [!sixty]
> 1. **Prototype.** Start a new object by copying a configured example.
> 2. **Registry.** Find a named template through a stable key.
> 3. **Ownership.** Copy mutable choices and regenerate per-shipment identity.
> 4. **Watch for this.** Deep-copying everything can duplicate identity or mishandle live resources. Spell out what to share, clone, reset and allocate.
> 5. **Try it.** Clone twice, then add ice to just one order. The fixed template stores immutable instructions.

## Roadmap

Every fragile shipment starts with glass padding and a warning sticker. An operator adds ice to one order and the next shipment unexpectedly receives ice too. Trace which object the registry returned.

> [!key] Use a registry to select a template and a prototype to create a new order. The copy policy determines whether edits leak between shipments.

## Full lessons and diagrams

- [Prototype](../../../lld/25-design-patterns-one-at-a-time/06-prototype/README.md)
- [Creational Patterns — Factory, Builder, Prototype, Singleton](../../../lld/06-creational-patterns/README.md)
- [Static Members, Static Classes, and When Static Is a Smell](../../../lld/24-oop-interview-questions/07-static-members-and-static-classes/README.md)

## Reuse a fragile-parcel template

The registry maps fragile to a template. Its lookup operation can return the template itself, a shallow copy or a fresh product. Decide that callers own a new list of instructions. Save a private copy on registration too, otherwise the original author can mutate the template after handing it over.

![The two copies start alike. Adding ice changes only P7.](images/case.svg)

*The two copies start alike. Adding ice changes only P7.*

### By hand

| Reference | Before edit | After adding ice |
| --- | --- | --- |
| Stored template | Pad | Pad |
| Order P7 | Pad | Pad and ice |
| Order P8 | Pad | Pad |

A shallow copy creates two different order objects. Why might the second still gain ice?

<details><summary>Check your reasoning</summary>

Both objects may point at the same nested list. Draw the list as a third object and check where each reference ends. Copy the list and any mutable elements whose ownership must transfer.

</details>

### How it works

A registry answers which template to use. The prototype determines how to copy it. Share immutable strings, allocate a fresh list and issue a new tracking ID. Define duplicate registration and missing-key behavior explicitly. The example uses a fixed registry and rejects missing keys.

### Run the example

Clone twice, then add ice to just one order. The fixed template stores immutable instructions.

````carousel

```python
templates = {"fragile": ("pad",)}

def create(key, code):
    return {"id": code, "notes": list(templates[key])}

a = create("fragile", "P7")
b = create("fragile", "P8")
a["notes"].append("ice")
for order in [a, b]:
    print(order["id"], *order["notes"])
```

```text
P7 pad ice
P8 pad
```

<!-- slide -->

```javascript
const templates = new Map([["fragile", Object.freeze(["pad"])]]);

function create(key, code) {
  if (!templates.has(key)) throw new Error("unknown template");
  return {id: code, notes: [...templates.get(key)]};
}

const a = create("fragile", "P7");
const b = create("fragile", "P8");
a.notes.push("ice");
for (const order of [a, b]) {
  console.log(order.id, ...order.notes);
}
```

```text
P7 pad ice
P8 pad
```

````

> [!pitfall] Deep-copying everything can duplicate identity or mishandle live resources. Spell out what to share, clone, reset and allocate.

## Practice

A template contains two fields pointing at the same editable instructions. Should a clone create one list or two?

<details><summary>Reveal the answer</summary>

If both fields represent one shared set of instructions, create one fresh list per clone and point both fields at it. Preserve intentional sharing inside a clone while isolating different orders.

</details>

## Project

Register fragile and chilled templates. Reject duplicate names and unknown keys. Change the original input after registration and edit the first clone. A later clone should reflect neither edit.

## Interview questions

> [!interview] Should a registry be global?
> Only if that lifetime and visibility are deliberate. A registry assembled per tenant or test avoids name collisions and makes it clear which templates a client can request.

## Quiz

- [Design patterns: Prototype](/practice/quiz/lld-pattern-prototype/)

## Cheat sheet

- **Prototype** — Start a new object by copying a configured example.
- **Registry** — Find a named template through a stable key.
- **Ownership** — Copy mutable choices and regenerate per-shipment identity.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Prototype: A Deep Clone That Keeps Sharing and Survives Cycles | Advanced | [Solve it now](/practice/code/prototype-deep-clone/) |
| Prototype: A Registry That Hands Out Private Copies | Intermediate | [Solve it now](/practice/code/prototype-registry-copies/) |
| Static: Global State You Can Put Back | Intermediate | [Solve it now](/practice/code/static-isolated-registry/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Prototype](../../../lld/25-design-patterns-one-at-a-time/06-prototype/README.md).

## Next

Previous: [Design Patterns: Builder](../10-design-patterns-builder/README.md) · Next: [Design Patterns: Factory](../12-design-patterns-factory/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
