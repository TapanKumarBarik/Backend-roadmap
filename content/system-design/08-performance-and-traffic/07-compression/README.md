# Lesson 07: Compression

<!-- hero: hld -->
**Track 08: Performance & Traffic · Lesson 7 of 15** · Prerequisites: [Lesson 08: Latency](../../01-core-fundamentals/08-latency/README.md) · [Lesson 06: Batching](../06-batching/README.md)

> [!sixty]
> 1. **Compression is a CPU-for-bytes trade.** It wins when the network or disk is the bottleneck and payloads are repetitive (JSON, HTML, logs, CSV); it loses when origin CPU is scarce or payloads are already compressed.
> 2. **Pick the codec for the job.** Use Brotli (15–20% smaller than gzip on text) or gzip for HTTP responses, zstd for storage/logs/internal RPC, and LZ4/Snappy on ultra-hot paths where CPU is tight.
> 3. **Precompress static assets; keep dynamic compression moderate.** Build-time Brotli level 11 + gzip at the CDN costs zero runtime CPU; dynamic API compression should stay at level ~4–5.
> 4. **Skip incompressible media and tiny bodies.** Never re-compress JPEG, PNG, MP4, or zip, and skip tiny payloads (<~500 B) where framing overhead makes them larger.
> 5. **Watch CPU utilization alongside bytes saved.** Pushing CPU from 40% to 85% creates a $1/(1-\rho)$ queueing cliff that can erase all network transfer savings—and always set `Vary: Accept-Encoding` and beware BREACH over TLS.

> [!TIP]
> **Free PDF Notes:** [Download SD-J-007.pdf](/notes/system-design/SD-J-007.pdf) · [Phase 3, Caching Scaling & Traffic (PDF)](/notes/system-design/Phase3_Caching_Scaling_Traffic_Notes.pdf)

## Roadmap

Compressing HTTP responses, logs, and storage blocks can cut egress and transfer time by 5–10x—or torch origin CPU and worsen $p_{99}$ if applied blindly.

After this lecture you will be able to:
- Calculate whether compression breaks even using link bandwidth $B$, compression ratio $R$, and CPU encode/decode cost.
- Choose between gzip, Brotli, zstd, and LZ4/Snappy for web APIs, static assets, logs, and internal RPC.
- Configure HTTP content negotiation (`Accept-Encoding`, `Content-Encoding`, `Vary: Accept-Encoding`) and CDN/edge offloading.
- Avoid common compression traps: double-compressing media, inflating tiny payloads, hitting CPU saturation cliffs, and BREACH side-channel leaks.

> [!key]
> Compression spends CPU to shrink data—it wins when the network or disk is the bottleneck and the data is repetitive (JSON, HTML, logs, CSV); use Brotli or gzip for HTTP text, precompress static files, zstd for storage/internal traffic; skip already-compressed data and tiny payloads.

> [!model]
> **The Break-Even Equation:** Compression only helps end-to-end latency when network time saved $\frac{S}{B}(1 - 1/R)$ exceeds the extra encode + decode CPU time. On a 1 MB/s mobile link, shrinking a 2 MB JSON payload 8x saves 1.75s—on a 1 GB/s datacenter link, it saves only 1.75 ms, so high compression levels can easily cost more CPU than they save.

---

## 1. What Compression Is, and What It Isn't

Your API returns a $2\text{ MB}$ JSON product list. Mobile users on slow networks wait seconds. Turn on compression and it becomes $\sim 200\text{ KB}$. But compression costs CPU—and sometimes it is not worth it at all.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Compression** | Spend CPU to encode fewer bytes | `Content-Encoding: br` on JSON |
| **Compression ratio** | Original size / compressed size | $2000/215 \approx 9.3\times$ |
| **Precompression** | Compress once at build time | `app.js.br` served by CDN |
| **Already compressed** | Entropy already low | JPEG, PNG, video, zip — skip |

### Why It Matters
Fewer bytes cut transfer time and egress cost; on slow links this dominates. On CPU-bound origins, high levels can *worsen* $p_{99}$.

---

## 2. Anatomy: Codecs & Negotiation

