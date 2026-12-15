# Lesson 18: Time-Series Databases — Downsampling, Retention & Cardinality

<!-- hero: hld -->
**Track 04: Databases · Lesson 18 of 33** · Prerequisites: [Lesson 13: NoSQL Explained](../13-nosql-explained/README.md)

> [!sixty]
> 1. **TSDBs optimize append-heavy timestamped streams.** Data is partitioned into time **chunks**, compressed column-wise (~1–2 bytes/sample, >90% savings), and queried over time windows.
> 2. **Expire old data by dropping chunks, not `DELETE`.** Dropping a time-chunk file is an instant metadata/filesystem op; `DELETE`ing billions of rows in Postgres causes table bloat and vacuum storms.
> 3. **Downsample raw data to `min/avg/max`, never `avg` alone.** Keep raw points for ~7 days and roll up into hourly summaries (~60× fewer rows) for 1 year—keeping `min` and `max` so 5-minute CPU spikes don't disappear into an 8% hourly average.
> 4. **Unbounded label cardinality is the #1 memory killer.** Every unique label combination creates a distinct active series in memory; never put `user_id`, `request_id`, or raw URLs in metric labels.
> 5. **Pick the engine to match your stack.** Use Prometheus TSDB for pull-based infra monitoring, TimescaleDB when metrics live beside business SQL, and InfluxDB for high-ingest IoT streams.

