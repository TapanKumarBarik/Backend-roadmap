# Inheritance and Polymorphism

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 111 of 182 · Day 121** · Prerequisites: [Access Modifiers and Constructors](../03-access-modifiers-and-constructors/README.md).

> **Shared workbook** [Objects and dispatch · PDF](/notes/sde-program/09-lld-object-oriented-design/01-introduction-to-oop-and-lld.pdf) · See case 04, “Let the selected service quote the parcel”.

> [!sixty]
> 1. **Inheritance.** A subclass can specialize an operation inherited from its base.
> 2. **Override.** The derived service supplies its own implementation.
> 3. **Polymorphism.** The receiver decides which implementation runs at runtime.
> 4. **Watch for this.** Calling the same overridden method on the current object from inside its override can recurse indefinitely. Call the base implementation explicitly when extending it.
> 5. **Try it.** Trace the call to the base calculation. It should run once per quote.

## Roadmap

The same checkout handles Ground and Express. Express adds 80 cents to the ground rate. Can one loop print both prices without asking each service for its type?

> [!key] A caller can quote several delivery services through one operation. Each implementation must agree about valid weights, currency units and what failures mean.

## Full lessons and diagrams

- [Lookup, Constructors & Overriding](../../../lld/31-oop-pillar-3-inheritance/01-lookup-constructors-and-overriding/README.md)
- [Concepts & Side-by-Side Polymorphic Code](../../../lld/32-oop-pillar-4-polymorphism/01-polymorphism-concepts-and-code/README.md)
- [LSP, Fragile Base Class & Composition](../../../lld/31-oop-pillar-3-inheritance/03-lsp-fragile-base-and-composition/README.md)

## Let the selected service quote the parcel

For this exercise every service quotes positive integer grams in cents. Ground implements the band calculation. Express reuses that calculation and adds its surcharge. The caller only needs the quote operation. In Python and JavaScript an unrelated object with a compatible method can also perform that role.

![The receiver supplies the price calculation.](images/case.svg)

*The receiver supplies the price calculation.*

### By hand

| Service | 501 g base | Final cents |
| --- | --- | --- |
| Ground | 100 | 100 |
| Express | 100 | 180 |

If the loop holds two references to the same Express service, what will it print?

<details><summary>Check your reasoning</summary>

180 twice. The variable name and position in the loop have no effect on dispatch. The receiver is the Express instance in both calls.

</details>

### How it works

Follow the second call. Lookup finds the override on Express. A call to the base implementation computes 100 once. The override adds 80 and returns 180. This inheritance relationship works while Express accepts the same inputs and follows the same result contract. If insurance, weekend delivery and discounts vary independently, combine policies instead of building a subclass per combination.

### Run the example

Trace the call to the base calculation. It should run once per quote.

````carousel

```python
class Ground:
    def quote(self, grams):
        return ((grams + 499) // 500) * 50

class Express(Ground):
    def quote(self, grams):
        return super().quote(grams) + 80

for service in [Ground(), Express()]:
    print(service.quote(501))
```

```text
100
180
```

<!-- slide -->

```javascript
class Ground {
  quote(grams) { return Math.ceil(grams / 500) * 50; }
}

class Express extends Ground {
  quote(grams) { return super.quote(grams) + 80; }
}

for (const service of [new Ground(), new Express()]) {
  console.log(service.quote(501));
}
```

```text
100
180
```

````

> [!pitfall] Calling the same overridden method on the current object from inside its override can recurse indefinitely. Call the base implementation explicitly when extending it.

## Practice

A partner returns dollars as a decimal. Can it join the loop unchanged?

<details><summary>Reveal the answer</summary>

No. Method names alone do not promise compatible units. Use an adapter with an explicit conversion and rounding policy, then test the cents contract.

</details>

## Project

Add an insured service that wraps either service and adds 30 cents. Check 130 and 210 for 501 g. Confirm that the original two prices stay unchanged.

## Interview questions

> [!interview] When would you remove this inheritance relationship?
> If Express gets an independent tariff, making it inherit Ground creates accidental dependence on future Ground changes. Have both supply the quote operation and give each its own calculation.

## Quiz

- [OOP pillar 3: lookup, constructors and overriding](/practice/quiz/oop-inheritance-lookup-constructors/)
- [OOP pillar 4: polymorphism concepts and code](/practice/quiz/oop-polymorphism-concepts/)

## Cheat sheet

- **Inheritance** — A subclass can specialize an operation inherited from its base.
- **Override** — The derived service supplies its own implementation.
- **Polymorphism** — The receiver decides which implementation runs at runtime.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Discounts and Polymorphism | Beginner | [Solve it now](/practice/code/oop-discount-polymorphism/) |
| Overriding: The Base Class Calls the Subclass | Beginner | [Solve it now](/practice/code/override-late-binding-pay/) |
| Vehicle, Car and Bike | Beginner | [Solve it now](/practice/code/oop-vehicle-super/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lookup, Constructors & Overriding](../../../lld/31-oop-pillar-3-inheritance/01-lookup-constructors-and-overriding/README.md).

## Next

Previous: [Access Modifiers and Constructors](../03-access-modifiers-and-constructors/README.md) · Next: [Interfaces, Abstract Classes and Static](../05-interfaces-abstract-classes-and-static/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
