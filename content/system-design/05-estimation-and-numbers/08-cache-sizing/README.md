# Lesson 08: Cache Sizing: Working Set, the 80/20 Rule & Redis Nodes

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 8 of 14** · Prerequisites: [Lesson 07: Bandwidth Estimation](../07-bandwidth-estimation/README.md)

> [!sixty]
> 1. **Size for the hot working set, not all historical data.** Apply the 80/20 rule: caching the hottest `~20%` of daily active keys often captures `~80%+` of read traffic.
> 2. **Add +50% per-key memory overhead for small values.** Redis pointers, hash table metadata, TTLs, and allocator fragmentation easily add 50% on top of raw payload bytes.
> 3. **Leave ~25% RAM headroom (`usable = RAM × 0.75`).** Never fill Redis to 100%—background RDB/AOF forks (`copy-on-write`) and fragmentation need spare memory.
> 4. **Multiply primaries by 2× (or more) for HA replicas.** Then verify throughput: each Redis primary handles roughly `~100k ops/s` (`10^5`).
> 5. **Guard against cold-cache failover and hot-key CPU.** A 99% hit rate hides a DB that will melt on cache flush; watch single-key skew even when cluster RAM looks fine.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-008.pdf](/notes/system-design/SD-D-008.pdf)

## Roadmap

Sizing a cache cluster means balancing memory footprint, fork headroom, replication, and per-node ops/s—not just multiplying key count by value bytes.

After this lecture you will be able to:
- Distinguish total stored data from the daily working set and the hot 20% subset.
- Calculate Redis memory requirements including `+50%` per-key metadata/fragmentation overhead.
- Compute primary node count using `75%` usable RAM headroom (`RAM × 0.75`) plus HA replicas.
- Cross-check node count against per-node throughput (`~100k ops/s` per Redis node).
- Prevent cold-cache stampedes on failover and single-hot-key CPU saturation.

> [!key]
> Cache sizing estimates the hot working set (often 20% of daily keys), adds per-key overhead (~50%) and fork/fragmentation headroom (~25%), scales for replicas, and verifies per-node ops/s and hot-key skew.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Working set** | Data touched in a window. | ≪ total data. |
| **80/20** | Hot fraction heuristic. | Size for hot keys. |
| **Per-key overhead** | Redis pointers/TTL/frag. | Often +50% small values. |
| **Usable RAM** | After ~25% headroom. | Fork/snapshot safety. |
| **Ops/s per node** | ~1e5 Redis ballpark. | Throughput check. |

---

## Core Definition & Taxonomic Comparison

| Term | Meaning | Example |
| :--- | :--- | :--- |
| **Total data** | All links ever. | Years of rows. |
| **Working set** | Read today. | 100 M distinct. |
| **Hot set** | ~20% of WS. | 20 M entries. |

> [!model]
> **The Coffee Shop Counter vs. Warehouse:** You don't put every coffee bean in the warehouse onto the front counter (total dataset). You put the top 20% of drinks people order today (hot working set) within arm's reach, leaving 25% counter space clear so baristas don't collide during a rush.

> [!pitfall]
> **Filling RAM to 100% & Ignoring Cold-Cache Failover:** Filling a 64 GB Redis node to 62 GB causes OOM crashes during `BGSAVE` copy-on-write forks or eviction storms. Worse, if your DB is only sized for the 1% cache miss rate, a cold cache restart will instantly melt the database.

---

## Component Anatomy & The Observability Gap

```mermaid
flowchart TD
    Total["Total Dataset -> Working Set"] --> Hot["Hot 20% Keys (80/20 Rule)"]
    Hot --> Entry["x (Entry Size + 50% Overhead)"]
    Entry --> Headroom["+ 25% RAM Headroom (Fork/Frag)"]
    Headroom --> Final["Primaries (RAM/Node) -> x2 Replicas + Ops/s"]

    classDef data fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef size fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef cluster fill:#dcfce7,stroke:#16a34a,color:#14532d

    class Total,Hot data
    class Entry,Headroom size
    class Final cluster
```

