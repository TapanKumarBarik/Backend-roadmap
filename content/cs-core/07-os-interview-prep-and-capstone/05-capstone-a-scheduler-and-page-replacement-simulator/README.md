# Capstone: Scheduler and Page Replacement Simulator

A simulator makes OS policies concrete by applying them to a trace and counting outcomes.

<!-- hero: method -->

**Track 07: OS Interview Prep and Capstone · Lecture 49 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Make assumptions and workload explicit, then validate the simulator against hand-worked cases..
> - **Useful model:** This nonpreemptive shortest-job-first toy assumes all jobs arrive together and burst lengths are known.
> - **Main risk:** A simulator is only as meaningful as its stated workload, assumptions, and metric definitions.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Make assumptions and workload explicit, then validate the simulator against hand-worked cases.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/07-os-interview-prep-and-capstone/05-capstone-a-scheduler-and-page-replacement-simulator.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Make assumptions and workload explicit, then validate the simulator against hand-worked cases..** Separate mechanism from policy: the simulator owns queues and transitions, while the scheduling or replacement rule chooses the next action.

## A concrete situation

A simulator makes OS policies concrete by applying them to a trace and counting outcomes. Separate mechanism from policy: the simulator owns queues and transitions, while the scheduling or replacement rule chooses the next action. Validate inputs, define tie-breaking, and report metrics such as waiting time, turnaround, response time, and page faults. Small deterministic traces make policy comparisons reproducible.

```mermaid
flowchart TD
  A[Choose workload trace] --> B[Apply policy] --> C[Record events and metrics] --> D[Check against hand trace]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const jobs = [{ id: "A", burst: 3 }, { id: "B", burst: 1 }];
const order = [...jobs].sort((a, b) => a.burst - b.burst);
console.log("SJF order:", order.map(job => job.id).join(" -> "));
```

Verified output:

```text
SJF order: B -> A
```

Validate inputs, define tie-breaking, and report metrics such as waiting time, turnaround, response time, and page faults. Small deterministic traces make policy comparisons reproducible.

> [!model]
> This nonpreemptive shortest-job-first toy assumes all jobs arrive together and burst lengths are known.

> [!pitfall]
> **Common mistake:** Comparing algorithms with different assumptions or omitting tie-breaking makes results misleading. A simulator is only as meaningful as its stated workload, assumptions, and metric definitions.

## Applied design notes

### Validate the simulator before comparing policies

Represent time and state explicitly. For a CPU scheduler, each job needs arrival time, CPU burst(s), and possibly I/O behavior. Define whether dispatch cost is charged, what happens on ties, and whether a job is preempted at a quantum boundary. Compute response as first run minus arrival, turnaround as completion minus arrival, and waiting as the total time runnable but not executing. Verify a hand-worked two-job case before trusting larger traces.

For page replacement, define frame count, initial state, reference string, dirty-page behavior, and the exact victim rule. Keep FIFO queue order or LRU recency order visible after each reference. Test edge cases such as zero frames only if the model permits them, repeated references, and a trace that distinguishes two policies. Report per-job fairness and tail response as well as averages: a good mean can hide one badly delayed job. A simulator explains the chosen model; it does not establish universal superiority for an algorithm.

## Practice

**Scenario:** A simulator makes OS policies concrete by applying them to a trace and counting outcomes.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This nonpreemptive shortest-job-first toy assumes all jobs arrive together and burst lengths are known. A fixed input trace, exact algorithm definition, tie-breaking policy, and consistent metric calculations.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What does a scheduling simulator need to make a comparison reproducible?**
>
> A fixed input trace, exact algorithm definition, tie-breaking policy, and consistent metric calculations.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why can one trace not prove an algorithm is best?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Different workloads and objectives can reverse the result; one trace is evidence for that case only.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Workload:** the central state or rule being studied here.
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

Continue with [next track: Discrete Maths and Combinatorics](../../08-discrete-maths-and-combinatorics/README.md).

# Supplementary Study Notes

## Validate the simulator with invariants

Before comparing algorithms, define the event ordering for simultaneous arrivals and completions, whether context-switch cost is modeled, and how a tie is broken. For each process, waiting time plus CPU burst and any modeled switching delay should reconcile with its completion time and arrival time. Total executed CPU time must equal the sum of bursts; no process may run before arrival; a finished process must never be scheduled again.

For page replacement, separate the resident frame set from policy metadata. A page fault occurs only when the referenced page is absent. FIFO updates insertion order on a fault, while LRU also updates recency on a hit. Test short traces whose result can be calculated by hand, then add randomized traces and compare against a simple reference implementation. Print the full frame state after each access so a wrong victim choice is explainable rather than hidden behind a final fault count.

## Supplementary validation plan

A scheduler simulator should be validated with traces whose timeline can be drawn by hand. For FCFS, two jobs arriving together with bursts 3 and 1 give waiting times 0 and 3 in that order. For round robin with quantum 2, record each dispatch interval and the ready-queue order after a job uses its slice. Cross-check that total executed CPU time equals the sum of bursts and that no job runs before arrival.

For page replacement, use a small reference sequence and write the contents of every frame after each reference. A hit must not increase fault count. FIFO order changes only on load; LRU order changes on every access. Add deterministic tie-breaking so two runs with the same input agree. Compare results against hand calculations before running randomized traces.

Report the workload and assumptions beside every metric. A result without arrival times, quantum, initial frame state, or tie policy is not reproducible. Include response, waiting, turnaround, throughput, and fault counts where relevant; one aggregate number can hide a policy's fairness cost.

## Cheat Sheet

> [!cheatsheet]
> Capstone: Scheduler and Page Replacement Simulator — Master Cheat Sheet
>
> ### Core terms
> - Make assumptions and workload explicit, then validate the simulator against hand-worked cases
>
> ### Rule to remember
> Make assumptions and workload explicit, then validate the simulator against hand-worked cases.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
