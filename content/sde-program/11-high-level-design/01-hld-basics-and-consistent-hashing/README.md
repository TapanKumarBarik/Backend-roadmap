# HLD Basics and Consistent Hashing

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 129 of 182 · Day 146** · Prerequisites: [High-Level Design: The Basics](../../01-introduction/02-high-level-design-the-basics/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/11-high-level-design/01-hld-basics-and-consistent-hashing.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Scale out.** Add stateless application workers behind a load balancer.
> 2. **Shard.** Choose one owner for each key range.
> 3. **Ring.** Find the first token clockwise from the key, wrapping at the end.
> 4. **Watch for this.** Even ownership of the keyspace cannot prevent one popular key from overwhelming its owner.
> 5. **Try it.** The numbers are already positions on the ring. Move clockwise to the first token at or after the key.

## Roadmap

An online shop can handle orders, but every product page now waits on the same overloaded database. You add a fourth cache server. Seconds later the database gets even busier. Which keys did your routing change move?

After this lecture you will be able to do four things.

- Locate a saturated component.
- Choose a shard key.
- Trace ring wraparound.
- Plan a range move.

> [!key] A consistent hash ring moves the interval between a joining node and its predecessor. Stable routing lets unchanged ranges keep their cached data.

## Full lessons and diagrams

- [Lesson 05: Consistent Hashing Explained — Hash Ring, Virtual Nodes, Rendezvous](../../../system-design/06-load-balancing/05-consistent-hashing-explained/README.md)
- [Lesson 22: Database Sharding Fundamentals — Choosing a Shard Key & Pitfalls](../../../system-design/04-databases/22-database-sharding-fundamentals/README.md)
- [Lesson 07: Horizontal Scaling](../../../system-design/01-core-fundamentals/07-horizontal-scaling/README.md)

## Add capacity without emptying the cache

Start with one web worker and one database. Measure which resource saturates. A larger machine may buy time. Replicating a stateless worker spreads request processing. Partitioning stored data adds a different responsibility. Every worker must reach the same owner for a given key. On a ring of positions 0 through 99, place servers at 10, 30 and 80. Then add 50.

![The green arc moves from token 80 to the new token at 50.](images/case.svg)

*The green arc moves from token 80 to the new token at 50.*

### By hand

| Key | Before | After |
| --- | --- | --- |
| 5 | 10 | 10 |
| 31 | 80 | 50 |
| 50 | 80 | 50 |
| 60 | 80 | 80 |
| 99 | 10 | 10 |

Which positions moved and why does 99 still belong to 10?

<details><summary>Check your reasoning</summary>

Only positions 31 through 50 change owner. Every token smaller than 99 has already been passed, so the search wraps to 10 in both layouts.

</details>

### How it works

With modulo routing the divisor changes when the server count changes. A ring keeps existing positions stable. The new owner takes the open-left, closed-right interval after its predecessor. The example scans sorted tokens for clarity. A binary search finds the successor in logarithmic time. Give each physical machine many well-spaced virtual tokens to spread responsibility more evenly.

### Run the example

The numbers are already positions on the ring. Move clockwise to the first token at or after the key.

````carousel

```python
def owner(tokens, key):
    return next((p for p in tokens if p >= key), tokens[0])

for key in [5, 31, 50, 60, 99]:
    print(key, owner([10, 30, 80], key), owner([10, 30, 50, 80], key))
```

```text
5 10 10
31 80 50
50 80 50
60 80 80
99 10 10
```

<!-- slide -->

```javascript
function owner(tokens, key) {
  return tokens.find(p => p >= key) ?? tokens[0];
}

for (const key of [5, 31, 50, 60, 99]) {
  console.log(key, owner([10, 30, 80], key), owner([10, 30, 50, 80], key));
}
```

```text
5 10 10
31 80 50
50 80 50
60 80 80
99 10 10
```

````

> [!pitfall] Even ownership of the keyspace cannot prevent one popular key from overwhelming its owner.

## Practice

What if the server at 30 leaves the expanded ring?

<details><summary>Reveal the answer</summary>

Keys 11 through 30 move to 50. Keys 31 through 50 already belong there. Warm the expanded range before switching a busy client fleet.

</details>

## Project

Draw the request path from browser through load balancer, application, cache and database. Route all 100 integer positions before and after the join. Verify that exactly 20 move.

## Interview questions

> [!interview] How do you migrate durable data during a ring update?
> Version the routing map, copy the moving range, catch up writes and verify the destination before switching ownership. Fence old writers and retain a recovery path until readers converge.

## Quiz

- [Consistent Hashing Explained](/practice/quiz/lb-consistent-hashing/)
- [Database Sharding Fundamentals: Choosing a Shard Key & Pitfalls](/practice/quiz/db-database-sharding-fundamentals/)

## Glossary and cheat sheet

- **Scale out** — Add stateless application workers behind a load balancer.
- **Shard** — Choose one owner for each key range.
- **Ring** — Find the first token clockwise from the key, wrapping at the end.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Consistent Hash Ring | Advanced | [Solve it now](/practice/code/consistent-hash-ring/) |
| Consistent Hashing with Virtual Nodes and Preference Lists | Advanced | [Solve it now](/practice/code/consistent-hash-replication/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 05: Consistent Hashing Explained — Hash Ring, Virtual Nodes, Rendezvous](../../../system-design/06-load-balancing/05-consistent-hashing-explained/README.md).

## Next

Next: [Caching 1](../02-caching-1/README.md) · Track overview: [Track: High-Level Design](../README.md)
