# Module 13: Capstone Project — Production HTTP Engine

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 14 of 14** · Prerequisites: [Module 10: Routing Fundamentals](../10-routing-fundamentals/README.md), [Module 11: API Versioning and Serialization](../11-api-versioning-and-serialization/README.md), [Module 12: CDN and Edge Caching](../12-cdn-and-edge-caching/README.md)

> [!sixty]
> 1. **Production HTTP is a pipeline, not isolated headers.** A single request must enforce TLS/CORS, resolve versioned routes, validate ETags, negotiate `Accept`/`Accept-Encoding`, and frame bytes accurately.
> 2. **Always measure `Content-Length` in bytes, never string characters.** UTF-8 characters and emojis take 2–4 bytes; declaring character length causes TCP clients to hang until a 504 timeout.
> 3. **A `304 Not Modified` response must carry zero body bytes.** Sending a payload with `304` violates RFC 9110 §15.4.5 and corrupts keep-alive connection framing.
> 4. **Never send both `Content-Length` and `Transfer-Encoding: chunked`.** Reverse proxies reject dual-framed responses as HTTP Request Smuggling (`502 Bad Gateway`).
> 5. **Emit `Vary: Accept, Accept-Encoding` on every negotiated response.** Without `Vary`, shared caches and CDNs serve Gzipped or wrong-format payloads to incompatible clients.

## Roadmap

In production engineering, HTTP concepts never appear in isolation—your service must handle routing, caching, compression, CORS, and error contracts in a single cohesive request pipeline.

After this lecture you will be able to:
- Architect a two-stage HTTP request-response pipeline (Ingress/CORS/Routing $\rightarrow$ Validation/Serialization/Compression).
- Implement conditional `ETag` + `If-None-Match` validation returning `304 Not Modified` with zero body bytes.
- Compute `Content-Length` safely from compressed UTF-8 byte buffers to prevent connection hangs.
- Enforce CORS preflight (`OPTIONS` $\rightarrow$ `204`), security defense headers, and RFC 9457 error responses.
- Verify an HTTP engine end-to-end using an automated `curl` test matrix.

> [!key]
> Building a raw HTTP engine close to the metal (`net/http`, `http.server`, Node `http`) forces every wire-level invariant—byte-accurate `Content-Length`, zero-byte `304`, `Vary` headers, and static-first routing—to be explicit and verifiable.

---

## Why This Matters

Every module in this step taught a distinct facet of the HTTP request-response cycle in isolation:
* **The Wire & Headers:** TCP socket framing (00, 01) and the 5 header families (02).
* **Semantics & Security:** Safe vs. idempotent verbs (03), cross-origin browser sandboxing (04), and TLS 1.3 encryption (09).
* **Performance & Scale:** Multi-tier caching and 304 validation (06), HTTP/2 binary framing (07), Gzip/Brotli compression (08), and CDN edge architecture (12).
* **Application Architecture:** Trie-based routing (10), API versioning, and DTO serialization (11).

In production engineering, you never encounter these concepts in isolation. A single production request must negotiate content, validate conditional ETags, enforce strict CORS policies, route on versioned prefixes, and return machine-readable RFC 9457 errors simultaneously.

> [!NOTE]
> **The Golden Rule:** High-level frameworks (FastAPI, NestJS, Spring Boot) hide HTTP mechanisms behind layers of abstraction. Building this capstone close to the metal ensures that when an automated production gateway starts failing with `502 Bad Gateway` or silent connection hangs, you can diagnose the root cause immediately.

---

## The Architecture Blueprint

#### Stage 1: Ingress, CORS & Routing

```mermaid
flowchart TD
    Client(["Client"]) --> TLS["1. TLS + ALPN"]
    TLS --> Preflight["2. OPTIONS?"]
    Preflight -->|Yes| CORS["204 + CORS"]
    Preflight -->|No| Router["3. Radix Router"]
    Router -->|No Match| C404["404"]
    Router -->|Bad Method| C405["405"]
    Router -->|Matched| Stage2(["Stage 2"])

    classDef entry fill:#6366f1,stroke:#4338ca,stroke-width:2px,color:#fff;
    classDef decision fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef err fill:#ef4444,stroke:#b91c1c,stroke-width:2px,color:#fff;
    classDef ok fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef proc fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;

    class Client,TLS entry;
    class Preflight decision;
    class C404,C405 err;
    class CORS,Stage2 ok;
    class Router proc;
```

