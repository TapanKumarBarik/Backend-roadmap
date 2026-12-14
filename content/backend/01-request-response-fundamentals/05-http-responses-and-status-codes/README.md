# Module 05: HTTP Responses and Status Codes

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 6 of 14** · Prerequisites: [Module 04: CORS and Preflight Requests](../04-cors-and-preflight-requests/README.md)

> [!sixty]
> 1. **Status codes are machine-readable control signals.** Proxies, CDNs, circuit breakers, and SDK retry loops branch directly on the 3-digit code (`304` hits cache, `429` backs off, `503` ejects unhealthy backends).
> 2. **Respect the `4xx` vs. `5xx` blame boundary.** `4xx` means the client sent invalid input or lacks permission—retrying unchanged will fail again; `5xx` means server or dependency distress—retrying with exponential backoff and jitter is appropriate.
> 3. **Never mask failures inside `200 OK`.** Returning `200 OK` with `{"error": ...}` blinds `5xx` alerts and keeps load balancers routing traffic into a failing service.
> 4. **Use `307`/`308` instead of `301`/`302` for API redirects.** `301` and `302` allow clients to downgrade `POST` to `GET` and drop bodies, and `301` is cached indefinitely by browsers.
> 5. **Standardize error bodies with RFC 9457 (`application/problem+json`).** Provide `type`, `title`, `status`, `detail`, and `instance` instead of ad-hoc `{ "err": "..." }` JSON shapes.

## Roadmap

Every proxy, SDK, and alerting rule in production depends on honest, unambiguous HTTP status codes and structured error payloads.

After this lecture you will be able to:
- Classify outcomes accurately across `1xx`–`5xx` and distinguish `401` vs. `403`, `400` vs. `422`, and `502` vs. `504`.
- Prevent silent outages caused by `200 OK` error payloads and broken circuit-breaker metrics.
- Choose `307` or `308` over `301`/`302` when redirecting non-idempotent API requests.
- Implement RFC 9457 (`application/problem+json`) error responses across Go, Node.js/Express, and Python/FastAPI.

> [!key]
> HTTP status codes form the control plane of the web: `4xx` stops futile client retries, `5xx` triggers backoff and load-balancer ejection, and RFC 9457 `application/problem+json` gives callers machine-readable diagnostics without ever lying with `200 OK`.

## Why This Matters

The HTTP status code is the server's three-digit executive summary of what happened on the wire. It is the primary signal consumed by every browser, API gateway, reverse proxy, CDN, SDK retry loop, and observability system (Datadog, Prometheus):
* **Automated Client Decisions:** A `304` tells a client to serve instantly from local disk cache, a `429` signals an exponential backoff loop, and a `503` commands a load balancer to eject the container from the pool.
* **The Blame Line ($4xx$ vs. $5xx$):** $4xx$ signifies a client-side mistake (invalid JSON, bad credentials)—retrying unchanged is futile. $5xx$ signifies server infrastructure distress—retrying with jitter is warranted.
* **Observability Integrity:** If your backend returns `200 OK` with `{"error": "database down"}`, every monitoring dashboard reports green while your users experience a 100% outage.

> [!NOTE]
> **The Golden Rule:** Never return `200 OK` for error states. Classify the outcome using standard HTTP status codes, and elaborate machine-readable error details using RFC 9457 (`application/problem+json`).

---

## The Mental Model: The Decision Flowchart

> [!model]
> Think of status codes as a **two-stage airport security checkpoint**: Phase 1 (`4xx`) rejects invalid boarding passes, missing IDs, or prohibited items at the gate before any flight work begins; Phase 2 (`2xx` / `5xx`) reports whether the flight itself succeeded or suffered a mechanical failure.

> [!pitfall]
> **Returning `200 OK` with an `errors` array or `success: false` in REST APIs.** Unlike GraphQL (which intentionally wraps partial field errors in `200 OK`), REST gateways, CDNs, and synthetic monitors treat `200` as healthy—causing CDNs to cache error responses and circuit breakers to stay closed during an outage.

