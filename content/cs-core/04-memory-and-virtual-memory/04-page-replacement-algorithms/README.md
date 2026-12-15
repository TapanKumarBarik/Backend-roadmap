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
