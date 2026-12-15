# Lesson 14: Autoscaling Explained — Which Metric? (CPU vs RPS vs Queue Depth)

<!-- hero: hld -->
**Track 06: Load Balancing · Lesson 14 of 14** · Prerequisites: [Lesson 13: Blue-Green & Canary Releases](../13-blue-green-deployments-canary-releases-with-weighted-traffic/README.md), [Lesson 10: Load Shedding & Traffic Shaping](../10-load-shedding-traffic-shaping/README.md)

> [!sixty]
> 1. **Scale on the bottleneck signal, not CPU blindly.** CPU works for compute-bound services, but I/O-bound APIs saturate threads/connections long before CPU hits 70%—scale those on RPS/concurrency per pod, and scale async workers on queue depth.
> 2. **Scale up fast, scale down slow.** Use a ~0 s scale-up stabilization window to catch spikes, and a ~300 s scale-down stabilization window to prevent flapping.
> 3. **Combine reactive, scheduled, and predictive scaling.** Reactive HPA lags behind boot time; pre-warm before known 9 a.m. peaks (scheduled/predictive) and use warm pools to cut instance startup lag.
> 4. **Never scale into a database wall.** Cap `maxPods <= DB_conn_budget / conns_per_pod`—adding 100 app pods in front of a saturated database only multiplies connection exhaustion and query contention.
> 5. **Autoscaling adds more of what you already have.** It cannot fix a slow query, N+1 loop, or lock contention—it only scales healthy horizontal bottlenecks.

> [!TIP]
> **Free PDF Notes:** [Download SD-G-014.pdf](/notes/system-design/SD-G-014.pdf) · [Phase 3 Notes (PDF)](/notes/system-design/Phase3_Caching_Scaling_Traffic_Notes.pdf)

## Roadmap

Autoscaling closes the loop between load balancing and capacity, but picking the wrong metric or forgetting downstream limits turns elastic scaling into an expensive outage amplifier.

After this lecture you will be able to:
- Select the right autoscaling metric (CPU, RPS/concurrency per instance, queue depth, or latency) for compute-bound, I/O-bound, and async worker workloads.
- Compute target replica counts using the HPA formula ($\text{desired} = \lceil \text{current} \times \text{metric} / \text{target} \rceil$) and queue-depth sizing.
- Prevent thrashing/flapping with asymmetric scale-up (`~0 s`) vs scale-down (`~300 s`) stabilization windows.
- Cap `maxReplicas` against downstream database connection budgets ($\text{maxPods} \le \text{DB\_conn\_budget} / \text{conns\_per\_pod}$).
- Combine reactive scaling (HPA/KEDA) with scheduled/predictive pre-warming and warm pools for slow-booting workloads.

> [!key]
> Effective autoscaling matches the scaling signal to the true bottleneck (CPU for compute, RPS/concurrency for I/O APIs, queue depth for workers), scales up fast and down slowly, combines reactive with scheduled/predictive pre-warming, and caps `maxReplicas` before exhausting downstream databases.

> [!model]
> **Mental Model — Highway Toll Booths:** Scaling an I/O-bound API on CPU is like opening more highway toll booths only when the toll clerks start sweating—if the clerks are just waiting on a slow credit-card terminal (downstream DB), traffic backs up for miles while the clerks sit at 20% CPU. Count cars in line (concurrency/RPS) and make sure the highway bridge ahead (database) can actually hold the extra lanes.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Autoscaling** | Automatic add/remove of instances/pods. | Match capacity to demand. |
| **Target tracking** | Keep a metric near a target. | 60% CPU or 50 RPS/pod. |
| **HPA** | Kubernetes Horizontal Pod Autoscaler. | `desired = ceil(current × metric/target)`. |
| **Scheduled scaling** | Scale at known times. | Pre-warm before 9 a.m. peak. |
| **Predictive scaling** | Forecast-based pre-scale. | Learns weekly patterns. |
| **Cooldown / stabilization** | Wait before reversing a scale action. | Stops flapping. |
| **KEDA** | Event-driven autoscaler. | Scale workers on queue depth; scale to zero. |
| **Warm pool** | Pre-initialized spare instances. | Cuts boot lag. |

---

## Visual Mental Models & Architecture

### Everyday Picture: Checkout Lanes

Autoscaling adds checkout lanes when the queue gets long. Choose the right signal (queue length, not how tired cashiers look), accept that lanes take time to open, and do not open/close so often you waste more than you save.

