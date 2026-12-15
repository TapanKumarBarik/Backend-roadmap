# Scheduling Problems for Interviews

Hand-solve a scheduler problem by stating its assumptions before drawing the timeline.

<!-- hero: program -->

**Track 02: CPU Scheduling · Lecture 17 of 65** · Prerequisites: [scheduling metrics](../00-scheduling-goals-and-metrics/README.md), [FCFS/SJF/priority](../01-first-come-first-served-shortest-job-first-and-priority/README.md), [Round Robin](../02-round-robin-and-time-slices/README.md)

> [!sixty]
> - **Write inputs:** arrival, CPU bursts, I/O, priority, and time quantum.
> - **State policy:** preemptive or non-preemptive, tie-breaking, and overhead assumptions.
> - **Draw:** a Gantt chart with exact time boundaries.
> - **Track:** first start and completion for every process.
> - **Check:** compute metrics from the chart and verify all CPU time is accounted for.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/02-cpu-scheduling/04-scheduling-problems-for-interviews.pdf)

## Roadmap

By the end, you can:

1. Turn a word problem into explicit scheduling assumptions.
2. Draw FCFS and preemptive SRTF schedules with arrivals.
3. Calculate response, waiting, turnaround, and averages.
4. Explain how changing a tie-break or preemption rule changes the answer.

> [!key]
> **Most scheduling errors come from unstated assumptions or arithmetic, not from the named algorithm.** Declare the model, track arrival and remaining work, then derive metrics from a single timeline.

## A reliable solving method

Before scheduling, record each job's arrival time and CPU bursts. Write whether the algorithm may preempt, what happens on a tie, whether I/O returns the job to the same or a different queue, and whether context-switch time is counted. If the question omits a detail, choose a reasonable convention and state it.

```mermaid
flowchart TD
  I[Read job inputs] --> A[State assumptions]
  A --> Q[Choose next runnable job by policy]
  Q --> T[Advance to next completion or arrival]
  T --> U[Update remaining work and queue]
  U -->|unfinished jobs| Q
  U -->|all done| M[Compute metrics]
```
Figure: A repeatable loop for constructing a scheduling timeline.

## Worked comparison: FCFS and SRTF

Let A arrive at time 0 with a 5-unit burst; B arrives at time 1 with a 2-unit burst. Assume one CPU, zero switch cost, and ties favor the current job.

**FCFS, non-preemptive:** A runs 0–5, then B runs 5–7. A has response 0, turnaround 5, waiting 0. B has response 4, turnaround 6, waiting 4. Average turnaround is 5.5.

**SRTF, preemptive:** A runs 0–1, B arrives and has less remaining work, so B runs 1–3. A resumes 3–7. A has response 0, turnaround 7, waiting 2. B has response 0, turnaround 2, waiting 0. Average turnaround is 4.5. B benefits while A finishes later; this is a trade-off, not a contradiction.

| Policy | Timeline | Completion A/B | Turnaround A/B |
|---|---|---|---|
| FCFS | A 0–5 · B 5–7 | 5 / 7 | 5 / 6 |
| SRTF | A 0–1 · B 1–3 · A 3–7 | 7 / 3 | 7 / 2 |

Always derive waiting from ready intervals. With one CPU burst and no I/O, `waiting = turnaround − burst`; for multi-burst jobs, sum the ready intervals instead. Do not count blocked I/O time as ready-queue waiting.

## A timeline ledger

Maintain a row per job:

| Job | Arrival | Burst(s) | First run | Finish | Remaining |
|---|---:|---|---:|---:|---:|
| A | 0 | 5 | 0 | 7 | 0 |
| B | 1 | 2 | 1 | 3 | 0 |

At each step, the next event is usually the running job's completion, its quantum expiration, an I/O block, or a new arrival that could change a preemptive decision. Move time to that event; update the queue and remaining work; repeat. A final sanity check: every job's total CPU service equals its listed burst total, and the CPU timeline never overlaps two jobs on one processor.

