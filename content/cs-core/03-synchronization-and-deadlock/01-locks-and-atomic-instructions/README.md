# Locks and Atomic Instructions

A counter shared by request workers needs an operation that cannot be interleaved halfway through. A mutex can provide that guarantee when every participant follows the same protocol.

<!-- hero: program -->

**Track 03: Synchronization and Deadlock · Lecture 19 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Atomic primitives build locks.
> - **Useful model:** Prefer a blocking mutex for ordinary application code. Use atomic variables for small independent state transitions, and use a spinlock only when its scheduling and duration assumptions are justified.
> - **Main risk:** Atomicity: an operation appears indivisible to concurrent observers.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  a lock protects a protocol, not a variable by magic.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/03-synchronization-and-deadlock/01-locks-and-atomic-instructions.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Atomic primitives build locks.** A lock has an owner and a state.

## A concrete situation

A counter shared by request workers needs an operation that cannot be interleaved halfway through. A mutex can provide that guarantee when every participant follows the same protocol. A lock has an owner and a state. Acquire waits until ownership is available; release makes it available again. Hardware atomic instructions such as compare-and-swap implement the indivisible state transition beneath many locks. Spinlocks repeatedly retry and suit only short waits where sleeping is more expensive.

```mermaid
flowchart TD
  A[Acquire lock] --> B[Read and update shared state] --> C[Preserve invariant] --> D[Release lock]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### From an atomic primitive to a lock

Compare-and-swap observes a memory location, compares it with an expected value, and conditionally replaces it as one indivisible action. A spin lock repeatedly tries to change an unlocked value to a locked value. Only one contender can win; others retry until release. This explains mutual exclusion, but it does not make spinning a good default. Under contention, waiters consume CPU and generate cache-coherence traffic. A blocking mutex can park waiters so the processor runs useful work.

The protected region must cover every step needed to preserve the invariant. Protecting only the final write still allows two callers to read the same old value. Two blocks using different locks do not coordinate. The lock's documented memory-order guarantees also matter: a later owner must observe writes from the earlier critical section. Use a language or OS mutex, not a plain Boolean with assumed compiler behavior. Release through finally, a scope guard, or equivalent cleanup so exceptions and early returns do not strand the lock. Choose a lock based on hold time, contention, scheduler behavior, and platform primitives; a ticket lock may improve ordering but still spins.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
let held = false;
function compareAndSet(expected, replacement) {
  if (held !== expected) return false;
  held = replacement;
  return true;
}
console.log("first acquire:", compareAndSet(false, true));
console.log("second acquire:", compareAndSet(false, true));
```

Verified output:

```text
first acquire: true
second acquire: false
```

Acquire waits until ownership is available; release makes it available again. Hardware atomic instructions such as compare-and-swap implement the indivisible state transition beneath many locks. Spinlocks repeatedly retry and suit only short waits where sleeping is more expensive.

> [!model]
> Prefer a blocking mutex for ordinary application code. Use atomic variables for small independent state transitions, and use a spinlock only when its scheduling and duration assumptions are justified.

> [!pitfall]
> **Common mistake:** A lock does not make unrelated state safe. Every access that participates in an invariant must use the same lock, and the lock must be released on every control path. Atomicity: an operation appears indivisible to concurrent observers.

## How a lock creates an ordering guarantee

A mutex does two related jobs: it prevents multiple owners from entering a protected region at once, and it establishes a visibility relationship between unlock and a later successful lock. If thread A writes a shared object and then unlocks, thread B that later locks the same mutex can safely rely on the documented synchronization contract to observe those writes. A flag that merely changes from 0 to 1 without atomic operations has neither guarantee. The CPU and compiler may reorder ordinary accesses around it, and two threads may both believe they acquired it.

Lock implementations often use an atomic operation to claim the lock word. If the word is already held, a runtime may spin briefly or park the waiter so it stops consuming a CPU. Spinning can be efficient when the critical section is tiny and the owner is running on another core; it wastes capacity if the owner is descheduled or the hold time is long. Application code should normally use the language's tested mutex rather than invent a spin lock.

## Design lock scope and ordering

Protect the invariant's whole transition, not one convenient assignment. A bank transfer that moves funds from account A to B must validate the source balance and update both accounts as one transaction. If it acquires two in-memory locks, order them consistently by account ID so two transfers in opposite directions cannot each hold one lock and wait for the other. Keep I/O and callbacks outside a critical section when possible; a slow external call while holding a lock can block unrelated work and create a deadlock cycle.

