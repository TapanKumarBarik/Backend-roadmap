# Module 06: HTTP Caching

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 7 of 14** · Prerequisites: [Module 05: HTTP Responses and Status Codes](../05-http-responses-and-status-codes/README.md)

> [!sixty]
> 1. **`no-cache` means "revalidate," not "don't cache."** Caches store the response and send `If-None-Match` / `If-Modified-Since` before reuse; only `no-store` forbids storing anything on disk or in RAM.
> 2. **Freshness avoids the network; validation avoids the payload.** `max-age` / `s-maxage` serve hits in 0 ms locally or at the edge, while `ETag` + `304 Not Modified` shrinks revalidation responses to 0 body bytes.
> 3. **Never put `public` on per-user or cookie-gated routes.** Shared CDNs key caches by URL (plus `Vary`), so `Cache-Control: public` on `/account` leaks one user's HTML or JSON to strangers.
> 4. **Pair `index.html` (`no-cache`) with fingerprinted assets (`max-age=31536000, immutable`).** Users immediately pick up new deployments while static JS/CSS bundles stay cached for a full year.
> 5. **Include `Vary: Accept-Encoding` and stampede protection.** Missing `Vary` serves gzipped bytes to plain-text clients, and sharp TTL expiry without `singleflight` or `stale-while-revalidate` triggers thundering herds.

## Roadmap

HTTP caching is the highest-leverage latency and database-offload mechanism on the web—when configured accurately, and a major security or stampede hazard when misconfigured.

After this lecture you will be able to:
- Separate freshness directives (`max-age`, `s-maxage`, `immutable`) from validation directives (`no-cache`, `must-revalidate`, `ETag`).
- Prevent shared-cache data leaks on authenticated routes using `private` and `no-store`.
- Configure `Vary` and `stale-while-revalidate` / `singleflight` to avoid cache corruption and thundering herds.
- Implement `ETag` generation and `304 Not Modified` handling in Go, Node.js/Express, and Python/FastAPI.

> [!key]
> HTTP caching balances speed against staleness: `max-age` and `immutable` eliminate round-trips for static assets, `ETag` + `304` validates mutable resources cheaply, and `private`/`no-store` + `Vary` keep shared CDNs safe.

## Why This Matters

HTTP caching is the single most powerful scalability mechanism on the internet. Properly configured caching transforms expensive backend database queries into $0\text{ms}$ local memory lookups or sub-$10\text{ms}$ edge CDN hits:
* **Freshness vs. Validation:** Freshness (`Cache-Control: max-age`) eliminates network round-trips entirely during the validity window. Validation (`ETag`, `If-None-Match`) ensures that once content goes stale, clients revalidate with $0$-byte `304 Not Modified` payloads rather than re-downloading megabytes of unchanged data.
* **Security & Privacy:** Marking an authenticated user response (e.g. `/profile` or `/cart`) as `Cache-Control: public` instructs shared edge CDNs to cache that specific user's private data and serve it to complete strangers.
* **Bandwidth & Compute Savings:** High-volume APIs (GitHub, Stripe, Cloudflare) achieve 70–90% cache hit ratios, shielding upstream databases from thundering herds.

> [!NOTE]
> **The Golden Rule:** Remember that `no-cache` does **NOT** mean "do not cache." It means "store the response, but **revalidate** with the origin server before every reuse." To forbid caching completely, you must specify `no-store`.

---

## The Mental Model: Freshness Window vs. Conditional Validation

> [!model]
> Think of `Cache-Control` + `ETag` like a **library book with a due date and an edition stamp**: while within the due date (`max-age`), you read your local copy without calling the library; once overdue, you call with your edition stamp (`If-None-Match`) and only download a new copy if the edition changed.

> [!pitfall]
> **Using `Cache-Control: no-cache` on sensitive financial or PII endpoints.** `no-cache` still writes the response to browser disk/memory cache—it merely asks for revalidation. Always use `Cache-Control: private, no-store` for sensitive personal data.

<!-- play: http-cache-revalidation -->

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client
    participant App as Origin Server

    Note over Client,App: 1. Cold Cache
    Client->>App: GET /products/42
    App-->>Client: 200 OK (max-age=60, ETag: "w/9f2a7b")
    Note over Client: 2. Fresh (0-60s): Local cache hit (0ms)
    Note over Client,App: 3. Stale (>60s): Revalidate
    Client->>App: GET /products/42 (If-None-Match: "w/9f2a7b")
    App-->>Client: 304 Not Modified (0-byte body)
