# Lesson 09: Reverse Proxy Config in Production — Timeouts, Retries, Buffering

<!-- hero: hld -->
**Track 06: Load Balancing · Lesson 9 of 14** · Prerequisites: [Lesson 08: Service Discovery](../08-service-discovery/README.md), [Lesson 02: Layer 4 vs Layer 7](../02-layer-4-vs-layer-7-load-balancing/README.md)

> [!sixty]
> 1. **Defaults are laptop settings, not production config.** NGINX's default `60 s` read timeout lets one hung dependency tie up every worker and exhaust file descriptors within seconds.
> 2. **Nest timeouts strictly inward.** Every inner hop must have a shorter timeout than its caller ($T_{\text{inner}} < T_{\text{outer}} - \text{slack}$), or backends waste CPU on requests the client already abandoned.
> 3. **Bound retries to idempotent methods with a budget.** Unbounded retries across $L$ layers multiply load by $R^L$ ($3^3 = 27\times$); retry at one layer, only on safe/idempotent calls, and cap retries at $\le 20\%$ of traffic.
> 4. **Buffer normal APIs; disable buffering for streams.** Buffering shields app workers from slow mobile clients, but must be turned off (`proxy_buffering off`) for SSE and LLM token streams.
> 5. **Enforce limits and upstream keepalive.** Always set `client_max_body_size`, client header/body timeouts (Slowloris defense), rate limits, and `keepalive` pools to upstreams.

> [!TIP]
> **Free PDF Notes:** [Download SD-G-009.pdf](/notes/system-design/SD-G-009.pdf) · [Phase 3 Notes (PDF)](/notes/system-design/Phase3_Caching_Scaling_Traffic_Notes.pdf)

## Roadmap

A reverse proxy is only as reliable as its timeouts, retry budgets, and buffering rules—misconfiguring any of them turns a minor downstream slowdown into a cascading outage.

After this lecture you will be able to:
- Size connect, read, and client-idle timeouts using Little's Law ($L = \lambda W$) and strict inward deadline nesting.
- Prevent $R^L$ retry amplification storms using idempotent-only retries, per-try timeouts, retry budgets ($\le 20\%$), and circuit breakers.
- Choose when to enable request/response buffering versus `proxy_buffering off` for SSE and LLM streaming.
- Configure upstream keepalive pools, `client_max_body_size`, and Slowloris protections in NGINX/Envoy.
- Instrument proxy observability (`X-Request-Id`, `upstream_addr`, `upstream_response_time`, and `upstream_rq_retry`).

> [!key]
> Production reverse-proxy config replaces generous defaults with short connect timeouts, inward-nested read deadlines, idempotent-only budgeted retries at a single layer, intentional buffering rules, and explicit body/rate/keepalive limits.

> [!model]
> **Mental Model — Hotel Concierge:** A reverse proxy is a hotel concierge who keeps guests out of the back corridors. The concierge stops guests from dumping truckloads of luggage in the lobby (`client_max_body_size`), refuses to wait 60 seconds for a stalled kitchen (`proxy_read_timeout`), never re-orders a non-refundable steak three times (`idempotent retries`), and passes live updates straight through when a guest is on a streaming call (`proxy_buffering off`).

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Reverse proxy** | Front-end server that accepts client requests and forwards to backends. | NGINX, Envoy, HAProxy terminate TLS, route, buffer, limit. |
| **Upstream** | Named pool of backend servers. | `upstream api { … }` / Envoy cluster. |
| **Buffering** | Proxy holds full request/response before forwarding. | Protects workers from slow clients; must be off for streaming. |
| **Connect timeout** | Max wait to establish upstream TCP. | `1–2 s` so dead backends fail fast. |
| **Read / response timeout** | Max wait for upstream bytes. | Fit slowest *normal* request—not the `60 s` default. |
| **Retry budget** | Cap on share of traffic that may be retries. | Keeps retries ≤ ~20% so outages do not amplify. |
| **Idempotent** | Safe to repeat without changing meaning. | GET, PUT with keys; not bare POST `/charge`. |
| **Circuit breaker** | Stops sending to a failing target. | Caps pending requests / consecutive 5xx. |

---

## Visual Mental Models & Architecture

### The Question: Why Did a 200 ms API Melt Behind a "Healthy" Proxy?

