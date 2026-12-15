# Semaphores and Mutexes

A bounded queue has a fixed number of slots. Producers must wait when it is full; consumers must wait when it is empty.

<!-- hero: program -->

**Track 03: Synchronization and Deadlock · Lecture 20 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Semaphores count availability.
> - **Useful model:** Use a mutex for exclusive access to shared queue state and semaphores for resource counts or event notifications. Define the initial permit count and every acquire/release pair.
> - **Main risk:** A semaphore is a counter of permits; a mutex is an ownership lock.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  mutexes serialize ownership.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/03-synchronization-and-deadlock/02-semaphores-and-mutexes.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Semaphores count availability.** A counting semaphore stores permits.

## A concrete situation

A bounded queue has a fixed number of slots. Producers must wait when it is full; consumers must wait when it is empty. A counting semaphore stores permits. A producer acquires an empty-slot permit before adding an item and releases a full-slot permit afterward. A consumer does the inverse. A mutex instead provides exclusive ownership around queue bookkeeping. These roles are related but not interchangeable.

```mermaid
flowchart TD
  A[Acquire empty-slot permit] --> B[Lock and enqueue] --> C[Unlock and signal full] --> D[Consumer removes item]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Derive the bounded-buffer protocol

For a queue with capacity N, initialize empty=N and full=0. A producer waits for an empty-slot permit before entering the short queue critical section. After insertion it signals one full-slot permit. A consumer waits for full, removes an item while holding the queue mutex, then signals empty. If queued items plus empty slots equals N, the semaphore counts match the queue's state, assuming no item is temporarily held outside it.

Permits represent capacity or work availability; the mutex protects the queue's pointers or array indices. These roles differ. If a producer holds the queue mutex while waiting for a full-slot permit, a consumer may need that same mutex to remove an item and signal progress. That incorrect acquisition order deadlocks. Acquire availability first, mutate under the mutex, release the mutex, and then publish the opposite permit. A semaphore permit has no inherent owner, while a mutex generally has an owner that must release it; that distinction affects cancellation and cleanup.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const capacity = 3;
let empty = capacity, full = 0;
function produce() { if (empty === 0) return false; empty--; full++; return true; }
function consume() { if (full === 0) return false; full--; empty++; return true; }
produce(); produce();
console.log("permits:", { empty, full });
```

Verified output:

```text
permits: { empty: 1, full: 2 }
```

A producer acquires an empty-slot permit before adding an item and releases a full-slot permit afterward. A consumer does the inverse. A mutex instead provides exclusive ownership around queue bookkeeping. These roles are related but not interchangeable.

> [!model]
> Use a mutex for exclusive access to shared queue state and semaphores for resource counts or event notifications. Define the initial permit count and every acquire/release pair.

> [!pitfall]
> **Common mistake:** Using one semaphore as both “there is work” and “the queue metadata is protected” makes the protocol hard to reason about and can permit concurrent corruption. A semaphore is a counter of permits; a mutex is an ownership lock.

## Semaphore permits are an accounting system

A counting semaphore represents a number of interchangeable permits. Acquiring one waits until a permit exists and then consumes it; releasing one adds a permit and may wake a waiter. A mutex is usually ownership-based and protects a critical section, while a semaphore can be signaled by a different thread from the one that acquired it. These contracts are not interchangeable. A semaphore is useful for limiting concurrent access to a pool of N connections, while a mutex protects the queue that stores those connections.

For a bounded buffer, let capacity be 4, `empty=4`, and `full=0`. A producer waits on `empty`, locks the queue, inserts an item, unlocks, then signals `full`. A consumer waits on `full`, locks, removes an item, unlocks, then signals `empty`. The semaphore counts reserve capacity and available items; the mutex protects the queue's internal structure. Reversing the order can deadlock: a producer that holds the queue mutex while waiting for an empty slot can prevent a consumer from acquiring that mutex to make space.

## Handle interruption, cancellation, and shutdown

Every permit acquired should have a clear matching release on all control paths. If a producer reserves a slot and then an exception occurs before insertion, it must return the permit. If it inserts an item and signals `full` before the item is visible under the queue lock, a consumer may wake and find nothing. Treat queue mutation and permit publication as one protocol and inspect the language's cancellation behavior at each wait.

Shutdown needs an explicit wakeup rule. One approach is to publish a closed flag under the queue mutex and signal all blocked consumers; they exit when the queue is empty and closed. A special sentinel item is another approach, but the number of sentinels must match the workers and the queue must have room to receive them. Tests should cover an empty queue, full queue, multiple producers, cancellation while waiting, consumer failure, and shutdown while both sides are blocked. Check the invariant `empty + full = capacity` outside in-flight operations.

## Use permits to model a real resource

