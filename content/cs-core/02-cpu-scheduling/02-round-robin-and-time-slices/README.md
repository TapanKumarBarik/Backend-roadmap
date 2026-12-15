# Round Robin and Time Slices

Round Robin gives each runnable job a turn, then cycles back to unfinished work.

<!-- hero: program -->

**Track 02: CPU Scheduling · Lecture 15 of 65** · Prerequisites: [scheduling goals](../00-scheduling-goals-and-metrics/README.md), [FCFS and SJF](../01-first-come-first-served-shortest-job-first-and-priority/README.md)

> [!sixty]
> - **Queue:** runnable jobs wait in a circular order.
> - **Quantum:** each job runs for at most one time slice before rejoining if unfinished.
> - **Preemption:** the scheduler can stop a job when its slice expires.
> - **Trade-off:** shorter slices improve first-service opportunities but add more switching.
> - **Assumption:** equal turns do not imply equal useful work or equal response time.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/02-cpu-scheduling/02-round-robin-and-time-slices.pdf)

## Roadmap

By the end, you can:

1. Simulate Round Robin from a ready queue and a chosen quantum.
2. Calculate response, waiting, and turnaround times from its timeline.
3. Explain how quantum size changes responsiveness and overhead.
4. Identify assumptions that make a response-time estimate unreliable.

> [!key]
> **Round Robin bounds one uninterrupted turn, not a job's total completion time.** Its response depends on how many runnable jobs are ahead, arrivals, priorities, blocking, and switch overhead.

## A terminal shares CPU time

Interactive programs should get a chance to run without waiting for one CPU-heavy job to finish. Round Robin places runnable jobs in a queue and gives the head job up to `q` time units. If it finishes, it leaves; if it still needs CPU, it goes to the tail. A blocking job leaves the runnable queue until its event completes.

```mermaid
flowchart TD
  Q[Ready queue] --> H[Run head for at most q]
  H -->|finished| D[Done]
  H -->|unfinished| T[Move to tail]
  T --> Q
  H -->|blocks for event| B[Wait for event]
  B -->|ready again| Q
```
Figure: One Round Robin turn and the job's next destination.

For A=5, B=2, C=1 with all arrivals at zero and `q=2`, the schedule is `A(0–2), B(2–4), C(4–5), A(5–7), A(7–8)`. The first round gives B and C early service; A then uses remaining turns to finish. Response time here is zero for all jobs because each begins in the initial queue, while turnaround differs.

If `n` jobs remain continuously runnable with equal priority and no arrivals, a rough upper bound for the start of a job after the current turn is about `(n−1)q`, plus switching and other interruptions. Real systems have more queues and policies, so do not present this as a universal guarantee.

## A toy simulation

Python version; it records each time slice for jobs that arrive together. It omits arrivals during the run, blocking, and switch cost.

```python
jobs = [("A", 5), ("B", 2), ("C", 1)]
quantum = 2
remaining = dict(jobs)
queue = [name for name, _ in jobs]
time = 0
timeline = []
while queue:
    name = queue.pop(0)
    run = min(quantum, remaining[name])
    timeline.append(f"{name}({time}-{time + run})")
    time += run
    remaining[name] -= run
    if remaining[name] > 0:
        queue.append(name)
print(" -> ".join(timeline))
```

JavaScript version:

```javascrip
const jobs = [["A", 5], ["B", 2], ["C", 1]];
const quantum = 2;
const remaining = new Map(jobs);
const queue = jobs.map(([name]) => name);
let time = 0;
const timeline = [];
while (queue.length) {
  const name = queue.shift();
  const run = Math.min(quantum, remaining.get(name));
  timeline.push(`${name}(${time}-${time + run})`);
  time += run;
  remaining.set(name, remaining.get(name) - run);
  if (remaining.get(name) > 0) queue.push(name);
}
console.log(timeline.join(" -> "));
```

Verified JavaScript output:

