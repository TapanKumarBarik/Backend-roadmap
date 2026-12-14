# Lesson 27: Forward and Reverse Proxies

<!-- hero: hld -->
**Track 02: Networking from Zero · Lesson 27 of 30** · Prerequisites: [Lesson 18: HTTP Part 1](../18-http-requests-responses-and-methods/README.md), [Lesson 21: The TLS 1.3 Handshake Step by Step](../21-tls-1-3-handshake/README.md), and [Networking From Zero Overview](../README.md)

> [!sixty]
> 1. **Direction and ownership define the proxy.** A **forward proxy** represents clients on outbound egress (filtering URLs, sharing static IPs, tunneling HTTPS via `CONNECT`), while a **reverse proxy** shields origin servers on inbound traffic.
> 2. **Offload heavy L7 work at the reverse proxy.** Terminate TLS, run WAF/rate limits, compress responses, and buffer slow 3G clients so backend workers stay busy for milliseconds instead of 20-second uploads.
> 3. **Choose L4 passthrough vs. L7 termination deliberately.** Use L4 TCP/SNI passthrough when backends must terminate end-to-end mTLS; use L7 termination for path/header routing, canaries, and upstream pooling.
> 4. **Never trust the leftmost IP in `X-Forwarded-For`.** Callers can spoof headers on the left; resolve client identity **right-to-left** starting from TCP `remote_addr`, skipping only trusted proxy CIDRs.
> 5. **Strip RFC 9110 hop-by-hop headers before internal enrichment.** Remove `Connection`, `Keep-Alive`, `TE`, and any header named inside `Connection` before adding trusted internal auth headers, and pair `/healthz` with capped passive outlier detection.

> [!TIP]
> **Free PDF Notes:** [Download SD-N-027.pdf](/notes/system-design/SD-N-027.pdf)

## Roadmap

In production, almost no browser connects directly to your backend process—three or more proxies sit in between, and misconfiguring headers or health checks causes IP spoofing, redirect loops, or cascading pool failures.

After this lecture you will be able to:
- Distinguish forward proxies (`HTTP CONNECT` egress control) from reverse proxies (TLS termination, WAF, load balancing).
- Decide between L4 TCP/SNI passthrough and L7 HTTP termination for a given workload.
- Resolve real client IPs safely from `X-Forwarded-For` / `Forwarded` right-to-left across trusted proxy CIDRs.
- Prevent `Connection` hop-by-hop header smuggling and `X-Forwarded-Proto` infinite redirect loops.
- Combine active `/healthz` probes with capped passive outlier detection (`max_ejection_percent`) to catch gray failures.

> [!key]
> A **forward proxy** governs outbound client traffic (`CONNECT`), while a **reverse proxy** shields inbound servers—and safe production proxying requires stripping hop-by-hop headers first and resolving `X-Forwarded-For` right-to-left across trusted CIDRs.

> [!NOTE]
> **The Golden Rule of Proxies:** A **forward proxy** represents clients on outbound traffic (filtering egress, caching, and tunneling HTTPS via `CONNECT`), whereas a **reverse proxy** represents origin servers on inbound traffic (terminating TLS, enforcing WAF/rate limits, and routing to healthy backends). Choose deliberately between **L4 TCP/SNI passthrough** and **L7 HTTP termination**, strip RFC 9110 hop-by-hop headers (`Connection`, `TE`, `Keep-Alive`), and extract the client IP from `X-Forwarded-For` by counting **trusted proxy hops from the right** so callers cannot spoof their IP.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Forward proxy** | An outbound helper that fetches external websites on a client's behalf. | Corporate egress gateway enforcing URL allowlists, shared static egress IPs, and caching. |
| **Reverse proxy** | An inbound gatekeeper standing in front of your backend servers. | Nginx, Envoy, HAProxy, or AWS ALB terminating TLS and routing traffic to origin pods. |
| **HTTP `CONNECT`** | A request asking a forward proxy to open a raw TCP pipe to a remote host. | Lets browsers perform end-to-end TLS 1.3 handshakes through a forward proxy without breaking encryption. |
| **L4 passthrough** | Forwarding raw TCP bytes by IP, port, and TLS `SNI` without decrypting HTTP. | Ultra-low-latency load balancing or strict end-to-end mTLS directly into application pods. |
| **L7 termination** | Decrypting TLS and parsing full HTTP methods, paths, headers, and cookies. | Enables WAF inspection, canary path routing, gzip/brotli compression, and per-user rate limits. |
| **`X-Forwarded-For`** | A comma-separated chain of IP addresses appended at each proxy hop. | Passes original client IP to backends, but leftmost values are client-supplied and spoofable. |
| **Hop-by-hop header** | Headers meant only for a single TCP connection, never forwarded upstream. | `Connection`, `Keep-Alive`, `TE`, `Transfer-Encoding`, `Upgrade` (plus headers named in `Connection`). |
| **Outlier detection** | Passive health checks that eject an upstream returning live errors. | Temporarily removes pods emitting consecutive `5xx` or timeouts faster than periodic probes. |

---

## Visual Mental Models & Architecture

### The Question: Who Is the Proxy Protecting?

In [lesson 18](../18-http-requests-responses-and-methods/README.md) we learned HTTP requests and responses, and in [lesson 21](../21-tls-1-3-handshake/README.md) we traced the TLS 1.3 handshake between a browser and a server. In real production networks, however, your browser almost never opens a direct TCP socket straight to your backend application process. At least one—and often three or four—proxies sit in the middle. Understanding *which side* of the internet each proxy protects explains why enterprises deploy one kind for employees and cloud architectures deploy the other in front of APIs.

### An Everyday Picture First: The Personal Shopper vs. the Company Receptionist

Think of two different middlemen:

1. **A personal shopper (forward proxy):** You sit inside your office and tell your personal shopper, "Go buy supplies from Acme Hardware and bring them back." Acme Hardware sees the shopper walk through the door, **not you**. Your company pays one shopper to check receipts, block forbidden stores, and bring shared items back once for everyone.
2. **A company receptionist (reverse proxy):** You walk up to Acme Corp's headquarters and ask for the billing department. You never walk straight to an accountant's desk. The receptionist checks your badge (WAF and rate limit), signs for encrypted envelopes (TLS termination), checks which accountant isn't overloaded (health check and load balancing), and hands the message across the desk. You don't even know how many accountants sit behind the wall.

The mechanical software can even be the same program (Nginx, Envoy, HAProxy, Squid), but **direction and ownership** flip completely: forward proxies hide and govern **clients**; reverse proxies hide, protect, and scale **servers**.

