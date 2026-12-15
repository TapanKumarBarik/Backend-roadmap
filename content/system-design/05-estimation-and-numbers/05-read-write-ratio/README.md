# Lesson 05: Read/Write Ratio: How 100:1 Reads Shape Your Architecture

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 5 of 14** · Prerequisites: [Lesson 04: Peak vs Average Traffic](../04-peak-vs-average-traffic/README.md)

> [!sixty]
> 1. **Determine the read:write ratio in the first five minutes.** A `100:1` read-heavy system (URL shortener, catalog) looks completely different from a write-heavy ingest system (metrics, IoT, logs).
> 2. **Read-heavy systems are built cache-first.** Combine CDN, Redis, read replicas, and denormalization so `DB_reads = reads × (1 - hit_rate)` drops by 90–99%.
> 3. **Write-heavy systems optimize the ingest path.** Use append-only LSM-tree stores, async queues, batching, and partitioning/sharding to absorb write bursts.
> 4. **Estimate per feature, not one app-wide ratio.** In a chat app, user profiles are read-heavy (cacheable) while messages are write-heavy (partitioned).
> 5. **Watch write amplification and replication lag.** Every secondary index and `RF=3` replica multiplies physical writes, while read replicas introduce stale-read windows.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-005.pdf](/notes/system-design/SD-D-005.pdf)

## Roadmap

The read/write ratio is the single fastest predictor of which storage engines, caching layers, and replication topologies belong in your design.

After this lecture you will be able to:
- Classify workloads into read-heavy (`≥10:1` to `100:1`), balanced (`~1:1`), or write-dominated (ingest).
- Compute remaining database read load from cache hit rate using $\mathrm{DB}_{\mathrm{reads}} = \mathrm{Reads} \times (1 - h)$.
- Break a single application into per-feature read/write ratios rather than using one misleading global number.
- Account for write amplification across indexes, `RF=3` replicas, and LSM compaction.
- Decide when to put Redis in front of a database versus adding read replicas first, and handle replication lag.

> [!key]
> Determining the read-to-write ratio per feature tells you whether to optimize for read offload (CDNs, caches, read replicas, denormalization) or write throughput (queues, batching, LSM stores, partitioning).

---

## Words You'll Meet Today

| Word | In Plain Words | Role |
| :--- | :--- | :--- |
| **Read-heavy** | Reads dominate (often ≥10:1). | Cache, CDN, replicas. |
| **Write-heavy** | Writes dominate. | LSM, queues, partitions. |
| **Write amplification** | 1 logical → many physical writes. | Indexes × replicas × compaction. |
| **Denormalization** | Pre-join for cheap reads. | Pay at write time. |
| **Hit rate** | Share served by cache. | Misses = DB load. |
| **Fan-out on write** | Push copies at write. | Feeds; celebrities hurt. |

---

## Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **100:1 reads** | Cache-first architecture. | URL shortener redirects. |
| **~1:1** | Balanced paths. | Chat send vs history. |
| **Write-dominated** | Ingest optimized. | Metrics, IoT, logs. |
| **Per-feature ratio** | Not one app-wide number. | Profiles read-heavy; messages write-heavy. |

> [!model]
> **Reading Rooms vs. Writing Desks:** If 100 people read every book written, you add reading rooms (CDN, Redis, read replicas). If 100 sensors write telemetry for every 1 dashboard view, you add conveyor belts and append-only bins (queues, batching, LSM-trees, partitions).

> [!pitfall]
> **Adding Read Replicas Before a Cache & Ignoring Write Amplification:** Adding 5 read replicas when a 99% Redis cache hit rate would cut `200k reads/s` down to `2k reads/s` wastes money and still suffers replication lag. On the write side, 1 logical row with 4 secondary indexes and `RF=3` generates $15\times$ physical writes.

---

## Component Anatomy & The Observability Gap

```mermaid
flowchart TD
    Traffic["App Traffic Split"] --> Reads["Read Path (100k reads/s)"]
    Traffic --> Writes["Write Path (1k writes/s)"]

    Reads --> Cache["Cache / CDN (95% Hit Rate)"]
    Cache -- "5% Miss (5k reads/s)" --> Replicas["Read Replicas (~3 Nodes)"]

    Writes --> Queue["Queue / Batching (If Bursty)"]
    Queue --> Primary["Primary DB (Indexes x RF3 Write Amp)"]

    classDef entry fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef read fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef write fill:#fef3c7,stroke:#d97706,color:#78350f

    class Traffic entry
    class Reads,Cache,Replicas read
    class Writes,Queue,Primary write
```

