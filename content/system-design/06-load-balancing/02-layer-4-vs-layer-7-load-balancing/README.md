# Lesson 02: Layer 4 vs Layer 7 Load Balancing — NLB vs ALB, TLS Placement

<!-- hero: hld -->
**Track 06: Load Balancing · Lesson 2 of 14** · Prerequisites: [Lesson 01: Load Balancer Fundamentals](../01-load-balancer-fundamentals/README.md)

> [!sixty]
> 1. **L4 balances connections; L7 balances requests.** Layer 4 routes TCP/UDP by IP and port without reading payloads; Layer 7 terminates connections, parses HTTP, and routes by path, host, header, or cookie.
> 2. **HTTP/2 and gRPC break L4 balancing.** Because one long-lived TCP connection multiplexes thousands of requests, L4 pins all work from a heavy client onto one backend.
> 3. **Pick TLS placement deliberately.** Terminate at L7 for smart routing and cert centralization, passthrough at L4 for end-to-end encryption, or re-encrypt to backends on untrusted networks.
> 4. **Combine L4 and L7 at massive scale.** Put an L4 edge (anycast or AWS NLB) in front of a horizontally scaled fleet of L7 proxies (ALB, Envoy, NGINX).
> 5. **Watch per-backend RPS and CPU, not just connection counts.** L4 dashboards can show equal open TCP connections while two backends burn at 95% CPU.

> [!TIP]
> **Free PDF Notes:** [Download SD-G-002.pdf](/notes/system-design/SD-G-002.pdf)

## Roadmap

Choosing between Layer 4 and Layer 7 load balancing—and knowing where to terminate TLS—determines both your routing flexibility and how evenly multiplexed traffic is distributed.

After this lecture you will be able to:
- Contrast Layer 4 (transport) and Layer 7 (application) load balancing across routing signals, latency, and observability.
- Explain why long-lived HTTP/2 and gRPC connections skew load behind an L4 balancer and how L7 or max connection age fixes it.
- Choose between TLS termination, TLS passthrough, and re-encryption based on routing and security requirements.
- Design a two-tier L4 edge → L7 proxy fleet architecture for millions of concurrent connections.
- Identify idle-timeout mismatches and proxy body buffering traps before they cause 502s or OOMs.

> [!key]
> A Layer 4 load balancer forwards TCP/UDP by IP and port (fast, protocol-agnostic, connection-level), while a Layer 7 load balancer parses HTTP to route per request by path, host, header, or cookie—use L7 for HTTP/2 and gRPC, and combine L4 in front of L7 at scale.

> [!model]
> **Mental Model — Postal Envelope vs. Opened Letter:** An L4 load balancer only reads the outside of the envelope (source/destination IP and port) and hands the whole mailbag (TCP connection) to one clerk. An L7 load balancer opens the envelope, reads the letter (URL path, headers, cookies), and routes each individual request to the specialized clerk—slower per letter, but essential when one envelope holds 10,000 requests.

---

## 1. Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Layer 4 (transport)** | Routes by IP/port; does not read payload | AWS NLB, HAProxy `mode tcp` |
| **Layer 7 (application)** | Terminates, parses HTTP, routes by content | AWS ALB, NGINX, Envoy |
| **TLS passthrough** | Encrypted bytes forwarded untouched | NLB → app terminates TLS |
| **TLS termination** | LB decrypts; may re-encrypt to backends | ALB HTTPS listener |
| **Balancing unit** | L4: connection · L7: request | Critical for HTTP/2 & gRPC |

---

## 2. Component Breakdown, Anatomy & Observability Gap

| Aspect | Layer 4 | Layer 7 |
| :--- | :--- | :--- |
| Routing decision | IP and port only | Path, host, header, cookie, method |
| Speed / cost | Very low overhead | Higher CPU/memory per request |
| Protocols | Any TCP/UDP | HTTP, HTTP/2, gRPC, WebSocket |
| TLS | Passthrough (or terminate in some products) | Usually terminates; can re-encrypt |
| Features | Health checks, source-IP affinity | Rewrites, retries, rate limits, auth, WAF |
| Observability | Connections, bytes | Per-request latency, status, URLs |

