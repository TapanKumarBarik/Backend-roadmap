# Lesson 08: Service Discovery — Client-Side vs Server-Side, DNS & Kubernetes

<!-- hero: hld -->
**Track 06: Load Balancing · Lesson 8 of 14** · Prerequisites: [Lesson 07: Health Checks](../07-health-checks/README.md), [Lesson 01: Load Balancer Fundamentals](../01-load-balancer-fundamentals/README.md)

> [!sixty]
> 1. **Service discovery is a live phone book.** When container IPs change on every deploy and autoscale, callers dial a logical name (`payments`) and discovery maps it to currently healthy endpoints.
> 2. **Pick your discovery topology deliberately.** Client-side (Consul/xDS) removes the middle hop but needs per-language logic; server-side (K8s Service VIP, ALB) keeps clients dumb; service meshes (Istio/Linkerd) give you both via sidecars.
> 3. **Freshness equals the slowest cache on the path.** Stale window $\approx T_{\text{DNS}} + T_{\text{runtime}} + T_{\text{pool}}$—a 30 s DNS TTL still breaks for 10 minutes if your JVM caches DNS forever or your TCP pool never re-resolves.
> 4. **IP reuse turns stale caches into silent corruption.** In cloud VPCs and Kubernetes, recycled pod IPs can route pooled requests to the *wrong* service unless you cap `MaxConnAge` and re-resolve on errors.
> 5. **Run the registry as an HA quorum.** A single-node Consul/etcd is a global SPOF; run a Raft/Zab quorum and let clients cache the last-known-good endpoint list.

> [!TIP]
> **Free PDF Notes:** [Download SD-G-008.pdf](/notes/system-design/SD-G-008.pdf) · [Phase 3 Notes (PDF)](/notes/system-design/Phase3_Caching_Scaling_Traffic_Notes.pdf)

## Roadmap

Dynamic microservice fleets cannot rely on hard-coded IPs, yet naive DNS or connection pooling introduces subtle stale-endpoint outages that look like random network ghosts.

After this lecture you will be able to:
- Compare client-side discovery, server-side discovery, DNS-based discovery, and service mesh sidecars.
- Calculate worst-case discovery staleness across DNS TTLs, runtime DNS caches (JVM/Go), and long-lived TCP connection pools.
- Explain how Kubernetes `ClusterIP` Services, `EndpointSlices`, and Headless Services (`clusterIP: None`) work under the hood.
- Prevent stale-IP and recycled-IP failures using watch-based registries, `MaxConnAge`, and re-resolve-on-error policies.
- Design highly available service registries (CP vs AP trade-offs) with graceful `SIGTERM` deregistration.

> [!key]
> Service discovery maps a logical service name to the live set of healthy endpoints via client-side registries, server-side VIPs, DNS, or mesh sidecars—and its real-world freshness is always bounded by the slowest cache on the path (DNS TTL, runtime cache, or connection pool lifetime).

> [!model]
> **Mental Model — Company Badge Directory:** Instead of memorizing everyone's temporary desk extension, you dial `"payments"` in the company directory. When an employee badges in (passes `/readyz`), their extension appears; when they leave (`SIGTERM` or missed heartbeats), it disappears. If you write their extension on a sticky note (`MaxConnAge = ∞`), you will eventually dial a stranger who moved into that desk.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Service registry** | Live directory of healthy instance addresses. | Consul, etcd, Eureka, ZooKeeper, or Kubernetes Endpoints. |
| **Client-side discovery** | Caller queries the registry and picks an instance. | Eureka + Ribbon, gRPC xDS, Consul client—no middle hop. |
| **Server-side discovery** | Caller hits a fixed router/LB that looks up backends. | Kubernetes Service VIP, AWS ALB target groups. |
| **DNS TTL** | How long a resolver may cache an answer. | Stale A/SRV records keep dead IPs in rotation. |
| **Headless Service** | Kubernetes Service with `clusterIP: None`. | DNS returns pod IPs directly (StatefulSet peers). |
| **Heartbeat** | Periodic "I'm alive" signal to the registry. | Silent deaths get deregistered without waiting for deploy. |
| **Sidecar / mesh** | Proxy next to each pod with control-plane endpoints. | Istio/Linkerd: code calls a name; sidecar balances + mTLS. |
| **SRV record** | DNS record carrying host **and** port. | Useful when ports are dynamic, not just IPs. |