```

---

## 1. Quick Reference: Directives & Header Taxonomy

```
Cache-Control: [Visibility], [Freshness Directive], [Revalidation Constraint]
Example:       Cache-Control: public, s-maxage=3600, max-age=60, must-revalidate
```

| Directive | Cache Level | Meaning & Production Use Case |
| :--- | :--- | :--- |
| **`public`** | Shared (CDN / Proxy) | May be cached by any intermediate cache (CDNs, Cloudflare, proxies). Safe for public, shared data. |
| **`private`** | Browser Only | May **only** be stored by the user's browser. Shared CDNs must never store it. Required for authenticated user data. |
| **`no-cache`** | All Caches | Caches may store the asset, but **must revalidate** with origin via `ETag` before every reuse. |
| **`no-store`** | All Caches | **Never store** any part of this response anywhere (RAM or disk). Used for bank balances and secrets. |
| **`max-age=<sec>`** | Browser + Shared | Specifies freshness lifetime in seconds (e.g. `max-age=3600` for 1 hour). |
| **`s-maxage=<sec>`** | Shared Only (CDN) | Overrides `max-age` specifically for shared caches/CDNs. Ignored by private browsers. |
| **`immutable`** | Browser | Content will never change during its `max-age`. Browser skips revalidation even on page reload. Used for hashed static assets (`app.5d8e.js`). |
| **`must-revalidate`** | All Caches | Once stale, the cache **must not** serve the stale copy under any circumstances without revalidating. |

### The Conditional Request Pair

| Initial Server Response | Subsequent Client Request | Cache Hit Response | Cache Miss Response |
| :--- | :--- | :--- | :--- |
| `ETag: "c5a-8b1"` | `If-None-Match: "c5a-8b1"` | **`304 Not Modified`** (No body) | **`200 OK`** (New body + new ETag) |
| `Last-Modified: Wed, 21 Oct 2026 07:28:00 GMT` | `If-Modified-Since: Wed, 21 Oct 2026 07:28:00 GMT` | **`304 Not Modified`** (No body) | **`200 OK`** (New body + new timestamp) |

---

## 2. Production War Story: The Steam Christmas Day Account Leak

```mermaid
sequenceDiagram
    actor Users as User A / User B
    participant CDN as Edge Cache
    participant Origin as Origin

    Users->>CDN: User A: GET /account/ (session_a)
    CDN->>Origin: Forward GET /account/
    Origin-->>CDN: 200 OK (Cache-Control: public!)
    CDN-->>Users: User A sees own profile
    Users->>CDN: User B: GET /account/ (session_b)
    Note over CDN: Cache HIT! Serves User A's HTML!
    CDN-->>Users: User B sees User A's private data!
```

### The Incident
On Christmas Day 2015, Valve's Steam service experienced intense traffic spikes during the Winter Holiday Sale. In an effort to mitigate database overload, caching rules were adjusted on the reverse proxy and CDN tier. Shortly thereafter, millions of users worldwide reported that clicking "Account Details" displayed other players' full names, purchase histories, billing addresses, and credit card digits.

### The Root Cause
A misconfigured caching profile applied `Cache-Control: public` to the authenticated `/account/` route. The edge caching layer ignored session cookies and cached the complete HTML payload under the URL key `/account/`. Every user who visited the page received the cached HTML of whoever had requested the page seconds earlier.

### The Fix
All dynamic, authenticated, and per-user endpoints must explicitly forbid shared caching:
```http
Cache-Control: private, no-cache, no-store, must-revalidate
Pragma: no-cache
Expires: 0
```

---

## 3. Production War Story: The Thundering Herd Cache Stampede

```mermaid
sequenceDiagram
    participant Clients as 5,000 Requests
    participant Redis as Edge Cache (TTL 60s)
    participant DB as Postgres DB

    Note over Redis: Key 'homepage_deals' expires at 00:01:00
    Clients->>Redis: 5,000 concurrent requests (Cache MISS)
    Redis->>DB: 5,000 heavy SQL queries hit DB at once!
    Note over DB: CPU 100% · Pool saturated · DB crashes
    DB-->>Clients: 504 Gateway Timeout / 500 Error
