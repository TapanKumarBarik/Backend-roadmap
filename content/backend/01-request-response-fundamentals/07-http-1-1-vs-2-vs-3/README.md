# Module 07: HTTP/1.1 vs HTTP/2 vs HTTP/3

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 8 of 14** · Prerequisites: [Module 06: HTTP Caching](../06-http-caching/README.md)

> [!sixty]
> 1. **HTTP semantics never change across versions.** `GET`, `ETag`, `Cache-Control`, and `404` behave identically in HTTP/1.1, HTTP/2, and HTTP/3; only wire framing and transport change.
> 2. **HTTP/1.1 suffers from request-level Head-of-Line (HOL) blocking.** A single TCP socket handles one request/response at a time, forcing browsers to open 6 parallel TCP connections per origin.
> 3. **HTTP/2 multiplexes streams over one TCP connection, but hits TCP HOL blocking.** Under 2–5% cellular packet loss, a single dropped packet stalls every multiplexed stream in the OS TCP receive buffer.
> 4. **HTTP/3 moves to QUIC over UDP to eliminate transport HOL blocking.** Streams recover lost packets independently, handshakes drop to 1-RTT (0-RTT on resume), and 64-bit Connection IDs survive Wi-Fi-to-5G IP changes.
> 5. **Edges terminate HTTP/2 and HTTP/3; backends usually stay HTTP/1.1 or gRPC.** Proxies (Cloudflare, Envoy, ALB) speak `h2`/`h3` to browsers and forward over persistent HTTP/1.1 or gRPC pools inside the VPC.

## Roadmap

Understanding how HTTP/1.1, HTTP/2, and HTTP/3 behave on the wire explains why mobile apps stall on lossy networks and why edge proxies decouple client transport from backend services.

After this lecture you will be able to:
- Contrast HTTP/1.1 ASCII framing, HTTP/2 binary multiplexing + HPACK, and HTTP/3 QUIC + QPACK.
- Diagnose why HTTP/2 can underperform HTTP/1.1 on lossy cellular links due to TCP Head-of-Line blocking.
- Configure `Alt-Svc: h3=":443"` and UDP 443 firewall rules safely without breaking fallback.
- Explain why frontend bundling and domain sharding became anti-patterns after HTTP/2.

> [!key]
> HTTP/2 eliminates application-layer HOL blocking via single-TCP multiplexing, while HTTP/3 (QUIC over UDP) eliminates transport-layer HOL blocking and enables IP-independent connection migration.

> [!NOTE]
> **The Golden Rule:** In production architectures, your backend application code rarely speaks HTTP/2 or HTTP/3 directly. The edge CDN or reverse proxy (Cloudflare, Envoy, AWS ALB) terminates HTTP/2 or HTTP/3 with the client and forwards requests to your internal services via HTTP/1.1 or gRPC.

## Why This Matters

Everything you have learned so far—methods, headers, status codes, and caching rules—is the **semantic layer** of HTTP. The crucial insight: **HTTP semantics are identical across HTTP/1.1, HTTP/2, and HTTP/3.** A `GET` is still a `GET`, an `ETag` operates the same way, and a `404` carries the same meaning.

What changes between versions is purely **how bytes are framed, multiplexed, and transported over the physical wire**:
* **HTTP/1.1 (1997):** Plain-text wire format with persistent TCP keep-alive, but crippled by **request-level Head-of-Line (HOL) blocking** (requests on a single connection must be answered serially in order).
* **HTTP/2 (2015):** Binary framing and true stream **multiplexing** over a single TCP connection, combined with HPACK header compression. However, on lossy mobile networks, it suffers from **TCP-level Head-of-Line blocking** (one dropped packet stalls all multiplexed streams).
* **HTTP/3 (2022):** Replaces TCP with **QUIC over UDP**. Streams are truly independent at the transport layer, handshakes are combined into a fast 0-RTT/1-RTT flow, and connections seamlessly survive network migration (e.g. moving from Wi-Fi to 5G).

---

## The Mental Model: Wire Transport Comparison

