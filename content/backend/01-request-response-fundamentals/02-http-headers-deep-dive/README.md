# Module 02: HTTP Headers Deep Dive

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 3 of 14** · Prerequisites: HTTP wire framing and message structure ([Module 01](../01-http-protocol-basics/README.md))

> [!sixty]
> 1. **Group headers into 5 functional categories.** Every HTTP header belongs to General, Request, Response, Representation, or Security—identifying the category immediately tells you who sets it and what it governs.
> 2. **Headers are case-insensitive on the wire.** RFC 9110 defines field names as case-insensitive, and HTTP/2+ forces all header names to lowercase—never write `headers["Content-Type"]` without case-insensitive lookup.
> 3. **Negotiation pairs `Accept-*` with `Content-*`.** Clients advertise preferences (`Accept`, `Accept-Encoding`, `Accept-Language`), and servers declare the chosen representation (`Content-Type`, `Content-Encoding`, `Content-Language`) plus `Vary`.
> 4. **Security headers stop whole classes of browser attacks.** `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy`, and `Referrer-Policy` block SSL stripping, MIME XSS, clickjacking, and token leaks.
> 5. **Never cache authenticated responses publicly.** Always pair `Authorization` or `Set-Cookie` endpoints with `Cache-Control: private, no-store` so CDNs never leak User A's data to User B.

> [!NOTE]
> **The Golden Rule:** Don't memorize 80 random headers. Memorize the **5 functional categories**: *General, Request, Response, Representation, and Security*. Once you know the category, you immediately know who sets it and what it controls.

## Roadmap

HTTP headers are the control plane of every API—governing authentication, caching, compression, and browser security without touching your JSON body.

After this lecture you will be able to:
- Classify any HTTP header into General, Request, Response, Representation, or Security.
- Pair client `Accept-*` headers with server `Content-*` headers for format, encoding, and language negotiation.
- Configure the core defense-in-depth security headers (`HSTS`, `nosniff`, `X-Frame-Options`, `CSP`, `Referrer-Policy`).
- Avoid production header traps such as caching PII, trusting spoofed `X-Forwarded-For`, and case-sensitive header lookups.

> [!key]
> The HTTP start line says *what* resource you want, while headers form the **control plane** that governs *how* the message is authenticated, negotiated, cached, compressed, and secured.

## Why This Matters

Headers are the control plane of the web. While the request line specifies *what* you want (`GET /users`), **headers dictate *how* the exchange behaves**:
* **Security:** Preventing clickjacking, MIME-confusion attacks, and protocol downgrade.
* **Performance:** Dictating browser and CDN caching, compression, and connection reuse.
* **Authentication:** Transmitting Bearer JWTs, API tokens, and session cookies.
* **Content Negotiation:** Translating JSON vs. Protocol Buffers vs. XML on the fly.

---

## The Mental Model: 5 Functional Categories

```mermaid
flowchart LR
    H["HTTP<br/>Headers"] --> Gen["General"]
    H --> Req["Request"]
    H --> Res["Response"]
    H --> Rep["Representation"]
    H --> Sec["Security"]

    Gen --> GenEx["Date, Connection, Cache"]
    Req --> ReqEx["Host, Auth, Accept, UA"]
    Res --> ResEx["Location, Set-Cookie, Server"]
    Rep --> RepEx["Content-Type, Length, Enc"]
    Sec --> SecEx["HSTS, CSP, X-Frame-Options"]

    classDef root fill:#1e293b,stroke:#0f172a,stroke-width:2px,color:#fff;
    classDef gen fill:#6366f1,stroke:#4338ca,stroke-width:2px,color:#fff;
    classDef req fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef res fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef rep fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef sec fill:#ef4444,stroke:#b91c1c,stroke-width:2px,color:#fff;

    class H root;
    class Gen,GenEx gen;
    class Req,ReqEx req;
    class Res,ResEx res;
    class Rep,RepEx rep;
    class Sec,SecEx sec;
```

---

