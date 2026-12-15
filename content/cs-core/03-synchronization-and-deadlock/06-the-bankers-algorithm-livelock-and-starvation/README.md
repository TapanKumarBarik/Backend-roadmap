# The Banker’s Algorithm, Livelock and Starvation

A service may have several resources, and granting each request immediately can leave the system unable to complete any job.

<!-- hero: program -->

**Track 03: Synchronization and Deadlock · Lecture 24 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Banker checks whether a safe completion sequence remains.
> - **Useful model:** Use avoidance only when resource claims are known and the cost of tracking is justified. For ordinary services, bounded queues, timeouts, cancellation, and fair admission policies are often more practical.
> - **Main risk:** Safety is an existence claim about a completion sequence, not a promise of immediate service.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  fairness addresses starvation.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/03-synchronization-and-deadlock/06-the-bankers-algorithm-livelock-and-starvation.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Banker checks whether a safe completion sequence remains.** The Banker’s algorithm tracks each process’s maximum claim, current allocation, and remaining need.

## A concrete situation

A service may have several resources, and granting each request immediately can leave the system unable to complete any job. The Banker’s algorithm tracks each process’s maximum claim, current allocation, and remaining need. It tentatively grants a request, then searches for a sequence in which each process can finish with currently available resources plus resources released by earlier completions. Livelock means participants keep changing state but make no useful progress; starvation is indefinite postponement.

```mermaid
flowchart TD
  A[Request allocation] --> B[Grant tentatively] --> C{Safe order exists?}
  C -->|yes| D[Keep grant]
  C -->|no| E[Defer request]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Work a safe sequence by hand

The Banker model records maximum claim, current allocation, and remaining need. Use available resources (3,3,2). Remaining needs are P0 (7,4,3), P1 (1,2,2), P2 (6,0,0), P3 (0,1,1), and P4 (4,3,1). Allocations are P0 (0,1,0), P1 (2,0,0), P2 (3,0,2), P3 (2,1,1), and P4 (0,0,2).

Begin with Work=(3,3,2). P1 can finish because its need fits; pretend it completes and release its allocation, giving Work=(5,3,2). P3 now fits and releases (2,1,1), giving (7,4,3). P4 fits next and releases (0,0,2), then P0 fits, then P2. One safe sequence is P1, P3, P4, P0, P2. This sequence proves that completion is possible under the declared claims; it is not a required runtime schedule. Unsafe means no safe sequence can be found, not that deadlock has already happened. Livelock differs because tasks continue reacting but make no useful progress. Starvation differs because other work can finish while one participant waits indefinitely. Fair admission and randomized backoff address different problems.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
let work = [3, 3, 2];
const allocation = [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]];
const need = [[7, 4, 3], [1, 2, 2], [6, 0, 0], [0, 1, 1], [4, 3, 1]];
const finished = new Set();
const sequence = [];
while (sequence.length < need.length) {
  const next = need.findIndex((n, i) => !finished.has(i) && n.every((value, r) => value <= work[r]));
  if (next < 0) break;
  work = work.map((value, r) => value + allocation[next][r]);
  finished.add(next);
  sequence.push(`P${next}`);
}
console.log("safe sequence:", sequence.join(" -> "));
```

Verified output:

```text
safe sequence: P1 -> P3 -> P4 -> P0 -> P2
```

It tentatively grants a request, then searches for a sequence in which each process can finish with currently available resources plus resources released by earlier completions. Livelock means participants keep changing state but make no useful progress; starvation is indefinite postponement.

> [!model]
> Use avoidance only when resource claims are known and the cost of tracking is justified. For ordinary services, bounded queues, timeouts, cancellation, and fair admission policies are often more practical.

> [!pitfall]
> **Common mistake:** A safe state does not mean every process can run immediately. It means at least one completion order exists under the declared maximum claims. Safety is an existence claim about a completion sequence, not a promise of immediate service.

## Work the safety search one resource at a time

Banker's Algorithm separates total demand from current allocation. For each process, `Need = Max - Allocation`. To test a state, copy Available into Work and mark every process unfinished. Find one process whose Need is no greater than Work in every resource column. Assume it completes, add its current Allocation back into Work, and mark it finished. Repeat. If every process can finish, the order found is a witness that this allocation state is safe.

Consider Available `(3, 3, 2)`. The known safe sequence P1, P3, P4, P0, P2 is checked by updating Work after each completion, not by adding every process's maximum claim. The first process must fit the current available resources; after it finishes, its allocated resources return to the pool. The sequence is not a required runtime schedule. It shows only that there exists an order in which all declared claims could be met.

When evaluating a new request, first reject it if it exceeds the process's remaining Need or the currently Available vector. Otherwise tentatively subtract the request from Available and add it to that process's Allocation, then recompute Need and run the safety search. Grant only if the new state is safe; otherwise restore the old allocation and make the process wait. Keep vectors componentwise: having enough of one resource type cannot compensate for lacking another.

## Explain the liveness term precisely

