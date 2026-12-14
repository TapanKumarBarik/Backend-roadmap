# Module 08: Content Negotiation and Compression

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 9 of 14** · Prerequisites: [Module 07: HTTP/1.1 vs HTTP/2 vs HTTP/3](../07-http-1-1-vs-2-vs-3/README.md)

> [!sixty]
> 1. **One URL, multiple representations.** `Accept`, `Accept-Encoding`, and `Accept-Language` (with `q`-factors) let one endpoint serve JSON, CSV, Protobuf, or localized text without duplicating routes.
> 2. **Always emit `Vary` for every negotiated request header.** Omitting `Vary: Accept-Encoding, Accept` causes CDNs to serve gzipped binary or the wrong language/format to subsequent clients.
> 3. **Compress text over ~1 KB; never compress binary media.** Gzip/Brotli/Zstd shrink JSON/HTML/CSV by 70–90%, but waste 100% CPU and inflate JPEGs, PNGs, MP4s, and tiny `<1 KB` payloads.
> 4. **Choose Brotli for static assets, Zstd for internal services, Gzip as universal fallback.** Brotli (`br`) achieves the highest ratio, Zstd (`zstd`) gives ultra-fast throughput, and Gzip works everywhere.
> 5. **Guard against BREACH on compressed HTTPS.** Never compress dynamic HTML responses that reflect user input alongside secrets (such as CSRF tokens) in the same body.

## Roadmap

Content negotiation and HTTP compression cut egress bandwidth by up to 90%, but misconfiguring `Vary`, compression thresholds, or binary MIME filters can melt proxy CPUs or corrupt CDN caches.

After this lecture you will be able to:
- Negotiate media types, encodings, and locales using `Accept*` headers, `q`-factors, and `406 Not Acceptable`.
- Select between `br`, `zstd`, and `gzip` and enforce minimum payload thresholds (`>= 1024` bytes) and text-only MIME allowlists.
- Prevent CDN cache poisoning and BREACH side-channel leaks with `Vary` headers and secret isolation.
- Implement content negotiation and Gzip compression in Go, Node.js/Express, and Python/FastAPI.

> [!key]
> Content negotiation decouples resource identity (URI) from wire representation (`Content-Type`, `Content-Encoding`, `Content-Language`), while `Vary` keeps shared caches safe and text-only `>= 1 KB` compression protects CPU.

## Why This Matters

A single backend resource (such as `/v1/reports/monthly`) rarely serves only one client type. A web dashboard requires JSON, an automated reporting pipeline requests CSV, an internal high-scale microservice expects binary Protocol Buffers, and a browser requests localized English or French.

**Content Negotiation** is the mechanism by which clients and servers establish this agreement per-request without creating fragmented URLs (`/reports.json`, `/reports.csv`).
* **Massive Bandwidth Reductions:** Gzip, Brotli (`br`), and Zstandard (`zstd`) shrink repetitive text data (JSON, HTML, CSV) by **70% to 90%**, slashing cloud network egress costs and cutting mobile load times.
* **Localization & Multi-Tenancy:** `Accept-Language` headers allow APIs to localize notification messages, error details, and currency formatting dynamically.
* **The `Vary` Header Invariant:** Whenever content negotiation or compression is active, omitting `Vary: Accept-Encoding, Accept` causes shared caches (CDNs) to serve compressed binary garbage or the wrong language to subsequent users.

> [!NOTE]
> **The Golden Rule:** Always enable compression for text formats (JSON, HTML, CSS, SVG) exceeding $1\text{KB}$, **never** compress binary media (JPEG, PNG, MP4, Zip), and always pair negotiated responses with `Vary: Accept-Encoding`.

---

## The Mental Model: Content Negotiation Handshake

> [!model]
> Think of content negotiation as **ordering at an international restaurant**: the dish (`URI`) stays the same, while the client specifies language (`Accept-Language`), plating format (`Accept`), and packaging (`Accept-Encoding`), and the kitchen labels the box (`Content-Type`, `Content-Encoding`, `Vary`) so waiters never hand the wrong box to the next table.

