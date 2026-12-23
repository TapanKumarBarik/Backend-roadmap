# Module 09: Graceful Shutdown

<!-- hero: hld -->
**Track 08: Observability & Operational Readiness · Lesson 10 of 12** · Prerequisites: [Module 00: Error Handling Strategies](../00-error-handling-strategies/README.md), [Module 06: Monitoring and Metrics](../06-monitoring-and-metrics/README.md), [Module 08: Alerting Without Fatigue](../08-alerting-without-fatigue/README.md)

> [!sixty]
> 1. **Trap `SIGTERM` (15) and `SIGINT` (2); you cannot trap `SIGKILL` (9).** Orchestrators send `SIGTERM` first to request a polite drain—if your app ignores it or exceeds `terminationGracePeriodSeconds` (default 30s), the kernel sends uncatchable `SIGKILL`.
> 2. **Fail `/ready` (503) immediately on `SIGTERM`, but keep `/live` (200) green.** Returning 503 on `/ready` removes the pod from load balancers; failing `/live` triggers an immediate Kubernetes restart or early `SIGKILL` that aborts in-flight draining!
> 3. **Use `preStop: sleep 5` in Kubernetes to beat the `iptables` propagation race.** Kubelet sends `SIGTERM` concurrently with Endpoint/`kube-proxy` updates across nodes; a 5-second `preStop` sleep lets ingress traffic stop arriving before your server closes its listener.
> 4. **Drain in-flight requests, commit/close DB pools, and flush telemetry before `exit(0)`.** Stopping abruptly drops active connections (`ECONNRESET` / `502`), leaves idle DB locks hanging, and loses buffered OTel spans and logs.
> 5. **Checkpoint long-running background jobs for cooperative cancellation.** A 5-minute PDF job cannot finish in a 30-second grace window; check a cancellation token, persist progress, and re-queue remaining work before `SIGKILL`.

> [!TIP]
> **Golden Rule of Graceful Shutdown**: Treat application process termination not as a disaster, but as a frequent, routine operational event. Upon receiving an OS `SIGTERM` signal, immediately fail the readiness probe (`/ready`) to stop ingress proxies from routing new connections, complete all in-flight requests within a bounded time budget ($T \le 30\text{s}$), flush all telemetry buffers and database connection pools, and exit cleanly with code 0 before the orchestrator issues a forced `SIGKILL`.

## Roadmap

Every rolling deploy, autoscaler scale-down, and node upgrade terminates running containers—and without graceful draining, every deploy burns your error budget with `502`s and dropped transactions.

After this lecture you will be able to:
- Distinguish POSIX signals (`SIGTERM`, `SIGINT`, `SIGKILL`, `SIGHUP`, `SIGQUIT`) and implement **signal-trapped draining**.
- Eliminate Kubernetes rolling-deploy `502`s by pairing **`preStop: sleep 5`** with `/ready` = `503` while keeping `/live` = `200`.
- Drain HTTP listeners, close database connection pools, and flush OpenTelemetry/log buffers within `terminationGracePeriodSeconds`.
- Design **checkpointed cooperative cancellation** for long-running background worker tasks.

> [!key]
> Zero-downtime deployments require **two coordinated steps**: wait for load balancers to stop sending new traffic (`preStop` + `/ready = 503`), then drain in-flight work and close pools cleanly before `SIGKILL`.

---

## 1. Visual Mental Models & System Architecture

In modern cloud environments, services do not run indefinitely. A service process is started and terminated continuously: every rolling deployment replaces running containers, autoscalers terminate surplus replicas when traffic falls, and node upgrades evict pods across the cluster.

A naive process that terminates abruptly upon receiving a shutdown signal drops active client requests mid-flight, leaves database transactions hanging, and corrupts background worker queues. **Graceful Shutdown** is the discipline of stopping cleanly, ensuring that zero requests are dropped during deployments.

### The Kubernetes Pod Termination Timeline

```mermaid
sequenceDiagram
    autonumber
    participant K8s as K8s & Ingress
    participant Pod as App Container
    participant DB as Postgres DB

    K8s->>Pod: 1. Terminating + preStop (sleep 5s)
    Note over K8s: Remove IP from endpoints (2-5s)
    K8s->>Pod: 2. Send SIGTERM
    Pod->>Pod: 3. /ready=503, drain in-flight (<=20s)
    Pod->>DB: 4. Commit tx & close pools
    Pod-->>K8s: 5. Flush logs & exit 0 (else SIGKILL @ 30s)
```