```mermaid
flowchart TD
    M["Metric: RPS / concurrency / queue / CPU"] --> S["Scaler HPA/KEDA/ASG"]
    S --> U["Scale up fast"]
    S --> D["Scale down slow"]
    U --> W["Warm-up: caches, pools"]
    D --> F["Avoid flap"]
```

---

## Core Definition & Taxonomic Comparison

| Service type | Best signal | Why |
| :--- | :--- | :--- |
| **CPU-bound compute** | CPU utilization | CPU tracks work (image resize) |
| **I/O-bound API** | RPS or concurrent requests/instance, or latency | CPU stays low while waiting on DB |
| **Queue workers** | Queue depth per worker | Directly measures backlog |
| **Memory-heavy** | Memory or custom | CPU may not rise before OOM |

| Mode | Meaning | Weakness |
| :--- | :--- | :--- |
| **Reactive** | React after metric moves | Lag: boot + warm-up minutes |
| **Scheduled** | Fixed times for known peaks | Misses surprises |
| **Predictive** | Learns patterns, scales ahead | Needs history; still keep reactive safety net |

---

## Component Anatomy & The Observability Gap

### Target Tracking Loop

1. Pick target (e.g. 60% CPU or 100 req/instance).
2. Compute desired replicas.
3. Respect min, max, cooldown.
4. New instances boot and warm—scale earlier or pre-scale for known events.

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| CPU average | Easy HPA signal | I/O saturation with low CPU |
| Replica count rising | "Scaling works" | DB connection storms |
| Scale-to-zero idle | Cost win | Cold-start on first request |
| Metrics to add | RPS/pod, concurrency/pod, queue lag, scale actions, downstream pool waits, boot time | CPU-only dashboards |

---

## Mathematical Model: HPA Desired Replicas

$$\text{desired} = \left\lceil \text{current} \times \frac{\text{metric}}{\text{target}} \right\rceil$$

**Example:** 10 pods at 90% CPU, target 60%:

$$\text{desired} = \lceil 10 \times 90/60 \rceil = \lceil 15 \rceil = 15$$

For queue workers with target depth $d$ messages/pod and backlog $Q$:

$$\text{desired} = \left\lceil \frac{Q}{d} \right\rceil$$

| $Q$ | $d=20$ | desired |
| :--- | :--- | :--- |
| 0 | 20 | 0 (if scale-to-zero allowed) |
| 200 | 20 | 10 |
| 1000 | 20 | 50 |

---

## Metrics, Percentiles & Worked Example

KEDA + Celery: target 20 jobs/worker. 1000 jobs arrive → scale toward 50 workers; drain → scale down; empty → zero.

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: api }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: api }
  minReplicas: 4
  maxReplicas: 60
  metrics:
  - type: Pods
    pods:
      metric: { name: http_requests_per_second }
      target: { type: AverageValue, averageValue: "50" }
  behavior:
    scaleUp:   { stabilizationWindowSeconds: 0 }
    scaleDown: { stabilizationWindowSeconds: 300 }
```

---

## Compounding Effects at Scale

App tier scales $N \to kN$ while each pod opens $c$ DB connections:

$$\text{DB connections} \approx kN \cdot c$$

If this exceeds `max_connections`, health checks fail → scaler adds **more** pods → death spiral.

Latency-based scaling without stabilization oscillates: high latency → add pods → overshoot → remove → latency spike → repeat (**flapping**).

---

## Numbers Every Backend Engineer Must Know

| Rule | Value |
| :--- | :--- |
| Scale up | Fast (stabilization ~0) |
| Scale down | Slow (e.g. 300 s window) |
| Min replicas | ≥ 2–4 for HA even at night |
| Max replicas | Hard cap vs cost/DB |
| Boot + warm | Often 1–5+ minutes |
| CPU target | ~50–70% if CPU-bound |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant HPA
    participant Pods
    participant DB

    Note over Pods: traffic spike RPS
    HPA->>Pods: scale 10 → 80
    Pods->>DB: 80 × 20 = 1600 conns
    Note over DB: max_connections=500
    DB-->>Pods: refuse connections
    Pods-->>HPA: fail health checks
    HPA->>Pods: scale even more
```

Remember the whole system: scale-to-zero means cold start; new instances need warm caches and pools; autoscaling cannot fix a bottleneck elsewhere.

---

## Hierarchical Budgets & Capacity Sizing

