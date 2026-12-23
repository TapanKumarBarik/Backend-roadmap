# Case Study: Design IRCTC

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 146 of 182 · Day 166** · Prerequisites: [Microservices](../17-microservices/README.md).

> **Shared workbook** [Location, delivery and reservations · PDF](/notes/sde-program/11-high-level-design/13-s3-and-quadtrees.pdf) · See case 18, “One train berth, three journey legs”.

> [!sixty]
> 1. **Inventory.** Identify the train run, date, class, berth and occupied legs.
> 2. **Hold.** Claim every requested leg together for a bounded interval.
> 3. **Waitlist.** Recheck the whole requested journey when capacity changes.
> 4. **Watch for this.** A waiting-room token controls access to the booking service. It gives no guarantee of a particular seat.
> 5. **Try it.** One berth serves three legs. Use half-open stop ranges and reject an overlapping request without modifying any leg.

## Roadmap

A train stops at A, B, C and D. One passenger books A to C. Another asks for B to D. A third asks for C to D. In this IRCTC-style design exercise, decide who can share the berth before considering a traffic surge.

After this lecture you will be able to do four things.

- Represent journey legs.
- Protect contiguous capacity.
- Separate admission from inventory.
- Promote a waiting passenger.

> [!key] A train reservation covers a set of consecutive journey legs. A conditional group hold protects the whole route and permits reuse at a shared stop.

## Full lessons and diagrams

- [Ticket Booking System: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/14-ticket-booking-system/README.md)
- [Lesson 11: Database Locks & Deadlocks — Shared vs Exclusive, Lock Ordering](../../../system-design/04-databases/11-database-locks-deadlocks/README.md)
- [Lesson 15: Backpressure — Bounded Queues, 429/503 & Retry-After Explained](../../../system-design/08-performance-and-traffic/15-backpressure/README.md)

## One train berth, three journey legs

Index the stops from 0 through 3. Represent a journey as a half-open interval. A to C uses legs 0 and 1, while C to D uses only 2. A berth can serve both because the first passenger leaves at C. Assume independent requests and a policy that allows a shorter free segment to be sold while a longer request waits.

![A to C and C to D can share a berth. B to D conflicts on the middle leg.](images/case.svg)

*A to C and C to D can share a berth. B to D conflicts on the middle leg.*

### By hand

| Request | Legs needed | Result |
| --- | --- | --- |
| A to C | 0 and 1 | Book |
| B to D | 1 and 2 | Wait |
| C to D | 2 | Book |

If A to C is canceled after C to D is sold, can the waiting B to D passenger move immediately?

<details><summary>Check your reasoning</summary>

No. Leg 1 becomes free but leg 2 is still occupied. A count of canceled tickets cannot represent contiguous availability.

</details>

### How it works

Absorb a sale opening with admission control and a bounded queue. Serve timetable searches from replicas, but make the final hold conditional on every leg being free. Reserve all required rows in a stable order within one transaction. Keep the payment call outside the lock. Confirm only a live hold and reconcile late charges.

### Run the example

One berth serves three legs. Use half-open stop ranges and reject an overlapping request without modifying any leg.

````carousel

```python
taken = set()
for start, end in [(0, 2), (1, 3), (2, 3)]:
    legs = set(range(start, end))
    ok = taken.isdisjoint(legs)
    if ok:
        taken.update(legs)
    print(start, end, "book" if ok else "wait")
```

```text
0 2 book
1 3 wait
2 3 book
```

<!-- slide -->

```javascript
const taken = new Set();
for (const [start, end] of [[0, 2], [1, 3], [2, 3]]) {
  const legs = Array.from({length: end - start}, (_, i) => start + i);
  const ok = legs.every(i => !taken.has(i));
  if (ok) for (const leg of legs) taken.add(leg);
  console.log(start, end, ok ? "book" : "wait");
}
```

```text
0 2 book
1 3 wait
2 3 book
```

````

> [!pitfall] A waiting-room token controls access to the booking service. It gives no guarantee of a particular seat.

## Practice

What changes if strict first-in-first-out applies to the waitlist?

<details><summary>Reveal the answer</summary>

A blocked long journey can delay a shorter one that fits. State whether the business values strict order or utilization and record why any waiting request was bypassed.

</details>

## Project

Add two berths and cancel one journey. Promote the earliest eligible waiting request only if a single berth covers its entire route. Test a duplicate promotion event.

## Interview questions

> [!interview] How do you handle two retries after a payment timeout?
> Look up the stable booking and payment references. Return the recorded outcome or a pending state while resolving the original payment. Never sell the same legs again on the strength of a timeout alone.

## Quiz

- [Ticket Booking System](/practice/quiz/sdp-ticket-booking-system/)
- [Database Locks & Deadlocks](/practice/quiz/db-database-locks-deadlocks/)

## Glossary and cheat sheet

- **Inventory** — Identify the train run, date, class, berth and occupied legs.
- **Hold** — Claim every requested leg together for a bounded interval.
- **Waitlist** — Recheck the whole requested journey when capacity changes.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Claim Seats: Sorted, Versioned, All or Nothing | Advanced | [Solve it now](/practice/code/all-or-nothing-seat-claim/) |
| Lazy Expiry: Correct Without the Sweeper | Intermediate | [Solve it now](/practice/code/seat-expiry-sweeper/) |
| Idempotency Key Store | Intermediate | [Solve it now](/practice/code/idempotency-key-store/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Ticket Booking System: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/14-ticket-booking-system/README.md).

## Next

Previous: [Microservices](../17-microservices/README.md) · Track overview: [Track: High-Level Design](../README.md)
