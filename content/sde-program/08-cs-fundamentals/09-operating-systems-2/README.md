# Operating Systems 2

<!-- hero: os -->
**Track 08: CS Fundamentals · Lecture 92 of 182 · Day 95** · Prerequisites: [How a program runs](../../../cs-core/00-how-a-program-runs/README.md).

> **Shared workbook** [Operating systems · PDF](/notes/sde-program/08-cs-fundamentals/08-operating-systems-1.pdf) · See case 09, “Time-slice two requests”.

> [!sixty]
> 1. **Thread.** A schedulable execution path has its own stack.
> 2. **Response.** Measure arrival to first CPU service.
> 3. **Turnaround.** Measure arrival to completion.
> 4. **Watch for this.** Reducing the quantum increases opportunities to switch. When switching has a cost, shorter slices can reduce useful throughput.
> 5. **Try it.** State the time quantum and switch overhead.

## Roadmap

A report needs five milliseconds of CPU. A small lookup needs two. Both arrive at time zero, with the report first. Can the lookup finish sooner without adding a core?

> [!key] A schedulable execution path has its own stack. Measure arrival to first CPU service.

## Full lessons and diagrams

- [Threads](../../../cs-core/01-processes-and-threads/03-threads/README.md)
- [Context Switching](../../../cs-core/01-processes-and-threads/02-context-switching/README.md)
- [Scheduling Goals and Metrics](../../../cs-core/02-cpu-scheduling/00-scheduling-goals-and-metrics/README.md)
- [Round Robin and Time Slices](../../../cs-core/02-cpu-scheduling/02-round-robin-and-time-slices/README.md)

## Time-slice two requests

Threads in one process normally share code and heap memory while each has its own registers and stack. A context switch saves one execution state and restores another. Scheduling chooses the next runnable thread. For this calculation ignore switching overhead and I/O.

![Lookup finishes at 4 ms under round robin and at 7 ms under FCFS.](images/case.svg)

*Lookup finishes at 4 ms under round robin and at 7 ms under FCFS.*

### By hand

| Time | Running | Remaining report | Remaining lookup |
| --- | --- | --- | --- |
| 0–2 | Report | 3 | 2 |
| 2–4 | Lookup | 3 | 0 |
| 4–6 | Report | 1 | 0 |
| 6–7 | Report | 0 | 0 |

What happens to mean turnaround?

<details><summary>Check your reasoning</summary>

First come first served averages (5 + 7) / 2 = 6. Round robin averages (4 + 7) / 2 = 5.5. The lookup improves while the report finishes later.

</details>

### How it works

First come first served finishes the report at 5 and the lookup at 7. Round robin with a quantum of 2 requeues unfinished work at the tail. The lookup first runs at 2 and completes at 4. The report finishes at 7. Response measures time to first service. Turnaround measures time to completion.

### Run the example

Run round robin with a two-millisecond quantum. Both jobs arrive together.

````carousel

```python
from collections import deque
q = deque([('Report',5),('Lookup',2)])
clock = 0
while q:
    job,left = q.popleft()
    used = min(2,left)
    clock += used
    if left > used:
        q.append((job,left-used))
    else:
        print(job,clock)
```

```text
Lookup 4
Report 7
```

<!-- slide -->

```javascript
const q = [['Report',5],['Lookup',2]];
let clock = 0;
for (let i=0; i<q.length; i++) {
  const [job,left] = q[i];
  const used = Math.min(2,left);
  clock += used;
  if (left>used) q.push([job,left-used]);
  else console.log(job,clock);
}
```

```text
Lookup 4
Report 7
```

````

> [!pitfall] Reducing the quantum increases opportunities to switch. When switching has a cost, shorter slices can reduce useful throughput.

## Practice

How much time does the report spend waiting in the two-job round robin schedule?

<details><summary>Reveal the answer</summary>

Its total time is seven and CPU service is five. With no I/O it waits two milliseconds.

</details>

## Project

Add a third two-millisecond request at time 1. Recompute first-service and completion times for every request. Define your tie order for arrivals at a slice boundary.

## Interview questions

> [!interview] What if the report waits for disk at time 1?
> It leaves the ready queue until its event occurs. The lookup may run immediately even before the report’s original quantum expires.

## Quiz

Test yourself with [Scheduling, synchronization and memory](/practice/quiz/cs-os-scheduling-memory/).

## Cheat sheet

- **Thread** — A schedulable execution path has its own stack.
- **Response** — Measure arrival to first CPU service.
- **Turnaround** — Measure arrival to completion.
- **Review** — State the time quantum and switch overhead.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 92 on the problem map](/practice/problem-map/#lecture-92)

## Further reading & sources

For the full explanation and references, see [Threads](../../../cs-core/01-processes-and-threads/03-threads/README.md).

## Next

Previous: [Operating Systems 1](../08-operating-systems-1/README.md) · Next: [Operating Systems 3](../10-operating-systems-3/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
