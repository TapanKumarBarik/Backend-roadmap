# Lesson 11: API Error Handling — 4xx vs 5xx, Problem Details & Retryable Errors

<!-- hero: hld -->
**Track 03: API Design · Lesson 11 of 23** · Prerequisites: [Lesson 10: API Request Validation](../10-api-request-validation/README.md), [Lesson 09: Idempotency Keys](../09-idempotency-keys/README.md).

> [!sixty]
> 1. **Use real HTTP status classes (`4xx` vs `5xx`)—never `200 OK` with `"error": true`.** Gateways, CDNs, and SLO alerts switch on HTTP status codes; hiding failures inside `200` makes outages invisible to monitoring.
> 2. **Return one uniform Problem Details (`application/problem+json`, RFC 9457) envelope everywhere.** Include `type`, `title`, `status`, `detail`, `instance`, plus a stable machine-readable `code`, `traceId`, and optional `errors[]`.
> 3. **Clients switch on `code`, never on human `detail` text.** Keeping `code` as a stable enum lets you reword or translate `detail` messages without breaking SDKs or mobile apps.
> 4. **Retry only transient errors (`502`, `503`, `504`, `429` after `Retry-After`) with exponential backoff + jitter.** Never retry `400`, `403`, `404`, `409`, or `422`, and never blindly retry `POST` without an `Idempotency-Key`.
> 5. **Sanitize public error bodies and correlate with `traceId`.** Log stack traces, SQL, and internal hostnames server-side under `traceId`, and return `404` instead of `403` when hiding whether a resource ID exists.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-011.pdf](/notes/system-design/SD-C-011.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

> [!NOTE]
> **The Golden Rule of API Errors:** Clients switch on a **stable `code`**, never on human `detail` text. Monitoring switches on the **HTTP status**. A `200` with `"error": true` is invisible to both—and is an outage you will not page on.

## Roadmap

Error responses are part of your public API contract—getting status codes, envelopes, or retry semantics wrong turns minor blips into cascading outages or silent failures.

After this lecture you will be able to:
- Choose accurate `4xx` and `5xx` HTTP status codes and avoid the `200 + error` anti-pattern.
- Design a single RFC 9457 (`application/problem+json`) error envelope with stable `code` enums, `traceId`, and per-field `errors[]`.
- Classify errors into retryable (`502`/`503`/`504`/`429`) vs. non-retryable (`400`/`403`/`404`/`409`/`422`) and size retry budgets with full jitter.
- Prevent information leaks (stack traces, SQL errors, resource existence via `404` vs `403`) while preserving fast debugging via `traceId`.

> [!key]
> Reliable API error handling pairs accurate `4xx`/`5xx` status codes with a consistent RFC 9457 Problem Details body (`code` + `traceId`), strict non-retryability for `4xx` client faults, and bounded jittered retries for transient `5xx`/`429` failures.

---

## 1. Core Definition & Taxonomic Comparison

Errors are part of the API contract. Every client needs three answers: **what kind** (status), **which error** (stable code), **what next** (fix, retry, or support).

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **4xx** | Client fault; same request won't help | `422` age = −5; `409` email taken |
| **5xx** | Server fault; may work later | `503` overload; `504` upstream timeout |
| **Problem Details** | RFC 9457 error envelope | `application/problem+json` + extensions |
| **Transient error** | Likely succeeds on retry | `502`/`503`/`504`, connection reset |

Anti-patterns: `200` hiding failure, `500` with stack traces, plain-text “Something went wrong.”

---

## 2. Component Breakdown, Anatomy & Observability Gap

> [!model]
> Think of **Problem Details** as a medical triage tag: the HTTP status (`4xx` vs `5xx`) tells the ambulance (proxies/monitoring) which lane to route to, `code` tells the SDK what treatment to apply, and `traceId` links the patient's wristband to the full hospital chart (server logs).

> [!pitfall]
> **Retrying `4xx` errors or retrying `5xx` without jitter.** Retrying a `422` or `409` wastes capacity on a request that will never succeed as-is, while immediate synchronized retries on `503` multiply peak traffic by `1 + r` (4× with 3 retries) and crush recovering backends.

| Code | Meaning | Typical cause |
| :--- | :--- | :--- |
| 400 | Bad Request | Invalid JSON / unparsable |
| 401 | Unauthorized | Missing/expired token |
| 403 | Forbidden | Authenticated but not allowed |
| 404 | Not Found | Wrong ID or hidden from caller |
| 409 | Conflict | Duplicate email, version mismatch |
| 422 | Unprocessable | Well-formed but invalid content |
| 429 | Too Many Requests | Rate limited; see `Retry-After` |
| 500 | Internal Server Error | Bug / unhandled exception |
| 502 | Bad Gateway | Upstream bad answer |
| 503 | Service Unavailable | Overload / no healthy backends |
| 504 | Gateway Timeout | Upstream too slow |

```mermaid
flowchart TD
    C[Client shows traceId] --> H[Central handler]
    H --> L[Server logs stack/SQL/host]
    H --> R[problem+json code+traceId]
```

> [!WARNING]
> **The Observability Gap:** Status codes are counted at the **edge**; stack traces live in **server logs**; the client only sees `traceId`. If the handler does not propagate the same ID into logs and the Problem Details body, support cannot join “user report” to “root cause span.”

---

## 3. Mathematical Model & Retry Amplification

Blind retries turn a blip into an outage. With $r$ retries and no jitter, synchronized clients produce:

$$
\lambda_{\text{effective}} \approx \lambda \times (1 + r)
$$

During a 30% `503` event, if every SDK retries 3 times immediately:

$$
\lambda_{\text{peak}} \approx \lambda \times 4
$$

**Backoff with jitter:** wait $U(0, b \cdot 2^{k})$ after attempt $k$, cap attempts (e.g. 3).

| Attempt | Base delay | With full jitter example |
| :--- | :--- | :--- |
| 1 | 200 ms | $U(0,200)$ |
| 2 | 400 ms | $U(0,400)$ |
| 3 | 800 ms | $U(0,800)$ |

**Headroom rule:** Retry budget × error rate must stay under remaining capacity, or retries starve healthy traffic.

---

## 4. Metrics, Percentiles & Distributions

| Metric | Meaning |
| :--- | :--- |
| Error rate by status class | 4xx vs 5xx split |
| `code` cardinality | Stable enum health |
| Retry success after `503` | Transient vs persistent |
| Time-to-find by `traceId` | Support SLO |

Never average “success=true in body” into availability—HTTP status is the contract monitors use.

---

## 5. Compounding Effects at Scale

$$
P(\text{user sees error}) = 1 - \prod_{i=1}^{N}(1 - e_i)
$$

With $N=20$ dependencies each at $0.5\%$ failure:

$$
1 - 0.995^{20} \approx 9.5\%
$$

Central Problem Details + consistent retry policy matter more as fan-out grows.

| $N$ deps @ 0.5% fail | User-visible failure chance |
| :--- | :--- |
| 1 | 0.5% |
| 5 | 2.5% |
| 20 | ~9.5% |
| 50 | ~22% |

---

## 6. Numbers Every Backend Engineer Must Know

| Item | Value |
| :--- | :--- |
| Problem Details CT | `application/problem+json` |
| RFC | 9457 (replaces 7807) |
| Typical retry cap | 3 attempts |
| `Retry-After` | seconds (or HTTP date) |
| Trace ID in body | required for support |

---

## 7. Protocol & Network Deep Dive

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json

{
  "type": "https://api.x.com/errors/conflict",
  "title": "Email already registered",
  "status": 409,
  "detail": "Try logging in instead.",
  "instance": "/v1/signups",
  "code": "email_already_registered",
  "traceId": "4bf92f35"
}
```

**Retry matrix:**

| Retry with backoff | Conditional retry | Do not retry unchanged |
| :--- | :--- | :--- |
| 502, 503, 504, timeout, reset | 429 after `Retry-After`; 500 if idempotent / has idempotency key | 400, 403, 404, 409, 422 (401: refresh token once) |

```mermaid
sequenceDiagram
    participant SDK
    participant API
    SDK->>API: POST /payments
    API-->>SDK: 500 (ambiguous)
    Note over SDK: Only retry if Idempotency-Key present
    SDK->>API: POST same key
    API-->>SDK: replay stored 201
```

---

## 8. Hierarchical Budgets & Capacity Sizing

| Layer | Error budget action |
| :--- | :--- |
| Gateway | Map upstream failures → 502/503/504; attach `traceId` |
| Service | Domain → 4xx Problem Details; bugs → 500 + log |
| SDK | Retry only transient; honor `Retry-After` |
| Support | Resolve via `traceId` < 60 s |

---

## 9. Top Engineering Mitigation Techniques

1. One **central exception → Problem Details** mapper.
2. Stable **`code`** + optional `errors[]` field list.
3. **Retry policy** table in the SDK.
4. **Existence leak** discipline: prefer `404` over `403` for cross-tenant IDs.
5. Log internals server-side only; return `traceId`.

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Impact:** Checkout “0% errors” on the dashboard during a total payment outage—handlers returned `200 { "success": false }`. Detection delayed 40 minutes (revenue chart, not alerts).

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant Monitor
    Client->>API: POST /checkout
    API-->>Client: 200 {"success":false,"msg":"db down"}
    Monitor->>Monitor: error_rate by status = 0%
    Note over Monitor: No page — silent SEV-1
```

**Fix:** Map failures to real 5xx/4xx; alert on `success=false` debt until removed; SDK switches on `code`.

---

## 11. Multi-Language Production Code

````carousel
```go
package errors

import (
	"encoding/json"
	"net/http"
)

type Problem struct {
	Type     string `json:"type"`
	Title    string `json:"title"`
	Status   int    `json:"status"`
	Detail   string `json:"detail,omitempty"`
	Instance string `json:"instance,omitempty"`
	Code     string `json:"code"`
	TraceID  string `json:"traceId"`
}

func WriteProblem(w http.ResponseWriter, p Problem) {
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(p.Status)
	_ = json.NewEncoder(w).Encode(p)
}
```
<!-- slide -->
```typescript
export type Problem = {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  code: string;
  traceId: string;
  errors?: { field: string; code: string }[];
};

export function sendProblem(res: import("express").Response, p: Problem) {
  res.status(p.status).type("application/problem+json").json(p);
}

export function shouldRetry(status: number, idempotent: boolean): boolean {
  if ([502, 503, 504].includes(status)) return true;
  if (status === 500) return idempotent;
  return false;
}
```
<!-- slide -->
```python
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI()

class EmailTaken(Exception):
    pass

@app.exception_handler(EmailTaken)
async def email_taken_handler(request: Request, exc: EmailTaken):
    trace = request.headers.get("x-request-id", "unknown")
    return JSONResponse(
        status_code=409,
        media_type="application/problem+json",
        content={
            "type": "https://api.x.com/errors/conflict",
            "title": "Email already registered",
            "status": 409,
            "detail": "Try logging in instead.",
            "instance": str(request.url.path),
            "code": "email_already_registered",
            "traceId": trace,
        },
    )
```
<!-- slide -->
```csharp
using Microsoft.AspNetCore.Mvc;

public sealed class ProblemDetailsExceptionFilter : IExceptionFilter
{
    public void OnException(ExceptionContext context)
    {
        var traceId = context.HttpContext.TraceIdentifier;
        var problem = new ProblemDetails
        {
            Type = "https://api.x.com/errors/internal",
            Title = "Internal Server Error",
            Status = StatusCodes.Status500InternalServerError,
            Detail = "Unexpected failure. Provide the trace id to support.",
            Instance = context.HttpContext.Request.Path,
        };
        problem.Extensions["code"] = "internal_error";
        problem.Extensions["traceId"] = traceId;
        context.Result = new ObjectResult(problem)
        {
            StatusCode = problem.Status,
            ContentTypes = { "application/problem+json" },
        };
        context.ExceptionHandled = true;
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
curl -sS -D - http://localhost:8000/v1/signups -H "Content-Type: application/json" \
  -d '{"email":"taken@x.com","password":"long-enough-pass"}' | head

# Retry-After awareness
curl -sS -D - -o /dev/null http://localhost:8000/v1/burst | tr -d '\r' | grep -i retry
```

---

## 13. Common Mistakes to Avoid

- `200` with `"success": false`.
- Clients parsing `detail` text instead of `code`.
- Returning `500` for bad input.
- Retrying every error, including `400`/`403`, or non-idempotent `POST` after `500`.
- Stack traces / SQL / hostnames in bodies.
- `403` for other tenants' IDs (existence leak).

---

## 14. Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **4xx** | Client error: fix the request |
| **5xx** | Server error: may work later |
| **Problem Details** | RFC 9457 error format |
| **Error code** | Stable machine-readable string |
| **Trace ID** | Links response to log line |
| **Transient error** | May succeed on retry |
| **Retry-After** | Wait before retrying |
| **Existence leak** | `403` reveals a hidden resource |

---

## Interview questions

> [!interview]
> **Why is returning `200 OK` with `{"error": true, "message": "Invalid token"}` an anti-pattern?**  
> HTTP caches, load balancers, API gateways, and availability SLO monitors inspect the HTTP status code. A `200` status makes failures look like healthy `2xx` traffic in dashboards, can cause CDNs/proxies to cache error responses, and forces every client to parse custom body flags.

> [!interview]
> **What is RFC 9457 Problem Details (`application/problem+json`), and why add `code` and `traceId`?**  
> RFC 9457 standardizes error payloads with `type`, `title`, `status`, `detail`, and `instance` so every endpoint shares one error parser. Adding a stable machine-readable `code` enum lets clients branch reliably without parsing English `detail` text, and `traceId` lets support join user bug reports to server-side logs and traces.

> [!interview]
> **When should an API return `404 Not Found` instead of `403 Forbidden` for an unauthorized resource ID?**  
> When disclosing that a resource ID exists would leak private information to an unauthorized caller (e.g., `GET /invoices/9999` belonging to another tenant). Returning `404` hides existence while still blocking access.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question API Error Handling Quiz](/practice/quizzes/api-design-error-handling/).

