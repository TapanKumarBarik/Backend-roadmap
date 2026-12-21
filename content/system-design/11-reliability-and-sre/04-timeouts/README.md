# Timeouts: Why One Missing Timeout Takes Down Your Whole Service

<!-- hero: hld -->
**Track 11: Reliability & SRE · Lesson 4 of 18** · Prerequisites: [Lesson 03: Error Budgets & Burn-Rate Alerts: Ship Fast Without Breaking SLOs](../03-error-budgets-burn-rate-alerts/README.md)

> [!sixty]
> 1. **A slow dependency is deadlier than a crashed one.** A fast `500` frees threads in 2 ms; a hanging connection pins threads, sockets, and DB connections indefinitely—exhausting your whole pool via Little's Law ($L = \lambda W$).
> 2. **Never trust language HTTP client defaults.** Go's `http.DefaultClient` and Python's `requests.get()` default to **infinite** timeouts; always configure explicit connect, read, and total timeouts.
> 3. **Propagate remaining deadlines across hops.** Pass remaining time budget (e.g., `grpc-timeout` or `X-Request-Deadline`) and check `ctx.Done()` / `statement_timeout` so servers abort zombie work when the caller leaves.
> 4. **Size timeouts above $p_{99.9}$, not below $p_{99}$.** A timeout tighter than normal tail latency aborts healthy requests and triggers self-inflicted retry storms.
> 5. **Keep backend keep-alive > load balancer idle timeout.** If the app closes an idle socket before the LB does, in-flight requests race with `FIN` packets and produce sporadic `502 Bad Gateway` errors.

> [!TIP]
> **Free PDF Notes:** [Download SD-K-004.pdf](/notes/system-design/SD-K-004.pdf)

## Roadmap

In distributed systems, unbounded waiting turns a single stalled microservice into a total site-wide outage.

After this lecture you will be able to:
- Apply Little's Law ($L = \lambda W$) to calculate how fast a missing timeout saturates a thread or connection pool.
- Configure distinct **connect**, **read/per-try**, and **end-to-end deadline** timeouts in Go, TypeScript, Python, and C#.
- Propagate remaining relative deadlines across RPC/HTTP hops and into SQL `statement_timeout` / `lock_timeout` to stop zombie work.
- Prevent `502` keep-alive race conditions and offload long-running (>5 s) work to asynchronous `202 Accepted` queues.

> [!key]
> Every network and database call must enforce bounded connect, read, and end-to-end deadline timeouts—paired with server-side cancellation—so slow dependencies fail fast instead of pinning worker pools via Little's Law ($L = \lambda W$).

<!-- play: sd-deadline-budget -->

---

## 1. What a Timeout Is, and What It Isn't

Your checkout service handles 500 req/s with 200 worker threads and a 10-ms average response time. A non-critical Fraud Check service stalls—not crashing with `500`, just hanging TCP connections open silently. Because your HTTP client has **no timeout**, every worker thread blocks forever waiting for Fraud Check. Within **0.4 seconds**, all 200 threads are pinned, and even `/healthz` and `/login` stop responding.

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Connect timeout** | Max time to complete TCP + TLS handshake | `200 ms`–`1,000 ms` |
| **Read / Request timeout** | Max time to receive response bytes after connecting | `1,000 ms`–`3,000 ms` |
| **End-to-end deadline** | Absolute wall-clock timestamp by which the entire request must finish | `ctx.WithTimeout(2s)` propagated via gRPC/HTTP |
| **Idle / Keep-alive timeout** | Max time an unused pooled connection stays open | `60 s` (must be $<$ LB idle timeout) |
| **Socket /TCP half-open** | Downstream crashed without sending `FIN`/`RST`; caller waits forever | Caught only by read timeout or TCP keepalive |
| **Not** | A cancellation guarantee on the downstream server | The server may keep running unless it checks `ctx.Done()` |