> [!model]
> Think of **HTTP/1.1** as a single-lane toll road (one car at a time), **HTTP/2** as a multi-lane highway sharing one drawbridge (if one lane drops a bolt, the whole bridge stops), and **HTTP/3 (QUIC)** as independent ferries (one ferry's delay never blocks the others).

> [!pitfall]
> **Advertising `Alt-Svc: h3=":443"` while blocking UDP port 443 in your cloud security group.** Browsers attempt QUIC over UDP 443 and stall for ~300 ms before falling back to TCP/HTTP/2, degrading p95 latency on every cold connection.

```mermaid
flowchart LR
    H1["HTTP/1.1<br/>(TCP)"] --> H1B["Serial Req/Resp"] --> H1C["Req-Level HOL<br/>(Req 2 blocked)"]
    H2["HTTP/2<br/>(TCP)"] --> H2B["Muxed Streams"] --> H2C["TCP HOL on Drop<br/>(All streams stall)"]
    H3["HTTP/3<br/>(QUIC/UDP)"] --> H3B["Independent Streams"] --> H3C["No HOL Blocking<br/>(Stream 2 & 3 flow)"]

    classDef err fill:#ef4444,stroke:#b91c1c,stroke-width:2px,color:#fff;
    classDef warn fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef ok fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;

    class H1C err;
    class H2C warn;
    class H3C ok;
```

---

## 1. Quick Reference: Comprehensive Comparison Matrix

| Architectural Dimension | HTTP/1.1 | HTTP/2 | HTTP/3 |
| :--- | :--- | :--- | :--- |
| **Wire Protocol** | Human-readable ASCII plain text | Binary framing (`HEADERS`, `DATA` frames) | Binary framing over QUIC frames |
| **Transport Layer** | TCP (Layer 4) | TCP (Layer 4) | **QUIC over UDP** (Layer 4) |
| **Connection Model** | Serial requests per connection | Interleaved multiplexing on 1 TCP socket | Independent multiplexed streams |
| **Request-Level HOL Blocking** | **Yes** (Req 2 waits for Resp 1) | **No** (Streams execute concurrently) | **No** (Streams execute concurrently) |
| **TCP-Level HOL Blocking** | N/A (Serial) | **Yes** (1 dropped packet freezes all streams) | **No** (Each stream has its own loss recovery) |
| **Header Compression** | None (Sent repeatedly in plain text) | **HPACK** (Static & dynamic Huffman tables) | **QPACK** (Out-of-order decompression) |
| **Connection Handshake** | TCP (1 RTT) + TLS 1.3 (1 RTT) = **2 RTT** | TCP (1 RTT) + TLS 1.3 (1 RTT) = **2 RTT** | Combined QUIC + TLS 1.3 = **1 RTT (0-RTT resume)** |
| **Connection Migration** | Breaks on IP change (Wi-Fi $\rightarrow$ Cellular) | Breaks on IP change | **Survives** via 64-bit Connection ID |
| **Negotiation Mechanism** | Default plain HTTP/1.1 | TLS ALPN (`h2`) | `Alt-Svc: h3=":443"` header advertisement |

### HTTP/2 & HTTP/3 Pseudo-Headers
In HTTP/1.1, the request line is plain text (`GET /users HTTP/1.1`). In binary HTTP/2 and HTTP/3, the request line is replaced with standardized **pseudo-headers** that begin with a colon:

```http
:method: GET
:path: /users
:scheme: https
:authority: api.example.com
:status: 200
```

### Latency & Packet-Loss Scale Comparison (50-Asset Page Load, 50ms Base RTT)

| Network Condition | HTTP/1.1 (6 TCP Conns) | HTTP/2 (1 TCP Conn) | HTTP/3 (1 QUIC Conn) | Winner & Why |
| :--- | :--- | :--- | :--- | :--- |
| **0% Packet Loss (Fiber Wi-Fi)** | ~420 ms | ~180 ms | **~145 ms** | **HTTP/3** (1-RTT/0-RTT handshake + full multiplexing) |
| **2% Packet Loss (Subway 4G)** | ~680 ms | ~1,150 ms | **~240 ms** | **HTTP/3** (Independent QUIC streams avoid TCP HOL freeze) |
| **5% Packet Loss (Congested Cell)** | ~1,200 ms | ~2,900 ms | **~410 ms** | **HTTP/3** (HTTP/2 stalls all 50 streams on every drop) |

---

## 2. Production War Story: The 2% Packet Loss Multi-Stream Freeze

```mermaid
sequenceDiagram
    autonumber
    actor Mobile as Smartphone (4G)
    participant Edge as Edge CDN (HTTP/2)

    Mobile->>Edge: Stream 1: Video Segment #12
    Mobile->>Edge: Stream 2: Chat Comments (JSON)
    Mobile->>Edge: Stream 3: Telemetry Heartbeat
    Note over Mobile,Edge: 2% Packet Loss on Stream 1!<br/>TCP holds back Stream 2 & 3 until Stream 1 retransmits<br/>Chat UI freezes even though its packets arrived!
```

### The Incident
A video streaming and live-chat platform observed that mobile users experiencing weak cellular coverage (subway commutes, cell tower handoffs) reported that chat comments and real-time buttons froze completely whenever high-definition video chunks were buffering, despite chat requiring minimal bandwidth.

### The Root Cause
The platform used HTTP/2 over a single TCP connection to multiplex video chunks, chat WebSockets, and UI REST queries. When packet loss occurred on the video stream, the operating system's **TCP stack halted the delivery of all incoming data** to preserve strict byte-order guarantees. Until the missing video packet was acknowledged and retransmitted, the browser could not read the chat frames, causing an application-wide freeze.

### The Verified Fix
Enable HTTP/3 (QUIC) on the edge proxy/CDN and advertise it via `Alt-Svc` so mobile clients upgrade seamlessly over UDP port `443`:
```nginx
# Nginx 1.25+ Edge Configuration for HTTP/3 (QUIC) + HTTP/2 Fallback
server {
    listen 443 quic reuseport;          # HTTP/3 over UDP
    listen 443 ssl;                     # HTTP/2 over TCP fallback
    http2 on;

    # Advertise HTTP/3 availability for 24 hours
    add_header Alt-Svc 'h3=":443"; ma=86400' always;
}
```
1. When video packets drop, only the QUIC state machine for the video stream enters loss recovery.
2. Chat stream packets are processed immediately without waiting for video retransmissions, cutting chat p99 latency during packet loss by **82%**.

---

## 3. Production War Story: The Frontend Bundling Anti-Pattern

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Engineering
    participant User as 100k Users
    participant Cache as Browser Cache

    Note over Dev: HTTP/1.1: Bundle all JS into 8MB vendor.js
    User->>Cache: First load: Downloads 8MB (4s)
    Dev->>Dev: 1-char typo fix -> new hash vendor.f78a.js
    User->>Cache: Hash changed! Re-downloads entire 8MB!
```

### The Shift from HTTP/1.1 to HTTP/2/3
* **In HTTP/1.1:** Because browsers were limited to 6 parallel connections, opening 50 individual JS files created severe request queueing. Engineers used Webpack to merge thousands of modules into single monolithic bundles (`bundle.js`).
* **In HTTP/2 & HTTP/3:** Stream multiplexing allows 50 independent small files to download concurrently over a single socket without per-connection handshake penalties. 
* **The Performance Win:** Keeping modules fine-grained allows caching (Module 06) to work surgically. Modifying `payment.js` only invalidates a $12\text{KB}$ file; the remaining $7.9\text{MB}$ of cached application code remains valid on client disks.

---

## 3.5 Production Anti-Patterns & Pitfalls

| Anti-Pattern / Mistake | Production Symptom | Verified Fix |
| :--- | :--- | :--- |
| **Enabling HTTP/2 Server Push** | Wastes mobile bandwidth pushing assets already in browser cache | Remove Server Push (deprecated/removed in Chrome); use `103 Early Hints` with `Link: rel=preload`. |
| **Blocking UDP 443 in Firewalls** | Clients advertise `Alt-Svc: h3` but hang for 300ms before falling back to TCP | Ensure security groups/firewalls permit inbound **UDP 443** alongside TCP 443. |
| **Monolithic 8MB JS Bundles** | 1-line code fix invalidates the entire client cache on every deploy | Split into granular ES modules; HTTP/2 & HTTP/3 multiplex dozens of small files with zero HOL penalty. |
| **Domain Sharding (`cdn1.`, `cdn2.`)** | Forces extra DNS + TLS handshakes and destroys HPACK/QPACK compression | Consolidate assets onto a single origin domain so clients share one multiplexed connection. |

---

## 4. Multi-Language Implementation: Configuring HTTP/2 and HTTP/3

### Go (`net/http` & `quic-go`)
Go has native first-class support for HTTP/2 in standard library `net/http` when TLS is enabled:

````carousel
```go
package main

import (
	"crypto/tls"
	"fmt"
	"net/http"
	"golang.org/x/net/http2"
)

func handler(w http.ResponseWriter, r *http.Request) {
	// Inspect negotiated protocol version
	w.Header().Set("Content-Type", "application/json")
	// Advertise HTTP/3 availability to modern clients
	w.Header().Set("Alt-Svc", `h3=":443"; ma=86400`)
	
	fmt.Fprintf(w, `{"proto": "%s", "tls_cipher": "%s"}`, 
		r.Proto, 
		tls.CipherSuiteName(r.TLS.CipherSuite),
	)
}

func main() {
	server := &http.Server{
		Addr:    ":8443",
		Handler: http.HandlerFunc(handler),
	}

	// Enable HTTP/2 explicitly
	http2.ConfigureServer(server, &http2.Server{
		MaxConcurrentStreams: 250,
	})

	fmt.Println("HTTP/2 server running on https://localhost:8443")
	server.ListenAndServeTLS("server.crt", "server.key")
}
```

<!-- slide -->

### Node.js (Native `http2` Module)
```typescript
import http2 from 'http2';
import fs from 'fs';

const server = http2.createSecureServer({
  key: fs.readFileSync('server.key'),
  cert: fs.readFileSync('server.crt'),
  allowHTTP1: true // Fallback to HTTP/1.1 for legacy clients
});

server.on('stream', (stream, headers) => {
  // Read HTTP/2 pseudo-headers
  const method = headers[':method'];
  const path = headers[':path'];

  stream.respond({
    ':status': 200,
    'content-type': 'application/json',
    'alt-svc': 'h3=":443"; ma=86400'
  });

  stream.end(JSON.stringify({
    message: 'Multiplexed stream response',
    stream_id: stream.id,
    path
  }));
});

server.listen(8443);
```
````

### Python (Hypercorn ASGI for HTTP/2 & HTTP/3)
```python
# Save as app.py
from fastapi import FastAPI, Request

app = FastAPI()

@app.get("/api/info")
async def info(request: Request):
    return {
        "http_version": request.scope.get("http_version"),
        "client": request.client.host,
    }

# Run with Hypercorn for native HTTP/2 & QUIC/HTTP/3 support:
# hypercorn app:app --bind 0.0.0.0:443 --certfile cert.pem --keyfile key.pem --quic-bind 0.0.0.0:443
```

---

## Practice Labs & Active Recall

### Guided Lab 1: Force HTTP/1.1 vs. HTTP/2 and Inspect ALPN

> [!exercise]
> **Goal:** Compare plain-text HTTP/1.1 request lines against HTTP/2 ALPN negotiation and binary pseudo-headers.
>
> **Inputs:**
> ```bash
> curl -s -v --http1.1 https://www.cloudflare.com/ 2>&1 | grep -E "(> GET|< HTTP)"
> curl -s -v --http2 https://www.cloudflare.com/ 2>&1 | grep -iE "(using http/2|alpn|>\s:)"
> ```
>
> **Expected Output:**
> - `--http1.1` prints `> GET / HTTP/1.1` and `< HTTP/1.1 200 OK`.
> - `--http2` prints `ALPN: server accepted h2` and `Using HTTP/2`.
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> During the TLS handshake, `curl --http2` sends `h2` in the ALPN extension. When the server accepts `h2`, `curl` switches from ASCII start lines to binary `HEADERS` frames carrying `:method`, `:path`, `:scheme`, and `:authority`.
> </details>

### Guided Lab 2: Inspect `Alt-Svc` HTTP/3 Advertisement

> [!exercise]
> **Goal:** Verify how edge servers advertise QUIC/HTTP/3 availability over HTTP/2 responses.
>
> **Inputs:**
> ```bash
> curl -s -I https://www.google.com/ | grep -i "alt-svc"
> ```
>
> **Expected Output:**
> ```text
> alt-svc: h3=":443"; ma=2592000
> ```
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> `h3=":443"` advertises HTTP/3 on UDP port 443, and `ma=2592000` instructs the browser to cache that capability for 30 days (`2,592,000` seconds) so subsequent connections can race QUIC immediately.
> </details>

### Spot the Bug Challenge

> [!exercise]
> **Buggy Edge Config:** A platform team enables HTTP/3 in Nginx (`listen 443 quic reuseport; add_header Alt-Svc 'h3=":443"; ma=86400' always;`), but forgets to update their AWS Security Group, which only allows inbound `TCP 443`. What happens for mobile users, and how do you fix it?
>
> <details>
> <summary><strong>Click to reveal the fix</strong></summary>
>
> **Bug:** Clients read `Alt-Svc: h3=":443"`, attempt a QUIC handshake over **UDP 443**, get silently dropped by the firewall, and stall ~300 ms on every new session before Happy Eyeballs falls back to TCP HTTP/2.
>
> **Fix:** Open inbound **UDP 443** on the edge load balancer / security group alongside TCP 443, or remove the `Alt-Svc` header until UDP 443 is reachable end-to-end.
> </details>

### What Breaks at 10x Scale? & Trace

At 10x mobile traffic on congested cellular networks (2–5% packet loss):
1. **HTTP/2 TCP HOL Collapse:** Multiplexing 50+ API calls and asset fetches over a single TCP socket means a single lost TCP segment stalls all 50 streams in the kernel receive buffer until retransmission completes (often 2–3x slower than HTTP/1.1's 6 sockets).
2. **HTTP/3 QUIC Trace:** `Mobile (4G, 3% loss) -> Edge CDN (UDP 443)` -> Packet loss on Stream 1 (video chunk) triggers QUIC retransmission for Stream 1 only; Stream 2 (JSON API) and Stream 3 (chat) are delivered to the application immediately with zero stall.

### When to Use vs. When NOT to Use

| Protocol | Use When | Do NOT Use When |
| :--- | :--- | :--- |
| **HTTP/1.1** | Internal VPC service-to-service hops behind an ALB/Envoy proxy | Public browser-facing origins serving many concurrent assets |
| **HTTP/2** | Public APIs, gRPC, and web origins on reliable networks (fallback for HTTP/3) | Expecting per-stream independence over lossy 3G/4G cellular links |
| **HTTP/3 (QUIC)** | Mobile-heavy, global, or lossy-network edge traffic (`Alt-Svc` + UDP 443) | Corporate networks/firewalls that block UDP 443 without fast fallback |

### Explain Out Loud in 60s

1. **Why can HTTP/2 be slower than HTTP/1.1 on a network with 3% packet loss?**
<details>
<summary><strong>60-second answer</strong></summary>
HTTP/2 multiplexes all streams onto a single TCP connection. Because TCP enforces strict in-order byte delivery, one dropped packet forces the OS kernel to hold back all subsequent packets for every stream until that packet is retransmitted. HTTP/1.1 opens 6 separate TCP sockets, so loss on one socket leaves the other 5 unaffected.
</details>

2. **How does HTTP/3 survive switching from home Wi-Fi to 5G cellular without dropping a download?**
<details>
<summary><strong>60-second answer</strong></summary>
TCP binds a connection to the 4-tuple (source IP, source port, dest IP, dest port), so changing IP addresses breaks the socket. QUIC identifies connections with a 64-bit Connection ID (CID) independent of IP and port, allowing the client to continue the same encrypted session from its new 5G IP.
</details>

3. **Why do backend app logs still show `HTTP/1.1` when the AWS ALB accepts `HTTP/2` from browsers?**
<details>
<summary><strong>60-second answer</strong></summary>
Reverse proxies and ALBs terminate HTTP/2 (or HTTP/3) at the public edge and open separate internal HTTP/1.1 keep-alive connections (or gRPC) to backend targets over the low-latency VPC.
</details>

---

## Interview questions

> [!interview]
> **What is the difference between request-level HOL blocking in HTTP/1.1 and TCP-level HOL blocking in HTTP/2?**  
> HTTP/1.1 cannot interleave responses on one TCP connection, so Request 2 waits for Response 1 to finish. HTTP/2 interleaves frames across streams at the HTTP layer, but because all streams share one TCP socket, a single lost TCP packet stalls every stream at the kernel layer.

> [!interview]
> **How do browsers discover and upgrade to HTTP/3?**  
> An initial HTTPS request over HTTP/2 or HTTP/1.1 returns an `Alt-Svc: h3=":443"; ma=86400` header. The browser caches that hint and races QUIC (UDP 443) on subsequent connections, falling back to TCP if UDP is blocked.

> [!interview]
> **Why did HTTP/2 make domain sharding and monolithic 8 MB JS bundles anti-patterns?**  
> Both workarounds existed to bypass HTTP/1.1's 6-connection-per-origin limit. In HTTP/2 and HTTP/3, one connection multiplexes dozens of small files concurrently while sharing HPACK/QPACK header compression and granular cache invalidation.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [HTTP/1.1 vs HTTP/2 vs HTTP/3 & Networking Quiz](/practice/quizzes/linux-kernel-networking/).

<details>
<summary><strong>1. Which transport protocol does HTTP/3 run over?</strong></summary>

QUIC over UDP (typically port `443`).
</details>

<details>
<summary><strong>2. What mechanism negotiates HTTP/2 during the TLS handshake?</strong></summary>

ALPN (Application-Layer Protocol Negotiation) advertising `h2`.
</details>

<details>
<summary><strong>3. What replaces the plain-text HTTP/1.1 request line in HTTP/2 and HTTP/3?</strong></summary>

Binary pseudo-headers: `:method`, `:path`, `:scheme`, `:authority`, and `:status`.
</details>

<details>
<summary><strong>4. What header compression formats do HTTP/2 and HTTP/3 use respectively?</strong></summary>

HTTP/2 uses **HPACK**; HTTP/3 uses **QPACK** (designed for out-of-order QUIC stream delivery).
</details>

<details>
<summary><strong>5. Why was HTTP/2 Server Push deprecated in modern browsers?</strong></summary>

It frequently wasted mobile bandwidth by pushing assets already present in the browser cache; `103 Early Hints` with `Link: rel=preload` replaced it.
</details>

<details>
<summary><strong>6. How many round-trips does a fresh QUIC + TLS 1.3 handshake take compared to TCP + TLS 1.3?</strong></summary>

1 RTT for a fresh QUIC + TLS 1.3 handshake (0 RTT on session resumption), compared to 2 RTT for TCP (1 RTT) + TLS 1.3 (1 RTT).
</details>

---

> [!cheatsheet] HTTP/1.1 vs. HTTP/2 vs. HTTP/3 — Master Cheat Sheet
> ### 1. Protocol Evolution
> - **HTTP/1.1:** ASCII text, TCP, 1 req/conn (6 conns/origin), request-level HOL blocking
> - **HTTP/2:** Binary frames, 1 TCP conn, ALPN `h2`, HPACK, TCP-level HOL blocking on loss
> - **HTTP/3:** QUIC over UDP 443, `Alt-Svc: h3`, QPACK, independent streams, 1-RTT/0-RTT, 64-bit CID migration
>
> ### 2. Edge vs. Origin
> - Terminate `h2`/`h3` at CDN/ALB; forward `HTTP/1.1` keep-alive or `gRPC` to internal services
>
> ### 3. Production Checklist
> - [ ] Open both **TCP 443** and **UDP 443** when advertising `Alt-Svc: h3=":443"`
> - [ ] Replace HTTP/2 Server Push with `103 Early Hints`
> - [ ] Avoid domain sharding and monolithic JS bundles on HTTP/2+ origins

---

## Free PDF Notes

Download these notes as a printable PDF, with every diagram and interview questions: [SD-B-013: HTTP/1.1 vs HTTP/2 vs HTTP/3](https://backendroadmap.com/notes/system-design/SD-B-013.pdf). Each section in one file: [Phase 2, Networking (PDF)](https://backendroadmap.com/notes/system-design/Phase2_Networking_Notes.pdf).

---

## Next Step

Now that you have mastered transport protocols and multiplexing, proceed to **[08-content-negotiation-and-compression](../08-content-negotiation-and-compression/README.md)** to master `Accept-*`, `Content-*`, Brotli/Gzip compression algorithms, and content translation.
