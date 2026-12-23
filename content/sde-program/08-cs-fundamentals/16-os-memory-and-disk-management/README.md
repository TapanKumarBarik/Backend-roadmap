# OS: Memory and Disk Management

<!-- hero: os -->
**Track 08: CS Fundamentals · Lecture 99 of 182 · Day 110** · Prerequisites: [How a program runs](../../../cs-core/00-how-a-program-runs/README.md).

> **Shared workbook** [Operating systems · PDF](/notes/sde-program/08-cs-fundamentals/08-operating-systems-1.pdf) · See case 16, “Follow a file from memory to disk”.

> [!sixty]
> 1. **Allocation.** Virtual addresses and file offsets are different coordinates.
> 2. **Block.** The final block may contain unused bytes.
> 3. **Seek.** Measure successive changes of cylinder position.
> 4. **Watch for this.** Cylinder distance models a moving disk head. SSD access has different costs, so this calculation does not predict SSD latency.
> 5. **Try it.** Separate the mechanical model from cache and SSD behavior.

## Roadmap

A program allocates a 4,100-byte buffer and reads a 4,100-byte file. Does that mean one disk request per allocation or one per page?

> [!key] Virtual addresses and file offsets are different coordinates. The final block may contain unused bytes.

## Full lessons and diagrams

- [The Heap, Fragmentation and malloc](../../../cs-core/04-memory-and-virtual-memory/05-the-heap-fragmentation-and-malloc/README.md)
- [Disks and SSDs](../../../cs-core/05-files-disks-and-io/02-disks-and-ssds/README.md)
- [Files and File Systems](../../../cs-core/05-files-disks-and-io/00-files-and-file-systems/README.md)
- [How a File System Lays Out Data](../../../cs-core/05-files-disks-and-io/01-how-a-file-system-lays-out-data/README.md)

## Follow a file from memory to disk

An allocator manages byte ranges in a process. Virtual memory maps pages to frames. A file system maps file offsets to storage blocks. With 4,096-byte data blocks and a dense file, bytes at offsets 0 through 4,095 occupy the first block. The final four bytes use part of the second. A warm cache can satisfy the read without a device request.

### By hand

| Policy | Visit order | Movement |
| --- | --- | --- |
| FCFS | 50, 10, 55, 90 | 120 |
| Nearest first | 50, 55, 90, 10 | 120 |
| LOOK upward | 50, 55, 90, 10 | 120 |
| LOOK downward | 50, 10, 55, 90 | 120 |

Does the nearest request always reduce total travel?

<details><summary>Check your reasoning</summary>

No. Here it ties FCFS. Change the arrival order to 90, 10, 55. FCFS now travels 40 + 80 + 45 = 165 while nearest first stays at 120.

</details>

### How it works

For a separate rotating-disk exercise, start at cylinder 50 with requests 10, 55 and 90. FCFS follows arrival order. Shortest seek time first chooses the nearest pending cylinder. LOOK moves in a chosen direction to the last request there and then reverses. Sum absolute movements, ignoring rotational latency.

### Run the example

Sum head movement in cylinders from the same initial position.

````carousel

```python
for order in [[10,55,90],[55,90,10],[90,10,55]]:
    points = [50] + order
    print(sum(abs(a-b) for a,b in zip(points,points[1:])))
```

```text
120
120
165
```

<!-- slide -->

```javascript
for (const order of [[10,55,90],[55,90,10],[90,10,55]]) {
  const points = [50,...order];
  console.log(order.reduce((total,x,i) => total+Math.abs(x-points[i]),0));
}
```

```text
120
120
165
```

````

> [!pitfall] Cylinder distance models a moving disk head. SSD access has different costs, so this calculation does not predict SSD latency.

## Practice

How much unused space remains in two 4096-byte blocks after 4100 bytes?

<details><summary>Reveal the answer</summary>

8192 minus 4100 leaves 4092 bytes under the simple dense allocation model.

</details>

## Project

Draw two aligned blocks and a deliberately unaligned buffer. Compute unused bytes and page crossings separately. Compare a cold read with a repeat read served from cache.

## Interview questions

> [!interview] Can a 4,100-byte buffer cross three 4,096-byte pages?
> Yes. If the first byte is at offset 4,095, the first page holds one byte, the second holds 4,096 and a third holds three.

## Quiz

Test yourself with [Scheduling, synchronization and memory](/practice/quiz/cs-os-scheduling-memory/).

## Cheat sheet

- **Allocation** — Virtual addresses and file offsets are different coordinates.
- **Block** — The final block may contain unused bytes.
- **Seek** — Measure successive changes of cylinder position.
- **Review** — Separate the mechanical model from cache and SSD behavior.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 99 on the problem map](/practice/problem-map/#lecture-99)

## Further reading & sources

For the full explanation and references, see [The Heap, Fragmentation and malloc](../../../cs-core/04-memory-and-virtual-memory/05-the-heap-fragmentation-and-malloc/README.md).

## Next

Previous: [Computer Networks 4: Socket Programming](../15-computer-networks-4-socket-programming/README.md) · Next: [CN: Network Topologies](../17-cn-network-topologies/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
