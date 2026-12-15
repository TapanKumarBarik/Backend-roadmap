# Page Replacement Algorithms

When physical memory has no free frame, the OS must choose which resident page to evict before loading another.

<!-- hero: program -->

**Track 04: Memory and Virtual Memory · Lecture 29 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Replacement uses workload history to estimate which page is cheapest to evict..
> - **Useful model:** The toy code uses insertion order in a Set for FIFO and three frames. Trace: 1,2,3 fill; 1 hits; 4 evicts 1.
> - **Main risk:** Locality makes recently used pages likely to be reused, but no heuristic is optimal for every future reference string.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Replacement uses workload history to estimate which page is cheapest to evict.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/04-memory-and-virtual-memory/04-page-replacement-algorithms.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Replacement uses workload history to estimate which page is cheapest to evict..** FIFO evicts the oldest loaded page and can exhibit Belady’s anomaly.

## A concrete situation

When physical memory has no free frame, the OS must choose which resident page to evict before loading another. FIFO evicts the oldest loaded page and can exhibit Belady’s anomaly. LRU evicts the least recently used page and approximates locality but exact tracking is costly. Clock algorithms use reference bits to approximate recency. The best choice depends on workload and cost, and production kernels use more context than a classroom trace.

```mermaid
flowchart TD
  A[Requested page absent] --> B{Free frame?}
  B -->|yes| C[Load page]
  B -->|no| D[Choose victim] --> E[Evict and load]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Deeper walkthrough

### Compare policies on one reference string

For pages 1,2,3,1,4 and three frames, FIFO faults while loading 1,2,3, hits on 1, then evicts page 1 to load 4: four faults. LRU has the same first three faults and hit, but page 2 is least recently used when 4 arrives, so the victim differs. A later reference to page 1 makes that difference observable. The algorithm's victim choice depends on its policy state, not just the number of frames.

FIFO tracks arrival order and is simple, but can show Belady's anomaly: some strings fault more after adding frames. LRU uses temporal locality but exact recency tracking on every access is costly. Clock approximates recency with a reference bit and a moving hand. Production reclaim also weighs dirty-page writeback, whether a page is file-backed, NUMA placement, and the cost of refaulting. Make comparisons reproducible: use the same reference string, frame count, initial state, and fault definition. If writebacks matter, report them separately from page faults.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const refs = [1, 2, 3, 1, 4];
const frames = new Set();
let faults = 0;
for (const p of refs) { if (!frames.has(p)) { faults++; if (frames.size === 3) frames.delete(frames.values().next().value); frames.add(p); } }
console.log("FIFO faults:", faults);
```

Verified output:

```text
FIFO faults: 4
```

LRU evicts the least recently used page and approximates locality but exact tracking is costly. Clock algorithms use reference bits to approximate recency. The best choice depends on workload and cost, and production kernels use more context than a classroom trace.

> [!model]
> The toy code uses insertion order in a Set for FIFO and three frames. Trace: 1,2,3 fill; 1 hits; 4 evicts 1.

> [!pitfall]
> **Common mistake:** A replacement algorithm only matters when the requested page is not resident and no free frame is available. Locality makes recently used pages likely to be reused, but no heuristic is optimal for every future reference string.

## Trace FIFO, LRU, and the future-aware ideal

Take three frames and the reference string `1, 2, 3, 1, 4`. FIFO evicts page 1 when 4 arrives because 1 entered earliest, even though it was just used. LRU evicts page 2 because it is the page whose most recent use is oldest. The theoretically optimal policy evicts the page whose next use is farthest in the future, but that policy requires knowing future references and serves as a comparison bound rather than a practical general algorithm.

The example exposes why “oldest” is ambiguous. FIFO tracks arrival time. LRU tracks last use. Neither guarantees a low fault rate for every workload. FIFO can exhibit Belady's anomaly, where increasing the number of frames increases faults for some reference strings. Stack algorithms such as true LRU have a nesting property that avoids that anomaly, though exact LRU metadata updates on every access can be expensive at scale.

### Approximate recency and the cost of metadata

Real systems often approximate recency with accessed/reference bits, clock-like scans, generations, or other policy-specific signals. Hardware can mark that a page was accessed; the OS periodically samples or clears indicators and uses the results to choose candidates. Dirty pages may cost more to evict because they must be written back. A clean file-backed page can often be discarded and re-read later, while an anonymous page may need swap or other backing.

Replacement is therefore not just “pick the least recently used page.” The system considers reclaim cost, page type, sharing, pinning, writeback, and workload behavior. Keeping a file cache page can avoid future storage reads; evicting it may free memory but increase later latency. A policy optimizes a broad mix of throughput and responsiveness rather than a single application's miss count.