> [!TIP]
> **Free PDF Notes:** [Download SD-E-018.pdf](/notes/system-design/SD-E-018.pdf) · [Phase 2, Databases (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf)

## Roadmap

Designed for backend and SRE engineers storing metrics, sensors, and events who must control cardinality before Prometheus memory doubles overnight.

After this lecture you will be able to:
- Explain how time-chunk partitioning and columnar compression achieve ~1–2 bytes per sample.
- Design retention policies that drop whole chunks instead of running expensive row-level `DELETE`s.
- Build multi-tier downsampling pipelines (`min/avg/max` continuous aggregates or recording rules) without hiding spikes.
- Calculate active time-series cardinality and prevent OOM crashes from unbounded labels.
- Choose between Prometheus TSDB, TimescaleDB, and InfluxDB—and know when high-cardinality IDs belong in logs/traces instead.

> [!key]
> A time-series database is built for append-heavy, timestamped data—it splits data into time chunks, compresses columns hard, rolls old points into summaries, and deletes old data by dropping whole chunks; the one thing that breaks it is high-cardinality labels.

> [!TIP]
> **The Golden Rule of TSDBs:** Keep labels **bounded** (host, region, status, endpoint)—never `user_id` / `request_id` / raw URLs as metric labels. Keep **raw** briefly, **downsample** (min/avg/max, not avg-only), and expire by **dropping chunks**, not `DELETE`ing billions of rows.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Time series** | Values over time for one label set. | `cpu{host,region}` |
| **Hypertable** | Timescale table auto-chunked by time. | Transparent SQL |
| **Chunk** | One time range file/partition. | Hot vs cold |
| **Downsampling** | Coarser summaries from raw points. | 1m → 1h |
| **Continuous aggregate** | Auto-maintained rollup. | Timescale |
| **Recording rule** | Prometheus precomputed series. | Same idea |
| **Retention** | How long data lives. | Drop chunks |
| **Cardinality** | Count of unique series. | Memory killer |

---

## Visual Mental Models & Architecture

### Billions of Tiny Rows

10k servers × 1 metric/min = 14.4M rows/day ≈ 5.3B/year. Postgres indexes groan; deletes vacuum-storm.

```mermaid
flowchart TD
    W["Append writes"] --> Hot["Open chunk"]
    Hot --> Older["Compressed chunks"]
    Older --> Drop["DROP chunk = retention"]
```

*Figure 1. Time chunks: write hot, compress old, drop whole files for retention.*

### Downsampling

```mermaid
flowchart TD
    Raw["1-min raw (7 days)"] --> Roll["Continuous aggregate / recording rule"]
    Roll --> Hourly["Hourly min/avg/max (1 year)"]
```

*Figure 2. ~60× fewer rows for history; keep min/max so spikes survive.*

---

## Core Definition & Taxonomic Comparison

**What it is:** Storage optimized for append-only timestamped points + time-range aggregates (TimescaleDB, InfluxDB, Prometheus TSDB). **What it isn't:** A substitute for traces/logs (high-cardinality IDs belong there).

| System | Nature | Good for |
| :--- | :--- | :--- |
| TimescaleDB | Postgres extension | Metrics beside business SQL |
| InfluxDB | Purpose-built TSDB | IoT / high ingest events |
| Prometheus TSDB | Local pull store + PromQL | Infra monitoring (~15d default) |

> [!model]
> **Hot Chunk → Compressed Chunk → Dropped Chunk:** Think of a TSDB as a conveyor belt of time buckets. Only the current open chunk accepts writes in RAM/disk; older chunks are sealed and compressed by 90%+; expired chunks are unlinked as whole files in $O(1)$ without touching individual rows.

> [!pitfall]
> **The Cardinality Bomb & Average-Only Rollups:** Adding a `user_id` or raw `/users/12345` URL label multiplies active series by millions, doubling Prometheus RSS overnight until OOMKill. Meanwhile, downsampling raw metrics to hourly `avg()` only hides a 5-minute 100% CPU incident inside an ~8% hourly average—always store `min`, `avg`, `max` (or histograms).

---

## Component Breakdown & Anatomy

| Piece | Role | Failure |
| :--- | :--- | :--- |
| Time chunking | Prune scans | Query without time filter |
| Column compression | ~1–2 B/sample | Raw rows forever |
| Rollups | Cheap history | Avg-only hides spikes |
| Label index | Series identity | Cardinality bomb |
| Retention job | Drop chunks | Row `DELETE` bloat |

### The Observability Gap

| Point | Sees | Hides |
| :--- | :--- | :--- |
| Dashboard latency | Slow 90d view | Querying raw not rollup |
| Prometheus RSS | Memory up | Which label exploded |
| Disk growth | Capacity | Missing retention policy |

---

## Mathematical Model: Storage & Cardinality

### Points

$$14.4\times10^6 \text{ points/day} \times 7 \approx 101\times10^6 \text{ raw/week}$$

Hourly for a year: $10{,}000 \times 24 \times 365 \approx 88\times10^6$ summary rows.

Compressed raw year: $5.3\times10^9 \times 1.5\ \text{B} \approx 8\ \text{GB}$ vs hundreds of GB as fat SQL rows.

### Cardinality multiply

| Labels | Series |
| :--- | ---: |
| host (10k) | 10,000 |
| + endpoint (50) | 500,000 |
| + user_id (1M) | millions overnight |

### Ingest example

$$10{,}000 \times 20\ \text{metrics} \times 8{,}640 \approx 1.7\times10^9 \text{ points/day}$$

---

## Metrics, Percentiles & Distributions

| Metric | Healthy |
| :--- | :--- |
| Active series | Stable / planned growth |
| p99 dashboard query | Hits rollups for long ranges |
| Compaction/compression ratio | Often >90% |
| Chunk drop lag | Retention on schedule |

**Average lie:** Avg CPU 10% hides a 5-minute 100% spike if you only stored hourly averages.

---

## Compounding Effects & System Scale

Each new unbounded label multiplies series. Memory ≈ $c \times N_{\text{series}}$.

| Extra label cardinality | Effect |
| ---: | :--- |
| ×50 endpoints | Planned growth |
| ×1e6 user ids | SEV memory |

---

## Numbers Every Backend Engineer Must Know

| Fact | Number |
| :--- | :--- |
| Compression | often >90% / ~1–2 B/sample |
| Raw window example | 7 days |
| Rollup window example | 1 year hourly |
| Prometheus default retention | ~15 days |
| Avg-only downsample | hides spikes |

---

## Protocol & Deep Dive: Timescale Query

```sql
SELECT create_hypertable('cpu', 'time');
SELECT time_bucket('5 minutes', time) AS bucket, host,
       avg(usage) AS avg_cpu, max(usage) AS max_cpu
  FROM cpu
 WHERE time > now() - INTERVAL '1 hour'
 GROUP BY bucket, host
 ORDER BY bucket;
SELECT add_retention_policy('cpu', INTERVAL '7 days');
```

```mermaid
sequenceDiagram
    participant Scrape
    participant TSDB
    participant Dash
    Scrape->>TSDB: "append points to open chunk"
    Dash->>TSDB: "last hour → hot chunk"
    Dash->>TSDB: "last 90 days → continuous aggregate"
    Note over TSDB: "nightly DROP old chunks"
```

---

## Hierarchical Budgets & Capacity Sizing

| Tier | Policy |
| :--- | :--- |
| Raw | 7 days, 1-min |
| Hourly cagg | 1 year min/avg/max |
| Long-term | Optional colder storage |
| Labels | Bounded only |

---

## Top Engineering Mitigation Techniques

1. Bound label sets; put IDs in logs/traces.
2. Continuous aggregates / recording rules.
3. Retention via chunk drop.
4. Keep min/max/histograms with averages.
5. Always time-filter queries.
6. Alert on active series count.

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** SEV-1 · Prometheus OOM after deploy · paging storm 40 minutes.

**What Happened:** New metric labeled with raw `path` including user IDs → series cardinality exploded.

```mermaid
sequenceDiagram
    participant App
    participant Prom as "Prometheus"
    App->>Prom: "http_requests{path=/users/123/...}"
    Note over Prom: "millions of series"
    Prom--xProm: "OOM"
```

**Fix:** Bucket paths (`/users/:id`), drop high-card labels, cardinality governor in CI, alert on series delta.

---

## Multi-Language Production Code Tabs

````carousel
```go
// Go: Prometheus counter with bounded labels only
var reqs = prometheus.NewCounterVec(prometheus.CounterOpts{
    Name: "http_requests_total",
}, []string{"route", "code"}) // route = templated /users/:id — NOT raw URL
```

<!-- slide -->

```ts
// TypeScript: refuse high-cardinality label keys
const FORBIDDEN = new Set(["user_id", "request_id", "email", "url"]);
export function assertLabels(labels: Record<string, string>) {
  for (const k of Object.keys(labels)) {
    if (FORBIDDEN.has(k)) throw new Error(`high-cardinality label: ${k}`);
  }
}
```

<!-- slide -->

```python
# Python: estimate points/day
hosts, metrics, interval_s = 10_000, 20, 10
points_per_day = hosts * metrics * (86_400 // interval_s)
print(points_per_day, "points/day", points_per_day * 1.5 / 1e9, "GB/day @1.5B/sample")
```

<!-- slide -->

```csharp
// C#: downsample keep min/max/avg — never avg alone
public readonly record struct HourlyCpu(double Min, double Avg, double Max);
```
````

---

## Hands-On CLI Verification Workflows

```bash
python3 -c "print(10000*1440)  # points/day one metric"
python3 -c "print(10000*20*(86400//10))"  # 10s scrape, 20 metrics
```

---

## Common Mistakes to Avoid

- `user_id` / `request_id` / full URLs as labels.
- Keeping raw forever.
- `DELETE` billions of rows in plain Postgres.
- Downsample to average only.
- Long-range dashboards on raw points.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| Hypertable / chunk | Time-partitioned storage. |
| Downsampling | Coarser summaries. |
| Cardinality | Unique series count. |
| Retention | Drop policy for old chunks. |
| Recording rule / cagg | Precomputed rollups. |

---

## Complete 12 System Design Interview Q&As

### Basic Conceptual Questions (Q1–Q4)

<details>
<summary><strong>Q1: Why a TSDB instead of Postgres for metrics? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Time chunks, heavy compression, cheap chunk drops, downsampling, fast range aggregates. Postgres works small; Timescale adds TSDB features on SQL.

</details>

<details>
<summary><strong>Q2: What is downsampling? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Roll raw points into coarser summaries (1-min → hourly min/avg/max). Raw short window, summaries long window (~60× fewer history rows).

</details>

<details>
<summary><strong>Q3: Why is deleting old data cheap in a TSDB? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Drop whole time chunks (file op). Plain Postgres `DELETE` + bloat + vacuum over billions of rows.

</details>

<details>
<summary><strong>Q4: What is cardinality and why fear it? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Unique label combinations = series; each costs memory/index. Unbounded labels → OOM.

</details>

### Scenario-Based Architecture Questions (Q5–Q8)

<details>
<summary><strong>Q5: 10k servers, 20 metrics every 10s — points/day? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
≈1.7B points/day; ~2.6 GB/day compressed at 1.5 B/sample—fine for TSDB, painful as fat rows.

</details>

<details>
<summary><strong>Q6: Prometheus memory doubled after deploy. Check first? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Active series + which metric/labels grew. Unbounded label is usual; drop/bucket; put IDs in logs.

</details>

<details>
<summary><strong>Q7: 90-day dashboards slow. Fix? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Query continuous aggregate/hourly rollup; keep raw ~7 days; compress older chunks.

</details>

<details>
<summary><strong>Q8: Design retention for infra CPU metrics. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Raw 7d; hourly min/avg/max 1y; optional daily longer; alert on series count.

</details>

### Advanced & Tricky Interview Questions (Q9–Q12)

<details>
<summary><strong>Q9: Fine to downsample to hourly average only? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No—averages hide spikes (5 min at 100% in idle hour ≈ 8–10%). Keep min/max or histograms.

</details>

<details>
<summary><strong>Q10: Why not add more labels to make metrics “more useful”? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Labels multiply series; 10k×50=500k already; +1M-value label → millions. Bounded labels only.

</details>

<details>
<summary><strong>Q11: Timescale vs Prometheus vs Influx—how to choose? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Prometheus for pull infra metrics; Timescale when you want SQL/joins with app data; Influx for purpose-built high-ingest IoT. Cardinality rules apply to all.

</details>

<details>
<summary><strong>Q12: Can you use a TSDB as an event log for every user action? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Usually no if each event has unique IDs as labels/tags—that’s cardinality death. Use an event store/log system; metrics stay aggregated.

</details>

---

## Interview questions

> [!interview]
> **Why use a Time-Series Database instead of plain PostgreSQL for infrastructure metrics?**  
> TSDBs partition data into time chunks, apply columnar/delta compression (~1–2 B/sample), maintain automatic downsampling rollups, and expire old data by dropping whole chunk files. Plain Postgres suffers index bloat and vacuum storms when deleting billions of old metric rows (TimescaleDB adds these TSDB primitives on top of Postgres).

> [!interview]
> **What is high cardinality in a TSDB, and why does it crash Prometheus?**  
> Cardinality is the number of unique metric + label-value combinations (`series`). Each active series consumes index and head-block memory. Putting unbounded values like `user_id`, `request_id`, or unnormalized URLs into labels multiplies series from thousands to millions, causing OOM crashes.

> [!interview]
> **Why is downsampling to hourly averages (`avg` only) dangerous for alerting and capacity planning?**  
> A 5-minute 100% CPU spike inside an otherwise idle hour averages out to ~8%—making outages invisible in historical dashboards. Downsample to `min`, `avg`, and `max` (or quantile histograms) so peaks are preserved while cutting row count ~60×.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Time-Series Databases Quiz](/practice/quizzes/db-time-series-databases/).

