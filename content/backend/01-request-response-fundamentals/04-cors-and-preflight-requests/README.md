# Module 04: CORS and Preflight Requests

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 5 of 14** · Prerequisites: HTTP headers and methods ([Module 02](../02-http-headers-deep-dive/README.md), [Module 03](../03-http-methods-and-semantics/README.md))

> [!sixty]
> 1. **CORS is a browser sandbox rule, not a server firewall.** Browsers enforce the Same-Origin Policy to protect user sessions; `curl`, Postman, and native mobile apps ignore CORS completely.
> 2. **An Origin is strictly `(scheme, host, port)`.** Changing *any* of the three (`http` vs `https`, `app.` vs `api.`, `:3000` vs `:8080`) makes a request cross-origin.
> 3. **Non-simple requests trigger an `OPTIONS` preflight.** Sending `Content-Type: application/json`, `PUT`/`DELETE`, or custom headers like `Authorization` or `X-Correlation-ID` forces a preflight check before the real request.
> 4. **Never combine `Access-Control-Allow-Origin: *` with `Allow-Credentials: true`, and never blindly reflect `Origin`.** Both expose authenticated user data to any malicious website—always match `Origin` against an explicit allowlist and return `Vary: Origin`.
> 5. **Set `Access-Control-Max-Age` to avoid 2x latency.** Without `Max-Age` (e.g., `86400`), browsers repeat the `OPTIONS` preflight round trip before every single API call.

> [!NOTE]
> **The Golden Rule:** Never configure `Access-Control-Allow-Origin: *` alongside `Access-Control-Allow-Credentials: true`. Always validate the inbound `Origin` header against an explicit, trusted domain allowlist.

## Roadmap

CORS errors are among the most frequently misdiagnosed bugs in full-stack development—usually fixed dangerously by reflecting arbitrary origins or blaming the backend for a browser policy.

After this lecture you will be able to:
- Determine whether two URLs are same-origin or cross-origin using `(scheme, host, port)`.
- Distinguish simple requests from preflighted `OPTIONS` exchanges (`Access-Control-Request-Method` / `-Headers`).
- Configure credentialed CORS safely with an explicit origin allowlist, `Vary: Origin`, and `Access-Control-Max-Age`.
- Expose custom response headers to browser JavaScript with `Access-Control-Expose-Headers`.

> [!key]
> CORS does **not** stop non-browser attackers from hitting your API—it tells **browsers** which third-party frontend origins are allowed to read your API's responses with a user's session.

---

## Why This Matters

CORS (Cross-Origin Resource Sharing) is the single most misunderstood topic in backend engineering. Almost every engineer has encountered the dreaded browser error:
```text
Access to fetch at 'https://api.company.com' from origin 'https://app.company.com' 
has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present.
```

The fundamental mental unlock: **CORS is enforced by the browser, not your server, and it protects the *user*, not your backend.**
* **CORS protects user sessions:** Without CORS and the Same-Origin Policy (SOP), any malicious website you visit could silently run background JavaScript to fetch private bank statements or read internal company dashboards using your active browser cookies.
* **Non-browser clients are immune:** `curl`, Postman, Python scripts, and backend microservices do not enforce CORS. If an endpoint works in `curl` but breaks in a React frontend, the API is healthy—you simply haven't granted the browser permission to share the response.
* **Preflight latency overhead:** For complex requests (JSON, PUT/DELETE, Bearer tokens), browsers transmit an automatic preliminary `OPTIONS` request before the real payload. Misconfiguring preflight caching doubles the latency of every API call.

---

## The Mental Model: Simple vs. Preflighted Requests

<!-- play: http-cors-preflight -->

> [!model]
> Think of CORS like a **building security desk checking a visitor badge**: the browser (`https://app.company.com`) asks the API's front desk (`OPTIONS`) whether `POST` with `Authorization` is permitted for that visitor. Once approved (`204 No Content`), the browser caches the pass (`Access-Control-Max-Age`) and walks straight in on subsequent trips.

> [!pitfall]
> **Blindly echoing `Origin` into `Access-Control-Allow-Origin` or omitting `Vary: Origin`.** Reflecting `$http_origin` with `Allow-Credentials: true` lets *any* malicious website read authenticated user data, while omitting `Vary: Origin` lets a CDN cache `ACAO: https://app-a.com` and serve it to `https://app-b.com`, breaking their CORS check.

#### Scenario A: Simple Request

