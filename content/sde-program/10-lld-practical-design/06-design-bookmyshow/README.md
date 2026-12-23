# Design BookMyShow

<!-- hero: lld -->
**Track 10: LLD: Practical Software Engineering and Design · Lecture 125 of 182 · Day 139** · Prerequisites: [Code a Parking Lot (MVC)](../05-code-a-parking-lot/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/10-lld-practical-design/06-design-bookmyshow.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Inventory.** Identify a seat by show and seat ID.
> 2. **Hold.** Reserve every requested seat until a fixed deadline.
> 3. **Booking.** Confirm the owner’s active hold once payment succeeds.
> 4. **Watch for this.** A cache can display availability. It cannot prove ownership at confirmation time. An expired hold can already have a different owner.
> 5. **Try it.** Two customers want adjacent seats. After the second request fails, check who owns A3.

## Roadmap

Ana selects A1 and A2. Bo has an older screen showing A2 and A3 as free. Both press Continue. Selling A2 twice is bad. Holding just A3 for Bo also breaks the promise that a group can sit together.

After this lecture you will be able to do four things.

- Identify show-specific inventory.
- Claim a whole group.
- Handle stale availability.
- Explain a late payment.

> [!key] Treat each show and seat as one inventory item. Hold a group together and verify current ownership before confirming it.

## Full lessons and diagrams

- [Movie Ticket Booking: Seat Holds and Optimistic Locking](../../../lld/16-movie-ticket-booking/README.md)
- [Concurrency-Safe Design — Races, Locks, Deadlock and Lock Striping](../../../lld/10-concurrency-safe-design/README.md)
- [State](../../../lld/25-design-patterns-one-at-a-time/19-state/README.md)

## Can two friends still sit together?

Separate the physical auditorium from its showtimes. A2 at 18:00 and A2 at 21:00 are independent inventory records. A customer can browse stale availability, but a hold must recheck the current state. A group request either owns the whole set or leaves the inventory as it found it.

![Bo requests A2 and A3 together. The conflict on A2 leaves A3 free.](images/case.svg)

*Bo requests A2 and A3 together. The conflict on A2 leaves A3 free.*

### By hand

| Request | A1 | A2 | A3 |
| --- | --- | --- | --- |
| Start | Free | Free | Free |
| Ana holds A1 A2 | Ana | Ana | Free |
| Bo tries A2 A3 | Ana | Ana | Free |

What if Bo supplies A3 first?

<details><summary>Check your reasoning</summary>

A3 must still be free after failure. A loop that claims as it checks could strand A3 before discovering the conflict at A2. Check the complete set before writing in a serial model.

</details>

### How it works

The example isolates the all-or-nothing rule in one process. With concurrent writers, begin a transaction, lock the requested inventory rows in a consistent order, verify every row and write one hold ID and deadline across the set. Commit before calling a payment provider. Other writers must follow the same coordination rule.

### Run the example

Two customers want adjacent seats. After the second request fails, check who owns A3.

````carousel

```python
owners = {}

def claim(user, seats):
    if not seats or len(set(seats)) != len(seats):
        return "invalid"
    if any(s in owners for s in seats):
        return "blocked"
    for seat in seats:
        owners[seat] = user
    return "held"

print(claim("Ana", ["A1", "A2"]))
print(claim("Bo", ["A2", "A3"]))
print(owners.get("A3", "free"))
```

```text
held
blocked
free
```

<!-- slide -->

```javascript
const owners = new Map();

function claim(user, seats) {
  if (!seats.length || new Set(seats).size !== seats.length) {
    return "invalid";
  }
  if (seats.some(s => owners.has(s))) return "blocked";
  for (const seat of seats) owners.set(seat, user);
  return "held";
}

console.log(claim("Ana", ["A1", "A2"]));
console.log(claim("Bo", ["A2", "A3"]));
console.log(owners.get("A3") ?? "free");
```

```text
held
blocked
free
```

````

> [!pitfall] A cache can display availability. It cannot prove ownership at confirmation time. An expired hold can already have a different owner.

## Practice

Two shows share the same physical A2. Should they share the same hold record?

<details><summary>Reveal the answer</summary>

No. The pair of show ID and seat ID identifies each sellable unit. A confirmed evening booking should leave the matinee available.

</details>

## Project

Add a second show and hold A2 in both. Reject an entire request containing a nonexistent seat. Test overlapping groups in both request orders.

## Interview questions

> [!interview] What should happen when payment succeeds after the hold expires?
> Check the booking record and current ownership. Never give away the new customer’s seat. If the old payment was captured and cannot be fulfilled, record a refund or reconciliation task keyed to that payment.

## Quiz

- [LLD: movie ticket booking holds](/practice/quiz/lld-movie-ticket-booking-holds/)
- [Database transactions and isolation levels](/practice/quiz/database-transactions-and-isolation-levels/)

## Glossary and cheat sheet

- **Inventory** — Identify a seat by show and seat ID.
- **Hold** — Reserve every requested seat until a fixed deadline.
- **Booking** — Confirm the owner’s active hold once payment succeeds.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Claim Seats: Sorted, Versioned, All or Nothing | Advanced | [Solve it now](/practice/code/all-or-nothing-seat-claim/) |
| Classes: A Seat That Equals Another Seat | Intermediate | [Solve it now](/practice/code/class-seat-value-equality/) |
| Lazy Expiry: Correct Without the Sweeper | Intermediate | [Solve it now](/practice/code/seat-expiry-sweeper/) |

## Go deeper on the site

- [Track 10 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Movie Ticket Booking: Seat Holds and Optimistic Locking](../../../lld/16-movie-ticket-booking/README.md).

## Next

Previous: [Code a Parking Lot (MVC)](../05-code-a-parking-lot/README.md) · Next: [Code BookMyShow](../07-code-bookmyshow/README.md) · Track overview: [Track: LLD: Practical Software Engineering and Design](../README.md)
