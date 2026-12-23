# Caching 3

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 132 of 182 · Day 149** · Prerequisites: [Caching 2](../03-caching-2/README.md).

> **Shared workbook** [Scaling, caching and data choices · PDF](/notes/sde-program/11-high-level-design/01-hld-basics-and-consistent-hashing.pdf) · See case 04, “A thousand misses for one score”.

> [!sixty]
> 1. **Stampede.** Overlapping misses can duplicate the same expensive read.
> 2. **Coalescing.** Let callers for one key share a running load.
> 3. **Jitter.** Spread expiry times across different entries.
> 4. **Watch for this.** Randomizing lifetimes spreads a wave across many keys. It does little for a single celebrity key expiring once.
> 5. **Try it.** Each load lasts five milliseconds. Count simultaneous fills per key, assuming zero cache lifetime after completion.

## Roadmap

A live scoreboard expires just before a goal. A thousand clients request the same score while the first refresh is running. The cache will soon be warm again. Can the database survive the first few milliseconds?

After this lecture you will be able to do four things.

- Count concurrent fills.
- Share in-flight work.
- Handle failed loaders.
- Bound cross-worker traffic.

> [!key] Coalesce concurrent misses per key to protect storage from a stampede. Count independent workers when estimating the remaining load.

## Full lessons and diagrams

- [Lesson 10: Cache Stampede & Thundering Herd — Single-Flight, Locks, SWR](../../../system-design/07-caching/10-cache-stampede-thundering-herd/README.md)
- [Lesson 16: Distributed Caching — Sharding, Consistent Hashing & Scaling to 30 Nodes](../../../system-design/07-caching/16-distributed-caching/README.md)
- [Lesson 12: Hot Keys in Redis — Celebrity Problem, L1 Cache & Key Replication](../../../system-design/07-caching/12-hot-keys-in-redis/README.md)

## A thousand misses for one score

Put a small map of in-flight loads next to the cache. The first miss for a key registers a future and starts the read. The next miss joins that future. A request for a different score should proceed independently. In the trace each read lasts five milliseconds and the result is discarded immediately so we can isolate overlapping work.

![Three overlapping reads of A share one load in this worker.](images/case.svg)

*Three overlapping reads of A share one load in this worker.*

### By hand

| Arrival | Key | Action |
| --- | --- | --- |
| 0 ms | A | Start |
| 1 ms | A | Join |
| 2 ms | B | Start |
| 3 ms | A | Join |
| 5 ms | A | Start |

Why does the request at 5 ms launch a new load?

<details><summary>Check your reasoning</summary>

The original load occupies the half-open interval from 0 to 5 ms. At 5 it has finished. A real cache could serve a saved result then, but this experiment isolates in-flight reuse.

</details>

### How it works

Register a loader atomically per key. Publish success or failure to all current waiters and remove the matching in-flight entry on completion. Across 20 independent processes the same key can still start 20 loads. A shared lease can reduce that burst if the extra coordination cost is justified.

### Run the example

Each load lasts five milliseconds. Count simultaneous fills per key, assuming zero cache lifetime after completion.

````carousel

```python
busy_until = {}
loads = 0
for t, key in [(0, "A"), (1, "A"), (2, "B"), (3, "A"), (5, "A")]:
    if t >= busy_until.get(key, 0):
        busy_until[key] = t + 5
        loads += 1
        print(key, "start")
    else:
        print(key, "join")
print("loads", loads)
```

```text
A start
A join
B start
A join
A start
loads 3
```

<!-- slide -->

```javascript
const busyUntil = new Map();
let loads = 0;
for (const [t, key] of [[0, "A"], [1, "A"], [2, "B"], [3, "A"], [5, "A"]]) {
  if (t >= (busyUntil.get(key) ?? 0)) {
    busyUntil.set(key, t + 5);
    loads++;
    console.log(key, "start");
  } else console.log(key, "join");
}
console.log("loads", loads);
```

```text
A start
A join
B start
A join
A start
loads 3
```

````

> [!pitfall] Randomizing lifetimes spreads a wave across many keys. It does little for a single celebrity key expiring once.

## Practice

What happens if the loader fails and leaves its future in the map?

<details><summary>Reveal the answer</summary>

Every subsequent caller could receive the old failure or wait indefinitely. Complete the future, clear its entry safely and bound retries with backoff.

</details>

## Project

Add a ten-millisecond result lifetime after each successful load. Predict the new load count for the same trace. Inject a failure on B and confirm that A still completes.

## Interview questions

> [!interview] Would you serve stale data during refresh?
> For a score with an explicit freshness window, serve the last value with its timestamp until the bound expires. For admission inventory, recheck availability before promising a place.

## Quiz

- [Cache Stampede & Thundering Herd](/practice/quiz/cache-stampede-thundering-herd/)
- [Distributed Caching](/practice/quiz/cache-distributed-caching/)

## Glossary and cheat sheet

- **Stampede** — Overlapping misses can duplicate the same expensive read.
- **Coalescing** — Let callers for one key share a running load.
- **Jitter** — Spread expiry times across different entries.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| SingleFlight Request Coalescer | Intermediate | [Solve it now](/practice/code/singleflight-request-coalescer/) |
| LRU Cache Bounded by Total Weight | Advanced | [Solve it now](/practice/code/weighted-lru-cache/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 10: Cache Stampede & Thundering Herd — Single-Flight, Locks, SWR](../../../system-design/07-caching/10-cache-stampede-thundering-herd/README.md).

## Next

Previous: [Caching 2](../03-caching-2/README.md) · Next: [CAP Theorem and Master-Slave Replication](../05-cap-theorem-and-master-slave-replication/README.md) · Track overview: [Track: High-Level Design](../README.md)