#### Phase 1: Request Gatekeeping (4xx)

```mermaid
flowchart LR
    Start(["Request"]) --> Gate["Gatekeeper<br/>Checks"]
    Gate -->|Bad Syntax| C400["400 Bad Request"]
    Gate -->|No Auth / Perm| C401["401 / 403"]
    Gate -->|No Route / Verb| C404["404 / 405"]
    Gate -->|Invalid / Rate| C422["422 / 409 / 429"]
    Gate -->|Passed| Next(["To Phase 2"])

    classDef errClient fill:#fee2e2,stroke:#ef4444,stroke-width:2px;
    class C400,C401,C404,C422 errClient;
```

#### Phase 2: Handler Execution & Outcome (2xx / 5xx)

```mermaid
flowchart LR
    Exec{"Execute Logic"} -->|Panic / Bug| C500["500 Internal Error"]
    Exec -->|Bad Upstream| C502["502 Bad Gateway"]
    Exec -->|Timeout| C504["504 Gateway Timeout"]
    Exec -->|Created| C201["201 Created + Location"]
    Exec -->|Empty| C204["204 No Content"]
    Exec -->|Data| C200["200 OK"]

    classDef errServer fill:#fef3c7,stroke:#f59e0b,stroke-width:2px;
    classDef okSuccess fill:#dcfce7,stroke:#22c55e,stroke-width:2px;
    class C500,C502,C504 errServer;
    class C200,C201,C204 okSuccess;
```

---

## 1. Quick Reference: The 5 Status Code Classes

| Class | Category | Meaning & Retry Rule | Common Codes |
| :--- | :--- | :--- | :--- |
| **`1xx`** | Informational | Protocol handshakes & interim streaming states | `100 Continue`, `101 Switching Protocols` |
| **`2xx`** | Success | Action understood, accepted, and processed | `200 OK`, `201 Created`, `202 Accepted`, `204 No Content` |
| **`3xx`** | Redirection | Additional client action or cache check required | `301`, `302`, `304 Not Modified`, `307`, `308` |
| **`4xx`** | Client Error | Client sent invalid request; **do not retry unchanged** | `400`, `401`, `403`, `404`, `405`, `409`, `422`, `429` |
| **`5xx`** | Server Error | Server or dependency failed; **safe to retry with backoff** | `500`, `502 Bad Gateway`, `503`, `504 Gateway Timeout` |

### The Standard Error Payload: RFC 9457 (Problem Details)
Instead of inventing arbitrary error schemas like `{"err": "bad"}`, high-reliability APIs use the standardized RFC 9457 format (`Content-Type: application/problem+json`):

```json
{
  "type": "https://api.example.com/errors/invalid-order",
  "title": "Unprocessable Order Payload",
  "status": 422,
  "detail": "The 'items' list contains an item with negative quantity.",
  "instance": "/orders/req_9a8f23",
  "invalid_params": [
    {
      "name": "quantity",
      "reason": "Must be greater than 0, received -2"
    }
  ]
}
```

---

## 2. Production War Story: The 200 OK Error Outage

```mermaid
sequenceDiagram
    actor Client as Mobile Client
    participant Gateway as ALB / Envoy
    participant App as Payment Service

    Client->>Gateway: POST /v1/checkout ($120)
    Gateway->>App: Forward POST /v1/checkout
    Note over App: DB pool exhausted (Deadlock)!<br/>Catch-all traps error -> returns 200 OK
    App-->>Gateway: 200 OK {"success": false, "code": "DB_DOWN"}
    Gateway-->>Client: 200 OK {"success": false, "code": "DB_DOWN"}
    Note over Gateway: Breaker sees 200 OK as HEALTHY<br/>keeps routing traffic, 0% error alerts!
```

### The Incident
During a Black Friday promotion, an e-commerce checkout service experienced a Postgres database connection pool exhaustion. Instead of returning `500 Internal Server Error` or `503 Service Unavailable`, the application catch-all block returned:
```json
HTTP/1.1 200 OK
Content-Type: application/json

{"status": "failure", "message": "Database pool exhausted"}
```