### In-Flight Request Draining State Machine

```mermaid
stateDiagram-v2
    [*] --> Running: Serving Traffic
    Running --> Drain: SIGTERM / SIGINT
    Drain --> Cleanup: /ready=503, stop listener & drain
    Cleanup --> CleanExit: Close pools, flush telemetry -> exit(0)
    Drain --> ForcedKill: Timeout -> SIGKILL
    CleanExit --> [*]
    ForcedKill --> [*]
```

> [!model]
> Think of graceful shutdown like **closing a supermarket at 10:00 PM**: first you lock the entrance doors (`/ready = 503` + `preStop: sleep 5` so no new shoppers walk in), then you let everyone already in line finish checking out (in-flight request draining), and finally you balance the registers, turn off the lights (close DB pools + flush telemetry), and lock up (`exit 0`).

> [!pitfall]
> **Returning 503 on `/live` during shutdown or omitting `preStop: sleep 5`.** Failing the liveness probe (`/live`) on `SIGTERM` tells Kubernetes the process is deadlocked, causing an immediate container kill that aborts in-flight requests; omitting `preStop` causes `kube-proxy` `iptables` updates to lag behind `SIGTERM`, sending new requests to a closed socket (`502 Bad Gateway`).

---

## 2. Taxonomic Reference Grids & Systematic Comparison Grids

### POSIX Signals Relevant to Application Lifecycle

| Signal | Number | Catchable? | Default Action | Operational Meaning in Cloud Platforms |
| :--- | :---: | :---: | :--- | :--- |
| **`SIGTERM`** | 15 | **YES** | Terminate | The polite shutdown request sent by Docker (`docker stop`) and Kubernetes when terminating a container. **Your app must catch this.** |
| **`SIGINT`** | 2 | **YES** | Terminate | Interrupt signal sent when an engineer presses `Ctrl+C` in a local development terminal. |
| **`SIGKILL`** | 9 | **NO** | Hard Kill | Unconditional immediate process death executed by the Linux kernel. Memory is reclaimed instantly; zero cleanup code can run. |
| **`SIGHUP`** | 1 | **YES** | Terminate | Hangup signal; traditionally used by daemons (NGINX, Prometheus) to reload configuration without dropping connections. |
| **`SIGQUIT`** | 3 | **YES** | Core Dump | Quit signal; commonly caught by Go or Java runtimes to dump diagnostic goroutine/thread stack traces. |

### Abrupt Crash vs. Graceful Shutdown

| Operational Dimension | Abrupt Crash (`SIGKILL` / Immediate Exit) | Graceful Shutdown (`SIGTERM` Drain) |
| :--- | :--- | :--- |
| **In-Flight Client Requests** | Dropped immediately; client receives `ECONNRESET` or HTTP 502 Bad Gateway. | In-flight requests are served to completion and returned successfully. |
| **Database Connection Pools** | Sockets severed ungracefully; database server holds idle locks until TCP keep-alive times out. | Clean `DISCONNECT` sent; database server immediately reclaims connection slots. |
| **Background Message Queues** | Tasks dropped mid-execution; requires complex redelivery timeout mechanisms. | Messages acknowledged or returned cleanly to the queue (`nack`). |
| **Telemetry & Observability** | In-memory log buffers and OTel spans are lost forever. | Buffers flushed cleanly to stdout/collector before termination. |
| **Deploy Experience** | Every deploy causes small error budget burn spikes. | Rolling deploys are completely invisible to end users (Zero downtime). |

### Kubernetes Shutdown Timing Configuration

```yaml
spec:
  terminationGracePeriodSeconds: 30 # Master timeout before SIGKILL
  containers:
    - name: api
      lifecycle:
        preStop:
          exec:
            command: ["/bin/sh", "-c", "sleep 5"] # Wait for iptables endpoint removal
```

---

## 3. Production War Stories: Incident Post-Mortem

### The Incident: 502 Bad Gateway Spikes on Every Production Deploy

- **Severity:** SEV-2 (Chronic Customer Degradation)
- **Time to Detection:** 2 weeks
- **Time to Mitigation:** 15 minutes
- **Impact:** Over 4,200 production customer requests failed with HTTP 502 Bad Gateway over a two-week period. Every rolling deployment dropped between 20 and 150 active user sessions.

