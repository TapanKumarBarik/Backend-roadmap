# Lesson 01: Load Balancer Fundamentals — One Address, Many Healthy Servers

<!-- hero: hld -->
**Track 06: Load Balancing · Lesson 1 of 14** · Prerequisites: [Horizontal Scaling](../../01-core-fundamentals/07-horizontal-scaling/README.md), [Single Points of Failure](../../01-core-fundamentals/17-single-point-of-failure/README.md)

> [!sixty]
> 1. **One address, many healthy servers.** A load balancer exposes a single VIP or DNS name and distributes traffic across a pool of healthy backends, hiding deployments and failures from clients.
> 2. **Run the front door redundantly.** Redundancy behind a single load balancer is an illusion—use an active-passive VRRP pair, multi-node DNS/anycast, or a managed multi-AZ LB.
> 3. **Keep utilization near 60–70%.** Queue wait time scales as $\rho / (1 - \rho)$, exploding near 95% and leaving zero headroom for an AZ loss.
> 4. **Drain before you stop.** Graceful deregistration stops new requests while letting in-flight requests finish, preventing 502 spikes during deploys.
> 5. **Watch LB capacity, not just app health.** App dashboards can look green while a single LB hits its CPS, connection, or CPU ceiling.

> [!TIP]
> **Free PDF Notes:** [Download SD-G-001.pdf](/notes/system-design/SD-G-001.pdf)

## Roadmap

Every horizontally scaled system needs a resilient front door that routes traffic only to healthy instances without becoming a bottleneck or single point of failure itself.

After this lecture you will be able to:
- Explain the core responsibilities of a load balancer: routing, health checking, TLS termination, connection draining, and rate/timeout enforcement.
- Size backend pools using utilization ($\rho = \lambda / (N\mu)$) and queueing wait multipliers ($\rho / (1 - \rho)$).
- Distinguish hardware, software (NGINX, HAProxy, Envoy), and cloud-managed (ALB, NLB) load balancers and their trade-offs.
- Eliminate the load balancer as a Single Point of Failure using VRRP VIPs, multi-node anycast/DNS, or multi-AZ managed services.
- Prevent 502/504 deploy errors with connection draining and readiness checks.

> [!key]
> A load balancer gives clients one address and spreads traffic across a pool of healthy servers, removing failed ones with health checks and letting you add or remove servers unseen—provided the load balancer itself is redundant.

> [!model]
> **Mental Model — Air Traffic Control:** Think of the load balancer as an air traffic control tower. Planes (requests) only know the airport's radio frequency (the VIP/DNS), while the tower assigns each plane to an open, healthy runway (backend server), closes damaged runways automatically, and drains a runway before maintenance. If there is only one controller with no backup, the whole airport shuts down even when all runways are clear.

---

## 1. Core Definition & Taxonomic Comparison

A single server has a capacity ceiling and is a SPOF. Once you run several copies, clients need **one address** and something must decide which copy gets each request. That is the load balancer (LB).

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Load balancer** | Spreads traffic over a healthy pool behind one VIP/DNS name | AWS ALB in front of ECS tasks |
| **VIP** | Virtual IP that can float between LB nodes | `10.0.0.100` via keepalived/VRRP |
| **Target group / backend pool** | The set of servers eligible for traffic | ALB target group, HAProxy `backend` |
| **Edge LB** | Internet-facing balancer (often TLS + WAF) | CloudFront → ALB, Cloudflare → origin |
| **Internal / mesh LB** | Balances between service tiers or sidecars | Internal NLB; Envoy sidecars |

---

## 2. Component Breakdown, Anatomy & Observability Gap

**What an LB does:**

1. Spreads load (round robin, least connections, hashing — lessons 3–6).
2. Removes failed servers (active/passive health checks — lesson 7).
3. Hides change: scale and deploy without clients noticing.
4. Terminates TLS (certs in one place; backends plain or re-encrypted).
5. Drains connections on deploy: finish in-flight, then stop.
6. Enforces limits: timeouts, body size, rate limits, connection caps.
7. Centralizes access logs, latency, and error rates **per backend**.

```mermaid
flowchart LR
    Clients --> LB[Load balancer<br/>one VIP / DNS]
    LB -->|health checks| S1[Server 1]
    LB --> S2[Server 2]
    LB -.->|unhealthy removed| S3[Server 3]
```