### The Root Cause
1. **Circuit Breakers Failed to Open:** The Envoy proxy was configured to trip and shed load if the 5xx rate exceeded 5%. Because the server returned `200 OK`, Envoy believed the backend was 100% healthy and continued routing full traffic into the saturated database.
2. **Alerting Was Blind:** Automated PagerDuty alerts configured for `sum(rate(http_requests_total{status=~"5.."}[5m])) > 1%` showed a flatline of zero. The outage went undetected for 45 minutes until customers flooded customer support.

### The Fix
Never mask failures with `200 OK`. Allow exceptions to map directly to appropriate HTTP status codes (`500` or `503`):
```http
HTTP/1.1 503 Service Unavailable
Retry-After: 30
Content-Type: application/problem+json

{
  "type": "https://api.example.com/errors/service-unavailable",
  "title": "Database Capacity Exhausted",
  "status": 503,
  "detail": "Temporary pool saturation. Retry after 30 seconds."
}
```

---

## 3. Production War Story: The Permanent 301 Cache Trap

```mermaid
sequenceDiagram
    actor Browser as User Browser
    participant API as Legacy API
    participant NewAPI as New API

    Browser->>API: 1. POST /submit-order ({"item": "Book"})
    API-->>Browser: 301 Moved Permanently (Location: new-api.com)
    Note over Browser: Caches 301 permanently & converts POST -> GET
    Browser->>NewAPI: 2. GET /submit-order (Empty Body!)
    NewAPI-->>Browser: 405 Method Not Allowed
```

### The Root Cause & The Fix
* **The Problem:** `301 Moved Permanently` is cached indefinitely by browser engines (often persisting until the user manually clears browser data). Furthermore, RFC 7231 acknowledges that older HTTP/1.0 clients frequently converted `POST` into `GET` upon receiving a `301` or `302`.
* **The Modern Standard:** When redirecting API requests where the HTTP method and payload must be strictly preserved, always use:
  * **`307 Temporary Redirect`** (Method and body preserved; not cached indefinitely).
  * **`308 Permanent Redirect`** (Method and body preserved; permanent).

---

## 4. Multi-Language Implementation: Standardized RFC 9457 Errors

### Go (`net/http`)
Production Problem Details error responder:

```go
package main

import (
	"encoding/json"
	"net/http"
)

type ProblemDetail struct {
	Type     string            `json:"type"`
	Title    string            `json:"title"`
	Status   int               `json:"status"`
	Detail   string            `json:"detail"`
	Instance string            `json:"instance,omitempty"`
	Errors   map[string]string `json:"errors,omitempty"`
}

func WriteProblem(w http.ResponseWriter, r *http.Request, status int, title, detail string, errs map[string]string) {
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(ProblemDetail{
		Type:     "https://api.example.com/errors/" + http.StatusText(status),
		Title:    title,
		Status:   status,
		Detail:   detail,
		Instance: r.URL.Path,
		Errors:   errs,
	})
}

func checkoutHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		WriteProblem(w, r, http.StatusMethodNotAllowed, "Method Not Allowed", "Use POST to submit checkout", nil)
		return
	}

	auth := r.Header.Get("Authorization")
	if auth == "" {
		w.Header().Set("WWW-Authenticate", `Bearer realm="checkout"`)
		WriteProblem(w, r, http.StatusUnauthorized, "Authentication Required", "Valid Bearer token must be supplied", nil)
		return
	}

	// Example 422 Unprocessable Entity
	WriteProblem(w, r, http.StatusUnprocessableEntity, "Validation Error", "Item out of stock", map[string]string{
		"item_id": "SKU-9901 is out of inventory",
	})
}
```

