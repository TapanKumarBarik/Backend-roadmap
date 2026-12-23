# Caching 1

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 130 of 182 · Day 147** · Prerequisites: [HLD Basics and Consistent Hashing](../01-hld-basics-and-consistent-hashing/README.md).

> **Shared workbook** [Scaling, caching and data choices · PDF](/notes/sde-program/11-high-level-design/01-hld-basics-and-consistent-hashing.pdf) · See case 02, “A free item keeps hitting the database”.

> [!sixty]
> 1. **Placement.** Put shared public content near readers and personalized data behind an appropriate key.
> 2. **Cache-aside.** The application fetches from storage on a miss and fills the cache.
> 3. **Write-through.** The write path updates the cache and backing store before reporting success.
> 4. **Watch for this.** A short lifetime limits some stale reads. It cannot separate two customers whose personalized results share the same key.
> 5. **Try it.** Follow five product reads. A cached price of zero is a valid hit.

## Roadmap

A cafe menu serves tea for 40 cents and water for zero. Customers request water repeatedly. The first lookup should populate the cache, but the database still sees every request. What did the application mistake for a miss?

After this lecture you will be able to do four things.

- Choose a cache layer.
- Identify hidden key dimensions.
- Count storage reads.
- Compare read and write paths.

> [!key] A cache lookup needs a precise key, an explicit test for absence and a freshness rule. A price of zero is a valid cache hit.

## Full lessons and diagrams

- [Lesson 01: Why Cache and Where — Hit Ratio, Cache Layers & What Not to Cache](../../../system-design/07-caching/01-why-cache-and-where/README.md)
- [Lesson 02: Cache-Aside (Lazy Loading) — Reads, Writes & Why Delete on Write](../../../system-design/07-caching/02-cache-aside/README.md)
- [Lesson 03: Read-Through vs Write-Through Caching (vs Cache-Aside, DAX)](../../../system-design/07-caching/03-read-through-vs-write-through-caching/README.md)

## A free item keeps hitting the database

Decide what can be reused. A public menu image can sit at the edge. A store-specific price needs the store, item and currency in its key. A private discount needs the appropriate customer scope. Start with one cafe and one currency. On every request, check whether the key exists independently of the stored price.

![A zero price can be served directly from the cache.](images/case.svg)

*A zero price can be served directly from the cache.*

### By hand

| Read | Price | Result |
| --- | --- | --- |
| Tea | 40 | Miss |
| Tea | 40 | Hit |
| Water | 0 | Miss |
| Water | 0 | Hit |
| Tea | 40 | Hit |

What fraction of reads reach storage?

<details><summary>Check your reasoning</summary>

Two of five, or 40%. Testing the price as a Boolean would send both water reads to storage and raise the fraction to 60%.

</details>

### How it works

A cache-aside reader checks the cache, loads the backing store on a miss and stores the result with an expiry. Write-through changes where update cost is paid. Define what happens if storage succeeds but the cache update fails. In a price-sensitive path, bypass or invalidate the uncertain entry and ensure that a retry cannot apply the sale twice.

### Run the example

Follow five product reads. A cached price of zero is a valid hit.

````carousel

```python
db = {"tea": 40, "water": 0}
cache = {}
loads = 0
for item in ["tea", "tea", "water", "water", "tea"]:
    if item not in cache:
        cache[item] = db[item]
        loads += 1
    print(item, cache[item])
print("loads", loads)
```

```text
tea 40
tea 40
water 0
water 0
tea 40
loads 2
```

<!-- slide -->

```javascript
const db = {tea: 40, water: 0};
const cache = new Map();
let loads = 0;
for (const item of ["tea", "tea", "water", "water", "tea"]) {
  if (!cache.has(item)) {
    cache.set(item, db[item]);
    loads++;
  }
  console.log(item, cache.get(item));
}
console.log("loads", loads);
```

```text
tea 40
tea 40
water 0
water 0
tea 40
loads 2
```

````

> [!pitfall] A short lifetime limits some stale reads. It cannot separate two customers whose personalized results share the same key.

## Practice

At 2,000 requests per second and a 95% hit ratio, how many reads reach storage?

<details><summary>Reveal the answer</summary>

About 100 per second if each miss causes one load. A cold start could send all 2,000. Include the cold path in capacity tests.

</details>

## Project

Add a second cafe selling tea for 55 cents. Reproduce the collision with an item-only key. Fix it and count the first and second reads for each cafe.

## Interview questions

> [!interview] Where would you cache a checkout total?
> Cache reusable product data with bounded freshness. Recalculate the payable total from authoritative prices and customer entitlements at checkout. Keep the accepted amount on the order.

## Quiz

- [Why Cache and Where](/practice/quiz/cache-why-cache-and-where/)
- [Cache-Aside (Lazy Loading)](/practice/quiz/cache-aside/)

## Glossary and cheat sheet

- **Placement** — Put shared public content near readers and personalized data behind an appropriate key.
- **Cache-aside** — The application fetches from storage on a miss and fills the cache.
- **Write-through** — The write path updates the cache and backing store before reporting success.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| LRU Cache | Intermediate | [Solve it now](/practice/code/lru-cache/) |
| Fix the Cache Key Collision | Intermediate | [Solve it now](/practice/code/fix-cache-key-collision/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 01: Why Cache and Where — Hit Ratio, Cache Layers & What Not to Cache](../../../system-design/07-caching/01-why-cache-and-where/README.md).

## Next

Previous: [HLD Basics and Consistent Hashing](../01-hld-basics-and-consistent-hashing/README.md) · Next: [Caching 2](../03-caching-2/README.md) · Track overview: [Track: High-Level Design](../README.md)
