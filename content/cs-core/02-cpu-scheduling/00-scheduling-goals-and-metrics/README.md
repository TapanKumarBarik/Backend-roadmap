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

```javascrip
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

## Small observation projec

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

## Next

Continue with [First Come First Served, Shortest Job First and Priority](../01-first-come-first-served-shortest-job-first-and-priority/README.md).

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
