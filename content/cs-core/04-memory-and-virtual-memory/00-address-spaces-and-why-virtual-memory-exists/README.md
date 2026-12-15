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

## Follow a mapping through its lifetime

Imagine a server maps a 64 MiB file and then reads only its first few records. The address range can be reserved in the process even though the operating system has not yet read every file page into RAM. On the first access to one page, hardware cannot complete the translation from a present page-table entry, so it traps into the kernel. The kernel checks whether this address belongs to a valid file mapping, obtains the required page from the file or cache, updates the mapping, and retries the instruction. A later access can use the established translation, subject to the translation cache.

If the address is outside every valid mapping, the same style of hardware fault does not mean “load the page.” The kernel finds no valid backing rule and reports an invalid memory access, typically terminating the process or delivering a signal. The CPU reports a faulting address and access type; the operating system decides whether the fault is recoverable. This separates the hardware event from the policy response.

### Read memory measurements carefully

Mapped virtual size answers how much address space has been reserved or mapped. Resident set size estimates how many pages are currently in physical memory for the process. Shared libraries and shared memory may be counted in several processes' RSS, so adding those values can overstate unique RAM use. Proportional set size apportions shared pages, while a container's memory accounting may charge pages according to its own kernel and cgroup rules.

These numbers describe different questions. A large virtual size with low RSS can be normal for a sparse mapping or memory-mapped file that is mostly untouched. Rapidly growing RSS may indicate touched pages, a cache, a leak, or increased working set. Compare trends under the same measurement method and workload, and distinguish anonymous memory from file-backed cache before concluding that an application is leaking.

### Isolation has a cost and a boundary

Separate address spaces make accidental pointer access between ordinary processes fail, but they do not eliminate every security problem. A process can still expose data through an API, a shared-memory mapping, a file permission error, or a hardware side channel. The kernel must validate mapping requests and access permissions, and applications must still validate data crossing process boundaries.

Context switches and system calls can change the active address-space context; modern processors cache translations and use identifiers or flushing strategies to reduce that cost. The details differ by architecture. The portable model is that a virtual address is interpreted under a process's mapping and permissions, not that each memory access necessarily performs a slow software lookup.

### Think through `mmap` and truncation

Memory-mapping a file gives a process an address range associated with file offsets. Reads and writes to that range follow mapping and protection rules, but the file can also be changed by another process. If the underlying file is truncated while a process still accesses a range beyond the new end, behavior can involve a fault or signal according to the platform. The mapping does not freeze a private snapshot unless the mapping mode and filesystem semantics provide that behavior.

A private mapping commonly gives writes copy-on-write semantics: the process sees its modifications privately rather than changing the underlying file. A shared writable mapping can expose changes to other mappings and eventually to the file, but persistence timing is separate from visibility. Applications should use the operating system's synchronization calls when mapped modifications need a durability guarantee.

### Choose between copying and mapping

Memory mapping can simplify random access to a large file and let the kernel page data on demand. It also introduces fault-driven I/O, address-space lifetime concerns, and platform-specific edge cases. Buffered reads make the I/O lifecycle explicit and can be easier to reason about for streaming workloads. Neither approach avoids storage latency; the difference is where the interface exposes waiting, buffering, and error handling.

When choosing, compare access pattern, file size, sharing requirements, process lifetime, and crash behavior. A map may be a good fit for read-mostly indexed data; a streaming parser may work better with bounded buffers. Benchmark cold and warm access separately, and ensure the working set fits the memory policy if low latency is required.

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

## Next

Continue with [next lesson](../01-paging-and-page-tables/README.md).