---

## Visual Mental Models & Architecture

### The Question: Why Can't We Hard-Code Payment Service Addresses?

The order service must call payments. Payments runs as twelve containers whose IPs change on every deploy, and autoscaling adds and removes them all day. Hard-coding addresses is impossible—services need a **live phone directory** for machines.

### Everyday Picture: A Company Directory That Updates Itself

Imagine a company badge system: when someone badges in, their desk phone number appears in the directory; when they leave or badge out, it disappears. Callers dial by name (`payments`), never by yesterday's extension. That is the registry.

### Registry Anatomy

```text
 payments #1 ──register/heartbeat──┐
 payments #2 ──register/heartbeat──┼──► Registry (Consul / etcd / Eureka / K8s API)
 payments #3 ──register/heartbeat──┘         ▲
                                             │ query healthy list
                                      order service
```

In Kubernetes, the API server and its Endpoints / EndpointSlice objects play the registry role; only **Ready** pods are included.

```mermaid
flowchart TD
    Order["order service"] -->|"lookup payments"| Reg["Registry / DNS / Mesh"]
    Reg -->|"healthy instances"| Order
    Order -->|"direct (client)"| P1["payments-a"]
    Order -->|"VIP (server)"| LB["LB / kube-proxy VIP"]
    LB --> P1
    LB --> P2["payments-b"]
```

*Figure 1. Client-side picks an instance; server-side hits a stable VIP that spreads across ready backends.*

---

## Core Definition & Taxonomic Comparison

**Service discovery is the mechanism that maps a logical service name to the current set of healthy network endpoints.** Without it, every deploy and scale event becomes a manual host-file edit.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Client-side** vs **Server-side** | *Client-side:* caller queries registry and balances (P2C, RR). *Server-side:* caller dials a fixed address; router/LB queries registry. | Eureka client picks pods; K8s Service VIP hides pod IPs. |
| **DNS-based** vs **Registry API** | DNS returns A/AAAA/SRV answers (language-universal) but lags by TTL/caches. Registry APIs push or poll near-real-time. | Consul DNS vs Consul HTTP health API. |
| **ClusterIP Service** vs **Headless** | ClusterIP = stable VIP + kube-proxy/eBPF load balancing. Headless = DNS returns pod IPs. | Stateless API vs StatefulSet peer discovery. |
| **Mesh sidecar** vs **App library** | Mesh: policy in sidecar (retries, mTLS, LB). Library: balancing code in every language. | Istio VirtualService vs Netflix Ribbon. |

**Business impact.** Stale discovery sends traffic to dead or wrong IPs → intermittent `5xx`, connection errors, and—worst—wrong service when an IP is reused. Freshness and deregistration on shutdown are revenue-critical.

---

## Component Anatomy & The Observability Gap

### Anatomy of One Lookup

```text
 START → register(address,port,meta) → heartbeat loop
 CALLER → resolve("payments") → filter healthy → pick instance → connect
 STOP / crash → deregister (graceful) OR missed heartbeats (forced)
```

### Observability Gap: Where Discovery Metrics Lie

| Vantage Point | What It Captures | What It Hides |
| :--- | :--- | :--- |
| **Registry UI** (`consul members`) | Currently registered instances. | Client-side DNS/JVM caches still holding old IPs. |
| **Caller connection errors** | Failures to dial a target. | Whether the IP was correct at lookup time vs reused after recycle. |
| **DNS dig from laptop** | One resolver's answer right now. | Every runtime's private DNS cache (Golang `DefaultResolver`, JVM `networkaddress.cache.ttl`). |
| **K8s Endpoints ready count** | Pods passing readiness. | Clients that resolved before a pod became NotReady and kept the connection open. |
| **Metrics to add** | Registry size, heartbeat lag, DNS TTL histogram, connect-error rate **per target IP**, pool re-resolve count. | Nothing useful if you only watch overall error rate. |

**Operational rule:** treat "discovery healthy" as true only when **registry view + client re-resolve behavior + connection lifetime** all agree.

---

## Mathematical Model: Freshness Lag & Stale Hit Probability

If an instance dies at time $t_0$ and the slowest cache on the path has TTL $T$:

$$\text{worst-case stale window} \approx T_{\text{DNS}} + T_{\text{runtime}} + T_{\text{pool}}$$

Example: DNS TTL $60\text{s}$ + JVM infinite cache (effectively unbounded until restart) + pool holding connections $10\text{min}$ → **minutes of stale traffic**.

Probability that a random request after death still hits a stale endpoint (uniform over a window $W$):

$$P(\text{stale}) \approx \frac{\min(W, T_{\text{eff}})}{W}$$

| Cache layer | Typical $T$ | Architectural implication |
| :--- | :--- | :--- |
| Registry push / watch | $< 1\text{s}$ | Near-real-time (Consul, etcd watch, K8s informer) |
| Short DNS TTL | $5$–$30\text{s}$ | Acceptable for many services if clients re-resolve |
| Default DNS TTL | $60$–$300\text{s}$ | Failover feels "stuck" |
| Runtime DNS forever | $\infty$ | Classic JVM/pool trap—must configure |
| Sticky TCP pool | connection lifetime | Re-resolve on failure; cap `MaxConnAge` |

**Headroom rule:** for dynamic backends, aim for effective freshness $\le 5\text{–}15\text{s}$, or use a watch-based client/mesh.

---

## Metrics, Percentiles & Worked Example

| Metric | Who it describes | Alert idea |
| :--- | :--- | :--- |
| **Registry members healthy** | Fleet truth | Drop when $<$ min replicas |
| **Connect errors / target IP** | Stale or bad endpoint | Spike after scale-in → discovery lag |
| **DNS lookup p99** | Control-plane latency | Rarely the bottleneck vs stale answers |
| **Average "looks fine"** | Fleet mean | Hides one pod with reused IP |

**Worked example (the average lies):** 11 of 12 payments pods healthy. Mean "health" = $91.7\%$. But the caller's pool still holds the **one recycled IP** now owned by a debug sidecar. $8\%$ of checkout calls fail intermittently while dashboards look "mostly green."

---

## Compounding Effects at Scale

With $N$ downstream dependencies each resolved independently, probability that **at least one** resolution is stale:

$$P(\ge 1\text{ stale}) = 1 - (1 - p)^N$$

| $N$ deps | $p=0.01$ stale | $p=0.05$ stale |
| :--- | :--- | :--- |
| 1 | $1\%$ | $5\%$ |
| 5 | $5\%$ | $23\%$ |
| 10 | $10\%$ | $40\%$ |
| 20 | $18\%$ | $64\%$ |
| 50 | $39\%$ | $92\%$ |

Microservices with large fan-out feel discovery lag as **mysterious intermittent failures**, not clean outages.

---

## Numbers Every Backend Engineer Must Know

| Operation | Layer | Typical latency / behavior | Implication |
| :--- | :--- | :--- | :--- |
| etcd/Consul watch notify | Control plane | $\sim 10$–$100\text{ms}$ | Near-live endpoint updates |
| K8s EndpointSlice propagate | Cluster | $\sim 1$–$5\text{s}$ | Brief blackhole after pod delete |
| DNS with TTL $30\text{s}$ | Resolver | up to $30\text{s}$ stale | Too slow for aggressive scale-in |
| JVM DNS default (old) | Runtime | cache forever | Must set `networkaddress.cache.ttl` |
| TCP connect to dead IP | Network | $\sim 1$–$30\text{s}$ timeout | User-visible hang if pool keeps it |
| IP recycle in cloud | Infra | seconds–minutes | Stale IP may hit **wrong** service |

---

## Protocol & Network Deep Dive

### Client-Side vs Server-Side Sequence

#### Client-side discovery

```mermaid
sequenceDiagram
    participant C as Caller
    participant R as Registry
    participant P as payments pod

    C->>R: GET /health/service/payments?passing=true
    R-->>C: [(ip1,8000), (ip2,8000)]
    C->>P: TCP+HTTP to chosen instance
```

#### Server-side discovery

```mermaid
sequenceDiagram
    participant C as Caller
    participant LB as Service VIP / LB
    participant P as payments pod

    C->>LB: HTTP to payments.default.svc
    LB->>P: forward to ready endpoint
```

### DNS Caveats

