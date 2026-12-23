# Module 10: The 12-Factor App

<!-- hero: hld -->
**Track 08: Observability & Operational Readiness · Lesson 11 of 12** · Prerequisites: All previous modules in Track 08 ([Module 00: Error Handling Strategies](../00-error-handling-strategies/README.md) through [Module 09: Graceful Shutdown](../09-graceful-shutdown/README.md))

> [!sixty]
> 1. **Keep application processes stateless and share-nothing (Factor VI).** Store user sessions in Redis and uploaded files in S3/object storage—never in local pod RAM or container disk, or eviction logs users out and loses data.
> 2. **Separate Build, Release, and Run strictly (Factor V).** CI builds one immutable image (`Build`), CD pairs that image with environment config (`Release`), and the orchestrator executes it (`Run`) without ever mutating live code.
> 3. **Treat backing services as attached URLs (Factor IV) with Dev/Prod Parity (Factor X).** Swap local Postgres for AWS RDS solely via `DATABASE_URL`, and run the exact same engine in dev (Docker Compose) as prod—never SQLite locally with Postgres in prod.
> 4. **Self-contain your HTTP server via Port Binding (Factor VII) and Disposability (Factor IX).** Embed Uvicorn, `net/http`, or Node `http` binding to `$PORT` rather than relying on host Apache/Tomcat, and support fast boot + graceful `SIGTERM` shutdown.
> 5. **Run database migrations as isolated one-off Admin Processes (Factor XII).** Never run `alembic upgrade head` inside app startup hooks; 20 pods booting concurrently will deadlock DDL—use a standalone Kubernetes `Job`.

> [!TIP]
> **Golden Rule of 12-Factor Applications**: Design your application so that all persistent state resides exclusively in external **backing services** (databases, distributed caches, object stores) while keeping application processes completely **stateless and share-nothing**. A stateless application can scale horizontally from 1 to 100 replicas instantaneously, survive arbitrary container eviction without data loss, and deploy predictably across development, staging, and production environments.

## Roadmap

The Twelve-Factor App methodology ties every operational discipline in Track 08—immutable builds, env config, structured stdout logs, graceful shutdown, and horizontal scaling—into one cohesive cloud-native blueprint.

After this lecture you will be able to:
- Map all **12 Factors** (`I` through `XII`) to modern Kubernetes, Docker, and CI/CD implementations.
- Enforce **Build, Release, Run** separation and **stateless share-nothing** horizontal scaling via external backing services.
- Prevent **Factor X (Dev/Prod Parity)** bugs and **Factor XII (Admin Processes)** migration deadlocks during multi-replica rollouts.
- Audit multi-replica statelessness and port-binding compliance with live CLI checks.

> [!key]
> Cloud-native resilience comes from **disposable, stateless processes** backed by **identical attached services** across dev and prod, with **one-off admin jobs** separated from app boot.

---

## 1. Visual Mental Models & System Architecture

The **Twelve-Factor App** methodology, formulated by the system architects at Heroku, synthesizes operational best practices for building software that thrives in modern cloud platforms. It is the architectural blueprint for applications that scale elastically, deploy continuously, and minimize the divergence between local development and production.

### The Twelve-Factor Architecture Map

```mermaid
flowchart TD
    G1["1. I. Codebase · II. Dependencies"] --> G2["2. III. Config · IV. Backing Services"]
    G2 --> G3["3. V. Build, Release, Run"]
    G3 --> G4["4. VI-IX. Stateless, Port, Scale, Disposable"]
    G4 --> G5["5. X-XII. Parity, Logs, Admin"]
```

### Build, Release, Run Separation Pipeline

A build artifact must never change after compilation. A release is the immutable combination of a build artifact with environment-specific configuration:

```mermaid
sequenceDiagram
    autonumber
    participant Build as Git & CI Server
    participant Rel as Registry & CD
    participant K8s as K8s Runtime

    Build->>Build: 1. BUILD: Tag v2.1.0 -> Docker image
    Build->>Rel: Push immutable my-app:v2.1.0
    Rel->>Rel: 2. RELEASE: Image + Prod Config/Secrets
    Rel->>K8s: 3. RUN: Deploy Release #142 pods
    Note over K8s: Stateless pods run in production
```

### Stateless vs. Stateful Process Scalability

#### Anti-Pattern: Stateful Process (Fails Horizontally)

