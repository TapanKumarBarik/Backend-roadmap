# The Heap, Fragmentation and malloc

A service repeatedly allocates and frees variable-sized objects. The allocator must find space quickly while limiting fragmentation.

<!-- hero: program -->

**Track 04: Memory and Virtual Memory · Lecture 30 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Application allocation and OS mapping/reclamation are separate layers..
> - **Useful model:** This toy best-fit choice illustrates internal waste only; real allocators include metadata, alignment, reuse, and concurrency concerns.
> - **Main risk:** Allocator policy trades speed, space reuse, locality, and contention.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Application allocation and OS mapping/reclamation are separate layers.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/04-memory-and-virtual-memory/05-the-heap-fragmentation-and-malloc.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Application allocation and OS mapping/reclamation are separate layers..** The heap is a region used for dynamic allocations.

## A concrete situation

A service repeatedly allocates and frees variable-sized objects. The allocator must find space quickly while limiting fragmentation. The heap is a region used for dynamic allocations. An allocator obtains larger chunks from the OS and subdivides them; free lists, size classes, and arenas are common strategies. Internal fragmentation wastes bytes inside allocated blocks, while external fragmentation leaves free bytes split into unusable gaps. Freeing an object returns it to the allocator, not necessarily to the OS immediately.

```mermaid
flowchart TD
  A[Allocate bytes] --> B[Select size class] --> C[Return aligned block] --> D[Reuse freed block]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Allocation is a layered decision

An application requests an object size. An allocator may round it for alignment or a size class, reuse a thread-local block, split a larger free region, or ask the OS for more pages. The pointer hides allocator bins, arenas, metadata, and virtual-memory mappings. A 20-byte request served from a 24-byte class wastes 4 bytes internally. External fragmentation is different: there may be 100 free bytes in total but no contiguous region large enough for a 40-byte request.

Allocators balance speed, reuse, locality, and contention. Size classes make common allocations fast but may increase internal waste. Coalescing neighbors helps larger allocations but takes metadata and work. Per-thread arenas reduce lock contention while possibly retaining more unused memory. A leak means an allocation is no longer needed or reachable but remains live; fragmentation means available bytes are laid out or retained poorly. They call for different diagnoses. Freeing an object usually returns it to allocator reuse, not immediately to the OS, so RSS can remain high. Use allocation profiles and allocator statistics before concluding that a process has a leak.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const blocks = [16, 24, 32];
const request = 20;
const fit = blocks.find(size => size >= request);
console.log("chosen block:", fit, "bytes; internal waste:", fit - request);
```

Verified output:

```text
chosen block: 24 bytes; internal waste: 4
```

An allocator obtains larger chunks from the OS and subdivides them; free lists, size classes, and arenas are common strategies. Internal fragmentation wastes bytes inside allocated blocks, while external fragmentation leaves free bytes split into unusable gaps. Freeing an object returns it to the allocator, not necessarily to the OS immediately.

> [!model]
> This toy best-fit choice illustrates internal waste only; real allocators include metadata, alignment, reuse, and concurrency concerns.

> [!pitfall]
> **Common mistake:** A memory leak means live allocations are no longer reachable or released; fragmentation is a layout problem even when free bytes exist. Allocator policy trades speed, space reuse, locality, and contention.

## Distinguish internal and external fragmentation

Internal fragmentation is unused space inside an allocated block. If an allocator rounds a 33-byte request up to a 48-byte size class, 15 bytes are internal slack for that allocation. External fragmentation is free space split into gaps that are too small or poorly placed to satisfy a larger contiguous request, even when the total free bytes are sufficient. Virtual memory lets the kernel map nonadjacent physical frames into adjacent virtual pages, reducing some physical-contiguity constraints, but user-space allocators still manage chunks and free-list shapes within their arenas.

Repeated allocate/free patterns can create fragmentation. Suppose a long-lived 1 KiB object sits between short-lived objects that are freed. The surrounding holes may be usable for smaller requests while preventing a larger contiguous chunk from being returned to the operating system. An allocator may keep arenas for reuse instead of releasing every freed byte immediately, so process RSS can remain high even when the application has freed objects. High RSS alone does not prove a leak; live-object counts and allocator statistics help distinguish retained free memory from unreachable allocations.

### Follow an allocation from request to page

An application requests an object from its language runtime or library allocator. The allocator may satisfy it from a free chunk in an existing arena, split a larger chunk, or request more memory from the kernel. Large allocations may follow a separate mapping path. The operating system then manages pages, while hardware translates the resulting virtual addresses when the program touches them. Allocation success can therefore precede physical residency, depending on overcommit and OS policy.

Freeing an object usually returns it first to the allocator, not necessarily to the kernel. The allocator can reuse the block for another object. Returning whole pages may require that no live allocation remains on them and that the allocator's release strategy permits it. This layered view helps explain why a service can report freed objects but retain its address-space size or RSS.