1. Resolvers cache until TTL expires—removed instances keep receiving traffic.
2. Some runtimes cache DNS forever unless configured.
3. Use short TTLs for dynamic services **and** clients that re-resolve on connection failure.
4. A service mesh combines both: sidecar does client-side work; your code makes a plain call.

---

## Hierarchical Budgets & Capacity Sizing

| Tier | Freshness / timeout budget | Notes |
| :--- | :--- | :--- |
| Registry HA | Quorum write $< 100\text{ms}$ p99 | Raft/Zab; clients cache last-known list |
| Lookup path | $< 50\text{ms}$ p99 | Prefer watches over polling every request |
| Connect timeout | $1$–$2\text{s}$ | Fail fast on stale IP |
| Connection max age | $30$–$120\text{s}$ | Forces re-resolve even if no error |
| Heartbeat interval | $5$–$10\text{s}$, miss $3\times$ | Deregister silent deaths |

Derive caller timeouts so a stale IP fails **before** the user-facing deadline expires.

---

## Top Engineering Mitigation Techniques

1. **Watch-based clients / mesh** — push endpoint updates instead of waiting on DNS TTL.
2. **Re-resolve on failure + MaxConnAge** — kill sticky stale sockets.
3. **Health-gated registration** — only Ready/passing instances enter the directory ([lesson 07](../07-health-checks/README.md)).
4. **Graceful deregister on SIGTERM** — remove before connections drain finishes.
5. **HA registry** — Raft quorum; never a single VM "Consul."
6. **Headless + StatefulSet** — stable per-pod DNS for stateful peers.

---

## Production War Story (SEV-1): Stale DNS + Connection Pool

**Severity & Impact:** Intermittent DB query failures for ~10 minutes after a replica replacement; customer checkout error rate spiked to `4%`. Detected via connect-error-by-target alerts; resolved after pod restarts.

**What Happened:** A service resolved a database replica set by DNS with a `60 s` TTL and a connection pool that cached the answer.

```python
# Anti-pattern: resolve once, pool forever
addrs = socket.getaddrinfo("db-replica.internal", 5432)  # cached by runtime
pool = create_pool(addrs[0])  # never re-resolves
```

```mermaid
sequenceDiagram
    participant App
    participant DNS
    participant IP as Recycled IP (10.0.4.88)

    App->>DNS: resolve db-replica (TTL 60s)
    DNS-->>App: 10.0.4.88
    Note over App: Pool holds 10.0.4.88 for 10 min
    Note over IP: Replica replaced · IP reused by other svc
    App->>IP: query via pooled connection
    IP-->>App: wrong service / RST / garbage
```

**RCA:** Discovery freshness limited by the **slowest** cache (pool lifetime ≫ DNS TTL). IP reuse made failures look "random."

**The Fix:**
1. Re-resolve DNS on connection failure; set max connection lifetime.
2. Move dynamic backends to a registry-aware client.
3. Alert on connection errors **per target address**.

---

## Multi-Language Production Code Tabs

Client-side discovery: fetch healthy instances from Consul, pick one (random / P2C-ready), and re-resolve when dialing fails.

````carousel
```go
package discovery

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"net/http"
	"time"
)

type Instance struct {
	Address string
	Port    int
}

func HealthyInstances(consulURL, name string) ([]Instance, error) {
	client := &http.Client{Timeout: time.Second}
	resp, err := client.Get(fmt.Sprintf("%s/v1/health/service/%s?passing=true", consulURL, name))
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var raw []struct {
		Service struct {
			Address string `json:"Address"`
			Port    int    `json:"Port"`
		} `json:"Service"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&raw); err != nil {
		return nil, err
	}
	out := make([]Instance, 0, len(raw))
	for _, e := range raw {
		out = append(out, Instance{Address: e.Service.Address, Port: e.Service.Port})
	}
	return out, nil
}

func Pick(instances []Instance) (Instance, error) {
	if len(instances) == 0 {
		return Instance{}, fmt.Errorf("no healthy instances")
	}
	return instances[rand.Intn(len(instances))], nil
}
```
<!-- slide -->
```typescript
type Instance = { address: string; port: number };