| Tier | Scaling constraint |
| :--- | :--- |
| Edge / LB | Target group registration lag |
| App pods | HPA metric + min/max |
| Connection pooler | Caps DB fan-out |
| Database | Vertical / read replicas / sharding—often the real limit |
| Workers | KEDA queue depth; scale to zero OK for async |

Derive `maxReplicas` from downstream capacity: $\max \le \lfloor \text{DB_conn_budget} / c_{\text{per_pod}} \rfloor$.

---

## Top Engineering Mitigation Techniques

1. Scale on RPS/concurrency/queue—not CPU alone for I/O APIs.
2. Combine reactive + scheduled + predictive.
3. Fast up, slow down; cooldowns against flap.
4. Warm pools / prebaked images.
5. Connection poolers + max replica caps.
6. Load-test scale-out path end-to-end.
7. Pair with load shedding for spikes faster than boot time ([lesson 10](../10-load-shedding-traffic-shaping/README.md)).

---

## Production War Story (SEV-1): Scaling Into a Wall

**Severity & Impact:** API outage during traffic spike; autoscaling amplified failure.

**What Happened:** Scaled on CPU from 10→80 instances; each opened 20 DB connections → 1600 against limit 500; DB refused; health checks failed; scaler added more.

**RCA:** Scaling one tier moved the bottleneck; no max tied to DB capacity.

**The Fix:** Connection pooler; max instance count from DB budget; scale on concurrency/pod; load-test scale-out.

---

## Multi-Language Production Code Tabs

Desired-replica calculator + DB-aware max cap + simple flap-resistant controller sketch.

````carousel
```go
package autoscaling

import "math"

func Desired(current int, metric, target float64) int {
	if target <= 0 || current <= 0 {
		return current
	}
	return int(math.Ceil(float64(current) * metric / target))
}

func Clamp(n, min, max int) int {
	if n < min {
		return min
	}
	if n > max {
		return max
	}
	return n
}

func MaxReplicasFromDB(dbConnBudget, connsPerPod int) int {
	if connsPerPod <= 0 {
		return 0
	}
	return dbConnBudget / connsPerPod
}

func DesiredFromQueue(backlog, perPod int) int {
	if perPod <= 0 {
		return 0
	}
	return int(math.Ceil(float64(backlog) / float64(perPod)))
}
```
<!-- slide -->
```typescript
export function desired(current: number, metric: number, target: number): number {
  if (target <= 0 || current <= 0) return current;
  return Math.ceil(current * (metric / target));
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function maxReplicasFromDb(dbConnBudget: number, connsPerPod: number): number {
  if (connsPerPod <= 0) return 0;
  return Math.floor(dbConnBudget / connsPerPod);
}

export function desiredFromQueue(backlog: number, perPod: number): number {
  if (perPod <= 0) return 0;
  return Math.ceil(backlog / perPod);
}
```
<!-- slide -->
```python
import math

def desired(current: int, metric: float, target: float) -> int:
    if target <= 0 or current <= 0:
        return current
    return math.ceil(current * metric / target)

def clamp(n: int, min_n: int, max_n: int) -> int:
    return max(min_n, min(max_n, n))

def max_replicas_from_db(db_conn_budget: int, conns_per_pod: int) -> int:
    if conns_per_pod <= 0:
        return 0
    return db_conn_budget // conns_per_pod

def desired_from_queue(backlog: int, per_pod: int) -> int:
    if per_pod <= 0:
        return 0
    return math.ceil(backlog / per_pod)

# Example: 10 pods @ 90% vs target 60% → 15
assert desired(10, 90, 60) == 15
```
<!-- slide -->
```csharp
public static class AutoScaling
{
    public static int Desired(int current, double metric, double target)
    {
        if (target <= 0 || current <= 0) return current;
        return (int)Math.Ceiling(current * (metric / target));
    }

    public static int Clamp(int n, int min, int max) => Math.Max(min, Math.Min(max, n));

    public static int MaxReplicasFromDb(int dbConnBudget, int connsPerPod)
        => connsPerPod <= 0 ? 0 : dbConnBudget / connsPerPod;

    public static int DesiredFromQueue(int backlog, int perPod)
        => perPod <= 0 ? 0 : (int)Math.Ceiling(backlog / (double)perPod);
}
```
````

KEDA Redis list trigger (from PDF):

```yaml
spec:
  scaleTargetRef: { name: celery-worker }
  minReplicaCount: 0
  maxReplicaCount: 100
  triggers:
  - type: redis
    metadata: { address: redis:6379, listName: jobs, listLength: "20" }
```