### Forward Proxy: Egress Control and the TLS `CONNECT` Tunnel

When an employee's laptop sends plain HTTP through a corporate forward proxy, the client sends the **absolute URL** (`GET http://example.com/news HTTP/1.1`) to the proxy (`proxy.corp.local:3128`). The proxy checks company policy, looks up `example.com`, fetches the page, and returns it.

With **HTTPS**, the browser cannot let a standard proxy read URL paths or cookies in plaintext—yet the proxy still needs to know *where* to open the TCP connection! So the browser uses **`HTTP CONNECT`**:

1. Browser opens TCP to `proxy.corp.local:3128`.
2. Browser sends `CONNECT api.stripe.com:443 HTTP/1.1` with `Host: api.stripe.com:443`.
3. Proxy checks egress policy, opens a TCP socket to `api.stripe.com:443`, and replies `HTTP/1.1 200 Connection Established`.
4. From that byte onward, the proxy stops parsing HTTP and blindly copies encrypted TCP bytes in both directions while the browser runs a normal **TLS 1.3 handshake** directly with `api.stripe.com`.

*(Note: Enterprise security appliances that perform "TLS inspection" act as a deliberate Man-in-the-Middle by terminating the tunnel using a corporate Root CA pre-installed on managed employee laptops.)*

#### 1. Forward Proxy (Client-Side HTTP CONNECT Tunnel)

```mermaid
sequenceDiagram
    participant Browser as Corporate Laptop
    participant FwdProxy as Forward Proxy (:3128)
    participant RevProxy as Reverse Proxy (:443)

    Browser->>FwdProxy: CONNECT api.vendor.com:443
    FwdProxy->>RevProxy: TCP SYN / SYN-ACK / ACK
    FwdProxy-->>Browser: 200 Connection Established
    Browser->>RevProxy: End-to-End TLS 1.3 (tunneled)
```

#### 2. Reverse Proxy (Server-Side L7 Termination)

```mermaid
sequenceDiagram
    participant Browser as Corporate Laptop
    participant RevProxy as Reverse Proxy (ALB / Envoy :443)
    participant OriginApp as Origin App Pod (:8080)

    Browser->>RevProxy: Encrypted GET /v1/orders
    Note over RevProxy: Decrypts TLS, runs WAF, appends XFF
    RevProxy->>OriginApp: Plain HTTP/1.1 GET /v1/orders (LAN pool)
    OriginApp-->>RevProxy: 200 OK JSON
    RevProxy-->>Browser: Encrypted 200 OK JSON
```

> [!model]
> Think of a **forward proxy** as a corporate **personal shopper** (hides and polices employees going out to buy from vendors) and a **reverse proxy** as a **company receptionist** (checks visitor badges, signs for encrypted envelopes, and routes work to hidden back-office desks).

> [!pitfall]
> **Trusting `X-Forwarded-For[0]` for rate limiting or `Connection` header smuggling.** Any attacker can send `X-Forwarded-For: 1.2.3.4` on their request to bypass IP rate limits—and can list internal auth headers inside `Connection: X-User-Role` to trick a naive proxy into stripping your trusted header if hop-by-hop cleanup runs *after* enrichment.

*Figure 1. End-to-end flow: a forward proxy tunnels outbound TLS via `HTTP CONNECT` on behalf of the client, while a reverse proxy terminates inbound TLS on behalf of the origin.*

### Reverse Proxy: L4 TCP/SNI Passthrough vs. L7 HTTP Termination

When traffic arrives at your infrastructure, a reverse proxy operates at one of two distinct layers:

- **Layer 4 (L4) TCP / SNI Passthrough** (AWS NLB, HAProxy `mode tcp`, Envoy `tcp_proxy`):
  The proxy routes packets using only the TCP 4-tuple (`src_ip`, `src_port`, `dst_ip`, `dst_port`) and—optionally—peeks at the unencrypted **TLS `ClientHello` SNI (`server_name`)** extension (RFC 6066) on the very first packet without holding any TLS private keys. It forwards raw encrypted bytes straight to a backend server.
  - **Pros:** Microsecond latency, millions of connections per core, zero private-key exposure on the load balancer, preserves end-to-end client-to-pod mTLS.
  - **Cons:** Cannot inspect URL paths (`/api/v2`), cookies, JWTs, or HTTP methods; cannot run WAF rules, compress payloads, or split canary traffic by HTTP header.
- **Layer 7 (L7) HTTP Termination** (AWS ALB, Nginx, Envoy HTTP connection manager, Cloudflare):
  The proxy completes TCP and **terminates TLS 1.3** using your certificate and private key, parses every HTTP frame, enforces WAF signatures and token-bucket rate limits, rewrites headers, compresses bodies (`br`/`gzip`), and dispatches requests to backends over **warm, persistent connection pools** (often HTTP/1.1 or HTTP/2 over private VPC TLS or plaintext).

```mermaid
flowchart TD
    Client["Client (TLS 1.3)"] --> Choice{"Proxy?"}
    Choice -->|"L4 (NLB)"| Peek["Peek IP + SNI<br/>(PROXY v2)"]
    Peek --> PodTLS["Backend<br/>Terminates TLS"]
    Choice -->|"L7 (ALB/Envoy)"| Term["Decrypt TLS +<br/>WAF / Canary"]
    Term --> PodHTTP["Backend :8080<br/>(Pooled)"]
```

*Figure 2. Reverse proxy architectures: L4 passthrough preserves end-to-end encryption at minimal overhead, whereas L7 termination unlocks WAF, routing, compression, and upstream connection pooling.*

### Trusting `X-Forwarded-For`, `Forwarded`, and Stripping Hop-by-Hop Headers

Once an L7 reverse proxy terminates TCP, the backend socket's `remote_addr` becomes the **proxy's private VPC IP** (`10.0.4.12`), hiding the real user's IP. Proxies solve this by forwarding metadata headers—creating two dangerous security traps if handled carelessly:

