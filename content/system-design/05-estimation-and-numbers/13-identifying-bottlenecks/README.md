# Lesson 13: Identifying Bottlenecks: Find What Breaks First (50k Writes/s)

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 13 of 14** · Prerequisites: [Lesson 12: Architecture Diagrams](../12-architecture-diagrams/README.md)

> [!sixty]
> 1. **Rank every component on the critical path by `load / capacity`.** The highest utilization ratio (especially `>70%` or `>100%`) is what breaks first—widening anything else changes nothing.
> 2. **Look beyond CPU and disk to pools, locks, and hot keys.** An app tier at `56%` CPU still melts if the DB connection pool is at `360%` (`1,800 / 500`) or one celebrity shard takes all writes.
> 3. **Use the USE method (Utilization, Saturation, Errors).** Saturation (queue depth, run-queue length, connection wait) often exposes a bottleneck before raw CPU hits `100%`.
> 4. **Fixing one bottleneck immediately reveals the next.** After you shard the DB, consumer lag or downstream fan-out becomes the new narrowest pipe—always remeasure after each fix.
> 5. **Respect Amdahl's Law for serial work.** If `5%` of a request is strictly serial (global lock, single coordinator), max speedup is capped at `20×` no matter how many servers you add.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-013.pdf](/notes/system-design/SD-D-013.pdf)

## Roadmap

Finding bottlenecks before production does is a systematic exercise in comparing peak demand against real capacity at every hop on the critical path.

After this lecture you will be able to:
- Annotate every box on an architecture diagram with `peak_load / capacity` to rank what breaks first.
- Apply Brendan Gregg's USE method (Utilization, Saturation, Errors) to pinpoint hidden queues and pool exhaustion.
- Spot hot-partition / hot-key skew even when cluster-wide averages look healthy.
- Trace fan-out amplification (`20k feeds × 50 posts = 1M item reads/s`) to the true overloaded tier.
- Use Amdahl's Law ($1 / s$) to recognize when serial contention caps horizontal scaling.

> [!key]
> Identifying bottlenecks means computing `peak_load / capacity` for every resource on the critical path—including connection pools, locks, fan-out, and hot keys—fixing the tightest constraint first, and remeasuring as the bottleneck shifts.

---

## Words You'll Meet Today

| Word | Meaning |
| :--- | :--- |
| **Bottleneck** | Min capacity on the path. |
| **Saturation** | Load > capacity → queues. |
| **USE method** | Utilisation, Saturation, Errors. |
| **Hot partition** | One key/shard overload. |
| **Amdahl** | Serial fraction caps speedup. |

---

## Core Definition & Taxonomic Comparison

```mermaid
flowchart TD
    In["Peak Traffic<br/>50k writes/s"] --> App["App Tier<br/>20k / 36k = 56%"]
    App --> Cache["Cache Memory<br/>90% util (watch)"]
    App --> Pool["DB Connections<br/>1800 / 500 = 360% BOTTLENECK"]
    Pool --> DB["DB Disk Writes<br/>20% util"]

    style In fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    style App fill:#dcfce7,stroke:#16a34a,color:#14532d
    style Cache fill:#fef9c3,stroke:#ca8a04,color:#713f12
    style Pool fill:#fee2e2,stroke:#dc2626,stroke-width:3px,color:#7f1d1d
    style DB fill:#dcfce7,stroke:#16a34a,color:#14532d
```

| Term | Meaning | Example |
| :--- | :--- | :--- |
| **App CPU 56%** | Not limiting | 20k/36k |
| **DB conns 360%** | Bottleneck | 1800/500 |
| **Hot key** | Local bottleneck | Celebrity shard |

> [!model]
> **The Narrowest Pipe & Moving Target Model:** Throughput is capped by the single narrowest pipe (`max(load / capacity)`). Widening a 56%-busy app tier while DB connections are at 360% does nothing—and the moment you widen the DB pool, the next-narrowest pipe (cache, consumer lag, or network) becomes the new bottleneck.

> [!pitfall]
> **Trusting Cluster Averages & Ignoring Serial Locks:** A 10-shard cluster at `30%` average CPU can still be melting down on Shard 4 due to a single celebrity hot key. Similarly, by Amdahl's Law, even `5%` serial work (a global sequence lock) caps total speedup at `20×` regardless of server count.

---

## Component Anatomy & The Observability Gap

