# Lesson 03: Round Robin vs Weighted Round Robin — When Taking Turns Fails

<!-- hero: hld -->
**Track 06: Load Balancing · Lesson 3 of 14** · Prerequisites: [Lesson 02: Layer 4 vs Layer 7 Load Balancing](../02-layer-4-vs-layer-7-load-balancing/README.md)

> [!sixty]
> 1. **Round robin counts requests, not work.** It cycles through healthy servers in order—ideal when servers are identical and requests are short and uniform.
> 2. **Weighted RR scales heterogeneous pools.** Give larger servers or canary deployments proportional shares ($\text{share}_i = w_i / \sum w$), and set weight to `0` to drain a node.
> 3. **Use Smooth WRR to prevent bursts.** Naive WRR can send consecutive requests to a heavy node (`A, B, C, C`), whereas NGINX-style Smooth WRR interleaves them (`C, A, C, B`).
> 4. **Mixed workloads break round robin.** If one endpoint runs 20 ms lookups and another runs 5 s reports, a single backend can hit 100% CPU while request counts look equal.
> 5. **Randomize starting pointers across LB replicas.** Multiple LB nodes starting at index `0` can synchronize and herd onto the same backend in lockstep.

> [!TIP]
> **Free PDF Notes:** [Download SD-G-003.pdf](/notes/system-design/SD-G-003.pdf)

## Roadmap

Round robin is the default starting point for load balancing, but knowing exactly when equal request counts produce unequal server load prevents subtle CPU saturation incidents.

After this lecture you will be able to:
- Implement both plain Round Robin and NGINX-style Smooth Weighted Round Robin.
- Size weights from measured load-test throughput rather than raw vCPU marketing labels.
- Configure weighted canary rollouts (e.g., 5% / 95%) and zero-downtime weight-0 draining.
- Explain why high variance in request service time ($\text{Var}(S)$) or long-lived connections causes Round Robin to fail.
- Prevent multi-LB pointer synchronization by randomizing start indices or switching to P2C.

> [!key]
> Round robin distributes requests in cyclic order and weighted round robin allocates shares proportional to server weights—both count requests rather than active work, so switch to least connections or P2C whenever request costs vary.

> [!model]
> **Mental Model — Supermarket Checkout Lines:** Round robin is a host assigning shoppers strictly one-by-one to lanes 1, 2, 3, 1, 2, 3. If every shopper has 5 items, all lanes move evenly. If two shoppers happen to have overflowing carts (expensive report queries), Lane 2 backs up while Lanes 1 and 3 sit empty—even though every cashier served the exact same number of customers.

---

## 1. Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Round robin (RR)** | Next healthy backend in cyclic order | HAProxy `balance roundrobin` |
| **Weighted RR (WRR)** | Shares proportional to weights | NGINX `weight=` |
| **Smooth WRR** | Interleaves heavy picks to avoid bursts | NGINX default WRR |
| **Pointer** | Index of next backend | Per-LB-node state |
| **Canary weight** | Small share for a new version | weight 5 vs 95 |

---

## 2. Component Breakdown, Anatomy & Observability Gap

Plain RR keeps a pointer into the healthy list; each request advances and wraps.

```mermaid
flowchart LR
    R1[req1] --> A
    R2[req2] --> B
    R3[req3] --> C
    R4[req4] --> A
```

**Weights example** (total weight 4):

| Backend | Cores | Weight | Share of 100 req |
| :--- | :--- | :--- | :--- |
| A | 4 | 1 | 25 |
| B | 4 | 1 | 25 |
| C | 8 | 2 | 50 |

Naive WRR may burst `A,B,C,C`; **smooth WRR** interleaves `C,A,C,B`.

> [!WARNING]
> **The Observability Gap:** Pool-level RPS looks even under RR while **one** node’s CPU is 100% (it drew the slow reports). Chart **per-backend active requests and CPU**, not only request counts.

---

## 3. Mathematical Model & Saturation

With weight $w_i$ and total $W = \sum w_i$:

$$
\text{share}_i = \frac{w_i}{W}
$$

Smooth WRR (NGINX-style): each turn add $w_i$ to `current_i`, pick max, subtract $W$.

If request service times are i.i.d. with mean $\mathbb{E}[S]$ but high variance, equal counts still yield unequal concurrent work:

$$
L_i \approx \lambda_i \mathbb{E}[S] \quad\text{but}\quad \text{Var}(L_i)\ \text{grows with Var}(S)
$$