1. **The `X-Forwarded-For` (`XFF`) Spoofing Trap:**
   Each proxy *appends* the TCP peer IP it saw to the right side of `X-Forwarded-For`. Suppose an attacker at `203.0.113.55` sends a forged header:
   ```text
   X-Forwarded-For: 127.0.0.1
   ```
   Your CDN (`198.51.100.2`) appends `203.0.113.55`. Your ALB (`10.0.1.9`) appends `198.51.100.2`. Your backend receives:
   ```text
   X-Forwarded-For: 127.0.0.1, 203.0.113.55, 198.51.100.2
   ```
   If your app naively picks the **leftmost** entry (`split(",")[0]`), it believes the attacker is `127.0.0.1`!
   **The Safe Algorithm (Right-to-Left Trusted Hop Counting):** Walk from the **right** of `XFF`, starting with the TCP socket peer IP (`remote_addr`). Skip every IP belonging to your known trusted proxy CIDRs (or skip exact `trustedProxyCount` hops). The **first untrusted IP from the right** (`203.0.113.55`) is the authentic client IP! If your proxy sits directly on the edge with zero trusted layers ahead of it, **overwrite** any incoming `X-Forwarded-For` completely with `remote_addr`.
   Modern proxies also emit standardized RFC 7239 **`Forwarded: for=203.0.113.55;proto=https;host=api.example.com`** headers—the same rightmost-trusted validation rule applies.

2. **Hop-by-Hop Header Stripping (RFC 9110):**
   Headers like `Connection`, `Keep-Alive`, `Proxy-Authenticate`, `Proxy-Authorization`, `TE`, `Trailer`, `Transfer-Encoding`, and `Upgrade` govern *only one single TCP link*. Worse, RFC 9110 says **any header name listed inside the `Connection` header becomes a hop-by-hop header**!
   If a reverse proxy forgets to strip hop-by-hop headers—or strips headers named in a malicious client's `Connection: X-Auth-Verify` *after* running an internal check, or passes client `Connection` blindly—an attacker can strip security headers from downstream services (`Hop-by-Hop Header Smuggling`). Always delete the standard RFC 9110 hop-by-hop set **and** every token listed in `Connection` before forwarding upstream, and inject trusted internal headers *after* sanitization.

### Active Health Checks vs. Passive Outlier Detection

A reverse proxy must stop routing to dead or degraded backends quickly:

- **Active health checks** poll `GET /healthz` on every upstream pod every `5–10 s` (e.g., pass after `2` successes, fail after `3` timeouts = `15–30 s` detection delay). They catch dead processes well, but miss **gray failures** where `/healthz` returns `200 OK` while real `/checkout` routes crash with `500`/`502` due to a full DB pool or broken dependency.
- **Passive outlier detection** watches **real live customer responses**: if pod `B` emits `5` consecutive `5xx` errors or TCP resets within `10 s`, Envoy/Nginx ejects `B` immediately for `30 s` (exponentially backing off on repeat ejections). Always configure a **`max_ejection_percent`** (typically `30%–50%`): if a bad deploy or downstream DB blip triggers `500`s on *all* pods at once, capping ejection prevents the proxy from blackholing `100%` of your fleet.

---

## Systematic Reference & Comparison Grid

### Forward Proxy vs. Reverse Proxy

| Dimension | Forward Proxy | Reverse Proxy |
| :--- | :--- | :--- |
| **Whose side it sits on** | Client / corporate LAN egress | Server / datacenter or cloud ingress |
| **Knows identity of** | Internal clients (often hidden from internet) | Internal backend pool (hidden from internet) |
| **HTTPS mechanism** | `HTTP CONNECT` raw TCP tunnel (or MitM CA) | Terminates TLS 1.3 with origin cert (or L4 SNI pass) |
| **Caching target** | Shared public responses fetched by many employees | Origin's own static/dynamic responses for all visitors |
| **Typical software** | Squid, Envoy Egress, Zscaler, corporate HTTP proxy | Nginx, Envoy, HAProxy, Traefik, AWS ALB |

### L4 Passthrough vs. L7 Termination

| Property | L4 TCP / SNI Passthrough | L7 HTTP Termination |
| :--- | :--- | :--- |
| **Inspection depth** | IP + Port + optional TLS `ClientHello` SNI | Full decrypted HTTP method, URI, headers, body |
| **TLS private keys on proxy?** | **No** (keys stay on backend pods) | **Yes** (or managed via ACM / KMS / SDS) |
| **WAF / Rate limit / Canary URI** | Not possible | Full support (header, cookie, JWT, path splits) |
| **Client IP preservation** | Direct Server Return (DSR) or `PROXY protocol v1/v2` | `X-Forwarded-For`, RFC 7239 `Forwarded`, `X-Real-IP` |
| **Typical added proxy latency** | `~0.05–0.2 ms` (kernel/eBPF/TCP splice) | `~0.5–2.0 ms` (TLS decrypt + HTTP parse + pool) |

### L7 End-to-End Request Latency & Hop-by-Hop Rules

For a new client TLS 1.3 connection hitting an L7 reverse proxy with a warm upstream connection pool to the origin:

$$T_{\text{total}} = \underbrace{T_{\text{TCP}} + T_{\text{TLS 1.3}}}_{\text{2 RTT client}\leftrightarrow\text{proxy}} + \underbrace{T_{\text{WAF+parse}}}_{\approx 1\text{ ms}} + \underbrace{T_{\text{HTTP\_upstream}}}_{\text{1 LAN RTT (reused pool)}}$$

Whereas with L4 passthrough on a brand-new connection, the backend pod absorbs the `2 RTT` handshake and asymmetric TLS CPU directly.

| Header Class | Examples | Reverse Proxy Action |
| :--- | :--- | :--- |
| **Standard Hop-by-Hop** | `Connection`, `Keep-Alive`, `TE`, `Trailer`, `Transfer-Encoding`, `Upgrade`, `Proxy-Authorization` | **Strip unconditionally** on ingress & egress |
| **Dynamic Hop-by-Hop** | Any header named inside `Connection: Foo, Bar` | **Strip before proxy adds trusted internal headers** |
| **Trusted Forwarding** | `X-Forwarded-For`, `X-Forwarded-Proto`, `Forwarded`, `Via` | **Append/overwrite** using verified peer `remote_addr` |

---

## Core Definition & Taxonomic Comparison

**Two machines sit in the middle of web traffic; both are called proxies—and mixing them up is a classic interview slip.** A **forward proxy** works for clients (egress control, hide client IPs, `CONNECT` tunnels). A **reverse proxy** works for servers (TLS, WAF, routing, hide backends). **What it is not:** a NAT gateway alone is not egress *policy* (it hides addresses but does not filter by domain), and a load balancer is not a forward proxy.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Forward** vs. **reverse** | Forward: client chose it; hides clients. Reverse: site owner put it there; hides servers. | Squid/egress firewall vs Nginx/ALB/Envoy. |
| **L4 passthrough** vs. **L7 termination** | L4: forward TCP/TLS bytes (SNI-only visibility). L7: decrypt HTTP, route by path/header, re-encrypt or plain upstream. | mTLS to pods → L4. Path canaries + WAF → L7. |
| **`CONNECT` tunnel** vs. **TLS intercept** | Normal HTTPS forward proxy only tunnels after `CONNECT`; sees hostname, not content—unless corp installs a custom root and re-encrypts. | Corporate SSL inspection vs plain Squid tunnel. |
| **`X-Forwarded-For` leftmost** vs. **rightmost trusted** | Clients can spoof left entries. Walk from the right, skip trusted proxy CIDRs, stop at first untrusted IP. | Rate limits that trusted leftmost → bot bypass. |
| **Hop-by-hop** vs. **end-to-end** headers | `Connection`, `TE`, `Keep-Alive`, and any name listed *inside* `Connection` must be stripped per hop. | Smuggling auth headers via `Connection: X-User-Role`. |

