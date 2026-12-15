# Lesson 15: Document Databases Explained — Embed vs Reference & MongoDB Limits

<!-- hero: hld -->
**Track 04: Databases · Lesson 15 of 33** · Prerequisites: [Lesson 13: NoSQL Explained](../13-nosql-explained/README.md), [Lesson 14: Key-Value Stores](../14-key-value-stores-explained/README.md)

> [!sixty]
> 1. **Documents model variable-shape entities naturally.** Each record is self-describing JSON/BSON, avoiding 100-column sparse tables or EAV anti-patterns for heterogeneous catalogs.
> 2. **Apply the 3-question Embed vs. Reference test.** Embed only if the child data is **read together**, **owned by the parent**, and **bounded in size**; otherwise reference by ID.
> 3. **Respect hard document size ceilings.** MongoDB caps documents at **16 MB** and Cosmos DB at **2 MB**—unbounded embedded arrays (comments, logs, followers) will eventually crash writes.
> 4. **Unindexed queries cause full collection scans.** Index filter and sort fields (including nested paths), and watch multikey index write amplification on large arrays.
> 5. **"Schemaless" means schema-in-app.** Enforce `$jsonSchema` validation and versioned document shapes—or use PostgreSQL `JSONB` when you need flexible attributes alongside relational joins and ACID orders.

