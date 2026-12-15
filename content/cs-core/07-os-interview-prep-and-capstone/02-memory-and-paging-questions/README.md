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

## Next

Continue with [next lesson](../03-synchronization-and-deadlock-questions/README.md).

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
