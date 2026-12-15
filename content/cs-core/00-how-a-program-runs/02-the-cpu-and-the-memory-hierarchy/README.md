# The CPU and the Memory Hierarchy

The CPU can do useful work only when instructions and data reach it, so a machine arranges storage in levels with different sizes and costs.

<!-- hero: program -->

**Track 00: How a Program Runs · Lecture 3 of 65** · Prerequisites: [From Source Code to a Running Process](../01-from-source-code-to-a-running-process/README.md)

> [!sixty]
> - **CPU:** executes instructions using registers and functional units.
> - **Hierarchy:** small, fast storage sits close to larger, slower storage.
> - **Caches:** keep copies of recently or nearby used data.
> - **Locality:** repeated and adjacent accesses make caching effective.
> - **Performance:** CPU-bound and memory-bound code need different fixes.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/00-how-a-program-runs/02-the-cpu-and-the-memory-hierarchy.pdf)

## Cheat Sheet

> [!cheatsheet] The CPU and the Memory Hierarchy — Master Cheat Sheet
> ### Quick reference
> ### Quick reference
> | Term | Quick meaning |
> |---|---|
> | Registers | Small processor storage for operands and execution state. |
> | CPU cache | Copies of instruction/data lines kept close to a core. |
> | DRAM | Main memory for resident process and OS pages. |
> | Temporal locality | Recently used data may be used again soon. |
> | Spatial locality | Nearby addresses may be used soon; cache lines make this useful. |
> | TLB miss | A translation lookup miss; distinct from a data-cache miss. |
> | Page fault | A mapping or permission event handled by the OS; it is not a CPU-cache miss. |

## Roadmap

By the end, you can:

1. Name the main CPU and memory components involved in an instruction.
2. Explain why computers use multiple storage levels.
3. Distinguish temporal locality from spatial locality.
4. Predict why a sequential access pattern can use cache lines efficiently.
5. Use a simple model to discuss locality without inventing hardware timings.

> [!key]
> **Fast storage is limited, so a hierarchy keeps likely-to-be-used data close to the CPU.** Programs that reuse data or access nearby addresses tend to benefit; the exact effect depends on hardware, compiler choices, and the workload.

## A loop waiting for data

Imagine a request handler that scans a table of records. The CPU can add, compare, and branch quickly, but it must first get the needed instruction and values. Registers hold operands for the current work. Caches keep recently used memory blocks close to the processor. Main memory holds a much larger working set, and storage devices hold still more data that is not currently resident in RAM.

```mermaid
flowchart LR
  SSD[Persistent storage] -->|blocks| RAM[Main memory: DRAM]
  RAM -->|cache lines| L3[L3 cache]
  L3 --> L2[L2 cache]
  L2 --> L1[L1 instruction and data caches]
  L1 --> R[CPU registers]
  R --> U[Execution units]
  U --> R
```
Figure: A simplified path between storage and CPU execution. Real processors vary: some cache levels may be private or shared, and the paths are not always strictly nested.

As a broad design pattern, levels closer to the processor are smaller and faster per access, while levels farther away provide more capacity at lower cost per byte. Registers are part of the CPU's execution state. CPU caches hold copies of memory data. DRAM is the main memory used by running processes. SSDs and disks provide persistent storage; they are not just another CPU cache level because software and the OS mediate their use.

CMU's computer-systems material illustrates registers, multiple caches, DRAM, and secondary storage as levels of a hierarchy. OSTEP explains why caches can make a large memory appear faster by keeping popular data nearby. The number, size, sharing, and behavior of levels vary by processor; avoid treating a textbook diagram as a specification for your machine.

## Locality makes the hierarchy useful

Programs often show two useful patterns:

- **Temporal locality:** if code uses a value now, it may use that value again soon. A loop repeatedly checking the same counter is one example.
- **Spatial locality:** if code uses one address, it may soon use nearby addresses. Scanning an array from the first element onward is one example.

A CPU cache typically transfers data in **cache lines**, blocks containing neighboring bytes. If an access misses in a nearby cache, hardware looks farther down the hierarchy for the needed line. The fetched line can then serve nearby loads. If the program returns to the same data while it remains cached, that access may be a hit. Eviction, interference from other work, and cache capacity can change the result.

```mermaid
sequenceDiagram
  participant C as CPU core
  participant L1 as L1 cache
  participant L2 as Lower cache
  participant M as Main memory
  C->>L1: Load address A
  L1-->>C: Miss
  L1->>L2: Request cache line containing A
  L2-->>L1: Miss
  L2->>M: Read line
  M-->>L2: Return line containing A and nearby bytes
  L2-->>L1: Fill line
  L1-->>C: Return requested value
  C->>L1: Load nearby address A+1
  L1-->>C: May hit in the same line
```
Figure: A simplified cache-miss path. A real processor can overlap requests, prefetch data, or use different cache organizations.

## A line-count toy model

This toy model counts distinct four-element blocks touched by one pass. It illustrates spatial locality only. It does not simulate a real cache: it ignores associativity, replacement, prefetching, concurrency, and time.

```javascript
function blocksTouched(indices, elementsPerLine) {
  return new Set(indices.map(index => Math.floor(index / elementsPerLine))).size;
}

const sequential = [0, 1, 2, 3, 4, 5, 6, 7];
const strided = [0, 4, 8, 12, 16, 20, 24, 28];
console.log("sequential blocks:", blocksTouched(sequential, 4));
console.log("strided blocks:", blocksTouched(strided, 4));
```