#### What Happened
A fintech startup deployed code to their Kubernetes cluster 8 to 10 times a day. While their automated smoke tests always passed, customer support continuously received intermittent complaints from users whose checkout forms failed with `502 Bad Gateway: Connection refused`.

The SRE team analyzed the ingress NGINX logs and observed that the 502 errors occurred in sharp bursts that correlated with deployment timestamps:

```text
[2026-11-10T14:02:11Z] 502 Bad Gateway upstream: 10.244.2.45:8080 connecting to backend failed
```

The application had implemented a standard `SIGTERM` signal listener:
```python
# The Flawed Shutdown Handler
def sigterm_handler(signum, frame):
    logger.info("SIGTERM received. Stopping server immediately.")
    server.stop() # Closed listening socket instantly!
```

```mermaid
sequenceDiagram
    autonumber
    participant Kube as Kubelet
    participant App as Old Pod (Terminating)
    participant Edge as Ingress & Client

    Kube->>App: Sends SIGTERM
    App->>App: Closes HTTP socket instantly!
    Note over Edge: iptables NOT updated yet (3s lag)
    Edge->>App: Routes POST /checkout to Old Pod IP
    App-->>Edge: TCP RST (Connection Refused!)
    Edge-->>Edge: Returns HTTP 502 Bad Gateway
```

#### Root Cause
1. **Asynchronous Endpoint Propagation:** When a Kubernetes pod is deleted, the removal of the pod's IP from the cluster endpoints (`iptables` / IPVS rules across all worker nodes) takes **2 to 5 seconds**.
2. **Premature Socket Termination:** Because the application immediately stopped its HTTP server upon receiving `SIGTERM`, it rejected new TCP connection attempts while the Ingress controller was still routing requests to it.

#### The Fix & Architectural Hardening
1. **Added `preStop` Sleep Hook:** Added a 5-second sleep hook to the pod deployment spec:
   ```yaml
   lifecycle:
     preStop:
       exec:
         command: ["sleep", "5"]
   ```
   During this 5-second window, the pod continues serving traffic normally while Kubernetes cleanly removes its IP from all load balancer endpoints.
2. **Bounded Server Draining:** Configured the application server with a 15-second graceful drain timeout, allowing in-flight requests to complete before closing database connection pools.
3. **Outcome:** In subsequent deployments, HTTP 502 errors dropped from 150 per deploy to **exactly 0**.

---

## 4. Multi-Language Production Implementations

The following code tabs implement graceful shutdown: signal trapping, in-flight request tracking, HTTP server shutdown contexts, and resource cleanup across Go, TypeScript, and Python.

### Go Production Implementation (`http.Server` Shutdown Context)

```go
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"sync/atomic"
	"syscall"
	"time"
)

type AppServer struct {
	httpServer *http.Server
	isReady    atomic.Bool
}

func NewAppServer(addr string) *AppServer {
	s := &AppServer{}
	s.isReady.Store(true)

	mux := http.NewServeMux()
	
	// Readiness probe
	mux.HandleFunc("/ready", func(w http.ResponseWriter, r *http.Request) {
		if s.isReady.Load() {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("READY"))
		} else {
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte("DRAINING"))
		}
	})

	// Sample business endpoint
	mux.HandleFunc("/api/work", func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(2 * time.Second) // Simulate in-flight work
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("WORK_COMPLETE"))
	})

	s.httpServer = &http.Server{
		Addr:    addr,
		Handler: mux,
	}
	return s
}

func (s *AppServer) StartAndServeGracefully() {
	// Channel listening for OS signals
	stopChan := make(chan os.Signal, 1)
	signal.Notify(stopChan, os.Interrupt, syscall.SIGTERM)

	go func() {
		slog.Info("Server listening", "addr", s.httpServer.Addr)
		if err := s.httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("HTTP server failure", "error", err)
			os.Exit(1)
		}
	}()

	// Block until SIGINT or SIGTERM arrives
	sig := <-stopChan
	slog.Info("Shutdown signal received. Beginning graceful drain...", "signal", sig.String())

	// 1. Immediately fail readiness probe so ingress removes this instance
	s.isReady.Store(false)

	// 2. Create shutdown context with strict 25-second deadline
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()

	// 3. Close listener and wait for in-flight requests to complete
	if err := s.httpServer.Shutdown(shutdownCtx); err != nil {
		slog.Error("Forced shutdown invoked: in-flight requests did not drain", "error", err)
		os.Exit(1)
	}

	// 4. Close database connections and flush buffers
	slog.Info("All in-flight requests drained. Releasing resources...")
	slog.Info("Clean process exit completed.")
}
```

