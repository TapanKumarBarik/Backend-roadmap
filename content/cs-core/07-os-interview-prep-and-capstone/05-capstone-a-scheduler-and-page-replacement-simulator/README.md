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

## Make the simulator's model explicit

Represent each process with an arrival time, CPU burst or burst sequence, remaining time, and completion state. At each simulated time, add arrivals, choose a runnable process according to the selected policy, run it until the next decision point, and record events. For a non-preemptive policy, the current job runs until completion or blocking; for a preemptive policy, a new arrival or quantum expiration can change the selected job. Make tie-breaking deterministic so test results are repeatable.

Compute metrics from timestamps instead of updating several counters by hand. Turnaround time is completion minus arrival. Waiting time is turnaround minus CPU service time when the model has no I/O blocking; with multiple CPU bursts, derive waiting from time spent ready. Response time is first scheduled time minus arrival. State the assumptions because definitions can differ when I/O and blocking are included.

### Validate policies with small traces

Use two processes with different arrival times and bursts to distinguish FCFS from shortest-job-first. Use a long job plus several short jobs to expose convoying and starvation risk. For round robin, test a quantum shorter than each burst, then test a quantum longer than the longest burst. Check that each context switch and completion appears exactly once.

For page replacement, model frames explicitly and process each reference in sequence. Record hit or fault, the evicted page, and dirty state when writeback cost matters. Test FIFO's behavior on a known anomaly sequence and compare with LRU. Keep the future-aware optimal policy labeled as an offline baseline, since a live OS cannot know future references.

### Build invariants into the code

At every scheduler step, a process must be in exactly one state: new, ready, running, blocked if modeled, or complete. A completed job must not be scheduled again, and elapsed CPU service cannot exceed its burst. In a page simulator, each frame holds at most one page, and each resident page appears in exactly one frame unless the model explicitly represents sharing.

Separate policy selection from event recording. This makes it possible to add a new scheduler without rewriting metric calculation and makes failing traces easier to inspect. Include edge cases such as no jobs, simultaneous arrivals, zero-length invalid input, idle gaps, and tied priorities. The goal is a transparent model that lets another reader reproduce each decision.

### Compare algorithms with a controlled workload

Run every policy on the same job set and report response time, waiting time, turnaround, throughput, and fairness where applicable. FCFS is easy to implement but can create a convoy behind a long job. Shortest-job-first can reduce average waiting when burst lengths are known, but unknown lengths require estimates and long jobs can starve. Round robin improves interactive response for a suitable quantum while paying context-switch overhead.

The input set shapes the result. A workload with one long job and many short arrivals emphasizes responsiveness; a batch of equal jobs emphasizes fairness and overhead. Report the trace and assumptions so a metric comparison is reproducible. Do not call one policy “best” without stating the objective.

### Make the page model explicit

Decide whether the reference stream contains reads and writes, whether the initial frames are empty, and whether a faulting write marks a page dirty. If dirty pages incur writeback, count that cost separately from fault count. If a page is shared or pinned, represent those rules explicitly or state that the simulator excludes them.

For reproducibility, accept a seed when generating random workloads and print the seed with the results. Keep the trace small enough to inspect by hand and include a larger workload for aggregate behavior. The hand-checkable example validates logic; the larger run shows trends but does not replace correctness tests.

### Represent time as events

An event-driven simulator can jump directly to the next arrival, completion, quantum expiration, or I/O completion instead of advancing one time unit at a time. This makes large time gaps efficient and clarifies which event triggers a scheduling decision. If the model uses discrete ticks, document how simultaneous events are ordered because “arrival at the same instant as completion” can change the trace.

For preemptive shortest-remaining-time scheduling, a new arrival can interrupt the running job if its remaining service is smaller. The scheduler must account for the elapsed part of the burst before comparing. For round robin, a job that finishes exactly at the quantum boundary should complete once, not be requeued and completed again.

### Report limitations with the result

The model may omit cache effects, multicore execution, I/O blocking, priority aging, or dispatch overhead. Those omissions are acceptable for a focused simulator if stated. Do not use its output as a prediction of a production scheduler without validating the assumptions and adding the mechanisms that dominate that workload.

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

## Next

Continue with [next track: Discrete Maths and Combinatorics](../../08-discrete-maths-and-combinatorics/README.md).
