# First Come First Served, Shortest Job First and Priority

These three scheduling rules choose runnable work using arrival order, predicted length, or importance.

<!-- hero: program -->

**Track 02: CPU Scheduling · Lecture 14 of 65** · Prerequisites: [scheduling goals and metrics](../00-scheduling-goals-and-metrics/README.md)

> [!sixty]
> - **FCFS:** run jobs in arrival order; simple and non-preemptive in its basic form.
> - **SJF:** choose the shortest next CPU burst; minimizes average waiting for known same-time bursts.
> - **SRTF:** preemptive version that chooses the shortest remaining time.
> - **Priority:** choose the highest-priority runnable job; numeric conventions differ.
> - **Risk:** long jobs can starve; aging gradually raises their priority.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/02-cpu-scheduling/01-first-come-first-served-shortest-job-first-and-priority.pdf)

## Roadmap

By the end, you can:

1. Build FCFS and SJF schedules for jobs with known burst lengths.
2. Calculate waiting and turnaround times from a Gantt chart.
3. Distinguish non-preemptive SJF from preemptive SRTF.
4. Explain prediction, starvation, and aging in priority scheduling.

> [!key]
> **Short-first scheduling can reduce average waiting, but it needs a burst estimate and can delay long jobs.** FCFS needs no estimate, while priority scheduling makes importance explicit and needs a starvation policy.

## Three jobs arrive together

Suppose A needs 5 CPU units, B needs 2, and C needs 1; all arrive at time 0. Under FCFS in order A, B, C, the waiting times are 0, 5, and 7. Under non-preemptive SJF, the order C, B, A gives waiting times 0, 1, and 3. This comparison assumes known CPU bursts, all jobs arrive together, and no I/O or context-switch cost.

```mermaid
flowchart TD
  F[FCFS: A 5, B 2, C 1] --> G[Average wait: 4]
  S[SJF: C 1, B 2, A 5] --> H[Average wait: 1.33]
```
Figure: Same jobs, different order; time is measured from a common arrival at zero.

SJF's optimality claim is narrow: if all jobs are available together, their single CPU burst lengths are known, and the objective is average waiting time on one processor, placing shorter bursts first minimizes that average. Real schedulers do not know a process's future CPU bursts exactly. They may use history or other policies, each with trade-offs.

FCFS is easy to reason about, but a short task can wait behind one long task; this is the convoy effect. SJF avoids that case when burst estimates are accurate, but an endless stream of short jobs can postpone a long one. **Aging** raises a waiting job's priority over time to reduce starvation. Preemptive SRTF can improve short-job response when new jobs arrive, but adds preemption and prediction costs.

Priority scheduling chooses according to a configured order, not necessarily burst length. Systems may use static or dynamic priority, and “larger number means higher priority” is not universal. A high-priority stream can starve low-priority work; aging or reserved service can help. Priority inversion occurs when a high-priority task waits on a resource held by a lower-priority task; priority inheritance is one mitigation used by some systems.

## A toy SJF ordering

This example sorts same-arrival jobs by a known burst. It illustrates a rule; it does not model a kernel scheduler.

```python
jobs = [("A", 5), ("B", 2), ("C", 1)]
order = sorted(jobs, key=lambda job: job[1])
time = 0
waiting = {}
for name, burst in order:
    waiting[name] = time
    time += burs
print("order:", " -> ".join(name for name, _ in order))
print("average waiting:", sum(waiting.values()) / len(waiting))
```

Equivalent JavaScript:

```javascript
const jobs = [["A", 5], ["B", 2], ["C", 1]];
const order = [...jobs].sort((a, b) => a[1] - b[1]);
let time = 0;
const waits = [];
for (const [name, burst] of order) { waits.push(time); time += burst; }
console.log("order:", order.map(([name]) => name).join(" -> "));
console.log("average waiting:", (waits.reduce((a, b) => a + b, 0) / waits.length).toFixed(2));
```

Output from the JavaScript run:

```tex
order: C -> B -> A
average waiting: 1.33
```