> [!pitfall]
> **Enabling `gzip_types *` or compressing payloads under 1 KB.** Already-compressed binaries (JPEG, PNG, MP4, Zip) burn CPU without shrinking, and tiny 20-byte JSON responses actually grow larger because Gzip adds an 18-byte header/CRC32 footer.

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client
    participant Origin as API Server

    Client->>Origin: GET /v1/analytics<br/>Accept: json, csv#59;q=0.5<br/>Enc: br, gzip | Lang: fr
    Note over Origin: Picks JSON + fr + Brotli (br)
    Origin-->>Client: 200 OK (Enc: br, Vary: Accept*)<br/>[Brotli JSON: 14 KB]
```

---

## 1. Quick Reference: Header Taxonomy & Compression Algorithms

### The Paired Negotiation Headers

| Client Request Header | Server Response Header | Dimension Negotiated | Example Values |
| :--- | :--- | :--- | :--- |
| **`Accept`** | **`Content-Type`** | MIME Data Format | `application/json`, `application/x-protobuf`, `text/csv` |
| **`Accept-Encoding`** | **`Content-Encoding`** | Compression Algorithm | `br`, `gzip`, `zstd`, `deflate` |
| **`Accept-Language`** | **`Content-Language`** | Natural Language & Locale | `en-US`, `es-ES`, `de;q=0.8` |
| **`Accept-Charset`** | `Content-Type: ...; charset=utf-8` | Character Encoding | `utf-8`, `iso-8859-1` |

### Understanding Quality Values (`q-factor`)
Clients use `;q=` (ranging from `0.0` to `1.0`, default `1.0`) to rank preferred representations:
```http
Accept: application/json;q=1.0, text/csv;q=0.8, */*;q=0.1
```
* `q=1.0`: Highest priority (JSON preferred).
* `q=0.8`: Secondary fallback (CSV accepted).
* `q=0.1`: Last resort (Any format).
* `q=0.0`: Explicitly forbidden. If the server can only produce this format, it should return **`406 Not Acceptable`**.

### Compression Algorithm Face-Off

| Algorithm | Header Token | Compression Ratio (JSON) | Compression Speed | Production Recommendation |
| :--- | :--- | :---: | :---: | :--- |
| **Brotli** | `br` | **Highest** (~85–92%) | Moderate to Slow | **Gold standard for static assets** (pre-compressed) and modern browser HTTPS traffic. |
| **Gstandard (Zstd)** | `zstd` | **Very High** (~84–90%) | **Ultra-Fast** | Ideal for high-throughput internal microservice-to-microservice traffic. |
| **Gzip** | `gzip` | High (~75–85%) | Fast | **Universal default fallback**; supported by 100% of HTTP clients, SDKs, and IoT runtimes. |
| **Deflate** | `deflate` | Medium (~70–80%) | Fast | **Legacy / Deprecated**; historical zlib header discrepancies make it unreliable. |

---

## 2. Production War Story: The BREACH Attack on Compressed HTTPS

```mermaid
sequenceDiagram
    actor Attacker as Attacker (MITM)
    actor Victim as Bank User
    participant Bank as Bank (HTTPS+Gzip)

    Attacker->>Victim: Injects probe: /search?q=secret_a
    Victim->>Bank: GET /search?q=secret_a (Cookie: secret_99)
    Bank-->>Victim: Encrypted Gzip (1,248 bytes - no match)
    Attacker->>Victim: Injects probe: /search?q=secret_9
    Victim->>Bank: GET /search?q=secret_9 (Cookie: secret_99)
    Bank-->>Victim: Encrypted Gzip (1,240 bytes - smaller!)
    Note over Attacker: Payload shrank -> '9' is right! Repeats byte-by-byte
```

### The Incident
In 2013, security researchers demonstrated the **BREACH** (Browser Reconnaissance and Exfiltration via Adaptive Compression of Hypertext) attack against major banks and SaaS providers using HTTPS. Despite TLS encryption being cryptographically unbroken, attackers stole sensitive session tokens in seconds.

### The Root Cause
1. HTTP responses used Gzip/Deflate compression over TLS.
2. The web application reflected user-controlled input (e.g. `?search=...`) in the same HTML page containing a secret secret token (e.g. CSRF token or API key).
3. The DEFLATE compression algorithm replaces repeated string occurrences with pointers. When the attacker's reflected probe matches characters of the secret token, the overall response body **compresses into fewer bytes**.
4. By measuring the length of encrypted TLS packets, the attacker exfiltrated the secret character-by-character.

### The Fix
1. Separate secrets from user-reflected input.
2. Mask CSRF tokens with random nonces (XOR masks) on every page render.
3. Disable HTTP compression specifically for dynamic HTML pages containing sensitive user credentials.

---

## 3. Production War Story: The Double-Compression CPU Meltdown

```mermaid
sequenceDiagram
    actor Users as 10k Mobile Users
    participant Edge as Nginx Proxy
    participant Origin as S3 Storage

    Note over Edge: Misconfig: gzip_types * (compresses all!)
    Users->>Edge: GET /banner_4k.jpg (4.2 MB JPEG)
    Edge->>Origin: Fetch raw JPEG
    Origin-->>Edge: 4.2 MB JPEG
    Note over Edge: Gzips already-compressed JPEG -> CPU 100%, 4.21 MB!
    Edge-->>Users: 504 Gateway Timeout
```

### The Incident
A media streaming company updated their reverse proxy configuration to optimize bandwidth, adding `gzip_types *;` to compress all server responses. Within 5 minutes of deploying, proxy CPU utilization spiked to 100%, request latency climbed from $20\text{ms}$ to $3500\text{ms}$, and multiple server instances crashed from kernel thread starvation.

### The Root Cause
Binary file formats—such as JPEG, PNG, MP4, WebP, and Zip files—are **already compressed using entropy encoding**. Attempting to pass pre-compressed binary data through Gzip or Brotli consumes immense CPU cycles and often **increases** the resulting file size due to compression header overhead.

### The Fix
Strictly limit compression to text and structured serialization media types with a minimum size threshold:
```nginx
gzip on;
gzip_min_length 1024; # Skip payloads smaller than 1 KB
gzip_types
    application/json
    application/javascript
    text/css
    text/plain
    text/xml
    image/svg+xml;
```

---

## 4. Multi-Language Implementation: Content Negotiation & Compression

### Go (`net/http`)
Production content negotiation with automatic Gzip fallback:

```go
package main

import (
	"compress/gzip"
	"encoding/json"
	"encoding/xml"
	"io"
	"net/http"
	"strings"
)

type AnalyticsReport struct {
	XMLName xml.Name `json:"-" xml:"report"`
	Period  string   `json:"period" xml:"period"`
	Visits  int      `json:"visits" xml:"visits"`
	Revenue float64  `json:"revenue" xml:"revenue"`
}

type gzipResponseWriter struct {
	io.Writer
	http.ResponseWriter
}

func (w gzipResponseWriter) Write(b []byte) (int, error) {
	return w.Writer.Write(b)
}

func reportHandler(w http.ResponseWriter, r *http.Request) {
	// 1. Mandatory Vary header whenever content negotiation is used
	w.Header().Set("Vary", "Accept, Accept-Encoding")

	data := AnalyticsReport{
		Period:  "2026-Q3",
		Visits:  128500,
		Revenue: 49200.50,
	}

	// 2. Negotiate Media Type (Accept)
	accept := r.Header.Get("Accept")
	var contentType string
	var serialized []byte
	var err error

	if strings.Contains(accept, "application/xml") {
		contentType = "application/xml"
		serialized, err = xml.MarshalIndent(data, "", "  ")
	} else if strings.Contains(accept, "application/json") || strings.Contains(accept, "*/*") {
		contentType = "application/json"
		serialized, err = json.Marshal(data)
	} else {
		// Client explicitly requested unsupported format
		http.Error(w, "Not Acceptable: Supported formats are JSON, XML", http.StatusNotAcceptable)
		return
	}

	if err != nil {
		http.Error(w, "Serialization error", http.StatusInternalServerError)
		return
	}

	// 3. Negotiate Compression (Accept-Encoding)
	encodings := r.Header.Get("Accept-Encoding")
	w.Header().Set("Content-Type", contentType)

	if strings.Contains(encodings, "gzip") && len(serialized) > 100 {
		w.Header().Set("Content-Encoding", "gzip")
		w.WriteHeader(http.StatusOK)
		gz := gzip.NewWriter(w)
		defer gz.Close()
		gz.Write(serialized)
		return
	}

	w.WriteHeader(http.StatusOK)
	w.Write(serialized)
}
```

### Node.js / Express
```typescript
import express, { Request, Response } from 'express';
import compression from 'compression';

