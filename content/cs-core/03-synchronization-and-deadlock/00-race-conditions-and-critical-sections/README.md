# Race Conditions and Critical Sections

Two requests concurrently update the same inventory row. Each reads 5, subtracts 1, and writes 4, so one decrement disappears. This is a race: the result depends on an interleaving of operations.

<!-- hero: program -->

**Track 03: Synchronization and Deadlock · Lecture 18 of 65** · Prerequisites: the CS Core overview

> [!sixty]
> - **Core idea:** Mutual exclusion protects the invariant across the complete read-modify-write sequence..
> - **Useful model:** Make the shared operation atomic with one lock. State the invariant first, then identify every read and write that can break it.
> - **Main risk:** Lost update: two writes derived from the same old value overwrite each other.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Mutual exclusion protects the invariant across the complete read-modify-write sequence.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/03-synchronization-and-deadlock/00-race-conditions-and-critical-sections.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Mutual exclusion protects the invariant across the complete read-modify-write sequence..** A critical section is the part that accesses shared mutable state.

## A concrete situation

Two requests concurrently update the same inventory row. Each reads 5, subtracts 1, and writes 4, so one decrement disappears. This is a race: the result depends on an interleaving of operations. A critical section is the part that accesses shared mutable state. Correctness requires mutual exclusion, progress, and bounded waiting under stated assumptions. The lock must cover the full read-modify-write operation; protecting only the final write is too late.

```mermaid
flowchart TD
  A[Workers read shared value] --> B[Both compute update] --> C[Writes overlap] --> D[Invariant breaks]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Trace the lost update

Suppose stock begins at 5. A decrement is not one indivisible event: conceptually it loads the value, calculates a new value, and stores it. One legal interleaving is: A reads 5; B reads 5; A calculates 4; B calculates 4; A writes 4; B writes 4. Two reservations completed, but the stored result reflects one decrement. The key invariant is that each successful reservation changes stock exactly once and stock never becomes negative.

A mutex can make this read-check-write sequence indivisible to other handlers in one process. That may still be insufficient in a distributed service: two server instances have independent mutexes. If the shared state lives in a database, use a transaction or conditional update that enforces the invariant at that shared storage boundary. Race conditions are about the correctness of a set of operations, not about whether the bug is easy to reproduce. Identify every reader and writer, then place the synchronization boundary around the whole invariant-preserving operation.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
let stock = 5;
const a = stock;
const b = stock;
stock = a - 1;
stock = b - 1;
console.log("stock after lost update:", stock);
```

Verified output:

```text
stock after lost update: 4
```

Correctness requires mutual exclusion, progress, and bounded waiting under stated assumptions. The lock must cover the full read-modify-write operation; protecting only the final write is too late.

> [!model]
> Make the shared operation atomic with one lock. State the invariant first, then identify every read and write that can break it.

> [!pitfall]
> **Common mistake:** Treating a single source-code statement as automatically indivisible. A high-level increment commonly expands to load, add, and store. Lost update: two writes derived from the same old value overwrite each other.

## Practice

**Scenario:** Two requests concurrently update the same inventory row. Each reads 5, subtracts 1, and writes 4, so one decrement disappears. This is a race: the result depends on an interleaving of operations.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Make the shared operation atomic with one lock. State the invariant first, then identify every read and write that can break it. The read-check-decrement-write sequence, because the invariant depends on those steps acting as one operation.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What is the critical section in a stock decrement?**
>
> The read-check-decrement-write sequence, because the invariant depends on those steps acting as one operation.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why can an unsynchronized increment lose an update?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Both workers can read the same old value and later store the same incremented value.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Mutual exclusion:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/)
- [Track overview](../README.md)

## Next

Continue with [next lesson](../01-locks-and-atomic-instructions/README.md).

# Supplementary Study Notes

## Extended analysis: where should the invariant live?

In a single-process worker pool, a mutex can serialize updates to an in-memory counter. But backend inventory often has multiple service instances. Each process-local mutex protects only its own memory; it cannot coordinate with other hosts. Put the invariant at the authoritative shared boundary: for example, update one database row only if available_quantity is still at least the requested amount, and check whether exactly one row changed. This is a form of optimistic concurrency control: the storage layer performs the condition and write as one transaction.

The choice depends on where the contested state lives. A lock is effective for a short in-memory critical section with participants in one process. A database transaction is needed when separate processes share durable state. A distributed lock adds its own failure modes: leases can expire, owners can pause, and network partitions can delay release, so it does not automatically replace a transactional invariant.

### A second failure: check then act

A request that checks "stock > 0" and then decrements in two separate operations can oversell even if the decrement itself is atomic. The condition and state change must be one indivisible decision. Write down the invariant as a predicate before selecting a primitive; then ask whether all callers share the same primitive and storage boundary.

## Trace a conditional reservation

Let `available` be 1 and let requests A and B each reserve one unit. A safe database operation expresses both the test and update together: decrement only when `available >= 1`, then inspect the affected-row count. The database serializes conflicting updates to the same row. One request changes 1 to 0 and succeeds; the other observes that its condition is false and changes nothing. This is stronger than reading 1 into application memory, checking it, and later issuing an unconditional write.

If reservation also inserts an order row, the decrement and insert should commit or roll back together. A timeout after commit creates a different ambiguity: the client may retry although the first request succeeded. Give the operation an idempotency key or queryable reservation identity so a retry does not consume inventory twice. This separates concurrency safety from retry safety; both matter for a correct backend workflow.

## Cheat Sheet

> [!cheatsheet]
> Race Conditions and Critical Sections — Master Cheat Sheet
>
> ### Core terms
> - Mutual exclusion protects the invariant across the complete read-modify-write sequence
>
> ### Rule to remember
> Mutual exclusion protects the invariant across the complete read-modify-write sequence.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
