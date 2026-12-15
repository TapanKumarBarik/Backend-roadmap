# Lesson 09: How Many Servers Do You Need? Capacity, 60% Target & N+2

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 9 of 14** · Prerequisites: [Lesson 08: Cache Sizing](../08-cache-sizing/README.md)

> [!sixty]
> 1. **Never plan to run servers at 100% capacity.** Compute `N = ceil(peak_RPS / (μ × 0.60))`, using a `60–70%` utilization target so bursts and GC pauses don't blow p99 latency.
> 2. **Measure per-instance capacity `μ` with a load test.** Guess `μ` only as a starting assumption; real capacity depends on CPU, RAM, GC, and downstream I/O waits.
> 3. **Add `N+2` spares for failures and rolling deploys.** One node can be down for maintenance/deploy while a second crashes unexpectedly—`N+1` leaves zero margin during a deploy.
> 4. **Spread across Availability Zones (`1.5×` for 3 AZs).** If one of 3 AZs goes dark, the remaining 2 AZs must carry 100% of peak load (`N / (z - 1)` per zone).
> 5. **Check downstream bottlenecks before adding app pods.** If an I/O-bound service is waiting on a DB capped at `5,000 RPS` or an exhausted connection pool, more app servers won't cut latency.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-009.pdf](/notes/system-design/SD-D-009.pdf)

## Roadmap

Converting peak RPS into a real server count requires balancing utilization headroom, rolling-deploy spares (`N+2`), Availability Zone failover, and downstream I/O limits.

After this lecture you will be able to:
- Calculate base server count from peak RPS, measured per-instance capacity `μ`, and a `60–70%` utilization target.
- Explain why `N+2` redundancy protects against simultaneous rolling deploys and unexpected node crashes.
- Size multi-AZ deployments (`N / (z - 1)` per zone, or `1.5×` across 3 AZs) to survive an entire zone outage.
- Distinguish CPU-bound from I/O-bound services so you don't add app pods when the DB or connection pool is the bottleneck.
- Avoid the `90%+` utilization cliff where queueing delay explodes.

> [!key]
> Server sizing divides peak RPS by usable per-instance capacity (`60–70%` of measured max), adds `N+2` spares for failures and deploys, distributes `1.5×` across 3 AZs for zone tolerance, and verifies downstream DB/pool limits.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Per-instance capacity** | Max RPS at SLO. | From load test. |
| **Utilization target** | Planned busy share. | 60–70%. |
| **N+2** | N + two spares. | Failure + deploy. |
| **AZ** | Failure domain. | Spread replicas. |
| **I/O-bound** | Wait on deps. | Pool/DB limits first. |

---

## Core Definition & Taxonomic Comparison

| Term | Meaning | Example |
| :--- | :--- | :--- |
| **100% capacity** | Limit RPS. | 1,000 rps/server |
| **Usable** | ×0.6. | 600 rps |
| **N+2** | +2. | 34 → 36 |
| **Zone tolerant** | n/(z−1) per zone. | 34 → 51 across 3 AZ |

> [!model]
> **The 3-Bridge Crossing Model:** If peak traffic needs 34 lanes across 3 bridges (AZs) and one bridge collapses, the remaining 2 bridges must each carry 17 lanes (`34 / 2`). That means provisioning 17 lanes per bridge (`51` total, or `1.5×` base) instead of `34 / 3`.

> [!pitfall]
> **Adding App Pods to Fix an I/O-Bound DB Bottleneck:** If your API servers spend 90% of request time waiting on a database capped at `5,000 RPS`, doubling app servers from 20 to 40 leaves latency flat—and can even crash the DB faster by opening twice as many connections. Fix the pool, cache, or DB first.

---

## Component Anatomy & The Observability Gap

```mermaid
flowchart TD
    Peak["Peak RPS (p99 Load)"] --> Base["N = Ceil(Peak / (Cap x 60% Target))"]
    Base --> Spare["Add N+2 Spares (Failure + Deploy)"]
    Spare --> AZ["Spread Across 3 AZs (Survive 1 AZ Loss)"]
    AZ --> Deps["Verify DB Pool & Downstream Limits"]

    classDef load fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef calc fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef safe fill:#dcfce7,stroke:#16a34a,color:#14532d

    class Peak load
    class Base calc
    class Spare,AZ,Deps safe
```