### Node.js / Express
```typescript
import express, { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public title: string,
    public detail: string,
    public errors?: Record<string, string>
  ) {
    super(detail);
  }
}

const app = express();

// Global RFC 9457 Error Middleware
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  const isAppError = err instanceof AppError;
  const status = isAppError ? err.statusCode : 500;
  const title = isAppError ? err.title : 'Internal Server Error';
  const detail = isAppError ? err.detail : 'An unexpected infrastructure error occurred.';

  res.setHeader('Content-Type', 'application/problem+json');
  res.status(status).json({
    type: `https://api.example.com/errors/${status}`,
    title,
    status,
    detail,
    instance: req.originalUrl,
    ...(isAppError && err.errors ? { errors: err.errors } : {})
  });
});
```

### Python (FastAPI)
```python
from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field

app = FastAPI()

class OrderInput(BaseModel):
    sku: str = Field(min_length=3)
    quantity: int = Field(gt=0, description="Quantity must be at least 1")

# Standardized RFC 9457 Validation Error Handler
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = {
        ".".join(str(loc) for loc in err["loc"]): err["msg"]
        for err in exc.errors()
    }
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        media_type="application/problem+json",
        content={
            "type": "https://api.example.com/errors/validation",
            "title": "Request Validation Failed",
            "status": 422,
            "detail": "One or more input fields failed validation constraints.",
            "instance": request.url.path,
            "errors": errors
        }
    )