<details>
<summary><strong>1. Why is deleting expired metrics cheap in a TSDB compared to `DELETE FROM metrics WHERE ts < ...` in plain Postgres?</strong></summary>

TSDBs expire data by dropping entire immutable time-chunk files/partitions (`O(1)` file unlink), avoiding row-by-row tombstones, dead tuples, and vacuum storms.
</details>

<details>
<summary><strong>2. What is the difference between a TimescaleDB continuous aggregate and a Prometheus recording rule?</strong></summary>

Both precompute coarser downsampled rollups (e.g., 1-minute raw points into hourly summaries) so long-range 90-day dashboards query fast rollups instead of scanning billions of raw points.
</details>

<details>
<summary><strong>3. Prometheus RSS memory doubled right after a deploy. What should you inspect first?</strong></summary>

Check active series count and which metric/label exploded—almost always a newly deployed unbounded label (like `user_id`, `trace_id`, or raw path). Drop/relabel it and move high-cardinality IDs to logs or traces.
</details>

<details>
<summary><strong>4. 10,000 servers emit 20 metrics every 10 seconds. Roughly how many points/day is that, and how much compressed storage does it take?</strong></summary>

$10,000 \times 20 \times 6/\text{min} \times 1,440\text{ min/day} \approx 1.73\text{ billion points/day}$. At ~1.5 B/sample compressed, that is ~2.6 GB/day.
</details>

