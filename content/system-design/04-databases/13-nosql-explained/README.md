# Lesson 13: NoSQL Explained — 4 Families, BASE vs ACID & When Not to Use It

<!-- hero: hld -->
**Track 04: Databases · Lesson 13 of 33** · Prerequisites: [Lesson 12: Optimistic vs Pessimistic Locking](../12-optimistic-vs-pessimistic-locking/README.md), [Lesson 08: ACID Explained](../08-acid-explained/README.md)

> [!sixty]
> 1. **NoSQL is four distinct families, not one database.** Key-value (Redis/DynamoDB), document (MongoDB), wide-column (Cassandra/Scylla), and graph (Neo4j/Neptune) each optimize a different access shape.
> 2. **Design from access patterns first.** Without SQL joins and ad hoc planners, the partition key *is* your query API—list every query up front before designing tables or keys.
> 3. **Know what you trade away.** Scale-out and predictable single-key latency cost you joins (you must denormalize), multi-row ACID transactions, and ad hoc reporting queries.
> 4. **BASE does not mean “always eventually consistent.”** Modern NoSQL stores offer tunable consistency—DynamoDB strong reads, Cassandra `QUORUM`, and MongoDB primary reads.
> 5. **Postgres is still the default for relational workloads.** Stay relational when data needs multi-row invariants or joins, and move only the high-volume simple workload (like 100k/s sessions) to NoSQL (polyglot persistence).

