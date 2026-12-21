# Module 03: Middleware Fundamentals

<!-- hero: hld -->
**Track 02: API Layer & Request Handling · Lesson 4 of 11** · Prerequisites: Validation & normalization (`00-02`), HTTP request/response lifecycle (`01-request-response-fundamentals`)

> [!sixty]
> 1. **Middleware forms an onion around your handlers.** Outermost middleware runs first on ingress (pre-request) and last on egress (post-response), wrapping `next()` in two distinct phases.
> 2. **Panic recovery must be the outermost layer.** If `RecoveryMiddleware` is registered inside `AuthMiddleware`, a nil-pointer panic in auth crashes the process (`CrashLoopBackOff`) with zero logs.
> 3. **Logging and Correlation IDs belong outside Auth.** Placing logging inside Auth means short-circuited `401` brute-force probes are never logged, blinding security monitoring.
> 4. **Restore `r.Body` if middleware reads it.** HTTP request bodies are one-time readable streams; reading them in audit/HMAC middleware without buffering and restoring causes `EOF` (`400`) in downstream JSON handlers.
> 5. **Pass per-request state and cancellation via Request Context.** Never use global variables for user identity; propagate `r.Context()` / `request.state` so concurrent requests stay isolated and DB queries abort on client disconnect.

## Roadmap

Duplicating auth checks, request IDs, timing metrics, and panic recovery across 50 route handlers guarantees security drift and blind outages.

After this lecture you will be able to:
- Trace the ingress and egress execution order of an onion-layered middleware pipeline.
- Order Panic Recovery, Correlation IDs, Structured Logging, CORS, Rate Limiting, and Auth without blind spots or crash loops.
- Safely inspect and restore one-time-readable `r.Body` streams in middleware.
- Pass per-request identity and client-disconnect cancellation signals via request context.

> [!key]
> Registration order defines your blast radius: keep Panic Recovery and Correlation/Logging outside Auth, never drain `r.Body` without restoring it, and scope all per-request state to the request context.

## Why This Matters

In production backends, applications do not merely route requests to database queries. Every request must pass through essential operational checkpoints:
* **Distributed Tracing & Correlation:** Injecting a unique `X-Request-ID` before any code executes so logs can be correlated across microservices.
* **Security & Auth Gates:** Rejecting unauthenticated or throttled requests before they consume database connection pool slots.
* **Crash & Panic Recovery:** Catching unhandled null-pointer panics or exceptions, preventing container crashes, and returning a clean RFC 9457 `500 Internal Server Error`.
* **Telemetry & Metrics:** Accurately measuring the true end-to-end latency of requests, including database and rendering time.

Copying these checks into 50 individual route handlers guarantees security drift and maintenance failures. **Middleware** provides a composable, centralized pipeline that wraps the entire request-response lifecycle.

> [!TIP]
> **The Golden Rule:** The middleware registration order defines the **Onion Layering**. Outermost middleware runs first on ingress and last on egress. Always place **Panic Recovery** and **Correlation IDs** as the outermost layers.

---

## The Mental Model: The Onion Architecture

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant MW as Middleware (1.Recovery -> 4.Auth)
    participant Handler as 5. Route Handler

    Note over Client,Handler: INGRESS (Inward)
    Client->>MW: Request
    MW->>MW: Recovery -> TraceID -> RateLimit -> Auth
    MW->>Handler: Verified Context (Runs Logic)
    Note over Client,Handler: EGRESS (Outward Reverse)
    Handler-->>MW: 200 OK Body
    MW-->>Client: Log Latency + X-Request-ID