```mermaid
flowchart TD
    UserA["User A"] --> Pod1["Pod 1 (In-Memory Session)"]
    Pod1 -.->|Pod 1 Evicted!| Lost["Session LOST -> Logged Out"]
```

#### 12-Factor: Stateless Share-Nothing (Scales Elastically)

```mermaid
flowchart TD
    Users["Users A & B"] --> LB["Load Balancer"]
    LB --> P1["Pod 1"]
    LB --> P2["Pod 2"]
    P1 <--> Store[("Redis Sessions + Postgres DB")]
    P2 <--> Store
```

> [!model]
> Think of a 12-Factor service like a **fleet of identical rental cars**: any car (pod) can be swapped out or added in seconds because your luggage and GPS history (state, sessions, files) live in external cloud lockers (Redis, Postgres, S3) rather than bolted into the trunk, and every car uses the same standardized fuel nozzle (`$PORT`, `stdout`, `DATABASE_URL`).

> [!pitfall]
> **Running DB migrations on container startup or using SQLite in dev against Postgres in prod.** Booting 20 replicas that each run `alembic upgrade head` triggers concurrent DDL deadlocks (violating Factor XII), while testing locally on SQLite hides Postgres locking, `LIKE` case-sensitivity, and JSON query bugs until production (violating Factor X).

---

## 2. Taxonomic Reference Grids & Systematic Comparison Grids

### The Twelve Factors: Complete Reference Matrix

| # | Factor Name | Core Engineering Principle | Modern Cloud / Kubernetes Implementation | Violation Anti-Pattern |
| :---: | :--- | :--- | :--- | :--- |
| **I** | **Codebase** | One codebase tracked in version control, many deploys. | Git repository deploying across dev, staging, prod via GitOps. | Separate repos or diverging branches for dev vs. prod code. |
| **II** | **Dependencies** | Explicitly declare and isolate all dependencies. | `go.mod`, `package-lock.json`, `pyproject.toml`, Docker images. | Assuming system-wide libraries (`curl`, `imagemagick`) exist on host. |
| **III** | **Config** | Store configuration strictly in the environment. | Kubernetes ConfigMaps and Secrets injected as Environment Variables. | Committing `.env` or hardcoding hostnames in source files. |
| **IV** | **Backing Services**| Treat backing services as attached resources via URLs. | Connecting to local Postgres vs. AWS RDS purely by swapping `DATABASE_URL`. | Hardcoded database connection logic tailored to specific vendors. |
| **V** | **Build, Release, Run**| Strictly separate build, release, and run stages. | CI generates immutable container; CD injects config; runtime executes image. | Mutating live code in production or re-compiling inside pods. |
| **VI** | **Processes** | Execute the app as one or more stateless, share-nothing processes. | Storing session state in Redis; storing uploaded files in S3. | Storing customer sessions in local RAM or local container disk. |
| **VII** | **Port Binding** | Export services via self-contained port binding. | App embeds its own HTTP server (Kestrel, Uvicorn, Gin) listening on `$PORT`. | Relying on an external Apache/IIS server injection container. |
| **VIII**| **Concurrency** | Scale out via the process model (horizontal scaling). | Kubernetes Horizontal Pod Autoscaler (HPA) adding container replicas. | Relying on a massive vertical thread pool inside a single giant monolithic VM. |
| **IX** | **Disposability** | Maximize robustness with fast startup and graceful shutdown. | Handling `SIGTERM`, draining in-flight requests within 30s, crashing fast on error. | Hanging during deploys; leaking transactions when pods terminate. |
| **X** | **Dev/Prod Parity**| Keep development, staging, and production as similar as possible. | Running identical PostgreSQL/Redis versions locally via Docker Compose. | Using SQLite in local development and PostgreSQL in production. |
| **XI** | **Logs** | Treat logs as unbuffered event streams emitted to `stdout`. | Writing JSON lines to `stdout`; daemonsets (FluentBit) ship to Loki/Elastic. | Writing logs to local files (`/var/log/app.log`) requiring logrotate. |
| **XII**| **Admin Processes**| Run admin/management tasks as one-off one-shot processes. | Running DB migrations via Kubernetes `Job` objects during CD release pipeline. | Running migrations inside application startup handlers on every replica. |

---

## 3. Production War Stories: Incident Post-Mortem

### The Incident: Cart Disappearances During Black Friday Autoscaling from Stateful Container Sessions