> [!TIP]
> **Free PDF Notes:** [Download SD-E-013.pdf](/notes/system-design/SD-E-013.pdf) · [Phase 2, Databases (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf)

## Roadmap

Designed for backend engineers choosing stores for sessions, catalogs, chat, and fraud graphs who must know what NoSQL actually trades away—and when Postgres is still enough.

After this lecture you will be able to:
- Match workloads to the four NoSQL families (key-value, document, wide-column, graph) or keep them in Postgres.
- Contrast ACID (correctness-first) and BASE (availability-first) and explain tunable consistency.
- Drive NoSQL schema and partition-key design from known access patterns rather than normalized ERDs.
- Spot workloads where NoSQL is a mistake (payments ledgers, ad hoc BI reporting, small-scale apps).
- Design a polyglot persistence architecture that pairs Postgres with specialized stores cleanly.

> [!key]
> NoSQL databases trade joins, rich multi-row transactions, and ad hoc queries for scale-out and very fast known access patterns—pick one when you have one simple access pattern at huge volume, and stay relational when data is relational or the scale fits one Postgres primary.

> [!TIP]
> **The Golden Rule of NoSQL:** List the **access patterns first**, then pick a family and design keys around those queries. NoSQL is not “flexible SQL without schemas”—it is **denormalize + partition for known reads**. If you need many-to-many joins, ad hoc reporting, or multi-row ACID, keep (or return to) a relational primary and copy heavy analytics to a warehouse.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **NoSQL** | Non-relational stores built to scale out for known patterns. | Sessions, chat, catalogs, graphs—not one product. |
| **Four families** | Key-value, document, wide-column, graph. | Next four lessons deep-dive each. |
| **Partition key** | Value that hashes to the node holding a record. | Even traffic vs hot partitions. |
| **Denormalize** | Copy data into the shape each query needs. | One read answers the page; writes touch many places. |
| **Access pattern** | A query the app will run, known up front. | Keys and tables are designed from this list. |
| **ACID** | Atomic, Consistent, Isolated, Durable transactions. | Ledgers, payments, inventory constraints. |
| **BASE** | Basically Available, Soft state, Eventually consistent. | Prefer availability during failures; replicas may lag. |
| **Tunable consistency** | Choose strength per request/query. | DynamoDB strong reads; Cassandra `QUORUM`. |
| **TTL** | Automatic expiry of a record. | Sessions die without a cleanup job. |

---

## Visual Mental Models & Architecture

### Why NoSQL Exists

Your app stores sessions in Postgres at 100,000 simple lookups/s by session ID—no joins, no reports. You pay for features you never use, and one primary struggles. That workload shaped late-2000s NoSQL from Amazon/Google: **scale beyond one machine**, **flexible shapes**, **specific access patterns served extremely fast**.

```mermaid
flowchart TD
    Q["Known access patterns at scale"] --> G1["Lookup & Nested:<br/>Key-value (Redis / DynamoDB)<br/>Document (MongoDB)"]
    Q --> G2["Partitioned & Connected:<br/>Wide-column (Cassandra)<br/>Graph (Neo4j)"]
```

*Figure 1. “NoSQL” is four families shaped for different data—not one technology.*

### What You Give Up

```mermaid
flowchart TD
    Rel["Relational: joins, ACID, ad hoc SQL"] -->|"trade"| NS["NoSQL: scale-out, fast by key"]
    NS --> C1["Data model: denormalize<br/>& design keys up front"]
    NS --> C2["Guarantees: limited txns<br/>& weaker consistency"]
```

*Figure 2. Scale and speed for known queries, paid for with features SQL gives you for free.*

---

## Core Definition & Taxonomic Comparison

**What it is:** A family of stores optimized for partition-friendly, pattern-shaped workloads. **What it isn't:** A free upgrade, a synonym for “eventually consistent,” or a replacement for every Postgres use case.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Key-value** | Opaque value under a key; O(1) get/put. | Sessions, carts, rate limits. |
| **Document** | JSON-like docs with secondary indexes. | Product catalogs, CMS. |
| **Wide-column** | Partition key + clustering key; query-per-table. | Chat messages, event logs. |
| **Graph** | Nodes + edges; index-free adjacency. | Friend-of-friend, fraud rings. |
| **BASE** | Prefer availability; soft state; eventual agreement. | Many early Dynamo-style systems. |
| **ACID** | Correctness-first transactions. | Payments ledger in Postgres. |

**Business implication:** Wrong store choice becomes “rebuilding joins in the app” or “outgrowing a cool database we didn’t need.”

> [!model]
> **The Access-Pattern-First Inversion:** Relational modeling asks *"What are my entities and relationships?"* and invents queries later. NoSQL modeling asks *"What are my exact read/write queries?"* and shapes denormalized tables and partition keys to answer each query in one network hop.

> [!pitfall]
> **Choosing NoSQL "For Flexibility" on Core Transactional Data:** Putting a payments ledger or order-management system into a NoSQL store just to skip schema migrations forces you to re-implement multi-row invariants, foreign-key integrity, and ad hoc reporting in application code.

---

## Component Breakdown & Anatomy

| # | Piece | Role | Failure mode |
| :--- | :--- | :--- | :--- |
| 1 | Access-pattern list | Drives key design | New PM question → new table |
| 2 | Partition key | Places data on nodes | Hot key melts one partition |
| 3 | Denormalized tables | One read per page | Dual-write inconsistency |
| 4 | Consistency knob | Strong vs eventual | Stale reads after write |
| 5 | TTL / compaction | Lifecycle | Expired items linger (DynamoDB) |

### The Observability Gap

| Point | Sees | Hides |
| :--- | :--- | :--- |
| App latency | End-to-end | Hot partition vs cold |
| DynamoDB `ConsumedCapacity` | Throttles | Which key is hot |
| Cassandra `CL` metrics | Quorum success | Which replica was stale |
| Postgres CPU | “DB is slow” | That the workload is KV-shaped |

---

## Mathematical Model: Partition Load & Session Example

### Sessions in DynamoDB

$$ops/s_{partition} \approx \frac{\lambda_{total}}{N_{partitions}}$$

At $\lambda = 100{,}000$ ops/s over $N = 200$ partitions → **500 ops/s each**, under DynamoDB’s ~3,000 read / ~1,000 write unit guidance per partition. Random session IDs spread evenly; a celebrity key does not.

### BASE vs ACID as a Spectrum

| Mode | Write ack | Read freshness | Typical use |
| :--- | :--- | :--- | :--- |
| ACID primary | After local commit | Always latest on primary | Money |
| Quorum ($W+R>N$) | After $W$ replicas | Usually latest | Cassandra |
| Async replica | After leader | May lag | Read scale |
| Eventual | Fast local | Stale until repair | Caches, some KV |

---

## Metrics, Percentiles & Statistical Distributions

| Percentile | Meaning for NoSQL |
| :--- | :--- |
| $p_{50}$ get | Single-digit ms on DynamoDB/Redis |
| $p_{99}$ | Hot partition / GC / quorum wait |
| Throttle rate | Partition capacity exceeded |
| Conflict / stale-read rate | Consistency setting too weak |

**Average lie:** Mean 3 ms with 1% of keys at 50 ms throttling → “fine” until that 1% is your flash-sale SKU.

---

## Compounding Effects & System Scale

App code that “joins” $N$ NoSQL gets in series:

$$T_{page} \approx \sum_{i=1}^{N} T_i \quad\text{or}\quad \max_i T_i\ \text{if parallel}$$

| Fan-out $N$ | If each get $p_{99}=10$ ms sequential | Parallel |
| :--- | ---: | ---: |
| 1 | 10 ms | 10 ms |
| 5 | 50 ms | ~10 ms + jitter |
| 20 | 200 ms | ~10–30 ms |

Denormalize to cut $N$, or parallelize carefully with budgets.

---

## Numbers Every Backend Engineer Must Know

| Fact | Number | Implication |
| :--- | :--- | :--- |
| DynamoDB partition soft limit | ~3k RCU / 1k WCU | Spread keys |
| One well-tuned Postgres primary | Tens of k QPS | Most apps fit |
| Redis GET | Sub-ms in-DC | Cache/session king |
| Cross-partition txn | Slower / limited | Design single-partition ops |
| Session TTL | 30 min typical | Prefer native TTL |

---

## Protocol & Deep Dive: BASE vs ACID

```mermaid
sequenceDiagram
    participant App
    participant P1 as "Replica A"
    participant P2 as "Replica B"

    App->>P1: "PutItem session s-91f"
    P1-->>App: "OK (local)"
    Note over P2: "async / not yet"
    App->>P2: "GetItem s-91f (eventual)"
    P2-->>App: "miss or stale"
    App->>P1: "GetItem ConsistentRead"
    P1-->>App: "fresh session"
```

*Figure 3. Eventual vs strong read on the same store—tunable, not a binary religion.*

---

## Hierarchical Budgets & Capacity Sizing

| Tier | Budget | Notes |
| :--- | :--- | :--- |
| Session get/put | `≤5–10 ms p99` | DynamoDB/Redis |
| User/order path | Postgres ACID | Keep relational |
| Analytics | Warehouse / OLAP | Don’t ask NoSQL ad hoc |
| Headroom | 30% partition capacity | Avoid throttle cliffs |

---

## Top Engineering Mitigation Techniques

1. **Access-pattern spreadsheet** before table design.
2. **Polyglot:** sessions in DynamoDB/Redis; money in Postgres.
3. **TTL** for ephemeral data.
4. **Tunable consistency** only where UX requires it.
5. **Don’t migrate for “flexibility”**—migrate for measured scale/patterns.
6. **Warehouse for new reporting questions.**

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** SEV-1 · 45 minutes · Payments service moved to MongoDB “for flexibility”; dual-write debit/credit across documents caused ~2,100 unbalanced ledger rows; finance freeze.

**What Happened:** Team replaced Postgres ledger with two document updates without multi-doc txn discipline; under partition failover, one side applied.

```mermaid
sequenceDiagram
    participant Pay as "Payments API"
    participant M as "MongoDB"
    Pay->>M: "debit account A"
    Note over Pay,M: "crash before credit B"
    Pay--xM: "credit account B never runs"
    Note over M: "money vanished from A, never arrived at B"
```

**Root Cause:** Relational integrity workload forced into a document store for fashion, not access patterns.

**Fix:** Restore Postgres ledger with ACID transfers; keep Mongo only for product catalog; add invariant monitors (sum of balances).

---

## Multi-Language Production Code Tabs

````carousel
```go
// Go: DynamoDB session get/put with TTL attribute
func PutSession(ctx context.Context, svc *dynamodb.Client, table, id string, data []byte, ttlSec int64) error {
    exp := time.Now().Unix() + ttlSec
    _, err := svc.PutItem(ctx, &dynamodb.PutItemInput{
        TableName: &table,
        Item: map[string]types.AttributeValue{
            "session_id": &types.AttributeValueMemberS{Value: id},
            "data":       &types.AttributeValueMemberB{Value: data},
            "expires_at": &types.AttributeValueMemberN{Value: strconv.FormatInt(exp, 10)},
        },
    })
    return err
}
```

<!-- slide -->

```ts
// TypeScript: choose store by access pattern
type AccessPattern = { name: string; key: string; qps: number; needsTxn: boolean };

export function pickStore(p: AccessPattern): "postgres" | "dynamodb" | "redis" | "neo4j" {
  if (p.needsTxn) return "postgres";
  if (p.name.includes("friend") || p.name.includes("fraud")) return "neo4j";
  if (p.qps > 50_000 && p.key.endsWith("_id")) return "dynamodb";
  if (p.qps > 10_000 && p.name.includes("cache")) return "redis";
  return "postgres"; // default: stay relational until proven otherwise
}
```

<!-- slide -->

```python
# Python: BASE-style eventual read vs strong read (boto3 sketch)
def get_session(table, session_id: str, strong: bool = False):
    return table.get_item(
        Key={"session_id": session_id},
        ConsistentRead=strong,
    ).get("Item")
```

<!-- slide -->

```csharp
// C#: polyglot — sessions in Redis, orders in Postgres
public async Task<Session?> GetSessionAsync(IConnectionMultiplexer mux, string id)
{
    var db = mux.GetDatabase();
    var json = await db.StringGetAsync($"sess:{id}");
    return json.HasValue ? JsonSerializer.Deserialize<Session>(json!) : null;
}
```
````

---

## Hands-On CLI Verification Workflows

```bash
# Estimate partition load
python3 -c "print(100_000/200)  # 500 ops/s per partition"

# Remind yourself when NOT to use NoSQL
python3 -c "print('ledger/payments/unknown reports → Postgres (+ warehouse)')"
```

---

## Common Mistakes to Avoid

- Picking NoSQL for “flexibility” on relational data, then joining in app code.
- Designing tables before listing queries.
- Assuming NoSQL ⇒ no consistency (many offer strong/tunable).
- Moving for scale you do not have yet.
- Using one family for every workload (graph ≠ KV ≠ document).

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| NoSQL | Non-relational, usually partition-first stores. |
| Partition key | Routes a record to a node/partition. |
| Denormalize | Duplicate data for query shape. |
| Access pattern | Known query the schema must serve. |
| ACID / BASE | Correctness-first vs availability-first philosophies. |
| Eventual consistency | Replicas agree once writes stop. |
| Tunable consistency | Per-request strength. |
| TTL | Auto-expiry. |

---

## Complete 12 System Design Interview Q&As

### Basic Conceptual Questions (Q1–Q4)

<details>
<summary><strong>Q1: What is BASE, and how does it differ from ACID? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Basically Available, Soft state, Eventually consistent—favours answering during failures over immediate agreement. ACID makes each transaction atomic/isolated and every read correct, possibly at availability cost. Real systems sit on a spectrum (quorums, strong reads).

</details>

<details>
<summary><strong>Q2: Name the four NoSQL families and one use for each. [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Key-value (Redis/DynamoDB): sessions/caches. Document (MongoDB): catalogs. Wide-column (Cassandra): chat/event logs. Graph (Neo4j): recommendations/fraud rings.

</details>

<details>
<summary><strong>Q3: What do you usually give up with NoSQL? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Joins (denormalize), multi-row transactions (limited), ad hoc queries (keys designed up front), and sometimes strong consistency.

</details>

<details>
<summary><strong>Q4: When is Postgres still the right default? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Relational data, multi-row integrity, unknown/reporting queries, or scale that still fits one primary + replicas. Move a *workload* to NoSQL when one simple pattern outgrows that—not the whole company database.

</details>

### Scenario-Based Architecture Questions (Q5–Q8)

<details>
<summary><strong>Q5: Sessions in Postgres at 100k simple lookups/s, no joins. Move them? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Yes for that workload: DynamoDB with `session_id` PK + TTL, or Redis. Keep users/orders in Postgres (polyglot).

</details>

<details>
<summary><strong>Q6: Team wants MongoDB for a payments ledger “for flexibility.” Advice? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Keep it relational. Ledgers need multi-row transactions, constraints, and audit/ad hoc queries. One Postgres primary handles thousands of payments/s.

</details>

<details>
<summary><strong>Q7: PM keeps asking new reporting questions. Push to NoSQL? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
No—the other way. Unknown queries suit SQL; NoSQL needs new tables/indexes per question. Heavy reports → warehouse/ELT.

</details>

<details>
<summary><strong>Q8: Design polyglot persistence for a marketplace. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Postgres: users, orders, payments. Redis/DynamoDB: sessions/carts. OpenSearch: product search. Warehouse: analytics. Graph only if fraud/FoF is core.

</details>

### Advanced & Tricky Interview Questions (Q9–Q12)

<details>
<summary><strong>Q9: Is NoSQL always eventually consistent? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No. DynamoDB strong reads, Cassandra `QUORUM`, MongoDB primary reads. Consistency is tunable.

</details>

<details>
<summary><strong>Q10: At what point does a relational DB stop being enough? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Later than people think—tens of k QPS and TBs are routine on one tuned primary + replicas. Move when a *simple* access pattern outgrows that, or write path saturates despite replicas (then shard or specialized store).

</details>

<details>
<summary><strong>Q11: Why do NoSQL interviews obsess over access patterns? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Without joins/ad hoc query planners doing magic, the partition key *is* the query API. Wrong key ⇒ scatter-gather or hot partitions.

</details>

<details>
<summary><strong>Q12: How do you migrate off a mistaken NoSQL choice? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Strangler: dual-write or CDC to Postgres for integrity paths; move reads gradually; keep NoSQL only where patterns fit; never big-bang rewrite without invariant tests.

</details>

---

## Interview questions

> [!interview]
> **What is BASE, and how does it differ from ACID?**  
> **ACID** (Atomicity, Consistency, Isolation, Durability) prioritizes correctness and serializability/isolation even if it must reject or block requests during failures. **BASE** (Basically Available, Soft state, Eventually consistent) prioritizes availability and partition tolerance, allowing replicas to lag temporarily and converge once writes stop.

> [!interview]
> **When should you stay on PostgreSQL instead of adopting a NoSQL database?**  
> Stay on PostgreSQL when your data is relational (many-to-many joins), requires multi-row ACID invariants (payments, ledgers, inventory), needs ad hoc reporting queries, or fits comfortably on one tuned primary plus read replicas. Move only the specific high-volume, simple-access-pattern workload (e.g., 100k/s sessions) to NoSQL.

> [!interview]
> **Why does NoSQL modeling start with access patterns instead of an ER diagram?**  
> Without a general-purpose join engine, the partition key and sort key dictate what can be queried cheaply. Designing tables without knowing the queries leads to full-table scans, scatter-gather reads across all shards, or hot partitions.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question NoSQL Explained Quiz](/practice/quizzes/db-nosql-explained/).

<details>
<summary><strong>1. What are the four main NoSQL database families?</strong></summary>

Key-value (Redis, DynamoDB), Document (MongoDB), Wide-column (Cassandra, ScyllaDB), and Graph (Neo4j, Amazon Neptune).
</details>

<details>
<summary><strong>2. Why is "NoSQL means eventually consistent" a myth?</strong></summary>

Most NoSQL databases offer tunable consistency per request—such as DynamoDB strongly consistent reads, Cassandra `QUORUM` reads/writes, and MongoDB primary reads.
</details>

<details>
<summary><strong>3. A product manager keeps asking new ad hoc analytical questions across orders and users. Should you move to NoSQL?</strong></summary>

No. Ad hoc queries across entities fit SQL and an analytics warehouse (OLAP/ELT), whereas NoSQL requires pre-designed tables and indexes for known access patterns.
</details>

<details>
<summary><strong>4. What is polyglot persistence in a marketplace architecture?</strong></summary>

Using each database where it excels—for example, Postgres for users/orders/payments, Redis or DynamoDB for sessions and carts, OpenSearch for product search, and a warehouse for analytics.
</details>

<details>
<summary><strong>5. What happens in a partitioned NoSQL store if one partition key receives 80% of all traffic?</strong></summary>

A hot partition forms: that single node or shard saturates its CPU/IOPS and throttles requests even though the rest of the cluster is mostly idle.
</details>

<details>
<summary><strong>6. What is the main cost of denormalizing data into query-shaped tables?</strong></summary>

Reads become single-hop and fast, but writes must update multiple copies (or use CDC/async fan-out), introducing write amplification and potential dual-write inconsistency.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] NoSQL Explained — Master Cheat Sheet
> ### 1. When to Pick NoSQL vs. Relational
> - **Pick NoSQL when:** One simple access pattern, huge volume, horizontal scale-out needed, keys known up front.
> - **Stay Relational when:** Joins, multi-row ACID, ad hoc reports, or traffic fits one tuned Postgres primary + replicas.
>
> ### 2. The Four NoSQL Families
> - **Key-Value (Redis, DynamoDB):** O(1) lookup by key — sessions, carts, feature flags, rate limits
> - **Document (MongoDB):** Nested JSON-like records + secondary indexes — catalogs, CMS, profiles
> - **Wide-Column (Cassandra, ScyllaDB):** Partition key + clustering key — chat history, event logs, IoT
> - **Graph (Neo4j, Neptune):** Index-free adjacency — friend-of-friend, fraud rings, recommendations
>
> ### 3. Key Trade-Offs
> - Give up joins, rich multi-row transactions, and ad hoc SQL; denormalize around known queries.
> - **BASE ≠ always eventual:** Use tunable consistency (`QUORUM`, strong reads) where freshness matters.
>
> ### 4. Interview Checklist
> - [ ] List all read/write access patterns before picking a store or partition key
> - [ ] Check whether one Postgres primary + read replicas already handles the QPS
> - [ ] Verify partition keys have high cardinality to prevent hot partitions
> - [ ] Keep payments and ledgers in an ACID relational store (polyglot persistence)

---

## Free PDF notes

[SD-E-013.pdf](/notes/system-design/SD-E-013.pdf)

---

## Sources

- [Amazon Dynamo paper](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf)
- [Martin Kleppmann — DDIA, Ch. 2 (Data Models)](https://dataintensive.net/)

---

## Next

Next up: [Lesson 14: Key-Value Stores Explained](../14-key-value-stores-explained/README.md).
