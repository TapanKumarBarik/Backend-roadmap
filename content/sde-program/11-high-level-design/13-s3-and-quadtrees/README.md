# S3 and Quadtrees (Nearest Neighbours)

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 141 of 182 · Day 161** · Prerequisites: [Case Study: Elasticsearch](../12-case-study-elasticsearch/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/11-high-level-design/13-s3-and-quadtrees.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Object key.** Use a bucket and key to address the photo bytes.
> 2. **Quadtree.** Subdivide a busy rectangle into four smaller regions.
> 3. **Lower bound.** Skip a region only when its best possible distance cannot improve the result.
> 4. **Watch for this.** An object key prefix organizes names. It cannot answer a nearest-neighbour query without a spatial search strategy.
> 5. **Try it.** A query at (49, 20) lies one unit west of the split. Visit another leaf if the squared distance to its box permits a closer result.

## Roadmap

A map app stores photos in an S3 bucket. A user at coordinate (49, 20) wants the closest photo. The current tile has one at (32, 20). The next tile starts at x = 50. Is the local photo necessarily nearest?

After this lecture you will be able to do four things.

- Separate bytes from metadata.
- Choose spatial leaves.
- Bound distances.
- Check cross-boundary results.

> [!key] Keep photo bytes in object storage and coordinates in a spatial index. A box-distance bound tells a nearest-neighbour search when to cross a tile edge.

## Full lessons and diagrams

- [Object Storage Fundamentals: Buckets, Keys and Eleven Nines (S3, Blob)](../../../system-design/15-storage/01-object-storage-fundamentals/README.md)
- [Geospatial Indexing: Geohash, Quadtree, S2 & H3](../../../system-design/17-realtime-and-data/11-geospatial-indexing/README.md)
- [Blob Storage Patterns: Hot, Cool & Archive Tiers, Versioning, WORM](../../../system-design/15-storage/03-blob-storage-patterns/README.md)

## The nearest photo sits across a tile boundary

Keep image bytes in object storage. Maintain a spatial index containing coordinates and object keys. Search the index first and fetch only the chosen object. In this flat map the horizontal split is at y = 50 and the vertical split at x = 50. Both candidate photos are in the lower half.

![The nearest photo is in the next leaf across the vertical split.](images/case.svg)

*The nearest photo is in the next leaf across the vertical split.*

### By hand

| Candidate | X gap | Distance² |
| --- | --- | --- |
| West photo at 32 | 17 | 289 |
| East box boundary | 1 | 1 |
| East photo at 51 | 2 | 4 |

May the search prune the east box after visiting the western photo?

<details><summary>Check your reasoning</summary>

No. The minimum possible squared distance to that box is 1, below 289. Visiting it discovers a photo only two units away.

</details>

### How it works

For each axis the gap to a box is zero inside its interval, otherwise the distance to the nearer edge. Add squared gaps. Explore boxes in increasing lower-bound order. Keep the best distance found and prune boxes strictly farther away. The code uses only horizontal gaps because the query lies within both vertical intervals. Real latitude and longitude require an appropriate geographic distance model.

### Run the example

A query at (49, 20) lies one unit west of the split. Visit another leaf if the squared distance to its box permits a closer result.

````carousel

```python
qx, qy = 49, 20
best = float("inf")
for left, right, x, y in [(0, 50, 32, 20), (50, 100, 51, 20)]:
    gap = max(left - qx, 0, qx - right)
    if gap * gap <= best:
        dist = (x - qx) ** 2 + (y - qy) ** 2
        best = min(best, dist)
        print(x, best)
```

```text
32 289
51 4
```

<!-- slide -->

```javascript
const qx = 49, qy = 20;
let best = Infinity;
for (const [left, right, x, y] of [[0, 50, 32, 20], [50, 100, 51, 20]]) {
  const gap = Math.max(left - qx, 0, qx - right);
  if (gap * gap <= best) {
    const dist = (x - qx) ** 2 + (y - qy) ** 2;
    best = Math.min(best, dist);
    console.log(x, best);
  }
}
```

```text
32 289
51 4
```

````

> [!pitfall] An object key prefix organizes names. It cannot answer a nearest-neighbour query without a spatial search strategy.

## Practice

What if a photo upload succeeds but its index update fails?

<details><summary>Reveal the answer</summary>

Keep a pending metadata record or an event that can be retried. Reconcile missing index entries and abandoned objects. Avoid publishing pointers to incomplete uploads.

</details>

## Project

Add a northern candidate and compute both coordinate gaps. Test a query on the split itself. Compare the nearest result with a full scan over every point.

## Interview questions

> [!interview] How do you stop a quadtree splitting forever at identical coordinates?
> Set a maximum depth or minimum cell width, then allow a leaf to hold several entries. Use a stable ID to decide equal-distance results.

## Quiz

- [Object Storage Fundamentals: Buckets, Keys and Eleven Nines](/practice/quiz/stor-object-storage-fundamentals/)
- [Geospatial Indexing: Geohash, Quadtree, S2 & H3](/practice/quiz/rt-geospatial-indexing/)

## Glossary and cheat sheet

- **Object key** — Use a bucket and key to address the photo bytes.
- **Quadtree** — Subdivide a busy rectangle into four smaller regions.
- **Lower bound** — Skip a region only when its best possible distance cannot improve the result.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| B Closest Points to Origin | Intermediate | [Solve it now](/practice/code/b-closest-points-to-origin/) |
| Find if Two Rectangles Overlap | Beginner | [Solve it now](/practice/code/find-if-two-rectangles-overlap/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Object Storage Fundamentals: Buckets, Keys and Eleven Nines (S3, Blob)](../../../system-design/15-storage/01-object-storage-fundamentals/README.md).

[Amazon S3 buckets and object keys](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html)

## Next

Previous: [Case Study: Elasticsearch](../12-case-study-elasticsearch/README.md) · Next: [Case Study: Design Uber](../14-case-study-design-uber/README.md) · Track overview: [Track: High-Level Design](../README.md)
