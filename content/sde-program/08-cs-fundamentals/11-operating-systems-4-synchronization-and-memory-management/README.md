# Operating Systems 4: Synchronization and Memory Management

<!-- hero: os -->
**Track 08: CS Fundamentals · Lecture 94 of 182 · Day 97** · Prerequisites: [How a program runs](../../../cs-core/00-how-a-program-runs/README.md).

> **Shared workbook** [Operating systems · PDF](/notes/sde-program/08-cs-fundamentals/08-operating-systems-1.pdf) · See case 11, “A bounded queue under memory pressure”.

> [!sixty]
> 1. **Predicate.** Recheck availability after a wake-up.
> 2. **Page fault.** A missing mapping may demand OS work.
> 3. **Eviction.** The replacement policy decides what leaves.
> 4. **Watch for this.** Sleeping while holding the queue mutex can keep the consumer from freeing a slot. A condition wait and an ordinary sleep have different effects.
> 5. **Try it.** Separate waiting for work from waiting for memory.

## Roadmap

A video pipeline holds at most two frames. The producer is faster than the consumer. What makes the producer wait, and what happens if the consumer’s memory pages are no longer resident?

> [!key] Recheck availability after a wake-up. A missing mapping may demand OS work.

## Full lessons and diagrams

- [Classic Problems: Producer-Consumer, Readers-Writers, Dining Philosophers](../../../cs-core/03-synchronization-and-deadlock/04-classic-problems-producer-consumer-readers-writers-dining-philosophers/README.md)
- [Monitors and Condition Variables](../../../cs-core/03-synchronization-and-deadlock/03-monitors-and-condition-variables/README.md)
- [Paging and Page Tables](../../../cs-core/04-memory-and-virtual-memory/01-paging-and-page-tables/README.md)
- [Page Replacement Algorithms](../../../cs-core/04-memory-and-virtual-memory/04-page-replacement-algorithms/README.md)

## A bounded queue under memory pressure

Use a mutex around the queue. Producers wait while it is full and consumers wait while it is empty. A condition wait releases the associated mutex while asleep and reacquires it on return. Recheck the predicate because another worker may have taken the slot. The same distinction between access and availability appears in readers-writers and dining philosophers.

![F means fault and H means hit. The last reference distinguishes the policies.](images/case.svg)

*F means fault and H means hit. The last reference distinguishes the policies.*

### By hand

| Reference | FIFO event | LRU event |
| --- | --- | --- |
| A | Fault | Fault |
| B | Fault | Fault |
| A | Hit | Hit |
| C | Replace A | Replace B |
| A | Replace B | Hit |

How many faults occur under each policy?

<details><summary>Check your reasoning</summary>

FIFO has four faults. LRU has three. The hit on A changes its recency, while its original insertion time stays unchanged.

</details>

### How it works

Virtual addresses name pages. Page tables map resident pages to frames. An absent page can fault and delay a worker even when the queue is nonempty. With two frames and references A, B, A, C, A, FIFO evicts the oldest arrival while LRU evicts the least recently touched page.

### Run the example

Change the eviction rule while keeping the same references and two frames.

````carousel

```python
for policy in ['FIFO','LRU']:
    pages, faults = [], 0
    for p in 'ABACA':
        if p not in pages:
            faults += 1
            if len(pages) == 2:
                pages.pop(0)
            pages.append(p)
        elif policy == 'LRU':
            pages.remove(p)
            pages.append(p)
    print(policy,faults)
```

```text
FIFO 4
LRU 3
```

<!-- slide -->

```javascript
for (const policy of ['FIFO','LRU']) {
  const pages = [];
  let faults = 0;
  for (const p of 'ABACA') {
    if (!pages.includes(p)) {
      faults++;
      if (pages.length === 2) pages.shift();
      pages.push(p);
    } else if (policy === 'LRU') {
      pages.splice(pages.indexOf(p),1);
      pages.push(p);
    }
  }
  console.log(policy,faults);
}
```

```text
FIFO 4
LRU 3
```

````

> [!pitfall] Sleeping while holding the queue mutex can keep the consumer from freeing a slot. A condition wait and an ordinary sleep have different effects.

## Practice

With three frames, how many faults occur for A B A C A?

<details><summary>Reveal the answer</summary>

Three under both policies. Each distinct page fits and none needs eviction.

</details>

## Project

Trace a two-slot buffer through three produces and one consume. Mark when the third producer waits and wakes. Add the five memory references and separate queue waiting from fault handling.

## Interview questions

> [!interview] Why can a consumer remain slow even after being signaled?
> The signal permits another predicate check. The consumer must still run, reacquire the mutex and access the required data pages.

## Quiz

Test yourself with [Scheduling, synchronization and memory](/practice/quiz/cs-os-scheduling-memory/).

## Cheat sheet

- **Predicate** — Recheck availability after a wake-up.
- **Page fault** — A missing mapping may demand OS work.
- **Eviction** — The replacement policy decides what leaves.
- **Review** — Separate waiting for work from waiting for memory.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 94 on the problem map](/practice/problem-map/#lecture-94)

## Further reading & sources

For the full explanation and references, see [Classic Problems: Producer-Consumer, Readers-Writers, Dining Philosophers](../../../cs-core/03-synchronization-and-deadlock/04-classic-problems-producer-consumer-readers-writers-dining-philosophers/README.md).

## Next

Previous: [Operating Systems 3](../10-operating-systems-3/README.md) · Next: [Computer Networks 1](../12-computer-networks-1/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