```

### The Solution: Probabilistic Early Expiration (XFetch) & Singleflight
When millions of requests read the same cache key, having it expire sharply creates a **cache stampede** (thundering herd). 

**The Remedy:**
1. **Mutex / Singleflight Pattern:** Ensure that upon a cache miss, only **one** backend thread is permitted to compute the query, while the other 4,999 threads await that single result.
2. **Stale-While-Revalidate (`Cache-Control: max-age=60, stale-while-revalidate=30`):** Instructs the CDN/browser to immediately serve the stale copy for 30 seconds while an asynchronous background request fetches the fresh version from the origin.

---

## 4. Multi-Language Implementation: ETag Generation & 304 Validation

### Go (`net/http`)
Production SHA-256 ETag middleware with conditional validation:

```go
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
)

type responseRecorder struct {
	http.ResponseWriter
	body   *bytes.Buffer
	status int
}

func (r *responseRecorder) Write(b []byte) (int, error) {
	return r.body.Write(b)
}

func (r *responseRecorder) WriteHeader(status int) {
	r.status = status
}

func ETagMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rec := &responseRecorder{
			ResponseWriter: w,
			body:           &bytes.Buffer{},
			status:         http.StatusOK,
		}

		next.ServeHTTP(rec, r)

		// Compute cryptographic hash of the generated response body
		hash := sha256.Sum256(rec.body.Bytes())
		etag := `"` + hex.EncodeToString(hash[:8]) + `"`

		w.Header().Set("ETag", etag)
		w.Header().Set("Cache-Control", "public, max-age=120, stale-while-revalidate=30")
		w.Header().Set("Vary", "Accept-Encoding")

		// 304 Validation Check
		if match := r.Header.Get("If-None-Match"); match == etag {
			w.WriteHeader(http.StatusNotModified)
			return // Return 304 with ZERO body bytes
		}

		w.WriteHeader(rec.status)
		w.Write(rec.body.Bytes())
	})
}
```

### Node.js / Express
```typescript
import express, { Request, Response } from 'express';
import crypto from 'crypto';

const app = express();

// Express includes built-in ETag generation, but you can explicitly control it:
app.set('etag', 'strong'); // 'strong' or 'weak'

app.get('/api/catalog', (req: Request, res: Response) => {
  const catalogData = {
    updated_at: '2026-11-09T18:00:00Z',
    items: ['Server Rack', 'Managed Switch', 'Fiber Cable']
  };

  const payload = JSON.stringify(catalogData);
  const etag = `"${crypto.createHash('md5').update(payload).digest('hex')}"`;

  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=30');
  res.setHeader('Vary', 'Accept-Encoding');

  // Check if client sent matching If-None-Match
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end(); // Empty body, 304 Not Modified
  }

  res.status(200).send(payload);
});
```

### Python (FastAPI)
```python
import hashlib
import json
from fastapi import FastAPI, Request, Response, status

app = FastAPI()

ITEMS = {"catalog_version": 4, "products": ["Router", "Server", "Firewall"]}

def compute_etag(data: dict) -> str:
    raw = json.dumps(data, sort_keys=True).encode("utf-8")
    return f'"{hashlib.sha256(raw).hexdigest()[:16]}"'

@app.get("/api/catalog")
def get_catalog(request: Request, response: Response):
    current_etag = compute_etag(ITEMS)
    
    # Check conditional validation
    client_etag = request.headers.get("if-none-match")
    if client_etag == current_etag:
        return Response(
            status_code=status.HTTP_304_NOT_MODIFIED,
            headers={
                "ETag": current_etag,
                "Cache-Control": "public, max-age=60, stale-while-revalidate=30"
            }
        )

    response.headers["ETag"] = current_etag
    response.headers["Cache-Control"] = "public, max-age=60, stale-while-revalidate=30"
    response.headers["Vary"] = "Accept-Encoding"
    return ITEMS
