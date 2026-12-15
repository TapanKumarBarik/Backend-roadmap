# Synchronization and Deadlock Questions

A shared counter is occasionally wrong under load, or a service hangs when two requests overlap.

<!-- hero: method -->

**Track 07: OS Interview Prep and Capstone · Lecture 47 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Separate safety (no corrupt state) from liveness (eventual progress)..
> - **Useful model:** The four conditions are necessary together; prevention breaks at least one. A lock can fix a race and still introduce deadlock.
> - **Main risk:** First preserve the invariant; then analyze progress and fairness separately.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Separate safety (no corrupt state) from liveness (eventual progress).

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/07-os-interview-prep-and-capstone/03-synchronization-and-deadlock-questions.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Separate safety (no corrupt state) from liveness (eventual progress)..** For a race, identify shared state, the invariant, and the full critical section before choosing a mutex or atomic operation.

## A concrete situation

A shared counter is occasionally wrong under load, or a service hangs when two requests overlap. For a race, identify shared state, the invariant, and the full critical section before choosing a mutex or atomic operation. For deadlock, draw a resource wait graph and test the four necessary conditions. Fairness and progress matter alongside mutual exclusion.

```mermaid
flowchart TD
  A[State invariant] --> B[Find critical section] --> C[Check lock order] --> D[Analyze safety and progress]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const conditions = ["mutual exclusion", "hold and wait", "no preemption", "circular wait"];
console.log("deadlock conditions:", conditions.length);
```

Verified output:

```text
deadlock conditions: 4
```

For deadlock, draw a resource wait graph and test the four necessary conditions. Fairness and progress matter alongside mutual exclusion.

> [!model]
> The four conditions are necessary together; prevention breaks at least one. A lock can fix a race and still introduce deadlock.

> [!pitfall]
> **Common mistake:** Saying “add a lock” without checking lock scope, ordering, or blocking behavior. First preserve the invariant; then analyze progress and fairness separately.

## Applied design notes

### Diagnose safety and progress separately

A wrong shared counter is a safety failure: a required invariant was violated. A hang may be a liveness failure: tasks cannot make progress. Start with the shared state and invariant, then identify the critical section. For deadlock, record which thread owns each lock and which lock each thread awaits; a wait-for cycle gives a concrete hypothesis. Confirm it with stack traces rather than assuming every blocked thread is deadlocked.

The fix must address the cause. A consistent lock order can remove circular wait; a narrower critical section can reduce contention; a transaction or atomic conditional update can enforce state at a shared database. Fairness is separate: a lock can preserve mutual exclusion while one caller waits indefinitely. In an interview, explain what evidence distinguishes a race, deadlock, and starvation, and mention how cancellation or rollback affects partial work.

## Turn a concurrency prompt into a short proof

Start by identifying the shared state and writing an invariant. If two threads update a bounded counter, the invariant may be that it remains between zero and capacity. Then list the operations that form one logical transition. A check followed later by an update is not atomic merely because each individual instruction is atomic. Show an interleaving that violates the invariant, and only then choose a lock, atomic operation, transaction, or message-passing design.

For a condition-variable prompt, state the predicate separately from the notification. The waiter locks the associated mutex, checks the predicate in a loop, waits atomically while releasing the mutex, reacquires it, and checks again. A signal means “recheck,” not “the condition is yours.” Include shutdown in the predicate when workers need a reliable exit path.

### Diagnose deadlock with a wait-for graph

Write down each participant's held resources and requested resource. Add an edge from each waiting participant to the owner it depends on. A cycle among single-instance locks shows circular waiting. Prevention can impose one global lock order; avoidance needs a model of maximum demand; detection permits a cycle and then selects recovery. Be precise about which strategy the question asks for.

Deadlock freedom does not imply fairness. A thread may starve while other threads continue, and two threads can livelock by repeatedly reacting to each other without completing work. Add queue fairness, randomized backoff, bounded retries, or cancellation only when those properties match the desired service contract.

### Connect the proof to production behavior

An in-process mutex cannot coordinate multiple service replicas. If a shared database row is the invariant, use a transaction or conditional update with the required isolation semantics. A lock timeout may prevent a request from waiting forever, but retrying must account for duplicate side effects. Idempotency keys and transactional outboxes can help align database state with external effects.

For diagnosis, gather lock wait durations, owner stacks, transaction wait graphs, and per-request traces. High contention suggests serialization; a stable cycle suggests deadlock. Fix the ownership and ordering model before adding timeouts that merely hide the wait.

### Choose atomic operations for the right invariant