**Business impact.** Proxies are where TLS keys, client identity, and abuse controls live. One wrong `XFF` parse or hop-by-hop strip order turns into rate-limit bypass and internal-route exposure.

---

## Component Anatomy & The Observability Gap

### Anatomy: Classic Nginx → Gunicorn → Uvicorn

```text
 Clients (fast/slow) --HTTPS--> Nginx reverse proxy
                                  | terminate TLS :443
                                  | /static from disk, gzip/brotli
                                  | buffer slow clients, rate + body limits
                                  | proxy_set_header X-Forwarded-For ...
                                  v
                              Gunicorn 127.0.0.1:8000 (plain HTTP, pool)
                                  v
                              Uvicorn workers (FastAPI)  ← only see complete, fast local requests
```

### The Observability Gap: Who Is the Real Client?

| Vantage Point | What It Captures | What It Hides |
| :--- | :--- | :--- |
| **App `remote_addr`** | Often just the proxy IP after reverse proxying. | True client unless `XFF`/`Forwarded` parsed from the **right**. |
| **Access logs at origin** | Upstream timing after proxy buffering. | Client TTFB while Nginx trickles a slow download. |
| **L4 LB metrics** | Conn count, bytes—no HTTP status. | WAF blocks, `4xx` auth failures, path routing bugs. |
| **Metrics to add** | Trusted-hop `XFF` client IP, TLS terminate vs passthrough mix, hop-by-hop strip rejects, egress allow-list denials, outlier ejections capped by `%`. | Nothing: they separate "proxy healthy" from "identity and policy are correct". |

---

## Mathematical Model of Worker Pinning, Hops & Trusted XFF

### 1. Worked Example: Why Buffering Slow Clients Matters

$4$ Uvicorn workers. Upload $2$ MB at $100$ KB/s ⇒ $20$ s. Without a proxy, one worker is pinned $20$ s per upload; four concurrent slow uploads **stall the whole app**. With Nginx reading the full body first (and `client_max_body_size` rejecting oversize), the handoff to Gunicorn over localhost is ~$1$ ms—workers stay free.

### 2. Right-to-Left Trusted Hop Count

Given `X-Forwarded-For: client, proxy1, proxy2` and TCP peer = `proxy2`:

$$\text{client IP} = \text{walk right-to-left, skip CIDRs}(\text{trusted}),\ \text{stop at first untrusted}$$

If you instead take the **leftmost** value, attackers set `X-Forwarded-For: 1.2.3.4` and bypass IP rate limits.

### 3. Latency Budget: L7 Terminate + Warm Pool

$$T \approx (T_{\text{TCP}}+T_{\text{TLS}})_{\text{client↔proxy}} + T_{\text{WAF}} + T_{\text{upstream HTTP on pooled conn}}$$

L4 passthrough pushes the TLS CPU and RTTs onto every backend pod instead.

### 4. Outlier Ejection Cap

If passive ejection can remove up to $p$ of the pool, a correlated blip can take the service dark. Cap $\text{max\_ejection\_percent} \approx 30\text{–}50\%$ so active `/healthz` + passive detection cannot empty the cluster.

---

## Production War Story Post-Mortem: Leftmost `XFF` Bypass & `Connection` Header Smuggling

- **Severity:** SEV-1 (Rate-Limit Bypass + Unauthorized Internal Endpoint Access)
- **Detection / Resolution Time:** 14 minutes to deploy emergency ingress WAF rule; 45 minutes to roll patched proxy sanitizer
- **Impact:** Automated credential-stuffing bots bypassed IP rate limits (`100 req/min`) at `18,000 req/min` by sending fake `X-Forwarded-For` values, and probed internal moderation routes by naming an auth header inside `Connection`.

### What Happened

```mermaid
sequenceDiagram
    participant Attacker as Attacker (203.0.113.55)
    participant CDN as Edge CDN (198.51.100.2)
    participant Gateway as API Gateway -> Backend

    Attacker->>CDN: GET /login (XFF 10.0.0.99, Connection: X-Tenant-Verified)
    CDN->>Gateway: Appends 203.0.113.55 -> XFF: 10.0.0.99, 203.0.113.55
    Note over Gateway: Bug 1: Reads XFF[0]=10.0.0.99 (skips rate limit!)
    Note over Gateway: Bug 2: Sets X-Tenant-Verified, then hop-by-hop strips it!
    Gateway-->>Attacker: Backend receives spoofed XFF & missing header!
```

### Root Cause Analysis

1. **Trusting Leftmost `X-Forwarded-For`:** The gateway's rate-limiter extracted `headers["x-forwarded-for"].split(",")[0].trim()`. Attackers rotated random IPs in `X-Forwarded-For` on every request (`10.0.0.1`, `10.0.0.2`, ...), giving every bot request a fresh rate-limit bucket and matching the internal `10.0.0.0/8` admin allowlist.
2. **Hop-by-Hop Stripping Ordering Bug:** The proxy applied its internal authorization enrichment (`X-Tenant-Verified`) *before* executing RFC 9110 `Connection` header cleanup, letting a client inject `Connection: X-Tenant-Verified` to erase internal gateway assertions on downstream hops.

### The Fix & Architectural Hardening

- **Rightmost Trusted CIDR Extraction:** Replaced `XFF[0]` with right-to-left CIDR walking starting at `remote_addr` and trusting only the cloud VPC + CDN IP allowlist.
- **Sanitize First, Enrich Last:** Stripped all RFC 9110 hop-by-hop headers—including every header listed in incoming `Connection`—**before** injecting any internal proxy trust headers (`X-Forwarded-*`, `X-Tenant-*`).
- **Network ACL Isolation:** Locked down the gateway security group so only CDN IPs can reach port `443`, preventing attackers from bypassing the CDN to forge the trusted hop count.

---

## Multi-Language Production Implementation

