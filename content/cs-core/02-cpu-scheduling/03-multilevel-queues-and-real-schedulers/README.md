# Multilevel Queues and Real Schedulers

Multiple runnable classes often need different service rules, so operating systems combine queues and policies.

<!-- hero: program -->

**Track 02: CPU Scheduling · Lecture 16 of 65** · Prerequisites: [FCFS and priority](../01-first-come-first-served-shortest-job-first-and-priority/README.md), [Round Robin](../02-round-robin-and-time-slices/README.md)

> [!sixty]
> - **Multilevel queue:** separate runnable classes with a policy for each class.
> - **Feedback queue:** a job can move between priority levels as its behavior is observed.
> - **Interactive hint:** frequent blocking/yielding may suggest short CPU bursts.
> - **Starvation risk:** lower queues can be ignored without aging, boosts, or reserved service.
> - **Real scheduler:** adds priorities, accounting, CPU topology, wakeups, and platform policy.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/02-cpu-scheduling/03-multilevel-queues-and-real-schedulers.pdf)

## Roadmap

By the end, you can:

1. Distinguish fixed multilevel queues from multilevel feedback queues.
2. Trace how a feedback policy can react to CPU-burst behavior.
3. Explain starvation and one mechanism that limits it.
4. Explain why a classroom scheduler is not a full description of a production kernel.

> [!key]
> **A queue hierarchy needs both placement and service rules.** Feedback can adapt placement, but real schedulers also account for priorities, CPUs, wakeups, load balancing, and policy constraints.

## Foreground work and background work

A machine may have interactive tasks that should start quickly and background jobs that can wait. A fixed multilevel queue places each task in a class and may use Round Robin inside each class. The policy must say how the CPU is divided between classes; giving permanent strict precedence to the foreground queue can starve background work.

A multilevel feedback queue (MLFQ) changes a task's queue based on observed behavior. A classic teaching policy starts new work at a high priority. If it repeatedly consumes its whole time allotment, it moves to a lower queue; a task that often blocks early may stay higher. A periodic priority boost can give long-waiting work another chance. These are policy examples, not rules all OS schedulers use.

```mermaid
flowchart TD
  N[New job] --> H[High-priority queue]
  H -->|uses full allotment| L[Lower-priority queue]
  H -->|blocks early| H
  L -->|periodic boost| H
  H --> R[Runs when selected]
  L --> R
```
Figure: One classic MLFQ teaching policy; implementations choose different rules.

The scheduler needs to answer: how many queues exist, which runs first, how long a job receives, what counts as “uses its allotment,” how jobs move, whether priorities age, and how the policy behaves across multiple CPUs. Without those details, “MLFQ is fair” or “interactive work is high priority” is incomplete.

## Why production schedulers are more involved

| Concern | Why a simple queue diagram is not enough |
|---|---|
| Multiple CPUs | Runnable work must be placed and balanced across cores |
| CPU affinity/topology | Moving work can improve or hurt cache locality |
| Priorities and real-time classes | Some work has constraints different from ordinary time sharing |
| Wakeups and blocking | Newly ready work may need prompt service without starving others |
| Resource groups | A group may receive a share independently of its number of threads |
| Power and latency goals | Frequency, idle states, and wakeup cost affect observed behavior |

Linux exposes scheduling policy and priority interfaces through `sched(7)`, but the manual's API is not a promise that the kernel implements a textbook FCFS/SJF/MLFQ policy. The policy and its implementation are version- and configuration-dependent. Inspect the target system rather than extrapolating from a teaching model.

## A tiny feedback-policy trace

Consider one job with CPU bursts 1, 1, then 5 time units separated by I/O. A simple model can keep early-blocking bursts at a high queue and demote work that consumes its whole allotment. This teaches the feedback idea, not a production scheduler.

```python
bursts = [1, 1, 5]
allotment = 2
queue = "high"
for burst in bursts:
    if burst < allotment:
        print(f"burst {burst}: blocks early; stays {queue}")
    else:
        print(f"burst {burst}: uses {allotment} units; demote")
        queue = "low"
```

The JavaScript equivalent:

```javascrip
const bursts = [1, 1, 5];
const allotment = 2;
let queue = "high";
for (const burst of bursts) {
  if (burst < allotment) console.log(`burst ${burst}: blocks early; stays ${queue}`);
  else { console.log(`burst ${burst}: uses ${allotment} units; demote`); queue = "low"; }
}
```

