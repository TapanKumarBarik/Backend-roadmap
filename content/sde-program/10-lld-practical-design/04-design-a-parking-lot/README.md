# Design a Parking Lot

<!-- hero: lld -->
**Track 10: LLD: Practical Software Engineering and Design · Lecture 123 of 182 · Day 137** · Prerequisites: [Code Tic-Tac-Toe](../03-code-tic-tac-toe/README.md).

> **Shared workbook** [Objects, games and parking · PDF](/notes/sde-program/10-lld-practical-design/01-how-to-approach-design-problems-design-a-pen.pdf) · See case 04, “One large bay, two arriving vehicles”.

> [!sixty]
> 1. **Capacity.** A spot accepts vehicles up to its size.
> 2. **Policy.** Rank compatible bays by distance or smallest fit.
> 3. **Claim.** Reserve a selected bay before issuing a ticket.
> 4. **Watch for this.** A policy receives a snapshot. Selecting a candidate gives no guarantee that it is still free when the gate acts.
> 5. **Try it.** Run the same arrivals against two policies. A compact car needs size 1 and a van needs size 2.

## Roadmap

A compact car approaches a garage. A large bay is five metres away and a compact bay is nine metres away. A van arrives immediately afterward. Decide whether the four metres saved now are worth refusing the van.

After this lecture you will be able to do four things.

- Compare two allocation policies.
- Link each visit to a ticket.
- Resolve competing claims.
- Choose a tie-break rule.

> [!key] A parking strategy ranks eligible bays. A successful claim ties one available bay to one open ticket, even when gates compete.

## Full lessons and diagrams

- [Thread-Safe Parking Lot](../../../lld/12-parking-lot-and-elevator/01-parking-lot-thread-safe/README.md)
- [Strategy](../../../lld/25-design-patterns-one-at-a-time/15-strategy/README.md)
- [Concurrency-Safe Design — Races, Locks, Deadlock and Lock Striping](../../../lld/10-concurrency-safe-design/README.md)

## One large bay, two arriving vehicles

Model vehicle size 1 for a car and 2 for a van. C1 fits size 1 and L1 fits size 2. The lot owns availability, the policy ranks candidates and a ticket records one visit. Payment belongs to that visit. A registration plate can appear on many tickets over time, so the plate alone cannot identify a past exit.

![Reserving the compact bay for the car leaves room for the van.](images/case.svg)

*Reserving the compact bay for the car leaves room for the van.*

### By hand

| Policy | Car | Van |
| --- | --- | --- |
| Nearest first | L1 | Full |
| Smallest fit first | C1 | L1 |

Can the lot report full while the display still shows a free bay?

<details><summary>Check your reasoning</summary>

Yes. Under nearest-first the compact bay remains free but cannot accept the van. Show availability by vehicle class or explain which size was requested.

</details>

### How it works

For a single gate, filter by capacity then take the minimum rank. A scan costs O(s) for s bays. With several gates, both can propose C1 at once. The owner must conditionally change free to occupied and issue the ticket together. If another gate wins, read fresh availability and try another suitable bay.

### Run the example

Run the same arrivals against two policies. A compact car needs size 1 and a van needs size 2.

````carousel

```python
def park(score):
    free = [("L1", 2, 5), ("C1", 1, 9)]
    for size in [1, 2]:
        fits = [s for s in free if s[1] >= size]
        if not fits:
            print("full")
            continue
        spot = min(fits, key=score)
        free.remove(spot)
        print(spot[0])

park(lambda s: s[2])
park(lambda s: (s[1], s[2]))
```

```text
L1
full
C1
L1
```

<!-- slide -->

```javascript
function park(score) {
  const free = [["L1", 2, 5], ["C1", 1, 9]];
  for (const size of [1, 2]) {
    const fits = free.filter(s => s[1] >= size);
    if (!fits.length) {
      console.log("full");
      continue;
    }
    const spot = fits.sort(score)[0];
    free.splice(free.indexOf(spot), 1);
    console.log(spot[0]);
  }
}

park((a, b) => a[2] - b[2]);
park((a, b) => a[1] - b[1] || a[2] - b[2]);
```

```text
L1
full
C1
L1
```

````

> [!pitfall] A policy receives a snapshot. Selecting a candidate gives no guarantee that it is still free when the gate acts.

## Practice

Would a smallest-fit strategy always be the best customer experience?

<details><summary>Reveal the answer</summary>

No. If vans never arrive and walking distance dominates, nearest-first may be preferable. Preserve eligibility as a rule and make ranking a separate decision.

</details>

## Project

Add two equal-sized bays at equal distance. Define a stable tie-break using the bay ID. Then simulate two proposals for one bay and give only one caller a ticket.

## Interview questions

> [!interview] Which data must survive a process restart?
> Persist open tickets, spot ownership and payment outcomes. Rebuild display counts from authoritative assignments. A count alone cannot tell a driver which ticket owns a bay.

## Quiz

- [LLD: thread-safe parking lot](/practice/quiz/lld-thread-safe-parking-lot/)
- [Design patterns: Strategy](/practice/quiz/lld-pattern-strategy/)

## Glossary and cheat sheet

- **Capacity** — A spot accepts vehicles up to its size.
- **Policy** — Rank compatible bays by distance or smallest fit.
- **Claim** — Reserve a selected bay before issuing a ticket.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Parking Level: Atomic Best-Fit Reserve | Intermediate | [Solve it now](/practice/code/parking-level-best-fit/) |
| Parking Lot, Step 1: Spots and Fees | Intermediate | [Solve it now](/practice/code/lld-parking-lot-1/) |
| Parking Lot, Step 2: Swap the Pricing | Intermediate | [Solve it now](/practice/code/lld-parking-lot-2/) |

## Go deeper on the site

- [Track 10 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Thread-Safe Parking Lot](../../../lld/12-parking-lot-and-elevator/01-parking-lot-thread-safe/README.md).

## Next

Previous: [Code Tic-Tac-Toe](../03-code-tic-tac-toe/README.md) · Next: [Code a Parking Lot (MVC)](../05-code-a-parking-lot/README.md) · Track overview: [Track: LLD: Practical Software Engineering and Design](../README.md)