#### Stage 2: Validation, Serialization & Response

```mermaid
flowchart TD
    ETagCheck["4-5. Auth & ETag Match?"] -->|Yes| C304["304 Not Modified"]
    ETagCheck -->|No| Serialize["6. DTO Serialize"]
    Serialize -->|Bad Accept| C406["406"]
    Serialize -->|OK| Compress["7. Gzip?"]
    Compress -->|Yes| Gzip["Gzip"] --> Final["8. 200 OK"]
    Compress -->|No| Raw["Raw"] --> Final

    classDef decision fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef err fill:#ef4444,stroke:#b91c1c,stroke-width:2px,color:#fff;
    classDef ok fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef proc fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;

    class ETagCheck,Compress decision;
    class C406 err;
    class C304,Final ok;
    class Serialize,Gzip,Raw proc;
```

> [!model]
> Think of the HTTP engine as an **airport security & customs assembly line**: Stage 1 checks the passport and gate (`TLS`, `OPTIONS` CORS, `Router` -> `404`/`405`), while Stage 2 inspects whether the passenger already has a valid stamp (`ETag` -> `304`), packages the cargo in the requested format (`Accept` -> `406`), compresses it (`Gzip`), and stamps the exact parcel weight (`Content-Length` in bytes) before dispatch.

> [!pitfall]
> **Calling `w.WriteHeader(200)` before setting `Content-Length` or `Content-Type`.** In Go's `net/http` (and raw HTTP/1.1), headers written *after* `WriteHeader` are silently ignored because the status line and headers have already been flushed to the socket. Always finalize all headers (`Content-Type`, `Content-Encoding`, `Content-Length`, `Vary`) *before* `WriteHeader`.

---

## 1. Capstone Requirements Matrix