Expected output:

```text
sequential blocks: 2
strided blocks: 8
```

Both access patterns read eight values. Under this model, the sequential pass touches two four-element blocks, while the stride touches eight. A real workload can behave differently because its element size, cache layout, compiler, and other activity matter.

## When the CPU waits

If instructions arrive faster than data, a workload can be **memory-bound**: reducing arithmetic instructions may not help much if each iteration still waits for a miss. If the working set fits in cache, or accesses show strong locality, the CPU may spend more time executing instructions. This distinction is a hypothesis to test with profiling and hardware counters, not something to infer from a source-code loop alone.

Virtual addresses add another lookup. The memory-management unit translates them using page tables, and a translation lookaside buffer (TLB) caches recent translations. A TLB miss is not the same as a CPU data-cache miss: it concerns address translation. The next lesson explains how user code crosses into kernel services; the memory track later returns to paging and the TLB.

> [!model]
> **Think of each level as a nearby working set backed by a larger one.** A cache hit avoids asking a farther level for that data. Locality helps predict which data may stay nearby, while measurement tells you whether it matters for this program.

> [!pitfall]
> **The hierarchy is not one fixed ladder with guaranteed timings.** Cache topology, coherence, memory channels, prefetchers, NUMA placement, and storage paths differ. Avoid quoting generic nanoseconds as if they describe every machine.

## Practice

<details>
<summary>Why can a sequential scan use cache lines well?</summary>

One line holds neighboring bytes. A sequential scan is likely to use several nearby values after the first brings their line into cache, so it can benefit from spatial locality.
</details>

<details>
<summary>Is a TLB miss the same as a data-cache miss?</summary>

No. A TLB caches virtual-to-physical address translations; a data cache holds copies of instructions or data. One load can encounter either or both kinds of miss.
</details>

<details>
<summary>Does an L1 hit prove a request is fast by a fixed number of nanoseconds?</summary>

No. The hit is a relationship between a requested value and a cache level. Actual timing depends on the processor, clock state, contention, dependency chain, and measurement conditions.
</details>

## Small observation project

Compare two loops over a large array: one visits consecutive elements; another visits every 64th element. Run each many times, keep the result observable so the compiler cannot discard the work, and compare timings only on the same machine and build. Repeat the measurements and inspect optimized assembly or hardware counters if available. Record the compiler flags and system; one run is not a universal cache benchmark.

## Interview questions

> [!interview]
> **Why does a computer need both cache and main memory?**
>
> Cache offers lower-latency access with limited capacity and greater cost per byte; DRAM holds a much larger working set. Locality lets caches keep frequently reused or nearby data close to the CPU.

> [!interview]
> **What are temporal and spatial locality?**
>
> Temporal locality is likely reuse of the same address in the near future. Spatial locality is likely use of nearby addresses. Caches often benefit from both because they retain lines of neighboring data.

> [!interview]
> **How do you decide whether a service is memory-bound?**
>
> Treat it as a measurement question. Profile the workload and inspect relevant hardware counters or controlled benchmarks. Source code alone cannot show whether cache misses or memory latency dominate.

## Quick quiz

1. Which is usually smaller and faster per access: a CPU cache or DRAM?
2. Which locality describes reusing the same data soon?
3. Why can a cache-line fill help a sequential array scan?
4. Does a TLB store copies of application data?
5. Why should hardware timing figures name their processor and measurement method?

<details>
<summary>Answers</summary>

1. A CPU cache.
2. Temporal locality.
3. One fetched line contains several adjacent values the scan may soon read.
4. No. It caches address translations.
5. Cache structure, clocks, contention, dependencies, and measurement setup affect observed times.
</details>

## Glossary

- **CPU core:** A processor execution engine that runs instruction streams.
- **Register:** Small storage in the processor used directly by instructions and execution state.
- **Cache:** Small, fast storage holding copies of data from a larger level.
- **Cache line:** A block of neighboring bytes transferred between memory and cache levels.
- **Cache hit:** A requested instruction or data item is available at a checked cache level.
- **Cache miss:** A requested item is absent at a checked cache level and must be fetched elsewhere.
- **Temporal locality:** A tendency to reuse recently accessed data or instructions.
- **Spatial locality:** A tendency to access addresses near a recent access.
- **Memory-bound:** A workload whose performance is substantially limited by data movement or memory latency.
- **TLB:** A cache of recent virtual-to-physical address translations.

## Practice problems

1. A loop reads `items[i]` for increasing `i`. Identify its likely locality and state two reasons the expected cache benefit might not show in a benchmark.
2. A service repeatedly traverses a linked list whose nodes were allocated far apart. Compare its locality with an array scan. What changes could improve locality without changing the result?
3. Explain why a data-cache miss and a TLB miss can both affect one load, yet require different evidence to diagnose.

## Further reading & sources

- Carnegie Mellon University, [Introduction to Computer Systems: Memory Hierarchy](https://www.cs.cmu.edu/afs/cs.cmu.edu/academic/class/18213-f24/www/lectures/09-memory-hierarchy.pdf), for the register-to-storage hierarchy.
- Remzi and Andrea Arpaci-Dusseau, [Operating Systems: Three Easy Pieces, Multiprocessor Scheduling](https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched-multi.pdf), for cache behavior and locality.
- Remzi and Andrea Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/), the open textbook covering CPU and memory virtualization.

## Next

Continue with [User Mode, Kernel Mode and System Calls](../03-user-mode-kernel-mode-and-system-calls/README.md).