export async function healthyInstances(
  consulUrl: string,
  name: string,
  signal?: AbortSignal
): Promise<Instance[]> {
  const res = await fetch(
    `${consulUrl}/v1/health/service/${encodeURIComponent(name)}?passing=true`,
    { signal }
  );
  if (!res.ok) throw new Error(`consul ${res.status}`);
  const raw = (await res.json()) as Array<{ Service: { Address: string; Port: number } }>;
  return raw.map((e) => ({ address: e.Service.Address, port: e.Service.Port }));
}

export function pick(instances: Instance[]): Instance {
  if (!instances.length) throw new Error("no healthy instances");
  return instances[Math.floor(Math.random() * instances.length)]!;
}
```
<!-- slide -->
```python
import random
import requests

def healthy_instances(consul_url: str, name: str) -> list[tuple[str, int]]:
    r = requests.get(
        f"{consul_url}/v1/health/service/{name}?passing=true",
        timeout=1,
    )
    r.raise_for_status()
    return [(e["Service"]["Address"], e["Service"]["Port"]) for e in r.json()]

def pick(instances: list[tuple[str, int]]) -> tuple[str, int]:
    if not instances:
        raise RuntimeError("no healthy instances")
    return random.choice(instances)

# Usage: addr, port = pick(healthy_instances("http://consul:8500", "payments"))
```
<!-- slide -->
```csharp
using System.Net.Http.Json;
using System.Text.Json.Serialization;

public sealed record Instance(string Address, int Port);

public static class ConsulDiscovery
{
    public static async Task<IReadOnlyList<Instance>> HealthyInstancesAsync(
        HttpClient http, string consulUrl, string name, CancellationToken ct = default)
    {
        var url = $"{consulUrl.TrimEnd('/')}/v1/health/service/{Uri.EscapeDataString(name)}?passing=true";
        var raw = await http.GetFromJsonAsync<List<ConsulEntry>>(url, ct)
                  ?? throw new InvalidOperationException("empty consul response");
        return raw.Select(e => new Instance(e.Service.Address, e.Service.Port)).ToList();
    }

    public static Instance Pick(IReadOnlyList<Instance> instances) =>
        instances.Count == 0
            ? throw new InvalidOperationException("no healthy instances")
            : instances[Random.Shared.Next(instances.Count)];

    private sealed class ConsulEntry
    {
        [JsonPropertyName("Service")] public ServiceInfo Service { get; set; } = new();
    }
    private sealed class ServiceInfo
    {
        [JsonPropertyName("Address")] public string Address { get; set; } = "";
        [JsonPropertyName("Port")] public int Port { get; set; }
    }
}
```
````

---

## Hands-On CLI Verification Workflows

### 1. Inspect Kubernetes Service endpoints

```bash
kubectl get svc payments -o wide
kubectl get endpointslices -l kubernetes.io/service-name=payments -o yaml
```

Only Ready pods should appear. Delete a pod and watch EndpointSlices drop it within seconds.

### 2. Dig cluster DNS (from a debug pod)

```bash
kubectl run -it --rm dig --image=busybox:1.36 --restart=Never -- \
  nslookup payments.default.svc.cluster.local