<details>
<summary><strong>5. Why do 90-day dashboards time out even after you configured hourly downsampling?</strong></summary>

The dashboard query is still hitting the raw 10-second table/series instead of routing long time ranges to the hourly continuous aggregate or recording rule.
</details>

<details>
<summary><strong>6. Should you use a TSDB to store every individual user action with `user_id` and `request_id` as labels?</strong></summary>

No—unique IDs in metric labels cause cardinality explosion. Store individual user events in an event log/stream (Kafka, ClickHouse, or log store) and keep TSDB labels bounded.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Time-Series Databases — Master Cheat Sheet
> ### 1. Core Storage & Lifecycle
> - **Shape:** Append-heavy `(timestamp, bounded labels, value)` + time-range aggregates
> - **Storage:** Time chunks + columnar compression (~1–2 B/sample, >90% reduction)
> - **Retention:** `DROP` whole expired time chunks (never row-by-row `DELETE` over billions of rows)
>
> ### 2. Downsampling & Retention Ladder
> - **Raw (10s–1m):** Keep ~7 days for incident debugging
> - **Hourly rollup (`min/avg/max`):** Keep ~1 year (~60× fewer rows; `min/max` preserve spikes!)
>
> ### 3. Cardinality Control
> - **Safe labels:** `host`, `region`, `status_code`, normalized `route` template
> - **Fatal labels:** `user_id`, `request_id`, `email`, raw URLs (put these in logs/traces)
>
> ### 4. Interview Checklist
> - [ ] Keep metric labels strictly bounded and alert on active series count
> - [ ] Downsample with `min`, `avg`, `max` (never `avg`-only)
> - [ ] Route 30–90d dashboard queries to continuous aggregates / recording rules
> - [ ] Expire old data via chunk drops, not row `DELETE`s

---

## Free PDF notes

[SD-E-018.pdf](/notes/system-design/SD-E-018.pdf)

---

## Sources

- [TimescaleDB hypertables](https://docs.timescale.com/use-timescale/latest/hypertables/)
- [Prometheus best practices — metric/label names](https://prometheus.io/docs/practices/naming/)

---

## Next

Next up: [Lesson 19: Leader-Follower Replication](../19-leader-follower-replication/README.md).
