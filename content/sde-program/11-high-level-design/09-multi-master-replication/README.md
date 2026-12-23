# Multi-Master Replication

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 137 of 182 · Day 156** · Prerequisites: [Case Study: Typeahead](../08-case-study-typeahead/README.md).

> **Shared workbook** [Storage, messaging and search · PDF](/notes/sde-program/11-high-level-design/07-nosql-internals.pdf) · See case 09, “Two regions edit the same counter”.

> [!sixty]
> 1. **Multi-leader.** Several sites accept local updates.
> 2. **Conflict.** Concurrent writes need a decision tied to the data type.
> 3. **Quorum.** Count acknowledgements within a defined replica set.
> 4. **Watch for this.** A Bloom filter can report a false positive. Confirm a suspected duplicate against exact records before suppressing an important write.
> 5. **Try it.** Each of two regions owns a cumulative counter. Merge snapshots twice and check that a replay adds nothing.

## Roadmap

A creator receives three likes in Mumbai and four in London while the regions cannot reach each other. An overwrite loses one region’s work. Adding the same incoming total again on retry counts too much. What should each region exchange?

After this lecture you will be able to do four things.

- Trace concurrent changes.
- Merge counter replicas.
- Check quorum overlap.
- Interpret a Bloom result.

> [!key] Concurrent regional writes need data-specific conflict handling. Quorum overlap alone does not explain how two independently accepted values should merge.

## Full lessons and diagrams

- [Lesson 21: Multi-Leader & Leaderless Replication — Conflicts, CRDTs & Quorums](../../../system-design/04-databases/21-multi-leader-leaderless-replication/README.md)
- [Quorums Explained: W + R Exceeds N, Sloppy Quorums & Hinted Handoff](../../../system-design/09-distributed-systems/11-quorums-explained/README.md)
- [Probabilistic Data Structures: Bloom, Cuckoo, HLL & Count-Min](../../../system-design/17-realtime-and-data/14-probabilistic-data-structures/README.md)

## Two regions edit the same counter

For a grow-only counter, give each site an independent component that only its owner increments. Exchange the whole vector and keep the maximum of each component. Starting at [3, 0], merge [0, 4]. The result [3, 4] represents seven likes. A duplicate delivery leaves the result unchanged.

![Component-wise maxima make repeated snapshots harmless.](images/case.svg)

*Component-wise maxima make repeated snapshots harmless.*

### By hand

| Incoming vector | After merge | Total |
| --- | --- | --- |
| 0 and 4 | 3 and 4 | 7 |
| 0 and 4 again | 3 and 4 | 7 |
| 2 and 5 | 3 and 5 | 8 |

Why does the final vector keep 3 in the first position?

<details><summary>Check your reasoning</summary>

The incoming observation of that component is older. Its value is 2, while the local component is already 3. Taking the larger value preserves both sites’ progress.

</details>

### How it works

A fixed replica set with N = 3, W = 2 and R = 2 forces the read and acknowledged write sets to overlap. This arithmetic belongs to a quorum protocol. It does not automatically resolve concurrent multi-leader updates. Version vectors can expose concurrency. The application still decides how to merge, reject or display competing values.

### Run the example

Each of two regions owns a cumulative counter. Merge snapshots twice and check that a replay adds nothing.

````carousel

```python
state = [3, 0]
for incoming in [[0, 4], [0, 4], [2, 5]]:
    state = [max(a, b) for a, b in zip(state, incoming)]
    print(*state, "total", sum(state))
```

```text
3 4 total 7
3 4 total 7
3 5 total 8
```

<!-- slide -->

```javascript
let state = [3, 0];
for (const incoming of [[0, 4], [0, 4], [2, 5]]) {
  state = state.map((v, i) => Math.max(v, incoming[i]));
  console.log(...state, "total", state[0] + state[1]);
}
```

```text
3 4 total 7
3 4 total 7
3 5 total 8
```

````

> [!pitfall] A Bloom filter can report a false positive. Confirm a suspected duplicate against exact records before suppressing an important write.

## Practice

Can this component-wise maximum represent an unlike?

<details><summary>Reveal the answer</summary>

No. A decrease can disappear in a later merge. Model additions and removals separately or keep per-user membership with a clear concurrent add/remove rule.

</details>

## Project

Change the arrival order and replay every snapshot. Confirm the same final vector. Then derive the smallest read quorum that intersects every write of three replicas out of five.

## Interview questions

> [!interview] Would you merge two seat sales with the same approach?
> No. Adding the counts would reveal overselling after the fact. Use a single authority for a seat or preallocate disjoint inventory rights before accepting disconnected sales.

## Quiz

- [Multi-Leader & Leaderless Replication: Conflicts, CRDTs & Quorums](/practice/quiz/db-multi-leader-leaderless-replication/)
- [Quorums Explained: W + R Exceeds N, Sloppy Quorums & Hinted Handoff Quiz](/practice/quiz/ds-quorums-explained/)

## Glossary and cheat sheet

- **Multi-leader** — Several sites accept local updates.
- **Conflict** — Concurrent writes need a decision tied to the data type.
- **Quorum** — Count acknowledgements within a defined replica set.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Bloom Filter | Intermediate | [Solve it now](/practice/code/bloom-filter/) |
| Compare Vector Clocks | Intermediate | [Solve it now](/practice/code/vector-clock-compare/) |
| Consistent Hashing with Virtual Nodes and Preference Lists | Advanced | [Solve it now](/practice/code/consistent-hash-replication/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 21: Multi-Leader & Leaderless Replication — Conflicts, CRDTs & Quorums](../../../system-design/04-databases/21-multi-leader-leaderless-replication/README.md).

## Next

Previous: [Case Study: Typeahead](../08-case-study-typeahead/README.md) · Next: [Case Study: Messaging](../10-case-study-messaging/README.md) · Track overview: [Track: High-Level Design](../README.md)