| Algorithm | Strength | Best For |
| :--- | :--- | :--- |
| **gzip** | Universal client support; decent ratio | Default HTTP |
| **Brotli** | $15\text{–}20\%$ smaller than gzip on text | HTTP text, static assets |
| **zstd** | Very fast; excellent ratio | Storage, logs, internal traffic |
| **LZ4 / Snappy** | Lower ratio; extremely fast | Hot paths where CPU is scarce |

```
2 MB JSON (illustrative): uncompressed 2000KB | gzip-6 260KB | brotli-5 215KB | zstd-3 240KB
```

HTTP: client sends `Accept-Encoding: br, gzip`; server replies `Content-Encoding`.

> [!pitfall]
> **Bytes Down, $p_{99}$ Up:** If outbound bytes drop while $p_{99}$ latency climbs, you are on the wrong side of the CPU-for-bytes trade—maxing out gzip/Brotli levels can push origin CPU into a $1/(1-\rho)$ queueing cliff. Track **origin CPU**, **compression time**, **encoded bytes**, and **TTFB/transfer**, and exclude incompressible `Content-Type`s.

---

## 3. Mathematical Model: When Compression Wins

Transfer time dominated by bandwidth $B$ and size $S$:

$$T_{\text{net}} \approx \frac{S}{B} \qquad T_{\text{total}} \approx T_{\text{cpu,comp}} + \frac{S/R}{B} + T_{\text{cpu,decomp}}$$

Compression wins when savings in $\frac{S}{B}(1-1/R)$ exceed extra CPU time.

| Link | $S=2\text{ MB}$ | $R=8$ | Bytes saved time @ $1\text{ MB/s}$ | CPU budget to break even |
| :--- | :---: | :---: | :---: | :--- |
| Mobile ~1 MB/s | 2.0s | 0.25s | **1.75s saved** | Large — compress |
| DC 1 GB/s | 2ms | 0.25ms | 1.75ms | Only cheap levels |
| Tiny 500 B | negligible | — | overhead may grow size | Skip |

| Utilization after enabling max gzip | Latency multiplier risk |
| :---: | :--- |
| $40\% → 85\%$ CPU | Queueing $\frac{1}{1-\rho}$ can dominate byte savings |

---

## 4. Metrics & Levels

| Level strategy | Use |
| :--- | :--- |
| Dynamic gzip/br ~4–6 | Online API responses |
| Static br 11 + gzip | Build-time assets |
| zstd 3–6 | Logs, backups, internal RPC |

### Worked Example
gzip levels on the same JSON: higher levels squeeze a bit more but CPU climbs steeply—diminishing returns.

---

## 5. Compounding: Fleet-Wide CPU

If every pod compresses at level 9:

$$\rho_{\text{new}} \approx \rho_{\text{old}} + \lambda \cdot C_{\text{level9}}$$

At high RPS, compression CPU alone can push the fleet past the $70\%$ headroom cliff even as wire bytes drop $70\%$.

---

## 6. Numbers Every Engineer Must Know

| Fact | Order | Implication |
| :--- | :---: | :--- |
| Text ratio | often $5\text{–}10\times$ | Worth it on WAN |
| Images/video | $\sim 1\times$ | Wasted CPU |
| Min size threshold | ~1 KB | Below: skip |
| CDN offload | edge CPU | Spare origins |
| Parquet columns | $10\times+$ | Storage + scan I/O |
| BREACH | size oracle | Don't compress secrets + attacker input |

---

## 7. Protocol Deep Dive: Edge vs Origin

```mermaid
sequenceDiagram
    participant Browser
    participant CDN
    participant Origin

    Browser->>CDN: GET /api + Accept-Encoding: br
    alt precompressed or edge compress
        CDN-->>Browser: Content-Encoding: br
    else origin compress
        CDN->>Origin: request
        Origin-->>CDN: gzip/br body
        CDN-->>Browser: encoded body
    end
```

```nginx
gzip on;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_types application/json text/css application/javascript;
gzip_static on;  # serve file.js.gz if present
# brotli on; brotli_comp_level 5; brotli_static on;
```

---

## 8. Hierarchical Budgets & Sizing

| Slice | Budget | Control |
| :--- | :--- | :--- |
| Dynamic compress CPU | $< 10\%$ of request CPU | Level ≤ 5; CDN offload |
| Static asset encode | build time only | br11 + gzip |
| Skip list | images/video/zip | `gzip_types` allowlist |
| Min length | ≥ 1 KB | `gzip_min_length` |
| Cache correctness | required | `Vary: Accept-Encoding` |

