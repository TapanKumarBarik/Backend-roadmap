# Address Spaces and Why Virtual Memory Exists

A process can use a pointer such as 0x4000 without knowing which physical RAM frame currently stores its bytes.

<!-- hero: program -->

**Track 04: Memory and Virtual Memory · Lecture 25 of 65** · Prerequisites: the CS Core overview

> [!sixty]
> - **Core idea:** Virtual memory maps process addresses to physical memory with permissions..
> - **Useful model:** Split an address into page number and offset. Translation changes the page number to a frame number; the offset stays the same.
> - **Main risk:** Virtual addresses belong to a process’s mapping; physical addresses identify RAM locations.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Virtual memory maps process addresses to physical memory with permissions.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/04-memory-and-virtual-memory/00-address-spaces-and-why-virtual-memory-exists.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Virtual memory maps process addresses to physical memory with permissions..** A virtual address space is a process-visible map of addresses to code, data, stack, and mapped files.

## A concrete situation

A process can use a pointer such as 0x4000 without knowing which physical RAM frame currently stores its bytes. A virtual address space is a process-visible map of addresses to code, data, stack, and mapped files. The memory management unit translates virtual addresses under page-table permissions. Isolation lets processes use overlapping virtual numbers while mapping to different physical frames.

```mermaid
flowchart TD
  A[Virtual address] --> B[Split VPN and offset] --> C[Translate VPN to frame] --> D[Frame plus same offset]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### A virtual address is a process-local name

Suppose two processes both dereference address 0x4000. That number does not identify one RAM cell: each process has a mapping context. Process A might map its page to physical frame 12 while process B maps the same virtual page to frame 84. Page-table permissions can also make a mapping readable but not writable, or prevent user code from executing it.

Address spaces are usually sparse. Many possible addresses have no mapping; mapped regions can come from an executable, shared library, anonymous allocation, or memory-mapped file. Virtual memory supplies isolation, permissions, sharing, flexible placement, and demand loading. Swap is one possible backing store for some pages, not the definition of virtual memory. A valid address need not have a frame resident at every instant, depending on OS policy. This distinction explains why virtual allocation, committed memory, and resident set size differ. Applications normally manipulate virtual pointers; the kernel and memory-management hardware perform translation and enforce access rules.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const pageSize = 4096;
const address = 0x5234;
console.log("virtual page:", Math.floor(address / pageSize));
console.log("offset:", address % pageSize);
```

Verified output:

```text
virtual page: 5
offset: 564
```

The memory management unit translates virtual addresses under page-table permissions. Isolation lets processes use overlapping virtual numbers while mapping to different physical frames.

> [!model]
> Split an address into page number and offset. Translation changes the page number to a frame number; the offset stays the same.

> [!pitfall]
> **Common mistake:** Virtual memory is not merely “more RAM.” It provides translation, isolation, permissions, sharing, and demand loading; disk-backed swap is only one possible backing mechanism. Virtual addresses belong to a process’s mapping; physical addresses identify RAM locations.

## Practice

**Scenario:** A process can use a pointer such as 0x4000 without knowing which physical RAM frame currently stores its bytes.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Split an address into page number and offset. Translation changes the page number to a frame number; the offset stays the same. It selects a byte within the page and remains unchanged in the corresponding frame.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What does the offset do during paging translation?**
>
> It selects a byte within the page and remains unchanged in the corresponding frame.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why can two processes use the same virtual address safely?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Their page tables can map that virtual address to different physical frames with separate permissions.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Address space:** the central state or rule being studied here.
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

Continue with [next lesson](../01-paging-and-page-tables/README.md).

# Supplementary Study Notes

## Follow a copy-on-write fork

After a process forks, parent and child can initially map the same physical pages. Read-only code pages can remain shared. Private writable pages are marked so a write triggers a protection fault; the kernel allocates a new frame, copies the old contents, and updates the writer's mapping. The other process keeps the original page. This saves work when a child quickly replaces its program image, but a child that modifies every page gradually pays for the copies.

This example shows why virtual memory is more than an address translation convenience: mappings also encode permissions and sharing policy. A virtual address that exists in two processes need not refer to the same physical page. Conversely, shared memory deliberately maps one physical page into several address spaces. When diagnosing memory use, distinguish virtual size, resident physical pages, and shared mappings; summing per-process RSS can count the same shared page more than once.

## Extended analysis: mappings and sharing

A virtual address space is a set of mappings, not one continuous allocation. A shared library can be mapped read-only into many processes; each process uses its own virtual address while the operating system may reuse the same physical code pages. A private writable mapping can use copy-on-write so pages remain shared until one process modifies them. A memory-mapped file connects file contents to an address range, allowing ordinary loads and stores to interact with file-backed pages under OS rules.

These mechanisms separate visibility from residency. A process can reserve a large region without every page having a physical frame. It can also map a file without immediately reading every byte from storage. The first touch may trigger a fault that creates or loads the page. This is why virtual size can be much larger than resident memory.

### Read memory metrics by meaning

Virtual size describes mapped address ranges; RSS estimates pages currently resident for a process; proportional set size attempts to divide shared pages among their users. Commit accounting and cgroup memory usage have their own rules. Compare like with like before diagnosing a leak or capacity issue.

## Cheat Sheet

> [!cheatsheet]
> Address Spaces and Why Virtual Memory Exists — Master Cheat Sheet
>
> ### Core terms
> - Virtual memory maps process addresses to physical memory with permissions
>
> ### Rule to remember
> Virtual memory maps process addresses to physical memory with permissions.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