> [!WARNING]
> **The Observability Gap:** App-tier dashboards can look green while the **single** HAProxy/NLB node is dying. Alert on **LB node count, LB CPU/conn, and target-health skew** — not only on backend `/healthz`. Client `502`/`504` rates often show LB capacity or drain mistakes before app RPS does.

---

## 3. Mathematical Model & Saturation

With $N$ identical backends and arrival rate $\lambda$, if each backend capacity is $\mu$:

$$
\rho_{\text{backend}} = \frac{\lambda}{N\mu}
$$

Keep $\rho$ near **60–70%** headroom. At 95% utilization, $M/M/1$-style wait explodes:

$$
W_q \propto \frac{\rho}{1-\rho}
$$

| Utilization $\rho$ | Relative queue wait $\propto \rho/(1-\rho)$ |
| :--- | :--- |
| 50% | 1.0× |
| 70% | 2.3× |
| 80% | 4.0× |
| 90% | 9.0× |
| 95% | 19× |
| 99% | 99× |

**LB itself:** new connections/sec and concurrent connections are hard limits. Hitting them turns a healthy app pool into client timeouts.

---

## 4. Metrics, Percentiles & Distributions

| Metric | Who it describes |
| :--- | :--- |
| Target healthy count | Pool usable for routing |
| Request latency p50 / p99 at LB | End-to-end hop including LB |
| 5xx rate per target | Bad backend vs bad deploy |
| Active connections / new CPS | LB capacity cliff |
| Deregistration drain time | Deploy cutoffs |

**Average lies:** 11 of 12 backends at 40 ms and one stuck at 2 s → mean ≈ 200 ms while most users are fine — watch **per-backend p99** and skew.

---

## 5. Compounding Effects at Scale

Probability at least one of $N$ backends is unhealthy if each fails independently with probability $p$:

$$
P(\ge 1\ \text{unhealthy}) = 1 - (1-p)^N
$$

| $N$ | $p=0.01$ | $p=0.05$ |
| :--- | :--- | :--- |
| 1 | 1% | 5% |
| 10 | ~10% | ~40% |
| 50 | ~39% | ~92% |
| 100 | ~63% | ~99% |

With more backends you **need** health checks and draining — the chance something is sick grows with $N$.

---

## 6. Numbers Every Backend Engineer Must Know

| Fact | Typical value | Implication |
| :--- | :--- | :--- |
| L4 hop added latency | ≪ 1 ms | Cheap front door |
| L7 hop + TLS | ~1–5 ms | Worth it for routing |
| VRRP failover | ~1–3 s (`advert_int 1`) | Plan for brief blip |
| ALB deregistration delay | default 300 s | Drain budget for deploys |
| keepalived VIP move | seconds | Test monthly |

---

## 7. Protocol & Network Deep Dive

One request through an application LB:

1. DNS → several LB addresses across AZs.
2. Client TCP + TLS to LB (LB holds the cert).
3. LB picks a healthy target (algorithm lessons 3–5).
4. Forwards over a **reused** backend connection; relays response.
5. Background probes remove/re-add targets.

```mermaid
sequenceDiagram
    participant Client
    participant LB
    participant App
    Client->>LB: TCP + TLS (cert on LB)
    LB->>LB: pick healthy target
    LB->>App: HTTP on keep-alive pool
    App-->>LB: 200
    LB-->>Client: 200
    Note over LB: X-Forwarded-For carries real client IP
```

Real client IP arrives in `X-Forwarded-For`, not the TCP source (which is the LB).

---

## 8. Hierarchical Budgets & Capacity Sizing

| Tier | Budget / concern |
| :--- | :--- |
| Edge LB | CPS, bandwidth, TLS CPU, WAF |
| App pool | $\rho$ 60–70%, connection draining |
| Internal LB / mesh | East-west fan-out, timeout budgets |
| Headroom | AZ loss → remaining capacity ≥ peak |

**Three kinds of LB:**

| Kind | Examples | Strengths | Weaknesses |
| :--- | :--- | :--- | :--- |
| Hardware | F5, Citrix ADC | Fast, rich features | Expensive, slow change |
| Software | NGINX, HAProxy, Envoy | Free, scriptable | You operate it |
| Cloud managed | ALB/NLB, GCP/Azure LB | Multi-AZ, no patching | Less control, $ per GB |

Most new systems use **cloud or software**.