---

## 9. Top Mitigations

1. **Brotli/gzip at CDN** for public HTTP.
2. **Precompress static** at highest level once.
3. **zstd** for logs/storage/internal.
4. **Low/medium levels** for dynamic origin compression.
5. **Skip incompressible + tiny**; watch BREACH.
6. **Measure** CPU, bytes, latency before/after.

---

## 10. Production War Story (SEV-1): Compressing on the Origin

- **Impact:** gzip level 9 on all responses; CPU $40\% → 85\%$; $p_{99}$ worsened despite $70\%$ fewer bytes; images re-compressed uselessly.
- **Fix:** Level 4; exclude media; move to CDN + precompress static; compare CPU/bytes/latency.

```mermaid
sequenceDiagram
    participant API
    participant CPU
    participant Client

    Client->>API: Accept-Encoding: gzip
    API->>CPU: gzip -9 every response incl images
    Note over CPU: 40% → 85%
    API-->>Client: fewer bytes, higher p99
```

**Lesson:** Check you are on the right side of the CPU-for-bytes trade.

---

## 11. Multi-Language Production Code Tabs

````carousel
```go
// Go: gzip responses with threshold; skip incompressible types
package main

import (
	"compress/gzip"
	"io"
	"net/http"
	"strings"
)

func maybeGzip(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
			next.ServeHTTP(w, r)
			return
		}
		w.Header().Add("Vary", "Accept-Encoding")
		gz := gzip.NewWriter(w)
		defer gz.Close()
		w.Header().Set("Content-Encoding", "gzip")
		next.ServeHTTP(&gzipWriter{Writer: gz, ResponseWriter: w}, r)
	})
}

type gzipWriter struct {
	io.Writer
	http.ResponseWriter
}

func (g *gzipWriter) Write(b []byte) (int, error) { return g.Writer.Write(b) }
```
<!-- slide -->
```typescript
// TypeScript: negotiate encoding; prefer precompressed static
import { createGzip, constants } from "zlib";
import { pipeline } from "stream/promises";

export function shouldCompress(type: string, length: number) {
  if (length < 1024) return false;
  if (/image\/|video\/|zip|octet-stream/i.test(type)) return false;
  return /json|text|javascript|css/i.test(type);
}

// Dynamic: gzip level 5; static: serve .br/.gz built at CI
export async function gzipJson(body: Buffer) {
  const gzip = createGzip({ level: 5 });
  // pipeline into response...
  return gzip;
}
```
<!-- slide -->
```python
# Python: level sweep + HTTP negotiation awareness
import gzip, json, time

data = json.dumps(products).encode()
for level in (1, 6, 9):
    t = time.perf_counter()
    out = gzip.compress(data, compresslevel=level)
    print(level, len(out), f"{(time.perf_counter()-t)*1000:.0f} ms")

# Prefer CDN/brotli for browsers; zstd for logs:
# import zstandard as zstd; zstd.ZstdCompressor(level=3).compress(data)
```
<!-- slide -->
```csharp
// C#: Response compression with MIME allowlist (ASP.NET)
using Microsoft.AspNetCore.ResponseCompression;

builder.Services.AddResponseCompression(opts =>
{
    opts.EnableForHttps = true;
    opts.MimeTypes = ResponseCompressionDefaults.MimeTypes.Concat(
        new[] { "application/json", "application/javascript" });
    opts.Providers.Add<BrotliCompressionProvider>();
    opts.Providers.Add<GzipCompressionProvider>();
});
builder.Services.Configure<GzipCompressionProviderOptions>(o => o.Level = System.IO.Compression.CompressionLevel.Fastest);
// MapStaticAssets / CDN should serve precompressed br for JS/CSS
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
# Check negotiated encoding
curl -sI -H 'Accept-Encoding: br, gzip' https://example.com/app.js | grep -i encoding

# Local gzip ratio/timing
python3 -c "
import gzip,json,time
d=json.dumps({'x':list(range(10000))}).encode()
for lv in (1,6,9):
 t=time.perf_counter(); o=gzip.compress(d,compresslevel=lv)
 print(lv,len(d),len(o),round((time.perf_counter()-t)*1000,1),'ms')
"
```