```mermaid
sequenceDiagram
    autonumber
    participant Browser as Browser (app.com)
    participant Gateway as API (api.com)

    Browser->>Gateway: GET /public-feed (Origin: app.com)
    Gateway-->>Browser: 200 OK (ACAO: https://app.com)
    Note over Browser: Origin matches -> JS reads payload
```

#### Scenario B: Preflighted Request

```mermaid
sequenceDiagram
    autonumber
    participant Browser as Browser (app.com)
    participant Gateway as API (api.com)

    Browser->>Gateway: OPTIONS /orders (Req-Method: POST, Auth)
    Gateway-->>Browser: 204 No Content (Allow-Origin/Methods/Headers)
    Note over Browser: Preflight approved -> send real request
    Browser->>Gateway: POST /orders (Bearer ..., JSON)
    Gateway-->>Browser: 201 Created (ACAO: https://app.com)
```

---

## 1. Quick Reference: Origin Anatomy & The CORS Header Family

An **Origin** consists strictly of the three-tuple: **Scheme + Hostname + Port**:

```mermaid
flowchart LR
    Origin["Origin Tuple"] --> Scheme["Scheme: https://"]
    Origin --> Host["Hostname: api.example.com"]
    Origin --> Port["Port: :443"]
```

| Source Page Origin | Target Request URI | Cross-Origin? | Reason |
| :--- | :--- | :---: | :--- |
| `https://example.com` | `https://example.com/api` | **No** | Identical scheme, host, and port (Same-Origin). |
| `https://app.example.com` | `https://api.example.com` | **YES** | Host differs (`app` vs `api`). |
| `http://example.com` | `https://example.com` | **YES** | Scheme differs (`http` vs `https`). |
| `http://localhost:3000` | `http://localhost:8080` | **YES** | Port differs (`3000` vs `8080`). |

### The CORS Header Reference

| Header | Direction | Category | Role |
| :--- | :--- | :--- | :--- |
| **`Origin`** | Request | Standard | Injected automatically by the browser with the calling page's origin. |
| **`Access-Control-Request-Method`** | Request | Preflight | Informs the server which HTTP verb the real request will use. |
| **`Access-Control-Request-Headers`** | Request | Preflight | Informs the server which custom headers the real request will send. |
| **`Access-Control-Allow-Origin`** | Response | Core | Specifies which origins are permitted to read the response (`https://app.com` or `*`). |
| **`Access-Control-Allow-Methods`** | Response | Preflight | Comma-delimited list of permitted HTTP methods (`GET, POST, PUT, DELETE`). |
| **`Access-Control-Allow-Headers`** | Response | Preflight | Comma-delimited list of permitted request headers (`Content-Type, Authorization`). |
| **`Access-Control-Allow-Credentials`** | Response | Security | When `true`, permits browsers to send cookies and HTTP auth cross-origin. |
| **`Access-Control-Max-Age`** | Response | Performance | Number of seconds the browser may cache the preflight response (e.g. `86400`). |
| **`Access-Control-Expose-Headers`** | Response | Visibility | Whitelist of response headers that browser JavaScript is allowed to read. |

---

## 2. Production War Story: The Wildcard Credential Reflection Hole

```mermaid
sequenceDiagram
    autonumber
    actor Victim as Admin (on evil-site.com)
    participant Gateway as Internal API
    participant DB as Customer DB

    Victim->>Gateway: fetch('/customer-data', credentials:'include')
    Gateway->>DB: Query customer records
    DB-->>Gateway: Sensitive rows
    Note over Gateway: Blindly reflects Origin: evil-site.com!
    Gateway-->>Victim: ACAO: evil-site.com + Allow-Credentials: true
    Note over Victim: evil-site.com JS steals customer DB!
```

### The Incident
A SaaS company deployed an internal administrative API to manage enterprise customer accounts. A developer encountered a CORS error during staging and fixed it by configuring the reverse proxy to dynamically echo the inbound `Origin` header into `Access-Control-Allow-Origin`:
```nginx
# VULNERABLE NGINX CONFIGURATION:
add_header 'Access-Control-Allow-Origin' "$http_origin";
add_header 'Access-Control-Allow-Credentials' 'true';
```

### The Root Cause
Because browsers forbid `Access-Control-Allow-Origin: *` when credentials (cookies) are enabled, the developer thought "reflecting" the incoming origin was a clever workaround. When an employee visited an untrusted forum containing a malicious script, the script issued cross-origin requests to the internal corporate API. The proxy blindly reflected `evil-site.com` as an authorized origin and enabled credentials, allowing the attacker's script to read confidential customer data.