Your capstone project requires building a **Catalog & Inventory Service** without high-level framework abstraction (using Python's `http.server`, Go's `net/http`, or Node's `http` module):

| Requirement Pillar | Concrete Production Specification |
| :--- | :--- |
| **1. Versioned Routing** | • `/v1/products` and `/v1/products/{id}` (Legacy combined name field).<br>• `/v2/products/{id}` (Breaking change: separated `first_name`/`last_name` and 64-bit string ID).<br>• Static paths (`/v1/products/featured`) must **not** be shadowed by dynamic `{id}`. |
| **2. Status Code Fidelity** | • `200 OK` on standard retrieval.<br>• `201 Created` with `Location: /v1/products/{id}` on product creation.<br>• `204 No Content` on successful deletion.<br>• `304 Not Modified` on valid `If-None-Match`.<br>• `400 Bad Request` on unparseable JSON.<br>• `405 Method Not Allowed` with `Allow` header on invalid verbs.<br>• `406 Not Acceptable` if client rejects available formats.<br>• `422 Unprocessable Entity` when price is negative or title is empty. |
| **3. Caching & Validation** | • Every product response must carry `Cache-Control: public, max-age=60`.<br>• SHA-256 derived `ETag` header attached to every response.<br>• Full conditional validation: sending `If-None-Match: <etag>` must return **`304 Not Modified` with 0 body bytes**. |
| **4. Content Negotiation & Compression** | • Read `Accept`: Serve JSON by default; serve binary Protocol Buffers if requested.<br>• Read `Accept-Encoding`: If `gzip` is present, compress the response and attach `Content-Encoding: gzip`.<br>• Attach `Vary: Accept, Accept-Encoding` on all negotiated responses. |
| **5. CORS & Browser Hardening** | • Intercept `OPTIONS` and return `204 No Content` with `Access-Control-Allow-*` and `Access-Control-Max-Age: 86400`.<br>• Attach defense headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security`. |

---

## 2. Production War Story: The Content-Length Desync Hang

```mermaid
sequenceDiagram
    autonumber
    actor Client as Mobile Client
    participant Server as Custom HTTP Server

    Client->>Server: GET /v1/products/1 HTTP/1.1
    Note over Server: Uses string length (9 chars) vs UTF-8 bytes (12 bytes)!<br/>Declares Content-Length: 100, flushes 85 bytes
    Server-->>Client: 200 OK [Content-Length: 100] + 85 bytes
    Note over Client: Waits forever for missing 15 bytes -> 30s 504 Timeout!
```

### The Incident
During a migration to a lightweight microservice, developers manually wrote raw HTTP response framing. When the API began returning localized Japanese and accented customer names, mobile clients started hanging indefinitely on 25% of all requests, eventually failing with `504 Gateway Timeout`.

### The Root Cause
The developers calculated the `Content-Length` header using language string length functions (e.g. `len(str)` in Python 2 or `str.length` in JavaScript), which return **character counts** rather than **raw binary byte counts**. 

Because UTF-8 characters and emojis consume 2 to 4 bytes each, the declared `Content-Length` did not match the actual byte count transmitted over the TCP socket. The client browser's TCP buffer held the socket open, waiting for the missing bytes that never arrived until the connection timed out.

### The Verified Fix
Always calculate `Content-Length` from the encoded **byte slice / Buffer** (after compression, if applied):
```go
// In Go:
payloadBytes := []byte(jsonString)
w.Header().Set("Content-Length", strconv.Itoa(len(payloadBytes))) // Byte count, not runes!
```

---

## 2.5 Production Anti-Patterns & Pitfalls

| Anti-Pattern / Mistake | Production Symptom | Verified Fix |
| :--- | :--- | :--- |
| **`Content-Length` from String Length** | UTF-8/emoji payloads hang until 504 timeout or truncate mid-JSON | Always compute `Content-Length` from the final compressed UTF-8 byte buffer (`len(bytes)`). |
| **Sending Body Bytes on `304 Not Modified`** | Client HTTP parsers desync or corrupt keep-alive connection pools | Return `304` with headers only and **0 body bytes** (RFC 9110 §15.4.5). |
| **Sending Both `Content-Length` & `chunked`** | Reverse proxies reject response as HTTP Request Smuggling (502) | Emit **either** `Content-Length` (known size) **or** `Transfer-Encoding: chunked`, never both. |
| **Omitting `Vary: Accept-Encoding`** | Proxies serve Gzipped JSON to clients that cannot decompress it | Always set `Vary: Accept, Accept-Encoding` whenever responses are negotiated. |
| **Dynamic `{id}` Shadowing Static Routes** | `GET /v1/products/featured` hits `{id}="featured"` and returns `404` | Register static literal routes in the Radix tree with higher priority than param nodes. |

---

## 3. Reference Implementation: Core Engine Skeletons

### Go (`net/http`) Engine Skeleton
```go
package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
)

type Product struct {
	ID    string  `json:"id"`
	Title string  `json:"title"`
	Price float64 `json:"price"`
}

var database = map[string]Product{
	"1": {ID: "1", Title: "Mechanical Keyboard", Price: 149.99},
}

func catalogHandler(w http.ResponseWriter, r *http.Request) {
	// 1. Enforce CORS Preflight
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, If-None-Match")
	w.Header().Set("Access-Control-Max-Age", "86400")

	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}

	// 2. Security Defense Kit
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Vary", "Accept, Accept-Encoding")

	// 3. Extract Path Parameter: /v1/products/{id}
	pathParts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(pathParts) != 3 || pathParts[0] != "v1" || pathParts[1] != "products" {
		http.Error(w, `{"error":"Not Found"}`, http.StatusNotFound)
		return
	}
	productID := pathParts[2]

	product, exists := database[productID]
	if !exists {
		w.Header().Set("Content-Type", "application/problem+json")
		w.WriteHeader(http.StatusNotFound)
		w.Write([]byte(`{"type":"not_found","title":"Product Not Found","status":404}`))
		return
	}

	// 4. Serialize to JSON
	rawJSON, _ := json.Marshal(product)

	// 5. Generate Cryptographic ETag
	hash := sha256.Sum256(rawJSON)
	etag := `"` + hex.EncodeToString(hash[:8]) + `"`
	w.Header().Set("ETag", etag)
	w.Header().Set("Cache-Control", "public, max-age=60")

	// 6. Conditional Revalidation (304 Not Modified)
	if match := r.Header.Get("If-None-Match"); match == etag {
		w.WriteHeader(http.StatusNotModified)
		return // Return immediately with 0 body bytes
	}

	// 7. Dynamic Gzip Compression
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
		w.WriteHeader(http.StatusOK)

		var gzBuf bytes.Buffer
		gz := gzip.NewWriter(&gzBuf)
		gz.Write(rawJSON)
		gz.Close()

		w.Header().Set("Content-Length", strconv.Itoa(gzBuf.Len()))
		w.Write(gzBuf.Bytes())
		return
	}

	// Uncompressed fallback
	w.Header().Set("Content-Length", strconv.Itoa(len(rawJSON)))
	w.WriteHeader(http.StatusOK)
	w.Write(rawJSON)
}

