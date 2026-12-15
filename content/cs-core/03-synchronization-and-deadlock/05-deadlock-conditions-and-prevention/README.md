# Deadlock: Conditions and Prevention

Two request handlers each hold one lock and wait forever for the other. Neither can make progress, even though the CPU is available.

<!-- hero: program -->

**Track 03: Synchronization and Deadlock · Lecture 23 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Prevent deadlock by breaking a necessary condition.
> - **Useful model:** Draw a waits-for graph: an edge A → B means A waits for a resource held by B. A cycle is the key signal for single-instance resources.
> - **Main risk:** Deadlock differs from starvation: deadlocked participants cannot progress as a group; a starved participant may be postponed by unfair scheduling.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  diagnose it with resource dependencies.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/03-synchronization-and-deadlock/05-deadlock-conditions-and-prevention.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Prevent deadlock by breaking a necessary condition.** Deadlock requires four conditions together: mutual exclusion, hold-and-wait, no preemption, and circular wait.

## A concrete situation

Two request handlers each hold one lock and wait forever for the other. Neither can make progress, even though the CPU is available. Deadlock requires four conditions together: mutual exclusion, hold-and-wait, no preemption, and circular wait. Prevention breaks at least one condition by design, such as acquiring all needed resources at once or enforcing a global lock order. Avoidance instead checks whether a proposed allocation preserves a safe state; detection searches for cycles after allocation.

```mermaid
flowchart TD
  A[Task A holds L1] --> B[Task A waits for L2] --> C[Task B holds L2] --> D[Task B waits for L1] --> A
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Prevention, avoidance, detection, recovery

Deadlock needs mutual exclusion, hold-and-wait, no preemption, and circular wait at the same time. Prevention designs a protocol so one condition cannot hold: acquire a complete resource bundle at once, enforce a global lock order, or make a resource safely shareable. Avoidance tentatively grants a request only if a safe completion sequence remains. It needs reliable maximum claims and can defer a request that would happen to be safe in the current workload. Detection allows allocation, then searches for cycles or resource shortages; recovery may abort or roll back a task and must account for partial side effects.

For single-instance resources, a cycle in a wait-for graph identifies deadlock. With multiple instances of a resource type, a cycle alone is insufficient; available counts and pending requests matter. A timeout returns control to a caller but does not necessarily release acquired locks or undo a partially completed operation. Prefer consistent acquisition order, bounded work while holding locks, and cleanup that releases resources on cancellation and exceptions. Distinguish a deadlock from starvation: one is a group stuck in a dependency cycle; the other is indefinite postponement despite possible system progress.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const waitsFor = new Map([["A", "B"], ["B", "A"]]);
const hasCycle = waitsFor.get("A") === "B" && waitsFor.get("B") === "A";
console.log("two-task wait cycle:", hasCycle);
```

Verified output:

```text
two-task wait cycle: true
```

Prevention breaks at least one condition by design, such as acquiring all needed resources at once or enforcing a global lock order. Avoidance instead checks whether a proposed allocation preserves a safe state; detection searches for cycles after allocation.

> [!model]
> Draw a waits-for graph: an edge A → B means A waits for a resource held by B. A cycle is the key signal for single-instance resources.

> [!pitfall]
> **Common mistake:** A timeout can bound how long a caller waits, but it does not automatically restore consistency if partial work has already happened. Deadlock differs from starvation: deadlocked participants cannot progress as a group; a starved participant may be postponed by unfair scheduling.

## Break the four conditions deliberately

Deadlock requires mutual exclusion, hold-and-wait, no preemption, and circular wait to hold together. Prevention changes the protocol so at least one condition cannot hold. Making resources shareable can remove mutual exclusion for some read-only resources. Requiring a task to request everything at once removes hold-and-wait but can waste capacity. Allowing preemption can work for safely recoverable resources such as CPU time, but is difficult for a partially updated transaction. A strict global resource order removes circular wait and is often practical for locks.

Avoidance is different: before granting a request, the allocator checks whether the resulting state still has a safe completion order. It needs information such as maximum claims and assumes processes eventually release resources. Detection allows allocations and periodically searches for deadlocked sets; recovery then chooses a victim, rolls back work, or terminates a participant. Each method has a cost. Avoidance may reject a request that would have worked; detection spends resources on scans; recovery may discard useful work or require compensation.

## Build a wait graph from evidence

For single-instance locks, draw an edge from each waiting thread to the thread holding the requested lock. A cycle means each participant is waiting on a member of that cycle. With multiple instances of a resource type, a cycle alone may not prove deadlock because a free instance can let a task finish and release another one. Record resource counts and outstanding requests before concluding.