### The Fix
Validate the `Origin` header against an explicit, immutable allowlist before setting the header:
```nginx
# SECURE CONFIGURATION:
map $http_origin $cors_origin {
    default "";
    "https://admin.company.com" "$http_origin";
    "https://app.company.com"   "$http_origin";
}
add_header 'Access-Control-Allow-Origin' $cors_origin always;
```

---

## 3. Production War Story 2: The Double Latency Penalty

```mermaid
sequenceDiagram
    actor Mobile as Web App
    participant Edge as API Gateway (No Max-Age)

    Note over Mobile,Edge: Every API call suffers 2x Network Round-Trips!
    Mobile->>Edge: 1. OPTIONS /v1/telemetry (Round trip: 60ms)
    Edge-->>Mobile: 2. 200 OK (Missing Access-Control-Max-Age)
    Mobile->>Edge: 3. POST /v1/telemetry (Round trip: 60ms)
    Edge-->>Mobile: 4. 201 Created
    Note over Mobile: Total Latency: 120ms per tracking event!
```

### The Incident
An e-commerce single-page app reported that customer checkout buttons felt sluggish on mobile connections. Network traces revealed that every single `POST /cart/add` took **320ms**, even though backend database execution was only **15ms**.

### The Root Cause
The frontend sent `Content-Type: application/json` and an `Authorization` header, triggering a CORS preflight on every interaction. The backend API omitted the `Access-Control-Max-Age` header. As a result, the browser discarded the preflight permission immediately, forcing a separate `OPTIONS` handshake before **every single API call**.

### The Fix
Set `Access-Control-Max-Age: 86400` (24 hours). The browser executes the preflight handshake once, caches the grant, and makes all subsequent requests in a single round-trip.

---

## 4. Multi-Language Implementation: Production CORS Configs

### Go (`net/http`)
Production CORS middleware with explicit origin checking, preflight caching, and 204 No Content response:

```go
package main

import (
	"net/http"
	"strings"
)

var allowedOrigins = map[string]bool{
	"https://app.example.com":   true,
	"https://admin.example.com": true,
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")

		// 1. Verify Origin against allowlist
		if allowedOrigins[origin] {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Vary", "Origin") // Critical for downstream caching
		}

		// 2. Intercept and Handle Preflight (OPTIONS)
		if r.Method == http.MethodOptions {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With")
			w.Header().Set("Access-Control-Max-Age", "86400") // Cache preflight for 24 hours
			w.WriteHeader(http.StatusNoContent)               // Return 204 No Content
			return
		}

		next.ServeHTTP(w, r)
	})
}
```

### Node.js / Express
```typescript
import express from 'express';
import cors, { CorsOptions } from 'cors';

const app = express();

const whitelist = ['https://app.example.com', 'https://admin.example.com'];

const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests (e.g. curl, mobile apps with no origin header)
    if (!origin || whitelist.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Blocked by CORS policy'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['X-Total-Count', 'X-RateLimit-Remaining'],
  credentials: true,
  maxAge: 86400 // 24 hours preflight caching
};

app.use(cors(corsOptions));
```

### Python (FastAPI)
```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://app.example.com",
        "https://admin.example.com",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Request-Id"],
    expose_headers=["X-Total-Count", "X-RateLimit-Remaining"],
    max_age=86400, # Cache preflight in browser for 24 hours
)
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Simulate a Cross-Origin Preflight Handshake
Use `curl` to simulate the exact headers a browser sends when performing a cross-origin JSON request:

```bash
curl -s -i -X OPTIONS https://api.github.com/ \
  -H "Origin: https://github.com" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type, authorization" \
  | grep -i "access-control"
```
**Look for:**
* `access-control-allow-origin`
* `access-control-allow-methods`
* `access-control-allow-headers`

### Exercise 2: Verify that Non-Browser Tools Ignore CORS
Send a request without an `Origin` header, or with an invalid one, using `curl`:

```bash
curl -s -i https://jsonplaceholder.typicode.com/posts/1 | grep -E "(HTTP\/|title)"
```
**Observe:** The request succeeds and returns `200 OK` with full data. Why? Because CORS is a client-side sandbox enforced **strictly by web browsers**.

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The Wildcard and Credentials Collision</strong></summary>

**Scenario:** A developer configures their API gateway with:
```http
Access-Control-Allow-Origin: *
Access-Control-Allow-Credentials: true
```
A frontend application running on `https://mybank.com` executes:
`fetch('https://api.mybank.com/profile', { credentials: 'include' })`