```text
 For each resource: peak_load / capacity → rank
 Fix highest → recompute → next bottleneck moves
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **App CPU 30%** | Not CPU-bound | Downstream saturation |
| **Average load** | Comfort | Peak path |
| **Total shard QPS** | Cluster OK | One hot partition |

---

## Mathematical Model & Worked Estimates

Path throughput $=\min_i C_i$.

Amdahl: speedup $\le 1/s$ for serial fraction $s$. If $s=0.05$, max $20\times$.

Fan-out: $20\,\mathrm{k}$ feed loads × 50 posts = **1 M** item reads/s unless batched/cached.

**Table:** app 56%, DB writes 20%, **DB conns 360%**, cache mem 90% → connections first.

---

## Metrics, Percentiles & Distributions

High CPU without saturation may still be OK at $p_{99}$; watch run-queue length, not only CPU %.

---

## Compounding Effects at Scale

Fixing one bottleneck reveals the next-narrowest. Adding app servers without fixing DB conns **worsens** the real bottleneck.

---

## Numbers Every Backend Engineer Must Know

| Signal | Suspect |
| :--- | :--- |
| Pool wait | Connections |
| Growing lag | Consumers/partitions |
| One shard 100% | Hot key |
| Serial lock | Amdahl cap |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant App
    participant Pool
    participant DB
    App->>Pool: checkout
    Pool-->>App: wait (exhausted)
    Note over App,DB: CPU fine · connections are the bottleneck
```

---

## Hierarchical Budgets & Capacity Sizing

| Resource | Flag if util |
| :--- | :--- |
| Any | >~70% risk |
| >100% | Hard bottleneck |
| Connections | servers × pool ≤ DB max |

---

## Top Engineering Mitigation Techniques

1. Load/capacity table. 2. USE method. 3. Fix highest ratio. 4. Watch hot keys. 5. Expect the next bottleneck.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-1:** 50k writes/s design; primary tops ~5–10k. Queues grew; app scale-out made it worse.

**Fix:** shard/batch/LSM; then consumer lag became next bottleneck—add partitions/consumers.

---

## Multi-Language Production Code Tabs

````carousel
```go
package bottle
import "fmt"
func Rank(res map[string][2]float64) {
	type pair struct{ name string; util float64 }
	var ps []pair
	for n, v := range res { ps = append(ps, pair{n, v[0] / v[1]}) }
	// sort by util desc in real code
	for _, p := range ps { fmt.Printf("%s %.0f%%\n", p.name, p.util*100) }
}
```

<!-- slide -->

```typescript
export function util(load: number, cap: number) { return load / cap; }
const res = {
  "app cpu": [20_000, 36_000],
  "db writes": [1_000, 5_000],
  "db conns": [1_800, 500],
  "cache mem": [130, 144],
};
console.log(Object.entries(res).sort((a,b)=> b[1][0]/b[1][1]-a[1][0]/a[1][1]));
```

<!-- slide -->

```python
res = {"app cpu": (20_000, 36_000), "db writes": (1_000, 5_000),
       "db conns": (1_800, 500), "cache mem": (130, 144)}
for name, (load, cap) in sorted(res.items(), key=lambda kv: -kv[1][0]/kv[1][1]):
    print(f"{name:10s} {load/cap:5.0%}")
```

<!-- slide -->

```csharp
public static double Util(double load, double cap) => load / cap;
// Amdahl: speedup <= 1 / s  if serial fraction s
```
````

---

## Hands-On CLI Verification

```bash
python -c "res={'app':(20000,36000),'dbw':(1000,5000),'conn':(1800,500)};
print(sorted({k:v[0]/v[1] for k,v in res.items()}.items(), key=lambda x:-x[1]))"
```

---

## Common Mistakes to Avoid

- Scaling the wrong tier.
- Using averages.
- Ignoring hot keys.
- Guessing vs measuring.
- Stopping after one fix.
- Forgetting fan-out multipliers.
- CPU-only USE.
- Ignoring locks/third-party limits.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Bottleneck** | Resource limiting end-to-end throughput. |
| **USE method** | Utilisation, Saturation, Errors per resource. |
| **Hot partition** | Skewed key overloading one shard. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. What is a bottleneck? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Resource limiting whole-system throughput—min capacity on the path.

</details>

<details>
<summary><strong>Q2. How find it in a design? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Peak load÷capacity per component; highest ratio wins.

</details>

<details>
<summary><strong>Q3. Production signals? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Saturation: CPU/disk maxed, pool exhausted, growing queue depth; USE.

</details>

<details>
<summary><strong>Q4. What is USE? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Utilisation, Saturation, Errors per resource.

</details>

<details>
<summary><strong>Q5. 50k writes/s, primary 5–10k — what? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
5–10× over: queue+batch, shard ~10 ways, or write-optimized store.

</details>

<details>
<summary><strong>Q6. Cluster fine, one shard 100%? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Hot partition—cache, salt keys, or dedicated capacity.