| Situation | Pick |
| :--- | :--- |
| Similar servers, short uniform requests | Round robin |
| Mixed instance sizes | Weighted RR |
| Variable duration / streaming | Least connections |
| Same key → same server | Consistent / IP hash |

---

## 4. Metrics, Percentiles & Distributions

| Metric | Use |
| :--- | :--- |
| Requests per backend | Confirms RR fairness of **counts** |
| CPU / active conns per backend | Detects unequal **work** |
| Weight config drift | Stale weights after resize |
| Canary error rate | Weighted rollout safety |

---

## 5. Compounding Effects at Scale

$M$ independent LB nodes each with their own pointer can **synchronize** and hit the same backend in the same slot:

$$
P(\text{clump}) \text{ rises if all start at index } 0
$$

Mitigation: randomize start index, or use P2C.

| LB nodes | Algorithm | Risk |
| :--- | :--- | :--- |
| 1 | RR | Fine if work uniform |
| Many | Synchronized RR | Lumpy spikes |
| Many | P2C | Near-optimal, anti-herd |

---

## 6. Numbers Every Backend Engineer Must Know

| Fact | Value |
| :--- | :--- |
| 2×4-core + 1×8-core | Weights 1,1,2 → 25/25/50 |
| 5% canary | Weights 5 and 95 |
| Drain | Set weight → 0 |
| Backup server | NGINX `backup` — only if others down |

---

## 7. Protocol & Network Deep Dive

Long-lived WebSocket/gRPC: RR only decides at **open**. Hours later, counts of *connections opened* look fair while *work* has drifted.

```mermaid
sequenceDiagram
    participant LB
    participant N2 as Node 2
    participant Others
    Note over LB: RR assigns report burst
    LB->>N2: several slow reports
    Note over N2: 100% CPU
    LB->>Others: cheap lookups
    Note over Others: ~30% CPU
```

---

## 8. Hierarchical Budgets & Capacity Sizing

| Knob | Budget |
| :--- | :--- |
| Weights | Match load-test throughput, not marketing vCPU labels |
| Canary | Start ≤5%, raise on error budget |
| Drain | Weight 0 → wait in-flight → stop |
| Heterogeneous pool | Revisit weights after instance type changes |

---

## 9. Top Engineering Mitigation Techniques

1. RR only for similar short requests.
2. Smooth WRR for mixed sizes / canaries.
3. Skip unhealthy backends always.
4. Randomize pointer start across LB nodes.
5. Move to least connections when cost varies.

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Impact:** API with cheap lookups + expensive report endpoint, RR across 4 nodes. Report bursts landed on node 2 → 100% CPU; others ~30%; latency spiked for everything on that node.

```mermaid
sequenceDiagram
    participant Client
    participant LB as Round robin LB
    participant N2 as Node 2
    Client->>LB: report burst
    LB->>N2: several reports by chance
    N2-->>Client: p99 spike for all N2 traffic
```

**Fix:** Least connections; separate report pool; per-endpoint concurrency limit.  
**Lesson:** Equal counts ≠ equal load.

---

## 11. Multi-Language Production Code

````carousel
```go
package wrr

type Backend struct {
	Name    string
	Weight  int
	Current int
	Healthy bool
}

func SmoothWRR(backends []*Backend) *Backend {
	total := 0
	var best *Backend
	for _, b := range backends {
		if !b.Healthy {
			continue
		}
		b.Current += b.Weight
		total += b.Weight
		if best == nil || b.Current > best.Current {
			best = b
		}
	}
	if best == nil {
		return nil
	}
	best.Current -= total
	return best
}
```
<!-- slide -->
```typescript
export type Backend = { name: string; weight: number; current: number; healthy: boolean };

export function smoothWrr(backends: Backend[]): Backend | undefined {
  let total = 0;
  let best: Backend | undefined;
  for (const b of backends) {
    if (!b.healthy) continue;
    b.current += b.weight;
    total += b.weight;
    if (!best || b.current > best.current) best = b;
  }
  if (!best) return undefined;
  best.current -= total;
  return best;
}
```
<!-- slide -->
```python
class Backend:
    def __init__(self, name: str, weight: int):
        self.name, self.weight = name, weight
        self.current = 0
        self.healthy = True

def smooth_wrr(backends: list[Backend]) -> Backend | None:
    total = 0
    best = None
    for b in backends:
        if not b.healthy:
            continue
        b.current += b.weight
        total += b.weight
        if best is None or b.current > best.current:
            best = b
    if best is None:
        return None
    best.current -= total
    return best
```
<!-- slide -->
```csharp
public sealed class Backend
{
    public required string Name { get; init; }
    public int Weight { get; init; }
    public int Current { get; set; }
    public bool Healthy { get; set; } = true;
}

public static class SmoothWrr
{
    public static Backend? Pick(IList<Backend> backends)
    {
        var total = 0;
        Backend? best = null;
        foreach (var b in backends)
        {
            if (!b.Healthy) continue;
            b.Current += b.Weight;
            total += b.Weight;
            if (best is null || b.Current > best.Current) best = b;
        }
        if (best is null) return null;
        best.Current -= total;
        return best;
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
python -c "
class B:
  def __init__(s,n,w): s.name=n; s.weight=w; s.current=0; s.healthy=True
bs=[B('A',1),B('B',1),B('C',2)]
from collections import Counter
c=Counter()
def pick():
  total=0; best=None
  for b in bs:
    b.current+=b.weight; total+=b.weight
    if best is None or b.current>best.current: best=b
  best.current-=total; return best.name
for _ in range(100): c[pick()]+=1
print(dict(c))  # expect ~25,25,50
"
```