What does the browser do, and why?

**Answer:**
**The browser immediately blocks the JavaScript from reading the response and logs a CORS violation error.**

According to the W3C/WHATWG CORS specification, `Access-Control-Allow-Origin` **cannot be set to `*`** if `Access-Control-Allow-Credentials` is `true`. Allowing this combination would enable any website on the internet to make authenticated cross-origin requests with the victim's session cookies and steal their private data. The server must return the exact origin (`https://mybank.com`).
</details>

<details>
<summary><strong>Question 2: The Mystified Mobile Developer</strong></summary>

**Scenario:** An iOS developer using Swift calls your backend API and complains: *"Our iPhone app is getting blocked by CORS! Please add our app bundle ID to your CORS configuration."*

How should you respond from an architectural perspective?

**Answer:**
**Native mobile applications (iOS/Android) do not enforce CORS.**

CORS is an engine rule inside web browsers (Chrome, Safari, Firefox) to enforce the Same-Origin Policy for untrusted JavaScript. Native Swift or Kotlin networking code does not have a browser DOM sandbox, never enforces CORS, and does not send an `Origin` header. 

The mobile app failure is likely due to an invalid TLS certificate, missing request headers, DNS failure, or a standard HTTP `4xx/5xx` status code.
</details>

<details>
<summary><strong>Question 3: Missing Custom Header in Preflight</strong></summary>

**Scenario:** A frontend team introduces distributed tracing by adding an `X-Correlation-ID` header to every outbound request. Immediately, all `POST` and `PUT` requests fail in production with a CORS error, while `GET` requests with standard headers continue working.

Why did this occur, and what is the fix?

**Answer:**
`X-Correlation-ID` is a non-safelisted custom header. Adding it turns standard requests into **preflighted requests**, causing the browser to send an `OPTIONS` check with:
`Access-Control-Request-Headers: x-correlation-id`

Because the backend's `Access-Control-Allow-Headers` configuration did not include `X-Correlation-ID`, the server's preflight response omitted it. The browser rejected the preflight and aborted the real `POST` and `PUT` calls.

**Fix:** Add `X-Correlation-ID` to the server's `Access-Control-Allow-Headers` allowlist.
</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Simulate a Browser Preflight `OPTIONS` Request with `curl`
> **Goal:** Reproduce the exact preflight handshake a browser sends before a cross-origin `POST` with `Content-Type: application/json` and `Authorization`.
>
> **Input:** Send an `OPTIONS` request to `https://api.github.com/` with `Origin`, `Access-Control-Request-Method`, and `Access-Control-Request-Headers`.
>
> **Expected Output:**
> ```http
> access-control-allow-origin: *
> access-control-allow-methods: GET, POST, PATCH, PUT, DELETE
> access-control-allow-headers: Authorization, Content-Type, ...
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run:
>    ```bash
>    curl -s -i -X OPTIONS https://api.github.com/ \
>      -H "Origin: https://github.com" \
>      -H "Access-Control-Request-Method: POST" \
>      -H "Access-Control-Request-Headers: content-type, authorization"
>    ```
> 2. **Why it works:** The browser never sends the real `POST` until the `OPTIONS` response explicitly permits the `Origin`, the requested method (`Access-Control-Allow-Methods`), and every requested header (`Access-Control-Allow-Headers`).
>
> </details>

> [!exercise] Lab 2: Prove That Non-Browser Clients Ignore CORS
> **Goal:** Verify that `curl` succeeds even when sending an untrusted `Origin` header, proving CORS is enforced strictly by browsers.
>
> **Input:** Fetch `https://jsonplaceholder.typicode.com/posts/1` with `-H "Origin: https://untrusted-test.local"`.
>
> **Expected Output:**
> ```http
> HTTP/2 200
> ...
> { "userId": 1, "id": 1, ... }
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run:
>    ```bash
>    curl -s -i -H "Origin: https://untrusted-test.local" https://jsonplaceholder.typicode.com/posts/1
>    ```
> 2. **Why it works:** The server still executes the request and returns `200 OK` with the JSON body. Only a browser's JavaScript sandbox inspects `Access-Control-Allow-Origin` and blocks `fetch()` from reading the response.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: Credential Reflection + Missing `Vary` & `Max-Age`
> Diagnose the three production issues in this Express CORS middleware:
>
> ```typescript
> import express from 'express';
>
> const app = express();
>
> app.use((req, res, next) => {
>   const origin = req.headers.origin;
>   if (origin) {
>     res.setHeader('Access-Control-Allow-Origin', origin);
>     res.setHeader('Access-Control-Allow-Credentials', 'true');
>   }
>   if (req.method === 'OPTIONS') {
>     res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
>     res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
>     return res.sendStatus(204);
>   }
>   next();
> });
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug 1 (Blind Origin Reflection = Auth Bypass):** Echoing *any* `req.headers.origin` alongside `Allow-Credentials: true` lets any malicious site read authenticated API responses using the victim's cookies. Check `origin` against an explicit `allowedOrigins` set first.
> 2. **Bug 2 (Missing `Vary: Origin`):** Without `Vary: Origin`, a CDN or shared cache may store a response with `ACAO: https://app.example.com` and serve it to `https://admin.example.com`, failing CORS.
> 3. **Bug 3 (Missing `Access-Control-Max-Age`):** Every non-simple API call pays an extra `OPTIONS` round trip because the browser cannot cache the preflight grant. Add `Access-Control-Max-Age: 86400`.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose a single-page app scales **10x** (from 500 to 5,000 active browser sessions/sec) making authenticated cross-origin JSON `POST`/`PATCH` calls without `Access-Control-Max-Age` or `Vary: Origin`:

1. **Preflight RPS Doubles Origin Load:** Without `Access-Control-Max-Age: 86400`, every API call sends an `OPTIONS` preflight + the real request—instantly turning 5,000 RPS into **10,000 RPS** and doubling user-perceived latency on mobile networks.
2. **CDN `ACAO` Cache Poisoning:** Without `Vary: Origin` on cacheable GETs, the first origin to hit a CDN POP (`app.example.com`) poisons the cached `Access-Control-Allow-Origin` header, breaking `admin.example.com` for all users until TTL expires.
3. **Trace:** `5,000 User Actions/s -> Missing Max-Age -> 5,000 Extra OPTIONS/s -> Doubled Edge RPS & 2x Mobile Latency`.

### When to Use vs. When NOT to Use CORS

| Scenario | Configure CORS? | Better Alternative / Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Browser SPA (`app.example.com`) calling API (`api.example.com`) | **Yes** — explicit origin allowlist + `Vary: Origin` + `Max-Age` | **Anti-pattern:** Reflecting arbitrary `Origin` or using `*` with credentials |
| Public read-only CDN/API with no cookies or auth (`public-data`) | **Yes** — `Access-Control-Allow-Origin: *` | No credentials needed; wildcard `*` is safe for truly public data |
| Native iOS/Android app or server-to-server microservice calls | **No** — non-browser clients ignore CORS | **Anti-pattern:** Relying on CORS as an authentication or API security boundary |

### Explain Out Loud in 60s (Active Recall)

1. **Why is CORS not a security boundary for protecting your backend API from attackers?**
   <details>
   <summary>Model Answer</summary>

   CORS is enforced exclusively by web browsers to protect a logged-in user's session from untrusted websites. An attacker using `curl`, Python, or Postman never enforces CORS and never even has to send an `Origin` header—your backend must still enforce authentication (`Authorization`), authorization, and rate limiting.
   </details>

2. **What triggers a CORS `OPTIONS` preflight request, and how do you eliminate repeated preflight latency?**
   <details>
   <summary>Model Answer</summary>

   Any cross-origin request using a non-simple method (`PUT`, `PATCH`, `DELETE`), a non-safelisted `Content-Type` (`application/json`), or custom headers (`Authorization`, `X-Correlation-ID`) triggers an `OPTIONS` preflight. Returning `Access-Control-Max-Age: 86400` lets the browser cache the preflight approval for 24 hours instead of repeating it on every call.
   </details>

3. **Why does adding `X-Correlation-ID` to frontend requests suddenly break `POST` calls with a CORS error?**
   <details>
   <summary>Model Answer</summary>

   `X-Correlation-ID` is not a CORS-safelisted request header, so browsers send a preflight `OPTIONS` request with `Access-Control-Request-Headers: x-correlation-id`. If the server's `Access-Control-Allow-Headers` omits `X-Correlation-ID`, the browser blocks the `POST` before it ever leaves.
   </details>

---

