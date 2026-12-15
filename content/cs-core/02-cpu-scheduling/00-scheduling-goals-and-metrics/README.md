# Scheduling Goals and Metrics

CPU scheduling decides which runnable thread gets a processor next.

<!-- hero: program -->

**Track 02: CPU Scheduling · Lecture 13 of 65** · Prerequisites: [process states](../../01-processes-and-threads/00-what-a-process-is/README.md), [context switching](../../01-processes-and-threads/02-context-switching/README.md)

> [!sixty]
> - **Runnable:** ready to use a CPU, not blocked on an event.
> - **Throughput:** completed jobs per unit time.
> - **Turnaround:** completion time minus arrival time.
> - **Waiting:** time a job spends ready but not running.
> - **Response:** time from arrival until its first CPU service.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/02-cpu-scheduling/00-scheduling-goals-and-metrics.pdf)

## Roadmap

By the end, you can:

1. Define throughput, utilization, turnaround, waiting, and response time.
2. Calculate basic metrics from an arrival/completion timeline.
3. Explain why scheduler goals can conflict.
4. Separate CPU scheduling from waiting on I/O.

> [!key]
> **There is no single “best” schedule without a goal and workload.** Improving response time for an interactive task can conflict with maximizing throughput or minimizing average turnaround.

## A CPU has more than one runnable job

An API server may have several runnable threads: one parsing a request, one preparing a response, and one handling a timer. The scheduler selects among runnable work. A thread waiting for disk or network input is blocked and cannot use a CPU until that event makes it runnable again.

```mermaid
flowchart TD
  A[Runnable threads] --> S[Scheduler selects one]
  S --> R[Thread runs]
  R -->|blocks or yields| B[Waits for event]
  B -->|event completes| A
  R -->|preempted| A
```
Figure: Scheduling chooses among runnable work; blocked work returns when its event completes.

Key metrics describe different concerns:

| Metric | Definition for a simple CPU-burst job | Goal often used |
|---|---|---|
| Utilization | Busy CPU time / elapsed time | Keep useful processors busy without confusing busy with productive |
| Throughput | Completed jobs / elapsed time | Increase completed work per time |
| Turnaround | Completion − arrival | Reduce time to finish a job |
| Waiting time | Total time ready but not running | Reduce queueing delay |
| Response time | First run − arrival | Get interactive work started quickly |
| Fairness | How service is distributed among runnable jobs | Avoid one class being ignored |

For one job with one CPU burst and no I/O, waiting time equals turnaround minus burst length. With multiple CPU and I/O bursts, waiting time is the sum of ready-queue intervals; it is not simply turnaround minus total CPU time unless all other intervals are accounted for.

## Calculate a simple timeline

Job A arrives at time 0, needs 3 ms of CPU, and finishes at time 5 ms. In this toy timeline, it waited 2 ms before its first run and then ran continuously.

```python
arrival = 0
first_run = 2
completion = 5
cpu_burst = 3
print("response:", first_run - arrival)
print("turnaround:", completion - arrival)
print("waiting:", completion - arrival - cpu_burst)
```

The same arithmetic in JavaScript:

```javascript
const arrival = 0;
const firstRun = 2;
const completion = 5;
const cpuBurst = 3;
console.log("response:", firstRun - arrival);
console.log("turnaround:", completion - arrival);
console.log("waiting:", completion - arrival - cpuBurst);
```

Verified output:

```tex
response: 2
turnaround: 5
waiting: 2
```

The Python and JavaScript snippets calculate the same values. This assumes one uninterrupted CPU burst after the first run.

> [!model]
> **A schedule is a timeline; each metric measures a different part of it.** Mark arrivals, running intervals, blocked intervals, and completion before calculating.

> [!pitfall]
> **High utilization is not the same as good latency.** A CPU can stay busy while interactive jobs wait too long; throughput can rise while one long job's turnaround worsens.

## Deep dive: calculate each metric from a timeline