```text
 peak RPS ÷ (capacity × 0.6) → ceil → +N+2 → (optional) recompute for AZ loss
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **CPU %** | Compute pressure | Downstream saturation |
| **RPS/pod** | Offer rate | Uneven LB |
| **p99 latency** | SLO truth | Which resource queued |
| **Autoscale desired** | Reactive count | Floor for spikes |

---

## Mathematical Model & Worked Estimates

$$N=\left\lceil\frac{\lambda_{\mathrm{peak}}}{\mu\times u}\right\rceil,\ u\in[0.6,0.7]$$

Example: $\mu=1000$, $u=0.6$, $\lambda=20{,}000$ → $N=34$; N+2 → 36; 3 AZ zone loss → **51**.

| Target $u$ | Servers for 20k @ 1k | Headroom |
| :--- | ---: | :--- |
| 90% | 23 | almost none |
| 70% | 29 | moderate |
| 60% | 34 | common |
| 50% | 40 | costly comfort |

---

## Metrics, Percentiles & Distributions

Capacity is defined at the RPS where **$p_{99}$** crosses SLO—not where average CPU looks fine.

---

## Compounding Effects at Scale

Losing 1 of 3 AZs leaves 2/3 fleet → need ~1.5× baseline instances for full peak. Connection pools: servers × pool size can exceed DB `max_connections` before CPU does.

---

## Numbers Every Backend Engineer Must Know

| Rule | Value |
| :--- | :--- |
| Util target | 60–70% |
| Spares | N+2 |
| AZ factor (3 zones) | ~1.5× |
| Capacity source | load test |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant A as LB → API pods
    participant P as Pool
    participant DB
    A->>P: peak RPS → checkout conn
    P->>DB: query
    Note over A,DB: Scale app only after pools/DB can take N × load
```

---

## Hierarchical Budgets & Capacity Sizing

| Check | Formula |
| :--- | :--- |
| App count | peak/(μ×u) |
| Redundancy | +2 |
| AZ | ceil(N/(z-1))*z |
| Downstream | tightest limit wins |

---

## Top Engineering Mitigation Techniques

1. Load-test μ. 2. Apply 60% target. 3. N+2. 4. Multi-AZ. 5. Verify DB/pools/memory bind first.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-1:** Scaled API 2× for launch; latency unchanged—Postgres `max_connections` saturated (36×50 > 500).

**Fix:** PgBouncer; then recompute app count from real bottleneck.

---

## Multi-Language Production Code Tabs

````carousel
```go
package servers
import "math"
func Count(peak, perInst, target float64) int {
	return int(math.Ceil(peak / (perInst * target)))
}
func WithNPlus2(n int) int { return n + 2 }
func SurviveZoneLoss(n, zones int) int {
	per := int(math.Ceil(float64(n) / float64(zones-1)))
	return per * zones
}
```

<!-- slide -->

```typescript
export const count = (peak: number, per: number, target = 0.6) =>
  Math.ceil(peak / (per * target));
export const nPlus2 = (n: number) => n + 2;
export const surviveZone = (n: number, zones = 3) => {
  const per = Math.ceil(n / (zones - 1));
  return per * zones;
};
console.log(count(20_000, 1_000), nPlus2(34), surviveZone(34)); // 34 36 51
```

<!-- slide -->

```python
import math
peak, per_srv, target = 20_000, 1_000, 0.60
n = math.ceil(peak / (per_srv * target))
print(n, n + 2)
zones = 3
print(math.ceil(n / (zones - 1)) * zones)
```

<!-- slide -->

```csharp
public static class ServerCount {
  public static int Need(double peak, double per, double target = 0.6) =>
    (int)Math.Ceiling(peak / (per * target));
  public static int NPlus2(int n) => n + 2;
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "import math; n=math.ceil(20000/(1000*0.6)); print(n,n+2,math.ceil(n/2)*3)"
```

---

## Common Mistakes to Avoid

- Blog μ not load-tested.
- Planning 90–100% util.
- No N+2.
- Single AZ.
- Scaling app ignoring DB.
- CPU-only view of I/O-bound services.
- No floor capacity under autoscale.
- Ignoring connection math.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Utilization target** | Planned fraction of capacity in use at peak. |
| **N+2** | Capacity for N plus two spares. |
| **Headroom** | Spare for spikes/GC/imbalance. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How many servers for 20k RPS? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Load-test μ, divide peak by μ×0.6, add N+2, consider AZ.

</details>

<details>
<summary><strong>Q2. Why 60–70% util? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Queueing delay rises near saturation; headroom for spikes/GC/LB skew.

</details>

<details>
<summary><strong>Q3. How do you find one instance's capacity? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Ramp load test until p99 breaches SLO—that RPS is μ.

</details>

<details>
<summary><strong>Q4. What does N+2 mean? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Tolerate one failure while another instance is deploying/maintained.

</details>

<details>
<summary><strong>Q5. 12k peak, 1k rps/pod limit — pods? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
At 60%: 20; N+2→22; 3 AZ tolerant→30.

</details>

<details>
<summary><strong>Q6. Service mostly waits on DB — how to scale? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
I/O-bound: fix pools/DB first; async I/O; don't just add CPU pods.

</details>

<details>
<summary><strong>Q7. Peak 50k, μ=500, u=0.6? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
300 usable → 167 +2 ≈ 169.

</details>