```text
 100k reads/s ──95% hit──► 5k DB reads/s ──► ~3 replicas @ 2k each
 1k writes/s  ─────────────────────────────► primary (+ queue if bursty)
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **API write count** | Logical writes | Index + replica amplification |
| **Cache hit ratio** | Memory path | Stampede on expiry |
| **Replica lag** | Freshness | Read-your-writes bugs |
| **Primary IOPS** | Write truth | Fan-out side effects |

---

## Mathematical Model & Worked Estimates

$$\lambda_{\mathrm{DB,read}} = \lambda_{\mathrm{read}} \times (1 - h)$$

At $100{,}000$ reads/s and $h=0.95$ → $5{,}000$ DB reads/s → ~3 replicas @ $2{,}000$/s.

**Write amplification example:** 1 insert × 3 indexes × RF 3 → 12 physical writes.

**News feed estimate:** 2 posts/day + 20 loads × 50 posts → ~500:1 post reads vs posts.

---

## Metrics, Percentiles & Distributions

| Ratio band | Architecture skew |
| :--- | :--- |
| ≥100:1 | CDN + cache + replicas + denorm views |
| ~10:1 | Still cache-first |
| ~1:1 | Partition carefully; dual paths |
| Write-heavy | LSM, batching, time-series partitioning |

---

## Compounding Effects at Scale

Fan-out on write: $\lambda_{\mathrm{insert}} = \lambda_{\mathrm{post}} \times N_{\mathrm{followers}}$.

Celebrity $N=5\times 10^7$ breaks averages → hybrid fan-out.

---

## Numbers Every Backend Engineer Must Know

| System | Typical ratio | Technique |
| :--- | :--- | :--- |
| URL shortener | ~100:1 | Immutable cache |
| Product catalog | ~400:1 | CDN + cache + TTL/invalidation |
| Metrics ingest | write-heavy | Queue + LSM/TSDB |
| Chat messages | write-ish | Partition by conversation |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant C as Client
    participant API
    participant S as Redis / DB
    C->>API: GET redirect
    API->>S: GET short (Redis)
    alt hit
      S-->>API: URL
    else miss
      API->>S: SELECT (DB)
      S-->>API: URL
      API->>S: SET (Redis)
    end
    API-->>C: 302
```

---

## Hierarchical Budgets & Capacity Sizing

| Path | Budget focus |
| :--- | :--- |
| Hot read | µs–ms cache |
| Miss path | Replica capacity for $(1-h)\\lambda$ |
| Write | Primary + amplification |

---

## Top Engineering Mitigation Techniques

1. Cache first for read-heavy. 2. Replicas for misses. 3. Denormalize/precompute. 4. LSM + queue for write-heavy. 5. Analyze ratio per data type.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-1:** Catalog cache TTLs aligned → synchronized expiry → DB took 100% of 200k reads/s.

**Fix:** jittered TTLs, request coalescing, replicas sized for cold-cache, stale-while-revalidate.

---

## Multi-Language Production Code Tabs

````carousel
```go
package rwratio

import "math"

func DBReads(totalReads, hitRate float64) float64 {
	return totalReads * (1 - hitRate)
}

func ReplicasNeeded(dbReads, perReplica float64) int {
	return int(math.Ceil(dbReads / perReplica))
}

func Demo() {
	reads, hit := 100_000.0, 0.95
	db := DBReads(reads, hit) // 5000
	_ = ReplicasNeeded(db, 2000) // 3
}
```

<!-- slide -->

```typescript
export function dbReads(totalReads: number, hitRate: number) {
  return totalReads * (1 - hitRate);
}
export function replicasNeeded(dbReads: number, perReplica: number) {
  return Math.ceil(dbReads / perReplica);
}
console.log(dbReads(100_000, 0.95), replicasNeeded(5_000, 2_000)); // 5000, 3
```

<!-- slide -->

```python
reads, hit = 100_000, 0.95
db_reads = reads * (1 - hit)
per_replica = 2_000
import math
print(db_reads, math.ceil(db_reads / per_replica))  # 5000.0 3
```

<!-- slide -->

```csharp
public static class ReadWrite
{
    public static double DbReads(double totalReads, double hitRate) =>
        totalReads * (1 - hitRate);
    public static int ReplicasNeeded(double dbReads, double perReplica) =>
        (int)Math.Ceiling(dbReads / perReplica);
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "import math; print(100000*0.05, math.ceil(5000/2000))"
```

---

## Common Mistakes to Avoid

- Never asking for the ratio.
- One ratio for the whole app.
- Counting API writes but ignoring amplification.
- Adding replicas before a high-hit cache.
- Caching mutable data without invalidation plan.
- Fan-out on write for celebrities.
- Ignoring read-your-writes after replica lag.
- Assuming write scaling is free once reads are cached.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Read/write ratio** | Reads per write. |
| **Write amplification** | Physical writes per logical write. |
| **Denormalization** | Store pre-joined shapes for cheap reads. |
| **Hit rate** | Fraction of reads served by cache. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How does a 100:1 read ratio influence design? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Cache-first, replicas for misses, CDN, precomputed data; keep rare writes on primary.

</details>

<details>
<summary><strong>Q2. How do you design for write-heavy workloads? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
LSM stores, partition writes, batch, queue bursts, minimal indexes.

</details>

<details>
<summary><strong>Q3. What is write amplification? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
One logical write → many physical (indexes, replicas, compaction, fan-out).

</details>

<details>
<summary><strong>Q4. What is hit rate? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Share of reads served by cache; misses × total reads = DB read load.

</details>

<details>
<summary><strong>Q5. Nobody gives ratio for a news feed. Estimate? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
From actions: e.g. 2 posts vs 20×50 post reads ≈ 500:1 → read-heavy.