- **Severity:** SEV-1 (Critical Business Disruption)
- **Time to Detection:** 25 minutes
- **Time to Mitigation:** 1 hour 15 minutes
- **Impact:** Over 12,000 active shoppers experienced cart deletions and unexpected logouts during the first hour of a Black Friday promotional sale, resulting in an estimated \$450,000 in abandoned checkout revenue.

#### What Happened
An e-commerce engineering team deployed their Node.js web application using default session middleware settings:

```typescript
// The Anti-Pattern in Express
app.use(session({
  secret: 'app_secret',
  resave: false,
  saveUninitialized: false,
  // Default: MemoryStore (stores sessions in process heap memory!)
}));
```

In development and staging, with only 1 or 2 pods and sticky sessions enabled at the ingress load balancer, everything functioned smoothly. 

On Black Friday at 9:00 AM, traffic spiked $10\times$. The Kubernetes Horizontal Pod Autoscaler (HPA) detected high CPU utilization and immediately scaled the deployment from **4 replicas to 32 replicas**. 

As 28 new pods initialized, the ingress load balancer re-distributed traffic across the enlarged pool. A user who added an item to their cart on Pod #2 was routed on their next click to Pod #14. Because Pod #14 maintained an independent in-memory session store, the user's session was unrecognized. The user was logged out, and their shopping cart appeared completely empty.

```mermaid
sequenceDiagram
    autonumber
    participant User as Shopper & LB
    participant Pod2 as Pod 2 (Old)
    participant Pod14 as Pod 14 (New)

    User->>Pod2: POST /cart/add ($500 TV)
    Note over Pod2: Stored in local RAM {cart: ["TV"]}
    Pod2-->>User: 200 OK
    Note over User: HPA scales 4 -> 32 pods, LB rebalances
    User->>Pod14: GET /checkout (Routed to Pod 14)
    Note over Pod14: Local RAM lookup -> Session missing!
    Pod14-->>User: 401 Unauthorized / Empty Cart!
```

#### Root Cause
1. **Violation of Factor VI (Processes):** The application was not stateless. It stored persistent user session state directly in the ephemeral process memory heap, creating hard affinity between clients and specific container instances.
2. **Fragility of Sticky Sessions:** Relying on load balancer sticky sessions fails during dynamic autoscaling, pod rescheduling, and rolling deployments.

#### The Fix & Architectural Hardening
1. **Externalized Session State to Redis:** Replaced the in-memory store with a distributed Redis cluster:
   ```typescript
   import RedisStore from 'connect-redis';
   app.use(session({
     store: new RedisStore({ client: redisClient }),
     secret: config.SESSION_SECRET,
   }));
   ```
2. **Enforced Stateless Share-Nothing Invariant:** Audited all microservices to guarantee that zero local disk files or memory variables hold cross-request customer data.
3. **Outcome:** Subsequent autoscaling events scaled pods up and down dynamically with **zero session drops** or cart discrepancies.

---

## 4. Multi-Language Production Implementations

The following code tabs demonstrate a 12-factor compliant backend: reading configuration from the environment (Factor III), attaching backing services via URLs (Factor IV), stateless session verification (Factor VI), port binding (Factor VII), and stdout JSON logging (Factor XI) across Go, TypeScript, and Python.

### Go Production Implementation (12-Factor Compliant Service)

```go
package main

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/redis/go-redis/v9"
)

type TwelveFactorApp struct {
	server      *http.Server
	redisClient *redis.Client
}

func NewTwelveFactorApp() (*TwelveFactorApp, error) {
	// Factor III: Config stored strictly in environment
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	// Factor IV: Backing services treated as attached resources via URL
	redisURL := os.Getenv("REDIS_URL")
	if redisURL == "" {
		return nil, fmt.Errorf("mandatory backing service REDIS_URL missing")
	}

	opt, err := redis.ParseURL(redisURL)
	if err != nil {
		return nil, fmt.Errorf("invalid REDIS_URL: %w", err)
	}
	rClient := redis.NewClient(opt)

	mux := http.NewServeMux()

	// Factor VI: Stateless request handler (reads session from backing Redis)
	mux.HandleFunc("/api/cart", func(w http.ResponseWriter, r *http.Request) {
		sessionID := r.Header.Get("X-Session-ID")
		ctx := r.Context()

		cartData, err := rClient.Get(ctx, fmt.Sprintf("session:%s:cart", sessionID)).Result()
		if err != nil && err != redis.Nil {
			http.Error(w, "Database error", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(fmt.Sprintf(`{"cart": %q}`, cartData)))
	})

	// Factor VII: Port binding
	srv := &http.Server{
		Addr:    ":" + port,
		Handler: mux,
	}

	return &TwelveFactorApp{
		server:      srv,
		redisClient: rClient,
	}, nil
}

// Factor IX: Disposability (Fast startup and clean graceful shutdown)
func (a *TwelveFactorApp) Run() {
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)

	go func() {
		// Factor XI: Logs as event streams to stdout
		slog.Info("12-factor service listening", "addr", a.server.Addr)
		if err := a.server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("Server error", "err", err)
			os.Exit(1)
		}
	}()

	<-stop
	slog.Info("Shutting down cleanly...")
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	_ = a.server.Shutdown(ctx)
	_ = a.redisClient.Close()
	slog.Info("Process exit complete.")
}
```

