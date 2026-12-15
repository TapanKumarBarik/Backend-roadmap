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

## Next

Continue with [next track: Memory and Virtual Memory](../../04-memory-and-virtual-memory/README.md).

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