</details>

<details>
<summary><strong>Q6. 120k redirects/s at 99% hit rate — DB load? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
1% → 1,200 reads/s + ~1,200 inserts/s; primary + few replicas suffice.

</details>

<details>
<summary><strong>Q7. Chat app: which parts read- vs write-heavy? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Messages write-heavy (partitioned LSM); profiles read-heavy (cache).

</details>

<details>
<summary><strong>Q8. Product catalog 200k reads/s and 500 writes/s — outline? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
CDN+cache (400:1), few replicas, one primary, invalidate/TTL on updates.

</details>

<details>
<summary><strong>Q9. Why is caching a URL shortener easier than a product catalog? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Short links immutable → no staleness; catalog prices/stock need TTL/invalidation.

</details>

<details>
<summary><strong>Q10. Celebrity with 50 M followers posts — why fan-out on write hurts? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
One post → 50 M feed writes; use fan-out on read for celebrities (hybrid).

</details>

<details>
<summary><strong>Q11. When are read replicas the wrong first step? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
When a cache at 99% hit would remove more load cheaper than N replicas.

</details>

<details>
<summary><strong>Q12. How does replication lag interact with read-heavy designs? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Replicas are slightly stale; read-your-writes needs primary routing shortly after write.

</details>

---

## Interview questions

> [!interview]
> **A URL shortener has 120,000 redirects/s and 1,200 creates/s. With a 99% cache hit rate, what hits the database?**  
> Only 1% of reads miss the cache ($1{,}200$ reads/s) plus $1{,}200$ writes/s—a single primary with 1–2 replicas handles that easily, whereas uncached $120\text{k}$ reads/s would crush it.

> [!interview]
> **When are read replicas the wrong first step for scaling reads?**  
> When data is hot and cacheable: a Redis cache at 95–99% hit rate removes $20\times$–$100\times$ more DB load at ~1 ms latency for far lower cost than N database replicas—and avoids read-replica lag for cached keys.

> [!interview]
> **How does replication lag interact with read-heavy architectures?**  
> Asynchronous read replicas lag behind the primary (milliseconds to seconds). For read-your-own-writes consistency (e.g., user just edited their profile), route that user's immediate reads to the primary or update the cache on write.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Read/Write Ratio Quiz](/practice/quizzes/est-read-write-ratio/).

<details>
<summary><strong>1. Which architecture pattern fits a 100:1 read-heavy workload like a URL shortener or product catalog?</strong></summary>

Cache-first: Edge CDN, shared Redis cache, read replicas, and denormalized read views.
</details>

<details>
<summary><strong>2. If you have 200,000 reads/s and a 95% cache hit rate, how many reads/s reach the database?</strong></summary>

`200,000 × (1 - 0.95) = 10,000 reads/s`.
</details>

<details>
<summary><strong>3. Which storage engine and ingestion patterns fit a write-heavy metrics or IoT pipeline?</strong></summary>

Queues + batching + partitioning/sharding + append-only LSM-tree storage engines (avoiding heavy secondary indexes).
</details>

<details>
<summary><strong>4. Why is caching a URL shortener simpler than caching an e-commerce product catalog?</strong></summary>

Short links are mostly immutable (minimal staleness risk), whereas product prices and inventory change frequently and require short TTLs or event-driven cache invalidation.
</details>

<details>
<summary><strong>5. In a chat application, why shouldn't you use a single app-wide read:write ratio?</strong></summary>

Different features have opposite profiles: user profiles and avatars are read-heavy (cacheable), while message sends are write-heavy (partitioned by conversation).
</details>

<details>
<summary><strong>6. What causes write amplification in a relational database?</strong></summary>

Each logical insert/update also updates secondary indexes, writes to the WAL, replicates to `RF=3` nodes, and triggers B-tree page splits or LSM compaction.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Read/Write Ratio — Master Cheat Sheet
> ### 1. Workload Archetypes
> - **Read-Heavy (`≥10:1` to `100:1`):** CDN · Redis · read replicas · denormalization
> - **Balanced (`~1:1`):** Partitioned primary + targeted caching (e.g., chat)
> - **Write-Heavy (Ingest):** Queues · batching · LSM-trees · sharded writes
>
> ### 2. Key Formulas
> - `DB_reads = Total_reads × (1 - cache_hit_rate)`
> - `Physical_writes ≈ Logical_writes × (1 + indexes) × RF`
>
> ### 3. Architecture Checklist
> - [ ] Estimate R/W ratio per feature, not one blended number
> - [ ] Put a cache in front of hot reads before adding N read replicas
> - [ ] Route read-your-own-writes to primary to avoid replication lag bugs
> - [ ] Use hybrid fan-out when celebrity accounts skew write amplification

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-005.pdf](/notes/system-design/SD-D-005.pdf).

---

## Sources

- [SD-D-005.pdf](/notes/system-design/SD-D-005.pdf).
- Designing Data-Intensive Applications — replication & LSM chapters.

---

## Next

Next comes [Lesson 06: Storage Estimation](../06-storage-estimation/README.md). See [the track overview](../README.md) for the whole series.