```

---

## Practice Labs & Active Recall

### Guided Lab 1: Inspecting Status Codes & Redirect Semantics

> [!exercise]
> **Goal:** Distinguish `307` method-preserving redirects from `301` and extract machine-readable status codes for health scripts.
>
> **Inputs:**
> ```bash
> curl -o /dev/null -s -w "%{http_code}\n" https://api.github.com/
> curl -s -i -X POST https://httpbin.org/status/307 -d '{"item":"book"}'
> ```
>
> **Expected Output:**
> - First command prints `200` on stdout with no body.
> - Second command prints `HTTP/2 307` (or `HTTP/1.1 307 TEMPORARY REDIRECT`) with a `Location` header, preserving the `POST` method if `-L` is passed.
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> 1. `-o /dev/null -s` discards the response body and progress meter while `-w "%{http_code}\n"` extracts only the status code for shell assertions.
> 2. Unlike `301`/`302`, a `307 Temporary Redirect` forbids the client from changing `POST` to `GET` when following the `Location` header. Adding `-L -v` to the second command confirms `POST` is re-sent to the target.
> </details>

### Guided Lab 2: Returning RFC 9457 `application/problem+json`

> [!exercise]
> **Goal:** Verify that a validation error returns `422` with `Content-Type: application/problem+json` and structured field diagnostics.
>
> **Inputs:** Send a syntactically valid JSON body with a semantically invalid negative quantity to the FastAPI handler from Section 4:
> ```bash
> curl -i -X POST http://127.0.0.1:8000/orders \
>   -H "Content-Type: application/json" \
>   -d '{"sku":"AB-12","quantity":-2}'
> ```
>
> **Expected Output:**
> ```http
> HTTP/1.1 422 Unprocessable Entity
> content-type: application/problem+json
>
> {"type":"https://api.example.com/errors/validation","title":"Request Validation Failed","status":422,"detail":"One or more input fields failed validation constraints.","instance":"/orders","errors":{"body.quantity":"Input should be greater than 0"}}
> ```
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> FastAPI parses the JSON cleanly (so it is not `400 Bad Request`), triggers `RequestValidationError` on `quantity > 0`, and emits `422` with `application/problem+json` so clients can bind `errors` directly to form fields.
> </details>

### Spot the Bug Challenge

> [!exercise]
> **Buggy Middleware:** A Node.js service wraps every database error in a catch block so the frontend "never sees an ugly HTTP error":
> ```typescript
> app.post('/v1/payments', async (req, res) => {
>   try {
>     const receipt = await chargeCard(req.body);
>     res.status(200).json({ ok: true, receipt });
>   } catch (err) {
>     res.status(200).json({ ok: false, error: 'DB_TIMEOUT' });
>   }
> });
> ```
> What breaks in production with this handler, and how do you fix it?
>
> <details>
> <summary><strong>Click to reveal the fix</strong></summary>
>
> **Bug:** Returning `200 OK` on `DB_TIMEOUT` blinds `5xx` Prometheus/Datadog alerts, prevents Envoy/ALB circuit breakers from tripping, and causes clients/CDNs to treat a failed payment as a successful HTTP response.
>
> **Fix:** Return `503 Service Unavailable` (with `Retry-After`) or `500 Internal Server Error` using `Content-Type: application/problem+json`:
> ```typescript
>   } catch (err) {
>     res.status(503)
>       .setHeader('Retry-After', '5')
>       .setHeader('Content-Type', 'application/problem+json')
>       .json({
>         type: 'https://api.example.com/errors/service-unavailable',
>         title: 'Payment Dependency Unavailable',
>         status: 503,
>         detail: 'Database timeout while recording payment. Safe to retry with backoff.'
>       });
>   }
> ```
> </details>

### What Breaks at 10x Scale? & Trace

At 10x traffic (e.g., 5,000 -> 50,000 RPS during a flash sale), improper status codes amplify failures into a **retry storm**:
1. **Naive `500` without `Retry-After` or backoff:** Mobile SDKs that retry `503`/`500` immediately in a tight loop multiply incoming RPS by 3x–5x against an already saturated database.
2. **Returning `429` without `Retry-After`:** Rate-limited clients hammer the gateway milliseconds later instead of sleeping for the quota window.
3. **Trace under load:** `Client -> ALB -> Envoy -> Payment Service (DB pool full)` -> Service returns `503` + `Retry-After: 5` -> Envoy increments `5xx` counter, trips circuit breaker at 5%, sheds excess traffic at the edge in <1 ms instead of queuing 30s timeouts (`504`).

### When to Use vs. When NOT to Use

| Status Code | Use When | Do NOT Use When |
| :--- | :--- | :--- |
| **`201 Created`** | A new resource was persisted (include `Location` header) | An async job was only queued (`202 Accepted`) or an update happened (`200`/`204`) |
| **`307` / `308`** | Redirecting `POST`/`PUT`/`DELETE` while preserving method & body | Redirecting a standard browser page navigation where `GET` conversion is fine (`301`/`302`) |
| **`401` vs. `403`** | `401`: missing/expired token; `403`: valid token, insufficient role | Using `401` for role failures (forces client logout loops) |
| **`422` vs. `400`** | `422`: valid JSON, failed domain/schema rules; `400`: malformed syntax/headers | Using `400` for every field error or `200 OK` for validation failures |
| **`502` vs. `504`** | `502`: upstream crashed/reset TCP; `504`: upstream timed out | Confusing slow DB queries (`504`) with OOM-killed containers (`502`) |

### Explain Out Loud in 60s

1. **Why is returning `200 OK` with `{"error": "..."}` an operational anti-pattern?**
<details>
<summary><strong>60-second answer</strong></summary>
Load balancers, circuit breakers, CDNs, and monitoring alerts read the 3-digit HTTP status code, not your JSON body. Returning `200 OK` for a database outage keeps `5xx` dashboards at 0%, prevents circuit breakers from shedding load, and may even cause caches to store error payloads.
</details>

2. **How do you decide between `400`, `401`, `403`, and `422`?**
<details>
<summary><strong>60-second answer</strong></summary>
`400` means the wire syntax is broken (invalid JSON or headers). `401` means the caller is unauthenticated (missing or expired credentials). `403` means the caller is authenticated but lacks permission. `422` means the JSON parsed cleanly, but semantic or business validation failed.
</details>

3. **What is the difference between `502 Bad Gateway` and `504 Gateway Timeout`?**
<details>
<summary><strong>60-second answer</strong></summary>
Both are proxy-level errors: `502` means the upstream backend closed the connection abruptly, crashed (e.g., OOM kill), or sent malformed HTTP bytes. `504` means the upstream accepted the connection but failed to send a response before the proxy's idle timeout expired.
</details>

---

## Interview questions

> [!interview]
> **An employee sends a valid, unexpired JWT to an admin endpoint they are not authorized to access. Do you return `401` or `403`?**  
> Return `403 Forbidden`. `401 Unauthorized` means unauthenticated (missing, invalid, or expired credentials) and triggers client re-login flows; `403` means identity is verified but permissions are insufficient.

> [!interview]
> **Your ALB logs show a sudden spike of `502` and `504` errors. How do you separate the root causes?**  
> `502 Bad Gateway` points to upstream process crashes (OOM, SIGSEGV, TCP RST) or malformed HTTP responses, whereas `504 Gateway Timeout` points to slow downstream dependencies (e.g., locked DB queries) exceeding the ALB idle timeout.

> [!interview]
> **Why should REST APIs use `307`/`308` instead of `301`/`302` when redirecting `POST` requests?**  
> `301` and `302` historically allow clients to rewrite `POST` to `GET` and drop the request body, and `301` is cached permanently by browsers. `307` (temporary) and `308` (permanent) strictly preserve the HTTP method and payload.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question HTTP Responses and Status Codes Quiz](/practice/quizzes/backend-rr-http-responses-and-status-codes/).

<details>
<summary><strong>1. Why should a backend never return `200 OK` with `{"success": false}` for a database failure?</strong></summary>

Because proxies, circuit breakers, and `5xx` alerting rules treat `200 OK` as healthy, hiding outages and preventing load shedding.
</details>

<details>
<summary><strong>2. Which status code should a `POST /orders` endpoint return when a resource is created?</strong></summary>

`201 Created`, ideally accompanied by a `Location` header pointing to the newly created resource URI.
</details>

<details>
<summary><strong>3. What is the difference between `400 Bad Request` and `422 Unprocessable Entity`?</strong></summary>

`400` indicates malformed syntax (e.g., broken JSON), whereas `422` indicates valid syntax that failed semantic/validation rules.
</details>

<details>
<summary><strong>4. Which redirect status code preserves both the `POST` method and body temporarily?</strong></summary>

`307 Temporary Redirect` (`308` does the same permanently).
</details>

<details>
<summary><strong>5. What `Content-Type` is standardized by RFC 9457 for machine-readable API errors?</strong></summary>

`application/problem+json`.
</details>

<details>
<summary><strong>6. Should an SDK automatically retry a `422` response? A `503` response?</strong></summary>

Do not retry `422` unchanged (client input is invalid); `503` is safe to retry with exponential backoff and jitter (honoring `Retry-After` if present).
</details>

---

> [!cheatsheet] HTTP Responses & Status Codes — Master Cheat Sheet
> ### 1. Status Code Classes
> - **1xx / 2xx:** Interim (`101`) and Success (`200`, `201 Created`, `202 Accepted`, `204 No Content`)
> - **3xx:** Redirects (`304 Not Modified`, `307` temp method-preserving, `308` perm method-preserving)
> - **4xx:** Client errors (`400` syntax, `401` unauthenticated, `403` forbidden, `404` missing, `422` validation, `429` rate limit)
> - **5xx:** Server errors (`500` crash, `502` bad upstream/RST, `503` overloaded + `Retry-After`, `504` upstream timeout)
>
> ### 2. RFC 9457 Problem Details (`application/problem+json`)
> - Include `type`, `title`, `status`, `detail`, `instance`, and optional field-level `errors`
>
> ### 3. Production Checklist
> - [ ] Never return `200 OK` for error states
> - [ ] Distinguish `401` (authN) from `403` (authZ) and `400` (syntax) from `422` (validation)
> - [ ] Use `307`/`308` instead of `301`/`302` for non-`GET` redirects
> - [ ] Emit `503` with `Retry-After` during dependency saturation so circuit breakers trip cleanly

---

## Next Step

Now that you have mastered HTTP status codes and error taxonomy, proceed to **[06-http-caching](../06-http-caching/README.md)** to master `Cache-Control`, `ETags`, `Last-Modified`, and 304 conditional validation.