The example assumes every job is available before scheduling begins. Different arrival times require skipping jobs that have not arrived.

> [!model]
> **Every scheduling rule needs a selection key.** FCFS uses arrival order, SJF uses the next burst estimate, and priority uses an importance ordering.

> [!pitfall]
> **SJF does not magically know the future.** Its clean average-wait result assumes known bursts and simultaneous availability. A real policy must estimate or approximate.

## Deep dive: when the short-job advantage has a cost

Take two jobs that arrive together: a long job L needs 10 ms and a short job S needs 1 ms. FCFS with L first finishes them at times 10 and 11. Their turnaround times are 10 and 11 ms, with an average of 10.5 ms. Nonpreemptive SJF runs S first, completing it at 1, then L at 11. The average turnaround becomes 6 ms. The improvement comes from reducing the time short work spends behind a long burst.

Now give L arrival time 0 and S arrival time 1. Nonpreemptive SJF has already started L when S arrives, so it cannot help S until L finishes at time 10; S completes at 11. Shortest Remaining Time First (SRTF), the preemptive version, can pause L at time 1, run S until time 2, then resume L. S completes at 2 and L at 11. The short job's response improves, but L waits for another dispatch and the system may pay extra switching cost.

### The hidden-information problem

The scheduler usually does not know a job's exact future CPU burst. An interactive program can alternate computation and I/O, and a request's work may depend on data that has not arrived yet. A teaching SJF trace assumes the burst values are known; a production scheduler must estimate behavior or use observable signals such as recent CPU use, priorities, or deadlines. Estimation can be wrong, so do not present theoretical SJF optimality as a promise that the OS knows the future.

Priority scheduling adds another policy axis. A high-priority job can preempt or jump ahead of lower-priority work, reducing its delay. If high-priority work keeps arriving, a low-priority job can starve. Aging raises a waiting task's effective priority over time; quotas or reserved shares can also guarantee some progress. These approaches trade strict preference for bounded waiting. A priority value is meaningful only with the scheduler's rules: numeric direction, preemption behavior, inheritance for lock holders, and interaction with other priority classes.

### Read the metric that changed

When SJF lowers average turnaround, it does not necessarily improve maximum waiting, fairness, deadline misses, or throughput once switching costs are included. Long jobs can suffer badly behind a stream of short arrivals. Evaluate distributions and class-level outcomes, not only one mean. For an interactive service, track time to first response and tail latency. For batch jobs, track completion time and starvation. The right policy depends on which delay the system promises to bound.

### Analyze the convoy effect

FCFS is easy to implement and does not require knowing future burst lengths, but a long CPU-bound job at the front of the queue can delay many short jobs behind it. This is sometimes called the convoy effect. If the long job blocks for I/O, dependent or unrelated jobs may all wait even though the CPU could run other work. FCFS is therefore attractive when simplicity and arrival order matter, but it can produce poor response for mixed workloads.

SJF can reduce average waiting when job lengths are known, yet it may repeatedly postpone long jobs as short jobs arrive. Priority scheduling can produce a similar starvation pattern. Aging, a minimum share, or a deadline can limit the delay, but each changes the policy's objective. In an interview, mention the cost of the policy you choose and the specific guarantee you need: low average turnaround, bounded waiting, or strict priority.

### Separate nonpreemptive SJF from SRTF

Nonpreemptive SJF chooses the shortest burst among jobs ready when the CPU becomes available, then lets that job finish its CPU burst. SRTF can interrupt the current job when a newly ready job has less remaining CPU time. These policies can produce different timelines even with the same arrivals. If a question says simply "shortest job first," ask whether preemption is allowed or state the convention you are using.

Priority also needs a tie rule and a starvation policy. If two jobs have equal priority, FCFS within the priority class is one reasonable rule. Aging can raise the priority of a task that has waited for a long time, but the rate of aging affects both fairness and the intended priority order. In production, priorities can be inherited temporarily when a high-priority task waits on a lock held by a low-priority task; otherwise unrelated medium-priority work can delay the lock holder and indirectly block urgent work.