---

## Hands-On CLI Verification Workflows

### 1. HPA math

```bash
python3 -c "import math; print(math.ceil(10*90/60))"
```

Expected: `15`.

### 2. Create a CPU HPA (cluster)

```bash
kubectl autoscale deployment api --cpu-percent=60 --min=4 --max=40
kubectl get hpa api -w
```

### 3. DB-aware max

```bash
python3 -c "print('max pods', 500//20)"
```

Expected: `25` if each pod uses 20 conns against a 500 budget.

---

> [!pitfall]
> **Common Pitfall — Scaling Into the Database Wall & Sync Scale-to-Zero:** Setting `maxReplicas: 200` with 20 DB connections per pod lets HPA open 4,000 connections against a PostgreSQL instance capped at 500—crashing the entire site. Also, never scale synchronous user-facing APIs to zero (cold starts cause 10 s+ timeouts); reserve scale-to-zero for async KEDA queue workers.

## Common Mistakes to Avoid

- Scaling on CPU for I/O-bound services.
- Scaling down too fast → flapping.
- No maximum → cost/DB explosion.
- Ignoring boot and warm-up time.
- Scaling the app while the database is the bottleneck.
- Never load-testing the scaling path.
- Scale-to-zero on latency-critical synchronous APIs without mitigation.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Target tracking** | Keep a metric near a target by adding/removing capacity. |
| **HPA** | Kubernetes controller computing desired replicas from metrics. |
| **KEDA** | Event-driven autoscaler (queues, lag, scale to zero). |
| **Cooldownization window** | Smooths scale-down decisions to prevent flap. |
| **Warm pool** | Pre-initialized capacity to cut boot lag. |
| **Scale to zero** | No instances when idle; first request pays cold start. |

---

## Interview Practice Questions

<details>
<summary><strong>1. Which metric would you autoscale an API on? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Usually requests per second or concurrency per instance, or latency—rather than CPU alone.
</details>

<details>
<summary><strong>2. Why is CPU not always right? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
I/O-bound services wait on databases and downstream calls, so they can be overloaded with low CPU; for queue workers, queue depth is better.
</details>

<details>
<summary><strong>3. What is target tracking? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Keeping a metric near a target by adding instances when above and removing when below.
</details>

<details>
<summary><strong>4. Scheduled versus predictive scaling? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Scheduled uses fixed times for known peaks; predictive learns patterns and scales ahead—keep reactive as a safety net.
</details>

<details>
<summary><strong>5. Spike hits faster than scaling reacts. What do you do? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Keep headroom, use scheduled/predictive scaling, warm pools, load shedding, and queues to absorb bursts.
</details>

<details>
<summary><strong>6. Instances keep being added and removed. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Flapping—add stabilization windows, scale down slowly, widen the target band.
</details>

<details>
<summary><strong>7. Scale workers for a job queue. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Scale on queue depth per worker (e.g. KEDA with 20 jobs/worker), with min and max limits; scale to zero if async.
</details>

<details>
<summary><strong>8. Autoscaling made the outage worse. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
A downstream limit such as database connections was hit—cap instances, pool connections, and scale the real bottleneck.
</details>

