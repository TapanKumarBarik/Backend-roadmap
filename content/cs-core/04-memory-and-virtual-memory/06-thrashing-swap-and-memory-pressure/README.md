# Thrashing, Swap and Memory Pressure

A host runs many workers whose active memory no longer fits in RAM. They evict each other’s useful pages and spend more time paging than doing work.

<!-- hero: program -->

**Track 04: Memory and Virtual Memory · Lecture 31 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Bound memory and concurrency so active working sets fit the machine..
> - **Useful model:** This capacity model flags a shortfall; it does not simulate replacement, sharing, compression, or operating-system reclaim.
> - **Main risk:** Working set is the pages a process actively uses over a time window; if the combined working sets exceed memory, faults can surge.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Bound memory and concurrency so active working sets fit the machine.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/04-memory-and-virtual-memory/06-thrashing-swap-and-memory-pressure.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Bound memory and concurrency so active working sets fit the machine..** Thrashing is excessive paging caused by a working set larger than available memory.

## A concrete situation

A host runs many workers whose active memory no longer fits in RAM. They evict each other’s useful pages and spend more time paging than doing work. Thrashing is excessive paging caused by a working set larger than available memory. Swap can provide backing for anonymous pages but storage is far slower than RAM. Memory pressure can trigger reclaim, allocation stalls, or process termination depending on OS and policy. Reduce concurrency, bound caches, or lower per-request memory before relying on swap to hide overload.

```mermaid
flowchart TD
  A[Active working sets grow] --> B[Frames run short] --> C[Reclaim and paging rise] --> D[Latency rises; throughput falls]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Working sets connect memory to throughput

A working set is the pages a process has actively used during a recent interval. If ten workers each repeatedly touch 1.5 GiB, combined active demand is about 15 GiB before accounting for sharing. On a 12 GiB host, the OS must reclaim pages or workers will fault them back in. If the victims are immediately needed again, the host spends time evicting and reloading instead of serving requests: that is thrashing.

Swap can back anonymous pages and prevent immediate failure, but moving active data between storage and RAM is much slower than a memory access. Swap can help move cold pages; it cannot supply RAM bandwidth to a hot working set. Shared mappings, file cache, compression, and cgroup limits affect accounting, so summing process RSS can overstate physical demand. Look for multiple signals: rising major faults or swap I/O, reclaim or memory-stall counters, increasing request latency, and falling useful throughput. High RSS alone is not proof of thrashing; reclaimable file cache may be healthy. Bound caches and queues, size concurrency from per-worker memory, reduce object retention, and leave headroom for bursts.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const workingSets = [4, 4, 4];
const frames = 10;
const total = workingSets.reduce((a, b) => a + b, 0);
console.log("frames needed:", total, "available:", frames, "pressure:", total > frames);
```

Verified output:

```text
frames needed: 12 available: 10 pressure: true
```

Swap can provide backing for anonymous pages but storage is far slower than RAM. Memory pressure can trigger reclaim, allocation stalls, or process termination depending on OS and policy. Reduce concurrency, bound caches, or lower per-request memory before relying on swap to hide overload.

> [!model]
> This capacity model flags a shortfall; it does not simulate replacement, sharing, compression, or operating-system reclaim.

> [!pitfall]
> **Common mistake:** High memory use alone does not prove thrashing. Look for reclaim activity, major faults, latency, and working-set churn together. Working set is the pages a process actively uses over a time window; if the combined working sets exceed memory, faults can surge.

## Use the working-set idea to explain thrashing

A process's working set is the pages it has referenced during a recent window. If several active processes collectively need more resident pages than available frames, the OS must evict pages that another process soon needs again. That creates a loop of faults, storage reads, and further eviction. CPU utilization may fall because threads wait for paging I/O even while the storage device is busy. Adding more runnable processes can make throughput worse when the memory working sets already do not fit.

The working set changes over time. A program can move from parsing one dataset to serving requests that use another set of indexes. A fixed estimate from startup may not predict the later phase. Locality explains why a program can use a large total address space while needing only a smaller active subset at any instant; it also explains why a phase change can abruptly increase faults.

### Distinguish reclaim from swap pressure

Memory pressure can reclaim clean file-backed cache pages without immediately writing them. Dirty pages need writeback. Anonymous pages may be swapped or compressed depending on OS policy. A rise in swap use does not alone prove active thrashing: cold pages can remain swapped while the current workload proceeds normally. Repeated major faults, swap-in activity, latency, and workload throughput together give stronger evidence.

Containers add another layer. A cgroup memory limit can trigger reclaim or an out-of-memory action even when the host still has free memory. Page cache may be charged to a container, and shared pages can be accounted in ways that differ from simple process RSS. Check the container's limit, current usage, reclaim counters, and OOM events alongside host metrics.

### Respond to pressure in a useful order

First identify whether growth comes from the live application heap, memory-mapped files, cache, or other processes in the same limit. Then reduce avoidable working-set size: bound caches, stream large inputs, release references, or reduce concurrency if every worker retains a large dataset. Increasing a memory limit can restore headroom but can also move the bottleneck to the host or increase the cost of an eventual failure.

