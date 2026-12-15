# Page Faults and Demand Paging

A program can reserve a large virtual mapping and touch only a small portion. The OS can bring pages in as they are first used.

<!-- hero: program -->

**Track 04: Memory and Virtual Memory · Lecture 28 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** A fault signals that the current mapping cannot satisfy an access.
> - **Useful model:** Separate the fault cause from its cost: classify valid demand, copy-on-write, and invalid access before assuming storage latency.
> - **Main risk:** A page fault is a control transfer to the OS; its handling may be cheap or expensive.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  the handler decides why.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/04-memory-and-virtual-memory/03-page-faults-and-demand-paging.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **A fault signals that the current mapping cannot satisfy an access.** A page fault is an exception raised when an access has no valid permitted resident mapping.

## A concrete situation

A program can reserve a large virtual mapping and touch only a small portion. The OS can bring pages in as they are first used. A page fault is an exception raised when an access has no valid permitted resident mapping. The kernel checks whether the address is valid, obtains or creates a page, updates the mapping, and retries the instruction. Demand paging defers loading until access. Invalid addresses and protection violations also fault, but they are errors rather than successful demand loads.

```mermaid
flowchart TD
  A[Memory access] --> B[Page fault] --> C{Mapping valid?}
  C -->|yes| D[Load or create page] --> E[Retry instruction]
  C -->|no| F[Report access error]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Follow a fault from CPU to retry

When an access lacks a usable mapping, the CPU records fault information and transfers control to a kernel handler. The handler checks address validity and requested permissions. For an invalid or forbidden access, the OS reports an error. For a valid demand-loaded region, it obtains a frame, reads file contents or zero-fills memory, updates the mapping, and resumes the instruction. The instruction is retried because the load or store did not complete.

Copy-on-write is another valid-fault path. After fork, parent and child can initially share a read-only physical page. A write faults; the kernel copies the page, gives the writer a private writable mapping, and retries. This avoids copying pages that neither process changes. Minor faults can be handled without storage access, such as zero-fill allocation or a resident cached page; major faults generally need I/O. Fault describes the control event, not one fixed latency. Demand paging can improve startup if many pages are never touched, while first-touch faults can hurt request tail latency. Warming critical pages trades startup work and memory pressure for more predictable access.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const faults = ["first touch: zero-fill", "shared write: copy-on-write", "bad address: reject"];
console.log(faults.join(" | "));
```

Verified output:

```text
first touch: zero-fill | shared write: copy-on-write | bad address: rejec
```

The kernel checks whether the address is valid, obtains or creates a page, updates the mapping, and retries the instruction. Demand paging defers loading until access. Invalid addresses and protection violations also fault, but they are errors rather than successful demand loads.

> [!model]
> Separate the fault cause from its cost: classify valid demand, copy-on-write, and invalid access before assuming storage latency.

> [!pitfall]
> **Common mistake:** Not every page fault means disk I/O. A zero-fill page, copy-on-write mapping, or already-cached file page can be handled without reading storage. A page fault is a control transfer to the OS; its handling may be cheap or expensive.

## Practice

**Scenario:** A program can reserve a large virtual mapping and touch only a small portion. The OS can bring pages in as they are first used.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Separate the fault cause from its cost: classify valid demand, copy-on-write, and invalid access before assuming storage latency. It installs or updates the page-table mapping and retries the faulting instruction.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What does the kernel do after bringing a valid page into memory?**
>
> It installs or updates the page-table mapping and retries the faulting instruction.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why is “page fault equals disk read” inaccurate?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Some faults allocate zero-filled memory, copy a shared page, or reject an invalid access.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Page fault:** the central state or rule being studied here.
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

Continue with [next lesson](../04-page-replacement-algorithms/README.md).

# Supplementary Study Notes

## Classify the fault before optimizing it

A page fault is a control transfer to the kernel, not automatically a disk read. A valid first touch of an anonymous page may map a shared zero page or allocate a zero-filled frame. A file-backed page may already be in the page cache, making the fault resolvable without storage. A major fault waits for data to be fetched from storage. A protection fault can be intentional, as in copy-on-write, or an access violation that must be reported to the process.

After servicing a valid fault, the kernel updates the page table and relevant TLB state, then restarts the faulting instruction. A program that repeatedly faults on the same address may be waiting on I/O, writing copy-on-write pages, or touching an invalid mapping; those causes need different remedies. Track minor and major fault counts alongside I/O latency and resident memory. Reducing all fault counts indiscriminately can increase memory use without improving request latency.

## Extended analysis: valid faults can still be expensive

A valid page fault can be cheap when the kernel maps a zero page or resolves a page already cached in memory. A file-backed major fault may block on storage. Copy-on-write may allocate a frame and copy an entire page, which can be expensive for a large forked process that then writes many pages. The faulting instruction is retried only after the mapping becomes usable.

Demand paging saves work when processes touch only a fraction of their mappings. It can also make a request's first access slower and create a burst of I/O after deployment or restart. Applications with latency-sensitive paths sometimes warm selected data before accepting traffic, but warming every page increases memory pressure and delays readiness. Choose based on the access pattern and tail-latency objective.

### Diagnose the source

Classify faults by address region, access type, and major/minor status where the OS exposes it. An invalid pointer, a protection violation, a copy-on-write write, and a storage-backed page-in require different fixes. A raw fault count without type or workload context is not enough to conclude that swap or disk is the cause.

## Cheat Sheet

> [!cheatsheet]
> Page Faults and Demand Paging — Master Cheat Sheet
>
> ### Core terms
> - A fault signals that the current mapping cannot satisfy an access
> - the handler decides why
>
> ### Rule to remember
> A fault signals that the current mapping cannot satisfy an access; the handler decides why.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