---

## 9. Top Engineering Mitigation Techniques

1. **Redundant LB:** active-passive VIP, multi-node DNS/anycast, or managed multi-AZ.
2. **Health checks + drain** on every deploy.
3. **TLS at the edge** with renewal alerts; re-encrypt if internal net untrusted.
4. **Alert on LB node count and capacity**, not only apps.
5. Prefer **stateless backends** so the LB is not a session SPOF (lesson 6).

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Impact:** Shop ran **one** HAProxy VM in front of 12 carefully redundant app servers. Host reboot → **9 minutes** of downtime; reconnect storm tripped rate limits.

```mermaid
sequenceDiagram
    participant Users
    participant LB as Single HAProxy
    participant Apps as 12 app servers
    Note over LB: host reboot (no standby)
    Users--xLB: connection refused
    Note over Apps: all 12 healthy, unused
    LB-->>Users: back after 9 min
    Users->>LB: reconnect storm
    LB->>Apps: rate limits trip
```

**RCA:** App redundancy behind a single front door.  
**Fix:** Second LB + keepalived VIP (or managed LB); monthly failover drill; alert on LB node count.

```text
# keepalived sketch: two HAProxy nodes, one VIP
vrrp_instance VI_1 {
    state MASTER
    interface eth0
    virtual_router_id 51
    priority 150
    advert_int 1
    virtual_ipaddress { 10.0.0.100 }
}
```

---

## 11. Multi-Language Production Code

Minimal “pick next healthy backend” plus target-health style reporting — the LB idea in application form.

````carousel
```go
package lb

import "sync/atomic"

type Backend struct {
	Addr    string
	Healthy atomic.Bool
}

type RoundRobin struct {
	backends []*Backend
	i        atomic.Uint64
}

func (r *RoundRobin) Pick() *Backend {
	n := uint64(len(r.backends))
	for tries := uint64(0); tries < n; tries++ {
		b := r.backends[r.i.Add(1)%n]
		if b.Healthy.Load() {
			return b
		}
	}
	return nil
}
```
<!-- slide -->
```typescript
export type Backend = { addr: string; healthy: boolean };

export class RoundRobin {
  private i = 0;
  constructor(private backends: Backend[]) {}

  pick(): Backend | undefined {
    const n = this.backends.length;
    for (let t = 0; t < n; t++) {
      const b = this.backends[this.i++ % n];
      if (b.healthy) return b;
    }
    return undefined;
  }
}
```
<!-- slide -->
```python
from itertools import count

class RoundRobin:
    def __init__(self, backends: list):
        self.backends = backends
        self._i = count()

    def pick(self):
        n = len(self.backends)
        for _ in range(n):
            b = self.backends[next(self._i) % n]
            if b.healthy:
                return b
        return None
```
<!-- slide -->
```csharp
public sealed class RoundRobin
{
    private readonly Backend[] _backends;
    private long _i;

    public RoundRobin(Backend[] backends) => _backends = backends;

    public Backend? Pick()
    {
        var n = _backends.Length;
        for (var t = 0; t < n; t++)
        {
            var b = _backends[Interlocked.Increment(ref _i) % n];
            if (b.Healthy) return b;
        }
        return null;
    }
}

public sealed class Backend
{
    public required string Addr { get; init; }
    public bool Healthy { get; set; } = true;
}
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
# AWS: what is healthy behind this target group?
aws elbv2 describe-target-health --target-group-arn "$TG_ARN" \
  --query 'TargetHealthDescriptions[].[Target.Id,TargetHealth.State]' --output table

# Local: utilization vs queue wait multiplier
python -c "
for rho in [0.5,0.7,0.8,0.9,0.95,0.99]:
    print(f'{rho:.0%}', round(rho/(1-rho), 1), '×')
"
```

Minimal HAProxy-shaped mental config:

```text
frontend web
    bind *:443 ssl crt /etc/ssl/site.pem
    default_backend app
backend app
    balance roundrobin
    option httpchk GET /healthz
    server app1 10.0.1.11:8000 check inter 2s fall 3 rise 2
    server app2 10.0.1.12:8000 check inter 2s fall 3 rise 2
```

---

> [!pitfall]
> **Common Pitfall — App-Only Monitoring:** Alerting only on backend `/healthz` or app CPU misses LB saturation and drain misconfigurations. Always monitor LB node count, active connections, new connections per second (CPS), and per-backend p99 latency skew.