> [!model]
> Think of HTTP headers like **customs and routing labels on an international parcel**: the payload inside the box is your JSON body, while the exterior stickers tell couriers who sent it (`Host`, `Authorization`), how it's packed (`Content-Type`, `Content-Encoding`), how long it may sit in a warehouse (`Cache-Control`), and which tamper seals apply (`HSTS`, `nosniff`).

> [!pitfall]
> **Treating header names as case-sensitive or putting secrets in URLs.** Proxies and HTTP/2 lowercase all header names (`Content-Type` becomes `content-type`), breaking naive dictionary lookups, while secret tokens in query strings leak via `Referer` headers and proxy access logs.

## 1. Quick Reference: The 5 Categories

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client Request
    participant Server as Server Response

    Client->>Server: GET /orders/102 HTTP/1.1<br/>[Req] Host, Authorization, Accept, Accept-Encoding<br/>[Gen] Connection: keep-alive
    Server-->>Client: HTTP/1.1 200 OK<br/>[Gen] Date | [Res] Server: envoy<br/>[Rep] Content-Type, Content-Encoding, Content-Length<br/>[Sec] Strict-Transport-Security, X-Content-Type-Options: nosniff
```

### The Negotiation Pair
Notice the symmetry between what the client requests and what the server delivers:

| Client Asks (`Accept-*`) | Server Answers (`Content-*`) | What it controls |
| :--- | :--- | :--- |
| `Accept: application/json` | `Content-Type: application/json; charset=utf-8` | Data format & MIME type |
| `Accept-Encoding: gzip, br` | `Content-Encoding: br` | Payload compression algorithm |
| `Accept-Language: en-US, fr` | `Content-Language: en-US` | Natural language localization |

---

## 2. Essential Security Headers (The Defense Kit)

Omitting these headers is the #1 finding in automated vulnerability scans:

| Header | Production Setting | Vulnerability Prevented |
| :--- | :--- | :--- |
| **HSTS** | `Strict-Transport-Security: max-age=31536000; includeSubDomains` | **SSL Stripping:** Forces browser to use HTTPS exclusively for 1 year. |
| **MIME Sniffing** | `X-Content-Type-Options: nosniff` | **MIME Confusion:** Prevents browsers from executing user uploads as scripts. |
| **Clickjacking** | `X-Frame-Options: DENY`<br>*(or CSP `frame-ancestors 'none'`)* | **UI Redressing:** Forbids embedding your site inside malicious `<iframe>` tags. |
| **CSP** | `Content-Security-Policy: default-src 'self'` | **XSS (Cross-Site Scripting):** Restricts where scripts and assets can load from. |
| **Referrer Leak** | `Referrer-Policy: strict-origin-when-cross-origin` | **Token Leakage:** Prevents leaking private URL parameters to external sites. |

---

## 3. Production War Story: The Leaked Auth Token in Referer

```mermaid
sequenceDiagram
    autonumber
    actor Victim as User (Signed In)
    participant App as Bank App (app.bank.com)
    participant CDN as External CDN / Analytics (cdn.track.com)

    Victim->>App: Password Reset Link: /reset?token=SECRET_JWT_99
    Note over App: App loads page without Referrer-Policy header
    App->>CDN: GET /analytics.js (Browser auto-attaches Referer)
    Note over CDN: cdn.track.com logs full URL including ?token=SECRET_JWT_99!
    Note over CDN: Attacker accesses third-party logs and hijacks account
```

### The Incident
A financial SaaS platform allowed users to invite team members via URL links: `https://app.example.com/join?invite_token=secret_abc123`. A third-party analytics script embedded on the page recorded traffic. Within hours, unauthorized accounts were joining private workspaces.

### The Root Cause
By default, older browser specifications transmitted the **full URL** (including path and query parameters) in the `Referer` header to all external images, scripts, and links. Because the application did not specify a `Referrer-Policy` header, the sensitive `invite_token` was transmitted in plain text to the third-party analytics servers.

### The Verified Fix
Enforce a strict `Referrer-Policy` on your API gateway or reverse proxy (and never put secret tokens in URL query strings—use `POST` bodies or `Authorization` headers):
```nginx
# Nginx / Edge Gateway Security Header Enforcement
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
```
*(This ensures external domains only receive the origin `https://app.example.com`, completely stripping the path and sensitive query tokens).*