### TypeScript / Node.js Production Implementation (Express Server Draining)

```typescript
import express, { Request, Response } from 'express';
import http from 'http';

const app = express();
let isDraining = false;
let inFlightRequests = 0;

// Readiness Probe
app.get('/ready', (req: Request, res: Response) => {
  if (isDraining) {
    return res.status(503).send('DRAINING');
  }
  res.status(200).send('READY');
});

// Middleware tracking active in-flight requests
app.use((req: Request, res: Response, next) => {
  inFlightRequests++;
  res.on('finish', () => {
    inFlightRequests--;
  });
  next();
});

// Sample business endpoint
app.get('/api/work', async (req: Request, res: Response) => {
  await new Promise((resolve) => setTimeout(resolve, 2000));
  res.send('WORK_COMPLETE');
});

const server = http.createServer(app);
server.listen(8080, () => {
  console.log('Server listening on port 8080');
});

function handleShutdown(signal: string): void {
  console.log(`Received ${signal}. Starting graceful shutdown...`);
  isDraining = true; // 1. Fail readiness probe

  // 2. Stop accepting new TCP connections
  server.close(async () => {
    console.log('HTTP listener closed. Draining database connection pools...');
    // Close DB pools here: await db.close();
    console.log('Graceful shutdown complete. Exiting cleanly.');
    process.exit(0);
  });

  // 3. Enforce maximum shutdown deadline
  setTimeout(() => {
    console.error(`Forced shutdown: ${inFlightRequests} in-flight requests failed to drain.`);
    process.exit(1);
  }, 25000).unref();
}

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));
```

### Python Production Implementation (Asyncio & Uvicorn Signal Management)

```python
"""
Production AsyncIO Graceful Shutdown Handler for FastAPI / Uvicorn.
Drains active asyncio tasks, unregisters readiness, and closes connection pools.
"""

from __future__ import annotations

import asyncio
import logging
import signal
import sys
from fastapi import FastAPI, Response, status

logger = logging.getLogger(__name__)
app = FastAPI()

is_shutting_down = False
active_tasks_count = 0


@app.get("/ready")
def readiness_check() -> Response:
    if is_shutting_down:
        return Response(content="DRAINING", status_code=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response(content="READY", status_code=status.HTTP_200_OK)


@app.middleware("http")
async def track_in_flight_middleware(request, call_next):
    global active_tasks_count
    active_tasks_count += 1
    try:
        return await call_next(request)
    finally:
        active_tasks_count -= 1


async def shutdown_handler(sig: signal.Signals) -> None:
    global is_shutting_down
    logger.info("Received %s. Initiating graceful drain...", sig.name)
    is_shutting_down = True  # 1. Fail readiness probe

    # 2. Wait up to 20 seconds for in-flight requests to complete
    max_wait = 20.0
    elapsed = 0.0
    while active_tasks_count > 0 and elapsed < max_wait:
        logger.info("Draining in-flight requests (%d active)...", active_tasks_count)
        await asyncio.sleep(0.5)
        elapsed += 0.5

    # 3. Close database pools
    logger.info("Closing database and cache connection pools...")
    logger.info("Graceful shutdown finished. Exiting.")
    sys.exit(0)


def setup_signal_handlers(loop: asyncio.AbstractEventLoop) -> None:
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, lambda s=sig: asyncio.create_task(shutdown_handler(s)))
```

---

## 5. Practical Hands-On Verification CLI Workflows

Verify graceful shutdown behavior using Docker signals and test connection draining.

### Workflow 1: Testing Graceful Signal Trapping via Docker

```bash
# Run application container in background
docker run -d --name shutdown-test -p 8080:8080 my-backend-app:v1.0.0

# Send SIGTERM via docker stop with a 15-second grace period and monitor logs
docker stop --time 15 shutdown-test && docker logs shutdown-test
```

Expected wire output:
```text
Server listening on port 8080...
Received SIGTERM. Starting graceful shutdown...
HTTP listener closed. Draining database connection pools...
Graceful shutdown complete. Exiting cleanly.
```

---

## 6. Operational Validation Checkpoints (Scenario Quizzes)