> [!TIP]
> **Free PDF Notes:** [Download SD-E-015.pdf](/notes/system-design/SD-E-015.pdf) · [Phase 2, Databases (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf)

## Roadmap

Designed for backend engineers modeling catalogs, blogs, and profiles in MongoDB/Cosmos DB who must choose embed vs reference before hitting 16 MB / 2 MB ceilings.

After this lecture you will be able to:
- Decide when to embed, reference, or use the hybrid preview pattern (embed latest $N$, reference full history).
- Spot unbounded array growth before it hits MongoDB's 16 MB or Cosmos DB's 2 MB document limit.
- Design secondary and multikey indexes on nested document fields without triggering collection scans.
- Compare MongoDB against PostgreSQL `JSONB` for mixed relational + flexible-attribute workloads.
- Enforce schema validation (`$jsonSchema`) and keep writes within single-document atomic boundaries.

> [!key]
> A document database stores each entity as one JSON-like document with its own shape—embed data that is read together, owned, and bounded; reference data that is shared, large, unbounded, or changes independently; keep documents well under the size limit.

> [!TIP]
> **The Golden Rule of Document Modeling:** Ask three questions—**read together? owned by parent? bounded size?** Yes to all three → **embed**. Any no → **reference by ID**. Prefer single-document atomic writes; treat multi-document transactions as exceptions. Remember MongoDB **16 MB** / Cosmos DB **2 MB** hard caps.

---

## Words You'll Meet Today

| Word | In Plain Words | Role |
| :--- | :--- | :--- |
| **Document** | JSON-like record with its own shape. | One product, one order. |
| **Collection** | Group of documents (~table). | `products`, `reviews`. |
| **BSON** | MongoDB binary JSON + richer types. | Dates, int64, etc. |
| **Embed** | Nest related data inside the parent. | Variants, order lines. |
| **Reference** | Store related ID; second query. | Reviews, customers. |
| **Multikey index** | Index every array element. | Filter by `tags`. |
| **Aggregation pipeline** | Staged `$match/$group/$sort`. | Avg rating by category. |
| **JSONB** | Postgres binary JSON column. | Middle ground with SQL. |

---

## Visual Mental Models & Architecture

### Products That Don’t Share a Shape

Shoes have sizes/colors; laptops have CPU/RAM; sofas have fabric. One relational table means ~100 sparse columns or an awkward EAV attributes table. Documents carry only the fields they need.

```mermaid
flowchart TD
    subgraph Rel["Relational pain"]
      T["Wide nullable table / EAV"]
    end
    subgraph Doc["Document fit"]
      direction LR
      D1["shoe doc"]
      D2["laptop doc"]
      D3["sofa doc"]
    end
    Rel --> Doc
```

*Figure 1. Variable shape is a natural document fit.*

### Embed vs Reference

```mermaid
flowchart TD
    Q{"Read together AND owned AND bounded?"}
    Q -->|Yes| E["EMBED inside parent"]
    Q -->|No| R["REFERENCE by ID"]
```

*Figure 2. Three yeses → embed; any no → reference.*

---

## Core Definition & Taxonomic Comparison

**What it is:** Collections of self-describing documents with secondary indexes and aggregations. **What it isn't:** Schemaless chaos (schema lives in the app), free unbounded arrays, or a free substitute for multi-row ACID ledgers.

| Pattern | When | Example |
| :--- | :--- | :--- |
| Embed | Together, owned, bounded | Order line items (≤100) |
| Reference | Shared / unbounded / independent | Reviews, customer master |
| Hybrid | Preview + full set | Embed latest 5 reviews + count; rest referenced |
| Postgres JSONB | Need joins + flexible attrs | Catalog attrs + orders/payments |

> [!model]
> **The Hybrid Preview Pattern:** When a page needs a parent plus its most recent children (e.g., a blog post + its latest 5 comments + `comment_count`), embed only the bounded preview on the parent and store the full unbounded set in a separate `comments` collection indexed by `(post_id, created_at)`.

> [!pitfall]
> **Embedding Shared or Unbounded Data:** Embedding a user's `display_name` inside 2 million comments turns a simple profile rename into 2 million document rewrites; embedding unbounded arrays bloats document size, slows every update, and triggers write amplification on multikey indexes.

---

## Component Breakdown & Anatomy

| Piece | Role | Failure |
| :--- | :--- | :--- |
| Document shape | App schema | Drift without validation |
| Indexes | Filter/sort | Collection scan |
| Embed arrays | One-read pages | Size cap / rewrite cost |
| `$lookup` / app join | References | N+1 or slow join |
| Multi-doc txn | Rare cross-doc | Slow especially cross-shard |

### The Observability Gap

| Point | Sees | Hides |
| :--- | :--- | :--- |
| Query ms | Latency | Working set document size |
| `docsExamined` | Collscans | Missing index |
| Update time growth | Slow writes | Document bloat |
| Txn abort rate | Conflicts | Wrong model (should be one doc) |

---

## Mathematical Model: Size Caps & Embed Limits

MongoDB max document $= 16\ \text{MB}$. Cosmos item $= 2\ \text{MB}$.

If each review ≈ 1 KB:

$$N_{\max}^{\text{Cosmos}} \approx \frac{2\times10^6}{10^3} = 2{,}000,\quad N_{\max}^{\text{Mongo}} \approx 16{,}000$$

50,000 reviews × 1 KB = 50 MB → **3× MongoDB’s cap**—must reference.

Order lines: 100 × 300 B = 30 KB → safe embed.

---

## Metrics, Percentiles & Distributions

| Metric | Healthy | Smell |
| :--- | :--- | :--- |
| p50 product read | few ms | — |
| p99 as docs grow | stable | climbs with MB-sized docs |
| `docsExamined/n` | ~1 with index | ≫1 collscan |
| Avg doc size | << limit | approaching 16/2 MB |

**Average lie:** Mean update 5 ms while 1% of bloated product docs take 200 ms rewrites.

---

## Compounding Effects & System Scale

Embedded display names in 2M comments: one rename → 2M updates.

$$Cost_{rename} = N_{comments}$$

Reference `user_id` instead (or accept stale names + async backfill).

| Fan-out updates | Feels like |
| ---: | :--- |
| 1 | Fine |
| 10³ | Batch job |
| 10⁶+ | Outage risk |

---

## Numbers Every Backend Engineer Must Know

| Limit | Value |
| :--- | :--- |
| MongoDB doc | 16 MB |
| Cosmos DB item | 2 MB |
| Prefer single-doc atomicity | Always when possible |
| Multikey index | One entry per array element |
| JSONB + GIN | Strong Postgres alternative |

---

## Protocol & Deep Dive: Catalog Shape

```mermaid
flowchart TB
    P["products: name, attrs, variants[] embedded"]
    R["reviews: product_id ref + rating"]
    P -->|"page load"| Read1["1 find product"]
    R -->|"indexed query"| Read2["latest reviews"]
```

*Figure 3. Product page = one product read + indexed reviews query.*

```javascript
db.products.createIndex({ category: 1, "attributes.color": 1 })
db.products.find({ category: "shoes", "attributes.color": "red" })
```

---

## Hierarchical Budgets & Capacity Sizing

| Operation | Budget | Design |
| :--- | :--- | :--- |
| Product page | `≤50 ms` | Embed variants; ref reviews |
| Add review | `≤30 ms` | Insert review doc + `$inc` count |
| Rename user | Avoid sync fan-out | Reference, don’t embed name everywhere |

---

## Top Engineering Mitigation Techniques

1. Embed/reference checklist (3 questions).
2. Index every filter/sort field (incl. nested).
3. Cap arrays; paginate referenced children.
4. `$jsonSchema` / versioned shapes.
5. Prefer single-document updates.
6. Consider Postgres JSONB when orders/payments join the catalog.

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** SEV-1 · Popular SKU hit MongoDB 16 MB after embedding all reviews; product page 500s; writes failing.

**What Happened:** `reviews: []` grew unbounded (~1 KB × 17k).

```mermaid
sequenceDiagram
    participant App
    participant M as "MongoDB"
    App->>M: "$push review"
    M-->>App: "BSONObjectTooLarge"
```

**Fix:** Move reviews to collection; embed only latest 5 + `reviewCount`; backfill; alert on doc size > 1 MB.

---

## Multi-Language Production Code Tabs

````carousel
```go
// Go: insert review as reference + increment count on product
func AddReview(ctx context.Context, products, reviews *mongo.Collection, productID, text string, rating int) error {
    _, err := reviews.InsertOne(ctx, bson.M{
        "product_id": productID, "rating": rating, "text": text, "created": time.Now(),
    })
    if err != nil {
        return err
    }
    _, err = products.UpdateByID(ctx, productID, bson.M{"$inc": bson.M{"reviewCount": 1}})
    return err
}
```

<!-- slide -->

```ts
// TypeScript: embed vs reference decision helper
export function shouldEmbed(opts: { readTogether: boolean; owned: boolean; bounded: boolean }) {
  return opts.readTogether && opts.owned && opts.bounded;
}
```

<!-- slide -->

```python
# Python: aggregation average rating (category denormalized onto review)
pipeline = [
    {"$match": {"created": {"$gte": datetime(2026, 1, 1)}}},
    {"$group": {"_id": "$category", "avgRating": {"$avg": "$rating"}}},
    {"$sort": {"avgRating": -1}},
]
list(db.reviews.aggregate(pipeline))
```

<!-- slide -->

```csharp
// C#: MongoDB update with array filter on embedded variant stock
var filter = Builders<Product>.Filter.Eq(p => p.Id, id)
    & Builders<Product>.Filter.ElemMatch(p => p.Variants, v => v.Sku == sku);
var update = Builders<Product>.Update.Inc("variants.$.stock", -1);
await products.UpdateOneAsync(filter, update);
```
````

---

## Hands-On CLI Verification Workflows

```bash
# Rough embed limit check
python3 -c "print(16_000_000/1000, 'reviews @1KB → Mongo cap'); print(2_000_000/1000, '→ Cosmos')"
```

---

## Common Mistakes to Avoid

- Embedding unbounded arrays (reviews/events).
- Querying unindexed fields (collection scans).
- Modeling like normalized tables then joining every page.
- Relying on multi-doc txns for the common path.
- Believing “schemaless” means no schema discipline.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| Document / collection | JSON-like record / table-like group. |
| Embed / reference | Nest vs point by ID. |
| Multikey index | Index array elements. |
| Aggregation pipeline | Staged analytics. |
| 16 MB / 2 MB | Mongo / Cosmos size caps. |
| JSONB | Postgres flexible JSON. |

---

## Complete 12 System Design Interview Q&As

### Basic Conceptual Questions (Q1–Q4)

<details>
<summary><strong>Q1: When do you embed vs reference? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Embed if read together, owned, bounded (variants, line items). Reference if shared, large/unbounded, or independently updated (reviews, customers).

</details>

<details>
<summary><strong>Q2: What if you query a field with no index? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Full collection scan—milliseconds become seconds at 10M docs. Index filter/sort fields including nested paths.

</details>

<details>
<summary><strong>Q3: Why prefer single-document writes? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Always atomic, no txn coordination. Multi-doc txns work but are slower (worse cross-shard).

</details>

<details>
<summary><strong>Q4: Are document DBs schemaless? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
No—schema moves to the app. Use validation (`$jsonSchema`) and versioned shapes.

</details>

### Scenario-Based Architecture Questions (Q5–Q8)

<details>
<summary><strong>Q5: Blog posts with up to 20,000 comments. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Posts collection + comments collection indexed `(post_id, created)`. Optionally embed latest 3 comments + count on the post.

</details>

<details>
<summary><strong>Q6: Display name embedded in 2M comments; users rename. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Problem: 2M updates. Reference `user_id` (lookup/cache), or accept stale names + async backfill. Embed only rarely changing data.

</details>

<details>
<summary><strong>Q7: Postgres JSONB vs MongoDB for catalog + orders/payments? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Postgres JSONB often wins: flexible attrs + relational orders/payments with real txns/joins. Mongo if catalog dominates, needs sharding, rarely joins.

</details>

<details>
<summary><strong>Q8: Design shoe product with variants and reviews. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Embed `variants[]` (bounded). Attributes object for sizes/colors. Reviews in separate collection by `product_id`.

</details>

### Advanced & Tricky Interview Questions (Q9–Q12)

<details>
<summary><strong>Q9: Updates slow as documents grow despite indexes. Why? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Updates rewrite large docs; reads ship more bytes. Split growing parts (history/reviews) out.

</details>

<details>
<summary><strong>Q10: How do size caps interact with “embed for speed”? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Embed until boundedness breaks—measure growth. Hybrid: embed preview, reference full history.

</details>

<details>
<summary><strong>Q11: Multikey indexes—cost? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
One index entry per array element → write amp and storage. Huge arrays make indexes fat; another reason not to embed unbounded lists.

</details>

<details>
<summary><strong>Q12: When do multi-document transactions still make sense? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Rare cross-entity invariants you can’t reshape into one document—accept latency, keep them short, avoid cross-shard when possible.

</details>

---

## Interview questions

> [!interview]
> **How do you decide between embedding and referencing in a document database?**  
> Embed when child data is **read together** with the parent, **owned** by the parent, and **bounded** in count/size (e.g., order line items or product variants). Reference by ID when data is **shared** across parents, **unbounded** (e.g., 20,000 comments/reviews), or **updated independently** (e.g., user display names).

> [!interview]
> **Why do updates slow down as embedded arrays grow, even when your queries are indexed?**  
> Growing documents require rewriting larger BSON payloads on disk and shipping more bytes over the network. If the array has a **multikey index**, every element adds an index entry—causing heavy index write amplification on updates before you even hit the 16 MB / 2 MB ceiling.

> [!interview]
> **When should you pick PostgreSQL `JSONB` over MongoDB?**  
> Pick PostgreSQL `JSONB` when flexible per-item attributes (like product specs) live alongside strictly relational entities (orders, payments, inventory) that need joins and multi-row ACID transactions. Pick MongoDB when document workloads dominate, horizontal sharding is needed, and cross-collection joins are rare.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Document Databases Quiz](/practice/quizzes/db-document-databases-explained/).