> [!WARNING]
> **The Observability Gap:** L4 metrics show even **connection** counts while one backend can still be drowning in multiplexed **requests**. Measure **per-backend RPS and CPU**, not only open TCP connections — especially for gRPC/HTTP/2.

```mermaid
flowchart TD
    C1[L4: Client conn] --> P1[Backend A forever]
    C2[L7: Client conn] --> Proxy --> A[A / B / C]
```

---

## 3. Mathematical Model & Saturation

Under HTTP/2/gRPC, one connection carries rate $r$ requests/s. With L4 and $K$ sticky long-lived clients on one backend:

$$
\lambda_{\text{hot}} = \sum_{i \in \text{clients on backend}} r_i
$$

While other backends may sit near idle. L7 spreads each request, so expected load per backend with $N$ backends and total rate $\Lambda$:

$$
\mathbb{E}[\lambda_j] \approx \frac{\Lambda}{N}
$$

| Pattern | Imbalance risk |
| :--- | :--- |
| Short HTTP/1.1, L4 RR | Low |
| Long HTTP/2/gRPC, L4 | High (work ≠ connections) |
| Same traffic, L7 per-request | Low |

Keep L7 proxy fleet at 60–70% CPU; push connection scale to an L4 edge.

---

## 4. Metrics, Percentiles & Distributions

| Metric | Layer | Use |
| :--- | :--- | :--- |
| Concurrent connections | L4/L7 | Capacity cliff |
| Requests per connection | L7 | Multiplex skew |
| Per-backend CPU p99 | Both | Catch hot backends |
| TLS handshake rate | L7 edge | CPU budget |
| Idle timeout mismatches | Both | Random 502s |

---

## 5. Compounding Effects at Scale

If each of $C$ clients opens 1 long-lived gRPC connection and L4 pins them:

$$
P(\text{backend } j \text{ gets } k \text{ clients}) \sim \text{Binomial}(C, 1/N)
$$

Variance grows with $C$; a few unlucky backends absorb most work. **Max connection age** forces reconnect → rebalance.

| Clients $C$ | Backends $N$ | Typical skew without L7/P2C |
| :--- | :--- | :--- |
| 100 | 8 | Mild |
| 10,000 | 8 | Severe after rolling restarts |
| 5M concurrent | — | Need L4 edge + L7 fleet |

---

## 6. Numbers Every Backend Engineer Must Know

| Fact | Value |
| :--- | :--- |
| L4 added latency | Sub-ms typical |
| L7 parse + route | ~1–5 ms class |
| AWS NLB | L4, static IPs, huge CPS |
| AWS ALB | L7 path/host/header rules |
| Common pattern | NLB → ALB/Envoy fleet |

---

## 7. Protocol & Network Deep Dive

**TLS placement:**

1. **Terminate at LB** — decrypt, route, plain or re-encrypt to targets; one place for certs.
2. **Passthrough** — encrypted bytes untouched; no content routing.
3. **Re-encrypt** — terminate for routing, new TLS to target (defense in depth).

```mermaid
sequenceDiagram
    participant Client
    participant L4 as L4 edge (NLB)
    participant L7 as L7 proxy
    Client->>L4: TCP/TLS
    L4->>L7: forward connection
    L7->>L7: read Host / path / headers
    Note over L7: route to pooled Svc
    L7-->>Client: response
```

---

## 8. Hierarchical Budgets & Capacity Sizing

| Need | Choose | Why |
| :--- | :--- | :--- |
| Raw TCP/UDP, millions of conns | L4 (NLB) | No HTTP parse |
| Path/host/header/cookie routing | L7 (ALB) | Understands HTTP |
| WebSocket / gRPC / HTTP/2 | Prefer L7 | Per-request balance + metrics |
| End-to-end encryption | L4 passthrough | LB never decrypts |
| WAF, auth, per-route metrics | L7 | Needs request visibility |

**Large-scale pattern:** L4 edge (stable IPs, huge CPS) → fleet of L7 proxies (smart routing, scale horizontally).