Below is a production-structured **L7 Reverse Proxy Header Sanitizer & Trusted `X-Forwarded-For` Resolver** across Go, TypeScript, Python, and C#. Each implementation strips RFC 9110 hop-by-hop headers (including dynamic headers named in `Connection`) and resolves the true client IP right-to-left across trusted proxy CIDRs.

````carousel
```go
package proxysec

import (
	"net/http"
	"net/netip"
	"strings"
)

var staticHopByHop = map[string]struct{}{
	"connection": {}, "keep-alive": {}, "proxy-authenticate": {},
	"proxy-authorization": {}, "te": {}, "trailer": {},
	"transfer-encoding": {}, "upgrade": {},
}

// SanitizeAndResolveClientIP strips hop-by-hop headers before upstream dispatch
// and walks X-Forwarded-For right-to-left across trusted proxy prefixes.
func SanitizeAndResolveClientIP(hdr http.Header, remoteAddr string, trusted []netip.Prefix) string {
	// 1. Collect dynamic headers listed inside Connection (RFC 9110 Section 7.6.1).
	for _, connVal := range hdr.Values("Connection") {
		for _, tok := range strings.Split(connVal, ",") {
			if name := strings.TrimSpace(tok); name != "" {
				hdr.Del(name)
			}
		}
	}
	for name := range staticHopByHop {
		hdr.Del(name)
	}

	// 2. Build candidate IP chain: [client-supplied XFF..., socket peer IP].
	peerIP, _ := parseIP(remoteAddr)
	var chain []netip.Addr
	for _, xff := range hdr.Values("X-Forwarded-For") {
		for _, part := range strings.Split(xff, ",") {
			if ip, ok := parseIP(part); ok {
				chain = append(chain, ip)
			}
		}
	}
	if peerIP.IsValid() {
		chain = append(chain, peerIP)
	}

	// 3. Walk right-to-left: skip trusted proxies; first untrusted IP is the client.
	for i := len(chain) - 1; i >= 0; i-- {
		if !isTrusted(chain[i], trusted) {
			return chain[i].String()
		}
	}
	return peerIP.String()
}

func parseIP(raw string) (netip.Addr, bool) {
	s := strings.TrimSpace(raw)
	if ap, err := netip.ParseAddrPort(s); err == nil {
		return ap.Addr(), true
	}
	addr, err := netip.ParseAddr(s)
	return addr, err == nil
}

func isTrusted(ip netip.Addr, prefixes []netip.Prefix) bool {
	for _, p := range prefixes {
		if p.Contains(ip) {
			return true
		}
	}
	return false
}
```
<!-- slide -->
```typescript
import { BlockList, isIP } from "node:net";

const STATIC_HOP_BY_HOP = new Set([
  "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "te", "trailer", "transfer-encoding", "upgrade",
]);

export function sanitizeAndResolveClientIp(
  headers: Record<string, string | string[] | undefined>,
  remoteIp: string,
  trustedProxies: BlockList
): { cleanHeaders: Record<string, string | string[]>; clientIp: string } {
  const dynamicHop = new Set<string>();
  const connRaw = headers["connection"];
  const connList = Array.isArray(connRaw) ? connRaw : connRaw ? [connRaw] : [];
  for (const line of connList) {
    for (const token of line.split(",")) {
      const name = token.trim().toLowerCase();
      if (name) dynamicHop.add(name);
    }
  }

  const cleanHeaders: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(headers)) {
    const lk = k.toLowerCase();
    if (v === undefined || STATIC_HOP_BY_HOP.has(lk) || dynamicHop.has(lk)) continue;
    cleanHeaders[k] = v;
  }

  const xffRaw = headers["x-forwarded-for"];
  const xffParts = (Array.isArray(xffRaw) ? xffRaw.join(",") : xffRaw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => isIP(s) !== 0);

  const chain = [...xffParts, remoteIp.trim()];
  let clientIp = remoteIp.trim();
  for (let i = chain.length - 1; i >= 0; i--) {
    const candidate = chain[i];
    const family = isIP(candidate) === 6 ? "ipv6" : "ipv4";
    if (!trustedProxies.check(candidate, family)) {
      clientIp = candidate;
      break;
    }
  }

  cleanHeaders["x-forwarded-for"] = xffParts.length ? `${xffParts.join(", ")}, ${remoteIp}` : remoteIp;
  cleanHeaders["x-real-ip"] = clientIp;
  return { cleanHeaders, clientIp };
}
```
<!-- slide -->
```python
import ipaddress
from collections.abc import Iterable

HOP_BY_HOP = frozenset({
    "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
    "te", "trailer", "transfer-encoding", "upgrade",
})


def sanitize_and_resolve_client_ip(
    headers: dict[str, str],
    remote_ip: str,
    trusted_cidrs: Iterable[str],
) -> tuple[dict[str, str], str]:
    nets = [ipaddress.ip_network(c, strict=False) for c in trusted_cidrs]

    dynamic_hop = {
        tok.strip().lower()
        for k, v in headers.items()
        if k.lower() == "connection"
        for tok in v.split(",")
        if tok.strip()
    }
    clean = {
        k: v
        for k, v in headers.items()
        if k.lower() not in HOP_BY_HOP and k.lower() not in dynamic_hop
    }

    xff_header = next((v for k, v in headers.items() if k.lower() == "x-forwarded-for"), "")
    chain = [p.strip() for p in xff_header.split(",") if p.strip()] + [remote_ip.strip()]

    client_ip = remote_ip.strip()
    for candidate in reversed(chain):
        try:
            addr = ipaddress.ip_address(candidate)
        except ValueError:
            break  # Reject malformed spoofed entries immediately
        if not any(addr in net for net in nets):
            client_ip = str(addr)
            break

    clean["X-Real-IP"] = client_ip
    return clean, client_ip
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;

public static class ReverseProxySanitizer
{
    private static readonly HashSet<string> HopByHop = new(StringComparer.OrdinalIgnoreCase)
    {
        "Connection", "Keep-Alive", "Proxy-Authenticate", "Proxy-Authorization",
        "TE", "Trailer", "Transfer-Encoding", "Upgrade"
    };

    public static (Dictionary<string, string> CleanHeaders, string ClientIp) SanitizeAndResolve(
        IDictionary<string, string> headers,
        IPAddress remoteIp,
        IReadOnlyList<(IPAddress Network, int PrefixLength)> trustedCidrs)
    {
        var dynamicHop = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (headers.TryGetValue("Connection", out var conn))
        {
            foreach (var tok in conn.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                dynamicHop.Add(tok);
        }

        var clean = headers
            .Where(kv => !HopByHop.Contains(kv.Key) && !dynamicHop.Contains(kv.Key))
            .ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.OrdinalIgnoreCase);

        var chain = new List<IPAddress>();
        if (headers.TryGetValue("X-Forwarded-For", out var xff))
        {
            foreach (var part in xff.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                if (IPAddress.TryParse(part, out var parsed)) chain.Add(parsed);
        }
        chain.Add(remoteIp);

        IPAddress resolved = remoteIp;
        for (int i = chain.Count - 1; i >= 0; i--)
        {
            if (!IsTrusted(chain[i], trustedCidrs))
            {
                resolved = chain[i];
                break;
            }
        }

        clean["X-Real-IP"] = resolved.ToString();
        return (clean, resolved.ToString());
    }

    private static bool IsTrusted(IPAddress ip, IReadOnlyList<(IPAddress Net, int Prefix)> cidrs)
    {
        var bytes = ip.GetAddressBytes();
        foreach (var (net, prefix) in cidrs)
        {
            var netBytes = net.GetAddressBytes();
            if (bytes.Length != netBytes.Length) continue;
            int fullBytes = prefix / 8, remBits = prefix % 8;
            bool match = bytes.Take(fullBytes).SequenceEqual(netBytes.Take(fullBytes));
            if (match && remBits > 0)
            {
                byte mask = (byte)(0xFF << (8 - remBits));
                match = (bytes[fullBytes] & mask) == (netBytes[fullBytes] & mask);
            }
            if (match) return true;
        }
        return false;
    }
}
```
````