## 13. Common Mistakes to Avoid

- One LB node in front of redundant servers.
- Health checks too shallow (always 200) or too deep (shared dependency kicks everyone out).
- No connection draining → deploys cut in-flight requests.
- TLS cert expiry on the LB with no renewal alert.
- Ignoring LB connection / CPS / bandwidth limits.
- Session state on backends + reliance on stickiness (lesson 6).

---

## 14. Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Load balancer** | Spreads traffic over a pool behind one address |
| **VIP** | Virtual IP that moves between LB nodes |
| **VRRP** | Protocol for failover of a shared IP |
| **Target group** | Set of backends eligible for traffic |
| **Health check** | Probe that decides if a server is usable |
| **TLS termination** | LB decrypts HTTPS |
| **Connection draining** | Finish in-flight before removal |
| **Anycast** | Same IP announced from many places |
| **Service mesh** | Sidecar proxies doing internal balancing |

---

## 15. Complete 12 System Design Interview Q&As

<details>
<summary><strong>Q1. What does a load balancer do? [BASIC]</strong></summary>

It spreads requests across a pool of healthy servers behind one address, removes failed servers with health checks, and often terminates TLS.

</details>

<details>
<summary><strong>Q2. How do you make the load balancer itself highly available? [BASIC]</strong></summary>

Run it redundantly: active-passive with a floating VIP, several nodes across zones behind DNS or anycast, or a managed cloud load balancer.

</details>

<details>
<summary><strong>Q3. Name three kinds of load balancers. [BASIC]</strong></summary>

Hardware appliances (F5), software (NGINX, HAProxy, Envoy), and managed cloud (ALB, NLB, Google Cloud LB).

</details>

<details>
<summary><strong>Q4. Why terminate TLS at the load balancer? [BASIC]</strong></summary>

Certificates and cipher policy live in one place, backends save CPU, and the LB can inspect requests; re-encrypt if the internal network is untrusted.

</details>

<details>
<summary><strong>Q5. How do you deploy without dropping requests? [SCENARIO]</strong></summary>

Mark old instances draining so the LB stops new traffic, wait for in-flight (deregistration delay), then stop; start new ones and wait for health checks.

</details>

<details>
<summary><strong>Q6. Users hit a 502 during a rollout. Why? [SCENARIO]</strong></summary>

Backends removed/restarted before draining, or health checks marked new ones healthy too early. Add graceful shutdown, readiness checks, and a drain period.

</details>

<details>
<summary><strong>Q7. Where would you put LBs for a microservices system? [SCENARIO]</strong></summary>

An edge LB for the internet, internal LBs or a mesh between services, each redundant across zones.

</details>

<details>
<summary><strong>Q8. Your LB has high CPU. Options? [SCENARIO]</strong></summary>

Scale out LB nodes, offload TLS / session resumption, enable keep-alive and HTTP/2, move static content to a CDN.

</details>

<details>
<summary><strong>Q9. Does a load balancer make the system highly available? [TRICKY]</strong></summary>

It removes servers as SPOFs but is one itself; availability needs a redundant LB and redundant zones.

</details>

<details>
<summary><strong>Q10. DNS load balancing vs an LB? [TRICKY]</strong></summary>

DNS hands out addresses, but clients cache and DNS does not know live health; an LB sees health and decides per connection/request.

</details>

<details>
<summary><strong>Q11. Can a load balancer fix a slow backend? [TRICKY]</strong></summary>

Only by routing around it (latency-aware algorithms, health checks); it cannot make the backend faster.

</details>

<details>
<summary><strong>Q12. Why do LBs add latency, and how much? [TRICKY]</strong></summary>

They add a hop and processing — typically sub-ms to a few ms; layer 7 costs more than layer 4.