Verified JavaScript output:

```tex
burst 1: blocks early; stays high
burst 1: blocks early; stays high
burst 5: uses 2 units; demote
```

The toy treats one CPU burst as a single observation. A real policy accounts for time across time slices and often maintains an allotment counter.

> [!model]
> **A feedback scheduler treats recent behavior as a hint, not a permanent identity.** The policy should include a path back to service for jobs that were demoted.

> [!pitfall]
> **Do not describe a real scheduler as “just MLFQ” unless the platform documentation says so.** Production policies include details absent from the classroom model and change over time.

## Practice

<details>
<summary>Why can strict priority among fixed queues starve a lower queue?</summary>

If higher-priority work is always runnable and always wins, lower-priority work may never be selected.
</details>

<details>
<summary>What does a periodic priority boost try to solve?</summary>

It gives long-waiting lower-queue work a chance to run, reducing starvation in the teaching policy.
</details>

<details>
<summary>Why can one CPU queue policy behave differently on a many-core machine?</summary>

Work must be distributed across CPUs, and affinity, load balancing, cache locality, and per-CPU queues affect decisions.
</details>

## Small observation projec

On a Linux machine, inspect the scheduler policy and priority exposed for a process/thread using available tools such as `chrt` or `/proc`. Compare a normal task with a deliberately low-priority test task. Do not change system-wide scheduling policy on a production machine; tools and fields vary by distribution and permissions.

## Interview questions

> [!interview]
> **How does MLFQ approximate short-job preference without knowing job length?**
>
> It observes behavior. A task that uses its full CPU allotment can be moved lower; a task that blocks quickly may remain higher. This is a heuristic and can be manipulated or misclassify behavior.

> [!interview]
> **How can an MLFQ reduce starvation?**
>
> Use periodic boosts, aging, or service guarantees so a job cannot remain indefinitely at the lowest level.

> [!interview]
> **What changes when scheduling across several cores?**
>
> The scheduler must place work on CPUs and balance load while considering affinity and cache locality, not just select the next item from one global queue.

## Quick quiz

1. Does a fixed multilevel queue necessarily change a task's class?
2. What observed behavior might a classic feedback queue use to demote work?
3. Name one anti-starvation mechanism.
4. Why is `sched(7)` not a generic algorithm specification?

<details>
<summary>Answers</summary>

1. No; placement may be fixed by class.
2. Repeatedly consuming the allotted CPU time.
3. Aging, periodic boost, or reserved service.
4. It documents Linux interfaces and behavior, not a portable classroom scheduling algorithm.
</details>

## Glossary

- **Multilevel queue:** multiple runnable queues with class-specific service rules.
- **MLFQ:** a teaching family of policies that moves jobs between queues based on observed behavior.
- **Allotment:** total CPU time a job may use at a level before its policy changes.
- **Starvation:** a job waits indefinitely or unacceptably long for service.
- **Load balancing:** moving work among CPUs to distribute runnable load.

## Practice problems

1. Design three MLFQ rules: new-job placement, demotion, and priority boost. Simulate one interactive and one CPU-bound job.
2. Give a workload that could trick a feedback heuristic and propose a more robust measurement rule.
3. List what you would inspect before explaining the scheduler behavior of a specific operating system release.

## Further reading & sources

- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (multi-level feedback queues and multiprocessor scheduling).
- Linux man-pages, [`sched(7)`](https://man7.org/linux/man-pages/man7/sched.7.html) (Linux scheduling policies and interfaces).

## Next

Continue with [Scheduling Problems for Interviews](../04-scheduling-problems-for-interviews/README.md).

## Cheat Sheet

> [!cheatsheet] Multilevel Queues and Real Schedulers — Master Cheat Sheet
> ### Queue rules
> - Fixed multilevel queue: class placement may stay fixed.
> - MLFQ: observed CPU/blocking behavior changes queue placement.
> - Define selection, quantum, allotment, demotion, promotion, and boosts.
> ### Production concerns
> - Starvation, priorities, multiple CPUs, affinity, wakeups, groups, and latency goals.
> - Treat Linux/Windows/macOS policy details as version-specific; consult the target's docs.