---

## Practical Hands-On Verification CLI Workflows

### 1. Observe an `HTTP CONNECT` Tunnel Through a Forward Proxy

```bash
curl -v --proxy http://127.0.0.1:3128 https://example.com/ -o /dev/null
```

**Expected Output:**

```text
*   Trying 127.0.0.1:3128...
* Connected to 127.0.0.1 (127.0.0.1) port 3128
* Establish HTTP proxy tunnel to example.com:443
> CONNECT example.com:443 HTTP/1.1
> Host: example.com:443
< HTTP/1.1 200 Connection Established
* CONNECT tunnel established, response 200
* ALPN: curl offers h2,http/1.1
* TLSv1.3 (OUT), TLS handshake, Client hello (1):
```

Notice that `CONNECT` happens in plain HTTP/1.1 first, and the TLS 1.3 handshake runs inside the established tunnel end-to-end with `example.com`.

### 2. Test Whether an Upstream Reverse Proxy Strips Spoofed `X-Forwarded-For`

```bash
curl -sS -H "X-Forwarded-For: 127.0.0.1" -H "Connection: X-Custom-Probe" https://httpbin.org/headers
```

**Expected Output:**

```text
{
  "headers": {
    "Host": "httpbin.org",
    "X-Amzn-Trace-Id": "Root=1-6732a1b4-...",
    "X-Forwarded-For": "127.0.0.1, 203.0.113.55"
  }
}
```

Watch how the proxy **appends** your real public IP (`203.0.113.55`) to the right while the spoofed `127.0.0.1` sits on the left—proving why your application must walk right-to-left across trusted proxy hops!

### 3. Verify L4 SNI Routing & Certificate Termination on a Proxy Endpoint

```bash
openssl s_client -connect 93.184.215.14:443 -servername example.com -brief
```

**Expected Output:**

```text
CONNECTION ESTABLISHED
Protocol version: TLSv1.3
Ciphersuite: TLS_AES_256_GCM_SHA384
Peer certificate: CN = *.example.com
Verification: OK
```

Changing `-servername` checks whether an L4 SNI router or L7 multi-tenant reverse proxy selects the right upstream certificate and backend pool.

---

## Pause and Think

> [!exercise] Your API sits behind Cloudflare (`1` trusted proxy hop) and an internal Nginx ingress (`1` trusted proxy hop). A request arrives at your Go service from socket peer `10.0.2.15` with header `X-Forwarded-For: 10.0.0.1, 198.51.100.77, 172.70.12.4`. Which IP belongs to the real client, and why? Decide before opening the answer.

<details><summary>Answer</summary>

The real client IP is **`198.51.100.77`**. Walking right-to-left:
1. Socket peer `10.0.2.15` is your internal Nginx ingress (trusted hop 1 — skip).
2. `172.70.12.4` was appended by Nginx when it received the connection from Cloudflare (trusted hop 2 — skip).
3. `198.51.100.77` was appended by Cloudflare when the external user connected to Cloudflare's edge (first untrusted IP — **real client**).
4. `10.0.0.1` on the far left was injected by the caller to try to spoof an internal address and must be ignored.

</details>

---

## Operational Validation Checkpoints

<details><summary><strong>Checkpoint 1: Choosing L4 Passthrough vs. L7 Termination for Mutual TLS</strong></summary>

**Scenario:** A fintech platform requires strict end-to-end **mutual TLS (mTLS)** between partner banks and the `payments-core` Kubernetes pods so that no cloud load balancer ever holds partner-facing private keys or decrypted card payloads. Should you deploy an L4 NLB or an L7 ALB in front of the cluster?

**Solution:**
Deploy an **L4 TCP / SNI Passthrough** load balancer (like AWS NLB or HAProxy `mode tcp`) with `PROXY protocol v2` enabled if you still need the partner's source IP. Because an L4 proxy does not decrypt TLS, it never sees plaintext payloads or needs the pod's private keys, while partner client certificates terminate straight inside `payments-core` (or its Envoy sidecar).

</details>

<details><summary><strong>Checkpoint 2: Active `/healthz` Passes While Users See 502s</strong></summary>

**Scenario:** Pod `api-3` loses its database connection pool due to a stuck DNS lookup. Its `/healthz` endpoint only checks process liveness and keeps returning `200 OK`, so Nginx's `5 s` active probe keeps routing `25%` of live checkout traffic to `api-3`, returning `500`/`502` to shoppers. How do you harden health checking?

**Solution:**
Enable **passive outlier detection** alongside active probes: configure Envoy/Nginx (`max_fails=3 fail_timeout=15s` or Envoy `outlier_detection` on consecutive `5xx`/gateway errors) with **`max_ejection_percent: 50`**. Live traffic failures eject `api-3` within milliseconds rather than waiting for `/healthz`, while the `50%` ejection cap prevents cascading blackholes if every pod hits a temporary upstream hiccup simultaneously.

</details>

<details><summary><strong>Checkpoint 3: Missing `PROXY Protocol` Breaks Allowlists on L4</strong></summary>