### TypeScript / Node.js Production Implementation

```typescript
import express, { Request, Response } from 'express';
import { createClient } from 'redis';

// Factor III: Config from environment
const PORT = parseInt(process.env.PORT || '8080', 10);
const REDIS_URL = process.env.REDIS_URL;

if (!REDIS_URL) {
  console.error('FATAL: REDIS_URL backing service environment variable missing.');
  process.exit(1);
}

// Factor IV: Backing services as attached resources
const redis = createClient({ url: REDIS_URL });
redis.on('error', (err) => console.error('Redis error:', err));

const app = express();
app.use(express.json());

// Factor VI: Stateless processes (All session state in Redis)
app.post('/api/cart', async (req: Request, res: Response) => {
  const sessionId = req.headers['x-session-id'] as string;
  if (!sessionId) return res.status(400).json({ error: 'Missing session ID' });

  await redis.set(`session:${sessionId}:cart`, JSON.stringify(req.body.items));
  
  // Factor XI: Logs as JSON streams to stdout
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level: 'INFO',
    event: 'cart_updated',
    session_id: sessionId,
  }));

  res.json({ status: 'saved' });
});

async function boot() {
  await redis.connect();
  // Factor VII: Port binding
  const server = app.listen(PORT, () => {
    console.log(JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'INFO',
      message: `Stateless app listening on port ${PORT}`,
    }));
  });

  // Factor IX: Disposability
  process.on('SIGTERM', () => {
    console.log('SIGTERM received. Closing connections...');
    server.close(async () => {
      await redis.quit();
      process.exit(0);
    });
  });
}

boot();
```

### Python Production Implementation

```python
"""
12-Factor Compliant FastAPI Service:
Stateless Execution (Factor VI), Attached Backing Services (Factor IV),
Environment Configuration (Factor III), and Stdout JSON Logging (Factor XI).
"""

from __future__ import annotations

import json
import os
import sys
from fastapi import FastAPI, Header, HTTPException
import redis.asyncio as redis

# Factor III: Config in Environment
PORT = int(os.getenv("PORT", "8080"))
REDIS_URL = os.getenv("REDIS_URL")

if not REDIS_URL:
    sys.stderr.write("FATAL: REDIS_URL backing service missing.\n")
    sys.exit(1)

# Factor IV: Backing Services as attached resources
redis_client = redis.from_url(REDIS_URL)
app = FastAPI()


@app.post("/api/cart")
async def update_cart(items: list, x_session_id: str = Header(...)):
    # Factor VI: Stateless execution - store state in Redis backing store
    await redis_client.set(f"session:{x_session_id}:cart", json.dumps(items))

    # Factor XI: Logs as event stream to stdout
    print(json.dumps({
        "timestamp": "2026-11-10T14:00:00Z",
        "level": "INFO",
        "event": "cart_updated",
        "session_id": x_session_id,
        "items_count": len(items),
    }))

    return {"status": "success"}


@app.on_event("shutdown")
async def on_shutdown():
    # Factor IX: Disposability (clean resource disconnect)
    await redis_client.close()
```

---

## 5. Practical Hands-On Verification CLI Workflows

Verify container statelessness and attached backing resource mechanics using Docker Compose.

### Workflow 1: Auditing Statelessness across Multiple Scaled Replicas