<details>
<summary><strong>1. What are the hard document size limits in MongoDB and Azure Cosmos DB?</strong></summary>

**16 MB** per BSON document in MongoDB and **2 MB** per item in Cosmos DB.
</details>

<details>
<summary><strong>2. A blog post can receive 20,000+ comments. Should you embed all comments inside the post document?</strong></summary>

No—comments are unbounded. Store comments in a separate `comments` collection indexed by `(post_id, created_at)`, and optionally embed just the latest 3–5 comments + total count on the post.
</details>

<details>
<summary><strong>3. What happens when you query a nested document field that has no secondary index?</strong></summary>

The database performs a full collection scan, reading every document—turning millisecond queries into multi-second scans at 10M+ documents.
</details>

<details>
<summary><strong>4. Why are single-document writes preferred over multi-document transactions in MongoDB?</strong></summary>

Single-document writes are always atomic without distributed coordination, whereas multi-document transactions add lock/coordination latency (especially across shards).
</details>

<details>
<summary><strong>5. What is the hidden cost of a multikey index on an embedded array?</strong></summary>

The database creates one index entry per element in the array, increasing index storage size and slowing down writes whenever the document is updated.
</details>

<details>
<summary><strong>6. Does "schemaless" mean you don't need schema validation in a document database?</strong></summary>