```text
 total ⊃ working set ⊃ hot 20% → × bytes/entry (+overhead) → × headroom → ÷ usable/node → primaries ×2 replicas
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **Used memory** | RSS | Fragmentation / fragmentation ratio |
| **Hit rate** | Effectiveness | Skew / hot key CPU |
| **Evictions** | Pressure | Wrong maxmemory policy |
| **Ops/s** | Throughput | Single-thread hotspot |

---

## Mathematical Model & Worked Estimates

**URL shortener:** WS 100 M distinct; hot 20 M; 500 B + overhead → ~800 B; $20\,\mathrm{M}\times 800\,\mathrm{B}=16\,\mathrm{GB}$. Upper bound 200 M × 800 B = **160 GB**.

64 GB node → ~48 GB usable (25% free): $160/48\approx 3.3$ → **4 primaries**; +1 replica each → **8 nodes**.

Throughput: 1 B redirects/day ≈ 12k/s avg; peak higher—still ≪ 4 × ~100k ops/s.

---

## Metrics, Percentiles & Distributions

Hit rate $p_{50}$ keys ≠ traffic: measure byte/request hit ratio under peak; cold start hit rate can be ~0.

---

## Compounding Effects at Scale

Without headroom, Redis RDB fork copy-on-write doubles RAM briefly → OOM killer → stampede to DB.

---

## Numbers Every Backend Engineer Must Know

| Item | Value |
| :--- | :--- |
| Hot fraction | ~20% (often more skewed) |
| Small-value overhead | +~50% |
| RAM headroom | ~25% |
| Redis ops/s / node | ~1e5 order |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant API
    participant Redis
    participant DB
    API->>Redis: GET
    alt hit
      Redis-->>API: value
    else miss
      API->>DB: load
      API->>Redis: SETEX
    end
```

---

## Hierarchical Budgets & Capacity Sizing

| Memory budget | Rule |
| :--- | :--- |
| Data | hot entries × size |
| Overhead | ×1.5 small KV |
| Headroom | /0.75 usable |
| HA | ×2 for replicas |

---

## Top Engineering Mitigation Techniques

1. Size hot WS. 2. Add overhead+headroom. 3. Shard primaries. 4. Replicas. 5. Validate ops/s. 6. Measure real skew.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-1:** Cache undersized → hit rate collapsed from 95%→40% → DB primary CPU red.

**Fix:** expand to working-set hot set math; add nodes; protect with request coalescing.

---

## Multi-Language Production Code Tabs

````carousel
```go
package cache
import "math"
func HotEntries(workingSet float64, hotFrac float64) float64 { return workingSet * hotFrac }
func MemGB(entries, bytesPer float64) float64 { return entries * bytesPer / 1e9 }
func Nodes(needGB, usablePerNode float64) int {
	return int(math.Ceil(needGB / usablePerNode))
}
```

<!-- slide -->

```typescript
export const hot = (ws: number, frac = 0.2) => ws * frac;
export const memGB = (entries: number, bytes: number) => (entries * bytes) / 1e9;
export const nodes = (need: number, usable: number) => Math.ceil(need / usable);
console.log(memGB(hot(100e6), 800), nodes(160, 48)); // 16, 4
```

<!-- slide -->

```python
hot = 100e6 * 0.2
mem = hot * 800 / 1e9  # 16 GB conservative upper: 200e6*800
print(mem, 200e6*800/1e9)
usable = 64 * 0.75
import math
print(math.ceil(160 / usable))  # 4 primaries
```

<!-- slide -->

```csharp
public static class CacheSize {
  public static double Hot(double ws, double frac = 0.2) => ws * frac;
  public static double MemGb(double entries, double bytes) => entries * bytes / 1e9;
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "import math; print(20e6*800/1e9, math.ceil(160/(64*0.75)))"
```

---

## Common Mistakes to Avoid

- Caching all data.
- Ignoring Redis overhead.
- Filling RAM to 100%.
- No replicas.
- Ignoring ops/s limit.
- Not measuring skew.
- One giant key.
- Forgetting cold-cache DB load.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Working set** | Keys/bytes accessed in a period. |
| **Hit rate** | Fraction of reads served from cache. |
| **maxmemory** | Redis cap triggering evictions. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How do you size a cache? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Working set → hot fraction → bytes+overhead → headroom → nodes; check ops/s.

</details>

<details>
<summary><strong>Q2. What is the working set? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Data actually read in a period—usually ≪ total stored data.

</details>

<details>
<summary><strong>Q3. Why 80/20? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
~20% of items get ~80% of traffic; cache the hot part.

</details>

<details>
<summary><strong>Q4. Why leave ~25% RAM free? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Spikes, fragmentation, Redis fork CoW during snapshots.

</details>

<details>
<summary><strong>Q5. URL shortener: 100 M distinct/day, 20% hot, 800 B — memory? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
16 GB hot; maybe size toward 160 GB upper bound.

</details>

<details>
<summary><strong>Q6. 160 GB on 64 GB nodes — how many? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
~48 GB usable → 4 primaries; ×2 with replicas → 8.

</details>

<details>
<summary><strong>Q7. 1 B redirects/day — is Redis throughput OK? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
~12k/s avg; few nodes at ~100k ops/s each are fine.

</details>

<details>
<summary><strong>Q8. What if traffic is more skewed than 80/20? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Even smaller hot set may suffice—measure; watch hot-key CPU.

</details>

