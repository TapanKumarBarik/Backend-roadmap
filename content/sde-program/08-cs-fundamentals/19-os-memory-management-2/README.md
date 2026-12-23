# OS: Memory Management 2

<!-- hero: os -->
**Track 08: CS Fundamentals · Lecture 102 of 182 · Day 113** · Prerequisites: [How a program runs](../../../cs-core/00-how-a-program-runs/README.md).

> **Shared workbook** [Operating systems · PDF](/notes/sde-program/08-cs-fundamentals/08-operating-systems-1.pdf) · See case 19, “When a working set stops fitting”.

> [!sixty]
> 1. **Segment.** Check the offset against the segment length.
> 2. **Working set.** Count distinct pages in a recent window.
> 3. **Thrashing.** Repeated page movement can crowd out useful work.
> 4. **Watch for this.** A high virtual address-space size by itself says little about the active working set. Watch fault activity together with useful throughput and memory pressure.
> 5. **Try it.** Try a smaller batch before changing capacity.

## Roadmap

A worker cycles through pages A, B, C and D. Its allocation drops from four frames to three. Why can losing one frame suddenly change nearly every access?

> [!key] Check the offset against the segment length. Count distinct pages in a recent window.

## Full lessons and diagrams

- [Address Spaces and Why Virtual Memory Exists](../../../cs-core/04-memory-and-virtual-memory/00-address-spaces-and-why-virtual-memory-exists/README.md)
- [Paging and Page Tables](../../../cs-core/04-memory-and-virtual-memory/01-paging-and-page-tables/README.md)
- [Thrashing, Swap and Memory Pressure](../../../cs-core/04-memory-and-virtual-memory/06-thrashing-swap-and-memory-pressure/README.md)

## When a working set stops fitting

A classic segment describes a logical region with a base and bound. For a byte length of 600, valid offsets run from 0 to 599. Paging instead divides a virtual address into a fixed-size page number and offset. A mapped range can be much larger than the pages used recently.

![Green marks a hit. With three frames, batching turns four misses into hits.](images/case.svg)

*Green marks a hit. With three frames, batching turns four misses into hits.*

### By hand

| Frames | First four | Second four | Total faults |
| --- | --- | --- | --- |
| 3 | 4 misses | 4 misses | 8 |
| 4 | 4 misses | 4 hits | 4 |
| 5 | 4 misses | 4 hits | 4 |

With segment base 4000 and byte length 600, where does offset 599 land? What about 600?

<details><summary>Check your reasoning</summary>

Offset 599 maps to 4599. Offset 600 is outside the segment and must fail the bounds check before the translation is accepted.

</details>

### How it works

A working set approximates the distinct pages touched in a recent window. Starting empty with exact LRU, the reference string A B C D A B C D touches four pages. With three frames every reuse comes just after eviction. Spending most of the time moving pages instead of doing useful work is thrashing.

### Run the example

Use a simple least-recently-used list. Compare the two access orders.

````carousel

```python
for seq in ['ABCDABCD','AABBCCDD']:
    frames, misses = [], 0
    for page in seq:
        if page in frames:
            frames.remove(page)
        else:
            misses += 1
            if len(frames) == 3:
                frames.pop(0)
        frames.append(page)
    print(seq,misses)
```

```text
ABCDABCD 8
AABBCCDD 4
```

<!-- slide -->

```javascript
for (const seq of ['ABCDABCD','AABBCCDD']) {
  const frames = [];
  let misses = 0;
  for (const page of seq) {
    if (frames.includes(page)) frames.splice(frames.indexOf(page),1);
    else {
      misses++;
      if (frames.length===3) frames.shift();
    }
    frames.push(page);
  }
  console.log(seq,misses);
}
```

```text
ABCDABCD 8
AABBCCDD 4
```

````

> [!pitfall] A high virtual address-space size by itself says little about the active working set. Watch fault activity together with useful throughput and memory pressure.

## Practice

How many pages are active in the last four references of A A B B C C D D?

<details><summary>Reveal the answer</summary>

The window contains C C D D, so the working set contains just C and D.

</details>

## Project

Compare A B C D A B C D with A A B B C C D D on three frames. Hand-count LRU misses and explain how changing access order changes the result.

## Interview questions

> [!interview] How could you recover without more physical RAM?
> Reduce concurrent workers or batch work to improve locality. Verify that repeated faults fall and completed work rises under the same demand.

## Quiz

Test yourself with [Scheduling, synchronization and memory](/practice/quiz/cs-os-scheduling-memory/).

## Cheat sheet

- **Segment** — Check the offset against the segment length.
- **Working set** — Count distinct pages in a recent window.
- **Thrashing** — Repeated page movement can crowd out useful work.
- **Review** — Try a smaller batch before changing capacity.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 102 on the problem map](/practice/problem-map/#lecture-102)

## Further reading & sources

For the full explanation and references, see [Address Spaces and Why Virtual Memory Exists](../../../cs-core/04-memory-and-virtual-memory/00-address-spaces-and-why-virtual-memory-exists/README.md).

## Next

Previous: [CN: Protocols (HTTP, TCP, IP, DNS)](../18-cn-protocols/README.md) · Next: [CN: Introduction to Computer Networks](../20-cn-introduction-to-computer-networks/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