```

> [!model]
> Think of middleware like **nesting Russian dolls (or an onion)**: a request enters from the outermost shell (Recovery → Request ID → Logging → Auth) toward the core handler, and the response travels back out in reverse order—unless an inner layer short-circuits early (e.g., `401 Unauthorized`).

> [!pitfall]
> **Registering Recovery or Logging inside Auth, or draining `r.Body`.** Putting Recovery after Auth lets auth panics crash the pod, putting Logging after Auth hides `401` attacks, and reading `r.Body` without `io.NopCloser(bytes.NewBuffer(bodyBytes))` starves downstream JSON decoders with `EOF`.

---

## 1. Quick Reference: Ingress vs. Egress Pipeline Stages

Every middleware wraps `next()` and executes in two distinct chronological phases:

```
                  ┌───────────────────────────────────────────────┐
  Request  ──────►│ 1. INGRESS: Pre-Request Phase                 │
                  │    - Generate Request ID                      │
                  │    - Check Rate Limits (Can Short-Circuit)    │
                  │    - Authenticate Token                       │
                  │                                               │
                  │       await next() / next.ServeHTTP()         │  ◄── THE BOUNDARY
                  │                                               │
  Response ◄──────│ 2. EGRESS: Post-Response Phase                │
                  │    - Catch Unhandled Exceptions               │
                  │    - Inject Security / Timing Headers         │
                  │    - Write Structured Audit Log               │
                  └───────────────────────────────────────────────┘
```

### The Standard Middleware Pipeline Order

| Execution Order | Middleware Layer | Ingress Action (Pre-Request) | Egress Action (Post-Response) |
| :---: | :--- | :--- | :--- |
| **1 (Outermost)** | **Panic / Crash Recovery** | Arm exception handler / `defer recover()` | Catch unhandled crashes; return clean 500 error. |
| **2** | **Correlation ID** | Extract or generate `X-Request-ID` | Attach `X-Request-ID` to response headers. |
| **3** | **Structured Logging** | Record start timestamp ($T_0$) | Log HTTP method, path, status, and duration ($T - T_0$). |
| **4** | **CORS & Security** | Handle `OPTIONS` preflight early | Attach `X-Content-Type-Options`, HSTS, CSP headers. |
| **5** | **Rate Limiting** | Check client IP/Token bucket in Redis | Add `X-RateLimit-Remaining` and `Retry-After`. |
| **6 (Innermost)** | **Authentication** | Validate JWT / Session; attach user context | Refresh sliding session cookies if required. |

---

## 2. Production War Story: The Silent Panic Swallowing Outage

```mermaid
sequenceDiagram
    actor Client
    participant Outer as Logging & Auth
    participant Inner as Recovery (Wrongly Inside)

    Client->>Outer: Malformed Auth Header
    Note over Outer: Auth dereferences nil pointer -> PANIC!
    Note over Inner: Recovery never reached!
    Note over Outer: Process crashes (CrashLoopBackOff)
    Outer-->>Client: 502 Bad Gateway (Zero logs!)
```

### The Incident
During a major marketing campaign, backend containers began crashing intermittently with zero application error logs. In Kubernetes, the pods showed `CrashLoopBackOff` with exit code 137 / 2. SREs were blind because the centralized logging dashboard showed no 500 errors or stack traces prior to container deaths.

### The Root Cause
The engineering team registered their middleware in the following incorrect order:
```go
// BROKEN ORDER:
router.Use(LoggingMiddleware)
router.Use(AuthMiddleware)     // <-- Bug occurred here
router.Use(RecoveryMiddleware) // <-- Placed INSIDE Auth!
```
When an unauthenticated request arrived with a malformed header, the authentication middleware crashed with an unhandled nil pointer exception. Because the **Panic Recovery middleware was placed *after* the Auth middleware**, the panic escaped unhandled, tearing down the operating system thread before the logging middleware could record the failure.

### The Fix
Always register Panic Recovery as the **very first (outermost)** middleware in the chain:
```go
// PRODUCTION CORRECT:
router.Use(RecoveryMiddleware) // 1. Catches panics from ALL deeper layers
router.Use(RequestIDMiddleware)
router.Use(LoggingMiddleware)
router.Use(AuthMiddleware)     // 4. Any panic here is safely caught by #1
```

---

## 3. Production War Story 2: The Consumed Body Stream Drain

```mermaid
sequenceDiagram
    actor Client
    participant Logger as Audit Logger
    participant Parser as JSON Handler

    Client->>Logger: POST /orders ({"item":"GPU"})
    Note over Logger: Reads r.Body -> hits EOF!
    Logger->>Parser: Forwards drained stream
    Note over Parser: Decode() reads EOF (empty)
    Parser-->>Client: 400 "Malformed JSON"