---

## 3.5 Production Anti-Patterns & Pitfalls

| Anti-Pattern / Mistake | Production Symptom | Verified Fix |
| :--- | :--- | :--- |
| **Caching Authenticated Responses** | User B sees User A's private profile or PII via CDN/proxy cache | Set `Cache-Control: private, no-store` on all responses carrying `Authorization` or `Set-Cookie`. |
| **Trusting Raw `X-Forwarded-For`** | Attackers spoof IP headers to bypass rate limiters and geo-blocks | Only trust `X-Forwarded-For` from verified load-balancer/CDN CIDR ranges; read the rightmost untrusted hop. |
| **Missing `nosniff` on User Uploads** | Uploaded `.jpg` or `.txt` containing `<script>` executes as XSS | Always attach `X-Content-Type-Options: nosniff` and serve user uploads from an isolated sandbox domain. |
| **CORS `*` with Credentials** | Browsers reject authenticated API responses with CORS errors | Return an explicit origin allowlist (`Access-Control-Allow-Origin: https://app.example.com`) + `Vary: Origin`. |

---

## 4. Multi-Language Implementation: Reading & Setting Headers

### Go (`net/http`)
```go
package main

import (
	"net/http"
	"strings"
)

func secureHandler(w http.ResponseWriter, r *http.Request) {
	// 1. Reading Request Headers
	authHeader := r.Header.Get("Authorization")
	if !strings.HasPrefix(authHeader, "Bearer ") {
		w.Header().Set("WWW-Authenticate", `Bearer error="invalid_token"`)
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// 2. Setting Production Security & Representation Headers
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Cache-Control", "no-store") // Sensitive data must never be cached

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"status":"authenticated"}`))
}
```

### Node.js / Express
```typescript
import express, { Request, Response } from 'express';

const app = express();

app.get('/api/data', (req: Request, res: Response) => {
  // 1. Read header (case-insensitive in Node)
  const clientAgent = req.headers['user-agent'] || 'unknown';

  // 2. Set security and custom metadata headers
  res.set({
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Response-Time-Ms': '12' // Custom observability header
  });

  res.json({ message: 'Secure payload', agent: clientAgent });
});
```

### Python (FastAPI)
```python
from fastapi import FastAPI, Header, Response, HTTPException

app = FastAPI()

