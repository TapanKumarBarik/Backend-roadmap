# The CPU and the Memory Hierarchy: Deep Dive

*A field guide to instruction execution, locality, cache misses, and performance evidence.*

> [!oneline]
> **The processor repeatedly needs instructions and operands, while no single storage technology is simultaneously tiny, fast, large, and cheap.** A hierarchy combines levels and relies on locality to keep likely-to-be-used data close.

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
flowchart LR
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