### Diagnose leaks and allocation pressure

Compare live object counts, allocation rate, heap profiles, virtual size, RSS, and container memory usage over time under a repeatable load. A leak is memory that remains reachable or otherwise unreclaimed when the application no longer needs it; fragmentation and allocator caching can raise footprint without a growing live set. A high allocation rate can also cause CPU overhead and garbage-collection pauses even if the steady live set is modest.

For latency-sensitive paths, object pooling may reduce allocation churn, but a pool that grows without bounds becomes another memory-retention problem. Measure before adding one. Pool only objects with clear ownership and a bounded lifecycle, and reset state before reuse so one request cannot observe data left by another.

### Compare lifetime patterns

An arena allocator works well when many objects share a lifetime: allocate them together, use them, then release the whole arena. It can avoid per-object free-list work and fragmentation between unrelated lifetimes. It is a poor fit when one object must outlive the rest, because retaining that object can keep the entire arena allocated. A general-purpose allocator handles mixed lifetimes more flexibly but must manage fragmentation and metadata.

Per-thread caches can reduce lock contention for small allocations, while increasing retained memory across many threads. Large objects may bypass ordinary size classes and receive separate mappings so they can be returned more directly. These are common strategies, not promises about every allocator. Inspect the runtime or allocator documentation before assuming a specific threshold or release behavior.

### Follow object reachability in managed runtimes

In a garbage-collected language, unreachable objects can be reclaimed, but collection timing is not necessarily immediate. A global cache, event listener, closure, or long-lived request object can keep a large graph reachable. Heap snapshots and retaining paths show why an object remains live. A rising allocation rate with a stable live set can create frequent collection work without a traditional leak.

In manual-memory languages, ownership errors can cause leaks, use-after-free, or double-free. Clear ownership rules and tools such as sanitizers or heap profilers help catch these cases. For both styles, compare the application's live data with process and container memory measurements; the allocator and OS layers can retain capacity after the application-level object is gone.

## Practice

**Scenario:** A service repeatedly allocates and frees variable-sized objects. The allocator must find space quickly while limiting fragmentation.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This toy best-fit choice illustrates internal waste only; real allocators include metadata, alignment, reuse, and concurrency concerns. No. The allocator may retain memory for reuse or the OS may reclaim it later.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Can free() guarantee that RSS immediately falls?**
>
> No. The allocator may retain memory for reuse or the OS may reclaim it later.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. How do internal and external fragmentation differ?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Internal waste is inside allocated blocks; external waste is free space split across gaps.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Heap:** the central state or rule being studied here.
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

Continue with [next lesson](../06-thrashing-swap-and-memory-pressure/README.md).

# Supplementary Study Notes

## Distinguish allocator space from process residency

`malloc` asks a user-space allocator for a block; it does not promise one system call or one new physical page per request. The allocator may split a larger free block, reuse a cached block, or grow an arena. `free` marks memory reusable by that allocator. It can coalesce neighboring blocks, retain arenas for future requests, or sometimes return whole pages to the operating system. Therefore a falling live-object count need not immediately reduce RSS.

External fragmentation occurs when free space is divided into pieces that cannot satisfy a large contiguous request. Internal fragmentation is unused capacity inside an allocated block or page. A workload with many short-lived small objects can stress metadata and caches even when total requested bytes are modest. Diagnose leaks with live allocations and ownership; diagnose high RSS with allocator statistics, heap profiles, and resident memory. Changing allocator tuning before measuring can hide a retention pattern or trade memory use for contention.

## Extended analysis: allocator behavior under concurrency

A multi-threaded allocator may use per-thread caches to avoid one global lock. This improves allocation throughput but can strand free blocks in one thread's cache while another thread needs memory. Arena-based allocators partition the heap into regions to reduce contention; many arenas can increase retained memory. Large allocations may bypass ordinary bins and receive dedicated page mappings so they can be returned separately.

Alignment can increase block size for both CPU access requirements and allocator metadata. A free block may coalesce with adjacent free blocks if their boundaries are known, but cannot combine across a still-live object. A workload with many different sizes and lifetimes can create external fragmentation even when total free space is high. Measure allocation rate, live object size, retained heap, and OS mappings separately.

### Investigate a high RSS

First determine whether objects are still live. If so, use allocation profiles and ownership paths. If the allocator has many reusable free blocks, reduce long-lived arenas or tune allocator policy only after measurement. If pages are file cache or shared mappings, RSS may not represent private application demand. Avoid labeling every unreleased page a leak.

## Cheat Sheet

> [!cheatsheet]
> The Heap, Fragmentation and malloc — Master Cheat Sheet
>
> ### Core terms
> - Application allocation and OS mapping/reclamation are separate layers
>
> ### Rule to remember
> Application allocation and OS mapping/reclamation are separate layers.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
