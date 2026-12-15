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

## Work a two-level page-table example

Suppose a teaching machine uses 16-bit virtual addresses and 256-byte pages. The low eight bits are the offset, leaving eight bits for the virtual page number. A two-level design might divide that page number into a four-bit directory index and a four-bit table index. The directory selects one second-level table, and that table selects a frame. The final physical address is the selected frame number followed by the original eight-bit offset.

The example makes an important distinction visible: a page table maps pages, not individual bytes. Every address in the same virtual page shares one frame mapping and its permissions. If one byte needs different protection, it usually needs to be placed on a page with a different mapping. Smaller pages permit finer-grained protection and reduce unused space inside allocations, but require more entries and can increase translation overhead. Larger pages can map large contiguous regions with fewer entries, but may waste more memory when only a small part is used.

### Why page tables are hierarchical

A flat table for a large virtual address width could need an entry for every possible virtual page, even when the process uses only a few separated regions. Hierarchical tables allocate lower-level pieces only for populated regions. A sparse program can therefore have code at one range and a stack at another without paying for every gap between them. Huge pages and inverted or hashed designs are other ways systems manage translation metadata, each with tradeoffs in allocation flexibility, lookup, and fragmentation.

Page-table entries carry more than a frame number. Hardware may track present/valid state, writable and executable permissions, user privilege, accessed/reference information, and dirty state. Some bits are interpreted or maintained by the OS; exact formats vary. A write to a read-only page can raise a protection fault even when the page is resident. An absent entry can mean an invalid address, a not-yet-loaded file page, a swapped page, or a page that will be created on demand; the kernel determines which case applies.

### Shared mappings and copy-on-write

Two processes can map the same physical frame while keeping separate page tables. This is useful for read-only executable code and shared memory. Copy-on-write begins with shared read-only mappings; when one process writes, the protection fault lets the kernel allocate and copy a private frame, then make the writer's mapping writable. The logical address remains the same even though its physical backing changes. Page-table permissions are therefore part of the sharing protocol, not just a final safety check.

### Check a page-table walk without mixing units

Use a page size of 4 KiB, which is `2^12` bytes. For a 32-bit virtual address, the low 12 bits identify the byte within the page, and the upper 20 bits identify the virtual page number. If the virtual page maps to frame `0x12345`, the translated physical address is that frame number shifted left 12 bits plus the original offset. Keep page numbers, frame numbers, and byte addresses distinct; arithmetic errors often come from mixing them.

With multiple page-table levels, split the virtual page number into indices for each level. Each index selects an entry, and the final entry supplies the frame and permissions. A missing intermediate table can mean there is no mapping for that region. The walk's number of memory references depends on the architecture and cached entries, which is one reason translation lookaside buffers matter.

### Permissions are checked on every relevant access

A page can be present yet reject a write, execution, or user-mode access. A protection fault is not the same as an unmapped address: the kernel may respond by terminating the process, delivering a signal, or performing a permitted copy-on-write operation. Executable permissions and write permissions can be separated to support safer code and data layout, subject to hardware and OS policy.

For debugging, identify the exact access type and virtual address, then inspect the mapping's presence and permissions. A crash at a valid address may still be a protection violation. Conversely, a read fault on a valid demand-paged mapping may be recoverable. This distinction helps connect application exceptions to the memory manager's actual decision.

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

## Next

Continue with [next lesson](../02-the-tlb-and-the-cost-of-translation/README.md).