<details>
<summary><strong>9. Compute desired replicas. [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
$\lceil\text{current}\times\text{metric}/\text{target}\rceil$; 10 pods at 90% vs 60% target → 15.
</details>

<details>
<summary><strong>10. Why scale down slowly? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Traffic can return quickly; removing early causes flapping and cold-start penalties.
</details>

<details>
<summary><strong>11. What is the risk of scale-to-zero? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
The first request pays a cold start, which may be seconds—often unacceptable for sync user APIs.
</details>

<details>
<summary><strong>12. Can autoscaling fix a slow database query? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No—it adds more of the same app instances and may even add database load. Fix the query/index or scale the data tier.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Autoscaling Explained — Master Cheat Sheet
> ### 1. Choosing the Right Signal
> - **CPU:** Compute-bound services (video transcoding, compression, ML inference).
> - **RPS / In-Flight Concurrency:** I/O-bound APIs waiting on DB/HTTP calls.
> - **Queue Depth (KEDA):** Async background workers; supports scale-to-zero safely.
> - **Latency:** Noisy as a standalone trigger (can spike from a downstream DB).
>
> ### 2. Core Formulas
> - **HPA:** $\text{desired} = \lceil \text{current} \times \text{metric} / \text{target} \rceil$.
> - **Queue Sizing:** $\text{desired} = \lceil Q / \text{per\_pod} \rceil$.
> - **DB Cap:** $\text{maxPods} \le \text{DB\_conn\_budget} / \text{conns\_per\_pod}$.
>
> ### 3. Modes & Stability
> - **Reactive + Scheduled + Predictive:** Pre-warm before known peaks; use warm pools to cut boot lag.
> - **Asymmetric Stabilization:** `scaleUp` $\approx 0\text{ s}$ (fast) · `scaleDown` $\approx 300\text{ s}$ (slow, avoids flapping).
>
> ### 4. Production Checklist
> - [ ] Match scaling metric to the workload's true bottleneck (not CPU by default)
> - [ ] Set `minReplicas` ($\ge 2$ for sync APIs) and `maxReplicas` bounded by DB limits
> - [ ] Configure asymmetric stabilization (`0 s` up, `300 s` down) to prevent flapping
> - [ ] Load-test the full scale-out path, including pod boot time and DB connection pools

---

## Interview questions

> [!interview]
> **Why does CPU-based autoscaling fail for I/O-bound web APIs?**  
> An I/O-bound API spends most of its time waiting on database queries, Redis, or external HTTP calls. Worker threads/connections saturate and p99 latency spikes while CPU sits at 25%, so a 70% CPU HPA target never triggers. Scale on in-flight concurrency or RPS per pod instead.

> [!interview]
> **How did autoscaling from 10 to 80 pods make a database-backed outage worse?**  
> If each pod holds a pool of 20 DB connections, 80 pods attempt 1,600 connections against a database capped at 500, exhausting `max_connections` and amplifying lock contention. Always bound `maxReplicas <= DB_conn_budget / conns_per_pod` and use PgBouncer/connection pooling.

> [!interview]
> **Why should scale-up and scale-down stabilization windows be asymmetric?**  
> Traffic spikes need immediate capacity (`scaleUp` stabilization $\approx 0\text{ s}$), whereas scaling down too aggressively causes thrashing (removing pods right before the next wave arrives) and wastes warm caches. A ~300 s scale-down cooldown keeps capacity steady.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Autoscaling Quiz](/practice/quiz/lb-autoscaling-explained/).

<details>
<summary><strong>1. Using the HPA formula (`desired = ceil(current * metric / target)`), if you have 4 pods at 90 RPS/pod and your target is 50 RPS/pod, how many pods does HPA request?</strong></summary>

`ceil(4 * 90 / 50) = ceil(7.2) = 8` pods.
</details>

<details>
<summary><strong>2. Your PostgreSQL database allows 400 app connections total, and each pod opens a pool of 10 connections. What is the hard ceiling on `maxPods`?</strong></summary>

`400 / 10 = 40` pods (unless you add a connection pooler like PgBouncer or shrink per-pod pool sizes).
</details>

<details>
<summary><strong>3. Which autoscaler and metric fit an async Kafka/SQS consumer fleet that can safely scale to zero when idle?</strong></summary>

**KEDA** scaling on **queue depth / consumer lag**.
</details>

<details>
<summary><strong>4. Why shouldn't you rely purely on reactive autoscaling for a predictable 9:00 a.m. traffic surge when instances take 3 minutes to boot?</strong></summary>

Reactive scaling only starts *after* the metric breaches at 9:00 a.m., leaving users degraded for 3+ minutes while instances boot. Combine with **scheduled** or **predictive** scaling (and warm pools).
</details>

<details>
<summary><strong>5. Why is raw p99 latency risky as the sole autoscaling metric?</strong></summary>

If p99 latency spikes because of a slow downstream database or external API, adding more app pods won't fix it and may worsen contention on that dependency.
</details>

<details>
<summary><strong>6. Why should synchronous user-facing APIs avoid scaling to zero (`minReplicas: 0`)?</strong></summary>

The first user request after idle must wait for container startup, runtime initialization, and cache warmup—causing multi-second cold-start timeouts.
</details>

---

## Free PDF notes

Download these notes as a printable PDF: [SD-G-014.pdf](/notes/system-design/SD-G-014.pdf).

---

## Sources

- [Kubernetes HPA](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [AWS target tracking scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html)
- [KEDA documentation](https://keda.sh/docs/)

---

## Next

This completes the Load Balancing track's progressive-delivery and capacity lessons. Continue into caching with the Phase 3 playlist, or return to [the track overview](../README.md) and the [System Design course index](../../README.md).
