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

```javascript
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

## Deep dive: choose a quantum against real costs

Let three jobs A, B, and C arrive together with bursts 5, 3, and 1 ms. With a round-robin quantum of 2 ms and no switching overhead, the CPU runs A from 0 to 2, B from 2 to 4, C from 4 to 5 and completes it, then A from 5 to 7, B from 7 to 8 and completes it, and finally A from 8 to 9. The first response starts are 0, 2, and 4 ms; completion times are 9, 8, and 5 ms. The queue order and the rule for a job that finishes exactly at a slice boundary must be stated to make the trace reproducible.

A very small quantum gives each runnable job frequent opportunities to run, which can improve response time for short bursts. But every preemption or dispatch consumes work: registers and scheduler state must be managed, caches may be disrupted, and the kernel may need to update timers and queues. If the quantum is far shorter than the typical useful CPU burst, overhead can become large relative to application work. A very large quantum reduces switching and makes round robin behave more like FCFS, delaying later jobs behind a long-running task.

### Blocking changes the queue

An I/O-bound job may use only part of its quantum, then block for an event. The scheduler can run another ready job immediately; it does not need to wait out the unused slice. When the event completes, the job becomes ready again and joins a queue according to the policy. Thus a workload with the same CPU bursts but different I/O timing can produce a different timeline. Round robin describes CPU allocation among runnable jobs, not a guarantee that every request receives equal end-to-end service.

Fairness also depends on what receives one turn. Equal time per thread is not necessarily equal time per user if one user creates hundreds of threads. Group scheduling can divide CPU among users or services first, then distribute each group's share internally. Priority and weight rules can intentionally alter the equal-turn model. For interactive tasks, a scheduler may wake a task promptly after I/O while still preventing it from monopolizing CPU.

### A useful selection process

Start with observed burst patterns, number of runnable tasks, and a latency objective. Choose an initial quantum that is comfortably longer than ordinary dispatch overhead but short enough for the response target. Simulate a few traces, then measure run-queue delay, context switches, throughput, and tail latency under load. Repeat with representative CPU-heavy and I/O-heavy cases. Avoid tuning from a single short benchmark: cache warmth, background load, and task arrival order can dominate the result.

### Quantum selection interacts with scale

With one runnable task, a short quantum does not create fairness among tasks, though the timer still causes periodic kernel work. With thousands of runnable tasks, the time before a task receives another turn depends on queue length and quantum together. A rough cycle may be queue length times quantum, plus dispatch overhead; it is not a hard latency guarantee because priorities, blocking, multiple cores, and arrivals change the sequence.

Interactive systems often use different treatment for tasks that yield quickly and tasks that consume full slices. A single fixed quantum is useful for teaching and analysis, but production schedulers may use dynamic priorities or per-task virtual runtime. The scheduler balances prompt wakeups with preventing a process from repeatedly yielding to retain favorable treatment. Test both a short interactive burst and a long CPU-bound job when evaluating responsiveness.

### Recompute a trace when a job blocks

Let A need 4 ms of CPU and block for 5 ms of I/O after its first 2 ms. Let B need 4 ms of CPU, and use a round-robin quantum of 2 ms. A runs from 0 to 2 and blocks; B runs from 2 to 4 and goes to the queue; A's I/O completes at 7 and A returns to the ready queue. Depending on the queue rule and whether B has already received another slice, the next order follows from the exact enqueue events. This example shows why a CPU burst sequence and an I/O timeline must be modeled separately.

When a task blocks, it stops consuming CPU but its request remains in the system. If the measurement is end-to-end latency, the I/O wait still counts. A CPU scheduling metric may count only ready-queue waiting. State the measurement boundary before interpreting a result. Round robin can make CPU access more regular without shortening the underlying device delay.

### Equal slices do not guarantee equal request latency

Round robin gives runnable tasks regular turns under its queue assumptions, but a request can still wait on I/O, a lock, or a remote service. A process with several runnable threads may receive more turns than one with a single thread unless the scheduler accounts for groups. Also, a job that wakes just after its turn can wait nearly a full rotation before running again. Use the policy to reason about CPU fairness; measure the complete request path to assess application responsiveness.

### Interpret the response-time bound carefully

If n equal-priority tasks are continuously runnable and each receives a quantum q, a rough bound on time until a task's next turn is `(n - 1) * q`, plus dispatch overhead. This is only a simplified estimate: tasks may block, higher-priority work may run, cores may execute several tasks simultaneously, and queue membership may change. The equation is still useful for understanding why a fixed quantum cannot guarantee low response when the runnable set grows without limit.

If the target response interval is 100 ms and the runnable queue can contain 100 tasks, a 10 ms quantum already yields a rough full rotation near one second, before overhead. The remedy may be admission control, more capacity, priority classes, or a different queueing policy, rather than simply reducing q. A shorter quantum can reduce the rotation time but increase overhead. Make the workload assumption explicit before using this estimate to size a system.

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

## Small observation project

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