<details>
<summary><strong>1. Which HTTP status codes are safe to retry with exponential backoff + jitter?</strong></summary>

Transient server/network failures (`502`, `503`, `504`, connection resets) and `429 Too Many Requests` (honoring `Retry-After`). Only retry `500` on `POST` if an `Idempotency-Key` is attached.
</details>

<details>
<summary><strong>2. What happens during a 30% `503` incident if every SDK retries 3 times immediately with no backoff or jitter?</strong></summary>

Effective request rate jumps up to `4×` (`1 + 3` attempts per call), turning a recoverable blip into a self-inflicted traffic storm.
</details>

<details>
<summary><strong>3. Why should clients never parse the human-readable `detail` field to decide error handling?</strong></summary>

`detail` text is meant for humans and may be reworded, localized, or formatted differently; clients should branch on the stable `code` enum instead.
</details>

<details>
<summary><strong>4. What media type does RFC 9457 Problem Details use?</strong></summary>

`application/problem+json`.
</details>

<details>
<summary><strong>5. Why must stack traces, SQL queries, and internal hostnames never appear in `500` response bodies?</strong></summary>

Exposing internals leaks schema, library versions, and infrastructure topology to attackers; log them server-side and return only a generic message plus `traceId`.
</details>

<details>
<summary><strong>6. What is the difference between `401 Unauthorized` and `403 Forbidden`?</strong></summary>