```

### The Root Cause & The Fix
* **The Problem:** In streaming runtimes (Go, Node.js streams), `r.Body` is a **one-time readable stream**. Once consumed by a logging or HMAC signature middleware, the stream is exhausted. When downstream route handlers attempt to parse the JSON body, they encounter an immediate `EOF` error.
* **The Fix:** If you must inspect the request body in middleware, you must read the bytes and **restore the stream** with a duplicate buffer before calling `next()`:
```go
bodyBytes, _ := io.ReadAll(r.Body)
r.Body.Close()
// Restore the stream so downstream handlers can read it:
r.Body = io.NopCloser(bytes.NewBuffer(bodyBytes))
```

---

## 4. Multi-Language Implementation: Production Middleware Pipelines

### Go (`net/http` Canonical Middleware Chain)
```go
package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/google/uuid"
)

type contextKey string
const RequestIDKey contextKey = "RequestID"

// 1. Outermost: Panic Recovery Middleware
func RecoveryMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				log.Printf("[PANIC RECOVERED] %v", err)
				w.Header().Set("Content-Type", "application/problem+json")
				w.WriteHeader(http.StatusInternalServerError)
				w.Write([]byte(`{"type":"internal_error","title":"Internal Server Error","status":500}`))
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// 2. Correlation ID & Timing Middleware
func TracingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()

		// Ingress: Extract or generate Request ID
		reqID := r.Header.Get("X-Request-ID")
		if reqID == "" {
			reqID = "req_" + uuid.New().String()[:8]
		}

		ctx := context.WithValue(r.Context(), RequestIDKey, reqID)
		w.Header().Set("X-Request-ID", reqID)

		// Pass inward
		next.ServeHTTP(w, r.WithContext(ctx))

		// Egress: Log execution duration
		duration := time.Since(start)
		log.Printf("[%s] %s %s - %v", reqID, r.Method, r.URL.Path, duration)
	})
}

func orderHandler(w http.ResponseWriter, r *http.Request) {
	reqID := r.Context().Value(RequestIDKey).(string)
	w.WriteHeader(http.StatusOK)
	fmt.Fprintf(w, `{"status":"processed","request_id":"%s"}`, reqID)
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/orders", orderHandler)

	// Chain middlewares: Outermost wraps inner layers
	pipeline := RecoveryMiddleware(TracingMiddleware(mux))

	fmt.Println("Server running on :8080")
	http.ListenAndServe(":8080", pipeline)
}
```

### Node.js / Express (Onion Execution Pipeline)
```typescript
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

const app = express();

// 1. Correlation ID & Ingress Timing
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = process.hrtime();
  const requestId = (req.headers['x-request-id'] as string) || `req_${crypto.randomUUID().slice(0, 8)}`;
  
  req.headers['x-request-id'] = requestId;
  res.setHeader('X-Request-ID', requestId);

  // Intercept response finish event (Egress phase)
  res.on('finish', () => {
    const [seconds, nanoseconds] = process.hrtime(start);
    const durationMs = (seconds * 1000 + nanoseconds / 1e6).toFixed(2);
    console.log(`[${requestId}] ${req.method} ${req.url} -> ${res.statusCode} (${durationMs}ms)`);
  });

  next();
});

// 2. Short-Circuiting Auth Gate
app.use('/api/protected', (req: Request, res: Response, next: NextFunction) => {
  const auth = req.headers['authorization'];
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({
      type: 'https://api.example.com/errors/unauthorized',
      title: 'Missing Authorization Token',
      status: 401,
    });
  }
  next();
});

app.get('/api/protected/profile', (req, res) => {
  res.json({ user: 'Ada Lovelace', status: 'authenticated' });
});