const app = express();

// Apply production compression filter (skip small payloads and binaries)
app.use(compression({
  threshold: 1024, // Only compress responses > 1 KB
  filter: (req: Request, res: Response) => {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  }
}));

app.get('/api/report', (req: Request, res: Response) => {
  res.setHeader('Vary', 'Accept, Accept-Encoding');

  const report = {
    period: '2026-Q3',
    status: 'finalized',
    active_users: 85200
  };

  // Express built-in content negotiation
  res.format({
    'application/json': () => {
      res.json(report);
    },
    'text/csv': () => {
      res.type('text/csv').send('period,status,active_users\n2026-Q3,finalized,85200');
    },
    default: () => {
      res.status(406).send('Not Acceptable');
    }
  });
});
```

### Python (FastAPI)
```python
from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.gzip import GZipMiddleware
import json

app = FastAPI()

# Add automatic GZip compression for responses > 1000 bytes
app.add_middleware(GZipMiddleware, minimum_size=1000)

REPORT = {"quarter": "Q3", "active_nodes": 450, "bandwidth_gb": 9820}

@app.get("/api/metrics")
async def get_metrics(request: Request, response: Response):
    response.headers["Vary"] = "Accept, Accept-Encoding"
    accept = request.headers.get("accept", "application/json")

    if "application/json" in accept or "*/*" in accept:
        return REPORT
    elif "text/plain" in accept:
        return Response(content="nodes=450 bandwidth=9820", media_type="text/plain")
    else:
        return Response(
            content="Unsupported Media Type. Acceptable: application/json, text/plain",
            status_code=status.HTTP_406_NOT_ACCEPTABLE
        )
