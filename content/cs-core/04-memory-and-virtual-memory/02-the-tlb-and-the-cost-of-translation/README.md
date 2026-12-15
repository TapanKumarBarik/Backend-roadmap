# The TLB and the Cost of Translation

A memory read may need a page-table lookup before the actual data read. Repeating that walk for every load would be expensive.

<!-- hero: program -->

**Track 04: Memory and Virtual Memory · Lecture 27 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** A TLB miss costs translation work.
> - **Useful model:** This simplified estimate assumes one-level cost values and ignores overlap, cache effects, page-walk caches, and multiple memory references during a walk. Real hardware differs.
> - **Main risk:** TLB caches translations, not application data.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  a page fault means the mapping needs OS handling.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/04-memory-and-virtual-memory/02-the-tlb-and-the-cost-of-translation.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **A TLB miss costs translation work.** The translation lookaside buffer (TLB) caches recent virtual-page translations.

## A concrete situation

A memory read may need a page-table lookup before the actual data read. Repeating that walk for every load would be expensive. The translation lookaside buffer (TLB) caches recent virtual-page translations. A hit supplies the frame and permissions quickly; a miss triggers a page-table walk and fills the cache. Context switches may flush or tag translations depending on hardware and OS design. Large working sets and poor locality can cause frequent misses.

```mermaid
flowchart TD
  A[CPU memory reference] --> B{TLB hit?}
  B -->|yes| C[Use cached translation]
  B -->|no| D[Walk page table] --> E[Cache translation]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Estimate translation cost without confusing misses

The TLB caches recent translations. Locality helps because a loop often reuses a small set of pages. Suppose a hit costs one memory-reference unit; a miss takes four units for the page-table walk and one more for the data access. A simplified effective cost is h*1 + (1-h)*5. At a 95% hit rate, that is 0.95 + 0.25 = 1.20 units, ignoring caches, overlap, and hardware page-walk features.

Three events must stay distinct. A TLB hit finds a cached translation. A TLB miss needs a lookup but can still map a resident page. A page fault enters OS handling because the access is nonresident, invalid, or disallowed. Measuring only page faults will not explain poor translation locality. To diagnose TLB pressure, consider working-set size, huge-page use, address-space switches, and hardware counters where available. Multi-level walks and page-walk caches make real timing more complex than a single hit-rate formula, so benchmark the workload before treating the estimate as a performance guarantee.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const hitRate = 0.95;
const memoryNs = 100;
const walkNs = 400;
const average = hitRate * memoryNs + (1 - hitRate) * (walkNs + memoryNs);
console.log("toy average access ns:", Math.round(average));
```

Verified output:

```text
toy average access ns: 120
```

A hit supplies the frame and permissions quickly; a miss triggers a page-table walk and fills the cache. Context switches may flush or tag translations depending on hardware and OS design. Large working sets and poor locality can cause frequent misses.

> [!model]
> This simplified estimate assumes one-level cost values and ignores overlap, cache effects, page-walk caches, and multiple memory references during a walk. Real hardware differs.

> [!pitfall]
> **Common mistake:** A TLB miss is not the same as a page fault. A miss means the translation was not cached; the page can still be resident in RAM. TLB caches translations, not application data.

## Estimate the average access cost

Assume a memory access takes 100 ns and a TLB lookup hits 99 percent of the time. If a miss requires four dependent memory accesses for a page-table walk, a simplified estimate is `0.99 × 100 ns + 0.01 × (4 × 100 ns + 100 ns) = 104 ns`. The extra final 100 ns is the requested data access after translation. This deliberately ignores cache effects, overlap, and implementation details, but it shows why even a small miss rate matters when the miss path performs dependent work.

The effective miss cost is not always four full DRAM trips. Page-table entries can be in CPU caches, a processor may perform the walk in hardware, and multiple address translations may be cached at different page sizes. Conversely, a workload that touches a huge number of pages can exceed TLB reach and miss frequently. State your assumptions when comparing costs rather than treating one textbook formula as a universal benchmark.

### Understand translation locality

Programs usually access nearby addresses in time or space. Sequentially scanning an array reuses one translation for many adjacent bytes and then moves to the next page. A hash-heavy workload that jumps among a large number of allocations may touch many pages in a short interval and exceed the TLB's coverage. TLB reach is approximately the number of cached translations multiplied by page size, but actual performance depends on page sizes, associativity, multiple TLB levels, and access pattern.

This is why data layout can affect performance even when the number of arithmetic operations stays the same. Compact arrays can improve data-cache locality and translation locality. A large page may increase translation coverage, but can make allocation and sharing less flexible and waste memory. Measure representative workloads and inspect hardware counters only with awareness of what the platform counts as a TLB miss.