@app.get("/api/account")
async def get_account(response: Response, authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        response.headers["WWW-Authenticate"] = "Bearer"
        raise HTTPException(status_code=401, detail="Missing or invalid token")

    # Harden response with standard security headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    
    return {"account_id": "acc_84920", "tier": "enterprise"}
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Inspect Real Production Headers
Run this against GitHub's public API to view their complete response header block:
```bash
curl -s -D - -o /dev/null https://api.github.com/
```
**Look for:**
* `x-ratelimit-remaining` (Custom rate-limiting header)
* `content-security-policy` (Hardening against XSS)
* `x-content-type-options: nosniff` (Preventing MIME confusion)

### Exercise 2: Simulate Client Content Negotiation
Send two requests to the same endpoint requesting different content formats:
```bash
# Request JSON
curl -s -I -H "Accept: application/json" https://httpbin.org/headers | grep -i content-type

# Request HTML
curl -s -I -H "Accept: text/html" https://httpbin.org/headers | grep -i content-type
```

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The Avatar Upload Attack (MIME Sniffing)</strong></summary>

**Scenario:** A user uploads a file named `avatar.jpg` containing malicious JavaScript: `<script>alert(document.cookie)</script>`. Your backend serves it directly from S3 without headers. In Internet Explorer or older browsers, the script executes and steals user cookies. 

Which single response header prevents this vulnerability?

**Answer:**
`X-Content-Type-Options: nosniff`. 
By default, browsers that encounter HTML tags inside an image file will "sniff" the payload, override the file extension, and execute it as HTML/JavaScript. `nosniff` forces the browser to treat the file strictly as the declared `Content-Type` (`image/jpeg`).
</details>

<details>
<summary><strong>Question 2: Handling Rate Limits Gracefully</strong></summary>

**Scenario:** Your microservice calls an external SMS provider API. The provider starts returning `HTTP 429 Too Many Requests`. What header should your client code check before deciding when to retry?

**Answer:**
**`Retry-After`**. 
Compliant HTTP servers send `Retry-After: 60` (wait 60 seconds) or `Retry-After: Wed, 21 Oct 2026 07:28:00 GMT` (wait until timestamp). Good client backoff algorithms read this header to avoid getting permanently IP-banned.
</details>

<details>
<summary><strong>Question 3: Case Sensitivity on the Wire</strong></summary>

**Scenario:** A junior developer writes:
`if (req.headers["Content-Type"] === "application/json")`
In Node.js this works, but in another raw framework it fails because the client sent `content-type: application/json`. Who is correct according to the HTTP specification?

**Answer:**
The client is correct. **HTTP header field names are strictly case-insensitive** (RFC 9110). In HTTP/2 and HTTP/3, all header keys are strictly lowercased at the protocol level. Backend code must always look up headers case-insensitively.
</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Audit Security & Rate-Limit Headers on a Live API
> **Goal:** Inspect real production Response, Representation, and Security headers returned by GitHub's public API.
>
> **Input:** Run `curl -s -D - -o /dev/null https://api.github.com/` and categorize the returned headers.
>
> **Expected Output:**
> ```http
> HTTP/2 200
> content-type: application/json; charset=utf-8
> cache-control: public, max-age=60, s-maxage=60
> x-content-type-options: nosniff
> x-frame-options: deny
> strict-transport-security: max-age=31536000; includeSubdomains; preload
> x-ratelimit-remaining: 59
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run:
>    ```bash
>    curl -s -D - -o /dev/null https://api.github.com/
>    ```
> 2. **Why it works:** `-D -` dumps response headers to stdout while `-o /dev/null` discards the JSON body. Notice how HTTP/2 lowercases every header name (`content-type`, `x-frame-options`), and each header maps cleanly to Representation (`content-type`), General (`cache-control`), Response (`x-ratelimit-remaining`), or Security (`strict-transport-security`, `x-content-type-options`, `x-frame-options`).
>
> </details>

> [!exercise] Lab 2: Verify `Accept-Encoding` Negotiation with `curl`
> **Goal:** Observe how sending `Accept-Encoding: gzip` changes the server's `Content-Encoding` and `Vary` response headers.
>
> **Input:** Request `https://example.com/` once without compression and once with `--compressed`.
>
> **Expected Output:**
> ```text
> # Without Accept-Encoding: plain response (no Content-Encoding)
> # With Accept-Encoding: gzip:
> < content-encoding: gzip
> < vary: Accept-Encoding
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run:
>    ```bash
>    curl -s -I -H "Accept-Encoding: gzip" https://example.com/
>    ```
> 2. **Why it works:** The client advertises compression support via `Accept-Encoding` (Request header), and the server responds with `Content-Encoding: gzip` (Representation header) plus `Vary: Accept-Encoding` so shared caches don't serve gzipped bytes to clients that can't decompress them.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: Case-Sensitive Header Lookup & Publicly Cached PII
> Diagnose three production bugs in this Python WSGI/ASGI-style handler:
>
> ```python
> def handle_profile(headers: dict[str, str], user_id: str) -> tuple[int, dict, dict]:
>     # 1. Check auth header
>     auth = headers.get("Authorization", "")
>     if not auth.startswith("Bearer "):
>         return 401, {}, {"error": "unauthorized"}
>
>     # 2. Check JSON content type on HTTP/2 proxy
>     if headers.get("Content-Type") != "application/json":
>         return 415, {}, {"error": "unsupported media type"}
>
>     # 3. Return private user profile
>     resp_headers = {
>         "Content-Type": "application/json",
>         "Cache-Control": "public, max-age=300",
>     }
>     return 200, resp_headers, {"user_id": user_id, "email": "alice@example.com"}
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug 1 (Case-sensitive dict lookup):** Behind HTTP/2 or reverse proxies, header keys arrive lowercased (`authorization`, `content-type`), causing `headers.get("Authorization")` and `headers.get("Content-Type")` to fail with `401`/`415` on valid requests. Normalize keys to lowercase (or use case-insensitive header maps).
> 2. **Bug 2 (PII leak via `Cache-Control: public`):** Returning `Cache-Control: public, max-age=300` on an authenticated endpoint lets CDNs/proxies cache Alice's email and serve it to Bob. Use `Cache-Control: private, no-store`.
> 3. **Bug 3 (Missing security headers):** Add `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` at the gateway or response layer.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose traffic scales **10x** (from 1,000 RPS to 10,000 RPS) behind a shared CDN while your API returns user-specific JSON without `Cache-Control: private, no-store` or `Vary: Accept-Encoding`:

1. **Cross-User PII Cache Poisoning:** At 10,000 RPS, a single CDN edge POP caches User A's `/api/account` response for 60s and serves it to thousands of other authenticated users.
2. **Compressed-Bytes Cache Corruption:** Without `Vary: Accept-Encoding`, a CDN caches a `gzip`-compressed response and serves raw binary gibberish to legacy clients/bots that didn't send `Accept-Encoding: gzip`.
3. **Trace:** `10,000 RPS Authenticated Traffic -> Missing Cache-Control: private -> CDN Caches User A PII -> Thousands of Users Receive Wrong Account`.

### When to Use vs. When NOT to Use Custom & Security Headers

| Scenario | Recommended Header Strategy | Better Alternative / Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Authenticated API returning user PII or tokens | `Cache-Control: private, no-store` + `X-Content-Type-Options: nosniff` | **Anti-pattern:** `Cache-Control: public` or omitting `Cache-Control` behind a CDN |
| Serving user-uploaded files (images, PDFs) | `X-Content-Type-Options: nosniff` + isolated sandbox domain | **Anti-pattern:** Serving uploads from your main app origin without `nosniff` |
| Passing sensitive tokens (reset, invite, session) | `Authorization: Bearer ...` header or `POST` body + `Referrer-Policy` | **Anti-pattern:** Putting secret tokens in URL query params (`?token=...`) |

### Explain Out Loud in 60s (Active Recall)

1. **What are the 5 functional categories of HTTP headers, and how do they help you debug?**
   <details>
   <summary>Model Answer</summary>

   General (`Date`, `Connection`, `Cache-Control`), Request (`Host`, `Authorization`, `Accept`), Response (`Location`, `Set-Cookie`, `Server`), Representation (`Content-Type`, `Content-Length`, `Content-Encoding`), and Security (`HSTS`, `CSP`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`). Knowing the category tells you immediately whether the client, server, or proxy owns the header and what layer it affects.
   </details>

2. **Why did a password-reset or invite token in a URL query string leak to a third-party analytics vendor?**
   <details>
   <summary>Model Answer</summary>

   When the page loaded external scripts or images, the browser automatically attached the full current URL—including `?invite_token=...`—in the `Referer` header. Setting `Referrer-Policy: strict-origin-when-cross-origin` strips paths and query strings on cross-origin requests, and secrets should never be placed in URLs.
   </details>

3. **Why is `X-Content-Type-Options: nosniff` essential even when your server sets `Content-Type: image/jpeg`?**
   <details>
   <summary>Model Answer</summary>

   Without `nosniff`, browsers may inspect the file's leading bytes ("MIME sniffing"), detect `<script>` tags inside a maliciously crafted `.jpg` upload, override `image/jpeg`, and execute it as HTML/JavaScript—causing stored XSS.
   </details>

---

> [!cheatsheet] HTTP Headers Deep Dive — Master Cheat Sheet
> ### 1. The 5 Header Categories
> - **General:** `Date`, `Connection`, `Cache-Control` (applies to message/hop behavior)
> - **Request:** `Host`, `Authorization`, `Accept`, `Accept-Encoding`, `User-Agent`
> - **Response:** `Server`, `Location`, `Set-Cookie`, `Retry-After`, `WWW-Authenticate`
> - **Representation:** `Content-Type`, `Content-Length`, `Content-Encoding`, `Content-Language`
> - **Security:** `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy`, `Referrer-Policy`
>
> ### 2. Negotiation Symmetry
> - `Accept` ↔ `Content-Type` | `Accept-Encoding` ↔ `Content-Encoding` | `Accept-Language` ↔ `Content-Language` (+ `Vary`)
>
> ### 3. Production Header Checklist
> - [ ] Look up all incoming HTTP headers case-insensitively (`content-type`)
> - [ ] Set `Cache-Control: private, no-store` on authenticated/PII responses
> - [ ] Enforce `X-Content-Type-Options: nosniff`, `HSTS`, `X-Frame-Options: DENY`, and `Referrer-Policy`
> - [ ] Never place secrets or tokens in URL query parameters

---

## Interview questions

> [!interview]
> **How do `Accept-*` and `Content-*` headers work together during HTTP content negotiation?**  
> The client sends Request headers advertising what it can parse (`Accept: application/json`, `Accept-Encoding: br, gzip`, `Accept-Language: en-US`), and the server selects the best match and declares it using Representation headers (`Content-Type: application/json`, `Content-Encoding: br`, `Content-Language: en-US`) along with `Vary` so shared caches key responses properly.

> [!interview]
> **Why should you never put a password-reset token or session ID in a URL query string, even over HTTPS?**  
> HTTPS encrypts the URL on the wire, but the full URL is still recorded in browser history, server/proxy access logs, and—if `Referrer-Policy` is permissive—automatically sent in the `Referer` header to third-party scripts, images, and links loaded on the page.

> [!interview]
> **Your API returns `429 Too Many Requests`. Which response header tells well-behaved clients when to retry, and what security headers should every API gateway set?**  
> `Retry-After` (either seconds like `60` or an HTTP-date) tells clients when to back off. At the gateway, set `Strict-Transport-Security` (prevent SSL stripping), `X-Content-Type-Options: nosniff` (prevent MIME-sniffing XSS), `X-Frame-Options: DENY` or CSP `frame-ancestors 'none'` (prevent clickjacking), and `Referrer-Policy: strict-origin-when-cross-origin`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question HTTP Headers Deep Dive Quiz](/practice/quizzes/backend-rr-http-headers-deep-dive/).

<details>
<summary><strong>1. Which of the 5 header categories do <code>Content-Type</code>, <code>Content-Length</code>, and <code>Content-Encoding</code> belong to?</strong></summary>

**Representation headers** — they describe the format, byte size, and encoding of the message body itself.
</details>

<details>
<summary><strong>2. Why does checking <code>req.headers["Content-Type"]</code> in a raw HTTP/2 handler often return <code>undefined</code> or <code>None</code>?</strong></summary>

HTTP header names are case-insensitive (RFC 9110), and HTTP/2 and HTTP/3 require all header field names to be lowercase (`content-type`).
</details>

<details>
<summary><strong>3. Which header stops browsers from interpreting a maliciously crafted <code>avatar.jpg</code> containing <code>&lt;script&gt;</code> tags as HTML?</strong></summary>

`X-Content-Type-Options: nosniff` — it forces the browser to strictly obey the declared `Content-Type` instead of MIME-sniffing the payload.
</details>

<details>
<summary><strong>4. What header prevents a site from leaking <code>?invite_token=...</code> to third-party analytics scripts?</strong></summary>

`Referrer-Policy: strict-origin-when-cross-origin` (which strips paths and query parameters on cross-origin requests), combined with never placing secrets in URLs.
</details>

<details>
<summary><strong>5. Why is <code>Access-Control-Allow-Origin: *</code> rejected by browsers when a request includes cookies or <code>Authorization</code> credentials?</strong></summary>

CORS forbids wildcard `*` with credentials (`Access-Control-Allow-Credentials: true`); the server must echo an explicit allowlisted origin and include `Vary: Origin`.
</details>

<details>
<summary><strong>6. What header should an API client inspect when it receives <code>429 Too Many Requests</code>?</strong></summary>

`Retry-After`, which specifies how many seconds (or until which HTTP timestamp) the client should wait before retrying.
</details>

---

## Next Step

Now that you understand headers, proceed to **[03-http-methods-and-semantics](../03-http-methods-and-semantics/README.md)** to master idempotency, safe methods, and RESTful routing rules.
