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

## Next

Continue with [next lesson](../06-the-bankers-algorithm-livelock-and-starvation/README.md).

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