---

## 9. Top Engineering Mitigation Techniques

1. L7 (or client-side LB) for gRPC/HTTP/2.
2. Max connection age to force rebalance.
3. L4 in front of L7 for mega connection counts.
4. Re-encrypt on untrusted internal networks.
5. Alert on **per-backend load skew**, not only pool averages.

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Impact:** gRPC services behind L4 NLB. Long-lived connections after rolling restarts landed on **2 of 8** backends → 95% CPU / timeouts; six backends ~20% CPU.

```mermaid
sequenceDiagram
    participant Clients
    participant NLB as L4 NLB
    participant Backends as Backends A–H
    Clients->>NLB: 1 conn each (hours lived)
    NLB->>Backends: most conns on A,B after restarts
    Note over Backends: A,B: 95% CPU, timeouts<br/>C–H: ~20% CPU
```

**Fix:** Envoy L7 per-request balancing; max connection age; skew alerts.  
**Lesson:** Balancing connections ≠ balancing work when connections are multiplexed.

---

## 11. Multi-Language Production Code

Path-based “L7” routing vs L4-style hash of connection key.

````carousel
```go
package route

import "strings"

type Pool string

func RouteByPath(path string) Pool {
	switch {
	case strings.HasPrefix(path, "/api/orders/"):
		return "orders"
	case strings.HasPrefix(path, "/api/users/"):
		return "users"
	default:
		return "default"
	}
}

// L4-style: sticky for life of connection key
func L4Backend(connID string, backends []string) string {
	h := 0
	for i := 0; i < len(connID); i++ {
		h = 31*h + int(connID[i])
	}
	if h < 0 {
		h = -h
	}
	return backends[h%len(backends)]
}
```
<!-- slide -->
```typescript
export function routeByPath(path: string): "orders" | "users" | "default" {
  if (path.startsWith("/api/orders/")) return "orders";
  if (path.startsWith("/api/users/")) return "users";
  return "default";
}

export function l4Backend(connId: string, backends: string[]): string {
  let h = 0;
  for (let i = 0; i < connId.length; i++) h = (Math.imul(31, h) + connId.charCodeAt(i)) | 0;
  return backends[Math.abs(h) % backends.length];
}
```
<!-- slide -->
```python
def route_by_path(path: str) -> str:
    if path.startswith("/api/orders/"):
        return "orders"
    if path.startswith("/api/users/"):
        return "users"
    return "default"

def l4_backend(conn_id: str, backends: list[str]) -> str:
    return backends[hash(conn_id) % len(backends)]
```
<!-- slide -->
```csharp
public static class Router
{
    public static string RouteByPath(string path) => path switch
    {
        var p when p.StartsWith("/api/orders/") => "orders",
        var p when p.StartsWith("/api/users/") => "users",
        _ => "default"
    };

    public static string L4Backend(string connId, string[] backends)
    {
        var h = connId.GetHashCode();
        return backends[Math.Abs(h % backends.Length)];
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
# Simulate L4 skew: 10000 clients, 8 backends, one conn each
python -c "
import random
from collections import Counter
N,C=8,10000
c=Counter(random.randrange(N) for _ in range(C))
print(sorted(c.values()), 'min/max', min(c.values()), max(c.values()))
"
```

NGINX path routing sketch / HAProxy TCP mode:

```text
# L7 path pools
location /api/orders/ { proxy_pass http://orders; }
location /api/users/  { proxy_pass http://users; }

# L4 TCP passthrough
frontend game
    mode tcp
    bind *:7777
    default_backend game_servers
```

---

> [!pitfall]
> **Common Pitfall — Multiplexing Blind Spot:** Rolling out gRPC or HTTP/2 behind an L4 NLB often looks balanced on a TCP connection graph while newly restarted backends sit nearly idle and older backends saturate at 95% CPU. Always use L7 per-request balancing or enforce `max_connection_age`.

## 13. Common Mistakes to Avoid