<details>
<summary><strong>Q9. Why can small values need +50% overhead? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Per-key pointers, TTL, allocator fragmentation dominate tiny payloads.

</details>

<details>
<summary><strong>Q10. Cache hit 99% but DB melts after failover — why? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Cold cache; size DB for miss storm or warm before cutover.

</details>

<details>
<summary><strong>Q11. Memory OK but p99 spikes — cause? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Single hot key / single-threaded command / eviction storms.

</details>

<details>
<summary><strong>Q12. Must you cache 100% of the working set? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No—hot fraction with high hit rate beats storing lukewarm keys.

</details>

---

## Interview questions

> [!interview]
> **You need to cache 160 GB of hot data (including overhead) on 64 GB Redis nodes. How many nodes do you provision?**  
> With 25% headroom, each 64 GB node has `~48 GB` usable RAM (`64 × 0.75`). `ceil(160 / 48) = 4` primaries, and with 1 replica per primary for HA, `4 × 2 = 8` total nodes.

> [!interview]
> **Your cache has a 99% hit rate, yet the database melts right after a cache failover. Why?**  
> A cold cache drops the hit rate from 99% to 0%, sending $100\times$ normal read traffic to the database (a thundering herd). Mitigate by pre-warming before cutover, using request coalescing (`singleflight`), and keeping DB headroom or rate limiting.

> [!interview]
> **Redis memory usage is only at 40%, yet p99 latency spikes badly. What is happening?**  
> Typically a single hot key hitting one shard's single-threaded event loop, an `O(N)` command (like `KEYS *` or huge `LRANGE`), or an eviction/fork stall.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Cache Sizing Quiz](/practice/quizzes/est-cache-sizing/).

<details>
<summary><strong>1. Why don't you size a cache to hold 100% of your total historical database?</strong></summary>

Most workloads follow a power-law/80-20 distribution where ~20% of the daily working set generates ~80%+ of reads; caching cold historical rows wastes expensive RAM.
</details>

<details>
<summary><strong>2. Why can small cached values require +50% memory overhead in Redis?</strong></summary>

Per-key metadata (dict entries, pointers, SDS headers, TTL fields) and jemalloc fragmentation take fixed bytes per key, which dominate tiny payloads.
</details>

<details>
<summary><strong>3. If a Redis node has 64 GB of physical RAM, how much usable data should you target?</strong></summary>

`~48 GB` (`75%` of RAM), leaving 25% headroom for copy-on-write snapshots/forks and fragmentation.
</details>

<details>
<summary><strong>4. What is the ballpark throughput capacity of a single Redis primary node?</strong></summary>

Roughly `~100,000 ops/s` (`10^5` ops/s) for simple `GET`/`SET` commands—always cross-check throughput in addition to RAM.
</details>

<details>
<summary><strong>5. If 160 GB of hot data requires 4 primaries on 64 GB nodes, how many total nodes are needed for high availability?</strong></summary>

`8 nodes` (4 primaries + 4 replicas, i.e., `× 2`).
</details>

<details>
<summary><strong>6. What happens if traffic is even more skewed than 80/20 (e.g., 99/1)?</strong></summary>

An even smaller hot set achieves high hit rates, but you must watch single-shard/hot-key CPU saturation and consider local L1 caching or key replication.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Cache Sizing — Master Cheat Sheet
> ### 1. Step-by-Step Sizing Formula
> 1. **Working Set → Hot Set:** `Hot_keys = Working_set × 0.20` (80/20 rule)
> 2. **Memory Needed:** `Hot_RAM = Hot_keys × (value_bytes × 1.5)` (+50% overhead)
> 3. **Primaries:** `Primaries = ceil(Hot_RAM / (Node_RAM × 0.75))` (25% headroom)
> 4. **Total Nodes:** `Primaries × (1 + replicas)` (usually `× 2`)
>
> ### 2. Throughput & Failure Checks
> - **Ops/s Check:** `~100k ops/s` per Redis primary
> - **Cold Cache:** Pre-warm or coalesce (`singleflight`) so DB doesn't melt on miss storm
> - **Hot Key:** Replicate hot keys or add L1 in-process cache for read-only hot items
>
> ### 3. Sizing Checklist
> - [ ] Size for hot working set, not total warehouse
> - [ ] Include `+50%` per-key overhead and `25%` RAM headroom
> - [ ] Verify both RAM capacity and `ops/s` per shard

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-008.pdf](/notes/system-design/SD-D-008.pdf).

---

## Sources

- [SD-D-008.pdf](/notes/system-design/SD-D-008.pdf).

---

## Next

Next comes [Lesson 09: How Many Servers Do You Need?](../09-how-many-servers-do-you-need-capacity-60-target-n-2/README.md). See [the track overview](../README.md) for the whole series.