Correlate memory events with request latency and throughput. A high swap allocation with no active swap-in may be harmless; sustained fault-driven I/O with falling throughput is a stronger thrashing signal. Record the workload and its phase, because one-time warmup and steady-state pressure require different remedies.

### Quantify the active-set mismatch

Suppose a host has 12 GiB available for application pages. Three workers each have a stable active working set of 5 GiB. Their combined hot data needs 15 GiB, so at least 3 GiB must be absent from RAM even before the OS and caches need space. If each worker repeatedly touches its entire set, faults and reclaim can continue indefinitely. Reducing worker count may improve throughput because the remaining working sets can stay resident.

The numbers are an approximation: shared pages may be counted in several process totals, and page-cache reclaim changes what is resident. Still, the estimate helps identify whether a concurrency setting multiplies memory demand. A thread pool size that seems harmless from CPU measurements can be unsafe if each worker retains large per-request buffers.

### Distinguish leak, cache, and working set

A leak tends to increase live allocations that remain owned or reachable over repeated workload cycles. A cache grows toward its configured or natural high-water mark, then may stabilize. Working-set pressure appears when active data changes faster or is larger than available memory, often producing recurrent faults. Measure after warmup and across repeated cycles to tell these patterns apart.

Cache eviction should be tied to a memory budget, not only an item count, because entries can vary widely in size. Temporary buffers and decompression copies also add peak memory beyond the cached source. Track high-water usage and burst behavior under the same container limit used in production.

### Treat swap as a policy choice

Swap can provide a safety margin for cold anonymous pages and absorb transient pressure, but accessing swapped pages is much slower than accessing RAM. Disabling swap may make some failures happen sooner; allowing it without monitoring can turn pressure into severe tail latency. Some environments use compressed memory or host-level swapping instead. Understand the layer and policy in use, then test the expected failure mode rather than treating swap as either always harmful or always beneficial.

## Practice

**Scenario:** A host runs many workers whose active memory no longer fits in RAM. They evict each other’s useful pages and spend more time paging than doing work.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This capacity model flags a shortfall; it does not simulate replacement, sharing, compression, or operating-system reclaim. Workers compete for frames, causing reclaim and paging overhead that displaces useful work.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why can adding more workers reduce throughput under memory pressure?**
>
> Workers compete for frames, causing reclaim and paging overhead that displaces useful work.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What should you measure before concluding a service is thrashing?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Major faults or swap I/O, reclaim activity, memory pressure, and correlated latency/throughput changes.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Working set:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/)
- [Track overview](../README.md)

## Next

Continue with [next track: Files, Disks and I/O](../../05-files-disks-and-io/README.md).

# Supplementary Study Notes

## Recognize a working-set collapse

If active workers collectively touch more pages than RAM can retain, each request may evict pages another request needs. The system spends increasing time reclaiming and reloading pages while useful CPU work falls. Adding workers can worsen the cycle because their working sets compete for the same frames. A larger swap area can prevent an immediate allocation failure, but frequent swap I/O does not make a workload fit comfortably in memory.

Start with evidence: watch major faults, reclaim or swap activity, memory pressure stall time, cgroup events, and latency together. Identify which processes or containers account for memory, then compare their active working sets rather than only virtual address sizes. Possible responses include reducing concurrency, bounding caches, streaming instead of retaining whole datasets, or adding memory. A cgroup limit is a containment boundary, not a capacity plan; if the limit is too low, the kernel may reclaim aggressively or invoke an OOM policy. Leave headroom for burst allocations and system services.

## Extended analysis: choose concurrency from a memory budget

Suppose a host has 16 GiB available to a service after reserving headroom for the OS and sidecars. If each active worker uses 1.2 GiB at peak, a naive upper bound is floor(16/1.2)=13 workers, but bursts, shared caches, fragmentation, and per-request temporary buffers require additional margin. A safer concurrency cap follows observed peak working set and a defined failure budget, not average memory per idle worker.

A cache can turn a memory problem into a throughput problem. An unbounded cache grows until reclaim competes with active pages; a bounded cache trades hit rate for predictable memory. Queue limits also matter because queued request bodies and response objects consume memory before execution. Under pressure, shedding excess work can preserve latency for admitted requests.

### Separate reclaim from overload

The OS can reclaim clean file cache without harming correctness, but repeatedly reclaiming pages that will be reused causes refault stalls. Watch pressure-stall information, reclaim rates, major faults, swap traffic, and request latency together. Swap activity may be normal for cold anonymous pages; thrashing is a pattern of repeated useful-page eviction and refaulting that reduces productive work.

## Cheat Sheet

> [!cheatsheet]
> Thrashing, Swap and Memory Pressure — Master Cheat Sheet
>
> ### Core terms
> - Bound memory and concurrency so active working sets fit the machine
>
> ### Rule to remember
> Bound memory and concurrency so active working sets fit the machine.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
