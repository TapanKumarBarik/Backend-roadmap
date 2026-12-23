# SOLID 1: Single Responsibility and Open-Closed

<!-- hero: lld -->
**Track 09: LLD: Object-Oriented Design and Analysis · Lecture 114 of 182 · Day 105 · Day 124** · Prerequisites: [Method Overloading and Overriding](../06-method-overloading-and-overriding/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/09-lld-object-oriented-design/07-solid-1-single-responsibility-and-open-closed.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **SRP.** Group behavior that changes for the same business reason.
> 2. **OCP.** Extend a stable calculation through an explicit variation point.
> 3. **Policy.** Give each fee a clear input, output and place in the calculation.
> 4. **Watch for this.** An extension point that requires editing the calculator’s type switch for every fee still concentrates changes in the calculator.
> 5. **Try it.** Keep the receipt independent of the list of fees. Remove the second fee and predict the output.

## Roadmap

Finance adds a weekend fee. The warehouse also wants wider receipt margins. Both requests land in the same 200-line checkout method. Separate the changes before introducing a pattern.

> [!key] The receipt should describe an agreed price. Keeping calculation separate lets a new surcharge change the amount without changing how the receipt is printed.

## Full lessons and diagrams

- [Single Responsibility Principle (SRP)](../../../lld/34-solid-in-depth/01-single-responsibility-principle/README.md)
- [Open/Closed Principle (OCP)](../../../lld/34-solid-in-depth/02-open-closed-principle/README.md)
- [SOLID Refactoring Drills](../../../lld/34-solid-in-depth/06-solid-refactoring-drills/README.md)

## Change the rate without changing the receipt

Start by recording today’s receipt for a 501 g parcel. Extract a rate function that returns cents, a formatter that consumes the total and a writer that sends the text to a device. The calculator now has one reason to change. It can still contain several methods that enforce the same pricing policy.

![Independent fees accumulate before formatting.](images/case.svg)

*Independent fees accumulate before formatting.*

### By hand

| Step | Change in cents | Running total |
| --- | --- | --- |
| Ground charge | 100 | 100 |
| Weekend fee | 20 | 120 |
| Remote fee | 30 | 150 |

If a new rural fee is additive, which part should stay unchanged?

<details><summary>Check your reasoning</summary>

The summing loop and receipt formatter stay unchanged. Register the new policy at assembly time. The fee returns a delta in cents and gets the same input as its peers.

</details>

### How it works

A policy list is useful because new additive fees keep arriving. A single stable rule would be easier as a direct call. Define whether each policy sees the original parcel or a running subtotal. Here policies return independent amounts. A percentage discount on the current total needs a different contract and an explicit order.

### Run the example

Keep the receipt independent of the list of fees. Remove the second fee and predict the output.

````carousel

```python
def weekend(day):
    return 20 if day in ("Sat", "Sun") else 0

def remote(day):
    return 30  # This route is always remote.

def total(base, day, fees):
    return base + sum(f(day) for f in fees)

def receipt(cents):
    return "Total " + str(cents) + " cents"

print(receipt(total(100, "Sat", [weekend, remote])))
print(receipt(total(100, "Mon", [weekend, remote])))
```

```text
Total 150 cents
Total 130 cents
```

<!-- slide -->

```javascript
function weekend(day) {
  return ["Sat", "Sun"].includes(day) ? 20 : 0;
}
function remote(day) {
  return 30; // This route is always remote.
}
function total(base, day, fees) {
  return fees.reduce((sum, fee) => sum + fee(day), base);
}
function receipt(cents) {
  return "Total " + cents + " cents";
}

console.log(receipt(total(100, "Sat", [weekend, remote])));
console.log(receipt(total(100, "Mon", [weekend, remote])));
```

```text
Total 150 cents
Total 130 cents
```

````

> [!pitfall] An extension point that requires editing the calculator’s type switch for every fee still concentrates changes in the calculator.

## Practice

Apply a 50% discount and a 20-cent fee to a 100-cent base. Does order matter?

<details><summary>Reveal the answer</summary>

Discount then fee gives 70. Fee then discount gives 60. Make the business order explicit and test it before adopting an ordered pipeline.

</details>

## Project

Extract the formatter, add a new 15-cent fee and preserve the old output when the new fee is absent. Write a test that changes presentation without changing totals.

## Interview questions

> [!interview] Does the open-closed principle forbid edits to existing code?
> No. It protects a chosen stable behavior against a likely kind of change. Wiring, corrections and changes to the business contract can still require edits.

## Quiz

- [SRP: Single Responsibility Principle](/practice/quiz/srp-single-responsibility/)
- [SOLID in depth: open/closed](/practice/quiz/solid-in-depth-ocp/)

## Cheat sheet

- **SRP** — Group behavior that changes for the same business reason.
- **OCP** — Extend a stable calculation through an explicit variation point.
- **Policy** — Give each fee a clear input, output and place in the calculation.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| SRP: Find the Hidden Classes by the Fields They Share | Advanced | [Solve it now](/practice/code/srp-cohesion-groups/) |
| OCP: A Validator You Extend by Adding a Check | Beginner | [Solve it now](/practice/code/ocp-validator-pipeline/) |
| OCP: A Rule Engine Ordered by Priority | Advanced | [Solve it now](/practice/code/ocp-priority-rule-engine/) |

## Go deeper on the site

- [Track 09 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Single Responsibility Principle (SRP)](../../../lld/34-solid-in-depth/01-single-responsibility-principle/README.md).

## Next

Previous: [Method Overloading and Overriding](../06-method-overloading-and-overriding/README.md) · Next: [SOLID 2: Liskov, Interface Segregation and Dependency Inversion](../08-solid-2-liskov-interface-segregation-and-dependency-inversio/README.md) · Track overview: [Track: LLD: Object-Oriented Design and Analysis](../README.md)