### Checkpoint 1: Why `preStop: sleep 5` is Necessary in Kubernetes
**Scenario:** A backend service implements perfect graceful shutdown: it traps `SIGTERM`, drains active requests, and closes connection pools. However, during rolling deployments, users still occasionally receive `HTTP 502 Bad Gateway` errors. Why is an explicit `preStop` sleep hook in Kubernetes required?

<details><summary>Click to view diagnosis and architectural solution</summary>

**Answer:**
1. **The Distributed Race Condition:**
   When a pod deletion begins, two events happen asynchronously and concurrently:
   - Event A: Kubelet sends `SIGTERM` to the pod container.
   - Event B: Kubernetes control plane updates the Endpoint object, and `kube-proxy` rewrites `iptables` rules across all nodes in the cluster.
2. **The Timing Mismatch:**
   Event B (updating network routing rules across the entire cluster) typically takes **1 to 3 seconds**. If Event A triggers immediately, the application closes its listening socket while worker nodes are still routing incoming client traffic to the pod's IP!
3. **The `preStop` Solution:**
   A `preStop: exec: command: ["sleep", "5"]` delays `SIGTERM` delivery to the container by 5 seconds, giving the network routing layer ample time to remove the pod's IP before the application shuts down its listener.
</details>

---

### Checkpoint 2: Handling Long-Running Background Tasks during Shutdown
**Scenario:** A background worker is 30 seconds into generating a 5-minute PDF report when Kubernetes issues a `SIGTERM` to scale down the node. The pod has `terminationGracePeriodSeconds: 30`. What happens to the report, and how should background jobs be designed?

<details><summary>Click to view diagnosis and architectural solution</summary>

**Answer:**
1. **The Impending Hard Kill:**
   Because `terminationGracePeriodSeconds` is 30 seconds, the Kubelet will issue an uncatchable **`SIGKILL`** at $T=30\text{s}$, abruptly aborting the 5-minute report mid-generation and potentially leaving corrupted partial files in storage.
2. **Architectural Remediation:**
   - **Do Not Run 5-Minute Tasks on Request Servers:** Decouple long-running tasks to dedicated worker pools (Celery, BullMQ, Temporal) separate from HTTP API servers.
   - **Checkpointing & Cooperative Cancellation:** Background tasks should check an `is_cancelled` token periodically. Upon `SIGTERM`, the task saves its current progress state to the database and re-queues the remaining work before the 30-second timer expires.
</details>

---

### Checkpoint 3: Liveness Probe vs. Readiness Probe During Shutdown
**Scenario:** A developer writes a health handler that makes both the liveness probe (`/live`) and the readiness probe (`/ready`) return HTTP 503 the moment `SIGTERM` is received. What catastrophic behavior does this cause in Kubernetes?

<details><summary>Click to view diagnosis and architectural solution</summary>

**Answer:**
1. **The Liveness Probe Trap:**
   - **Readiness Probe (`/ready`):** Tells Kubernetes whether the pod can accept **new traffic**. Failing readiness (returning 503) is **correct** because it removes the pod from load balancer endpoints during shutdown.
   - **Liveness Probe (`/live`):** Tells Kubernetes whether the process is deadlocked or broken. If liveness fails, Kubernetes **immediately restarts the container** (or sends an early `SIGKILL`).
2. **The Catastrophe:**
   Failing the liveness probe during shutdown triggers an aggressive restart or premature kill, completely defeating the purpose of graceful draining and corrupting in-flight requests! Liveness must **stay green (HTTP 200)** as long as the process is making steady progress toward shutting down.
</details>

---

## 7. Further Reading & References