No—it means the schema is enforced in the application rather than fixed columns. Without `$jsonSchema` validation and versioned shapes, stale writers cause silent field drift.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Document Databases — Master Cheat Sheet
> ### 1. Embed vs. Reference Rule
> - **Embed** if **read together + owned by parent + bounded** (e.g., order line items, product variants)
> - **Reference** if **shared OR unbounded OR independently updated** (e.g., reviews, users, comments)
> - **Hybrid:** Embed latest $N$ preview + count; reference full history
>
> ### 2. Hard Limits & Indexes
> - **Size caps:** MongoDB **16 MB**/doc · Cosmos DB **2 MB**/item
> - **Indexes:** Index filter and sort fields (including nested paths) or suffer full collection scans
> - **Multikey indexes:** One index entry per array element (watch write amplification)
>
> ### 3. MongoDB vs. Postgres `JSONB`
> - Use **Postgres `JSONB`** when flexible attributes sit next to relational orders, payments, and ACID joins.
> - Prefer **single-document atomic writes**; treat multi-document transactions as rare exceptions.
>
> ### 4. Interview Checklist
> - [ ] Never embed unbounded arrays (comments, logs, followers)
> - [ ] Avoid embedding frequently updated shared fields (e.g., `user.display_name` in 2M comments)
> - [ ] Enforce `$jsonSchema` validation and document schema versions
> - [ ] Verify secondary indexes cover nested filter/sort paths

---

## Free PDF notes

[SD-E-015.pdf](/notes/system-design/SD-E-015.pdf)

---

## Sources

- [MongoDB Data Model Design](https://www.mongodb.com/docs/manual/core/data-model-design/)
- [MongoDB BSON size limit](https://www.mongodb.com/docs/manual/reference/limits/)

---

## Next

Next up: [Lesson 16: Wide-Column Stores](../16-wide-column-stores/README.md).