An atomic increment safely updates one counter, but it does not automatically protect a relationship between that counter and another data structure. A check-then-act sequence such as “if capacity remains, increment” needs a compare-and-swap loop or a lock so the check and update form one operation. Lock-free algorithms also require reasoning about retries, memory ordering, and object lifetime; fewer locks do not mean simpler correctness.

When an atomic flag publishes data to another thread, the memory-order contract must ensure the data writes become visible before the reader observes the flag. A mutex often expresses this relationship more clearly. Use lock-free primitives when their progress and performance properties matter and the implementation can be reviewed against a known pattern.

### State fairness separately from correctness

A fair queue attempts to serve waiters in a defined order, while a non-fair lock may allow a newly arriving thread to acquire before an older waiter. Fairness can reduce starvation but add bookkeeping or reduce throughput. A correct lock can be unfair; a fair-looking schedule can still protect shared state incorrectly.

For a service, the fairness question may be per thread, request, tenant, or priority class. Define whose progress should be bounded and under what load. A semaphore for capacity does not decide admission fairness unless the API documents that policy. Monitor wait queues and maximum wait age if starvation matters.

### Distinguish deadlock from a slow lock

A slow lock has contention but participants can still make progress as the owner exits the critical section. A deadlock has a dependency cycle or another condition preventing every participant in the set from proceeding. A thread dump showing many waiters is insufficient by itself; inspect the owners and resources they request. An owner blocked on network I/O while holding a lock can create severe stalls without a circular deadlock.

Keep blocking operations outside critical sections where possible, and do not call unknown code while holding a lock. If a lock protects a database cache, compute remote results before acquiring it, then validate state when publishing. If work must remain serialized, use a queue or actor-style owner so the serialization boundary is explicit and measurable.

### Include cancellation and timeout semantics

A timed lock acquisition can bound how long a request waits, but a timeout does not repair inconsistent shared state. Cancellation while holding several locks must release them in reverse order. For transaction retries, determine which effects committed before repeating the operation. Correctness, progress, and recovery are separate properties that should each appear in the answer.

## Practice

**Scenario:** A shared counter is occasionally wrong under load, or a service hangs when two requests overlap.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The four conditions are necessary together; prevention breaks at least one. A lock can fix a race and still introduce deadlock. Collect thread stacks and lock ownership, build a wait-for graph, look for cycles, and identify a consistent lock-order or timeout strategy.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **How do you debug a deadlock?**
>
> Collect thread stacks and lock ownership, build a wait-for graph, look for cycles, and identify a consistent lock-order or timeout strategy.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Can a mutex ensure fairness?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Not necessarily; fairness depends on the primitive’s contract and scheduling policy.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Race:** the central state or rule being studied here.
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

Continue with [next lesson](../04-capstone-write-a-tiny-shell/README.md).

# Supplementary Study Notes

## Turn a hang report into a wait graph

Suppose thread A owns lock L1 and waits for L2, while thread B owns L2 and waits for L1. Record the owner-to-request relationships, draw both edges, and verify that the resources are single-instance locks. The cycle explains why neither thread can advance. A global ordering such as L1 before L2 prevents this particular cycle only if every code path follows the same order.

In a real incident, a timeout can return an error to a caller but may leave shared state partially updated. Automatic retries can then worsen contention or repeat non-idempotent work. Capture a thread dump or database lock view while the stall is happening, identify the protected invariant, and inspect every acquisition path. A regression test should coordinate the two actors with barriers so the dangerous interleaving is deterministic. This tests the protocol rather than relying on timing luck.

## Supplementary worked diagnosis

Suppose two threads hang: A holds lock L1 and waits for L2; B holds L2 and waits for L1. The ownership edges create A -> B and B -> A, a cycle for single-instance locks. A global ordering can prevent it if every path acquires L1 before L2. Alternatively, use a combined operation that acquires both locks safely or redesign to avoid nested ownership. A timeout helps callers escape but does not by itself undo partial state.

For a race, write the invariant and interleaving instead. If two increments both read 7 and later store 8, the lost update is clear. A mutex must cover the load and store, or a correct atomic increment can implement the counter. If the state is in a database, a process lock is insufficient across instances.

Keep safety and liveness distinct. A mutex can keep state correct but allow starvation. A system can be live while one request is unfairly delayed. Mention cancellation, exception cleanup, and observable evidence such as thread stacks and lock-owner logs.

## Cheat Sheet

> [!cheatsheet]
> Synchronization and Deadlock Questions — Master Cheat Sheet
>
> ### Core terms
> - Separate safety (no corrupt state) from liveness (eventual progress)
>
> ### Rule to remember
> Separate safety (no corrupt state) from liveness (eventual progress).
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