- L4 for gRPC/HTTP/2 → skewed load.
- L7 for a protocol the proxy does not understand.
- Terminate TLS at L7 without re-encrypting on untrusted networks.
- Single L7 proxy as bottleneck/SPOF.
- Buffering huge bodies in the proxy → OOM.
- Idle-timeout mismatches between LB and backend.

---

## 14. Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Layer 4** | Transport balancing by IP and port |
| **Layer 7** | Application balancing by request content |
| **TLS passthrough** | LB forwards encrypted bytes |
| **TLS termination** | LB decrypts |
| **NLB / ALB** | AWS L4 / L7 load balancers |
| **HTTP/2 multiplexing** | Many requests on one connection |
| **Listener rule** | L7 match-and-route rule |
| **Max connection age** | Force periodic reconnect |
| **Anycast** | One IP from many nodes |

---

## 15. Complete 12 System Design Interview Q&As

<details>
<summary><strong>Q1. Difference between layer 4 and layer 7 load balancing? [BASIC]</strong></summary>

L4 routes TCP/UDP by IP and port; L7 reads HTTP and can route by path, host, header, or cookie.

</details>

<details>
<summary><strong>Q2. Which is faster? [BASIC]</strong></summary>

Layer 4 — it does not parse requests or (usually) terminate application connections.

</details>

<details>
<summary><strong>Q3. When do you need layer 7? [BASIC]</strong></summary>

Path/host routing, header canaries, rewrites, retries, rate limits, auth, or per-request metrics.

</details>

<details>
<summary><strong>Q4. When is layer 4 enough? [BASIC]</strong></summary>

Non-HTTP protocols, TLS passthrough, extreme connection counts, or simple spreading without smart routing.

</details>

<details>
<summary><strong>Q5. gRPC traffic uneven behind your LB. Fix? [SCENARIO]</strong></summary>

Use an L7 proxy that balances per request, or client-side balancing; add max connection age so connections rebalance.

</details>

<details>
<summary><strong>Q6. Route /api to services and /static to a CDN origin. [SCENARIO]</strong></summary>

Layer 7 listener rules matching path prefixes to separate target groups.

</details>

<details>
<summary><strong>Q7. Design the entry for 5 million concurrent connections. [SCENARIO]</strong></summary>

An L4 tier (anycast or NLB) in front of a scalable fleet of L7 proxies.

</details>

<details>
<summary><strong>Q8. Do you terminate TLS at the LB? [SCENARIO]</strong></summary>

Usually yes for routing and offload; re-encrypt to backends if the internal network is untrusted or compliance requires it.

</details>

<details>
<summary><strong>Q9. Can a layer 4 LB read cookies? [TRICKY]</strong></summary>

No — not unless it terminates the connection, which makes it layer 7 behavior.

</details>

<details>
<summary><strong>Q10. Does layer 7 always cost more? [TRICKY]</strong></summary>

Per request yes, but it often saves backend work via retries, compression, and caching.

</details>

<details>
<summary><strong>Q11. Why do WebSockets complicate balancing? [TRICKY]</strong></summary>

They are long-lived; the choice is made once at upgrade, and load/stickiness follow that single decision.

</details>

<details>
<summary><strong>Q12. Is HTTP/3 balanced at L4? [TRICKY]</strong></summary>

It runs over UDP/QUIC; many balancers handle it at L4 using connection IDs, or terminate it at L7.

</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Layer 4 vs Layer 7 Load Balancing — Master Cheat Sheet
> ### 1. Core Comparison
> - **Layer 4 (Transport):** Routes by IP + port, sub-ms overhead, any TCP/UDP protocol, balances **connections** (e.g., AWS NLB, HAProxy `mode tcp`).
> - **Layer 7 (Application):** Parses HTTP, ~1–5 ms overhead, routes by path/host/header/cookie, balances **requests** (e.g., AWS ALB, Envoy, NGINX).
>
> ### 2. TLS Placement Options
> - **Terminate at LB:** Decrypt at L7 for routing, WAF, and central certs.
> - **Passthrough:** Forward encrypted bytes untouched at L4 (true end-to-end TLS).
> - **Re-encrypt:** Terminate at L7, open new TLS to backend on untrusted networks.
>
> ### 3. Multiplexing & Scale Rules
> - **HTTP/2 & gRPC Trap:** L4 pins long-lived connections; use L7 or client-side LB + `max_connection_age`.
> - **Mega-Scale Pattern:** L4 edge (static IPs, high CPS) → horizontally scaled L7 proxy fleet.
>
> ### 4. Architecture Checklist
> - [ ] Use L7 (or client-side LB) for multiplexed HTTP/2 and gRPC traffic
> - [ ] Align idle timeouts (LB > backend keep-alive) to prevent random 502s
> - [ ] Monitor per-backend RPS and CPU p99, not just open connection counts
> - [ ] Avoid buffering huge request/response bodies in L7 proxy RAM