**Scenario:** After switching a reverse proxy from L7 HTTP mode to L4 TCP passthrough, your backend logs show the load balancer's private IP (`10.2.0.8`) instead of client IPs, because L4 TCP cannot inject `X-Forwarded-For` headers into encrypted TLS frames. How do you preserve client IP without decrypting TLS?

**Solution:**
Enable **HAProxy `PROXY protocol v2`** on both the L4 load balancer and the backend listener (Nginx `listen 443 ssl proxy_protocol;` / Envoy `proxy_protocol` listener filter). The L4 proxy prepends a tiny binary header containing the original client IP and port *before* the TLS `ClientHello` bytes—strictly restrict port access to the LB security group so untrusted callers cannot forge `PROXY` headers directly.

</details>

---

## Common Mistakes & Troubleshooting

### What Goes Wrong

- **Reading `X-Forwarded-For[0]`:** Lets any caller pass `X-Forwarded-For: 127.0.0.1` to defeat rate limits, geo-fencing, and admin allowlists.
- **Unrestricted `HTTP CONNECT` open forward proxy:** Leaving a forward proxy reachable on a public IP turns your server into an open relay used by attackers to hide traffic or pivot into internal VPC endpoints (`169.254.169.254` metadata SSRF!).
- **Ejecting `100%` of backends on outlier detection:** Without `max_ejection_percent`, a momentary `500` burst across all pods makes the proxy mark *every* healthy pod down simultaneously.
- **Forgetting `X-Forwarded-Proto`:** Backend thinks an HTTPS request terminated at Nginx was plain HTTP and enters an infinite `301 https://...` redirect loop.

### Common Myths

- **"A reverse proxy always decrypts TLS."** False. L4 reverse proxies (`NLB`, HAProxy `mode tcp`, Envoy SNI proxy) route encrypted TLS streams solely by IP/port or `ClientHello` SNI without ever holding a private key.
- **"Setting `X-Real-IP` on Nginx automatically protects the backend."** Only if the backend refuses direct connections bypassing Nginx and Nginx itself overwrites (rather than trusts) incoming headers from untrusted clients.
- **"Active `/healthz` probes guarantee healthy user requests."** False. Shallow liveness checks frequently return `200 OK` during partial gray failures, requiring passive outlier detection on real traffic.

| Symptom | Root Cause | Fix |
| :--- | :--- | :--- |
| Infinite `301 https://` redirect loop behind ALB/Nginx | Backend checks `req.Scheme == "https"`, unaware TLS terminated at proxy | Forward `X-Forwarded-Proto: https` (or `Forwarded`) and trust it only from proxy CIDR |
| Rate limiter blocks *every* user under one IP | Limiter reads `remote_addr` (the proxy IP) instead of resolved client IP | Walk `X-Forwarded-For` right-to-left skipping trusted proxy CIDRs |
| `502` or protocol error after forwarding WebSocket/gRPC | Proxy stripped `Upgrade` or forwarded raw `Transfer-Encoding` wrongly | Explicitly configure proxy `Upgrade` + `Connection: upgrade` handling per route |

---

## Recap in Three Lines

1. **Forward proxies** govern outbound client traffic (filtering, caching, and tunneling HTTPS via `CONNECT`), while **reverse proxies** shield inbound servers (TLS termination, WAF, routing, and pooling).
2. Choose **L4 passthrough** when end-to-end TLS/mTLS or raw TCP speed matters, and **L7 termination** when you need HTTP routing, WAF inspection, or header/compression control.
3. Strip RFC 9110 **hop-by-hop headers** before internal enrichment, resolve `X-Forwarded-For` **right-to-left across trusted proxy CIDRs**, and pair active probes with capped **passive outlier detection**.

---

## Interview questions

> [!interview]
> **How do you explain the difference between a forward proxy and a reverse proxy, and where does a load balancer fit?**  
> A forward proxy sits in front of **clients** to govern outbound egress (allowlists, caching, `HTTP CONNECT` tunneling). A reverse proxy sits in front of **servers** to shield and scale origins (TLS termination, WAF, routing, slow-client buffering). A load balancer or API gateway is a reverse proxy—the site owner operates it and clients never see the backend topology.

> [!interview]
> **An attacker bypasses your IP rate limiter by sending a fake `X-Forwarded-For` header. How do you fix it?**  
> Stop reading the leftmost IP (`xff[0]`), which is client-controlled. Start from the TCP `remote_addr`, walk `X-Forwarded-For` **right-to-left**, skip only your own trusted proxy CIDRs (e.g., Cloudflare/ALB subnets), and take the first untrusted IP as the true client IP.

> [!interview]
> **How does `Connection` header smuggling work, and why aren't active `/healthz` checks enough for reverse proxies?**  
> Under RFC 9110, any header name listed inside `Connection` becomes hop-by-hop and must be stripped before forwarding; proxies must strip `Connection` targets **before** adding internal auth headers. For health, `/healthz` often returns `200` during partial gray failures, so pair active probes with passive outlier detection capped by `max_ejection_percent` (~30–50%).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Forward & Reverse Proxies Quiz](/practice/quizzes/networking-forward-and-reverse-proxies/).

<details>
<summary><strong>1. How does a browser establish an end-to-end HTTPS session through a non-intercepting forward proxy?</strong></summary>

It sends `CONNECT host:443`, receives `200 Connection Established`, and then runs a normal TLS 1.3 handshake inside the raw TCP tunnel.
</details>

<details>
<summary><strong>2. Why put Nginx in front of Gunicorn or Uvicorn even when Gunicorn speaks HTTP?</strong></summary>

Nginx terminates TLS, serves static files, enforces body limits, and buffers slow 20-second mobile uploads so Gunicorn/Uvicorn workers are only busy for milliseconds.
</details>

<details>
<summary><strong>3. When should you choose L4 TCP/SNI passthrough instead of L7 HTTP termination?</strong></summary>

When backend pods must terminate end-to-end TLS/mTLS themselves or you need ultra-low-latency raw TCP forwarding without decrypting payloads.
</details>

<details>
<summary><strong>4. Which direction must you parse `X-Forwarded-For` to prevent IP spoofing?</strong></summary>

**Right-to-left** from TCP `remote_addr`, skipping only known trusted proxy CIDRs.
</details>

<details>
<summary><strong>5. What causes an infinite `301 https://` redirect loop behind an ALB or Nginx reverse proxy?</strong></summary>

TLS terminates at the proxy, which talks plain HTTP to the backend; the backend sees `http://` and redirects to `https://` unless it honors `X-Forwarded-Proto: https` from a trusted proxy CIDR.
</details>