```

---

## Practice Labs & Active Recall

### Guided Lab 1: Verify `304 Not Modified` Bandwidth Reduction

> [!exercise]
> **Goal:** Capture an `ETag` from a live API and issue a conditional request to observe a zero-body `304` response.
>
> **Inputs:**
> ```bash
> ETAG=$(curl -s -D - -o /dev/null https://api.github.com/ | grep -i etag | tr -d '\r' | awk '{print $2}')
> echo "Captured ETag: $ETAG"
> curl -s -i -H "If-None-Match: $ETAG" https://api.github.com/ | grep -E "(HTTP/|ETag:|Content-Length:)"
> ```
>
> **Expected Output:**
> ```text
> Captured ETag: "67a1..."
> HTTP/2 304
> etag: "67a1..."
> ```
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> 1. The first request retrieves the current `ETag` header from GitHub's API.
> 2. Passing `If-None-Match: $ETAG` tells the origin/CDN to compare hashes. Because the resource has not changed, the server returns `304 Not Modified` with 0 body bytes.
> </details>

### Guided Lab 2: Compare `index.html` vs. Fingerprinted Static Bundle Caching

> [!exercise]
> **Goal:** Inspect real-world `Cache-Control` headers on dynamic HTML versus content-hashed JavaScript bundles.
>
> **Inputs:**
> ```bash
> curl -s -D - -o /dev/null https://www.google.com/ | grep -i "cache-control"
> curl -s -D - -o /dev/null https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js | grep -i "cache-control"
> ```
>
> **Expected Output:**
> - Dynamic HTML returns a short or private `Cache-Control` policy (`private, max-age=0`).
> - The versioned JS bundle returns `public, max-age=30672000` (or `31536000, immutable`).
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> Entry-point HTML must revalidate frequently so users discover new deployments immediately, whereas versioned/hashed JS bundles can be cached for up to 1 year (`immutable`) because a code change produces a new URL.
> </details>

### Spot the Bug Challenge

> [!exercise]
> **Buggy CDN Config:** An API serves JSON compressed with `gzip` when `Accept-Encoding: gzip` is present, and plain JSON otherwise. The response headers are:
> ```http
> HTTP/1.1 200 OK
> Content-Type: application/json
> Content-Encoding: gzip
> Cache-Control: public, max-age=300
> ```
> Embedded IoT clients (which do not support gzip and omit `Accept-Encoding`) start crashing with JSON parse errors. What is missing and how do you fix it?
>
> <details>
> <summary><strong>Click to reveal the fix</strong></summary>
>
> **Bug:** Missing `Vary: Accept-Encoding`. Without `Vary`, the CDN keys the cache solely by URL, so a gzipped response requested by a browser gets served to an uncompressed IoT client.
>
> **Fix:** Add `Vary: Accept-Encoding` to every negotiated response:
> ```http
> Vary: Accept-Encoding
> ```
> </details>

### What Breaks at 10x Scale? & Trace

At 10x traffic (e.g., 10,000 -> 100,000 RPS on a hot `/homepage-deals` endpoint):
1. **Cache Stampede (Thundering Herd):** When a `max-age=60` key expires sharply, thousands of concurrent cache misses punch through to PostgreSQL simultaneously, exhausting the connection pool (`504 Gateway Timeout`).
2. **Stale-While-Revalidate + Singleflight Trace:** `10,000 Clients -> CDN (TTL expired, swr=30)` -> CDN immediately serves the stale copy to 9,999 clients in ~5 ms while coalescing (`singleflight`) 1 background revalidation request to Origin -> Origin runs 1 SQL query and refreshes the edge cache.

### When to Use vs. When NOT to Use

| Directive / Pattern | Use When | Do NOT Use When |
| :--- | :--- | :--- |
| **`public, max-age=31536000, immutable`** | Content-hashed static assets (`app.9f8b1c.js`) | Mutable URLs like `index.html` or `/api/profile` |
| **`no-cache`** | HTML entry points or fast-changing public data that benefits from `304` | Sensitive PII/banking data that must never touch disk (`no-store`) |
| **`private, no-store`** | Authenticated user dashboards, tokens, or payment details | Public catalog or marketing assets that should offload to CDN |
| **`s-maxage` + `stale-while-revalidate`** | High-read public APIs where brief staleness is acceptable to prevent stampedes | Strict linearizable reads where stale data violates correctness |

### Explain Out Loud in 60s

1. **What is the difference between `Cache-Control: no-cache` and `Cache-Control: no-store`?**
<details>
<summary><strong>60-second answer</strong></summary>
`no-cache` allows browsers and CDNs to store the response, but requires them to revalidate with the origin (via `ETag`/`If-None-Match`) before serving it. `no-store` completely forbids storing any part of the response in memory or on disk, which is required for secrets and private account data.
</details>

2. **How do `index.html` and fingerprinted JS bundles work together in modern SPA deployments?**
<details>
<summary><strong>60-second answer</strong></summary>
`index.html` is served with `no-cache` (or `max-age=0, must-revalidate`) so browsers always check for the latest version on navigation. Its `<script>` tags point to content-hashed filenames like `main.9f8b1c.js`, which are served with `public, max-age=31536000, immutable` for 1-year zero-revalidation caching.
</details>

3. **Why is `Vary: Accept-Encoding` mandatory when caching compressed responses on a CDN?**
<details>
<summary><strong>60-second answer</strong></summary>
By default a CDN keys cached objects by URL alone. If a gzip-capable browser warms the cache first, the CDN will serve raw gzipped binary to a client that did not ask for compression unless `Vary: Accept-Encoding` tells the CDN to partition cache buckets by encoding.
</details>

---

## Interview questions

> [!interview]
> **An engineer sets `Cache-Control: no-cache` on a live stock-price endpoint expecting nothing to be cached. Is that accurate?**  
> No. `no-cache` permits storing the response and forces conditional revalidation (`If-None-Match`) before reuse; if the server returns `304`, the stored copy is used. Use `no-store` to forbid storage entirely.

> [!interview]
> **How do you prevent a cache stampede when a hot CDN key with 10,000 RPS expires?**  
> Combine `stale-while-revalidate` (so the edge serves the slightly stale copy while refreshing asynchronously in the background) with origin `singleflight` request coalescing (so only one thread recomputes the DB query per miss).

> [!interview]
> **Why did Steam's 2015 Christmas Day incident leak user account pages across sessions?**  
> A misconfigured caching rule applied `Cache-Control: public` to an authenticated `/account/` route without varying on session identity, causing the edge cache to store one user's HTML under `/account/` and serve it to other users.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [HTTP Caching Quiz](/practice/quizzes/http-caching/).

<details>
<summary><strong>1. Which directive completely prevents browsers and CDNs from storing a response?</strong></summary>

`Cache-Control: no-store`.
</details>

<details>
<summary><strong>2. What status code and body size does a server return when `If-None-Match` matches the current `ETag`?</strong></summary>

`304 Not Modified` with a `0`-byte body.
</details>

<details>
<summary><strong>3. Which header overrides `max-age` specifically for shared CDN caches while leaving browser TTL unchanged?</strong></summary>

`s-maxage=<seconds>`.
</details>

<details>
<summary><strong>4. Why should `immutable` only be used on fingerprinted/hashed URLs?</strong></summary>

`immutable` tells the browser not to revalidate even on manual page reload during `max-age`; if the URL's content changes in place, users stay stuck on the old file.
</details>

<details>
<summary><strong>5. What happens if a CDN caches a Brotli/gzip response without `Vary: Accept-Encoding`?</strong></summary>

Clients that do not support that compression format receive unreadable compressed binary bytes.
</details>

<details>
<summary><strong>6. How does `stale-while-revalidate=30` improve tail latency when a cache entry expires?</strong></summary>

It lets the cache return the stale entry immediately in milliseconds while fetching a fresh copy asynchronously in the background.
</details>

---

> [!cheatsheet] HTTP Caching — Master Cheat Sheet
> ### 1. Core Directives
> - **Visibility:** `public` (CDN + browser) vs. `private` (browser only)
> - **Storage:** `no-cache` (store + revalidate) vs. `no-store` (never store)
> - **Freshness:** `max-age=<sec>`, `s-maxage=<sec>` (CDN override), `immutable` (skip reload revalidation)
> - **Stampede Control:** `stale-while-revalidate=<sec>` + origin `singleflight`
>
> ### 2. Conditional Validation
> - `ETag` <-> `If-None-Match` -> `304 Not Modified` (0-byte body)
> - `Last-Modified` <-> `If-Modified-Since` -> `304 Not Modified`
>
> ### 3. Production Checklist
> - [ ] Set `private, no-store` on authenticated/PII endpoints
> - [ ] Pair `index.html` (`no-cache`) with hashed bundles (`max-age=31536000, immutable`)
> - [ ] Always emit `Vary: Accept-Encoding` on compressed responses
> - [ ] Add `stale-while-revalidate` or `singleflight` on hot public keys

---

## Next Step

Now that you have mastered HTTP caching, proceed to **[07-http-1-1-vs-2-vs-3](../07-http-1-1-vs-2-vs-3/README.md)** to understand binary framing, stream multiplexing, head-of-line blocking, and HTTP/3 QUIC over UDP.