```

ClusterIP Service → one VIP. Headless (`clusterIP: None`) → multiple pod A records.

### 3. Simulate stale-cache math locally

```bash
python3 -c "N=10; p=0.05; print(1-(1-p)**N)"
```

Expected ≈ `0.40` — 40% chance at least one of ten deps is stale at $p=5\%$.

---

> [!pitfall]
> **Common Pitfall — The Infinite Runtime DNS & Pool Cache:** Lowering a DNS record's TTL to `10 s` does nothing if the caller's JVM caches DNS forever or its HTTP/DB connection pool holds sockets open for hours. Always cap `MaxConnAge` (e.g., `30–120 s`), configure runtime DNS TTLs, and re-resolve on connection errors.

## Common Mistakes to Avoid

- Hard-coded IPs or manually edited host lists.
- Registry that is a single point of failure.
- Relying on DNS without understanding TTL **and** client caching.
- No health checks, so dead instances stay registered.
- Mixing discovery styles in one system without a plan.
- Forgetting to deregister on graceful shutdown.
- Connection pools that never re-resolve.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Service registry** | Live directory of instances with address, port, and health. |
| **Client-side discovery** | Caller queries the registry and picks an instance itself. |
| **Server-side discovery** | Router/LB does the lookup; clients dial a fixed name/VIP. |
| **DNS TTL** | Maximum time resolvers may reuse an answer. |
| **SRV record** | DNS record that includes host and port. |
| **Headless Service** | K8s Service that returns pod IPs via DNS. |
| **kube-proxy / eBPF** | Programs Service routing on each node. |
| **Service mesh** | Sidecars + control plane for discovery, LB, retries, mTLS. |

---

## Interview Practice Questions

<details>
<summary><strong>1. What is service discovery? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
A way for services to find healthy instances of other services by name, using a registry, DNS, or a platform such as Kubernetes.
</details>

<details>
<summary><strong>2. Name some registries. [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Consul, etcd, ZooKeeper, Eureka, and Kubernetes Endpoints / EndpointSlices.
</details>

<details>
<summary><strong>3. Client-side versus server-side discovery? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Client-side: the caller queries the registry and balances itself—no extra hop, but needs a per-language library. Server-side: the caller hits a router that does the lookup—simple clients, extra hop, router must be HA.
</details>

<details>
<summary><strong>4. What does a Kubernetes Service give you? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
A stable DNS name and virtual IP that kube-proxy (or eBPF) spreads across Ready pods. Clients never see pod IPs for a normal ClusterIP Service.
</details>

<details>
<summary><strong>5. Instances come and go constantly. How do callers stay up to date? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Registry with heartbeats and health checks (or platform Endpoints), plus clients that refresh, re-resolve on failure, and cap connection lifetime—or a mesh that watches the control plane.
</details>

<details>
<summary><strong>6. DNS keeps returning removed instances. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Lower TTLs, fix client/runtime caching, re-resolve on failure, or switch to a registry-aware client or mesh. Lesson: discovery freshness = slowest cache.
</details>

<details>
<summary><strong>7. Choose discovery for a polyglot company. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Server-side (K8s Service, ALB) or mesh-based discovery so no per-language client library is required.
</details>

<details>
<summary><strong>8. Stateful pods need individual addresses. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
A headless Service returns each pod's IP, often with stable names through a StatefulSet (`pod-0.svc…`).
</details>

<details>
<summary><strong>9. Can the registry be a SPOF? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Yes. Run it clustered (Raft/Zab quorum) and let clients cache the last-known list so a brief registry outage does not halt all RPC.
</details>

<details>
<summary><strong>10. AP or CP registry? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Eureka favors availability and may serve stale data (AP). Consul, etcd, and ZooKeeper favor consistency (CP) via quorum.
</details>

<details>
<summary><strong>11. What does a mesh add over plain DNS? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Per-request balancing, retries, timeouts, mTLS, and metrics in the sidecar—policy in config, not application code.
</details>

<details>
<summary><strong>12. Is DNS discovery real-time? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No. It follows TTLs and resolver/runtime caches, so it lags behind instance changes. Treat it as eventually consistent unless you add watches or short TTL + aggressive re-resolve.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Service Discovery — Master Cheat Sheet
> ### 1. Discovery Patterns
> - **Client-Side:** Caller queries registry (Consul, Eureka, gRPC xDS) and balances directly—no extra hop, requires per-language client logic.
> - **Server-Side:** Caller dials a fixed VIP/LB (K8s `ClusterIP`, AWS ALB) that resolves Ready backends—dumb clients, extra hop.
> - **DNS-Based:** Returns A/AAAA/SRV records—language-universal, but lags by DNS TTL + runtime cache + pool lifetime.
> - **Service Mesh:** Sidecar proxy (Envoy/Istio/Linkerd) watches control plane and handles LB, retries, and mTLS transparently.
>
> ### 2. Kubernetes Primitives
> - **ClusterIP Service:** Stable DNS + VIP; `kube-proxy`/eBPF routes to Ready pods in `EndpointSlices`.
> - **Headless Service (`clusterIP: None`):** DNS returns individual pod IPs directly (used for StatefulSets).
>
> ### 3. Freshness & Reliability Math
> - **Stale Window:** $\approx T_{\text{DNS}} + T_{\text{runtime}} + T_{\text{pool}}$ (target $\le 5\text{–}15\text{ s}$ or use watches).
> - **Fan-out Risk:** $P(\ge 1\text{ stale among } N\text{ deps}) = 1 - (1 - p)^N$ ($40\%$ at $N=10, p=0.05$).
>
> ### 4. Production Checklist
> - [ ] Run the registry as a Raft/Zab quorum and cache last-known endpoints on clients
> - [ ] Gate registration on `/readyz` and deregister immediately on `SIGTERM`
> - [ ] Cap `MaxConnAge` (`30–120 s`) and re-resolve DNS on connection failure
> - [ ] Alert on connect errors **per target IP** to catch recycled-IP blackholes

---

## Interview questions

> [!interview]
> **What is the trade-off between client-side and server-side service discovery?**  
> Client-side discovery (e.g., Eureka or gRPC xDS) eliminates the extra network hop and lets the client use smart algorithms like P2C, but requires maintaining discovery/LB libraries across every language. Server-side discovery (e.g., Kubernetes `ClusterIP` or AWS ALB) keeps clients simple and language-agnostic at the cost of an extra proxy hop that must itself be highly available.

> [!interview]
> **Why did lowering DNS TTL to 15 seconds not stop traffic from hitting terminated pods?**  
> Discovery freshness is bounded by the *slowest* cache on the path: `T_DNS + T_runtime + T_pool`. Even with a 15 s DNS TTL, older JVM defaults cache DNS forever, and HTTP/DB connection pools keep sockets open to old IPs for minutes. You must configure runtime DNS TTLs, cap `MaxConnAge`, and re-resolve on connection errors—or use a watch-based client/mesh.

> [!interview]
> **Should a service registry be AP (like Eureka) or CP (like Consul/etcd/ZooKeeper)?**  
> CP registries (Raft/Zab quorum) guarantee a consistent view of membership across callers, though they reject writes during quorum loss (clients rely on their cached last-known list). AP registries (Eureka) stay writable during partitions and favor availability, at the risk of serving slightly stale endpoint lists.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Service Discovery Quiz](/practice/quiz/lb-service-discovery/).

<details>
<summary><strong>1. When should you use a Kubernetes Headless Service (`clusterIP: None`) instead of a standard `ClusterIP` Service?</strong></summary>

When callers need individual pod IPs directly (such as StatefulSet peers in Kafka, Cassandra, or sharded databases) rather than a single load-balanced VIP.
</details>

<details>
<summary><strong>2. What extra information does a DNS `SRV` record carry compared to an `A` record?</strong></summary>

Both the target hostname **and the port number** (plus priority and weight), which is essential when services run on dynamic ports.
</details>

<details>
<summary><strong>3. If each of 10 downstream dependencies has a 5% chance ($p = 0.05$) of returning a stale endpoint, what is the probability at least one is stale?</strong></summary>

$1 - (1 - 0.05)^{10} \approx 40\%$.
</details>

<details>
<summary><strong>4. Why is IP recycling in cloud VPCs or Kubernetes especially dangerous with long-lived connection pools?</strong></summary>

A pooled socket pointing to a terminated pod's IP may silently connect to a *different* service that later got assigned that recycled IP.
</details>

<details>
<summary><strong>5. How does a service mesh (Istio/Linkerd) combine client-side and server-side discovery ergonomics?</strong></summary>

Application code makes a simple call to a logical name (server-side ergonomics), while the local sidecar proxy watches the control plane and performs client-side P2C balancing, retries, and mTLS.
</details>

<details>
<summary><strong>6. What happens to a Kubernetes pod's `EndpointSlice` entry when its `/readyz` probe fails?</strong></summary>

The pod is marked unready/removed from active endpoints within seconds so `kube-proxy`/eBPF stops sending new traffic to it without killing the pod.
</details>

---

## Free PDF notes

Download these notes as a printable PDF: [SD-G-008.pdf](/notes/system-design/SD-G-008.pdf).

---

## Sources

- [Chris Richardson — Pattern: Service Registry](https://microservices.io/patterns/service-registry.html)
- [Consul Docs — Service Discovery](https://developer.hashicorp.com/consul/docs/discovery/services)
- [Kubernetes Docs — Service](https://kubernetes.io/docs/concepts/services-networking/service/)
- [etcd Docs — Learning etcd](https://etcd.io/docs/)

---

## Next

Next comes [Lesson 09: Reverse Proxy Config in Production](../09-reverse-proxy-config-in-production/README.md): timeouts, buffering, bounded retries, and why defaults are not production settings. See [the track overview](../README.md) for the whole series.