Suppose three jobs arrive at time 0 with CPU bursts A=6 ms, B=2 ms, and C=4 ms. Under FCFS in that order, A runs from 0 to 6, B from 6 to 8, and C from 8 to 12. Completion times are 6, 8, and 12. Turnaround time is completion minus arrival, so it is 6, 8, and 12 ms. Waiting time is turnaround minus CPU burst, so it is 0, 6, and 8 ms. Response time is the first start minus arrival, which happens to equal waiting time here because each job runs once without preemption.

The averages are useful but incomplete. Average turnaround is 26/3 ms, while the last job waits 8 ms. A service might care more about the slowest request or the 99th percentile than the mean. A batch system might care about completed jobs per second, while an interactive system values time to first response. Always say which statistic you are optimizing and over which population.

### The goals can conflict

Improving throughput by running long CPU bursts continuously can delay a short interactive request. Giving every process a tiny time slice can make response feel fair but spend more time switching. Prioritizing urgent work can reduce its response time while increasing delay for background tasks. A scheduler is making a policy choice under a finite CPU budget; it cannot minimize every metric for every workload at the same time.

Fairness also needs a definition. Equal CPU time over a short interval differs from equal long-term share, equal opportunity per user, or meeting a deadline. A weighted scheduler may intentionally give one service twice the CPU share of another. Real systems often use weights, priority classes, deadlines, affinity, and group-level controls together. These mechanisms describe policy, while the runnable queue and timer describe parts of implementation.

### Measure the workload at the right layer

CPU utilization says how much time processors were busy, not whether useful requests completed. High utilization can be healthy if throughput and latency are good; low utilization can coexist with poor latency when requests wait on a lock or remote service. To diagnose scheduling, pair per-thread CPU time with run-queue delay, context switches, blocked time, and end-to-end request latency. A CPU-bound job spends time running; an I/O-bound job alternates short bursts with waits. Their experience changes differently when the quantum or priority changes.

When comparing policies, keep the workload and arrival assumptions fixed. Include switching overhead if it is material, state whether jobs can be preempted, and specify tie-breaking. A timeline makes these assumptions visible and lets another reader reproduce every metric.

### Distinguish throughput from latency

Throughput is completions per unit time; latency is the time an individual job spends from its chosen start point to completion. A scheduler can increase throughput by keeping the CPU busy with long jobs while worsening the response time of short jobs. It can improve response time by preempting long work frequently, with extra switching overhead that reduces total completed work. When a problem gives both arrival times and CPU bursts, calculate the metric requested instead of assuming one algorithm is "better" overall.

For a service, define whether latency begins at arrival at the load balancer, entry into an application queue, or start of CPU execution. If queue time is excluded, a scheduler can appear fast while requests wait outside the measured interval. Likewise, throughput measured only for successful responses can hide timeouts and rejected jobs. Keep the measurement boundary and failure policy consistent when comparing two schedules.

### Deadline and fairness constraints

An average response goal does not ensure deadlines. A task can meet the average while a small fraction misses a hard deadline. A real-time system reasons about worst-case execution time, release period, and deadline; general-purpose scheduling usually offers softer guarantees. Fairness also has a scope: tasks, processes, users, tenants, or cgroups. Equal shares at one level do not imply equal shares at another when groups have different numbers of runnable threads.

### Calculate response and waiting on a preemptive trace

Suppose A arrives at 0 with burst 8, B arrives at 2 with burst 2, and the policy is SRTF. A starts at 0. At time 2, A has 6 ms remaining and B arrives with 2 ms, so B preempts A. B runs from 2 to 4 and completes. A resumes and finishes at 10. A's response time is 0 and its turnaround is 10; its waiting time is 2 ms while B runs. B's response is 0, turnaround is 2, and waiting is 0. The CPU executed 10 ms total, equal to the sum of bursts, so the trace passes a useful consistency check.

