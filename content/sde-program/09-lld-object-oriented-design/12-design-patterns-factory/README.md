# Design Patterns: Factory

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 119 of 182 · Day 129** · Prerequisites: [Design Patterns: Prototype and Registry](../11-design-patterns-prototype-and-registry/README.md).

> **Shared workbook** [SOLID and creational patterns · PDF](/notes/sde-program/09-lld-object-oriented-design/07-solid-1-single-responsibility-and-open-closed.pdf) · See case 12, “Choose a compatible carrier family”.

> [!sixty]
> 1. **Simple factory.** Choose a product from a key in one place.
> 2. **Factory Method.** Let a subclass supply a product to an inherited workflow.
> 3. **Abstract Factory.** Supply related products through a family of creation operations.
> 4. **Watch for this.** A factory can still return mismatched products. Test each registered family with one tracking ID and verify that writer and tracker agree on the carrier.
> 5. **Try it.** Select the family once. The workflow asks it for a label writer and a tracking link generator.

## Roadmap

A new carrier issues its own tracking IDs and label format. Mixing its label with another carrier’s tracker sends the customer to the wrong place. Decide who should select the two objects.

> [!key] A simple factory centralizes selection, a factory method customizes one creation step, and an abstract factory supplies a group of compatible products.

## Full lessons and diagrams

- [Factory Method and Simple Factory](../../../lld/25-design-patterns-one-at-a-time/03-factory-method-and-simple-factory/README.md)
- [Abstract Factory](../../../lld/25-design-patterns-one-at-a-time/04-abstract-factory/README.md)
- [Pattern Comparison Drills](../../../lld/25-design-patterns-one-at-a-time/29-pattern-comparison-drills/README.md)

## Choose a compatible carrier family

A simple factory can map a carrier key to a label writer. When a shared dispatch workflow needs subclasses to decide which writer to create, introduce an overridable creation method. When both writer and tracker must agree, inject one family factory and request both products from it.

![The label and tracking route share the same carrier.](images/case.svg)

*The label and tracking route share the same carrier.*

### By hand

| Requirement | Choice | What varies |
| --- | --- | --- |
| One writer by key | Simple factory | Selection |
| Inherited dispatch | Factory Method | One creation step |
| Writer plus tracker | Abstract Factory | Compatible family |

Where should a carrier key be checked to avoid partially created shipments?

<details><summary>Check your reasoning</summary>

Resolve the family at the application boundary before booking or printing. Reject an unknown key before side effects. Pass the chosen family to the workflow instead of selecting each product independently.

</details>

### How it works

The example uses a small lookup to select a family. Each family supplies two creators. Dispatch depends on their operations. Adding a carrier means implementing a new family and registering it. Adding a new product such as a customs form changes the family contract and requires a decision for every existing carrier.

### Run the example

Select the family once. The workflow asks it for a label writer and a tracking link generator.

````carousel

```python
class Family:
    def __init__(self, carrier):
        self.carrier = carrier

    def writer(self):
        return lambda code: self.carrier + "-" + code

    def tracker(self):
        return lambda code: "/" + self.carrier + "/" + code

def dispatch(family, code):
    write = family.writer()
    track = family.tracker()
    print(write(code), track(code))

families = {"air": Family("air"), "road": Family("road")}
for key in ["air", "road"]:
    dispatch(families[key], "P7")
```

```text
air-P7 /air/P7
road-P7 /road/P7
```

<!-- slide -->

```javascript
class Family {
  constructor(carrier) { this.carrier = carrier; }
  writer() { return code => this.carrier + "-" + code; }
  tracker() { return code => "/" + this.carrier + "/" + code; }
}

function dispatch(family, code) {
  const write = family.writer();
  const track = family.tracker();
  console.log(write(code), track(code));
}

const families = new Map([
  ["air", new Family("air")], ["road", new Family("road")]
]);
for (const key of ["air", "road"]) {
  dispatch(families.get(key), "P7");
}
```

```text
air-P7 /air/P7
road-P7 /road/P7
```

````

> [!pitfall] A factory can still return mismatched products. Test each registered family with one tracking ID and verify that writer and tracker agree on the carrier.

## Practice

What if the only difference between two carriers is a URL prefix?

<details><summary>Reveal the answer</summary>

Use configuration with a shared implementation. Different data alone may not justify several factory classes. Keep a test for the resulting link.

</details>

## Project

Add a third carrier without editing dispatch. Check the label and tracking route for each family, then prove an unknown carrier creates no booking.

## Interview questions

> [!interview] How do you distinguish Builder, Prototype and Factory in a design round?
> Ask whether the problem is assembling a valid draft, copying a configured example or selecting an implementation. One service may choose a carrier factory and still use a builder to construct its label.

## Quiz

- [Design patterns: Factory Method and Simple Factory](/practice/quiz/lld-pattern-factory-method/)
- [Design patterns: Abstract Factory](/practice/quiz/lld-pattern-abstract-factory/)

## Cheat sheet

- **Simple factory** — Choose a product from a key in one place.
- **Factory Method** — Let a subclass supply a product to an inherited workflow.
- **Abstract Factory** — Supply related products through a family of creation operations.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Simple Factory: Build From a Spec and Fail Helpfully | Intermediate | [Solve it now](/practice/code/factory-simple-shape-spec/) |
| Factory Method: A Loader That Lets Subclasses Pick the Parser | Intermediate | [Solve it now](/practice/code/factory-method-loader/) |
| Abstract Factory: A Writer and Reader That Belong Together | Advanced | [Solve it now](/practice/code/abstract-factory-storage-family/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Factory Method and Simple Factory](../../../lld/25-design-patterns-one-at-a-time/03-factory-method-and-simple-factory/README.md).

## Next

Previous: [Design Patterns: Prototype and Registry](../11-design-patterns-prototype-and-registry/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