`401` means the caller is unauthenticated (missing, invalid, or expired credentials); `403` means the caller is authenticated, but lacks permission for that action.
</details>

---

## 15. Complete 12 System Design Interview Q&As

<details>
<summary><strong>Q1. Difference between 4xx and 5xx? [BASIC]</strong></summary>

`4xx`: client sent something wrong; resending unchanged won't help. `5xx`: server failed; it may work later.

</details>

<details>
<summary><strong>Q2. What should an error response contain? [BASIC]</strong></summary>

Right status + Problem Details: `type`, `title`, `status`, `detail`, `instance`, plus extensions like stable `code`, field errors, and `traceId`. No stack traces.

</details>

<details>
<summary><strong>Q3. What is application/problem+json? [BASIC]</strong></summary>

The media type for RFC 9457 Problem Details—the standard error envelope for HTTP APIs.

</details>

<details>
<summary><strong>Q4. Why never return 200 with an error flag? [BASIC]</strong></summary>

Monitors, caches, CDNs, and retry logic key off status codes. A `200` error looks healthy and may be cached.

</details>

<details>
<summary><strong>Q5. Client gets 500 on payment POST. Retry? [SCENARIO]</strong></summary>

Only if idempotent or protected by `Idempotency-Key`. Blind retry risks double charge.