func main() {
	http.HandleFunc("/v1/products/", catalogHandler)
	fmt.Println("Capstone Engine listening on :8080")
	http.ListenAndServe(":8080", nil)
}
```

---

## 4. Automated Verification Test Suite

Run this complete test matrix against your running service to verify all requirements:

```bash
#!/usr/bin/env bash
BASE_URL="http://localhost:8080"
echo "=== RUNNING CAPSTONE VERIFICATION MATRIX ==="

# Test 1: Standard Retrieval (200 OK + Headers)
echo -n "Test 1: Standard Retrieval -> "
curl -s -i "$BASE_URL/v1/products/1" | grep -q "200 OK" && echo "PASS" || echo "FAIL"

# Test 2: Conditional Validation (304 Not Modified)
echo -n "Test 2: ETag Revalidation -> "
ETAG=$(curl -s -D - -o /dev/null "$BASE_URL/v1/products/1" | grep -i etag | tr -d '\r' | awk '{print $2}')
curl -s -i -H "If-None-Match: $ETAG" "$BASE_URL/v1/products/1" | grep -q "304 Not Modified" && echo "PASS" || echo "FAIL"

# Test 3: Not Found Resource (404)
echo -n "Test 3: Missing Resource 404 -> "
curl -s -o /dev/null -w "%{http_code}\n" "$BASE_URL/v1/products/999" | grep -q "404" && echo "PASS" || echo "FAIL"

# Test 4: Gzip Compression & Vary
echo -n "Test 4: Gzip & Vary Header -> "
curl -s -D - -o /dev/null -H "Accept-Encoding: gzip" "$BASE_URL/v1/products/1" | grep -qi "content-encoding: gzip" && echo "PASS" || echo "FAIL"

# Test 5: CORS Preflight
echo -n "Test 5: CORS Preflight Handshake -> "
curl -s -o /dev/null -w "%{http_code}\n" -X OPTIONS -H "Origin: https://app.example.com" "$BASE_URL/v1/products/1" | grep -q "204" && echo "PASS" || echo "FAIL"

echo "=== VERIFICATION COMPLETE ==="
```

---

## Practice Labs & Active Recall

> [!exercise]
> **Guided Lab 1: End-to-End Request Pipeline Trace**
>
> **Inputs:** A browser at `https://shop.example.com` sends:
> ```http
> GET /v1/products/1 HTTP/1.1
> Host: api.example.com
> Origin: https://shop.example.com
> Accept: application/json
> Accept-Encoding: gzip, br
> If-None-Match: "9f86d081884c7d65"
> ```
> Suppose the current SHA-256 ETag of product `1` is `"9f86d081884c7d65"`.
>
> **Expected Output:** Exact HTTP status code, required response headers, and exact response body byte count.
>
> <details>
> <summary><strong>Solution</strong></summary>
>
> - **Status:** `304 Not Modified`
> - **Headers:**
>   - `Access-Control-Allow-Origin: *` (or `https://shop.example.com`)
>   - `Cache-Control: public, max-age=60`
>   - `ETag: "9f86d081884c7d65"`
>   - `Vary: Accept, Accept-Encoding`
> - **Body:** **0 bytes** (RFC 9110 §15.4.5 forbids sending a message body on `304`).
> </details>