> [!model]
> **Think like a simulator.** At each event boundary, use only jobs that have arrived and are runnable, apply the tie rule, then advance to the next event.

> [!pitfall]
> **Do not calculate averages from rounded intermediate values.** Keep exact integer time boundaries, compute each job's metric, then average at the end.

## Deep dive: solve traces with arrival times and preemption

For each job, record arrival time, CPU burst, first start, each preemption, and completion. If the question asks for waiting time, compute `turnaround - burst` for a single CPU burst with no other modeled blocking; equivalently, sum the time the job spends ready but not running. Response time is `first start - arrival`. Completion time is the final time on the Gantt chart, and turnaround is `completion - arrival`. These definitions prevent a common error: using the first start as the response time and calling it waiting time.

Consider A arriving at 0 with burst 7 and B arriving at 2 with burst 2. Under FCFS, A runs from 0 to 7 and B from 7 to 9. B's response is 5, turnaround 7, and waiting 5. Under SRTF, A runs from 0 to 2, then B preempts with a shorter remaining burst and runs to 4; A resumes until 9. B's response is 0, turnaround 2, and waiting 0; A's turnaround remains 9. This trace shows exactly which job gained and which assumptions created the result.

### Make the timeline unambiguous

For preemptive policies, insert an event whenever a job arrives, finishes, blocks, wakes, or exhausts its quantum. Re-evaluate the policy at each event. If an arriving job ties the current job's remaining time, state the tie-breaking rule. If a task blocks before using its full CPU burst, represent the CPU burst and I/O wait as separate phases rather than treating the wait as CPU work. If context-switch cost is included, show it as a distinct interval so it does not disappear into one process's execution.

Use a ledger to verify the arithmetic. The sum of each job's CPU execution segments must equal its burst. No segment may begin before its arrival. Completion must occur after the final execution segment. For a workload with no I/O, average waiting can be checked both by summing each ready-queue interval and by `turnaround - burst`. A mismatch usually reveals a missing preemption boundary or an incorrect completion time.

### Discuss what an interview model omits

The classic exercises often assume one CPU, known bursts, zero switching cost, no locks, no I/O, and a fixed policy. Real machines have multiple cores, migration, affinity, interrupts, cgroup limits, and dynamic priorities. Solve the stated toy model first; then name one or two assumptions whose removal could change the result. Do not replace the requested calculation with a long discussion of Linux internals. A concise trace plus a clearly stated limitation shows both precision and systems judgment.

### Include switching cost consistently

If a problem says each switch costs 1 ms, decide whether a switch occurs from idle to a task, between two tasks, or when a task resumes after preemption. Apply the same convention throughout the timeline. A switch interval is not CPU burst time for either job, but it can delay every completion after it. Recompute response, waiting, and turnaround from the resulting completion and first-start times; do not add the cost only to the average at the end.

For jobs with I/O, represent the CPU burst and blocked interval separately. A process that blocks releases the CPU, so another job may run during the wait. When the I/O completes, the process re-enters a ready queue. A trace that treats the full wall-clock duration as CPU burst will overestimate CPU demand and misapply the scheduling policy. Ask which events are included in the stated model before solving.

### Present a result that can be audited

An interview answer is strongest when the timeline and the metric can be checked independently. Write arrivals above the time axis, label each execution segment, and write completion times below it. For each job, compute response from its first segment and turnaround from its completion. Then compute waiting from the ready intervals or from turnaround minus burst under the stated assumptions. Finally check that total CPU work matches total burst time and that no job runs before its arrival.

If the interviewer changes the quantum or adds a new arrival, update only the affected event boundaries and explain why the next task changes. Avoid restarting the whole calculation from memory. A compact ledger of remaining burst and ready-queue order makes the reasoning reproducible and exposes whether a preemption condition has actually been met.

### State the tie-breaking convention