> [!cheatsheet] CORS & Preflight Requests — Master Cheat Sheet
> ### 1. Origin & Request Types
> - **Origin:** `(scheme, host, port)` — any difference = cross-origin.
> - **Simple Request:** `GET`/`HEAD`/`POST` + standard headers + `text/plain` / `form-urlencoded` / `multipart` (no preflight).
> - **Preflighted Request:** `PUT`/`PATCH`/`DELETE`, `application/json`, or custom headers (`Authorization`, `X-*`) → triggers `OPTIONS`.
>
> ### 2. Key Response Headers
> - `Access-Control-Allow-Origin` (explicit allowlist, or `*` if public/no credentials)
> - `Access-Control-Allow-Methods` | `Access-Control-Allow-Headers` | `Access-Control-Allow-Credentials: true`
> - `Access-Control-Max-Age: 86400` | `Access-Control-Expose-Headers` | `Vary: Origin`
>
> ### 3. Production CORS Checklist
> - [ ] Never pair `Allow-Origin: *` with `Allow-Credentials: true`
> - [ ] Never blindly reflect incoming `Origin` without an allowlist
> - [ ] Always return `Vary: Origin` when echoing an allowlisted origin
> - [ ] Set `Access-Control-Max-Age` to cache preflight `OPTIONS` responses

---

## Interview questions

> [!interview]
> **An endpoint works in `curl` and Postman, but fails in React with `No 'Access-Control-Allow-Origin' header is present`. Why?**  
> `curl` and Postman are non-browser tools that do not enforce the Same-Origin Policy or CORS. The browser blocks JavaScript from reading the cross-origin response because the server did not include `Access-Control-Allow-Origin` matching the React app's `(scheme, host, port)` origin.

> [!interview]
> **Why is reflecting the incoming `Origin` header directly into `Access-Control-Allow-Origin` dangerous when `Allow-Credentials: true`?**  
> It effectively disables the Same-Origin Policy for every site on the internet: any malicious webpage visited by an authenticated user can issue `fetch(..., { credentials: 'include' })` and read private API responses using the victim's cookies. Always validate `Origin` against an explicit allowlist.

> [!interview]
> **Every `POST /cart/add` from your mobile web app takes 2x as long as expected, even though the handler runs in 15 ms. How could CORS be responsible?**  
> Because `POST` with `Content-Type: application/json` and `Authorization` triggers an `OPTIONS` preflight. If the server omits `Access-Control-Max-Age`, the browser cannot cache the preflight approval and sends a separate `OPTIONS` round trip before every single `POST`. Setting `Access-Control-Max-Age: 86400` fixes it.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question CORS & Preflight Requests Quiz](/practice/quizzes/backend-rr-cors-and-preflight/).

<details>
<summary><strong>1. Which components make up an HTTP Origin?</strong></summary>

Strictly the three-tuple **Scheme + Hostname + Port** (e.g., `https://api.example.com:443`). Changing any one of the three makes a request cross-origin.
</details>

<details>
<summary><strong>2. Is <code>http://localhost:3000</code> calling <code>http://localhost:8080</code> same-origin or cross-origin?</strong></summary>

**Cross-origin** — the ports differ (`3000` vs `8080`), even though the scheme and hostname match.
</details>

<details>
<summary><strong>3. Why does sending <code>Content-Type: application/json</code> or an <code>Authorization</code> header trigger an <code>OPTIONS</code> preflight?</strong></summary>

Neither `application/json` nor `Authorization` is CORS-safelisted, so the browser sends an `OPTIONS` preflight (`Access-Control-Request-Method` / `-Headers`) to confirm the server permits the request before sending the payload.
</details>

<details>
<summary><strong>4. What happens if a server returns <code>Access-Control-Allow-Origin: *</code> with <code>Access-Control-Allow-Credentials: true</code>?</strong></summary>

The browser rejects the response with a CORS error. Credentialed requests require an explicit allowlisted origin (plus `Vary: Origin`), never `*`.
</details>

<details>
<summary><strong>5. Which response header lets browser JavaScript read a custom response header like <code>X-Total-Count</code>?</strong></summary>

`Access-Control-Expose-Headers: X-Total-Count` — without it, browsers hide non-safelisted response headers from `fetch()` JavaScript.
</details>

<details>
<summary><strong>6. Do native iOS/Android apps or backend microservices enforce CORS?</strong></summary>

**No.** CORS is strictly a browser security mechanism for untrusted web JavaScript; native apps and server-to-server HTTP clients ignore CORS headers.
</details>

---

## Next Step

Now that you have mastered browser cross-origin security, proceed to **[05-http-responses-and-status-codes](../05-http-responses-and-status-codes/README.md)** to master status code taxonomies, error payloads (RFC 9457), and client handling patterns.