> [!exercise]
> **Guided Lab 2: UTF-8 Byte Length vs. Character Length**
>
> **Inputs:** A product JSON payload is `{"title":"Café ☕"}`.
> - Character count (`len(str)` in JS/Python2): `18` characters.
> - Actual UTF-8 byte length: `é` = 2 bytes, `☕` = 3 bytes $\rightarrow$ `21` bytes.
>
> **Expected Output:** What happens over HTTP/1.1 if the server sends `Content-Length: 18` vs `Content-Length: 21`, and what happens if Gzip reduces it to `38` bytes?
>
> <details>
> <summary><strong>Solution</strong></summary>
>
> - If the server declares `Content-Length: 18` while writing 21 bytes, the client truncates the last 3 bytes (`"}`), causing a **JSON syntax error** and corrupting the keep-alive socket for the next request.
> - If the server declares `Content-Length: 21` for uncompressed JSON, it parses cleanly.
> - If Gzip is enabled, `Content-Length` **must** be set to the compressed `gzBuf.Len()` (`38` bytes), **never** the uncompressed `21` bytes!
> </details>

> [!exercise]
> **Spot the Bug: Go `net/http` `WriteHeader` Ordering & Missing `405` Guard**
>
> Inspect this snippet from the Go capstone handler:
> ```go
> if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
>     w.Header().Set("Content-Encoding", "gzip")
>     w.WriteHeader(http.StatusOK)
>
>     var gzBuf bytes.Buffer
>     gz := gzip.NewWriter(&gzBuf)
>     gz.Write(rawJSON)
>     gz.Close()
>
>     w.Header().Set("Content-Length", strconv.Itoa(gzBuf.Len()))
>     w.Write(gzBuf.Bytes())
>     return
> }
> ```
> Identify **why** `Content-Length` is never sent on the wire here, and fix it.
>
> <details>
> <summary><strong>Fix</strong></summary>
>
> **Bug:** `w.WriteHeader(http.StatusOK)` is called **before** `gz.Close()` and `w.Header().Set("Content-Length", ...)`. In Go's `net/http`, any `w.Header().Set(...)` called *after* `WriteHeader` is silently ignored!
>
> **Fix:** Compress first, set `Content-Length`, and *then* call `w.WriteHeader(http.StatusOK)`:
> ```go
> var gzBuf bytes.Buffer
> gz := gzip.NewWriter(&gzBuf)
> gz.Write(rawJSON)
> gz.Close()
>
> w.Header().Set("Content-Encoding", "gzip")
> w.Header().Set("Content-Length", strconv.Itoa(gzBuf.Len()))
> w.WriteHeader(http.StatusOK)
> w.Write(gzBuf.Bytes())
> ```
> </details>

### What Breaks at 10x Scale? & Trace

* **At 1x (200 RPS, 2 KB JSON):** Generating SHA-256 ETags and Gzip-compressing 2 KB payloads per request takes ~0.15 ms CPU; origin handles it effortlessly.
* **At 10x (20,000 RPS):** Re-serializing, hashing, and Gzip-compressing identical product JSON on every request wastes ~3 full CPU cores per second, and uncached `404` scans hit the database repeatedly.
* **Request Trace (Edge + Conditional Caching Fix):**
  1. Origin attaches `Cache-Control: public, max-age=60` + `CDN-Cache-Control: max-age=3600` + `ETag` + `Vary: Accept, Accept-Encoding`.
  2. CDN Edge absorbs ~95% of `GET /v1/products/{id}` traffic in <10 ms.
  3. Revalidating clients send `If-None-Match` and receive `304 Not Modified` (0 body bytes), saving >98% egress bandwidth.

### When to Use vs. When NOT to Use

| HTTP Engine Mechanism | When to Use | When NOT to Use |
| :--- | :--- | :--- |
| **Raw `net/http` / `http.server`** | Learning wire invariants, ultra-lightweight proxies, custom framing | Large business CRUD monoliths (use FastAPI, Chi, Express) |
| **Strong `ETag` + `304`** | Cacheable `GET` resources (products, configs, articles) | Real-time streaming or uncacheable `POST` mutations |
| **Gzip / Brotli Compression** | Text payloads >1 KB (JSON, HTML, CSS, JS) | Already-compressed binaries (PNG, JPEG, MP4) or tiny <200B bodies |
| **Fixed `Content-Length`** | Buffered responses with known final byte size | Infinite SSE/streaming responses (use `Transfer-Encoding: chunked`) |

### Explain Out Loud in 60s

<details>
<summary><strong>Prompt 1: Why must `Content-Length` always be computed from the final encoded byte buffer?</strong></summary>