---

## 13. Common Mistakes to Avoid

1. **Maximum compression level on dynamic responses.**
2. **Compressing images, video, or zips.**
3. **Compressing tiny payloads.**
4. **Compressing secrets alongside user input (BREACH).**
5. **Missing `Vary: Accept-Encoding`.**
6. **Never measuring CPU vs bytes vs latency.**
7. **Doing heavy compression on already CPU-bound origins.**
8. **Forgetting precompressed static at the CDN.**

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Compression ratio** | Original size divided by compressed size. |
| **gzip** | Universal DEFLATE-based codec. |
| **Brotli** | Google codec; excellent for web text. |
| **zstd** | Fast codec with high ratio (Meta). |
| **Accept-Encoding** | Request header listing codecs. |
| **Content-Encoding** | Response header naming the codec used. |
| **Precompression** | Compress at build time. |
| **Parquet** | Columnar format that compresses well. |
| **BREACH** | Attack inferring secrets from compressed sizes. |
| **Vary** | Tells caches which request headers change the response. |

---

## 15. System Design Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: When is compression not worth it? [BASIC]</strong></summary>

**Answer:**
When data is already compressed, payloads are tiny, the server is CPU-bound, or secrets mix with attacker-controlled input over HTTPS (BREACH risk).
</details>

<details>
<summary><strong>Q2: How do you choose an algorithm? [BASIC]</strong></summary>

**Answer:**
Brotli or gzip for HTTP text (precompress static at high level); zstd for storage and internal traffic; LZ4/Snappy when CPU is the limit.
</details>

<details>
<summary><strong>Q3: How does HTTP negotiate compression? [BASIC]</strong></summary>

**Answer:**
The client sends `Accept-Encoding`; the server replies with `Content-Encoding` and should send `Vary: Accept-Encoding`.
</details>

<details>
<summary><strong>Q4: What does compression trade? [BASIC]</strong></summary>

**Answer:**
CPU on both ends for fewer bytes on the network or disk.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: A 2 MB JSON response is slow on mobile. [SCENARIO]</strong></summary>

**Answer:**
Enable Brotli/gzip (ideally at the CDN) and also shrink the payload (pagination/field selection).
</details>

<details>
<summary><strong>Q6: Static JS and CSS delivery. [SCENARIO]</strong></summary>

**Answer:**
Precompress at build with Brotli level 11 and gzip; serve with correct `Content-Encoding` and `Vary`.
</details>

<details>
<summary><strong>Q7: Logs and backups are huge. [SCENARIO]</strong></summary>

**Answer:**
Use zstd (and Parquet for columnar analytics) to cut storage and scan I/O.
</details>

<details>
<summary><strong>Q8: CPU rose after enabling compression. [SCENARIO]</strong></summary>

**Answer:**
Lower levels, offload to CDN, skip incompressible types, and re-measure $p_{99}$.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Why can compression make a small response bigger? [TRICKY]</strong></summary>

**Answer:**
Headers and codec dictionary/framing overhead can exceed savings on tiny bodies.
</details>

<details>
<summary><strong>Q10: What is BREACH? [TRICKY]</strong></summary>

**Answer:**
An attack that infers secrets from the compressed size of responses when attacker input is reflected alongside them over TLS.
</details>

<details>
<summary><strong>Q11: Why higher levels give diminishing returns? [TRICKY]</strong></summary>

**Answer:**
Ratio gains flatten while CPU time grows steeply—bad for dynamic paths.
</details>

<details>
<summary><strong>Q12: Can compression speed up disk reads? [TRICKY]</strong></summary>

**Answer:**
Yes—fewer bytes read from disk; decompression is often faster than the I/O saved.
</details>

---

## Interview questions

> [!interview]
> **Mobile users complain a 2 MB JSON product-list endpoint takes seconds to load, but enabling gzip level 9 on the API servers spiked origin CPU to 85% and worsened $p_{99}$. How do you fix it?**  
> Lower dynamic compression to a moderate level (Brotli/gzip level 4–5), offload compression to the CDN/edge where possible, skip payloads below ~1 KB, and shrink the payload itself via pagination and field selection.

