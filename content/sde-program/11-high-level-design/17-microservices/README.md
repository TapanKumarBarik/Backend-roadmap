# Microservices

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 145 of 182 · Day 165** · Prerequisites: [Case Study: Design Hotstar](../16-case-study-design-hotstar/README.md).

> **Shared workbook** [Location, delivery and reservations · PDF](/notes/sde-program/11-high-level-design/13-s3-and-quadtrees.pdf) · See case 17, “An order commits and its notification disappears”.

> [!sixty]
> 1. **Boundary.** Give one service ownership of an order and its state changes.
> 2. **Outbox.** Commit an event record alongside the order.
> 3. **Consumer.** Apply each event once to the local effect it controls.
> 4. **Watch for this.** A new service that must join another service’s private tables on every request still shares its schema and failure modes.
> 5. **Try it.** An outbox relay retries after a lost acknowledgement. Count each unique order event once in this in-memory projection.

## Roadmap

Checkout writes an order and then calls a notification service. The process stops between those steps. A customer can see the order but receives no confirmation. Moving the call earlier creates the opposite failure.

After this lecture you will be able to do four things.

- Identify a service boundary.
- Select a communication style.
- Trace outbox recovery.
- Deduplicate effects.

> [!key] A transactional outbox preserves the intent to publish when an order commits. Consumers must still handle redelivery after a lost acknowledgement.

## Full lessons and diagrams

- [Monolith vs Microservices: When NOT to Split (Distributed Monolith Trap)](../../../system-design/12-architecture-patterns/01-monolith-vs-microservices/README.md)
- [Sync vs Async Communication in Microservices (REST, gRPC, Events)](../../../system-design/12-architecture-patterns/06-sync-vs-async-communication-in-microservices/README.md)
- [Transactional Outbox Pattern: Fixing the Dual-Write Problem](../../../system-design/10-messaging/15-transactional-outbox-pattern/README.md)

## An order commits and its notification disappears

Begin with a modular monolith when one deployment and database transaction meet the requirements. Extract a component when independent scaling, ownership or release cadence justify the network and recovery cost. For a notification workflow, let checkout confirm the order without waiting for email. The customer needs a durable order ID immediately.

![The relay can retry without adding the order amount twice.](images/case.svg)

*The relay can retry without adding the order amount twice.*

### By hand

| Step | Durable state | Recovery |
| --- | --- | --- |
| Commit | Order and outbox row | Relay can resume |
| Publish | Message may be delivered | Retry on uncertainty |
| Consume | Event ID and effect | Skip duplicates |

What happens if the relay publishes successfully and crashes before marking the row sent?

<details><summary>Check your reasoning</summary>

It can publish the same event again. Keep the event ID stable. A consumer can apply a local update and save that ID together, then ignore a repeated delivery.

</details>

### How it works

Use synchronous communication when the caller genuinely needs an immediate result. Use events when work can complete later. The code models an order-value projection in one process. Persist the deduplication record and change atomically for recovery. Email is external, so a local database transaction alone cannot guarantee one delivery.

### Run the example

An outbox relay retries after a lost acknowledgement. Count each unique order event once in this in-memory projection.

````carousel

```python
seen = set()
total = 0
for key, cents in [("e1", 90), ("e1", 90), ("e2", 40)]:
    if key not in seen:
        seen.add(key)
        total += cents
    print(key, total)
```

```text
e1 90
e1 90
e2 130
```

<!-- slide -->

```javascript
const seen = new Set();
let total = 0;
for (const [key, cents] of [["e1", 90], ["e1", 90], ["e2", 40]]) {
  if (!seen.has(key)) {
    seen.add(key);
    total += cents;
  }
  console.log(key, total);
}
```

```text
e1 90
e1 90
e2 130
```

````

> [!pitfall] A new service that must join another service’s private tables on every request still shares its schema and failure modes.

## Practice

What if the same event ID arrives with a different amount?

<details><summary>Reveal the answer</summary>

Treat it as a producer conflict. Compare the immutable payload with the saved version and raise an alert instead of silently applying or discarding the change.

</details>

## Project

Add a crash after publication and a second crash before consumer acknowledgement. Replay both and verify that the projected total remains 130 cents.

## Interview questions

> [!interview] How do you decide whether extraction helped?
> Compare release independence, incident impact and tail latency against the cost of deployments, retries and tracing. A simpler boundary within one process can be the better outcome.

## Quiz

- [Monolith vs Microservices](/practice/quiz/arch-monolith-vs-microservices/)
- [Sync vs Async Communication in Microservices](/practice/quiz/arch-sync-vs-async-communication-in-microservices/)

## Glossary and cheat sheet

- **Boundary** — Give one service ownership of an order and its state changes.
- **Outbox** — Commit an event record alongside the order.
- **Consumer** — Apply each event once to the local effect it controls.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Transactional Outbox | Intermediate | [Solve it now](/practice/code/transactional-outbox/) |
| Saga Runner | Intermediate | [Solve it now](/practice/code/saga-runner/) |
| Resilient Circuit Breaker State Machine | Intermediate | [Solve it now](/practice/code/circuit-breaker-state-machine/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Monolith vs Microservices: When NOT to Split (Distributed Monolith Trap)](../../../system-design/12-architecture-patterns/01-monolith-vs-microservices/README.md).

## Next

Previous: [Case Study: Design Hotstar](../16-case-study-design-hotstar/README.md) · Next: [Case Study: Design IRCTC](../18-case-study-design-irctc/README.md) · Track overview: [Track: High-Level Design](../README.md)