A proxy kept the default `60 s` read timeout in front of an API with `200 ms` normal latency. One hung dependency made every request wait a full minute, filled workers, and client retries tripled traffic until the proxy itself fell over.

### Everyday Picture: A Hotel Concierge

The reverse proxy is the concierge: guests never wander the back corridors. The concierge decides which desk handles the request, refuses endless waiting, will not re-ask the kitchen three times for a non-refundable order, and turns away guests who dump a truckload of luggage in the lobby (`client_max_body_size`).

```text
 client ──► reverse proxy (routing, limits, timeouts, TLS)
                │
                ▼
           upstream pool (healthy servers + keepalive)
```

```mermaid
flowchart LR
    C["Client"] --> RP["Reverse Proxy<br/>route · buffer · timeout · retry · limit"]
    RP --> U1["upstream-1"]
    RP --> U2["upstream-2"]
    RP --> U3["upstream-3"]
```

*Figure 1. The proxy shields backends from slow clients, bad traffic, and cascading waits.*

---

## Core Definition & Taxonomic Comparison

**A reverse proxy sits in front of your servers and handles requests on their behalf.** It routes by host/path, picks a healthy upstream, and forwards. Production config turns that into a reliability boundary.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Reverse** vs **Forward** proxy | *Reverse:* inbound, fronts your servers. *Forward:* outbound, fronts clients leaving a network. | NGINX in front of API vs corporate egress proxy. |
| **Buffering on** vs **off** | On: absorb slow clients. Off: stream SSE/LLM tokens byte-by-byte. | `/api/` buffered; `/stream/` `proxy_buffering off`. |
| **Retry** vs **hedge** | Retry = sequential re-attempt after failure. Hedge = speculative parallel copy. | Retry `503` once; hedge rare for fan-out p99. |
| **Timeout budget** | Nested deadlines shrink inward. | Client `10 s` → gateway `8 s` → service `5 s` → DB `2 s`. |

**Business impact.** One mis-set timeout turns a single slow dependency into a fleet-wide outage. One unbounded retry policy turns a blip into a retry storm.

---

## Component Anatomy & The Observability Gap

### Anatomy of One Proxied Request

```text
 client → (TLS) → proxy accept
   → route by host/path → apply rate/body limits
   → buffer request (unless streaming)
   → pick upstream (least_conn / RR) via keepalive pool
   → connect ≤ 2s · read ≤ budget · optional 1 retry on connect/503
   → buffer or stream response → access log with upstream timing
```

### Observability Gap

| Vantage Point | What It Captures | What It Hides |
| :--- | :--- | :--- |
| **Proxy access log** (`upstream_response_time`) | Time waiting on backend. | Whether client already timed out and abandoned. |
| **Backend APM** | Handler duration. | Time spent in proxy queue / buffering before the request arrived. |
| **Client RUM** | End-to-end latency. | Which hop ate the budget (need `Server-Timing` / request IDs). |
| **Default metrics** | 5xx rate. | Retry amplification (`upstream_rq_retry` in Envoy). |
| **Metrics to add** | Connect timeouts, read timeouts, retry count, breaker opens, body-size rejects, keepalive reuse %. | CPU alone during a hang. |

**Operational rule:** every production proxy emits **request ID**, **upstream address**, and **connect/header/response timings**.

---

## Mathematical Model: Retry Amplification & Timeout Nesting

### Retry Multiplication Across Layers

If each of $L$ layers retries up to $R$ attempts (including the first try):

$$\text{worst-case fan-out} = R^{L}$$

| Layers $L$ | Attempts $R$ | Fan-out |
| :--- | :--- | :--- |
| 1 | 1 (no retry) | $1\times$ |
| 1 | 3 | $3\times$ |
| 2 | 3 | $9\times$ |
| 3 | 3 | $27\times$ |

**Rule:** retry at **one** layer; others fail fast or use budgets.

### Utilization While Waiting

With offered rate $\lambda$ and mean service $W$ including wait-on-timeout:

$$L = \lambda W \quad (\text{Little's Law})$$

If hung requests wait $W = 60\text{s}$ instead of $0.2\text{s}$, concurrency jumps $300\times$ for the same $\lambda$—pools and file descriptors exhaust long before CPU looks busy.

### Timeout Nesting

$$T_{\text{inner}} < T_{\text{outer}} - \text{slack}$$

Otherwise the caller gives up while inner work continues → wasted capacity + duplicate retries.

---

## Metrics, Percentiles & Worked Example

| Percentile | Who it describes | Proxy implication |
| :--- | :--- | :--- |
| **p50** | Typical healthy path | Often fine while p99 melts |
| **p95 / p99** | Tail users / SLOs | Size `proxy_read_timeout` from p99 + headroom, not from mean |
| **Timeout rate** | Hung upstreams | Rising timeouts with flat CPU → dependency hang |
| **Retry rate** | Amplification | >10–20% of requests retried → budget / breaker needed |

**Worked example:** Mean latency `200 ms`, but 1% hang until `60 s`. Among 10,000 requests: 9,900 × 0.2 s + 100 × 60 s → average $\approx 0.8\text{s}$—already 4×—while **concurrency** and FD usage track the hung tail, not the mean.

---

## Compounding Effects at Scale

Nested retries with $R=3$ at gateway, service, and DB driver:

$$P(\text{storm}) \propto R^{L} \times \text{failure fraction}$$

| Depth | Attempts | Relative load on failing leaf |
| :--- | :--- | :--- |
| 1 | 1 | $1\times$ |
| 1 | 3 | $3\times$ |
| 3 | 3 | $27\times$ |

During a partial outage, $27\times$ turns "10% of pods unhealthy" into "**270%** of normal traffic at the survivors."

---

## Numbers Every Backend Engineer Must Know

| Setting | Laptop default | Production guidance |
| :--- | :--- | :--- |
| Connect timeout | often `60 s` | `1–2 s` |
| Read timeout | `60 s` | Fit slowest normal request (e.g. `5–30 s`) |
| Client header/body idle | generous | `10–15 s` (cut Slowloris) |
| `proxy_next_upstream_tries` | unlimited risk | `2` (one retry) |
| Retry budget | none | ≤ ~20% of traffic |
| `client_max_body_size` | `1m` or unlimited | Explicit (e.g. `5–10m`) |
| Keepalive to upstream | off | `keepalive 32–128` |
| Streaming | buffering on | `proxy_buffering off` for SSE/LLM |

---

## Protocol & Network Deep Dive

#### Buffered request & idempotent retry

```mermaid
sequenceDiagram
    participant Client
    participant Proxy
    participant Upstream

    Client->>Proxy: TLS + POST /api/order
    Note over Proxy: buffer · rate limit · req id
    Proxy->>Upstream: connect (≤2s) keepalive
    Upstream-->>Proxy: 503 (idempotent GET)
    Proxy->>Upstream: 1 retry (budget check)
    Upstream-->>Proxy: 200
```

#### Streaming response (buffering off)

```mermaid
sequenceDiagram
    participant Client
    participant Proxy
    participant Upstream

    Client->>Proxy: GET /stream/
    Note over Proxy: proxy_buffering off
    Upstream-->>Proxy: chunk…
    Proxy-->>Client: chunk…
```

**Buffering** protects app workers from slow clients but must be off for SSE and LLM token streams. **Keepalive** pools reuse upstream TCP/TLS so every API call does not pay a fresh handshake.

---

## Hierarchical Budgets & Capacity Sizing

| Tier | Timeout budget example | Notes |
| :--- | :--- | :--- |
| Browser / mobile | 15 s | User-visible |
| Edge / API gateway | 10 s | Slack for TLS + queue |
| Service reverse proxy | 8 s | `proxy_read_timeout` |
| Per-try (Envoy) | 2 s × ≤2 retries | Inside 6–8 s parent |
| Downstream RPC | 3–5 s | Shorter than proxy read |
| DB | 1–2 s | Innermost |

Derive: if gateway budget is $10\text{s}$ and you allow one retry with $2\text{s}$ per-try, parent route timeout ≈ $6\text{s}$ leaves room for scheduling.

---

## Top Engineering Mitigation Techniques

1. **Short connect + sized read timeouts** — fail fast on dead backends.
2. **Idempotent-only bounded retries** — `error/timeout/503`, `tries ≤ 2`, per-try timeout.
3. **Retry budgets + circuit breakers** — cap amplification.
4. **Request buffering + client timeouts** — free workers from slow phones.
5. **Disable buffering on stream paths** — correct SSE/LLM behavior.
6. **Body size, rate, connection limits** — protect memory and noisy neighbors.
7. **Upstream keepalive + request IDs** — efficiency and traceability.

---

## Production War Story (SEV-1): Default 60 s Timeouts

**Severity & Impact:** Full API brownout ~18 minutes; error budget burned for the month. Detection via rising upstream timeouts + FD exhaustion.

**What Happened:** Default `60 s` read timeout; hung dependency; workers filled; clients retried.

```nginx
# Anti-pattern
location /api/ {
    proxy_pass http://api;
    # proxy_read_timeout defaults to 60s
    # proxy_next_upstream unlimited-ish retries on error
}
```

```mermaid
sequenceDiagram
    participant C as Clients
    participant P as Proxy
    participant U as Upstream

    C->>P: burst of requests
    P->>U: forward
    U->>U: call hung dependency
    Note over U: waits proxy_read_timeout 60s
    P-->>C: 504
    C->>P: immediate retries (3× traffic)
    Note over P: workers + conns exhausted → cascade
```

**RCA:** Unbounded waiting + nested retries converted a slow dependency into a full outage (queueing collapse).

**The Fix:**
1. `proxy_read_timeout 5s`; per-try timeouts below client budget.
2. Cap retries with budget + circuit breaking.
3. Alert on upstream timeouts and proxy queue depth.

---

## Multi-Language Production Code Tabs

Policy helpers: validate timeout nesting, allow retries only for safe methods, and enforce a simple retry budget.

````carousel
```go
package proxypolicy

import (
	"fmt"
	"strings"
	"sync/atomic"
)

type Budgets struct {
	OuterMs, InnerMs, PerTryMs int
	MaxRetries                 int
}

func ValidateNesting(b Budgets) error {
	if b.InnerMs >= b.OuterMs {
		return fmt.Errorf("inner %dms must be < outer %dms", b.InnerMs, b.OuterMs)
	}
	need := b.PerTryMs * (b.MaxRetries + 1)
	if need > b.InnerMs {
		return fmt.Errorf("per-try×attempts %dms exceeds inner %dms", need, b.InnerMs)
	}
	return nil
}

func IdempotentMethod(method string) bool {
	switch strings.ToUpper(method) {
	case "GET", "HEAD", "PUT", "DELETE", "OPTIONS":
		return true
	default:
		return false
	}
}

type RetryBudget struct {
	MaxPct int64
	total  atomic.Int64
	retried atomic.Int64
}

func (r *RetryBudget) Allow() bool {
	t := r.total.Add(1)
	if t < 100 {
		return true
	}
	return (r.retried.Load()*100)/t < r.MaxPct
}

func (r *RetryBudget) RecordRetry() { r.retried.Add(1) }
```
<!-- slide -->
```typescript
export type Budgets = {
  outerMs: number;
  innerMs: number;
  perTryMs: number;
  maxRetries: number;
};

export function validateNesting(b: Budgets): void {
  if (b.innerMs >= b.outerMs) {
    throw new Error(`inner ${b.innerMs}ms must be < outer ${b.outerMs}ms`);
  }
  const need = b.perTryMs * (b.maxRetries + 1);
  if (need > b.innerMs) {
    throw new Error(`per-try×attempts ${need}ms exceeds inner ${b.innerMs}ms`);
  }
}

const IDEMPOTENT = new Set(["GET", "HEAD", "PUT", "DELETE", "OPTIONS"]);

export function canRetry(method: string, status: number): boolean {
  if (!IDEMPOTENT.has(method.toUpperCase())) return false;
  return status === 502 || status === 503 || status === 504;
}

export class RetryBudget {
  constructor(private maxPct: number) {}
  private total = 0;
  private retried = 0;
  allow(): boolean {
    this.total += 1;
    if (this.total < 100) return true;
    return (this.retried * 100) / this.total < this.maxPct;
  }
  recordRetry(): void {
    this.retried += 1;
  }
}
```
<!-- slide -->
```python
from dataclasses import dataclass
from threading import Lock

IDEMPOTENT = frozenset({"GET", "HEAD", "PUT", "DELETE", "OPTIONS"})

@dataclass(frozen=True)
class Budgets:
    outer_ms: int
    inner_ms: int
    per_try_ms: int
    max_retries: int

def validate_nesting(b: Budgets) -> None:
    if b.inner_ms >= b.outer_ms:
        raise ValueError(f"inner {b.inner_ms}ms must be < outer {b.outer_ms}ms")
    need = b.per_try_ms * (b.max_retries + 1)
    if need > b.inner_ms:
        raise ValueError(f"per-try×attempts {need}ms exceeds inner {b.inner_ms}ms")

def can_retry(method: str, status: int) -> bool:
    return method.upper() in IDEMPOTENT and status in {502, 503, 504}

class RetryBudget:
    def __init__(self, max_pct: int = 20) -> None:
        self.max_pct = max_pct
        self.total = 0
        self.retried = 0
        self._lock = Lock()

    def allow(self) -> bool:
        with self._lock:
            self.total += 1
            if self.total < 100:
                return True
            return (self.retried * 100) / self.total < self.max_pct

    def record_retry(self) -> None:
        with self._lock:
            self.retried += 1
```
<!-- slide -->
```csharp
public sealed record Budgets(int OuterMs, int InnerMs, int PerTryMs, int MaxRetries);

public static class ProxyPolicy
{
    private static readonly HashSet<string> Idempotent = new(StringComparer.OrdinalIgnoreCase)
        { "GET", "HEAD", "PUT", "DELETE", "OPTIONS" };

    public static void ValidateNesting(Budgets b)
    {
        if (b.InnerMs >= b.OuterMs)
            throw new InvalidOperationException($"inner {b.InnerMs}ms must be < outer {b.OuterMs}ms");
        var need = b.PerTryMs * (b.MaxRetries + 1);
        if (need > b.InnerMs)
            throw new InvalidOperationException($"per-try×attempts {need}ms exceeds inner {b.InnerMs}ms");
    }

    public static bool CanRetry(string method, int status) =>
        Idempotent.Contains(method) && status is 502 or 503 or 504;
}

public sealed class RetryBudget
{
    private long _total, _retried;
    private readonly int _maxPct;
    private readonly object _gate = new();
    public RetryBudget(int maxPct = 20) => _maxPct = maxPct;

    public bool Allow()
    {
        lock (_gate)
        {
            _total++;
            if (_total < 100) return true;
            return (_retried * 100) / _total < _maxPct;
        }
    }

    public void RecordRetry() { lock (_gate) { _retried++; } }
}
```
````

### Production-minded NGINX sketch

```nginx
upstream api {
    least_conn;
    server 10.0.1.11:8000 max_fails=3 fail_timeout=10s;
    server 10.0.1.12:8000 max_fails=3 fail_timeout=10s;
    keepalive 64;
}
limit_req_zone $binary_remote_addr zone=perip:10m rate=20r/s;
server {
    listen 443 ssl http2;
    client_max_body_size 5m;
    client_header_timeout 10s;
    client_body_timeout 15s;
    gzip on; gzip_types application/json text/css;
    location /api/ {
        limit_req zone=perip burst=40 nodelay;
        proxy_pass http://api;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_connect_timeout 2s;
        proxy_read_timeout 15s;
        proxy_next_upstream error timeout http_503;
        proxy_next_upstream_tries 2;
        proxy_set_header X-Request-Id $request_id;
    }
    location /stream/ { proxy_pass http://api; proxy_buffering off; }
}
```

---

## Hands-On CLI Verification Workflows

### 1. Prove connect timeout fails fast

```bash
# Dead IP should fail in ~2s if connect timeout is set (example with curl --connect-timeout)
curl -sS -o /dev/null -w "code:%{http_code} time:%{time_total}\n" --connect-timeout 2 http://203.0.113.1:9/ || true
```

### 2. Check retry amplification math

```bash
python3 -c "print('3 layers × 3 attempts =', 3**3, 'x')"
```

### 3. Inspect timing breakdown against a live edge

```bash
curl -sS -o /dev/null -w "dns:%{time_namelookup} tcp:%{time_connect} tls:%{time_appconnect} ttfb:%{time_starttransfer} total:%{time_total}\n" https://example.com/
```

---

> [!pitfall]
> **Common Pitfall — Nested Retry Amplification & Buffered Streams:** Enabling 3 retries at the client, gateway, and service simultaneously multiplies outage load by $3^3 = 27\times$. Similarly, leaving `proxy_buffering on` for an SSE or LLM endpoint buffers tokens in proxy memory until the response finishes or times out.

## Common Mistakes to Avoid

- Keeping default `60 s` timeouts.
- Retrying non-idempotent requests (`POST` payments) without idempotency keys.
- Unlimited or nested retries that multiply load.
- Buffering streaming responses.
- No body size limit → huge uploads exhaust memory.
- Not setting keepalive to upstreams.
- Inner timeouts longer than outer caller deadlines.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Reverse proxy** | Server in front of backends that routes, terminates TLS, buffers, and limits. |
| **Upstream** | Named group of backend servers. |
| **Retry budget** | Cap on the fraction of traffic that may be retries. |
| **Circuit breaker** | Stops sending to targets that are clearly failing. |
| **Keepalive pool** | Reused upstream connections. |
| **Retry storm** | Retries amplifying load during an outage. |

---

## Interview Practice Questions

<details>
<summary><strong>1. What is a reverse proxy? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
A server in front of backends that accepts client requests, routes them to upstreams, and returns responses; it adds routing, TLS, buffering, and limits.
</details>

<details>
<summary><strong>2. Why buffer requests? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
So slow clients do not occupy backend workers; the proxy absorbs the slow transfer. Turn buffering off for streaming.
</details>

<details>
<summary><strong>3. Which timeouts should you set? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Connect, read/response, and client header/body/idle timeouts—each shorter than the caller's timeout upstream of it.
</details>

<details>
<summary><strong>4. What should you configure in production? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Routing, buffering, timeouts, bounded retries for idempotent requests, connection/rate/body limits, compression, and logging with request IDs.
</details>

<details>
<summary><strong>5. Why not leave the defaults? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Default timeouts are too long and retries can multiply load, so a slow dependency can take down everything.
</details>

<details>
<summary><strong>6. Stream LLM tokens through NGINX. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Disable proxy buffering for that location, use HTTP/1.1 or HTTP/2, and set long enough read timeouts for the stream duration.
</details>

<details>
<summary><strong>7. Prevent a retry storm. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Retry only idempotent calls, cap attempts, per-try timeout, ~20% retry budget, jittered backoff, circuit breaker, and retry at one layer only.
</details>

<details>
<summary><strong>8. A slow client ties up workers. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Enable request buffering and client timeouts, or put an event-driven proxy in front so workers are not blocked on slow networks.
</details>

<details>
<summary><strong>9. Why must inner timeouts be shorter than outer ones? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Otherwise the caller gives up while inner work continues, wasting capacity and causing duplicate retries when the client retries the whole call.
</details>

<details>
<summary><strong>10. Is retrying a POST safe? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Only with an idempotency key (or equivalent dedupe); otherwise it can create duplicate charges or orders.
</details>

<details>
<summary><strong>11. How does a retry budget work? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
It limits retries to a fraction of recent requests so under failure retries stay bounded instead of doubling or tripling load.
</details>

<details>
<summary><strong>12. Reverse proxy versus forward proxy? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
A reverse proxy fronts servers for inbound client requests; a forward proxy fronts clients for outbound requests (egress).
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Reverse Proxy Config in Production — Master Cheat Sheet
> ### 1. Timeout Nesting
> - **Rule:** $T_{\text{inner}} < T_{\text{outer}} - \text{slack}$ (e.g., Browser `15s` $\rightarrow$ Gateway `10s` $\rightarrow$ Proxy `8s` $\rightarrow$ Per-try `2s` $\rightarrow$ DB `1–2s`).
> - **Connect Timeout:** `1–2 s` so dead upstreams fail fast.
> - **Read Timeout:** Fit slowest normal request (`5–30 s`), never `60 s` default.
> - **Client Idle:** `10–15 s` header/body timeouts to block Slowloris.
>
> ### 2. Bounded Retries & Circuit Breakers
> - **Amplification Math:** $L$ layers with $R$ attempts $\Rightarrow$ $R^L$ worst-case fan-out ($3^3 = 27\times$).
> - **Policy:** Retry at **one** layer, **idempotent methods only** (`GET`, `HEAD`, `PUT`, `DELETE`), `tries <= 2`, and cap with a **retry budget** ($\le 20\%$).
>
> ### 3. Buffering, Limits & Keepalive
> - **Buffering:** `ON` for standard APIs (shields workers from slow clients); `OFF` for SSE / LLM streams.
> - **Limits:** Explicit `client_max_body_size` (`5–10m`), rate limits, and connection caps.
> - **Upstream Keepalive:** Reuse TCP/TLS pools (`keepalive 32–128`, HTTP/1.1 `Connection ""`).
>
> ### 4. Production Checklist
> - [ ] Replace `60 s` default read/connect timeouts with inward-nested budgets
> - [ ] Restrict retries to idempotent methods with a $\le 20\%$ retry budget
> - [ ] Set `proxy_buffering off` on all SSE / LLM streaming locations
> - [ ] Log `X-Request-Id`, `upstream_addr`, `upstream_response_time`, and retry counts

---

## Interview questions

> [!interview]
> **Why did a 200 ms API suffer a full outage when a downstream dependency hung behind a proxy with default `60 s` timeouts?**  
> By Little's Law ($L = \lambda W$), increasing wait time $W$ from `0.2 s` to `60 s` multiplies in-flight concurrency by $300\times$. Proxy workers and file descriptors exhaust long before CPU looks busy, and client retries multiply incoming traffic into a full collapse.

> [!interview]
> **How do you prevent a retry storm across microservices?**  
> Retry at only one layer (not client + gateway + service, which amplifies by $R^L$), restrict retries to idempotent operations (`GET`/`PUT` with idempotency keys), set per-try timeouts shorter than the parent deadline, and enforce a retry budget ($\le 10\text{–}20\%$ of traffic) plus circuit breaking.

> [!interview]
> **When should you turn proxy response buffering ON vs OFF?**  
> Keep buffering ON for standard request/response APIs so slow mobile clients don't hold backend app workers open while trickling bytes. Turn buffering OFF (`proxy_buffering off`) for Server-Sent Events (SSE), chunked downloads, or LLM token streams that must reach the client immediately.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Reverse Proxy Config Quiz](/practice/quiz/lb-reverse-proxy-config-in-production/).

<details>
<summary><strong>1. If 3 service layers each retry up to 3 attempts, what is the worst-case traffic amplification at the leaf dependency?</strong></summary>

$3^3 = 27\times$ normal traffic.
</details>

<details>
<summary><strong>2. Why must an inner service timeout always be shorter than the caller's outer timeout?</strong></summary>

If the inner timeout is longer, the outer caller times out and may retry while the inner server continues wasting CPU and DB connections on an abandoned request.
</details>

<details>
<summary><strong>3. Should a reverse proxy automatically retry a timed-out `POST /payments/charge` request?</strong></summary>

No—unless the endpoint enforces an idempotency key, retrying a non-idempotent `POST` can double-charge the customer.
</details>

<details>
<summary><strong>4. What happens to an LLM streaming endpoint if `proxy_buffering` is left `on`?</strong></summary>

The proxy buffers chunks in memory instead of flushing tokens immediately, ruining time-to-first-token (TTFT) and risking proxy OOM or timeouts.
</details>

<details>
<summary><strong>5. Why do we configure `keepalive 64` on an NGINX `upstream` block?</strong></summary>

To reuse persistent TCP/TLS connections to backend servers instead of paying a fresh TCP + TLS handshake on every proxied request.
</details>

<details>
<summary><strong>6. Which NGINX settings protect against Slowloris attacks and oversized uploads?</strong></summary>

Short `client_header_timeout` / `client_body_timeout` (`10–15 s`) and an explicit `client_max_body_size` (e.g., `5m`).
</details>

---

## Free PDF notes

Download these notes as a printable PDF: [SD-G-009.pdf](/notes/system-design/SD-G-009.pdf).

---

## Sources

- [NGINX Docs — ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)
- [Envoy Docs — Retries & Circuit Breaking](https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/router_filter#x-envoy-retry-on)
- [Google SRE Book — Handling Overload](https://sre.google/sre-book/handling-overload/)

---

## Next

Next comes [Lesson 10: Load Shedding & Traffic Shaping](../10-load-shedding-traffic-shaping/README.md): how to reject some work on purpose so critical work survives Black Friday. See [the track overview](../README.md).
