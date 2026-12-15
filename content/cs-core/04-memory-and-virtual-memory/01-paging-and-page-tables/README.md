# Paging and Page Tables

A process has a large address range, but its memory can be stored in separate physical frames instead of one contiguous block.

<!-- hero: program -->

**Track 04: Memory and Virtual Memory · Lecture 26 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Paging gives flexible placement.
> - **Useful model:** For a mapping VPN 2 → frame 7 and 1 KiB pages, virtual address 2500 has offset 452, so its physical address is 7×1024+452 = 7620.
> - **Main risk:** The page number indexes a mapping; the offset selects within the mapped frame.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  translation and page-table space have costs.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/04-memory-and-virtual-memory/01-paging-and-page-tables.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Paging gives flexible placement.** Paging divides virtual memory and physical memory into fixed-size pages and frames.

## A concrete situation

A process has a large address range, but its memory can be stored in separate physical frames instead of one contiguous block. Paging divides virtual memory and physical memory into fixed-size pages and frames. The page table maps each virtual page to a frame and stores status and permission bits. Multi-level tables avoid allocating one giant flat table for sparse address spaces; huge pages trade larger translation coverage for coarser allocation.

```mermaid
flowchart TD
  A[Virtual page number] --> B[Page-table entry] --> C[Physical frame] --> D[Preserve offset]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Translate a complete address

With 1 KiB pages, the low 10 bits are the offset because 1024=2^10. Divide virtual address 2500 by 1024: virtual page number 2, offset 452. If page-table entry 2 maps to frame 7, the physical address is 7 * 1024+452=7620. Translation substitutes the frame number for the page number; it preserves the offset.

A page-table entry may also carry present, writable, executable, user-accessible, accessed, and dirty bits. The frame number alone is not enough: a write to a read-only mapping can fault even when the page is resident. Flat page tables can be large for sparse address spaces, so many systems use multi-level tables and allocate lower-level pieces only where mappings exist. Huge pages increase TLB reach and reduce mapping overhead, but can waste space at allocation edges and make reclaim coarser. With a 32-bit virtual address and 4 KiB pages, a flat table has 2^(32 - 12)=1,048,576 possible entries; actual memory overhead depends on entry size and page-table structure.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const pageSize = 1024;
const virtualAddress = 2500;
const virtualPage = Math.floor(virtualAddress / pageSize);
const offset = virtualAddress % pageSize;
const frame = 7;
console.log("virtual page:", virtualPage, "offset:", offset);
console.log("physical address:", frame * pageSize + offset);
```

Verified output:

```text
virtual page: 2 offset: 452
physical address: 7620
```

The page table maps each virtual page to a frame and stores status and permission bits. Multi-level tables avoid allocating one giant flat table for sparse address spaces; huge pages trade larger translation coverage for coarser allocation.

> [!model]
> For a mapping VPN 2 → frame 7 and 1 KiB pages, virtual address 2500 has offset 452, so its physical address is 7×1024+452 = 7620.

> [!pitfall]
> **Common mistake:** A page table maps pages; it does not make a whole process contiguous in RAM. Page size is an architecture and OS choice with tradeoffs. The page number indexes a mapping; the offset selects within the mapped frame.

## Practice

**Scenario:** A process has a large address range, but its memory can be stored in separate physical frames instead of one contiguous block.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

For a mapping VPN 2 → frame 7 and 1 KiB pages, virtual address 2500 has offset 452, so its physical address is 7×1024+452 = 7620.  It avoids requiring each process’s physical memory to occupy one contiguous region; it can still waste space inside a partially used page.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What fragmentation problem does paging avoid?**
>
> It avoids requiring each process’s physical memory to occupy one contiguous region; it can still waste space inside a partially used page.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. How many page-table entries cover a 32-bit virtual address with 4 KiB pages in a flat table?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. 2^(32−12) = 2^20 entries, before considering entry size or unmapped regions.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Page:** the central state or rule being studied here.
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

Continue with [next lesson](../02-the-tlb-and-the-cost-of-translation/README.md).

# Supplementary Study Notes

## Calculate the translation fields

With a page size of 4 KiB, the offset uses 12 bits because 4,096 is 2^12. Split a virtual address into a virtual page number and those low 12 offset bits. The page-table entry supplies a physical frame number; concatenate that frame number with the unchanged offset to form the physical address. For a decimal check, divide by the page size: quotient is the page number and remainder is the offset.

Do not infer that a valid frame number allows every access. The entry also records permissions and status. A supervisor-only page can fault for user mode; a read-only page can fault on a write; a non-present entry can represent an invalid address or a valid page that must be loaded. Multi-level page tables reduce storage for sparse mappings by omitting unused branches, but walks can require several dependent memory reads. A TLB caches successful translations and permission checks to avoid repeating that walk on every access.

## Extended analysis: page-table scale

For a 48-bit virtual address and a 4 KiB page, the page offset uses 12 bits and leaves 36 bits for the virtual page number. A flat page table would need 2^36 entries per address space, which is impractical even before entry size is considered. Multi-level paging divides the VPN into indices; only branches for populated address regions need lower-level tables. The exact number of levels, supported address width, and page sizes depend on the architecture.

Translation also enforces permissions. A user-mode write to a kernel-only page is rejected even when its physical frame exists. Accessed and dirty bits help the OS estimate use and writeback needs. Huge pages reduce the number of PTEs and increase TLB coverage, but can increase internal waste and complicate memory management. A page size is therefore a tradeoff between mapping overhead, fragmentation, and workload locality.

### Calculation discipline

Always write page size, VPN, offset, and mapping explicitly. If page size is a power of two, the offset is the low log2(page-size) bits. Check that the offset is smaller than one page and that the selected PTE is valid before computing a physical address.

## Cheat Sheet

> [!cheatsheet]
> Paging and Page Tables — Master Cheat Sheet
>
> ### Core terms
> - Paging gives flexible placemen
> - translation and page-table space have costs
>
> ### Rule to remember
> Paging gives flexible placement; translation and page-table space have costs.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
