# OOP and Design Principles

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 109 of 182 · Day 103** · Prerequisites: [Introduction to OOP and LLD](../01-introduction-to-oop-and-lld/README.md).

> **Shared workbook** [Objects and dispatch · PDF](/notes/sde-program/09-lld-object-oriented-design/01-introduction-to-oop-and-lld.pdf) · See case 02, “One tariff, two screens”.

> [!sixty]
> 1. **Cohesion.** Keep the weight bands and their prices together.
> 2. **Coupling.** Let each screen depend on a price result instead of the other screen.
> 3. **DRY.** Give one business rule a single owner.
> 4. **Watch for this.** Two formulas that happen to use 500 today may change independently. Ask who owns the number before merging them.
> 5. **Try it.** Try a weight just below, at and just above the band edge. Inputs are positive whole grams.

## Roadmap

Checkout says 100 cents for a 1,000 g parcel. The receipt says 150. Both teams copied the tariff and only checkout received the last price change. Where should the calculation live?

> [!key] High cohesion keeps changes to a tariff together. Low coupling lets checkout and receipt formatting evolve without either knowing the other’s implementation.

## Full lessons and diagrams

- [Core Design Principles — DRY, KISS, YAGNI, Law of Demeter](../../../lld/05-core-design-principles/README.md)
- [Coupling, Cohesion and SOLID as Interview Answers](../../../lld/24-oop-interview-questions/09-coupling-cohesion-and-solid-as-answers/README.md)

## One tariff, two screens

The tariff charges 50 cents for each started 500 g. A 501 g parcel occupies two bands. Both consumers need the same rounding rule, even though one shows a button and the other prints a line. Pulling the button code into a shared base screen would tie unrelated changes together.

![At 501 g the parcel enters a second band. The third starts at 1,001 g.](images/case.svg)

*At 501 g the parcel enters a second band. The third starts at 1,001 g.*

### By hand

| Grams | Bands | Cents |
| --- | --- | --- |
| 1 | 1 | 50 |
| 500 | 1 | 50 |
| 501 | 2 | 100 |
| 1000 | 2 | 100 |

What should 1,001 g cost, and which test would expose rounding down?

<details><summary>Check your reasoning</summary>

Three bands cost 150 cents. A check at 501 g distinguishes ceiling from floor division. Exact multiples alone would let the wrong implementation pass.

</details>

### How it works

For positive integer grams, add 499 and divide by 500 with integer rounding down. Keep this in one small function. KISS favors that readable calculation. YAGNI asks you to wait for a real second tariff before building a plugin loader. Once a sale is complete, store its agreed price so reprinting a receipt never uses a newer tariff.

### Run the example

Try a weight just below, at and just above the band edge. Inputs are positive whole grams.

````carousel

```python
def ground_cents(grams):
    return ((grams + 499) // 500) * 50

for grams in [499, 500, 501, 1001]:
    print(grams, ground_cents(grams))
```

```text
499 50
500 50
501 100
1001 150
```

<!-- slide -->

```javascript
function groundCents(grams) {
  return Math.ceil(grams / 500) * 50;
}

for (const grams of [499, 500, 501, 1001]) {
  console.log(grams, groundCents(grams));
}
```

```text
499 50
500 50
501 100
1001 150
```

````

> [!pitfall] Two formulas that happen to use 500 today may change independently. Ask who owns the number before merging them.

## Practice

Returns also cost 50 cents per band, but a different team sets that price. Should it call the outbound tariff?

<details><summary>Reveal the answer</summary>

Share the mathematical band counter if its meaning is identical. Keep the two rate policies separate so a return discount cannot change checkout.

</details>

## Project

Introduce a 75-cent band tomorrow. Reprint yesterday’s 501 g order for 100 cents and quote a fresh one for 150. Use one test for each time boundary.

## Interview questions

> [!interview] How can a team measure coupling during review?
> Walk through a price change and list the modules and tests that must move together. A change to the band size should affect the rate policy and its tests. Changing receipt typography should affect neither.

## Quiz

- [LLD: core design principles](/practice/quiz/lld-core-design-principles/)

## Cheat sheet

- **Cohesion** — Keep the weight bands and their prices together.
- **Coupling** — Let each screen depend on a price result instead of the other screen.
- **DRY** — Give one business rule a single owner.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Cohesion: Find the Hidden Classes | Advanced | [Solve it now](/practice/code/cohesion-find-responsibilities/) |
| Coupling: A Signup Service You Can Test | Intermediate | [Solve it now](/practice/code/coupling-signup-service/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Core Design Principles — DRY, KISS, YAGNI, Law of Demeter](../../../lld/05-core-design-principles/README.md).

## Next

Previous: [Introduction to OOP and LLD](../01-introduction-to-oop-and-lld/README.md) · Next: [Access Modifiers and Constructors](../03-access-modifiers-and-constructors/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