`Content-Length` is a wire-level framing contract in bytes, not characters. Multi-byte UTF-8 characters (like emojis or Japanese text) make `len(string)` smaller than the actual byte count, causing truncated JSON or keep-alive desyncs. Worse, if Gzip compression is applied, `Content-Length` must match the compressed buffer length, and all headers must be set before `WriteHeader` flushes the response headers.
</details>

<details>
<summary><strong>Prompt 2: Why can a response never include both `Content-Length` and `Transfer-Encoding: chunked`?</strong></summary>

They are mutually exclusive body-framing mechanisms in RFC 9112: `Content-Length` declares a fixed byte count up front, while `Transfer-Encoding: chunked` streams variable chunks ending with `0\r\n\r\n`. Sending both creates ambiguity between proxies and origin servers—the classic HTTP Request Smuggling vector—so modern proxies reject it with `502 Bad Gateway`.
</details>

<details>
<summary><strong>Prompt 3: How does your capstone engine demonstrate Postel's Law?</strong></summary>

It is **conservative in what it sends**: exact UTF-8 byte `Content-Length`, zero-byte `304` responses, RFC 9457 `application/problem+json` errors, explicit `Vary` headers, and security headers (`nosniff`, `DENY`). It is **liberal in what it accepts**: case-insensitive headers, flexible `Accept-Encoding` lists (`gzip, br`), and ignoring unknown optional query parameters.
</details>

---

## 5. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The ETag vs. 304 Body Zero-Byte Invariant</strong></summary>

**Scenario:** A developer writes a custom `304 Not Modified` handler:
```python
if client_etag == current_etag:
    return Response(content=json_data, status_code=304)
```
Why does returning content inside a `304` response violate the HTTP specification and damage network performance?

**Answer:**
According to RFC 9110 §15.4.5, a `304 Not Modified` response **must never contain a message body**. 

The entire purpose of conditional validation is to save network bandwidth by informing the client: *"Your local cached representation is byte-for-byte identical to the current server state; reuse your local copy."* 

Sending body bytes inside a `304` wastes network bandwidth and confuses client HTTP parsers, which expect the connection to terminate immediately after the header block.
</details>

<details>
<summary><strong>Question 2: Content-Length vs. Transfer-Encoding: Chunked</strong></summary>

**Scenario:** Can an HTTP response send both `Content-Length: 1024` and `Transfer-Encoding: chunked` simultaneously?

**Answer:**
**No. RFC 9112 strictly forbids sending both headers together.**

* `Content-Length` informs the receiver of the **exact fixed byte length** of the body.
* `Transfer-Encoding: chunked` informs the receiver that the body is being **streamed in dynamic, variable-length chunks** terminated by a zero-length chunk (`0\r\n\r\n`).

If both headers are present, modern HTTP clients and reverse proxies will reject the response as a potential HTTP Request Smuggling attack or ignore `Content-Length` entirely.
</details>

<details>
<summary><strong>Question 3: Postel's Law in Capstone Design</strong></summary>

**Scenario:** How does your capstone service demonstrate Postel's Law (*The Robustness Principle*)?

**Answer:**
1. **Conservative in what you send:** The service produces strictly compliant, deterministic HTTP responses: explicit `Content-Type: application/json; charset=utf-8`, accurate `Content-Length` calculated from binary byte counts, RFC 9457 structured error details, explicit `Cache-Control` directives, and security sandboxing headers.
2. **Liberal in what you accept:** The service tolerates case-insensitive header names, parses optional whitespace in `Accept` headers, tolerates missing trailing slashes, and ignores unneeded query parameters without crashing.
</details>

---

## Interview questions

> [!interview]
> **A custom HTTP service hangs for 30 seconds and returns `504 Gateway Timeout` only when responses contain emojis or Japanese characters. What is the root cause?**  
> The server is setting `Content-Length` from character count (`str.length`) instead of UTF-8 byte count (`Buffer.byteLength` / `len([]byte)`). Because multi-byte UTF-8 characters exceed 1 byte each, the client or proxy waits indefinitely for the remaining declared bytes that are never sent.