<details>
<summary><strong>6. Why must passive outlier detection cap `max_ejection_percent` (e.g., 30–50%)?</strong></summary>

So a transient downstream blip or bad request doesn't eject 100% of upstream pods and cause a total self-inflicted outage.
</details>

---

## Interview Practice Questions

Each question is tagged by kind: **Basic** (definitions), **Scenario** (apply it to a system), and **Tricky** (deep follow-ups). Answer out loud before opening the solution.

<details>
<summary><strong>1. What's the difference between a forward and a reverse proxy? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Forward acts for clients (outbound control/hiding). Reverse acts for servers (inbound TLS/WAF/routing, hiding backends). Ask who put it there and whose identity it hides.

</details>

<details>
<summary><strong>2. What can a reverse proxy offload from app servers? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
TLS termination, host/path routing, load balancing, caching, gzip/brotli, rate and body-size limits, and buffering slow clients so workers are not pinned for seconds.

</details>

<details>
<summary><strong>3. How does HTTPS travel through a non-intercepting forward proxy? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Client sends `CONNECT host:443`; proxy replies `200 Connection Established` and tunnels bytes. TLS is end-to-end—proxy sees hostname (SNI/`CONNECT` target), not content.

</details>

<details>
<summary><strong>4. Is a load balancer a forward or reverse proxy? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Reverse. The site owner runs it; clients never see the backends. API gateways and cloud ALBs are reverse proxies with extra auth/policy features.

</details>

<details>
<summary><strong>5. Servers must call only Stripe and a package mirror. How? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Force egress through a forward/egress proxy or cloud firewall allow-list, block direct internet in network rules, log every request, deny by default.

</details>

<details>
<summary><strong>6. Why put Nginx in front of Gunicorn/Uvicorn? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Nginx terminates TLS, serves static files, compresses, enforces limits, and buffers slow clients. Four 20 s mobile uploads would otherwise pin all four workers; with Nginx each worker is busy ~milliseconds.

</details>

<details>
<summary><strong>7. After adding a reverse proxy, every log shows the same client IP. Why? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
The app sees the proxy. Set `X-Forwarded-For`/`Forwarded` and trust it **only** from the proxy's IP, resolving client identity right-to-left across trusted hops.

</details>

<details>
<summary><strong>8. When L4 passthrough vs L7 termination? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
L4 when backends must terminate TLS/mTLS or you need raw TCP at huge scale. L7 when you need path/header routing, WAF, canaries, or upstream HTTP pooling.

</details>

<details>
<summary><strong>9. Can a corporate forward proxy read HTTPS? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Normally no—`CONNECT` tunnels ciphertext. It can only read content with TLS interception: install a corp root on laptops and re-encrypt at the proxy.

</details>

<details>
<summary><strong>10. Attacker bypasses IP rate limits despite `X-Forwarded-For`. Fix? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Stop trusting the leftmost value. Walk from the right with TCP `remote_addr`, skip only trusted proxy CIDRs, use the first untrusted IP as the client.

</details>

<details>
<summary><strong>11. What are hop-by-hop headers, and how does `Connection` smuggling work? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Hop-by-hop headers apply to one TCP link and must not be forwarded. Names listed inside `Connection` also become hop-by-hop—strip them **before** adding trusted internal headers, or attackers can delete auth roles.

</details>

<details>
<summary><strong>12. Why isn't `/healthz` enough, and what cap does outlier detection need? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Active checks miss gray failures (`/healthz` 200 while business routes 502). Passive outlier ejection helps but must cap `max_ejection_percent` (~30–50%) so a blip cannot empty the pool. NAT alone ≠ egress domain control.

</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Forward & Reverse Proxies — Master Cheat Sheet
> ### 1. Forward vs. Reverse & L4 vs. L7
> - **Forward Proxy (Client-side):** Egress allowlists, shared static IP, `CONNECT host:443` → `200 Connection Established` TLS tunnel.
> - **Reverse Proxy (Server-side):** Nginx, Envoy, HAProxy, ALB — TLS termination, WAF, rate limiting, slow-client buffering, health checks.
> - **L4 Passthrough vs. L7:** L4 routes by IP/port/`SNI` (keeps E2E mTLS); L7 decrypts HTTP for path/header routing & upstream pooling.
>
> ### 2. Header Hygiene & Health Checks
> - **`X-Forwarded-For`:** Proxies append on the right; resolve **right-to-left** from `remote_addr` skipping trusted proxy CIDRs.
> - **Hop-by-hop headers:** `Connection`, `Keep-Alive`, `TE`, `Transfer-Encoding`, `Upgrade` + names inside `Connection` → **strip before** internal auth enrichment.
> - **Outlier detection:** Pair active `/healthz` with passive `5xx`/timeout ejection capped at `max_ejection_percent` (30–50%).
>
> ### 3. Production Checklist
> - [ ] Never expose synchronous app workers (Gunicorn/PHP-FPM) directly to slow internet clients without Nginx/ALB buffering.
> - [ ] Forward `X-Forwarded-Proto` and trust proxy headers *only* from trusted proxy CIDRs.
> - [ ] Strip hop-by-hop headers before injecting internal identity/role headers.
> - [ ] Configure explicit `Upgrade` + `Connection: upgrade` handling on WebSocket/gRPC routes.

---

## Free PDF notes

Download these notes as a printable PDF with the proxy diagrams, header sanitization rules, and interview answers: [SD-N-027.pdf](/notes/system-design/SD-N-027.pdf).

---

## Sources

- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110), `CONNECT` tunneling, hop-by-hop headers, and `Connection` semantics.
- [RFC 7239: Forwarded HTTP Extension](https://www.rfc-editor.org/rfc/rfc7239), standardized proxy forwarding headers and security considerations.
- [RFC 6066: Transport Layer Security (TLS) Extensions](https://www.rfc-editor.org/rfc/rfc6066), Server Name Indication (`SNI`) used in L4 and L7 routing.
- [Envoy Proxy Architecture: Outlier Detection & HTTP Connection Manager](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/outlier), production L4/L7 proxying and passive health checking.
- [NGINX Reverse Proxy Guide](https://docs.nginx.com/nginx/admin-guide/web-server/reverse-proxy/), upstream header handling and buffering.

---

## Next

Next comes [Lesson 28: CDNs — Moving Bytes Closer to the Speed of Light](../28-cdns/README.md): how global reverse proxies eliminate cross-ocean handshakes, prevent thundering herds with Origin Shielding, and lock origins down against WAF bypass. See [the track overview](../README.md) for the whole series.
