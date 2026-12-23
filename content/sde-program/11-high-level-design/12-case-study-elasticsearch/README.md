# Case Study: Elasticsearch

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 140 of 182 · Day 159** · Prerequisites: [ZooKeeper and Kafka](../11-zookeeper-and-kafka/README.md).

> **Shared workbook** [Storage, messaging and search · PDF](/notes/sde-program/11-high-level-design/07-nosql-internals.pdf) · See case 12, “A red hat outranks the right shoes”.

> [!sixty]
> 1. **Inverted index.** Map each term to the documents containing it.
> 2. **Shard.** Search a subset of the index independently.
> 3. **Coordinator.** Combine ranked candidates under a common ordering.
> 4. **Watch for this.** Requiring both words does not guarantee phrase order. A phrase query needs positions or another way to verify adjacency.
> 5. **Try it.** Find documents containing both words, then merge the best two hits per shard. Scores are supplied on one comparable scale.

## Roadmap

Someone searches for red shoe. The catalogue contains a heavily promoted red hat. If the service ranks before requiring both terms, the hat can use up one of the two visible slots. How should the query travel through the index?

After this lecture you will be able to do four things.

- Intersect posting lists.
- Apply a common ranking.
- Merge shard results.
- Diagnose search lag.

> [!key] Inverted indexes find candidates before ranking. Each shard can return a small ordered set for a coordinator to merge under a common scoring rule.

## Full lessons and diagrams

- [Inverted Indexes: Postings Lists, Positions & Segments Explained](../../../system-design/16-search/02-inverted-indexes/README.md)
- [Elasticsearch / OpenSearch Architecture: Shards, Replicas, Sizing](../../../system-design/16-search/03-elasticsearch-opensearch-architecture/README.md)
- [Search Scaling: Replicas, Routing & Caching to 10,000 QPS](../../../system-design/16-search/12-search-scaling/README.md)

## A red hat outranks the right shoes

Analyze text consistently at indexing and query time. In the worked example the analyzer splits lowercase text on spaces. For a Boolean AND, intersect posting lists before ranking. Within a shard a document ID is local, so use the pair of shard and local ID as the tie-break here.

![The coordinator returns the two hits with score 8.](images/case.svg)

*The coordinator returns the two hits with score 8.*

### By hand

| Shard and ID | Title | Score |
| --- | --- | --- |
| 0 and 0 | red shoe | 6 |
| 0 and 1 | red hat | 9 |
| 0 and 2 | red shoe | 8 |
| 1 and 1 | red shoe | 8 |

Which hits win, and why does the score of 9 disappear?

<details><summary>Check your reasoning</summary>

The hat is missing shoe. The two matching documents with score 8 win. Our tie-break puts shard 0, document 2 before shard 1, document 1.

</details>

### How it works

Each shard returns its best K matching documents. A document below K in its own shard already has K better candidates globally under the same total order. Merge candidates and fetch only the winning documents. Real relevance scores can depend on shard-local statistics. Use comparable scores for this argument. Elasticsearch refresh makes newly indexed records searchable, which can lag a successful write.

### Run the example

Find documents containing both words, then merge the best two hits per shard. Scores are supplied on one comparable scale.

````carousel

```python
shards = [["red shoe", "red hat", "red shoe"], ["blue shoe", "red shoe"]]
scores = [[6, 9, 8], [7, 8]]
hits = []
for s, docs in enumerate(shards):
    index = {}
    for i, doc in enumerate(docs):
        for word in doc.split():
            index.setdefault(word, set()).add(i)
    ids = index.get("red", set()) & index.get("shoe", set())
    hits += sorted([(-scores[s][i], s, i) for i in ids])[:2]
for neg, s, i in sorted(hits)[:2]:
    print(s, i, -neg)
```

```text
0 2 8
1 1 8
```

<!-- slide -->

```javascript
const shards = [["red shoe", "red hat", "red shoe"], ["blue shoe", "red shoe"]];
const scores = [[6, 9, 8], [7, 8]];
const hits = [];
const rank = (a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2];
shards.forEach((docs, s) => {
  const index = new Map();
  docs.forEach((doc, i) => {
    for (const word of doc.split(" ")) {
      if (!index.has(word)) index.set(word, new Set());
      index.get(word).add(i);
    }
  });
  const ids = [...(index.get("red") ?? [])].filter(i => index.get("shoe")?.has(i));
  hits.push(...ids.map(i => [scores[s][i], s, i]).sort(rank).slice(0, 2));
});
for (const [score, s, i] of hits.sort(rank).slice(0, 2)) console.log(s, i, score);
```

```text
0 2 8
1 1 8
```

````

> [!pitfall] Requiring both words does not guarantee phrase order. A phrase query needs positions or another way to verify adjacency.

## Practice

How many candidates reach the coordinator for ten shards and K equal to five?

<details><summary>Reveal the answer</summary>

At most 50 before the final merge, assuming one response per shard and no extra pagination window. Large offsets can increase this work dramatically.

</details>

## Project

Add a third shard with two equal scores and a missing term. Implement a deterministic merge, then remove one shard and decide whether to return partial results or fail.

## Interview questions

> [!interview] A merchant saved a product and cannot find it yet. Which clocks do you inspect?
> Compare the source commit time, indexing pipeline progress and the search refresh boundary. Check query analysis and filters before blaming refresh lag.

## Quiz

- [Inverted Indexes: Postings Lists, Positions & Segments Explained](/practice/quiz/srch-inverted-indexes/)
- [Elasticsearch / OpenSearch Architecture: Shards, Replicas, Sizing](/practice/quiz/srch-elasticsearch-opensearch-architecture/)

## Glossary and cheat sheet

- **Inverted index** — Map each term to the documents containing it.
- **Shard** — Search a subset of the index independently.
- **Coordinator** — Combine ranked candidates under a common ordering.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Common Elements | Beginner | [Solve it now](/practice/code/common-elements/) |
| Merge Sorted Log Streams | Intermediate | [Solve it now](/practice/code/merge-sorted-log-streams/) |
| Top K Frequent Elements | Intermediate | [Solve it now](/practice/code/top-k-frequent-elements/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Inverted Indexes: Postings Lists, Positions & Segments Explained](../../../system-design/16-search/02-inverted-indexes/README.md).

[Elasticsearch refresh and search visibility](https://www.elastic.co/guide/en/elasticsearch/reference/current/near-real-time.html)

## Next

Previous: [ZooKeeper and Kafka](../11-zookeeper-and-kafka/README.md) · Next: [S3 and Quadtrees (Nearest Neighbours)](../13-s3-and-quadtrees/README.md) · Track overview: [Track: High-Level Design](../README.md)