Production diagnosis should capture ownership while the incident is active. A thread dump, lock profiler, or database blocking query can reveal who holds what and who waits. Check whether the cycle persists or a slow external operation eventually returns. A timeout may break a wait but can leave shared state half-updated; it is not a substitute for a recovery protocol. After fixing lock order or transaction scope, add a test that forces the opposing acquisition order deterministically.

## Find the cycle in a resource-allocation story

Suppose thread A holds lock L1 and requests L2, while thread B holds L2 and requests L1. Each request waits for a resource held by the other, so neither can continue. A wait-for graph has one node per thread and an edge from a waiting thread to the thread holding its requested lock. A cycle is a clear deadlock signal when each resource has a single instance. With multiple instances, a cycle alone may not be enough: another available instance can still allow progress.

The four necessary conditions make good design questions. Can a resource be shared? Is it held while another is requested? Can the system forcibly take it away? Can the request graph form a cycle? Breaking one condition can prevent deadlock, but the practical cost differs. Global lock ordering is common because it removes circular wait; it does require a consistent ordering across all code paths.

### Distinguish prevention, avoidance, and recovery

Prevention designs the protocol so at least one necessary condition can never hold. Avoidance examines the current allocation and the maximum future demand before granting a request, requiring reliable demand information and a safe-state calculation. Detection allows deadlocks to occur, searches for them, and then recovers by aborting work or releasing resources. These strategies solve different operational problems; they are not interchangeable names for “use locks carefully.”

In a database, a deadlock victim may be selected and rolled back so another transaction can finish. Applications should be ready to retry that transaction, with idempotent effects or a transaction boundary that prevents duplicate external actions. Simply retrying a request that already sent an email or charged a card can repeat the side effect even though its database transaction was rolled back.

## Practice

**Scenario:** Two request handlers each hold one lock and wait forever for the other. Neither can make progress, even though the CPU is available.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Draw a waits-for graph: an edge A → B means A waits for a resource held by B. A cycle is the key signal for single-instance resources. Mutual exclusion, hold-and-wait, no preemption, and circular wait.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Name the four necessary deadlock conditions.**
>
> Mutual exclusion, hold-and-wait, no preemption, and circular wait.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. How does global lock ordering prevent circular wait?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. It makes every wait edge move in one direction through a total order, so a cycle cannot form.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Deadlock:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/)
- [Track overview](../README.md)

# Supplementary Study Notes

## Extended analysis: when a cycle is not enough

With one instance of each resource type, a wait-for edge A -> B means A waits for a resource held by B; a cycle proves every task in the cycle is waiting on another member. With multiple identical resources, a cycle can exist while another instance is available to let one task finish. The allocator state must include each resource's total count, available count, and outstanding request before declaring deadlock.

Prevention is often simpler than runtime detection for locks: enforce an order or avoid holding one lock while calling unknown code. Avoidance is practical only when maximum resource demands are known and checked at each request. Detection and recovery are useful in systems that can roll back transactions or restart workers, but recovery must not leave partial writes or orphaned resources. Timeouts are a liveness guard for callers, not a proof that a deadlock is absent.

### Operational diagnosis

Capture thread stacks and lock ownership while the system is stalled. Build the wait graph from observed owners and waiters, then check if it persists over time. One thread blocked on a slow disk is not a deadlock by itself; the dependency cycle and absence of progress distinguish the cases.

## Separate prevention, avoidance, and recovery

These strategies answer different questions. Prevention changes the rules so one necessary condition cannot hold; a lock hierarchy removes circular wait. Avoidance examines the current allocation and request state before granting a request; it needs useful information about maximum claims. Detection permits allocations and later searches for a deadlocked set. Recovery then chooses a victim, rolls back work, or terminates a participant. Calling every strategy "deadlock handling" hides the costs and assumptions of each.

When investigating a production hang, collect ownership and wait information while the system is stuck. A thread dump may show which lock each thread owns and awaits; a database can expose blocked and blocking transactions. Draw a wait-for graph and verify each edge represents an actual dependency. A cycle under single-instance locks is strong evidence, but cycles involving timeouts, external services, or multiple resource instances need more context. Fix the acquisition protocol or transaction scope, then add a regression test that forces the problematic order with a barrier rather than hoping a stress test reproduces it.

## Cheat Sheet

> [!cheatsheet]
> Deadlock: Conditions and Prevention — Master Cheat Sheet
>
> ### Core terms
> - Prevent deadlock by breaking a necessary condition
> - diagnose it with resource dependencies
>
> ### Rule to remember
> Prevent deadlock by breaking a necessary condition; diagnose it with resource dependencies.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../06-the-bankers-algorithm-livelock-and-starvation/README.md).