### Why It Matters
1. **Slowness is deadlier than failure:** A fast `500` frees resources in 2 ms; a hanging connection holds a thread, memory buffer, and socket for minutes.
2. **Default clients are traps:** Go's `http.DefaultClient` and Python's `requests.get(url)` have **no timeout (`0` / `None`)** by default.
3. **Deadline propagation prevents wasted work:** If the user's browser gave up at 2s, your database shouldn't start a 10s query at 2.1s.

---

## 2. Anatomy: Cascading Thread Exhaustion vs Deadline Propagation

#### Without Timeouts (1 slow dependency pins all workers)

```mermaid
flowchart TD
    U1["500 req/s"] --> API1["API (200 Threads)"]
    API1 -->|"Hangs 60s+"| F1["Stalled Fraud"]
    API1 -. "All pinned in 0.4s" .-> X["/login FAIL"]
```

#### With Deadlines (fail fast and propagate remaining budget)

```mermaid
flowchart TD
    U2["500 req/s"] -->|"1000ms"| API2["API (200 Threads)"]
    API2 -->|"800ms left"| F2["Fraud (800ms)"]
    F2 -. "Aborts; freed" .-> FB["Fallback / 504"]
```

Notice two distinct mechanisms:
- **Local client timeout:** Bounds how long Service A waits on Service B.
- **Deadline propagation:** Service A passes its *remaining* time budget (e.g., `Grpc-Timeout: 800m` or `X-Request-Deadline`) to Service B, which passes remaining budget to Service C.

| Timeout Type | What It Protects Against | Typical Value |
| :--- | :--- | :---: |
| **Connect timeout** | Dropped SYN packets, dead hosts, blackholed IPs | 200 ms – 1 s |
| **Read / Per-try timeout** | Hung server, GC pauses, deadlocks | $2\times$–$3\times$ dependency $p_{99}$ |
| **Overall request deadline** | Retries + multi-hop chains exceeding user patience | 1 s – 5 s (API), 30 s (batch) |
| **Lock / Query timeout (DB)** | Unindexed query or lock contention piling up | 500 ms – 3 s (`statement_timeout`) |

> [!WARNING]
> **A client timeout does NOT automatically stop the server.** When the client closes the socket at `t = 1s`, the downstream server's SQL query or CPU loop keeps running unless the server actively listens for **cancellation signals** (`context.Context` in Go, `CancellationToken` in C#, `AbortSignal` in JS) and aborts its own work.

> [!model]
> **The Conveyor Belt & Parking Lot.** Think of your worker pool as a 200-car parking lot receiving 500 cars/sec ($\lambda$). If each car parks for 20 ms ($W$), only 10 spots are ever occupied. If a broken exit gate traps cars for 30 seconds, all 200 spots fill in **0.4 seconds** and traffic backs up onto the highway—freezing even unrelated lanes like `/login` and `/healthz`.

---

## 3. Mathematical Model: Little's Law & Saturation

**Little's Law** governs concurrency in any queueing system:

$$L = \lambda \times W$$

where:
- $L$ = average number of concurrent in-flight requests (threads/goroutines/connections needed)
- $\lambda$ = arrival rate (requests/second)
- $W$ = average response time (seconds)

**Why missing timeouts cause instant collapse:**
Suppose a service has $C = 200$ worker threads and receives $\lambda = 500\text{ req/s}$:
1. **Normal state ($W = 0.02\text{ s}$):**
   $$L = 500 \times 0.02 = \mathbf{10\text{ threads active}}$$
   (5% utilization—plenty of headroom).
2. **Downstream stalls ($W = 30\text{ s}$ OS/default TCP timeout):**
   $$L = 500 \times 30 = \mathbf{15{,}000\text{ threads needed}}$$
   Since you only have $C = 200$ threads, **100% saturation** is reached in:
   $$T_{\text{exhaust}} = \frac{C}{\lambda} = \frac{200}{500} = \mathbf{0.4\text{ seconds}}$$
3. **With a 500 ms timeout ($W_{\max} = 0.5\text{ s}$):**
   $$L_{\max} = 500 \times 0.5 = \mathbf{250\text{ threads}}$$
   Still tight, but paired with a **200 ms timeout** or load shedding, $L_{\max} = 500 \times 0.2 = 100 < 200$—keeping `/login` and `/healthz` alive!