- [Kubernetes Documentation: Pod Lifecycle & Termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination) — Official sequence of pod deletion and signal dispatch.
- [Go `http.Server.Shutdown()` Reference](https://pkg.go.dev/net/http#Server.Shutdown) — Standard library context-driven HTTP draining.
- [Container Termination Lifecycle by Mark Betz](https://learnk8s.io/graceful-shutdown) — In-depth analysis of iptables race conditions during pod draining.

---

> [!cheatsheet] Graceful Shutdown — Master Cheat Sheet
> ### 1. POSIX Signals & Kubernetes Timeline
> - **`SIGTERM` (15):** Catchable polite shutdown request (`docker stop`, K8s).
> - **`SIGKILL` (9):** Uncatchable immediate kernel kill after `terminationGracePeriodSeconds` (default `30s`).
> - **`preStop: sleep 5`:** Delays `SIGTERM` so `kube-proxy` / `iptables` remove the pod IP before the HTTP listener closes.
>
> ### 2. Health Probes During Drain
> - **`/ready` (Readiness):** Return `503` immediately on `SIGTERM` -> removes pod from Load Balancer endpoints.
> - **`/live` (Liveness):** Keep returning `200` during drain -> prevents premature Kubelet restart/`SIGKILL`.
>
> ### 3. Shutdown Order & Verification Checklist
> - [ ] `preStop` hook (`sleep 5`) configured in Pod spec alongside `terminationGracePeriodSeconds`
> - [ ] `/ready` flips to `503` on `SIGTERM`; `/live` stays `200`
> - [ ] HTTP listener stops accepting new connections and drains active requests (`server.Shutdown(ctx)`)
> - [ ] DB pools closed and OTel/log buffers flushed before `exit(0)`
> - [ ] Long worker jobs checkpoint state and re-queue on cancellation token

---

## Interview questions

> [!interview]
> **Your app traps `SIGTERM` and drains active requests, yet users still see occasional `502 Bad Gateway` errors during Kubernetes rolling deploys. Why?**  
> Pod termination triggers two concurrent asynchronous flows: Kubelet sends `SIGTERM` to your container while the control plane updates Endpoints and `kube-proxy` rewrites `iptables` rules across nodes (which takes 1–3 seconds). Without a `preStop: sleep 5` hook, your app closes its listening port before `kube-proxy` stops routing new traffic to it.

> [!interview]
> **What happens if your shutdown handler makes both `/live` and `/ready` return `503` when `SIGTERM` arrives?**  
> Returning `503` on `/ready` is right (it stops new traffic), but returning `503` on `/live` is a bug: Kubernetes interprets a failed liveness probe as a deadlocked container and immediately restarts or kills it, aborting your in-flight request drain. Keep `/live` returning `200` throughout the drain.

> [!interview]
> **A background worker is 30 seconds into a 5-minute PDF generation job when `SIGTERM` arrives with a 30-second grace period. How do you handle it?**  
> You cannot finish a 5-minute job inside a 30-second `terminationGracePeriodSeconds` window before `SIGKILL`. Decouple long jobs onto dedicated worker pools (Celery/BullMQ/Temporal) and implement **checkpointing with cooperative cancellation**: poll an `is_cancelled` token, save progress to the DB on `SIGTERM`, and `nack`/re-queue the remaining work before exiting cleanly.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Graceful Shutdown Quiz](/practice/quiz/backend-obs-graceful-shutdown/).

<details>
<summary><strong>1. Which POSIX signal can an application NOT catch or handle for cleanup?</strong></summary>

`SIGKILL` (signal 9)—the Linux kernel terminates the process immediately and reclaims memory with zero cleanup.
</details>

<details>
<summary><strong>2. Why is `preStop: exec: command: ["sleep", "5"]` used in Kubernetes Pod specs?</strong></summary>

To delay `SIGTERM` delivery by 5 seconds so `kube-proxy` and ingress controllers finish removing the pod's IP from routing tables before the app closes its HTTP listener.
</details>

<details>
<summary><strong>3. What should `/ready` and `/live` return immediately after a pod receives `SIGTERM`?</strong></summary>

`/ready` should return `503` (stop routing new traffic), while `/live` must stay `200` (do not prematurely kill/restart the draining process).
</details>

<details>
<summary><strong>4. What is Kubernetes' default `terminationGracePeriodSeconds` before sending `SIGKILL`?</strong></summary>

`30` seconds.
</details>

<details>
<summary><strong>5. In what order should resources be cleaned up during graceful shutdown?</strong></summary>

1. Fail `/ready` (`503`) and stop accepting new HTTP connections; 2. Drain in-flight requests; 3. Commit/close DB connection pools and nack/checkpoint worker tasks; 4. Flush telemetry/log buffers and `exit(0)`.
</details>

<details>
<summary><strong>6. Which `docker stop` flag controls how long Docker waits after `SIGTERM` before sending `SIGKILL`?</strong></summary>

`--time` (or `-t`), e.g., `docker stop --time 15 <container>`.
</details>

---

## Next

[Module 10: The 12-Factor App](../10-the-12-factor-app/README.md) — Synthesize all operational disciplines into the unified Twelve-Factor App methodology for cloud-native software engineering.