</details>

<details>
<summary><strong>Q6. SDK automatic retries—which errors and how? [SCENARIO]</strong></summary>

`502`/`503`/`504`, timeouts, resets with exponential backoff + jitter (e.g. 3 tries). `429` only after `Retry-After`. `500` only if idempotent. Never `400`/`403`/`404`/`422`.

</details>

<details>
<summary><strong>Q7. Is rewording an error message a breaking change? [SCENARIO]</strong></summary>

Not if clients switch on stable `code`. Renaming `code` is breaking.

</details>

<details>
<summary><strong>Q8. Design errors for a multi-field signup form. [SCENARIO]</strong></summary>

One `422` with `errors: [{field, code}, …]` so the user fixes everything in one round trip.

</details>

<details>
<summary><strong>Q9. Another tenant's invoice: 403 or 404? [TRICKY]</strong></summary>

Usually `404`—`403` confirms existence. Use `403` when the caller may know it exists but lacks this action.

</details>

<details>
<summary><strong>Q10. 400 or 422 for validation failure? [TRICKY]</strong></summary>

`400` for unparsable; `422` for well-formed content failing rules. Many APIs use `400` for both—be consistent and return field codes.

</details>

<details>
<summary><strong>Q11. Should 500 always be retried with backoff? [TRICKY]</strong></summary>