### Distinguish starvation from a long wait

A long job can wait a long time under SJF or priority scheduling without being starved if the workload is finite and it eventually runs. Starvation means the policy can indefinitely postpone a task while the system continues to make progress on others. Aging, reservations, or an explicit maximum wait can change that liveness property. When analyzing a policy, state whether arrivals continue forever and whether every ready task eventually receives service.

## Practice

<details>
<summary>With bursts A=4, B=1, C=2 and all arriving at zero, what is the SJF order?</summary>

C, B, A is not correct; sorted shortest-first is B, C, A.
</details>

<details>
<summary>What starvation risk can SJF create?</summary>

A long job can keep waiting if shorter jobs continually arrive and are selected first.
</details>

<details>
<summary>How does aging address starvation in a priority system?</summary>

It raises a job's priority as it waits, making eventual service more likely.
</details>

## Small observation project

Create a list of short and long CPU jobs and compute FCFS and SJF waiting times. Then add arrival times that stagger the jobs. Record when an SJF scheduler is idle because all available jobs are gone even though a shorter job will arrive later; a non-preemptive scheduler cannot run a job before it arrives.

## Interview questions

> [!interview]
> **Why does SJF minimize average waiting time under its assumptions?**
>
> For jobs all available at once on one processor, swapping a longer job before a shorter one adds the shorter job's burst to its waiting time without reducing the long job's earlier wait. Repeatedly placing shorter bursts first minimizes the sum of waits.

> [!interview]
> **What is the difference between SJF and SRTF?**
>
> Basic SJF is non-preemptive and selects the shortest next burst when the CPU becomes free. SRTF may preempt the running job when a newly available job has a shorter remaining time.

> [!interview]
> **How do you prevent priority starvation?**
>
> Use aging or another fairness mechanism that eventually increases service for work that has waited. The design must also preserve urgent work's latency goals.

## Quick quiz

1. What selection key does FCFS use?
2. Which assumption makes SJF's simple comparison possible?
3. What is aging?
4. What is the convoy effect?

<details>
<summary>Answers</summary>

1. Arrival order.
2. The scheduler knows the next CPU burst lengths, and the compared jobs are available.
3. Gradually raising priority with waiting time.
4. Short jobs wait behind a long job under arrival-order service.
</details>

## Glossary

- **FCFS:** first come, first served.
- **SJF:** shortest job/CPU burst first, usually non-preemptive in the basic model.
- **SRTF:** shortest remaining time first; a preemptive SJF variant.
- **Aging:** priority adjustment based on time spent waiting.
- **Priority inversion:** a high-priority task is delayed by a lower-priority holder of a needed resource.

## Practice problems

1. For A=5, B=2, C=1 (all at zero), compute both average waiting time and average turnaround for FCFS A-B-C and SJF C-B-A.
2. Add arrival times A at 0 (burst 5), B at 1 (burst 1), and C at 2 (burst 2). Draw a non-preemptive SJF schedule and explain each decision.
3. Propose a priority-aging rule and identify a case where it could delay urgent work.

## Further reading & sources

- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (scheduling policies and trade-offs).
- Linux man-pages, [`sched(7)`](https://man7.org/linux/man-pages/man7/sched.7.html) (Linux's actual policy interfaces; not a generic SJF implementation).

## Next

Continue with [Round Robin and Time Slices](../02-round-robin-and-time-slices/README.md).

## Cheat Sheet

> [!cheatsheet] FCFS, SJF and Priority — Master Cheat Sheet
> ### FCFS
> - Run in arrival order; simple, no burst prediction.
> - Can create a convoy behind long work.
> ### SJF / SRTF
> - SJF: shortest next burst, non-preemptive base model.
> - SRTF: preemptive, shortest remaining time.
> - Optimal average waiting only under known-burst/common-arrival assumptions.
> - Long jobs can starve; aging helps.
> ### Priority
> - Explicitly rank importance; numeric direction varies.
> - Starvation and priority inversion are distinct risks.