> [!interview]
> **How should you serve static JS/CSS bundles versus application logs and backups?**  
> Precompress static JS/CSS once at build time with Brotli level 11 and gzip, serving them from the CDN with `Content-Encoding` and `Vary: Accept-Encoding` at zero runtime CPU. For logs, backups, and internal RPC, use `zstd` (level 3–6) for high speed and strong compression ratios (plus Parquet for columnar analytics).

> [!interview]
> **What is the BREACH attack, and how does it affect HTTP compression?**  
> BREACH is a side-channel attack over TLS where an attacker who can inject reflected input into a compressed response alongside a secret (e.g., a CSRF token) can infer the secret byte-by-byte by observing changes in the compressed payload length. Mitigate it by disabling HTTP compression on responses that reflect untrusted input alongside secrets, or by masking/randomizing tokens per request.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Compression Quiz](/practice/quizzes/perf-compression/).

<details>
<summary><strong>1. Which HTTP compression codec typically produces 15–20% smaller text responses than gzip?</strong></summary>

Brotli (`br`).
</details>

<details>
<summary><strong>2. Why should you never enable HTTP compression on JPEG, PNG, MP4, or zip responses?</strong></summary>

They are already compressed (high entropy), so running gzip/Brotli wastes origin CPU while achieving virtually zero size reduction—or even slightly expanding the payload.
</details>

<details>
<summary><strong>3. What HTTP header must be included when a server or CDN serves compressed variants based on `Accept-Encoding`?</strong></summary>

`Vary: Accept-Encoding`, so shared caches do not serve a Brotli-compressed body to a client that only supports gzip or uncompressed responses.
</details>

<details>
<summary><strong>4. Why can compressing a 200-byte JSON response actually make it larger?</strong></summary>

Codec headers, framing, and dictionary metadata add fixed byte overhead that can exceed the bytes saved on tiny payloads.
</details>

<details>
<summary><strong>5. Which codec is preferred for logs, backups, and high-throughput internal RPC?</strong></summary>

`zstd` (Zstandard) at moderate levels (3–6), or `LZ4`/`Snappy` when CPU is extremely scarce.
</details>

<details>
<summary><strong>6. How can compression speed up disk reads?</strong></summary>

Fewer compressed bytes are read from disk/storage, and fast decompression (e.g., zstd/LZ4) in RAM is often much faster than the disk I/O time saved.
</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Compression — Master Cheat Sheet
> ### 1. Core Trade-Off
> Spend CPU to shrink bytes; wins when $\frac{S}{B}(1 - 1/R) > T_{\text{cpu,comp}} + T_{\text{cpu,decomp}}$ on repetitive data (JSON, HTML, CSS, logs, CSV).
>
> ### 2. Codec Guide
> - **gzip:** Universal HTTP default (dynamic level ~4–5)
> - **Brotli (`br`):** 15–20% smaller than gzip on web text; precompress static assets at level 11
> - **zstd:** Fast + high ratio for storage, logs, backups, and internal RPC (level 3–6)
> - **LZ4 / Snappy:** Ultra-fast when CPU is scarce on hot paths
>
> ### 3. Guardrails & Headers
> - **Skip:** JPEG/PNG/MP4/zip (already compressed) and tiny bodies (<~500 B–1 KB)
> - **Headers:** Negotiate `Accept-Encoding` → `Content-Encoding` + `Vary: Accept-Encoding`
> - **Security:** Beware **BREACH** when compressing TLS responses with reflected input + secrets
>
> ### 4. Compression Checklist
> - [ ] Offload HTTP compression to CDN/edge and precompress static assets at build time
> - [ ] Cap dynamic compression at moderate levels (~4–5) so CPU doesn't hit a $1/(1-\rho)$ cliff
> - [ ] Exclude incompressible MIME types and tiny payloads
> - [ ] Monitor origin CPU, compression time, bytes out, and $p_{99}$ together

---

## Further Reading & Sources

- MDN — HTTP compression.
- Google — Brotli.
- Meta — Zstandard.

---

## Free PDF Notes

[SD-J-007.pdf](/notes/system-design/SD-J-007.pdf)

---

## Next

Continue with [Lesson 08: Serialization Formats](../08-serialization-formats/README.md) — JSON vs Protobuf vs Avro vs MessagePack.