</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Load Balancer Fundamentals — Master Cheat Sheet
> ### 1. Core Definition
> A load balancer provides one virtual address (VIP/DNS) in front of a pool of servers, spreading traffic, removing unhealthy targets via health checks, terminating TLS, and draining connections during deploys.
>
> ### 2. Kinds & Placement
> - **Hardware:** F5, Citrix ADC (fast, expensive, slow to change).
> - **Software:** NGINX, HAProxy, Envoy (free, scriptable, you operate it).
> - **Cloud Managed:** AWS ALB/NLB, GCP/Azure LB (multi-AZ, zero patching, per-GB cost).
> - **Placement:** Edge LB (TLS/WAF), Internal LB, or Service Mesh sidecars.
>
> ### 3. Key Math & Numbers
> - **Utilization:** $\rho = \lambda / (N\mu)$; target 60–70% headroom for AZ loss.
> - **Queue Wait:** $W_q \propto \rho / (1 - \rho)$ (9× at 90%, 19× at 95%, 99× at 99%).
> - **Latencies:** L4 hop $\ll 1\text{ ms}$; L7 + TLS $\sim 1\text{–}5\text{ ms}$; VRRP failover $\sim 1\text{–}3\text{ s}$; ALB default drain $300\text{ s}$.
>
> ### 4. Production Checklist
> - [ ] Run the LB redundantly (VRRP pair, anycast, or managed multi-AZ)
> - [ ] Configure connection draining (`deregistration_delay`) on every deploy
> - [ ] Alert on LB node count, CPS, active connections, and TLS cert expiry
> - [ ] Keep backends stateless so LB stickiness is never required for correctness

---

## Interview questions

> [!interview]
> **Why is a single load balancer in front of 12 app servers still a Single Point of Failure?**  
> If that single LB node crashes, reboots, or hits its connection limit, 100% of client traffic fails even though all 12 app servers are healthy. Always deploy LBs redundantly (active-passive VRRP VIP, multi-node DNS/anycast, or managed multi-AZ).

> [!interview]
> **How do you deploy new backend code behind a load balancer without dropping in-flight requests?**  
> Enable connection draining (deregistration delay) so the LB stops sending new requests to old instances while allowing in-flight requests to finish, and require new instances to pass readiness health checks before receiving traffic.

> [!interview]
> **Why do we target 60–70% utilization instead of 95% on a backend pool?**  
> Queueing wait time grows as $\rho / (1 - \rho)$—at 95% utilization wait time is 19× higher than at 50%. Keeping headroom around 60–70% also ensures the remaining servers can absorb a full Availability Zone failure without cascading timeouts.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Load Balancer Fundamentals Quiz](/practice/quizzes/lb-load-balancer-fundamentals/).

<details>
<summary><strong>1. If a backend pool runs at 95% utilization, how much higher is its relative queue wait ($\rho / (1 - \rho)$) compared to 50% utilization?</strong></summary>

19× higher (`0.95 / 0.05 = 19` vs `0.50 / 0.50 = 1`).
</details>

<details>
<summary><strong>2. Where does the backend server find the real client IP address when TLS is terminated at an L7 load balancer?</strong></summary>

In the `X-Forwarded-For` (or `Forwarded`) HTTP header, because the TCP source IP seen by the backend is the load balancer's IP.
</details>

<details>
<summary><strong>3. What happens during a deploy if connection draining is disabled on the load balancer?</strong></summary>

The backend shuts down while requests are still in flight, causing clients to receive `502 Bad Gateway` or reset connections.
</details>

<details>
<summary><strong>4. Why does average pool latency hide a single stuck backend?</strong></summary>

If 11 of 12 servers respond in 40 ms and 1 is stuck at 2,000 ms, the pool mean is ~200 ms, masking the severe per-backend tail latency; always monitor per-backend p99.
</details>

<details>
<summary><strong>5. Why is DNS round-robin alone not a complete replacement for a load balancer?</strong></summary>

Clients and resolvers cache DNS records past their TTL and DNS has no live, per-request view of backend health or connection counts.
</details>

<details>
<summary><strong>6. If each of 50 backends has an independent 5% probability of being unhealthy ($p = 0.05$), roughly what is the chance at least one server is unhealthy?</strong></summary>

$1 - (1 - 0.05)^{50} \approx 92\%$. At scale, unhealthy nodes are the normal state, making automated health checks mandatory.
</details>

---

## Free PDF notes

[SD-G-001.pdf](/notes/system-design/SD-G-001.pdf)

---

## Sources

- [AWS: How Elastic Load Balancing works](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html)
- [HAProxy documentation](https://www.haproxy.org/)
- [Envoy: Load balancing](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancing)

---

## Next

Next: [Lesson 02: Layer 4 vs Layer 7 Load Balancing](../02-layer-4-vs-layer-7-load-balancing/README.md). Track: [Load Balancing overview](../README.md).