If there is a tie at time 2, the answer depends on the rule. A scheduler may keep the current task or choose the new one. Write the rule beside the timeline. A clear convention is more valuable than an unspoken assumption that happens to match one answer key.

### Watch for coordinated omission in tests

A load generator that sends a new request only after the previous one completes reduces offered load precisely when the server slows down. This can make latency appear better than it is under a fixed arrival rate. A scheduling comparison should use a workload that preserves the intended arrival pattern and records requests that timed out or were rejected. The same lesson applies to CPU simulations: a job arrival process is part of the workload, not just a list of burst lengths.

## Practice

<details>
<summary>A job arrives at 4, first runs at 7, and completes at 13. Find response and turnaround.</summary>

Response is `7 − 4 = 3`; turnaround is `13 − 4 = 9` time units.
</details>

<details>
<summary>Why should blocked time not be counted as ready-queue waiting?</summary>

The job is waiting for an external event and cannot run yet. A scheduler cannot select it until it becomes runnable.
</details>

<details>
<summary>Which metric best captures how quickly a newly arrived interactive job first gets CPU time?</summary>

Response time.
</details>

## Small observation project

Record the CPU time and wall-clock time of a short command that performs computation, then one that waits for a timer. Compare CPU utilization with elapsed time. Tools and process accounting differ by OS; the point is to distinguish running from waiting.

## Interview questions

> [!interview]
> **How do waiting time and response time differ?**
>
> Waiting time sums intervals in the ready queue. Response time is the delay from arrival until the first time the job runs. A job can have a short response time but large later waiting time.

> [!interview]
> **Why can minimizing average turnaround be unfair?**
>
> A schedule optimized for short jobs can repeatedly delay long jobs. The average may improve while an individual job experiences starvation or an unacceptable tail.

> [!interview]
> **What is the difference between throughput and utilization?**
>
> Utilization measures how much time the CPU is busy. Throughput measures how many jobs complete per time. Busy work can consume CPU without completing useful jobs quickly.

## Quick quiz

1. Turnaround equals completion minus what?
2. When does response time stop accumulating?
3. Is a blocked thread runnable?
4. Name one conflict among scheduling goals.

<details>
<summary>Answers</summary>

1. Arrival time.
2. On its first CPU service.
3. No.
4. Low average turnaround can conflict with fairness or the turnaround of long jobs.
</details>

## Glossary

- **Runnable:** eligible to be scheduled on a CPU.
- **Utilization:** fraction of elapsed time a processor is busy.
- **Throughput:** jobs completed per unit time.
- **Turnaround:** elapsed time from arrival to completion.
- **Response time:** delay from arrival to first service.

## Practice problems

1. A job arrives at 2, first runs at 5, uses 4 CPU units, and completes at 11. Find response, turnaround, and (under the one-burst assumption) waiting time.
2. Draw two schedules for one 8-unit and three 1-unit jobs. Compare average turnaround and the long job's turnaround.
3. For an interactive API, rank response time, throughput, fairness, and utilization; explain why you chose that order.

## Further reading & sources

- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (CPU scheduling).
- Linux man-pages, [`sched(7)`](https://man7.org/linux/man-pages/man7/sched.7.html) (Linux scheduling interfaces; Linux policy details are platform-specific).

## Cheat Sheet

> [!cheatsheet] Scheduling Goals and Metrics — Master Cheat Sheet
> ### Metrics
> - `turnaround = completion − arrival`
> - `response = first run − arrival`
> - `waiting = total time ready but not running`
> - `throughput = completed jobs / elapsed time`
> - `utilization = busy time / elapsed time`
> ### Choose a goal
> - Response: interactive feel.
> - Turnaround: time to finish.
> - Throughput: completed work per time.
> - Fairness: service distribution; check for starvation and tails.

## Next

Continue with [First Come First Served, Shortest Job First and Priority](../01-first-come-first-served-shortest-job-first-and-priority/README.md).