```bash
# Run multiple replicas of a stateless container backed by a shared Redis instance
docker run -d --name test-redis -p 6379:6379 redis:alpine

# Launch two independent stateless replicas on different ports
docker run -d --name app-replica-1 -p 8081:8080 -e REDIS_URL=redis://host.docker.internal:6379 my-12factor-app:v1
docker run -d --name app-replica-2 -p 8082:8080 -e REDIS_URL=redis://host.docker.internal:6379 my-12factor-app:v1

# Write session to Replica 1
curl -s -X POST "http://localhost:8081/api/cart" \
  -H "X-Session-ID: user_42" \
  -H "Content-Type: application/json" \
  -d '{"items": ["book", "laptop"]}'

# Read session immediately from Replica 2 (Verifying stateless share-nothing property)
curl -s "http://localhost:8082/api/cart" -H "X-Session-ID: user_42"
```

Expected wire output:
```json
{"cart": "[\"book\", \"laptop\"]"}
```

---

## 6. Operational Validation Checkpoints (Scenario Quizzes)

### Checkpoint 1: Factor XII (Admin Processes) - Where Database Migrations Belong
**Scenario:** A development team configures their application container so that whenever a pod boots, it automatically runs database migrations (`alembic upgrade head` or `prisma migrate deploy`) in its startup hook. When deploying a new release with 20 replicas, multiple pods boot simultaneously. What critical failure occurs?

<details><summary>Click to view diagnosis and architectural solution</summary>

**Answer:**
1. **The Concurrency Race Condition:**
   Running schema migrations inside application container startup means **20 separate processes** attempt to execute DDL (`ALTER TABLE`, `CREATE INDEX`) simultaneously on the same database. This causes transaction deadlocks, broken migration lock tables, and failed pod boots.
2. **The 12-Factor Solution (Factor XII):**
   Admin tasks must run as **isolated one-off processes**. In Kubernetes, run database migrations as a standalone **Kubernetes `Job`** or Helm `pre-install` hook that executes once, verifies schema migration success, and exits. Only after the Job completes successfully does the deployment roll out the 20 application pods.
</details>

---

### Checkpoint 2: Factor X (Dev/Prod Parity) - SQLite in Dev vs. Postgres in Prod
**Scenario:** A company uses SQLite in local development because "it requires no setup," while production runs PostgreSQL 16. A developer writes a query using case-insensitive `LIKE` matching and JSON queries. The test suite passes locally on SQLite, but crashes in production. Why does this violate Factor X?

<details><summary>Click to view diagnosis and architectural solution</summary>

**Answer:**
1. **The Divergence Hazard:**
   Different backing service engines possess fundamentally different SQL dialect nuances, concurrency locking behaviors (table-level locking in SQLite vs MVCC row-level in Postgres), and type casting rules.
2. **The 12-Factor Mandate:**
   Factor X mandates that development and production backing services must be **identical**. With modern container tooling (Docker Compose, Testcontainers), running the exact same version of PostgreSQL locally takes seconds and eliminates an entire class of production-only bugs.
</details>

---

### Checkpoint 3: Factor VII (Port Binding) vs. External App Servers
**Scenario:** A legacy Java or PHP application is packaged into a container that requires an external Apache HTTP Server or Tomcat daemon pre-installed on the host VM to route requests into it. Why does this violate Factor VII, and how is it modernized?

<details><summary>Click to view diagnosis and architectural solution</summary>

**Answer:**
1. **The Flaw of External Hosting Injection:**
   The application is not self-contained; it cannot execute on an arbitrary cloud platform or container orchestrator without external host-level web server software.
2. **The Port Binding Standard:**
   The application must be completely self-contained, embedding its own lightweight HTTP listener runtime (e.g., Go `net/http`, Node.js `http`, Python Uvicorn, Java Spring Boot embedded Tomcat). The application binds directly to the port assigned by the `$PORT` environment variable, allowing the platform router to proxy traffic directly.
</details>

---

## 7. Further Reading & References