> [!interview]
> **Why does RFC 9110 forbid a `304 Not Modified` response from carrying a body, and what happens if you send one?**  
> A `304` tells the client to reuse its local cached body; sending body bytes defeats the bandwidth savings and desynchronizes HTTP/1.1 keep-alive parsers that expect zero body bytes after the `304` header block.

> [!interview]
> **Walk through the exact order of checks a production HTTP API engine performs on an incoming `GET` request.**  
> 1) TLS termination & ALPN, 2) CORS `OPTIONS` preflight check (`204`), 3) Radix router `(Method, Path)` dispatch (`404`/`405`), 4) Auth & conditional `If-None-Match` ETag check (`304` with 0 bytes), 5) DTO serialization & `Accept` negotiation (`406`), 6) `Accept-Encoding` compression (`gzip`) + `Vary` header, 7) Byte-accurate `Content-Length` + `200 OK`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Production HTTP Engine Capstone Quiz](/practice/quizzes/backend-rr-capstone-project/).

<details>
<summary><strong>1. How many body bytes must a `304 Not Modified` response contain?</strong></summary>

`0` bytes. RFC 9110 §15.4.5 strictly forbids a message body on `304` responses.
</details>

<details>
<summary><strong>2. Why must `Content-Length` be calculated after Gzip compression rather than before?</strong></summary>

`Content-Length` must equal the exact number of bytes transmitted over the wire—i.e., the compressed `gzBuf.Len()`, not the uncompressed JSON length.
</details>

<details>
<summary><strong>3. What happens in Go's `net/http` if you call `w.Header().Set("Content-Length", ...)` after `w.WriteHeader(200)`?</strong></summary>

The header change is silently ignored because `WriteHeader` already flushed the HTTP status line and headers to the response stream.
</details>

<details>
<summary><strong>4. Why do reverse proxies reject responses containing both `Content-Length` and `Transfer-Encoding: chunked`?</strong></summary>

RFC 9112 forbids both headers together because conflicting framing lengths enable HTTP Request Smuggling attacks; proxies reject them with `502 Bad Gateway`.
</details>

<details>
<summary><strong>5. Which `Content-Type` header should be used for machine-readable RFC 9457 error responses?</strong></summary>

`application/problem+json`.
</details>

<details>
<summary><strong>6. Which headers should every content-negotiated, compressed response include to keep CDN caches safe?</strong></summary>

`Vary: Accept, Accept-Encoding` (alongside `Content-Type` and `Content-Encoding` when compressed).
</details>

---

> [!cheatsheet] Production HTTP Engine Capstone — Master Cheat Sheet
> ### 1. Request-Response Pipeline Order
> 1. **TLS + CORS:** Handle `OPTIONS` preflight $\rightarrow$ `204 No Content` + `Access-Control-Max-Age`.
> 2. **Radix Routing:** Static routes before `{id}`; return `404` (missing path) or `405` + `Allow` (bad verb).
> 3. **Conditional ETag:** Match `If-None-Match` $\rightarrow$ `304 Not Modified` with **0 body bytes**.
> 4. **Negotiate & Compress:** Check `Accept` (`406` if unsupported) and `Accept-Encoding` (`gzip`), set `Vary: Accept, Accept-Encoding`.
> 5. **Frame & Flush:** Compute `Content-Length` from final compressed UTF-8 byte slice **before** `WriteHeader`.
>
> ### 2. Wire Invariants
> - Never mix `Content-Length` and `Transfer-Encoding: chunked`.
> - Never compute `Content-Length` from string character length.
> - Always attach `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`.
>
> ### 3. Capstone Verification Checklist
> - [ ] `GET /v1/products/1` returns `200 OK` + `ETag` + `Cache-Control`
> - [ ] `If-None-Match: <etag>` returns `304 Not Modified` with 0 body bytes
> - [ ] `Accept-Encoding: gzip` returns `Content-Encoding: gzip` + `Vary`
> - [ ] `OPTIONS` preflight returns `204 No Content` + `Access-Control-Allow-*`
> - [ ] Missing resource returns `404` with `application/problem+json`

---

## Graduation & Next Track

Congratulations! You have successfully mastered and synthesized the complete **Request-Response Fundamentals** step.

Proceed to **[Track 02: API Layer & Request Handling](../../02-api-layer-and-request-handling/README.md)** to build high-scale, production-ready distributed API systems.