**Hierarchical Timeout Budget:** For a serial chain $A \to B \to C$ with retries:

$$T_{\text{total}} \ge \sum_{i} (1 + R_i) \cdot T_{\text{try}, i} + \text{overhead}$$

Always ensure the outer deadline is **strictly greater** than the inner call's timeout (or propagate the outer deadline so inner calls shrink to fit).

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert when |
| :--- | :--- | :--- |
| **Upstream timeout rate** | % of outbound calls aborted by client timeout | $> 0.5\%$ sustained |
| **Worker pool / Connection pool saturation** | $\text{Active} / \text{Max}$ threads or DB connections | $> 80\%$ (approaching Little's Law cliff) |
| **Wait-queue depth** | Requests waiting for a free worker/connection | $> 0$ for $> 10\text{ s}$ |
| **Deadline exceeded (`504` / `DEADLINE_EXCEEDED`)** | Requests aborted due to end-to-end budget | Rising alongside downstream $p_{99}$ |
| **Cancelled work ratio** | Server requests aborted mid-flight by client disconnect | Spike indicates upstream timeouts too tight |

### Worked Example (Choosing a Timeout from $p_{99}$)
Your Payment Service has normal latency $p_{50} = 40\text{ ms}$, $p_{99} = 180\text{ ms}$, $p_{99.9} = 450\text{ ms}$.
- Setting timeout $= 100\text{ ms}$ is **too tight**: you will abort $> 1\%$ of healthy requests (and if retried, cause a retry storm!).
- Setting timeout $= 600\text{ ms}$ (just above $p_{99.9}$) aborts $< 0.1\%$ of healthy traffic while capping worst-case thread hold time to $0.6\text{ s}$.

---

## 5. Compounding: Timeout Mismatch & Zombie Work

What happens when **Client Timeout < Server Timeout** without cancellation propagation?
1. Client times out at **1s** and retries twice.
2. Server has a **10s** DB query timeout and ignores client disconnect.
3. Result: **3x duplicate expensive queries** run simultaneously on the database for a single user click—amplifying CPU/lock contention by 300% while the user already saw an error!

| Configuration | Client Wait | Server Work | Outcome |
| :--- | :---: | :---: | :--- |
| **No timeout** | Forever / OS TCP (~15m) | Forever | Total worker exhaustion in $< 1\text{ s}$ |
| **Client 1s, Server 30s (no propagation)** | 1s | 30s (x retries) | Zombie work exhausts DB |
| **Propagated Deadline (1s total)** | 1s | $\le 1\text{ s}$ (aborts on cancel) | Clean fast-fail, resources freed |

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :---: | :--- |
| **Go `http.DefaultClient` timeout** | **Infinite (`0`)** | Must always construct custom `&http.Client{Timeout: ...}` |
| **Python `requests` default timeout** | **Infinite (`None`)** | Always pass `timeout=(connect, read)` |
| **TCP SYN retransmission timeout (Linux)** | **~127 seconds** | Unreachable IP hangs for 2 minutes without connect timeout |
| **TCP read stall (no `SO_TIMEOUT`)** | **15+ minutes** | Dead peer without FIN/RST pins sockets indefinitely |
| **Connect timeout** | **200 ms – 1,000 ms** | TCP+TLS takes ~1–3 RTTs; $> 1\text{ s}$ means host is dead |
| **DB `statement_timeout` (OLTP)** | **1,000 ms – 5,000 ms** | Prevents one bad query from locking tables for hours |

---

## 7. Protocol / Mechanism Deep Dive: Deadline Propagation (gRPC / HTTP)

```mermaid
sequenceDiagram
    participant GW as Client / GW (2000ms)
    participant Ord as Order Service
    participant DB as Postgres
    GW->>Ord: POST /order (X-Deadline: +1950ms)
    Ord->>DB: SET statement_timeout = 1800ms (-150ms work)
    alt DB responds in 40ms
        DB-->>Ord: OK
        Ord-->>GW: 200 OK
    else DB stalls > 1800ms
        DB--xOrd: Statement timeout error
        Ord-->>GW: 504 Gateway Timeout
    end
```

| Question | Answer |
| :--- | :--- |
| **Why propagate *remaining duration* (`1800ms`) instead of an absolute timestamp?** | Clock skew between servers can be 100s of milliseconds; relative remaining duration (minus small network RTT) avoids clock-skew bugs. |
| **Should connect timeout equal read timeout?** | No! Connect timeout should be much shorter (e.g., 300 ms) since TCP/TLS handshake is fast, whereas read timeout covers actual server processing (e.g., 2,000 ms). |
| **Why must LB idle timeout > App keep-alive timeout (or vice versa)?** | If the app closes an idle pooled connection while the LB/server is simultaneously writing to it, you get intermittent `502 Bad Gateway` / `Connection reset` errors. Keep server idle timeout slightly *longer* than client pool idle timeout. |

> [!pitfall]
> **Never raise HTTP timeouts to 60 seconds for slow jobs.** Long-running exports, PDF builds, or LLM batch jobs should return `202 Accepted` with a `job_id` and run on an async worker queue—or use idle-read chunk timeouts for streaming—rather than pinning gateway threads.

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Every client** | Explicit connect + read + total timeout | Linter / CI check banning `http.DefaultClient` or `timeout=None` |
| **Propagation** | Pass remaining deadline in `context` / headers | gRPC `grpc-timeout`, HTTP `X-Request-Deadline` |
| **Database** | Set `statement_timeout` & `lock_timeout` | Prevent zombie queries and lock queues |
| **Sizing** | Set timeout at $2\times$–$3\times$ dependency $p_{99}$ | Avoids premature aborts on normal tail spikes |
| **Cancellation** | Check `ctx.Done()` / `CancellationToken` before heavy work | Stop zombie processing when caller leaves |

---

## 9. Top Mitigations

1. **Ban default HTTP/DB clients** via static analysis/linters; require explicit `ConnectTimeout`, `ReadTimeout`, and `TotalTimeout`.
2. **Propagate deadlines** across every RPC/HTTP hop and into SQL `statement_timeout`.
3. **Configure DB `lock_timeout` (e.g., 2s)** separately from `statement_timeout` so migrations or contended rows fail fast instead of piling up connections.
4. **Use streaming/chunk timeouts** for large payloads instead of giant total-request timeouts.
5. **Pair timeouts with Bulkheads** (Lesson 07) so even if a dependency hits its timeout, it only saturates *its* isolated pool, not the whole process.
6. **Test timeout behavior in staging** using chaos proxies (`toxiproxy`) that inject 30-second blackhole delays.

---

## 10. Production Reference / War Story: The Default `http.DefaultClient` Meltdown

A Go microservice handled user profile reads and optionally fetched avatar metadata from a third-party S3-backed proxy using `http.Get(url)` (which uses `http.DefaultClient` with **Timeout = 0 / infinite**).

```mermaid
flowchart TD
    API["Profile Service (http.Get -> No Timeout)"]
    T["Third-Party Avatar Proxy (Packet Blackhole)"]
    DB["Postgres Connection Pool (Max 100)"]
    API -->|"Goroutines leak forever"| T
    API -->|"Holds DB connections open"| DB
    DB -. "Pool exhausted -> Site-wide 503" .-> OUT["Total Outage (35 min)"]
```

- **Root Cause:** The third-party proxy suffered a silent routing blackhole (packets dropped, no TCP RST). Every `http.Get` goroutine blocked forever, holding an open DB connection from the shared pool.
- **Impact:** All 100 DB connections were exhausted in under 15 seconds, taking down login, checkout, and profile pages for 35 minutes.
- **Fix:** (1) Replaced `http.DefaultClient` with a custom client (`DialTimeout: 500ms`, `ResponseHeaderTimeout: 1s`, `Timeout: 2s`); (2) added `context.WithTimeout` everywhere; (3) released DB connections *before* making external HTTP calls.

---

## 11. Multi-Language Production Code Tabs

Properly configured HTTP clients with **connect timeout**, **read/total timeout**, and **deadline/cancellation propagation**.

````carousel
```go
// Go: production HTTP client with explicit Dial, TLS, ResponseHeader, and Context timeouts.
package main

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"time"
)

func NewSafeHTTPClient() *http.Client {
	transport := &http.Transport{
		DialContext: (&net.Dialer{
			Timeout:   500 * time.Millisecond, // connect timeout
			KeepAlive: 30 * time.Second,
		}).DialContext,
		TLSHandshakeTimeout:   500 * time.Millisecond,
		ResponseHeaderTimeout: 1500 * time.Millisecond, // time to first byte
		IdleConnTimeout:       60 * time.Second,
	}
	return &http.Client{
		Transport: transport,
		Timeout:   2 * time.Second, // total hard cap (connect + headers + body)
	}
}

func CallDownstream(parentCtx context.Context, client *http.Client, url string) error {
	ctx, cancel := context.WithTimeout(parentCtx, 1200*time.Millisecond)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("downstream failed/timed out: %w", err)
	}
	defer resp.Body.Close()
	return nil
}
```
<!-- slide -->
```typescript
// TypeScript: fetch with AbortSignal.timeout + parent signal composition (Node 20+).
export async function fetchWithDeadline(
  url: string,
  timeoutMs = 1500,
  parentSignal?: AbortSignal
): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const combined = parentSignal
    ? AbortSignal.any([parentSignal, timeoutSignal])
    : timeoutSignal;

  try {
    return await fetch(url, { signal: combined });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new Error(`Request to ${url} timed out after ${timeoutMs}ms`);
    }
    throw err;
  }
}
```
<!-- slide -->
```python
# Python: stdlib urllib with explicit socket timeout + remaining deadline propagation.
import time
import urllib.request
import socket

def fetch_with_deadline(url: str, deadline_epoch: float, connect_max_s: float = 0.5) -> bytes:
    remaining = deadline_epoch - time.monotonic()
    if remaining <= 0:
        raise TimeoutError("Deadline already expired before outbound call")
    timeout = min(remaining, connect_max_s + 1.5)
    try:
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            return resp.read()
    except socket.timeout as exc:
        raise TimeoutError(f"Timed out calling {url} (budget={timeout:.2f}s)") from exc

if __name__ == "__main__":
    deadline = time.monotonic() + 2.0  # 2s end-to-end budget
    print(f"Budget initialized: {deadline - time.monotonic():.2f}s remaining")
```
<!-- slide -->
```csharp
// C#: HttpClient with SocketsHttpHandler connect timeout + CancellationTokenSource deadline.
using System;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

public sealed class SafeDownstreamClient
{
    private static readonly HttpClient Client = new(new SocketsHttpHandler
    {
        ConnectTimeout = TimeSpan.FromMilliseconds(500),
        PooledConnectionIdleTimeout = TimeSpan.FromSeconds(60)
    })
    {
        Timeout = TimeSpan.FromSeconds(5) // hard fallback cap
    };

    public static async Task<string> GetWithDeadlineAsync(string url, TimeSpan budget, CancellationToken ct)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(budget); // propagates cancellation if caller cancels OR budget expires
        using var resp = await Client.GetAsync(url, cts.Token);
        resp.EnsureSuccessStatusCode();
        return await resp.Content.ReadAsStringAsync(cts.Token);
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

Verify Little's Law saturation and test real connect vs. read timeouts with `curl`:

```bash
# 1. Verify Little's Law saturation time in Python
python3 -c "
rps, threads = 500, 200
for w in [0.02, 0.2, 0.5, 30.0]:
    print(f'Latency {w:5.2f}s -> concurrent needed = {rps*w:7.1f} (pool={threads}, OK={rps*w <= threads})')
"

# 2. Test curl with separate connect timeout (1s) and total max-time (2s)
curl --connect-timeout 1 --max-time 2 -i https://httpbin.org/delay/5
# Expected: curl: (28) Operation timed out after 2000 milliseconds

# 3. Check PostgreSQL statement_timeout & lock_timeout settings
# psql -c "SHOW statement_timeout; SHOW lock_timeout;"
```

---

## 13. Common Mistakes to Avoid

1. **Using `http.DefaultClient` (Go) or `requests.get()` (Python) without explicit timeouts.**
2. **Confusing connect timeout with total request timeout** (a 1s connect timeout won't stop a 60s slow-body read).
3. **Setting a timeout shorter than $p_{99}$**, causing healthy tail requests to fail and retry.
4. **Ignoring deadline propagation**, letting the DB run 10s queries after the user disconnected at 2s.
5. **Holding a DB connection or mutex across an external HTTP call.**
6. **Setting `Client Timeout > Server Timeout` or vice versa carelessly** without matching cancellation.
7. **Forgetting DNS lookup timeouts** (some runtimes block on `getaddrinfo` synchronously).

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Connect timeout** | Maximum duration allowed to establish a TCP/TLS connection. |
| **Read timeout** | Maximum duration to wait for response bytes once connected. |
| **Deadline** | Absolute point in time by which an entire multi-hop operation must complete. |
| **Deadline propagation** | Forwarding remaining time budget across service boundaries. |
| **Little's Law** | $L = \lambda W$; concurrency equals arrival rate times average wait time. |
| **Thread-pool exhaustion** | Saturation of all worker threads due to blocked downstream calls. |
| **Zombie work** | Server computation continuing after the client has already timed out. |
| **Cancellation signal** | Mechanism (`ctx.Done()`, `AbortSignal`) notifying a server the caller left. |
| **`statement_timeout`** | PostgreSQL setting aborting queries exceeding a max duration. |
| **Half-open connection** | TCP socket where the remote peer vanished without sending `FIN`/`RST`. |

---

## 15. System Design Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: Why is a slow dependency often worse than a crashed dependency? [BASIC]</strong></summary>

**Answer:**
A crashed dependency returns `Connection Refused` or `500` in milliseconds, immediately freeing the caller's thread and socket. A slow or blackholed dependency pins the caller's threads, memory, and DB connections until timeout—exhausting the entire pool via Little's Law ($L = \lambda W$).
</details>

<details>
<summary><strong>Q2: What is the difference between a connect timeout and a read timeout? [BASIC]</strong></summary>

**Answer:**
A **connect timeout** bounds the TCP + TLS handshake (typically 200 ms–1 s). A **read timeout** bounds waiting for response data after the connection is established (typically $2\times$–$3\times$ $p_{99}$). Both are required.
</details>

<details>
<summary><strong>Q3: How does Little's Law explain timeout-induced outages? [BASIC]</strong></summary>

**Answer:**
$L = \lambda W$. At 500 req/s ($\lambda$), if latency ($W$) jumps from 20 ms to 30 s, concurrent threads needed ($L$) jump from 10 to 15,000—instantly saturating a 200-thread server in $200/500 = 0.4\text{ s}$.
</details>

<details>
<summary><strong>Q4: What is deadline propagation? [BASIC]</strong></summary>

**Answer:**
Passing the caller's remaining time budget across every downstream hop (e.g., via `grpc-timeout` or `X-Request-Deadline`), so inner services abort early instead of wasting CPU/DB resources after the outer caller has already timed out.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: Your service has 100 DB connections and makes an external HTTP call inside a DB transaction. What happens if the HTTP call stalls? [SCENARIO]</strong></summary>

**Answer:**
Every stalled HTTP call holds an open DB connection and row locks. All 100 DB connections exhaust rapidly, blocking unrelated queries and causing a site-wide outage. Fix: never hold DB transactions/connections across network calls, and enforce strict HTTP timeouts.
</details>

<details>
<summary><strong>Q6: How do you choose the right timeout value for a downstream payment API? [SCENARIO]</strong></summary>

**Answer:**
Measure its latency distribution. Set the per-attempt timeout slightly above $p_{99.9}$ (e.g., if $p_{99} = 400\text{ ms}$ and $p_{99.9} = 900\text{ ms}$, set ~1,200 ms) so you don't abort healthy tail traffic, while capping worst-case thread hold time.
</details>

<details>
<summary><strong>Q7: A client times out at 1s and retries twice, yet your database CPU spikes to 100%. Why? [SCENARIO]</strong></summary>

**Answer:**
The server isn't propagating cancellation to the database. Each 1s client timeout leaves the old DB query running as "zombie work," and the 2 retries launch two more identical queries—tripling DB load during an already degraded state.
</details>

<details>
<summary><strong>Q8: How do you handle an operation that legitimately takes 45 seconds (e.g., PDF report generation)? [SCENARIO]</strong></summary>

**Answer:**
Don't raise your API gateway timeout to 60s (which risks thread exhaustion). Instead, switch to an **asynchronous pattern**: accept the request immediately (`202 Accepted` + `job_id`), enqueue it to a worker, and let the client poll or receive a webhook.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Why should you propagate *remaining duration* instead of an *absolute UTC timestamp* for deadlines? [TRICKY]</strong></summary>

**Answer:**
Servers experience NTP clock drift/skew. If Server B's clock is 2 seconds ahead of Server A's, an absolute timestamp sent by A looks already expired to B, causing instant false `504` errors. Relative remaining duration (accounting for ~1–5 ms network RTT) avoids clock-skew bugs.
</details>

<details>
<summary><strong>Q10: Why can `http.Client.Timeout` in Go still allow a goroutine leak if used carelessly? [TRICKY]</strong></summary>

**Answer:**
Even with `Client.Timeout`, if you forget `defer resp.Body.Close()` or fail to drain/cancel the `context`, underlying TCP connections can't be reused and leak file descriptors. Always `defer resp.Body.Close()` and pass `context.WithTimeout`.
</details>

<details>
<summary><strong>Q11: What happens when a Load Balancer's idle timeout is 60s and your App Server's keep-alive timeout is 55s? [TRICKY]</strong></summary>

**Answer:**
Race condition: at 55s the app sends a TCP `FIN` to close the idle socket at the exact millisecond the LB forwards a new request down that socket—producing sporadic `502 Bad Gateway` errors. Always set the backend keep-alive timeout **longer** than the LB's idle timeout (e.g., 65s vs 60s).
</details>

<details>
<summary><strong>Q12: How do timeouts interact with retries and circuit breakers? [TRICKY]</strong></summary>

**Answer:**
Timeouts bound *each attempt* ($T_{\text{try}}$); retries multiply total wait time ($N \times T_{\text{try}}$) and must fit inside the outer deadline; and repeated timeouts count as failures that trip the **circuit breaker** (Lesson 06) to stop sending traffic altogether.
</details>

---

## Interview questions

> [!interview]
> **Your service has 200 worker threads at 500 req/s and a non-critical Fraud API stalls silently. Why does `/login` go down in under a second?**  
> By Little's Law ($L = \lambda W$), if the HTTP client lacks a timeout and hangs for 30+ seconds, all 200 threads are pinned in $200 / 500 = 0.4$ seconds. Because `/login` and `/healthz` share the same worker pool, the entire service becomes unresponsive.

> [!interview]
> **A client times out at 1 second and retries twice, yet database CPU spikes to 100%. What is happening?**  
> **Zombie work.** The server is not propagating client cancellation (`ctx.Done()`) into the database (`statement_timeout`). Each 1-second timeout leaves the expensive SQL query running while retries launch two more identical queries, tripling DB load.

> [!interview]
> **Why should you propagate *remaining duration* (e.g., `1800ms`) rather than an *absolute UTC timestamp* across services?**  
> NTP clock skew between servers can be hundreds of milliseconds or several seconds. If Server B's clock is ahead of Server A's, an absolute deadline appears already expired on arrival, causing false `504` failures.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Timeouts & Deadlines Quiz](/practice/quizzes/sre-timeouts/).

<details>
<summary><strong>1. Why is a slow, hanging dependency often worse than a dependency that crashes immediately with `500`?</strong></summary>

A fast `500` frees the caller's thread and socket in milliseconds; a hanging connection pins threads, memory, and DB connections until timeout, saturating the pool via Little's Law ($L = \lambda W$).
</details>

<details>
<summary><strong>2. What is the default request timeout of Go's `http.DefaultClient` and Python's `requests.get()`?</strong></summary>

**Infinite** (`0` in Go, `None` in Python `requests`)—which is why production code must always configure explicit connect, read, and total timeouts.
</details>

<details>
<summary><strong>3. Using Little's Law ($L = \lambda W$), how many concurrent threads are needed at 500 req/s if latency jumps from 20 ms to 2 s?</strong></summary>

$500 \times 2 = 1{,}000$ concurrent threads (up from $500 \times 0.02 = 10$ threads).
</details>

<details>
<summary><strong>4. What happens if your Load Balancer idle timeout is 60 s and your App Server keep-alive timeout is 55 s?</strong></summary>

At 55 s the app sends a `FIN` while the LB may simultaneously forward a request on that socket, causing sporadic `502 Bad Gateway` errors. Always set backend keep-alive longer than LB idle timeout.
</details>

<details>
<summary><strong>5. Why should you never set a client timeout shorter than your dependency's steady-state $p_{99}$?</strong></summary>

It will abort $> 1\%$ of healthy requests, and if retries are enabled, those premature aborts can trigger a self-inflicted retry storm.
</details>

<details>
<summary><strong>6. How should you handle an operation that legitimately takes 45 seconds (e.g., generating a large PDF report)?</strong></summary>

Return `202 Accepted` with a `job_id`, process it asynchronously via a worker queue, and let the client poll or receive a webhook.
</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Timeouts — Master Cheat Sheet
> ### 1. Little's Law & Saturation
> $L = \lambda W$ — unbounded wait time $W$ causes required concurrency $L$ to explode, exhausting a $C$-thread pool in $C / \lambda$ seconds.
>
> ### 2. The Three Timeouts (Never Use Defaults!)
> - **Connect Timeout (`200 ms – 1 s`):** Bounds TCP + TLS handshake.
> - **Read / Per-Try Timeout (`2–3× p99`):** Bounds waiting for response bytes (must exceed $p_{99.9}$).
> - **End-to-End Deadline (`1–5 s`):** Propagated as *remaining duration* across hops (`ctx.WithTimeout`).
>
> ### 3. Stopping Zombie Work & Keep-Alive Races
> - Listen for `ctx.Done()` / `CancellationToken` / `AbortSignal` and set DB `statement_timeout` + `lock_timeout`.
> - Keep **backend keep-alive > LB idle timeout** (e.g., 65 s vs. 60 s) to avoid `502` races.
> - Offload >5 s work to async `202 Accepted` queues.
>
> ### 4. Production Checklist
> - [ ] Ban `http.DefaultClient` and `requests.get()` without explicit timeouts in CI/linters
> - [ ] Release DB connections and locks *before* making outbound HTTP/RPC calls
> - [ ] Propagate remaining deadline into SQL `statement_timeout`

---

## Further Reading & Sources

- Marc Brooker (AWS Builders' Library), [Timeouts, Retries, and Backoff with Jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/).
- Google SRE Book, Chapter 21: "Handling Overload" & "Client-Side Throttling / Deadlines".
- Michael Nygard, *Release It!* (Pragmatic Bookshelf), Chapter 5: "Timeouts".
- Cloudflare Blog, [The Complete Guide to Go net/http Timeouts](https://blog.cloudflare.com/the-complete-guide-to-golang-net-http-timeouts/).

---

## Free PDF Notes

[SD-K-004.pdf](/notes/system-design/SD-K-004.pdf)

---

## Next

Continue with [Lesson 05: Retry Storms: Backoff, Jitter, Retry Budgets & the 27x Problem](../05-retry-storms/README.md): preventing well-meaning retries from DDoSing your own backend.