No. `500` is ambiguous for mutations. Retry only with idempotency; otherwise fail and surface the `traceId`.

</details>

<details>
<summary><strong>Q12. How do existence leaks interact with login errors? [TRICKY]</strong></summary>

Return the same message for unknown email vs wrong password (“wrong email or password”) to avoid account enumeration—same idea as `404` vs `403` on resources.

</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] API Error Handling — Master Cheat Sheet
> ### 1. Status Code Classes
> - **`4xx` (Client Fault):** `400` bad JSON, `401` unauthenticated, `403` forbidden, `404` not found/hidden, `409` state conflict, `422` schema error, `429` rate limited (`Retry-After`).
> - **`5xx` (Server Fault):** `500` bug, `502` bad upstream, `503` overload, `504` gateway timeout.
> - **Never:** `200 OK` with `"error": true`.
>
> ### 2. Problem Details Envelope (`application/problem+json`)
> - **RFC 9457 fields:** `type`, `title`, `status`, `detail`, `instance`
> - **Extensions:** Stable `code` enum (clients switch on this), `traceId` (correlates to server logs), `errors[]` (per-field details).
>
> ### 3. Retry Policy & Backoff
> - **Retry:** `502`, `503`, `504`, timeouts/resets (exponential backoff + full jitter $U(0, b \cdot 2^k)$, max ~3 attempts), `429` after `Retry-After`.
> - **Do Not Retry:** `400`, `403`, `404`, `409`, `422` (or `POST` without `Idempotency-Key`).
>
> ### 4. Error Handling Checklist
> - [ ] Return `application/problem+json` consistently across all endpoints
> - [ ] Propagate `traceId` into both server logs and the error response body
> - [ ] Strip stack traces, SQL, and internal hosts from public `5xx` responses
> - [ ] Return `404` instead of `403` when hiding resource existence across tenants

---

## Free PDF notes

[SD-C-011.pdf](/notes/system-design/SD-C-011.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

---

## Sources

- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110)

---

## Next

Next: [Lesson 12: Rate Limiting Algorithms](../12-rate-limiting-algorithms/README.md). Track: [API Design overview](../README.md).
