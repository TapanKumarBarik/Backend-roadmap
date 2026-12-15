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
flowchart TD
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

```tex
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

## At a glance

| Level | Holds | Typical role |
|---|---|---|
| Registers | Current operands, addresses, and processor state | Direct input and output for many instructions |
| L1 and other CPU caches | Copies of instruction and data bytes | Serve common accesses near a core |
| DRAM | Resident pages used by processes and the OS | Main working memory |
| SSD or disk | Files and swap data | Persistent capacity, managed through OS and device interfaces |
| Remote storage | Data reached through a network | Capacity outside the local machine, with network costs and failure modes |

This is a teaching order, not a literal route followed by every operation. A processor may have separate instruction and data caches, private and shared caches, hardware prefetching, memory-side caches, or other designs. Remote storage has more differences than just speed: it crosses a network and a service boundary.

## 1. Why a hierarchy exists

A processor performs operations on values represented in its execution state. If operands always had to travel from large, inexpensive storage, the processor would spend substantial time waiting. Making all storage as fast as registers would be too expensive and impractical at the required capacity. The hierarchy combines a small fast region with larger backing regions.

Caches exploit patterns in programs. If a function repeatedly uses one counter, the value may be reused while still near the processor. If a program walks through adjacent array elements, one cache line can supply a group of neighboring bytes. The hardware does not need to know that a region is a "user table" or "request object"; it observes addresses and applies cache policies.

## 2. Instruction execution and the memory path

An instruction may use values already in registers, request a load from memory, perform arithmetic, then store a result. Modern CPUs use pipelines, reorder independent work, speculate, and execute multiple instructions at once. Therefore, the simple sequence below explains dependencies but does not describe a cycle-accurate processor.

```mermaid
flowchart TD
  I[Instruction fetch] --> D[Decode and identify operands]
  D --> R[Read registers]
  R --> E[Execute operation]
  E --> W[Write result or request store]
  R -. if operand is not ready .-> C[Cache and memory hierarchy]
  C --> R
```
Figure: A dependency-oriented view of one instruction. Real cores overlap many instructions and memory requests.

A load can wait on address translation, a cache lookup, coherence traffic, or a lower memory level. Independent work may proceed while a request is outstanding; a later instruction that depends on that value must wait for it. This is why two workloads with similar instruction counts can have very different elapsed times.

## 3. Cache lines and locality

CPU caches transfer data in lines rather than one unrelated byte at a time. A line holds a contiguous range of addresses. Fetching a line can provide multiple values a program will use soon, which makes spatial locality valuable. Keeping a recently accessed line makes temporal locality valuable.

Locality is probabilistic. A loop's second iteration may hit the same line, but another core can modify it, another working set can evict it, or the loop can jump to an unrelated address. A cache miss is not automatically a trip to DRAM: a lower cache may contain the line. The performance cost depends on which levels have it and whether the processor can overlap the miss with other work.

### A repeatable toy calculation

Suppose an abstract line holds four array elements and a cold scan starts at index zero. For a sequential scan of eight elements, `floor(index / 4)` takes two distinct values, so two lines are touched. For a stride of four over eight elements, it takes eight distinct values, so eight lines are touched. This count predicts one aspect of spatial reuse; it does not predict elapsed time or misses after a warm-up.

```javascript
function countLines(indices, width) {
  const lines = new Set();
  for (const index of indices) lines.add(Math.floor(index / width));
  return lines.size;
}

const sequential = Array.from({ length: 8 }, (_, i) => i);
const strided = Array.from({ length: 8 }, (_, i) => i * 4);
console.log(countLines(sequential, 4), countLines(strided, 4));
```

Output:

```text
2 8
```

The model has no cache capacity or replacement policy; its only rule is which abstract line contains each index. The website example is the same calculation with labels.

## 4. The operating system also caches

CPU caches and the OS page cache solve different problems. CPU caches hold memory lines near a core. The page cache holds file contents in main memory so a later file read may avoid device I/O. A database can add its own buffer pool. The word "cache hit" is incomplete unless you name the layer.

Likewise, a page fault is not a CPU-cache miss. A page fault is an exception raised by address translation when a mapping is absent or access is disallowed. The kernel can resolve some faults by mapping or reading a page, and reports an error for invalid accesses. A fault can happen even if a CPU data cache contains bytes for a different translation; permissions and mappings still govern access.

| Event | What was missing or invalid? | Typical mechanism |
|---|---|---|
| L1 data-cache miss | Requested cache line absent from L1 | Check a lower cache or memory |
| TLB miss | Cached translation absent | Walk page tables and possibly populate TLB |
| Page fault | Required mapping absent or access not permitted | Enter kernel exception handler to resolve or signal an error |
| Page-cache miss | File data absent from RAM cache | Filesystem may request storage I/O |

## 5. Shared caches and multicore effects

Each core may have private cache levels, while a later cache is shared among cores; exact topology varies. If two cores read the same immutable data, the machine can retain copies. If they write the same cache line, a coherence protocol keeps the views consistent, often moving ownership or invalidating other cached copies. This traffic can limit scaling even when threads operate on logically separate variables that happen to share a line.

NUMA systems add another placement choice: a core can access memory attached to its local socket or memory attached to another socket. An allocation that is local to one thread may be remote for another. Operating systems, runtimes, schedulers, and applications can all influence placement, so measurements must note the machine and workload conditions.

## 6. Diagnosing a memory bottleneck

Useful questions include:

1. Is the program CPU-bound, blocked on I/O, or waiting on locks?
2. Does the hot code have a dependency chain that prevents memory-level parallelism?
3. Is the working set larger than a relevant cache, or does it have poor locality?
4. Are cache misses, TLB misses, or remote NUMA accesses elevated?
5. Did the change improve end-to-end latency on representative requests?

Start with a profile or benchmark. Hardware counters are architecture-specific and require careful event selection; a generic `cache-misses` counter may not map to the question you have. Compare repeated runs, control for warm-up, pinning and contention where appropriate, and inspect assembly if compiler transformations could affect the experiment.

> [!worked]
> **Array of structures versus structure of arrays.** If a query needs only each record's timestamp, an array of records may pull unrelated fields into cache lines. A columnar layout can put timestamps contiguously. But if code consumes every field of every record, the original layout may be just as good or better. Benchmark the actual access pattern and account for conversion and maintenance costs.

## 7. Review questions with model answers

### Why does locality affect cache behavior?

Caches retain copies of recently accessed lines. Reusing the same line benefits from temporal locality; accessing neighboring addresses can use data fetched together, benefiting from spatial locality.

### Why is a cache miss not one fixed amount of time?

The line might be available in another cache, fetched from local or remote DRAM, or delayed by coherence or queue contention. The CPU may overlap the request with independent work.

### How do a TLB and CPU data cache differ?

The TLB caches address translations. A data cache holds copies of instruction or application bytes. One memory operation may depend on both.

### Why can layout changes help one query and hurt another?

Layout determines which values share memory lines. A narrow scan may benefit from compact relevant fields; processing the whole record may benefit from grouping its fields together.

## 8. Further reading

- Carnegie Mellon University, [Introduction to Computer Systems: Memory Hierarchy](https://www.cs.cmu.edu/afs/cs.cmu.edu/academic/class/18213-f24/www/lectures/09-memory-hierarchy.pdf).
- Remzi and Andrea Arpaci-Dusseau, [Operating Systems: Three Easy Pieces, Multiprocessor Scheduling](https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched-multi.pdf).
- Remzi and Andrea Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/).

## Cheat Sheet

> [!cheatsheet] The CPU and the Memory Hierarchy — Master Cheat Sheet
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
