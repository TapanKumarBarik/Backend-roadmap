# Memory and Paging Questions

An interviewer gives a virtual address and asks how it becomes a physical location, then asks what a page fault means.

<!-- hero: method -->

**Track 07: OS Interview Prep and Capstone · Lecture 46 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Show the address split and distinguish each translation and fault path..
> - **Useful model:** State page size and mapping assumptions before computing a physical address; the frame number comes from the page table.
> - **Main risk:** Translation maps virtual page to physical frame while preserving the within-page offset.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Show the address split and distinguish each translation and fault path.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/07-os-interview-prep-and-capstone/02-memory-and-paging-questions.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Show the address split and distinguish each translation and fault path..** Split the virtual address into virtual page number and offset.

## A concrete situation

An interviewer gives a virtual address and asks how it becomes a physical location, then asks what a page fault means. Split the virtual address into virtual page number and offset. The TLB may provide a cached translation; otherwise hardware or the OS walks page tables. A valid resident page proceeds to memory. A valid nonresident page may fault and be loaded; an invalid or forbidden access is reported as an error. Explain that page fault and TLB miss are different events.

```mermaid
flowchart TD
  A[Virtual address] --> B[Split page and offset] --> C[Check TLB and page table] --> D[Use frame or handle fault]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const address = 0x5234, pageSize = 4096;
console.log("VPN:", Math.floor(address / pageSize));
console.log("offset:", address % pageSize);
```

Verified output:

```text
VPN: 5
offset: 564
```

The TLB may provide a cached translation; otherwise hardware or the OS walks page tables. A valid resident page proceeds to memory. A valid nonresident page may fault and be loaded; an invalid or forbidden access is reported as an error. Explain that page fault and TLB miss are different events.

> [!model]
> State page size and mapping assumptions before computing a physical address; the frame number comes from the page table.

> [!pitfall]
> **Common mistake:** Confusing a translation-cache miss with a disk-backed page fault. Translation maps virtual page to physical frame while preserving the within-page offset.

## Applied design notes

### Answer translation questions in layers

Given a virtual address, state the page size and compute the VPN and offset first. Ask whether the TLB has a usable entry. On a miss, a page-table walk checks presence and permissions. If the mapping is resident and valid, the frame plus unchanged offset forms the physical address. If it is nonresident, a page fault lets the OS load or create the page; if it is invalid or disallowed, the process receives an error.

A short worked answer should distinguish the translation-cache path from the fault path and avoid claiming every fault reads a disk. To explain a TLB's benefit, mention locality and the cost of repeated table walks. To explain isolation, point out that separate page tables can map the same virtual number to different frames with different permissions. Then qualify details such as page-table levels, ASIDs, huge pages, and fault timing as architecture and OS dependent.

## Answer a translation problem step by step

Given a page size and a virtual address, first split the address into virtual page number and offset. Look up the page number in the relevant process mapping. If it maps to a physical frame and the requested access is permitted, combine the frame number with the unchanged offset. If the mapping is absent, describe a page fault and ask whether it is valid demand loading, swapped data, or an invalid address. If the permission forbids the access, explain the protection failure separately.

For example, with 4 KiB pages, the low 12 address bits are the offset. A virtual address `0x5234` has page number 5 and offset `0x234`. If page 5 maps to frame 12, the physical address is frame 12 combined with offset `0x234`. Do not add the page number to the frame as if both were byte addresses; each names a page-sized region.

### Explain a page-fault performance incident

If a service's p99 latency rises during cold startup, demand loading of executable pages, libraries, or mapped data may contribute. Compare major faults and storage latency during warmup with steady state. If the same latency continues after warmup, inspect ongoing memory pressure, working-set size, and access locality. Distinguish a high fault count from expensive faults: a resident page can fault for a mapping update without a device read.

When an interviewer asks why RSS grows, consider touched anonymous pages, cache, memory mappings, allocator retention, and shared pages. Ask whether the metric is process RSS, container usage, or host memory. A single number cannot distinguish a leak from a healthy cache or allocator behavior.

### State TLB and replacement tradeoffs

The TLB caches recent address translations so a page-table walk is not needed on every access. Locality improves hit rate; scattered access over many pages can exceed translation reach. A TLB miss is not the same as a page fault: the mapping can exist and be resident while the translation cache simply needs a lookup. Replacement policies estimate future use; compare FIFO, LRU, and an ideal future-aware policy using an explicit reference string and frame count.

Tie the explanation to performance evidence. Hardware counters can report translation events, while application profiling shows access patterns and latency. State architecture and page-size assumptions before interpreting counters or recommending huge pages.

### Explain allocation without promising residency