---

## Interview questions

> [!interview]
> **Why does gRPC traffic often become severely skewed behind an L4 Network Load Balancer?**  
> gRPC multiplexes many RPCs over a single long-lived HTTP/2 TCP connection. An L4 balancer only routes once per TCP connection, so after rolling restarts or unequal client rates, a few backends hold the busiest connections and saturate while others sit idle. Use an L7 proxy (Envoy/ALB) or client-side balancing with a max connection age.

> [!interview]
> **When would you choose TLS passthrough over TLS termination at the load balancer?**  
> Choose TLS passthrough (at L4) when strict compliance or zero-trust policy forbids the load balancer from holding private keys or decrypting payloads, or for non-HTTP TCP protocols. Choose TLS termination (at L7) when you need path/header routing, WAF inspection, or centralized certificate management.

> [!interview]
> **How do you design an entry tier for 5 million concurrent connections that also needs path-based HTTP routing?**  
> Place a Layer 4 tier (anycast or AWS NLB) at the edge for static IPs and massive connection/CPS scale, forwarding into a horizontally scalable fleet of Layer 7 proxies (Envoy/NGINX/ALB) that parse HTTP and route per request.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Layer 4 vs Layer 7 Load Balancing Quiz](/practice/quizzes/lb-layer-4-vs-layer-7-load-balancing/).

<details>
<summary><strong>1. What is the balancing unit of a Layer 4 load balancer vs a Layer 7 load balancer?</strong></summary>

Layer 4 balances **connections** (TCP/UDP flows); Layer 7 balances individual **requests** (HTTP/gRPC messages).
</details>

<details>
<summary><strong>2. Can a Layer 4 load balancer route requests based on the `Host` header or URL path `/api/orders`?</strong></summary>

No. Reading HTTP headers or paths requires terminating and parsing the application payload, which is Layer 7 behavior.
</details>

<details>
<summary><strong>3. What happens if your L7 load balancer's idle timeout is longer than the backend server's keep-alive timeout?</strong></summary>

The backend can close an idle connection right as the LB sends a new request over it, causing intermittent `502 Bad Gateway` errors.
</details>

<details>
<summary><strong>4. Why does adding `max_connection_age` help even when L4 or sticky connections are used?</strong></summary>

It forces long-lived clients to periodically close and reopen connections, allowing newly added or restarted backends to receive a fair share of traffic.
</details>

<details>
<summary><strong>5. If you need end-to-end encryption where the load balancer never sees plaintext payloads, which TLS mode do you use?</strong></summary>

TLS passthrough on a Layer 4 load balancer.
</details>

<details>
<summary><strong>6. Why do large architectures put an L4 NLB in front of an L7 Envoy/NGINX fleet?</strong></summary>

To combine L4's static IPs and ultra-high connection/CPS capacity at the edge with L7's per-request routing, retries, and observability behind it.
</details>

---

## Free PDF notes

[SD-G-002.pdf](/notes/system-design/SD-G-002.pdf)

---

## Sources

- [AWS: NLB vs ALB](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html)
- [Envoy: gRPC load balancing](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancing)
- [NGINX: HTTP load balancing](https://nginx.org/en/docs/http/load_balancing.html)

---

## Next

Next: [Lesson 03: Round Robin vs Weighted Round Robin](../03-round-robin-vs-weighted-round-robin/README.md). Track: [Load Balancing overview](../README.md).