```text
upstream api {
    server 10.0.1.11:8000 weight=2;
    server 10.0.1.12:8000 weight=1;
    server 10.0.1.13:8000 backup;
}
```

---

> [!pitfall]
> **Common Pitfall — Equal Counts Blindness:** Pool-wide RPS graphs look completely flat under Round Robin even while one backend hits 100% CPU from a burst of slow report queries. Always pair request-count metrics with per-backend active requests and CPU utilization.

## 13. Common Mistakes to Avoid

- RR for wildly different request costs.
- Stale weights after instance resize.
- Not skipping unhealthy backends.
- Expecting RR to rebalance long-lived connections over time.
- Many LB nodes with synchronized pointers.
- Weights set without a load test.

---

## 14. Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Round robin** | Rotate through backends |
| **Weighted RR** | Shares proportional to weights |
| **Smooth WRR** | Interleaves weighted picks |
| **Weight** | Relative capacity share |
| **Canary weight** | Small share for a new version |
| **Drain** | Reduce weight to zero new traffic |
| **Healthy set** | Backends eligible for traffic |
| **Load-aware** | Uses live load to choose |

---

## 15. Complete 12 System Design Interview Q&As

<details>
<summary><strong>Q1. How does round robin work? [BASIC]</strong></summary>

Cycle through healthy backends in order, sending each request to the next one.

</details>

<details>
<summary><strong>Q2. What is weighted round robin? [BASIC]</strong></summary>

Round robin where each backend gets a share proportional to its weight, reflecting capacity.

</details>

<details>
<summary><strong>Q3. Why use smooth weighted round robin? [BASIC]</strong></summary>

It interleaves picks so a heavy server does not receive its whole share in a burst.

</details>

<details>
<summary><strong>Q4. When is round robin a good choice? [BASIC]</strong></summary>

Similar servers and short, uniform requests.

</details>

<details>
<summary><strong>Q5. Pool has two 4-core and one 8-core server. Configure it. [SCENARIO]</strong></summary>

Weights 1, 1, and 2 so shares are 25%, 25%, and 50%.

</details>

<details>
<summary><strong>Q6. Send 5% of traffic to a new version. [SCENARIO]</strong></summary>

New version weight 5, old weight 95 (or weighted target groups).

</details>

<details>
<summary><strong>Q7. One node overloaded under RR. Why, and what next? [SCENARIO]</strong></summary>

Requests vary in cost or connections are long-lived. Move to least connections or P2C.

</details>

<details>
<summary><strong>Q8. A backend is slow but passes health checks. What happens? [SCENARIO]</strong></summary>

RR still sends an equal share. Use least response time, outlier detection, or tighter checks.

</details>

<details>
<summary><strong>Q9. Does RR guarantee equal load? [TRICKY]</strong></summary>

Only equal request counts; load depends on work per request.

</details>

<details>
<summary><strong>Q10. Do WebSockets stay balanced under RR? [TRICKY]</strong></summary>

No — balanced only when opened; can drift for hours.

</details>

<details>
<summary><strong>Q11. Several LB nodes all use RR? [TRICKY]</strong></summary>

Each has its own pointer; they can synchronize/clump — randomize start or use P2C.

</details>

<details>
<summary><strong>Q12. How do you drain a server with weights? [TRICKY]</strong></summary>

Set weight to 0 so it gets no new requests, then wait for in-flight ones.