```tex
A(0-2) -> B(2-4) -> C(4-5) -> A(5-7) -> A(7-8)
```

The Python version models the same queue and should produce the same timeline when run with Python 3.

> [!model]
> **A quantum is the maximum turn before reconsidering the queue.** It is not the time a job is guaranteed to complete, nor a fixed promise used by every production scheduler.

> [!pitfall]
> **A smaller quantum is not free responsiveness.** It can increase scheduler and context-switch work; an excessively large quantum approaches FCFS behavior.

## Practice

<details>
<summary>With A=4, B=1, C=2 and quantum 2, all arriving at zero, what is the order of turns?</summary>

A runs 0–2, B runs 2–3 and finishes, C runs 3–5 and finishes, then A runs 5–7. The order is A, B, C, A.
</details>

<details>
<summary>How does a job that blocks during its turn rejoin?</summary>

It waits outside the runnable queue. When the awaited event completes, it becomes runnable and re-enters according to the scheduler's policy.
</details>

<details>
<summary>What can a very large quantum make Round Robin resemble?</summary>

FCFS, because jobs may run for a long time before the scheduler rotates to another job.
</details>

## Small observation projec

Simulate the same jobs with `q=1`, `q=2`, and `q=5`. Compare first-service times, completion times, number of turns, and the number of potential preemptions. Keep the job set constant so the quantum is the only changed factor.

## Interview questions

> [!interview]
> **Why does Round Robin help interactive response?**
>
> It gives each runnable job a turn instead of letting one CPU-bound job run until completion. The benefit depends on queue length, arrival pattern, priorities, and overhead.

> [!interview]
> **What is the cost of choosing a tiny time slice?**
>
> More frequent rotation can increase scheduler and context-switch work and disturb working sets, reducing useful CPU time.

> [!interview]
> **Is Round Robin fair?**
>
> It offers equal turns under the basic equal-priority model, but equal CPU slices do not guarantee equal progress, completion time, or fairness across priorities and resource usage.

## Quick quiz

1. What happens to an unfinished job at the end of its quantum?
2. Does quantum expiration itself mean the job is complete?
3. What does an excessively large quantum approximate?
4. Name two factors besides quantum that affect response time.

<details>
<summary>Answers</summary>

1. It returns to the tail of the runnable queue in the basic model.
2. No.
3. FCFS-like behavior.
4. Runnable queue length, arrivals, blocking, priorities, switch cost, and other work.
</details>

## Glossary

- **Round Robin:** cyclic scheduling that gives runnable jobs a turn.
- **Quantum/time slice:** maximum duration of one turn in the basic model.
- **Preemption:** stopping a running job so another can run.
- **Ready queue:** jobs eligible to run and waiting for a CPU.

## Practice problems

1. Draw a Round Robin timeline for P=5, Q=3, R=1 at `q=2`; calculate each turnaround time.
2. Repeat with `q=1` and count the turns. Explain how that affects overhead in a real system.
3. Add a job arriving at time 1 and state the queue-insertion rule you assume before calculating its first response time.

## Further reading & sources

- Arpaci-Dusseau and Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) (scheduling and time-slice trade-offs).
- Linux man-pages, [`sched(7)`](https://man7.org/linux/man-pages/man7/sched.7.html) (Linux scheduling policy interfaces).

## Next

Continue with [Multilevel Queues and Real Schedulers](../03-multilevel-queues-and-real-schedulers/README.md).

## Cheat Sheet

> [!cheatsheet] Round Robin and Time Slices — Master Cheat Sheet
> ### Turn
> - Run queue head for at most `q`.
> - If unfinished and still runnable, move to tail.
> - If blocked, wait for event; rejoin when ready.
> ### Trade-off
> - Smaller `q`: more frequent service, more overhead.
> - Larger `q`: fewer switches, more FCFS-like delay.
> - Response is not completion; account for arrivals, queue length, priorities, and blocking.
