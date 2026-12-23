# Caching 2

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 131 of 182 · Day 148** · Prerequisites: [Caching 1](../02-caching-1/README.md).

> **Shared workbook** [Scaling, caching and data choices · PDF](/notes/sde-program/11-high-level-design/01-hld-basics-and-consistent-hashing.pdf) · See case 03, “A deleted entry comes back stale”.

> [!sixty]
> 1. **Eviction.** Free space under memory pressure.
> 2. **Expiration.** Stop reusing an entry after a time limit.
> 3. **Invalidation.** Retire a value because the source changed.
> 4. **Watch for this.** A cache can evict its version marker too. Keep the marker long enough to outlive every delayed fill or revalidate on the authoritative store.
> 5. **Try it.** A writer publishes an invalidation for version 8 before the old read completes. Model a retained version floor for one key.

## Roadmap

A menu update raises the price from 40 to 45. The writer removes the old cached price. A reader that started earlier finishes later and puts 40 back. Deletion worked, so where did the old value come from?

After this lecture you will be able to do four things.

- Predict eviction victims.
- Trace an invalidation race.
- Reject older revisions.
- Specify freshness.

> [!key] Eviction controls space. Invalidation controls freshness. A version check can reject an old fill that arrives after a newer change.

## Full lessons and diagrams

- [Lesson 06: LRU Cache Explained — O(1) Hash Map + Doubly Linked List](../../../system-design/07-caching/06-lru-cache-explained/README.md)
- [Lesson 07: LFU vs LRU vs FIFO Cache Eviction (and TinyLFU) Explained](../../../system-design/07-caching/07-lfu-vs-lru-vs-fifo-cache-eviction-explained/README.md)
- [Lesson 08: Cache Invalidation Strategies — TTL, Delete, CDC, Versioned Keys](../../../system-design/07-caching/08-cache-invalidation-strategies/README.md)

## A deleted entry comes back stale

A two-slot cache receives A, A, A, B, C. With no intervening reads, least recently used discards A. Least frequently used discards B. First in, first out discards A. Those policies decide what to keep. A separate decision controls whether a cached price is still safe to serve.

![The version marker survives removal of the cached price.](images/case.svg)

*The version marker survives removal of the cached price.*

### By hand

| Event | Version | Visible result |
| --- | --- | --- |
| Old read starts | 7 | Pending |
| Writer invalidates | 8 | Miss |
| Old fill arrives | 7 | Miss |
| Current fill arrives | 8 | 45 |

What information must survive deletion to reject the delayed fill?

<details><summary>Check your reasoning</summary>

Keep the minimum acceptable version, 8, separately from the cached value. Reject any older fill. A plain delete forgets which value was retired.

</details>

### How it works

Use a monotonically increasing revision per product. An invalidation raises a retained version floor and removes older data. A fill compares its revision with that floor and the newest accepted revision before installation. The comparison and write must be atomic. If the floor can be lost, use a durable version check or acknowledge a weaker freshness guarantee.

### Run the example

A writer publishes an invalidation for version 8 before the old read completes. Model a retained version floor for one key.

````carousel

```python
floor = 8
value = None
for version, price in [(7, 40), (8, 45), (7, 40)]:
    if version >= floor:
        floor = version
        value = price
    print(version, value if value is not None else "miss")
```

```text
7 miss
8 45
7 45
```

<!-- slide -->

```javascript
let floor = 8;
let value;
for (const [version, price] of [[7, 40], [8, 45], [7, 40]]) {
  if (version >= floor) {
    floor = version;
    value = price;
  }
  console.log(version, value ?? "miss");
}
```

```text
7 miss
8 45
7 45
```

````

> [!pitfall] A cache can evict its version marker too. Keep the marker long enough to outlive every delayed fill or revalidate on the authoritative store.

## Practice

Can revision 8 arrive before revision 7?

<details><summary>Reveal the answer</summary>

Yes. Keep the maximum revision when processing both notifications and fills. Test the sequence 8, 7, 8 and ensure the price never regresses.

</details>

## Project

Simulate a two-slot cache with A, B, A, C. Compare LRU and FIFO victims. Add an invalidation for the surviving key and replay a delayed read.

## Interview questions

> [!interview] When is a simple expiry enough?
> A public popularity chart may tolerate a stated delay. A revoked entitlement may require an authoritative check. Ask which consequence follows from serving one old answer.

## Quiz

- [LRU Cache Explained](/practice/quiz/cache-lru-explained/)
- [LFU vs LRU vs FIFO Cache Eviction](/practice/quiz/cache-lfu-vs-lru-vs-fifo/)

## Glossary and cheat sheet

- **Eviction** — Free space under memory pressure.
- **Expiration** — Stop reusing an entry after a time limit.
- **Invalidation** — Retire a value because the source changed.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| LFU Cache | Advanced | [Solve it now](/practice/code/lfu-cache/) |
| Fix the Stale Cache | Intermediate | [Solve it now](/practice/code/fix-stale-cache/) |
| TTL Cache | Intermediate | [Solve it now](/practice/code/ttl-cache/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 06: LRU Cache Explained — O(1) Hash Map + Doubly Linked List](../../../system-design/07-caching/06-lru-cache-explained/README.md).

## Next

Previous: [Caching 1](../02-caching-1/README.md) · Next: [Caching 3](../04-caching-3/README.md) · Track overview: [Track: High-Level Design](../README.md)