An allocation request can reserve virtual address space before all corresponding pages are physically resident. Touching a page can trigger allocation, zero-fill, file loading, or copy-on-write. The OS may overcommit according to its policy, so an allocation that succeeds can still be followed by a later fault or out-of-memory action when pages are touched. The exact policy is platform-specific; explain the distinction between reservation, commitment, and residency.

Huge pages can reduce TLB pressure for large contiguous working sets, but they may consume more memory, complicate allocation, or reduce flexibility for sharing and fine-grained protection. They are a targeted optimization, not a default answer to every memory-performance question. First establish that translation misses are a measured bottleneck.

### Connect fragmentation to application symptoms

If resident memory remains high after a burst, ask whether live objects remain reachable, allocator arenas retain freed chunks, or file cache is consuming memory. If allocation latency rises, inspect contention, garbage collection, page faults, and large-object paths. Heap profiles identify object types, while OS metrics show residency and container accounting. One tool rarely answers both layers.

Avoid equating virtual address space with physical RAM. A 64-bit process can map a large sparse range without using that amount of memory. Conversely, a modest mapping can have a large resident working set. Ask what metric is being reported and what memory is shared before drawing a conclusion.

### Explain copy-on-write without saying “free copy”

Copy-on-write lets processes initially share pages and defers copying until a write requires a private version. It saves work when pages are never modified, but the first write incurs a fault and copy cost. A large process that changes most of its memory after fork can eventually pay for much of that copying. The benefit depends on the child and parent behavior, not just on the existence of the mechanism.

Read-only executable pages can remain shared because neither process writes them. Private data pages can split on write. Shared-memory mappings intentionally remain shared and require synchronization if several processes update related state. Distinguish these cases when explaining memory use or isolation.

### Reason about a TLB miss path

On a TLB miss, a hardware page-table walker may consult several levels, possibly finding entries in caches. If the mapping is valid and present, it installs a translation and the instruction proceeds. If the mapping is absent or access is forbidden, a page fault transfers control to the kernel. The miss and fault are therefore different outcomes of translation, with different costs and debugging signals.

Any performance estimate should say whether the miss path references cached memory, whether a nested guest translation exists, and whether the access later faults. These details change latency substantially.

## Practice

**Scenario:** An interviewer gives a virtual address and asks how it becomes a physical location, then asks what a page fault means.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

State page size and mapping assumptions before computing a physical address; the frame number comes from the page table. A TLB miss means the translation is not cached; a page fault means the current access needs OS handling because the mapping is absent, nonresident, or disallowed.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What is the difference between a TLB miss and a page fault?**
>
> A TLB miss means the translation is not cached; a page fault means the current access needs OS handling because the mapping is absent, nonresident, or disallowed.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why is virtual memory useful even when RAM is plentiful?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. It provides per-process isolation, permissions, flexible placement, shared mappings, and demand loading.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Virtual address:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/)
- [Track overview](../README.md)

# Supplementary Study Notes

## Explain a translation with the fault branch

For a 4 KiB page, a 12-bit offset is preserved during translation. Suppose virtual address `0x5234` is accessed. Its page number is `5` and its offset is `0x234`. If the TLB has a permitted mapping, the frame number from that entry is combined with the offset. On a TLB miss, the hardware or kernel walks the page table. A resident, permitted mapping can fill the TLB and retry the access without a disk operation.

If the page is valid but absent, the kernel can load or allocate it and restart the instruction. If the address is unmapped or the permission is wrong, the process receives an access error. These are distinct outcomes. A TLB miss means a translation-cache lookup failed; a page fault means normal translation could not complete and exception handling is required. Mentioning the page-table walk between those terms is the key to a clear interview answer.

## Supplementary worked answer

For a 4 KiB page, the offset uses 12 low-order bits. Given virtual address 0x5234, the page number is 5 and the offset is 0x234 (564 decimal). If the TLB contains a valid translation for page 5, combine its frame number with offset 0x234. If the TLB misses, a page-table walk checks the mapping and its access permissions. A resident, permitted entry fills the translation cache. A nonresident valid mapping can trigger a page fault; an invalid or forbidden mapping is an error.

If asked what a context switch does to translation, say that tagged TLB entries may allow mappings from several address spaces to coexist, while other architectures or transitions invalidate entries. Avoid claiming that all switches flush the whole TLB. If asked how to reduce translation pressure, discuss locality, working-set size, page size, and measurement; huge pages can improve reach but may increase internal waste.

The most common interview mistake is saying "TLB miss reads from disk." The page table is usually consulted first and may be in memory.

## Cheat Sheet

> [!cheatsheet]
> Memory and Paging Questions — Master Cheat Sheet
>
> ### Core terms
> - Show the address split and distinguish each translation and fault path
>
> ### Rule to remember
> Show the address split and distinguish each translation and fault path.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../03-synchronization-and-deadlock-questions/README.md).