### Address spaces and context changes

The TLB contains translations that depend on an address-space context. A context switch to another process must not let the new process reuse a stale translation belonging to the old one. Systems can flush entries or tag them with address-space identifiers so safe entries remain cached. Changes to page tables may also require invalidation on one or more CPU cores; otherwise a core could continue using an old permission or frame mapping.

These invalidations are correctness operations with performance consequences. Unmapping memory while another core can still access it requires coordination before the physical page is reused. The portable lesson is that page-table edits and cached translations form one consistency problem; specific invalidation instructions and identifier widths are architecture-specific.

### Estimate locality with a concrete array

Suppose a program reads 8-byte integers sequentially and the page size is 4 KiB. One page holds 512 values. Once the translation for that page is cached, hundreds of nearby loads can reuse it before crossing into another page. A loop that instead follows pointers scattered across tens of thousands of pages may need a new translation almost every time. The arithmetic operation per element is unchanged, yet the second access pattern can incur many more TLB misses and cache misses.

Reordering data into contiguous arrays or grouping fields used together can improve spatial locality. This is not always a free transformation: it may complicate updates, increase copying, or make sparse access less efficient. Profile representative operations to see whether translation pressure is material before redesigning a data structure.

### Separate a TLB miss from a page fault in a trace

For a TLB miss, the page-table entry can be present and valid. Hardware or software walks the page tables, caches the translation, and retries the memory access. For a page fault, the requested mapping cannot immediately complete, so the kernel handles the reason: load a file page, allocate an anonymous page, perform copy-on-write, or reject an invalid access. The page-fault path is generally much more involved, especially when it waits for storage.

Performance counters may use names that are specific to a processor and can count different events. Check the processor documentation before treating a reported miss count as a direct measure of application page faults or elapsed time. Pair counters with profiling and a controlled workload.

## Practice

**Scenario:** A memory read may need a page-table lookup before the actual data read. Repeating that walk for every load would be expensive.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This simplified estimate assumes one-level cost values and ignores overlap, cache effects, page-walk caches, and multiple memory references during a walk. Real hardware differs. No. The remaining 5% are TLB misses and may be resolved from an in-memory page table.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **If a TLB hit rate is 95%, does that mean 5% of references fault to disk?**
>
> No. The remaining 5% are TLB misses and may be resolved from an in-memory page table.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why can a context switch affect TLB behavior?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. The next process may have different address-space mappings, so cached translations need address-space tags or invalidation.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **TLB:** the central state or rule being studied here.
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

Continue with [next lesson](../03-page-faults-and-demand-paging/README.md).

# Supplementary Study Notes

## Estimate the cost without overclaiming

In a simplified one-level model, let a memory reference take 100 ns and a page-table lookup take another 100 ns. With no TLB, translation plus the data read costs about 200 ns. If the TLB hit rate is 95%, a rough effective time is `0.95*100 + 0.05*200 = 105 ns`, assuming hits and misses have these fixed costs and ignoring overlap. This estimates translation overhead, not a page-fault probability.

Real processors overlap some work, use multi-level page walks, and cache intermediate page-table entries. Switching address spaces may invalidate some entries or use address-space tags so entries from different processes can coexist. Thus a low hit rate can arise from a large active page set, poor locality, or frequent context changes. Measure hardware TLB events and workload behavior before concluding that a particular page size or memory layout is the solution.

## Extended analysis: locality and context switches

A program that scans a compact array often accesses a small set of pages repeatedly. Its TLB hit rate can be high even when the array is large, provided its active region fits the TLB's effective reach. A pointer-chasing workload that jumps among many pages can have poor locality. Larger pages increase reach because one translation covers more bytes, but they may waste memory when only a small part of each page is used.

When switching address spaces, a CPU can tag translations with an address-space identifier (ASID) so entries from multiple processes coexist, or it can invalidate some entries. The exact strategy is architectural. Kernel mappings and global translations have special rules on some systems. This is another reason not to infer TLB cost only from the source program's number of loads.

### Measure carefully

A high miss rate does not necessarily dominate runtime if the processor overlaps page walks or the workload is memory-latency tolerant. Compare hardware counters with cycles, cache misses, page faults, and workload throughput. The simplified average access equation gives intuition; only measurement on the target CPU captures its walker, cache hierarchy, page sizes, and concurrency.

## Cheat Sheet

> [!cheatsheet]
> The TLB and the Cost of Translation — Master Cheat Sheet
>
> ### Core terms
> - A TLB miss costs translation work
> - a page fault means the mapping needs OS handling
>
> ### Rule to remember
> A TLB miss costs translation work; a page fault means the mapping needs OS handling.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
