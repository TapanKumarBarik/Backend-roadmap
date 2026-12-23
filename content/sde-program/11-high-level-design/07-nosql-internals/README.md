# NoSQL Internals

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 135 of 182 · Day 152 · Day 154** · Prerequisites: [SQL vs NoSQL](../06-sql-vs-nosql/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/11-high-level-design/07-nosql-internals.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Memtable.** Keep recent writes in a searchable memory structure.
> 2. **SSTable.** Flush sorted data into immutable files.
> 3. **Tombstone.** Record a deletion until older copies can no longer surface.
> 4. **Watch for this.** The first file encountered on disk need not contain the latest version. Real layouts compare sequence information across overlapping runs.
> 5. **Try it.** Read sorted runs from newest to oldest. A deletion marker is a decision to stop.

## Roadmap

A catalogue removes item A. A later storage cleanup discards the deletion marker while an older file still says A costs 7. The next lookup resurrects the product. How can a cleanup job change a read?

After this lecture you will be able to do four things.

- Trace an LSM read.
- Identify a tombstone.
- Reason about compaction.
- Separate routing from storage.

> [!key] An LSM tree records deletes as tombstones. Removing one before every relevant older version is covered can make deleted data visible again.

## Full lessons and diagrams

- [Lesson 06: LSM Trees & SSTables — Memtable, Compaction, Bloom Filters vs B-Trees](../../../system-design/04-databases/06-lsm-trees-sstables/README.md)
- [Lesson 16: Wide-Column Stores — Cassandra Table Design for a Chat App](../../../system-design/04-databases/16-wide-column-stores/README.md)
- [Lesson 23: Range vs Hash Partitioning — Scans, Hot Spots & Compound Keys](../../../system-design/04-databases/23-range-vs-hash-partitioning/README.md)

## A deleted key returns after compaction

In one common log-structured merge design, append to a recovery log and update an in-memory table. A flush writes a sorted run. A read may need several runs. For this trace every newer run contains strictly newer versions than the next one. Look up a key in recency order and stop at the first value or deletion.

![A deletion marker ends the search before the old value 7.](images/case.svg)

*A deletion marker ends the search before the old value 7.*

### By hand

| Run | A | B |
| --- | --- | --- |
| Newest | Deleted | Absent |
| Middle | Absent | 4 |
| Oldest | 7 | 2 |

What happens when only the newest and middle runs merge?

<details><summary>Check your reasoning</summary>

The merged run must keep A’s tombstone. Otherwise lookup falls through to the oldest run and returns 7. B remains 4.

</details>

### How it works

A partition key routes the request to a replica group. A replication policy determines which copies must acknowledge. The local storage engine then decides where to find versions on disk. Compaction rewrites sorted files to limit read amplification, using extra write bandwidth and temporary space. Dropping a tombstone requires considering snapshots and lagging replicas too.

### Run the example

Read sorted runs from newest to oldest. A deletion marker is a decision to stop.

````carousel

```python
runs = [{"A": None}, {"B": 4}, {"A": 7, "B": 2}]
for key in ["A", "B", "C"]:
    result = "absent"
    for run in runs:
        if key in run:
            result = "deleted" if run[key] is None else run[key]
            break
    print(key, result)
```

```text
A deleted
B 4
C absent
```

<!-- slide -->

```javascript
const runs = [{A: null}, {B: 4}, {A: 7, B: 2}];
for (const key of ["A", "B", "C"]) {
  let result = "absent";
  for (const run of runs) {
    if (key in run) {
      result = run[key] ?? "deleted";
      break;
    }
  }
  console.log(key, result);
}
```

```text
A deleted
B 4
C absent
```

````

> [!pitfall] The first file encountered on disk need not contain the latest version. Real layouts compare sequence information across overlapping runs.

## Practice

Why keep a Bloom filter for each file?

<details><summary>Reveal the answer</summary>

A definite negative lets the reader skip that file. A positive means the key might be present. The reader must still check the actual entry and its version.

</details>

## Project

Simulate a partial compaction of the three runs. Demonstrate the resurrection bug, preserve the marker and then merge all older versions under a no-snapshots assumption.

## Interview questions

> [!interview] How could a write-heavy store develop slow reads?
> If compaction falls behind, reads probe more runs. Check files consulted per read, compaction backlog and disk bandwidth before adding application workers.

## Quiz

- [LSM Trees & SSTables](/practice/quiz/db-lsm-trees-sstables/)
- [Wide-Column Stores: Cassandra Table Design](/practice/quiz/db-wide-column-stores/)

## Glossary and cheat sheet

- **Memtable** — Keep recent writes in a searchable memory structure.
- **SSTable** — Flush sorted data into immutable files.
- **Tombstone** — Record a deletion until older copies can no longer surface.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| LSM-Tree MemTable Flush and SSTable Compaction | Intermediate | [Solve it now](/practice/code/lsm-memtable-and-sstable/) |
| LSM-Tree SSTable Compaction and Merge | Advanced | [Solve it now](/practice/code/lsm-sstable-compaction/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 06: LSM Trees & SSTables — Memtable, Compaction, Bloom Filters vs B-Trees](../../../system-design/04-databases/06-lsm-trees-sstables/README.md).

## Next

Previous: [SQL vs NoSQL](../06-sql-vs-nosql/README.md) · Next: [Case Study: Typeahead](../08-case-study-typeahead/README.md) · Track overview: [Track: High-Level Design](../README.md)