Smaller locks can increase parallelism but make the proof harder. A global lock is easy to reason about and may be adequate for low contention. Sharded locks reduce contention for independent keys but need a rule for operations that touch multiple shards. A read-write lock permits concurrent readers but can delay writers depending on its fairness policy. Measure hold time and wait time before changing the design. The review questions are concrete: what data is protected, who acquires the lock, can locks nest, and how is release guaranteed on errors or cancellation?

## Select a lock by its scope and failure mode

A lock answers a narrow question: who may enter this protected region now? It does not decide whether the protected work is logically valid, whether the caller is authorized, or whether a remote system has committed. Keep the critical section limited to the smallest sequence that preserves the invariant, but include every read and write needed for that sequence. Moving a network call inside a lock may preserve ordering while making every other caller wait on unpredictable latency.

Consider a cache with a map and an LRU list. Updating only the map under a lock while changing the list afterward permits readers to observe a key in one structure but not the other. The invariant spans both structures, so the update to both belongs in one protected operation. If the lock becomes a bottleneck, measure contention first. Sharding the cache by key can allow independent keys to progress concurrently, but operations that span shards now need a documented lock order or a different design.

### Read ordering and lock ownership explicitly

In a correctly implemented mutex, unlocking publishes writes made in the critical section to a later thread that acquires that mutex. This ordering is part of the synchronization contract; an ordinary shared Boolean flag does not provide it. Atomic variables can publish a flag with suitable memory-order rules, but a multi-field invariant often remains easier to protect with one mutex.

Document which component owns a lock and what state it protects. Avoid calling unknown callbacks while holding it: callbacks may acquire another lock, re-enter the component, or block. Establish one lock order for nested locks and follow it everywhere. During diagnosis, collect wait time and owner information if the runtime provides it; a thread dump showing many waiters is evidence of contention, not proof of a deadlock.

## Practice

**Scenario:** A counter shared by request workers needs an operation that cannot be interleaved halfway through. A mutex can provide that guarantee when every participant follows the same protocol.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Prefer a blocking mutex for ordinary application code. Use atomic variables for small independent state transitions, and use a spinlock only when its scheduling and duration assumptions are justified. It checks an expected value and conditionally replaces it as one atomic operation.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What property does compare-and-swap provide?**
>
> It checks an expected value and conditionally replaces it as one atomic operation.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why is a spinlock a poor fit for a long critical section?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. A waiting thread burns CPU while the owner is still doing work.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Mutex:** the central state or rule being studied here.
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

Continue with [next lesson](../02-semaphores-and-mutexes/README.md).

# Supplementary Study Notes

## Extended analysis: cost and memory ordering

A lock needs both exclusion and visibility. If thread A writes a shared object, releases a mutex, and thread B later acquires that same mutex, the language's synchronization contract makes A's prior writes visible to B. This relationship is often described as a happens-before edge. Without the documented acquire/release semantics, CPU reordering or compiler optimization can expose stale state even if a programmer sees a source-level lock flag change.

A compare-and-swap loop can implement a tiny lock, but production synchronization includes questions the toy omits: how waiters are scheduled, whether acquisition is fair, how the CPU cache line moves between cores, and how cancellation or thread termination behaves. Exponential backoff can reduce repeated contention, but adds delay and does not ensure fairness. A queue lock can reduce cache-line contention by giving each waiter a turn, but may be unsuitable when a thread holding the lock is descheduled.

### Lock design review

For each lock, document what data it protects, which operations must acquire it, whether it can be nested, and the maximum work inside the critical section. A lock with unclear ownership tends to produce missed protection or deadlock. In high-level languages, prefer a scoped lock API so releases occur on exceptions.

## Decide between waiting and retrying

A compare-and-swap (CAS) changes a word only if it still equals an expected value. A lock built from CAS typically loops: read the lock word, try to change free to held, and retry if another thread won. Under contention, retries consume instructions and cache-coherence traffic. A runtime mutex can park waiters and let the scheduler run useful work. The choice depends on how long the protected operation can take and whether its owner may be descheduled.

Atomicity of one word is not a complete synchronization design. If a thread publishes a pointer to an initialized object, publication and the reader's load need compatible release/acquire ordering. Otherwise the reader may observe the pointer without seeing initialization writes. CAS-based structures also need to consider ABA: a location can change from A to B and back to A, making a simple equality test miss the intervening change. Version tags or a reclamation scheme may be needed. Prefer a well-tested language primitive and document its memory-order contract.

## Cheat Sheet

> [!cheatsheet]
> Locks and Atomic Instructions — Master Cheat Sheet
>
> ### Core terms
> - Atomic primitives build locks
> - a lock protects a protocol, not a variable by magic
>
> ### Rule to remember
> Atomic primitives build locks; a lock protects a protocol, not a variable by magic.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