<details>
<summary><strong>Q8. Survive AZ failure with 3 zones? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Provision ~1.5× so remaining two zones carry peak.

</details>

<details>
<summary><strong>Q9. Why can zone tolerance need ~50% more instances? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Lose 1/3 capacity; each remaining zone needs half of N.

</details>

<details>
<summary><strong>Q10. Added servers, latency flat — why? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Bottleneck elsewhere (DB, cache, pool, dependency).

</details>

<details>
<summary><strong>Q11. Why not run at 90%? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Steep queueing; small bursts → large latency spikes.

</details>

<details>
<summary><strong>Q12. DB caps at 5k rps — app tier size? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Irrelevant beyond what DB can take; scale/cache DB path first.

</details>

---

## Interview questions

> [!interview]
> **You have 50,000 peak RPS, each server handles `μ = 500` RPS at SLO, and you target 60% utilization. How many servers do you need with `N+2`?**  
> Usable capacity per server is `500 × 0.60 = 300 RPS`. `ceil(50,000 / 300) = 167` servers, plus `2` spares = `169` servers (and `~250` across 3 AZs for full zone-loss tolerance).

> [!interview]
> **Why does 3-AZ zone tolerance require ~50% more instances than single-zone `N`?**  
> If 1 of 3 zones fails, you lose 1/3 of your fleet. To ensure the remaining 2 zones still provide `N` capacity, each zone must hold `N / 2` instances, totaling `3 × (N / 2) = 1.5 × N`.

> [!interview]
> **You doubled the application server fleet, yet p99 latency barely moved. What is the most likely reason?**  
> The service is I/O-bound and bottlenecked downstream (database CPU/locks, exhausted connection pool, cache hot key, or external API rate limit), not on app server CPU.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Server Capacity & N+2 Quiz](/practice/quizzes/est-how-many-servers-capacity-n-2/).

<details>
<summary><strong>1. Why target 60–70% utilization at peak instead of 90–95%?</strong></summary>

Because queueing wait scales as `1/(1-ρ)`: at 90%+, tiny traffic bursts or GC pauses trigger steep p99 latency spikes and cascading timeouts.
</details>

<details>
<summary><strong>2. What is the difference between N+1 and N+2 redundancy?</strong></summary>

`N+1` survives 1 failure; `N+2` survives 1 node down for a rolling deploy/maintenance *plus* 1 unexpected crash at the same time.
</details>

<details>
<summary><strong>3. If N = 34 servers are needed for peak load, how many total servers do you provision across 3 AZs to survive a full AZ outage?</strong></summary>

Each surviving pair of AZs needs 34 servers (`17` per AZ), so `17 × 3 = 51` servers total (`1.5×`).
</details>

<details>
<summary><strong>4. If a database caps at 5,000 RPS, how does that affect your app-tier server count?</strong></summary>

Adding app servers beyond what can drive 5,000 DB RPS is pointless (and risks connection-pool exhaustion); you must cache, optimize queries, or scale the DB first.
</details>

<details>
<summary><strong>5. How do you determine `μ` (per-instance capacity at SLO)?</strong></summary>

By running a realistic load test against one instance (with production-like DB/cache latencies) and measuring the max RPS before p99 latency breaches the SLO.
</details>

<details>
<summary><strong>6. How should you scale an I/O-bound service that spends 90% of its time waiting on downstream calls?</strong></summary>

Fix downstream bottlenecks (connection pools, caching, DB replicas), use async/non-blocking I/O, and batch calls rather than blindly adding CPU-heavy pods.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Server Capacity, 60% Target & N+2 — Master Cheat Sheet
> ### 1. Core Formulas
> - **Usable Capacity:** `μ_usable = μ_max × 0.60` (60–70% target)
> - **Base Fleet:** `N = ceil(Peak_RPS / μ_usable)`
> - **With Spares:** `N + 2` (survives rolling deploy + crash)
> - **3-AZ Zone Tolerant:** `3 × ceil(N / 2) ≈ 1.5 × N`
>
> ### 2. Bottleneck Rules
> - **CPU-Bound:** Adding app servers scales RPS linearly
> - **I/O-Bound:** Check DB QPS, connection pools, and downstream limits first
> - **90%+ Utilization:** Danger zone—queueing delay explodes
>
> ### 3. Sizing Checklist
> - [ ] Load-test `μ` at target p99 SLO
> - [ ] Apply 60–70% utilization target and `N+2` spares
> - [ ] Provision `N/(z-1)` per zone across `z` AZs
> - [ ] Verify memory, file descriptors, and DB connection pool limits

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-009.pdf](/notes/system-design/SD-D-009.pdf).

---

## Sources

- [SD-D-009.pdf](/notes/system-design/SD-D-009.pdf).
- Google SRE capacity planning.

---

## Next

Next comes [Lesson 10: Growth Projections](../10-growth-projections/README.md). See [the track overview](../README.md) for the whole series.