### Read fault rates in context

An increase in page faults can signal a larger working set, but faults during initial demand loading are expected. Distinguish reclaimed pages that are quickly needed again from cold pages that are never reused. If evicted pages return immediately, the working set may exceed available memory or the replacement policy may not reflect reuse. If faults are mostly one-time reads through a large file, caching every page may not help.

When comparing algorithms in a simulator, state the frame count, initial state, reference string, and whether writes count as dirty. Track both total faults and writeback cost. One policy may fault less often but produce more expensive dirty evictions. The metric determines which result matters.

### Work a full short trace

With three initially empty frames and references `1, 2, 3, 1, 4, 2`, the first three references fault and fill the frames. Reference 1 is then a hit. Under FIFO, page 1 is oldest when 4 arrives, so evict it; the final reference to 2 is a hit. Under LRU, page 2 is least recently used when 4 arrives, so evict it; the final reference to 2 faults. This small trace shows how one recent access can change the next victim.

Write the frame contents after each reference instead of relying on memory. Mark hits separately and update recency only for policies that use it. If the trace includes writes, add a dirty bit to each frame and count eventual writeback when a dirty victim is chosen. This makes the comparison reproducible and exposes bookkeeping mistakes.

### Replacement interacts with admission

The OS also decides which pages enter memory and how much cache to retain. A one-time scan of a large file can displace pages used repeatedly by a service; some policies recognize sequential patterns or distinguish kinds of cache to reduce this pollution. Pinning a page prevents eviction but consumes capacity that could serve other work, so pinned memory should be bounded.

The best policy depends on reference behavior and reclaim cost. Use traces from representative workloads when evaluating a simulator, and avoid generalizing from one artificial sequence. Page replacement is a policy problem under limited memory, not a contest where one named algorithm wins for every workload.

## Practice

**Scenario:** When physical memory has no free frame, the OS must choose which resident page to evict before loading another.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The toy code uses insertion order in a Set for FIFO and three frames. Trace: 1,2,3 fill; 1 hits; 4 evicts 1. For FIFO, increasing the number of frames can sometimes increase the number of page faults.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What is Belady’s anomaly?**
>
> For FIFO, increasing the number of frames can sometimes increase the number of page faults.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why is exact LRU difficult in hardware?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. It requires tracking the precise recency order of every memory reference.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Replacement:** the central state or rule being studied here.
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

Continue with [next lesson](../05-the-heap-fragmentation-and-malloc/README.md).

# Supplementary Study Notes

## Compare policies on one trace

Use three frames and reference the pages `1, 2, 3, 1, 4`. FIFO evicts page 1 when 4 arrives because it entered memory first, even though it was just used. LRU evicts page 2, the least recently referenced page, preserving page 1's locality. The optimal policy would evict the page whose next use is farthest in the future; it is useful as a theoretical lower bound but cannot be implemented online because the future is unknown.

When comparing policies, count a fault whenever a requested page is absent, and update the policy's metadata on every access. FIFO's queue order changes only on insertion; LRU's recency order changes on every hit. Belady's anomaly demonstrates that adding frames can increase FIFO faults for some traces, while stack algorithms such as true LRU have the inclusion property. A toy trace explains policy behavior but cannot predict an application's real fault rate without its working set and access pattern.

## Extended analysis: locality assumptions and costs

Replacement policies estimate future value from past references. LRU assumes recently used pages are more likely to be needed soon; FIFO assumes old arrival implies lower future value; Clock approximates whether a page was referenced since the hand last passed it. None knows the future reference string. A sequential scan can pollute an LRU-like cache by making one-time pages appear recently used, while a frequency-based policy may retain stale pages that were once hot.

Dirty pages have an extra eviction cost because they need writeback. File-backed clean pages can often be discarded and re-read, while anonymous pages may need swap backing. NUMA systems also care whether a page is local to the CPU using it. Real kernels therefore combine recency, reference bits, backing type, dirty state, and reclaim pressure.

### Compare with a table

For each reference, record the requested page, frame contents, hit or fault, victim, and dirty status. Do not compare policies only by final fault count if one performs many more writes. Add a second trace that changes temporal locality to see whether the chosen policy's assumptions fit the workload.

## Cheat Sheet

> [!cheatsheet]
> Page Replacement Algorithms — Master Cheat Sheet
>
> ### Core terms
> - Replacement uses workload history to estimate which page is cheapest to evic
>
> ### Rule to remember
> Replacement uses workload history to estimate which page is cheapest to evict.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