If two ready jobs have the same burst or priority, either order may be valid unless the problem defines a tie rule. A common convention is arrival order, then a stable identifier. If a newly arrived job ties the running task's remaining time under SRTF, the scheduler may keep the current task to avoid an unnecessary preemption. Record that choice in the assumptions and apply it consistently. A small tie can shift several later completion times even though every burst length is correct.

## Practice

<details>
<summary>For the worked example, what is B's response time under FCFS and SRTF?</summary>

FCFS: first run is 5, arrival is 1, so response is 4. SRTF: first run is 1, arrival is 1, so response is 0.
</details>

<details>
<summary>Why did A's turnaround grow under SRTF?</summary>

The short job B preempted A and used the CPU first. SRTF lowered B's wait/turnaround while delaying A.
</details>

<details>
<summary>What should you do if two SJF jobs have equal burst length?</summary>

State a tie-break rule, such as earlier arrival or input order, and apply it consistently.
</details>

## Small observation project

Choose three fictional jobs and solve them under FCFS, SJF, and Round Robin. Write assumptions first, then build each timeline and compare average response and turnaround. Change only one job's arrival time and explain which schedules change.

## Interview questions

> [!interview]
> **How do you approach a scheduling problem with incomplete details?**
>
> List missing assumptions—preemption, ties, switch cost, arrivals, I/O handling—and choose and disclose a consistent model before calculating.

> [!interview]
> **How do you verify a Gantt chart?**
>
> Check that no job runs before arrival, each job receives exactly its required CPU service, no single CPU runs two jobs simultaneously, and all completion times follow the policy.

> [!interview]
> **Why might a preemptive algorithm improve average response but worsen one job's turnaround?**
>
> It can let a newly arrived short job start immediately by pausing longer work. The shorter job benefits, while the paused job completes later.

## Quick quiz

1. What do you state before drawing the chart?
2. How is response time calculated?
3. Which time boundary can change a preemptive decision?
4. When is `turnaround − burst` equal to waiting time?

<details>
<summary>Answers</summary>

1. Arrivals, burst data, preemption, ties, and overhead/I/O assumptions.
2. First run minus arrival.
3. A new job arrival, quantum expiry, completion, or block/unblock event.
4. For a single CPU burst with no other interval such as I/O that must be separated.
</details>

## Glossary

- **Gantt chart:** timeline showing which job uses the CPU.
- **Preemptive:** policy can stop a running job before it finishes its burst.
- **Tie-break:** rule that selects among equally ranked jobs.
- **Remaining time:** CPU work still required by a job.
- **Event boundary:** time when arrival, completion, expiration, or I/O changes the scheduling state.

## Practice problems

1. A(0,4), B(1,1), C(2,2): draw FCFS and SRTF timelines; state tie behavior; compute each response and turnaround.
2. A(0,3), B(0,5), quantum 2: draw Round Robin and compute turnarounds.
3. Add a 1-unit switch cost to every change of job. Explain how you would represent it and which formulas need adjustment.

## Further reading & sources

- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (worked CPU scheduling models).
- Linux man-pages, [`sched(7)`](https://man7.org/linux/man-pages/man7/sched.7.html) (platform-specific scheduling policies and controls).

## Cheat Sheet

> [!cheatsheet] Scheduling Problems — Master Cheat Sheet
> ### Setup
> - Record arrival, CPU/I/O bursts, priority, quantum, and preemption.
> - State ties, switch cost, and queue rules.
> ### Simulate
> - At each event, select only arrived runnable work.
> - Advance to next arrival/completion/expiration/block event.
> - Track first run, finish, and remaining CPU work.
> ### Verify
> - `response = first run − arrival`
> - `turnaround = finish − arrival`
> - For a single burst: `waiting = turnaround − burst`.
> - Check CPU service totals and non-overlapping timeline.

## Next

Continue with [Track: Synchronization and Deadlock](../../03-synchronization-and-deadlock/README.md).
