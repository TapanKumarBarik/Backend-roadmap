# Operating Systems 3

<!-- hero: os -->
**Track 08: CS Fundamentals · Lecture 93 of 182 · Day 96** · Prerequisites: [How a program runs](../../../cs-core/00-how-a-program-runs/README.md).

> **Shared workbook** [Operating systems · PDF](/notes/sde-program/08-cs-fundamentals/08-operating-systems-1.pdf) · See case 10, “Lose an increment, then prevent it”.

> [!sixty]
> 1. **Race.** A result depends on an unsafe interleaving.
> 2. **Mutex.** Serialize the whole critical section.
> 3. **Semaphore.** A permit limits concurrent use of a resource.
> 4. **Watch for this.** A semaphore initialized to three limits concurrent jobs to three. It still allows three simultaneous updates to the same shared field.
> 5. **Try it.** Acquire shared resources in a consistent order.

## Roadmap

Two worker threads record one completed delivery each. The shared counter starts at 7. Both read 7 and both store 8. Where did the second delivery go?

> [!key] A result depends on an unsafe interleaving. Serialize the whole critical section.

## Full lessons and diagrams

- [Race Conditions and Critical Sections](../../../cs-core/03-synchronization-and-deadlock/00-race-conditions-and-critical-sections/README.md)
- [Locks and Atomic Instructions](../../../cs-core/03-synchronization-and-deadlock/01-locks-and-atomic-instructions/README.md)
- [Semaphores and Mutexes](../../../cs-core/03-synchronization-and-deadlock/02-semaphores-and-mutexes/README.md)
- [Deadlock: Conditions and Prevention](../../../cs-core/03-synchronization-and-deadlock/05-deadlock-conditions-and-prevention/README.md)

## Lose an increment, then prevent it

An increment is a read, a calculation and a write unless the operation provides stronger guarantees. Protect the entire read-modify-write as one critical section. A mutex gives one owner access at a time. A counting semaphore represents available permits and can admit several workers.

### By hand

| Step | Worker A | Worker B | Counter |
| --- | --- | --- | --- |
| 1 | Read 7 | — | 7 |
| 2 | — | Read 7 | 7 |
| 3 | Store 8 | — | 8 |
| 4 | — | Store 8 | 8 |

Why is locking only the final store insufficient?

<details><summary>Check your reasoning</summary>

The stale value was computed before the lock. Serialize the complete update or use a suitable atomic increment. The two logical increments then produce 9.

</details>

### How it works

A mutex can also create waiting cycles. Worker A holds inventory and waits for billing. Worker B holds billing and waits for inventory. Mutual exclusion, hold and wait, no forced release and circular wait are all present. Acquiring locks in a consistent global order prevents that circular wait.

### Run the example

Replay two possible schedules explicitly. R reads and W writes the saved value plus one.

````carousel

```python
for schedule in ['AR BR AW BW','AR AW BR BW']:
    count, saved = 7, {}
    for worker,op in schedule.split():
        if op == 'R':
            saved[worker] = count
        else:
            count = saved[worker]+1
    print(count)
```

```text
8
9
```

<!-- slide -->

```javascript
for (const schedule of ['AR BR AW BW','AR AW BR BW']) {
  let count=7;
  const saved = {};
  for (const [worker,op] of schedule.split(' ')) {
    if (op === 'R') saved[worker]=count;
    else count=saved[worker]+1;
  }
  console.log(count);
}
```

```text
8
9
```

````

> [!pitfall] A semaphore initialized to three limits concurrent jobs to three. It still allows three simultaneous updates to the same shared field.

## Practice

Can three permits protect a single non-atomic increment?

<details><summary>Reveal the answer</summary>

No. More than one worker can still enter. Use a mutex or atomic operation for the count.

</details>

## Project

Write down two resources and two workers. Draw the wait cycle, then impose alphabetical acquisition order. Show where a worker can wait and why the other can still finish.

## Interview questions

> [!interview] How is starvation different from deadlock?
> A starved worker can wait indefinitely while others progress. In a deadlocked cycle each participant waits on another member that cannot proceed.

## Quiz

Test yourself with [Scheduling, synchronization and memory](/practice/quiz/cs-os-scheduling-memory/).

## Cheat sheet

- **Race** — A result depends on an unsafe interleaving.
- **Mutex** — Serialize the whole critical section.
- **Semaphore** — A permit limits concurrent use of a resource.
- **Review** — Acquire shared resources in a consistent order.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 93 on the problem map](/practice/problem-map/#lecture-93)

## Further reading & sources

For the full explanation and references, see [Race Conditions and Critical Sections](../../../cs-core/03-synchronization-and-deadlock/00-race-conditions-and-critical-sections/README.md).

## Next

Previous: [Operating Systems 2](../09-operating-systems-2/README.md) · Next: [Operating Systems 4: Synchronization and Memory Management](../11-operating-systems-4-synchronization-and-memory-management/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