// 3. Outermost Error Catcher (Must have 4 arguments in Express)
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('[UNHANDLED ERROR]', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

app.listen(3000);
```

### Python (FastAPI with Starlette `BaseHTTPMiddleware`)
```python
from fastapi import FastAPI, Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
import time
import uuid
import logging

app = FastAPI()

class ObservabilityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # 1. Ingress Phase: Start Timer & Attach Request ID
        start_time = time.perf_counter()
        request_id = request.headers.get("x-request-id", f"req_{uuid.uuid4().hex[:8]}")
        
        # 2. Forward to remaining pipeline & handler
        try:
            response: Response = await call_next(request)
        except Exception as exc:
            logging.error(f"[{request_id}] Unhandled crash: {exc}")
            raise exc

        # 3. Egress Phase: Attach timing and correlation headers
        process_time = (time.perf_counter() - start_time) * 1000
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Process-Time-Ms"] = f"{process_time:.2f}"
        
        logging.info(f"[{request_id}] {request.method} {request.url.path} -> {response.status_code} ({process_time:.2f}ms)")
        return response

app.add_middleware(ObservabilityMiddleware)

@app.get("/items/{item_id}")
async def get_item(item_id: int):
    return {"item_id": item_id, "status": "active"}
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Observe Execution Order & Timing Headers
Run a request against an endpoint wrapped with timing middleware:

```bash
curl -s -i http://localhost:8000/items/42 | grep -iE "(x-request-id|x-process-time)"
```
**Look for:**
* `x-request-id: req_9a8f21b3`
* `x-process-time-ms: 1.45`

### Exercise 2: Witness Short-Circuiting in Action
Submit a request with missing credentials to a protected route:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/protected/profile
```
**Look for:** `401` returned immediately without the route handler logic ever running.

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: Logging Rejected Security Probes</strong></summary>

**Scenario:** An engineering team configures:
1. `Use(AuthMiddleware)`
2. `Use(LoggingMiddleware)`

A malicious botnet sends 100,000 requests searching for vulnerabilities without providing an authentication token. Why does the engineering team see 0 logs in Datadog?

**Answer:**
**Because Auth short-circuited before Logging was ever reached.**

When an incoming request failed the authentication check, `AuthMiddleware` immediately returned `401 Unauthorized` without calling `next()`. 

Because `LoggingMiddleware` was nested **inside** `AuthMiddleware`, it was never invoked. The team's observability system is completely blind to external attacks, brute-force attempts, and credential stuffing. 

**The Fix:** Always position Logging and Request ID generation **outside** of Authentication so that rejected requests are fully audited.
</details>

<details>
<summary><strong>Question 2: Passing Per-Request State Downstream</strong></summary>

**Scenario:** Authentication middleware parses a JWT and verifies that the user is `user_id = 9021`. How should this user identity be passed to downstream route handlers without using global variables?

**Answer:**
**Via Request Context (`r.Context()` in Go, `req.user` in Express, `request.state` in FastAPI).**

HTTP servers handle requests concurrently across thousands of threads or async coroutines. Using global or module-level variables creates critical race conditions where User A's thread overwrites User B's identity. 

Attaching the authenticated user entity directly to the scoped **request context** ensures the data is strictly bound to that specific request lifecycle and discarded when the response completes.
</details>

<details>
<summary><strong>Question 3: Client Disconnect & Context Cancellation</strong></summary>

**Scenario:** A client submits an expensive reporting query (`GET /reports/quarterly`), but closes their laptop lid after 200ms. 
If the middleware pipeline does not forward `request.context`, what happens on the backend?

**Answer:**
**The backend server and database continue executing the expensive 30-second query to completion, wasting CPU and database resources.**

Compliant HTTP servers cancel the `request.Context()` when the underlying TCP socket drops. Well-behaved middleware propagates this context down to database drivers (`db.QueryContext(ctx)`). 

When the client disconnects, the database driver intercepts the context cancellation, terminates the running SQL query immediately, and frees the connection pool slot.
</details>

---

> [!cheatsheet] Middleware Fundamentals — Master Cheat Sheet
> ### 1. Standard Onion Execution Order (Outer → Inner)
> 1. **Panic / Crash Recovery** (catches panics from all deeper layers → clean `500`)
> 2. **Correlation ID (`X-Request-ID`)** (extracts/generates trace ID on ingress, attaches to response)
> 3. **Structured Logging** (records `T0` on ingress, logs status & duration on egress—even for `401`s)
> 4. **CORS & Security Headers** (handles `OPTIONS` preflight, adds HSTS/CSP)
> 5. **Rate Limiting** (short-circuits with `429` before DB/auth work)
> 6. **Authentication** (validates JWT/session, attaches user to request context)
>
> ### 2. Stream & Concurrency Rules
> - **One-Time Body Stream:** If middleware reads `r.Body`, buffer and restore it (`io.NopCloser(bytes.NewBuffer(bodyBytes))`).
> - **Per-Request State:** Store user/trace data in `r.Context()`, `request.state`, or `req.user`—never globals.
> - **Context Cancellation:** Forward `ctx` to DB drivers (`db.QueryContext(ctx)`) to abort work on client disconnect.
>
> ### 3. Production Checklist
> - [ ] `RecoveryMiddleware` is registered as the #1 outermost wrapper
> - [ ] `RequestID` and `Logging` wrap `Auth` so `401`/`429` rejections are audited
> - [ ] Any body-inspecting middleware restores the stream before calling `next()`
> - [ ] Handlers propagate `request.Context()` to downstream DB/HTTP calls

---

## Interview questions

> [!interview]
> **Why must Panic Recovery and Logging middleware be registered *before* (outside) Authentication middleware?**  
> Because middleware executes in onion order. If `AuthMiddleware` sits outside `RecoveryMiddleware` and panics on a malformed `Authorization` header, the panic escapes unhandled and crashes the process (`CrashLoopBackOff`). Similarly, if `AuthMiddleware` sits outside `LoggingMiddleware`, `401` short-circuits never reach logging, leaving you blind to credential-stuffing attacks.

> [!interview]
> **A teammate adds an HMAC signature verification middleware, and suddenly every `POST` route handler fails with `400 Malformed JSON` / `EOF`. What happened?**  
> HTTP request bodies in Go/Node.js are one-time readable streams. The HMAC middleware read `r.Body` to compute the signature and left the stream at `EOF`, so the downstream JSON decoder read zero bytes. Fix it by buffering the bytes and restoring `r.Body = io.NopCloser(bytes.NewBuffer(bodyBytes))` before calling `next()`.

> [!interview]
> **Why should middleware never store the authenticated `user_id` in a module-level global variable, and how does context propagation also help when clients disconnect?**  
> Concurrent requests run across goroutines or async tasks, so a global variable causes race conditions where User A overwrites User B's identity. Storing identity on the request-scoped context (`r.Context()`, `request.state`) isolates each request, and propagating that context to database drivers (`db.QueryContext(ctx)`) automatically cancels expensive queries if the client drops the TCP connection.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Middleware Fundamentals Quiz](/practice/quiz/backend-api-middleware-fundamentals/).

<details>
<summary><strong>1. In an onion middleware pipeline `A(B(Handler))`, in what order do ingress and egress phases execute?</strong></summary>

Ingress runs `A -> B -> Handler`, and egress runs in reverse: `Handler -> B -> A`.
</details>

<details>
<summary><strong>2. Which middleware layer should always be registered outermost (#1)?</strong></summary>

Panic / Crash Recovery middleware, so it catches unhandled panics from every inner layer (including Auth and Logging) and returns a clean `500`.
</details>

<details>
<summary><strong>3. What happens when `AuthMiddleware` short-circuits a request by returning `401` without calling `next()`?</strong></summary>

Inner middleware and the route handler are skipped completely, while outer middleware's egress phase (such as Logging and `X-Request-ID` header injection) still runs.
</details>

<details>
<summary><strong>4. Why does reading `r.Body` in middleware break downstream JSON handlers unless restored?</strong></summary>

`r.Body` is a one-time readable stream; once read, it is at `EOF`. You must restore it with a new reader/buffer (e.g., `io.NopCloser(bytes.NewBuffer(bodyBytes))`).
</details>

<details>
<summary><strong>5. Where should authenticated user identity be stored during a request lifecycle?</strong></summary>

On the request-scoped context (`r.Context()` in Go, `request.state` in FastAPI, `req.user` / `res.locals` in Express), never in global variables.
</details>

<details>
<summary><strong>6. How does forwarding `request.Context()` to `db.QueryContext(ctx)` protect database capacity?</strong></summary>

If the client disconnects mid-request, the HTTP server cancels `ctx`, signaling the database driver to abort the in-flight query and release the connection pool slot.
</details>

---

## Next Step

Now that you have mastered middleware foundations and onion architecture, proceed to **[04-common-middleware-patterns](../04-common-middleware-patterns/README.md)** to build production-grade rate limiters, security headers, request ID injectors, and compression middleware.