</details>

<details>
<summary><strong>Q7. After sharding, consumer lag grows? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Bottleneck moved—add consumers/partitions or batch writes.

</details>

<details>
<summary><strong>Q8. Latency high, app CPU 30% — where look? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
DB pools/locks, downstream, threads, network.

</details>

<details>
<summary><strong>Q9. CPU 95% but latency fine — bottleneck? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Not yet, but no headroom; watch run-queue.

</details>

<details>
<summary><strong>Q10. Feed 20k×50 posts — store load? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
1M item reads/s without batch/cache—fan-out hides the real tier.

</details>

<details>
<summary><strong>Q11. Why fixing one reveals another? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Next-narrowest becomes the min.

</details>

<details>
<summary><strong>Q12. 5% serial work — max speedup? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
20× by Amdahl, regardless of server count.

</details>

---

## Interview questions

> [!interview]
> **App tier CPU is at 30%, yet p99 latency is spiking badly. Where do you look first?**  
> Look for downstream and hidden saturation: exhausted DB connection pools, row/table locks, thread-pool queueing, a single hot cache/DB shard, or slow external APIs.

> [!interview]
> **You shard a database to fix write throughput, and immediately Kafka consumer lag starts climbing. Why?**  
> Bottlenecks shift when you widen the narrowest pipe: once the DB stops blocking, upstream traffic flows faster into the next constraint (consumer count, partition count, or unbatched writes). Always remeasure after every fix.

> [!interview]
> **If 5% of a request's execution is strictly serial (e.g., a global lock), what is the theoretical maximum speedup from adding servers?**  
> By Amdahl's Law (`1 / 0.05 = 20×`), you can never exceed `20×` speedup no matter how many thousands of cores or servers you add.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Identifying Bottlenecks Quiz](/practice/quizzes/est-identifying-bottlenecks/).

<details>
<summary><strong>1. How do you systematically find the primary bottleneck on an architecture diagram?</strong></summary>

Write `peak_load` and `capacity` next to every component on the critical path (including pools and links) and rank `load / capacity`—the highest ratio breaks first.
</details>

<details>
<summary><strong>2. What does the USE method stand for?</strong></summary>

**U**tilization, **S**aturation (queued work waiting for the resource), and **E**rrors—applied to every hardware and software resource.
</details>

<details>
<summary><strong>3. Why can a database cluster at 25% average CPU still drop requests?</strong></summary>

A **hot partition / hot key** (e.g., a celebrity account or viral item) can saturate 100% of one shard while the other shards sit nearly idle.
</details>

<details>
<summary><strong>4. A feed service handles 20,000 RPS, and each feed fetches 50 posts. What is the downstream post-store load without batching/caching?</strong></summary>

`20,000 × 50 = 1,000,000 item reads/s`—fan-out hides the true bottleneck tier.
</details>

<details>
<summary><strong>5. CPU is at 95% but p99 latency looks fine right now. Is it safe to ignore?</strong></summary>

No—you have almost zero headroom; watch CPU run-queue saturation, because any small burst will trigger steep queueing latency.
</details>

<details>
<summary><strong>6. How do you mitigate a hot partition bottleneck?</strong></summary>

Add a cache in front of hot reads, salt/split hot keys across multiple shards for writes/counters, or isolate heavy tenants onto dedicated capacity.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Identifying Bottlenecks — Master Cheat Sheet
> ### 1. Core Method
> - **Rank Critical Path:** `Bottleneck = max(peak_load / capacity)`
> - **USE Method:** Check **U**tilization, **S**aturation (queues), **E**rrors
> - **Amdahl's Law:** `Max_speedup = 1 / serial_fraction` (`5%` serial → `20×` cap)
>
> ### 2. Hidden Bottleneck Checklist
> - **Connection Pools:** `1,800 needed / 500 max = 360%` (breaks before disk)
> - **Hot Keys/Shards:** Averages hide 100%-busy single shards
> - **Fan-Out:** `20k RPS × 50 items = 1M reads/s` downstream
>
> ### 3. Iteration Loop
> - [ ] Annotate `load / capacity` on every box and pool
> - [ ] Fix the tightest constraint first (don't widen wide pipes)
> - [ ] Remeasure immediately—fixing one bottleneck reveals the next

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-013.pdf](/notes/system-design/SD-D-013.pdf).

---

## Sources

- [SD-D-013.pdf](/notes/system-design/SD-D-013.pdf).
- Brendan Gregg — USE method.

---

## Next

Next comes [Lesson 14: Identifying SPOFs](../14-identifying-spofs/README.md). See [the track overview](../README.md) for the whole series.