</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Round Robin vs Weighted Round Robin — Master Cheat Sheet
> ### 1. Core Algorithms
> - **Round Robin (RR):** Cycles through healthy backends in order; best for identical servers + short uniform requests.
> - **Weighted RR (WRR):** Allocates $\text{share}_i = w_i / \sum w_j$ for mixed instance sizes or canary rollouts.
> - **Smooth WRR:** Adds $w_i$ to `current_i`, picks max, subtracts $W = \sum w_j$ to interleave picks and avoid bursts.
>
> ### 2. Common Patterns
> - **Mixed Pool:** Two 4-core + one 8-core server $\rightarrow$ weights `1, 1, 2` (25% / 25% / 50%).
> - **Canary Release:** Weight `5` on new version vs `95` on stable version.
> - **Graceful Drain:** Set weight to `0`, wait for in-flight requests, then stop.
>
> ### 3. Failure Modes
> - **Variance Trap:** High $\text{Var}(S)$ (e.g., reports + lookups) causes CPU skew under equal request counts.
> - **Pointer Sync:** Multiple LB nodes starting at index `0` clump on the same backend.
>
> ### 4. Production Checklist
> - [ ] Use Smooth WRR (default in NGINX) for weighted pools
> - [ ] Set weights from load-test throughput, not vCPU labels alone
> - [ ] Randomize initial pointer index across multi-node LB fleets
> - [ ] Switch to Least Connections / P2C when request durations vary

---

## Interview questions

> [!interview]
> **When does Round Robin fail even when every backend receives the exact same number of requests?**  
> When request service times have high variance (e.g., 5 ms lookups mixed with 5 s PDF exports) or when connections are long-lived (WebSockets/gRPC). Equal request counts do not guarantee equal CPU or memory work.

> [!interview]
> **What problem does Smooth Weighted Round Robin solve over naive Weighted Round Robin?**  
> Naive WRR can send consecutive bursts to a high-weight server (e.g., `A, B, C, C`), creating micro-spikes. Smooth WRR interleaves selections (`C, A, C, B`) so traffic arrives at a steady rate proportional to weight.

> [!interview]
> **If you run 8 stateless NGINX load balancers all using Round Robin, what subtle clumping bug can happen?**  
> Each LB maintains its own local index pointer. If they start at index `0` at the same time under similar traffic, they can synchronize and hit the same backend simultaneously. Randomize the starting index or use P2C.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Round Robin vs Weighted Round Robin Quiz](/practice/quizzes/lb-round-robin-vs-weighted-round-robin/).

<details>
<summary><strong>1. In a pool of two 4-core servers and one 8-core server, what weights give 25% / 25% / 50% traffic shares?</strong></summary>

Weights `1, 1, 2` (total weight `4`, so `1/4 = 25%`, `1/4 = 25%`, `2/4 = 50%`).
</details>

<details>
<summary><strong>2. In NGINX Smooth WRR, what happens in each selection step?</strong></summary>

Each healthy backend adds its `weight` to `current`, the backend with the highest `current` is chosen, and the total sum of weights $W$ is subtracted from that chosen backend's `current`.
</details>

<details>
<summary><strong>3. Why does Round Robin fail to rebalance long-lived WebSocket connections over time?</strong></summary>

Round Robin only runs when the connection is initially opened; once established, the socket stays pinned to that backend regardless of how busy it later becomes.
</details>

<details>
<summary><strong>4. How do you drain traffic from a backend using Weighted Round Robin?</strong></summary>

Set its weight to `0` so it receives no new requests, wait for in-flight requests to finish, and then shut it down.
</details>

<details>
<summary><strong>5. If a backend is slow (2 s responses) but still passes its `/healthz` check, what does Round Robin do?</strong></summary>

It keeps sending an equal share of requests to that slow backend, degrading latency for that fraction of users until outlier detection or load-aware routing intervenes.
</details>

<details>
<summary><strong>6. What is the safest way to determine weights for heterogeneous instance types?</strong></summary>

Measure actual throughput under a representative load test rather than trusting marketing vCPU counts alone.
</details>

---

## Free PDF notes

[SD-G-003.pdf](/notes/system-design/SD-G-003.pdf)

---

## Sources

- [NGINX: Smooth weighted round-robin](https://nginx.org/en/docs/http/ngx_http_upstream_module.html)
- [HAProxy: balance](https://www.haproxy.com/documentation/)

---

## Next

Next: [Lesson 04: Least Connections, EWMA & Power of Two Choices](../04-least-connections-ewma-power-of-two-choices-explained/README.md). Track: [Load Balancing overview](../README.md).