Imagine a service with eight database connections. A counting semaphore initialized to eight represents the maximum number of concurrent borrowers. A caller acquires one permit before borrowing and releases it after returning the connection. If the caller releases too early, the count no longer represents actual availability and the service can exceed its limit. If an error path forgets to release, capacity leaks until the process restarts. Resource acquisition therefore needs a `finally` block, scope guard, or equivalent cleanup mechanism.

A semaphore does not identify which caller owns a permit. Some APIs allow a different thread to release it, which can be appropriate for producer-consumer handoff but dangerous for exclusive ownership. A mutex usually expresses ownership more clearly: the thread that locks it is responsible for unlocking it. Choose based on what the state means, rather than because both APIs can make a counter change atomically.

### Bound queues without losing work

For a bounded queue of capacity N, one common design tracks N empty slots and zero filled slots. A producer first claims an empty slot, inserts an item while holding the queue's mutex, then signals a filled slot. A consumer claims a filled slot, removes an item under the mutex, then signals an empty slot. The semaphore counts express availability; the mutex protects the queue's data structure.

The order matters when failures are possible. If a producer claims a slot and then fails before inserting, it must restore the permit. If a consumer is cancelled after taking an item but before acknowledging it, the application needs a policy for whether that work is retried or considered lost. Shutdown also needs a wakeup strategy so workers blocked forever on an empty queue can exit cleanly.

### Diagnose a permit leak under load

Suppose a service has eight permits and, after a burst, only five requests can acquire a connection even though monitoring shows no active query. Check every exit path between acquisition and release: timeout, cancellation, exception, connection validation failure, and client disconnect. A permit leak can make the pool appear smaller over time. Conversely, releasing before the connection is actually returned can let more callers enter than the pool can safely support.

Instrument the number of available permits, current holders, and time spent waiting. A rising wait duration with stable holder count suggests slow work while holding resources; a falling available count with no corresponding holders suggests broken accounting. Keep metrics low-cardinality and avoid logging sensitive connection details. A timeout can limit damage, but it should produce an explicit overload or failure result rather than silently continuing without the resource.

## Practice

**Scenario:** A bounded queue has a fixed number of slots. Producers must wait when it is full; consumers must wait when it is empty.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Use a mutex for exclusive access to shared queue state and semaphores for resource counts or event notifications. Define the initial permit count and every acquire/release pair. Yes. A counting semaphore can represent multiple interchangeable resources.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Can a semaphore have more than one permit?**
>
> Yes. A counting semaphore can represent multiple interchangeable resources.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why does a queue still need a mutex when it uses empty and full semaphores?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. The semaphores coordinate capacity and availability; the mutex protects the queue’s internal structure.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Counting semaphore:** the central state or rule being studied here.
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

Continue with [next lesson](../03-monitors-and-condition-variables/README.md).

# Supplementary Study Notes

## Extended analysis: semaphore counts as accounting

Consider capacity four and two queued items. The invariant is empty=2 and full=2. A producer that acquires empty but is cancelled before enqueueing has consumed a permit without adding an item; cleanup must restore the permit or the queue's accounting becomes wrong. Conversely, signaling full before the item is visible can wake a consumer that finds no item. The ordering is therefore part of correctness: acquire a capacity permit, mutate the queue under its mutex, unlock, then signal availability.

Semaphores can represent interchangeable resources such as a pool of four database connections. A caller acquires one permit before borrowing a connection and releases it after returning the connection. If the permit count is larger than the actual pool, the semaphore stops limiting access; if smaller, some capacity is unused. The counter is meaningful only when all acquire/release paths match the real resource lifecycle.

### What to test

Exercise empty and full queues, multiple waiters, cancellation, shutdown, and exceptions during item processing. Count permits and actual items at each transition. A test with one producer and one consumer does not expose every interleaving.

## Keep permits aligned with real resources

For a bounded queue of capacity four, let `empty` start at 4 and `full` at 0. A producer reserves an empty slot, enqueues while holding the queue mutex, and then publishes one full slot. A consumer reserves a full slot before removing an item, then releases one empty slot. If cancellation can occur between these steps, cleanup must return a reserved permit when the matching queue mutation did not happen.

This accounting view gives a debugging method. Compare the semaphore count with the state it summarizes: `empty + full` should equal capacity when no operation is midway through its protocol. Model each transition with a table showing the counts before and after acquire, mutation, and release. If a count exceeds its physical limit or becomes negative, the ordering or error path is wrong. Never use a semaphore count as a substitute for protecting a compound queue operation; the mutex still protects the queue's internal data structure.

## Cheat Sheet

> [!cheatsheet]
> Semaphores and Mutexes — Master Cheat Sheet
>
> ### Core terms
> - Semaphores count availability
> - mutexes serialize ownership
>
> ### Rule to remember
> Semaphores count availability; mutexes serialize ownership.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