Deadlock means a set of tasks cannot proceed because each waits on resources held by another member of the set. Livelock means tasks continue changing state but their reactions prevent useful progress, as with two clients that repeatedly back off and retry in lockstep. Starvation means the system as a whole progresses but one task repeatedly loses access. Randomized backoff can reduce livelock; fair queues or aging can reduce starvation; lock ordering can eliminate a class of deadlocks. A safe state is not a fairness guarantee, and an unsafe state is not proof that deadlock already exists.

## Read a safety sequence as a proof

The safety algorithm is a constructive argument. Start with `Work` equal to the currently available resource vector. Find a process whose remaining `Need` is no greater than `Work` in every resource type. Pretend it finishes, then add its current allocation back to `Work`. Repeat. If every process can be placed in a sequence, that sequence demonstrates that some completion order exists under the declared maximum-demand assumptions.

For example, with available resources `(3, 3, 2)`, suppose P1 needs `(1, 2, 2)` and holds `(2, 0, 0)`. P1 can finish because each need component is within the available vector. Releasing its allocation produces `(5, 3, 2)` for the next check. This is not a prediction of the actual scheduler order; it is a proof that at least one safe order exists.

The algorithm's assumptions are demanding. Every process must declare a maximum, resource counts must be finite, and resources must be released when work completes. For arbitrary services, maximum future demand can be difficult to know. The model is still valuable because it clarifies the difference between currently available capacity and a state from which completion can be guaranteed.

### Separate four different failure symptoms

Deadlock means a set of participants waits in a cycle and none can proceed. Livelock means participants keep taking actions but those actions prevent useful progress, as when two workers repeatedly back off and retry in sync. Starvation means one participant waits indefinitely while others make progress. Low throughput means the system is slow overall, but does not alone identify which of these conditions exists.

Use observations that match the symptom. A stable wait-for cycle suggests deadlock. Repeated state changes without completed work suggest livelock. Per-request wait age and admission history can reveal starvation. Queue length, service time, and resource utilization help explain general throughput. A retry delay with random jitter can break synchronized livelock, while a fair admission policy may address starvation; neither is a universal fix.

## Practice

**Scenario:** A service may have several resources, and granting each request immediately can leave the system unable to complete any job.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Use avoidance only when resource claims are known and the cost of tracking is justified. For ordinary services, bounded queues, timeouts, cancellation, and fair admission policies are often more practical. In livelock, participants continue taking actions; in deadlock, they are stuck waiting without state changes.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **How can a system distinguish livelock from deadlock?**
>
> In livelock, participants continue taking actions; in deadlock, they are stuck waiting without state changes.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What can prevent starvation in a lock or queue?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. A fair admission policy, bounded work per turn, or aging that increases priority over time.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Safe sequence:** the central state or rule being studied here.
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

## Extended analysis: check a request safely

Suppose a process asks for additional resources. The safety test first checks that the request is no larger than the process's remaining declared need and no larger than currently available resources. Then it tentatively subtracts the request from Available and adds it to the process's Allocation. Recompute that process's remaining Need. Run the completion search: set Work to the tentative Available, repeatedly find an unfinished process whose Need fits Work, mark it finished, and add its Allocation back to Work. If all processes can finish, grant the request; otherwise restore the previous state and make the caller wait.

The search is a proof about the declared resource model. It does not forecast arrival times, CPU scheduling, or whether a process will exceed its maximum claim. Its assumptions are strong: resource types and claims are known, processes eventually release resources, and the model can roll back a tentative decision.

## Read the safety result correctly

The safety algorithm is a proof by simulated completion. `Work` begins as the resources available after a tentative request. When one process's remaining `Need` is no greater than `Work` component by component, assume it can finish, release its current `Allocation` into `Work`, and mark it complete. Repeat until every process finishes or no unfinished process fits. A completed sequence proves there is at least one order in which the current allocation can be released without deadlock.

For the classic five-process example, Available is `(3, 3, 2)` and Need is Max minus Allocation. One safe order is P1, P3, P4, P0, P2. This sequence is not a schedule the OS must run; it is a witness that the state is safe. A state with no such witness is unsafe, meaning future deadlock cannot be ruled out from the declared maxima. It does not mean the system is already deadlocked. Real systems rarely know reliable maximum future claims, which is why this algorithm is mainly a teaching model rather than a common general-purpose allocator.

### Distinguish the liveness failures

Deadlock means the involved tasks are blocked in a cycle. Livelock means tasks keep changing state but repeat unproductive reactions. Starvation means the system makes progress overall but one task is denied service. Use lock ordering or avoidance for cycles, randomized backoff or a new protocol for livelock, and aging or fair queues for starvation.

## Cheat Sheet

> [!cheatsheet]
> The Banker’s Algorithm, Livelock and Starvation — Master Cheat Sheet
>
> ### Core terms
> - Banker checks whether a safe completion sequence remains
> - fairness addresses starvation
>
> ### Rule to remember
> Banker checks whether a safe completion sequence remains; fairness addresses starvation.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next track: Memory and Virtual Memory](../../04-memory-and-virtual-memory/README.md).