- [The Twelve-Factor App Official Manifesto](https://12factor.net/) — The original document authored by Adam Wiggins.
- [Beyond the Twelve-Factor App (O'Reilly)](https://www.oreilly.com/library/view/beyond-the-twelve-factor/9781492042631/) — Modern additions including API-First design and telemetry.
- [Kubernetes Documentation: Jobs](https://kubernetes.io/docs/concepts/workloads/controllers/job/) — Running one-off administrative and migration tasks.

---

> [!cheatsheet] The 12-Factor App — Master Cheat Sheet
> ### 1. Code, Config & Release (Factors I–V)
> - **I. Codebase:** 1 Git repo, many deploys. **II. Dependencies:** Lockfiles + containers (`go.mod`, `pyproject.toml`).
> - **III. Config:** Env vars/secrets, never in Git. **IV. Backing Services:** Attached via URL (`DATABASE_URL`, `REDIS_URL`).
> - **V. Build, Release, Run:** Immutable image + runtime config = release; never mutate live pods.
>
> ### 2. Execution & Scaling (Factors VI–IX)
> - **VI. Processes:** Stateless, share-nothing (sessions in Redis, files in S3).
> - **VII. Port Binding:** Self-contained HTTP server bound to `$PORT`.
> - **VIII. Concurrency:** Scale horizontally by adding processes. **IX. Disposability:** Fast startup + graceful `SIGTERM` drain.
>
> ### 3. Parity, Telemetry & Admin (Factors X–XII)
> - [ ] **X. Dev/Prod Parity:** Run identical Postgres/Redis versions locally via Docker Compose
> - [ ] **XI. Logs:** Stream structured JSON to `stdout`, never local log files
> - [ ] **XII. Admin Processes:** Run DB migrations as isolated one-off `Kubernetes Job`s, never inside app boot hooks

---

## Interview questions

> [!interview]
> **Why is running `alembic upgrade head` or `prisma migrate deploy` inside your application container's startup command dangerous in Kubernetes?**  
> It violates **Factor XII (Admin Processes)**. When Kubernetes scales or rolls out 20 replicas simultaneously, all 20 pods execute DDL (`ALTER TABLE`, `CREATE INDEX`) against the same database at once, causing lock contention, migration table deadlocks, and failed boots. Run migrations as a single isolated Kubernetes `Job` or Helm pre-deploy hook before rolling out app pods.

> [!interview]
> **A team uses SQLite locally for speed while running PostgreSQL 16 in production, and a query passes all local tests but crashes in prod. Which factor was violated?**  
> **Factor X (Dev/Prod Parity)**. SQLite and PostgreSQL differ in SQL dialect, type casting, JSON operators, and concurrency locking (table-level vs. MVCC row-level). Use Docker Compose or Testcontainers locally to run the exact same backing service engine and version as production.

> [!interview]
> **How do you verify in practice that a web service satisfies Factor VI (Stateless Processes)?**  
> Run two replicas (`:8081` and `:8082`) backed by a shared Redis/Postgres instance, `POST` session or cart state to `:8081`, and immediately `GET` it from `:8082` (or kill replica 1 mid-session). If `:8082` returns the exact state without sticky sessions, the process is truly stateless and share-nothing.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question 12-Factor App Quiz](/practice/quiz/backend-obs-the-12-factor-app/).

<details>
<summary><strong>1. Which factor mandates storing user sessions in Redis/DB rather than local container RAM?</strong></summary>

**Factor VI (Processes)**: Execute the app as one or more stateless, share-nothing processes.
</details>

<details>
<summary><strong>2. In Factor V (Build, Release, Run), what constitutes a "Release"?</strong></summary>

The immutable combination of a **Build** artifact (container image) and a specific environment's **Config**.
</details>

<details>
<summary><strong>3. Why does relying on a host-installed Apache or Tomcat daemon violate Factor VII (Port Binding)?</strong></summary>

A 12-Factor app must be completely self-contained, embedding its own HTTP server (e.g., Uvicorn, Go `net/http`, Node `http`) and binding directly to `$PORT`.
</details>

<details>
<summary><strong>4. Where should one-off database schema migrations run in Kubernetes according to Factor XII?</strong></summary>

In an isolated one-off **Kubernetes `Job`** (or pre-deploy hook), not inside the application pods' startup command.
</details>

<details>
<summary><strong>5. How does Factor IV (Backing Services) treat local PostgreSQL vs. managed AWS RDS?</strong></summary>

Both are treated identically as attached resources—swappable purely by changing the `DATABASE_URL` connection string without code changes.
</details>

<details>
<summary><strong>6. Which factor connects directly to Graceful Shutdown (`SIGTERM` draining) and fast startup?</strong></summary>

**Factor IX (Disposability)**: Maximize robustness with fast startup and graceful shutdown.
</details>

---

## Next

[Module 11: Capstone Project: Production-Ready Microservice](../11-capstone-project/README.md) — Synthesize all operational disciplines into an end-to-end, resilient, fully observable production microservice.