```

---

## Practice Labs & Active Recall

### Guided Lab 1: Measure Compressed vs. Uncompressed Wire Bytes

> [!exercise]
> **Goal:** Compare uncompressed (`identity`) vs. `gzip` transfer sizes against a real JSON API.
>
> **Inputs:**
> ```bash
> curl -s -w 'Uncompressed: %{size_download} bytes\n' \
>   -H "Accept-Encoding: identity" \
>   -o /dev/null https://api.github.com/events
>
> curl -s -w 'Gzipped:      %{size_download} bytes\n' \
>   -H "Accept-Encoding: gzip" \
>   -o /dev/null https://api.github.com/events
> ```
>
> **Expected Output:**
> ```text
> Uncompressed: 82410 bytes
> Gzipped:      12180 bytes
> ```
> *(Exact byte counts vary with live events, but Gzip typically cuts transfer size by ~80%.)*
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> `Accept-Encoding: identity` requests raw bytes, whereas `Accept-Encoding: gzip` enables compressed transfer. Notice that `curl` does not decompress automatically unless `--compressed` is passed, so `%{size_download}` reports the actual wire bytes saved.
> </details>

### Guided Lab 2: Verify `406 Not Acceptable` & `Vary` Headers

> [!exercise]
> **Goal:** Confirm that an API rejects unsupported `Accept` media types with `406` and advertises `Vary`.
>
> **Inputs:**
> ```bash
> curl -s -i -H "Accept: application/x-unsupported-format" https://httpbin.org/status/406 | grep "HTTP/"
> curl -s -I -H "Accept-Encoding: gzip" https://api.github.com/ | grep -iE "(content-encoding|vary)"
> ```
>
> **Expected Output:**
> - First command returns `HTTP/1.1 406 Not Acceptable` (or `HTTP/2 406`).
> - Second command prints `vary: Accept, Authorization, Cookie, X-GitHub-OTP`.
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> When no representation satisfies the client's `Accept` header, the server returns `406 Not Acceptable` rather than silently sending an unexpected format. Any response whose body varies by request headers must include those header names in `Vary`.
> </details>

### Spot the Bug Challenge

> [!exercise]
> **Buggy Nginx Config:** A team tries to maximize bandwidth savings on their media CDN:
> ```nginx
> gzip on;
> gzip_types *;
> gzip_min_length 0;
> ```
> Proxy CPU jumps to 100% and 20-byte health-check responses grow to 45 bytes. What are the two bugs, and how do you fix them?
>
> <details>
> <summary><strong>Click to reveal the fix</strong></summary>
>
> **Bugs:**
> 1. `gzip_types *` compresses already-compressed binary formats (JPEG, PNG, MP4, Zip), burning CPU for zero or negative savings.
> 2. `gzip_min_length 0` compresses tiny payloads (`{"status":"ok"}`), where Gzip's 18-byte header/trailer makes the response larger.
>
> **Fix:** Restrict `gzip_types` to text/structured formats and set `gzip_min_length 1024;`:
> ```nginx
> gzip on;
> gzip_min_length 1024;
> gzip_types application/json application/javascript text/css text/plain text/xml image/svg+xml;
> ```
> </details>

### What Breaks at 10x Scale? & Trace

At 10x API egress (e.g., 10 Gbps -> 100 Gbps of JSON and static assets):
1. **Dynamic Brotli Level-11 Bottleneck:** Running Brotli at maximum compression (`level 11`) dynamically per request is ~10x slower than Gzip and saturates proxy CPU cores under load.
2. **Optimal Scale Trace:** `Static Assets (CI/CD)` -> pre-compressed at build time with `br` level 11 (`.js.br`) and served at 0% CPU; `Dynamic JSON APIs` -> compressed on the fly with `gzip` (level 4–6) or `zstd` (level 3) for payloads `>= 1024` bytes with `Vary: Accept-Encoding`.

### When to Use vs. When NOT to Use

| Mechanism / Algorithm | Use When | Do NOT Use When |
| :--- | :--- | :--- |
| **Brotli (`br`)** | Pre-compressed static web assets (JS, CSS, SVG, HTML) over HTTPS | High-QPS dynamic API responses at level 11 (too CPU-expensive) |
| **Zstandard (`zstd`)** | High-throughput internal microservices or modern clients needing fast + high ratio | Legacy clients/IoT devices that only understand `gzip` |
| **Gzip (`gzip`)** | Universal fallback for dynamic JSON/text payloads `>= 1 KB` | Payloads `< 1 KB` or binary files (`jpg`, `png`, `mp4`, `zip`) |
| **`Accept` + `406`** | Single resource URI serving JSON, CSV, or XML to different consumers | Public web pages where browsers send `*/*` and expect HTML |

### Explain Out Loud in 60s

1. **Why does compressing a 21-byte JSON payload like `{"status":"ok"}` make it larger?**
<details>
<summary><strong>60-second answer</strong></summary>
Gzip adds mandatory framing metadata—a 10-byte header and an 8-byte CRC32/length footer—and DEFLATE cannot find repeated substrings in 21 bytes. The result inflates from 21 bytes to ~45 bytes, which is why production servers set `gzip_min_length 1024`.
</details>

2. **What is the difference between `Content-Encoding` and `Transfer-Encoding`?**
<details>
<summary><strong>60-second answer</strong></summary>
`Content-Encoding` (e.g., `gzip`, `br`) is an end-to-end property of the resource representation itself and stays intact across proxies and caches. `Transfer-Encoding` (e.g., `chunked`) is a hop-by-hop wire framing mechanism between two adjacent nodes to stream a body without a known `Content-Length`.
</details>

3. **How does the BREACH attack exploit HTTP compression over HTTPS, and how do you mitigate it?**
<details>
<summary><strong>60-second answer</strong></summary>
If a compressed HTTPS response contains both attacker-controlled reflected input and a secret token, the attacker can probe guesses and observe encrypted packet sizes: matching characters compress into fewer bytes. Mitigate by masking CSRF tokens with per-request random nonces or disabling compression on pages that reflect user input alongside secrets.
</details>

---

## Interview questions

> [!interview]
> **Why should you never configure `gzip_types *` on an Nginx or Envoy proxy?**  
> Binary media formats (JPEG, PNG, MP4, Zip) are already entropy-compressed. Re-compressing them burns 100% CPU for zero savings and often increases payload size. Always restrict compression to text/structured MIME types (`application/json`, `text/css`, `image/svg+xml`) above 1 KB.

> [!interview]
> **A multi-lingual news site uses `Accept-Language` and deploys a CDN. Users in Madrid start seeing English pages and users in London see Spanish pages. Why?**  
> The origin omitted `Vary: Accept-Language`. Without `Vary`, the CDN keys the cache solely by URL and serves whichever language warmed the edge cache first to all subsequent regions.

> [!interview]
> **How do `Content-Encoding` and `Transfer-Encoding: chunked` interact on the wire?**  
> They are orthogonal: `Content-Encoding: gzip` describes how the payload bytes are compressed end-to-end, while `Transfer-Encoding: chunked` describes how those compressed bytes are framed hop-by-hop in HTTP/1.1 when the total length is not known upfront.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Content Negotiation & Compression Quiz](/practice/quizzes/backend-rr-content-negotiation-compression/).

<details>
<summary><strong>1. Which status code should a server return if it cannot produce any media type allowed by the client's `Accept` header?</strong></summary>

`406 Not Acceptable`.
</details>

<details>
<summary><strong>2. In `Accept: application/json;q=1.0, text/csv;q=0.5`, what does `q=0.5` mean?</strong></summary>

A relative quality/preference weight (`0.0` to `1.0`) indicating `text/csv` is acceptable as a lower-priority fallback after `application/json`.
</details>

<details>
<summary><strong>3. Why do production proxies set `gzip_min_length 1024`?</strong></summary>

Payloads under ~1 KB gain little from DEFLATE and can actually grow larger due to Gzip's 18-byte header/CRC32 overhead.
</details>

<details>
<summary><strong>4. Which header must accompany responses that vary by `Accept-Encoding` or `Accept-Language` behind a CDN?</strong></summary>

`Vary: Accept-Encoding, Accept-Language` so the CDN partitions cache keys by those request headers.
</details>

<details>
<summary><strong>5. Which compression algorithm is best suited for pre-compressed static assets (`app.js`, `styles.css`)?</strong></summary>

Brotli (`br`), which achieves the highest compression ratio (~85–92%) when pre-compressed at build time.
</details>

<details>
<summary><strong>6. Which security attack infers secret tokens from compressed HTTPS response lengths?</strong></summary>

BREACH (Browser Reconnaissance and Exfiltration via Adaptive Compression of Hypertext).
</details>

---

> [!cheatsheet] Content Negotiation & Compression — Master Cheat Sheet
> ### 1. Paired Negotiation Headers
> - `Accept` <-> `Content-Type` (MIME format; `q=0.0` forbids, `406` on no match)
> - `Accept-Encoding` <-> `Content-Encoding` (`br`, `zstd`, `gzip`)
> - `Accept-Language` <-> `Content-Language` (`en-US`, `fr`)
>
> ### 2. Compression Rules
> - **Static assets:** Pre-compress with Brotli (`br`) at build time
> - **Dynamic APIs:** Compress text/JSON `>= 1024` bytes with `gzip` or `zstd`
> - **Never compress:** JPEG, PNG, MP4, Zip, or `< 1 KB` payloads
>
> ### 3. Production Checklist
> - [ ] Emit `Vary: Accept-Encoding` (and `Accept` / `Accept-Language` when negotiated)
> - [ ] Set `gzip_min_length 1024` and explicit text MIME types
> - [ ] Protect dynamic pages with secrets against BREACH (mask tokens or disable compression)

---

## Next Step

Now that you have mastered content negotiation and compression, proceed to **[09-tls-ssl-and-https](../09-tls-ssl-and-https/README.md)** to master TLS handshakes, asymmetric vs. symmetric encryption, cipher suites, and certificate validation.
