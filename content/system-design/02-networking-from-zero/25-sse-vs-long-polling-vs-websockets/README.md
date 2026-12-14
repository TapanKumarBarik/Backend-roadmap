# Lesson 25: SSE vs Long Polling vs WebSockets

<!-- hero: hld -->
**Track 02: Networking from Zero · Lesson 25 of 30** · Prerequisites: [Lesson 24: WebSockets](../24-websockets/README.md) and [Networking From Zero Overview](../README.md)

> [!sixty]
> 1. **Match transport complexity to data direction.** Short polling asks on a timer, long polling holds until news, SSE streams one-way server-to-client over plain HTTP, and WebSockets provide a full-duplex pipe.
> 2. **SSE + HTTP/2 is the default for AI LLM streaming.** Plain `text/event-stream` keeps standard HTTP auth, WAFs, `401`/`429` status codes, and stateless load balancers without WebSocket upgrade overhead.
> 3. **`Last-Event-ID` gives gap-free resume for free.** Emit monotonic `id:` lines so browser `EventSource` clients automatically reconnect and replay missed events from a Redis stream or ring buffer.
> 4. **Always disable proxy buffering on streams.** Set `X-Accel-Buffering: no`, `Cache-Control: no-cache`, and `Content-Encoding: identity`, and emit `: keepalive\n\n` every 15–25s so LBs don't snip quiet connections.
> 5. **Avoid HTTP/1.1 6-connection starvation and thundering herds.** Serve SSE over HTTP/2 (`h2`) so multiple tabs multiplex on one socket, and jitter long-poll timeouts so 50k clients don't reconnect in lockstep.

> [!TIP]
> **Free PDF Notes:** [Download SD-N-025.pdf](/notes/system-design/SD-N-025.pdf)

## Roadmap

Choosing the wrong real-time transport either wastes 95% of your database QPS on empty polls or saddling your team with stateful WebSocket gateways when data only flows one way.

After this lecture you will be able to:
- Choose cleanly between Short Polling, Long Polling, Server-Sent Events (SSE), and WebSockets based on data direction and latency targets.
- Implement `text/event-stream` endpoints with `id:`, `event:`, `data:`, and `: keepalive` heartbeats for gap-free `Last-Event-ID` resume.
- Prevent proxy buffering and HTTP/1.1 6-tab connection starvation in Nginx, CDNs, and cloud load balancers.
- Authenticate SSE streams via `fetch()` + `ReadableStream` when `POST` bodies or `Authorization` headers are required.
- Eliminate long-poll thundering herds using jittered timeouts and staggered gateway drains.

> [!key]
> Use **SSE over HTTP/2** whenever real-time updates flow **server-to-client** (LLM token streams, live feeds, build logs); reserve **WebSockets** for high-frequency bidirectional traffic and **Long Polling** as a proxy-friendly fallback.

> [!NOTE]
> **The Golden Rule of Real-Time Transport Selection:** Match transport complexity strictly to data direction: use **Server-Sent Events (`SSE`)** over HTTP/2 whenever updates flow **server-to-client** (AI LLM token streams, live feeds, build logs) for native `Last-Event-ID` resume and stateless HTTP middleware compatibility; reserve **WebSockets** for high-frequency bidirectional chat/games, and **Long Polling** only as a fallback behind proxies that forbid persistent streams.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Short polling** | Client asks *"Anything new?"* on a fixed timer (`every 2s`). | Simplest stateless pattern, but wastes `>95%` of QPS and DB reads on empty responses. |
| **Long polling** | Client sends `GET` and server holds it open until an event or timeout. | Delivers instant push over plain HTTP, yet must rebuild an HTTP request after every message. |
| **Server-Sent Events (`SSE`)** | A single long-lived HTTP response streaming UTF-8 events (`text/event-stream`). | Native browser `EventSource` stream with automatic reconnect and resume over standard HTTP. |
| **`Last-Event-ID`** | HTTP request header browsers send automatically on SSE reconnects. | Enables gap-free replay from a Redis stream, ring buffer, or Kafka offset after drops. |
| **Keep-alive comment** | An SSE line starting with a colon (`: ping\n\n`) ignored by parsers. | Keeps ALB, Cloudflare, and Nginx idle timers (`60–100s`) alive without firing client events. |
| **Proxy buffering** | Reverse proxies holding small response chunks in RAM/disk before forwarding. | Batches tiny `20`-byte LLM tokens for seconds unless disabled via `X-Accel-Buffering: no`. |
| **Thundering herd** | `50,000` clients reconnecting at the exact same millisecond. | Triggered when fixed `30s` long-poll timeouts or proxy restarts synchronize client retries. |
| **6-connection limit** | HTTP/1.1 browser cap allowing only `6` TCP sockets per domain. | Causes multi-tab SSE starvation under HTTP/1.1—solved completely by HTTP/2 multiplexing. |

---

## Visual Mental Models & Architecture

### The Question: Why Do AI Chatbots Stream Over SSE Instead of WebSockets?

In [Lesson 24](../24-websockets/README.md) we built full-duplex WebSockets that deliver sub-millisecond frames in both directions. Yet inspect the Network tab of ChatGPT, Claude, or nearly every modern AI inference API and you won't see `101 Switching Protocols`. Instead, you'll see a plain HTTP request returning `Content-Type: text/event-stream` (**Server-Sent Events**). Why do production LLM APIs—and live status dashboards—deliberately skip WebSockets?

### An Everyday Picture First: Checking the Mailbox, Waiting on Hold, Tuning Radio, and Calling

- **Short Polling:** Walking out to your mailbox every `60` seconds. Most trips come back empty, wearing out your shoes (`CPU` and `QPS`).
- **Long Polling:** Calling the ticket counter and staying on hold until a ticket prints—instant answer when ready, *but* the clerk hangs up as soon as one ticket prints so you must redial immediately for the next one.
- **Server-Sent Events (`SSE`):** Tuning into a one-way live FM broadcast. You make **one** connection and listen smoothly as numbered announcements arrive (`id: 42`, `data: ...`). Drive under a tunnel and your radio automatically re-tunes and asks for `Last-Event-ID: 42`.
- **WebSockets:** A full two-way phone call where both people interrupt anytime. Powerful, yet unnecessary overhead when only the broadcaster is speaking!

#### 1. Short Polling vs Long Polling

```mermaid
sequenceDiagram
    participant C as Browser Client
    participant S as Backend API

    Note over C,S: Short Polling (2s timer - wasted requests)
    C->>S: GET /updates -> 200 OK [] (Empty!)
    C->>S: GET /updates (2s later) -> [event 1]

    Note over C,S: Long Polling (held open -> re-poll each event)
    C->>S: GET /updates?since=1 (held up to 30s)
    S-->>C: 200 OK [event 2] (at T+9s)
    C->>S: Immediately opens GET /updates?since=2
```

#### 2. SSE with Automatic Last-Event-ID Resume

```mermaid
sequenceDiagram
    participant C as Browser Client
    participant S as Backend API

    C->>S: GET /stream (Accept: text/event-stream)
    S-->>C: 200 OK (text/event-stream)
    S-->>C: id: 41, data: hello
    S-->>C: id: 42, data: world
    Note over C,S: Network drops temporarily!
    C->>S: Auto-reconnect (Last-Event-ID: 42)
    S-->>C: Replays id: 43 cleanly (zero missed events)
```

*Figure 1. Wire behavior compared across Short Polling, Long Polling, and Server-Sent Events (SSE), highlighting SSE's built-in `Last-Event-ID` gap-free resume.*

> [!model]
> Think of **Short Polling** as checking your mailbox every 60 seconds, **Long Polling** as waiting on hold until one ticket prints (then hanging up and redialing), **SSE** as tuning into a numbered FM radio broadcast (`Last-Event-ID` lets you resume after a tunnel), and **WebSockets** as a full two-way phone call.

> [!pitfall]
> **Serving SSE over HTTP/1.1 or behind buffered Nginx.** Under HTTP/1.1, opening 6 browser tabs with `EventSource` exhausts the browser's 6-connection-per-origin limit and freezes normal `fetch()` calls. Meanwhile, leaving `proxy_buffering on` or `gzip on` holds 20-byte LLM tokens in proxy RAM until the stream finishes.

---

### Deep Dive 1: Short Polling vs. Long Polling (and the 50k Reconnect Stampede)

- **Short Polling** hits your database on a fixed cadence regardless of whether data changed. With `50,000` active browser tabs polling every `2` seconds, your backend absorbs `25,000 req/s` (`1.5M req/min`) just to return `[]` `98%` of the time. Even with `304 Not Modified`, TLS/LB parsing and auth middleware burn real CPU.
- **Long Polling** keeps an HTTP request open until an event arrives or a server timeout (`~25–30s`) expires, returning empty `204`/`200 []` so the client immediately opens the next poll. It cuts wasted traffic cleanly and passes through strict corporate proxies that block upgrades.
- **The Thundering Herd Hazard:** If `50,000` clients all time out at the exact `30.000s` mark—or reconnect simultaneously when a gateway pod restarts cleanly—those `50,000` synchronized HTTP requests hit your load balancer in one spike, saturating CPU and connection pools. Long polling therefore **must** randomize server hold timeouts (`25s + random(0, 5s)`) and client reconnect delays.

---

### Deep Dive 2: SSE Wire Format, `Last-Event-ID` Resume, and the HTTP/1.1 6-Tab Hazard

**Server-Sent Events (`SSE`)** is plain UTF-8 text over a single HTTP response with `Content-Type: text/event-stream`. Each event is a sequence of `field: value` lines terminated by a blank line (`\n\n`):

```http
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-cache
X-Accel-Buffering: no
Content-Encoding: identity

retry: 3000
: keepalive

id: 101
event: token
data: {"delta":"Hello"}

id: 102
event: token
data: {"delta":" world"}

```

Notice the five building blocks:
1. **`event:`** Names the custom event type (`token`, `status`, `done`) handled via `eventSource.addEventListener("token", ...)` (defaults to `message`).
2. **`id:`** Monotonic event cursor stored automatically by the browser; if TCP drops, `EventSource` automatically sends **`Last-Event-ID: 102`** on reconnect so the backend replays `103+` cleanly.
3. **`data:`** UTF-8 payload (repeat `data:` lines for multi-line messages; always end the block with `\n\n`).
4. **`retry:`** Millisecond backoff hint (`3000` = `3s`) telling `EventSource` how long to wait before reconnecting.
5. **`: comment`** Any line beginning with `:` is ignored by the `EventSource` parser—making `: ping\n\n` every `15s` the clean way to prevent load-balancer idle timeouts!

**The HTTP/1.1 6-Tab Connection Exhaustion Trap vs. HTTP/2:** Because `EventSource` stays open indefinitely, over **HTTP/1.1** browsers enforce a global cap of **`6` concurrent TCP connections per domain** (`api.example.com`) shared across *all* open browser tabs! Open `6` tabs listening to `/events`, and opening a `7th` tab—or even calling `fetch("/api/save")` in tab `1`—hangs waiting for a free socket! Over **HTTP/2** (or HTTP/3), all `6` (or `100`) SSE streams share **one multiplexed TCP connection** (`MAX_CONCURRENT_STREAMS = 100+`), eliminating tab starvation effortlessly!

---

### Deep Dive 3: Why AI LLM Streaming Prefers SSE & Reverse-Proxy Buffering Traps

Why do OpenAI, Anthropic, and modern AI gateways stream `POST /v1/chat/completions` over **`SSE`** (consumed in the browser via `fetch()` `ReadableStream` or `EventSource` for `GET`) instead of WebSockets?

1. **Zero Stateful Upgrade Overhead:** Standard `HTTP` requests route naturally through stateless CDNs, WAFs, API gateways, bearer-token auth middleware, and standard HTTP error statuses (`401`, `429 Too Many Requests` with `Retry-After`) *before* the stream begins.
2. **Natural 1:1 Request-to-Stream Lifecycle:** Prompting an LLM sends one JSON payload once, then streams `100–2,000` tiny text deltas strictly server-to-client, then closes cleanly (`data: [DONE]\n\n`). There is no bidirectional chatter during generation.
3. **Reverse-Proxy Buffering Traps:** Because reverse proxies like **Nginx**, **Envoy**, and **CloudFront** try to optimize throughput by collecting small writes into `4–32 KB` buffers (or running `gzip` compression, which buffers until compression blocks fill!), tiny `20`-byte LLM token chunks can sit stuck at the proxy for `10+` seconds until the response finishes. You must disable buffering at every layer:
   - **`X-Accel-Buffering: no`** (tells Nginx/Ingress not to buffer this response, even if `proxy_buffering on` globally).
   - **`Cache-Control: no-cache, no-transform`** (prevents intermediate caches/CDNs from caching or compressing/rewriting the stream).
   - **`Content-Encoding: identity`** (or disabling `gzip` for `text/event-stream` MIME types—gzip buffers chunks before flushing!).

```mermaid
flowchart TD
    D1{"Bidirectional Updates?"} -->|"Yes"| WS["WebSockets"]
    D1 -->|"No"| D2{"Streams OK?"}
    D2 -->|"Yes"| SSE["SSE (Events)"]
    D2 -->|"No"| LP["Long Polling"]
```

*Figure 2. Architecture decision flowchart: pick SSE over HTTP/2 for one-way streams and AI tokens, WebSockets for true full-duplex traffic, and jittered Long Polling only as a restrictive firewall fallback.*

---

## Systematic Reference & Comparison Grid

### Real-Time Transport Architecture Decision Matrix

| Criteria | Short Polling | Long Polling | Server-Sent Events (`SSE`) | WebSockets |
| :--- | :--- | :--- | :--- | :--- |
| **Direction** | Client -> Server (`poll`) | Server -> Client (via held `GET`) | **Server -> Client** (`1` stream) | **Full-Duplex** (Both ways) |
| **Protocol / Framing** | Plain HTTP `GET` | Plain HTTP `GET` | Plain HTTP (`text/event-stream`) | `101 Upgrade` / RFC 6455 Binary |
| **Binary Payloads** | Yes | Yes | UTF-8 text only (Base64 if binary) | **Native binary** + UTF-8 text |
| **Auto-Reconnect & Resume** | Manual | Manual (race-prone) | **Built-in** (`retry:` + `Last-Event-ID`) | Manual (must code backoff + cursor) |
| **HTTP Middleware / WAF / LB** | **Native** | **Native** | **Native** (needs buffering off) | Requires `Upgrade` / stateful pods |
| **HTTP/1.1 6-Tab Risk** | Low (short requests) | Medium (`1` socket/tab) | **High on HTTP/1.1** (**Zero on HTTP/2**) | Low (`1` socket per origin/tab) |
| **Per-Message Overhead** | `~600–800 B` headers | `~600–800 B` headers | `~10–30 B` (`id:`/`data:\n\n`) | **`2–6 B`** frame header |
| **Best Production Fit** | Low-urgency `30s+` checks | Legacy proxy fallback | **LLM token streams, feeds, logs** | **Chat, collaborative docs, games** |

### Request Rate & Bandwidth Math (`10,000` Active Users)

Suppose `10,000` users sit on an order dashboard receiving **`1` real update every `60` seconds** (`167` actual events/sec fleet-wide):

$$\text{Short Polling (every 2s)} = \frac{10{,}000}{2\text{ s}} = 5{,}000\text{ HTTP req/s} \quad (\text{96.7\% wasted!})$$

$$\text{Long Polling (30s hold + updates)} \approx \frac{10{,}000}{30\text{ s}} + 167 \approx 500\text{ HTTP req/s}$$

$$\text{SSE over HTTP/2} = 0\text{ new HTTP req/s once open} \quad (\text{only } 167\text{ tiny }\texttt{data:}\text{ frames/s + }\texttt{: ping}\text{ every 20s})$$

---

## Core Definition & Taxonomic Comparison

**Real-time push is a spectrum of how the server gets news to the client—not a single protocol.** Short polling asks on a timer; long polling holds an HTTP request until news (or timeout); SSE keeps one HTTP response open and writes `data:` events; WebSockets upgrade into a bidirectional framed pipe. **What it is not:** "real-time" does not require WebSockets, and SSE is not limited to browsers—any client that can read a chunked HTTP body can consume it.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Short poll** vs. **long poll** | Short: fixed interval, mostly empty replies. Long: server holds until data/timeout, then client immediately re-asks. | Notifications behind stubborn corporate proxies → long poll fallback. |
| **SSE** vs. **WebSocket** | SSE: server→client over plain HTTP (`text/event-stream`), auto-reconnect + `Last-Event-ID`. WS: bidirectional, upgrade-aware infra. | LLM tokens / live scores → SSE. Chat / games → WS. |
| **`EventSource`** vs. **`fetch` stream** | `EventSource` is GET-only, no custom headers. `fetch` + `ReadableStream` allows `POST` + `Authorization`. | Most LLM APIs use `fetch` streams, not `EventSource`. |
| **HTTP/1.1 6-conn limit** vs. **HTTP/2 streams** | Each H1 `EventSource` occupies one of ~6 slots/host across tabs. H2 multiplexes 100+ streams on one connection. | Seven dashboard tabs freeze REST on H1; fine on H2. |
| **Buffering** vs. **streaming** | Proxy/gzip holding chunks until the end destroys "live" feel. | Need `X-Accel-Buffering: no`, no gzip on the stream, `Cache-Control: no-cache`. |

**Business impact.** Wrong transport wastes orders of magnitude of QPS (polling) or weeks of reconnect/auth plumbing (unnecessary WebSockets). Buffering bugs make AI products feel 10× slower without changing model latency.

---

## Component Anatomy & The Observability Gap

### Anatomy: Four Ways to Deliver Two News Events

```mermaid
flowchart LR
    SP["Short poll: Client ticks every T s"] --> SP_Out["Often empty 200s; news waits up to T (avg T/2)"]
    LP["Long poll: Client GET held <= timeout"] --> LP_Out["200 with body on news; gap while next GET inflight"]
    SSE["SSE: GET Accept: text/event-stream"] --> SSE_Out["200 kept open (id:/event:/data:, : keepalive); drop -> reconnects with Last-Event-ID"]
    WS["WebSocket: Upgrade 101"] --> WS_Out["Full-duplex frames both ways (you build resume)"]
```

### The Observability Gap: Why "Origin Is Fast" Lies

| Vantage Point | What It Captures | What It Hides |
| :--- | :--- | :--- |
| **Origin handler timers** | Time to first `write()` of a token/event. | Proxy/CDN buffering until Content-Length or buffer full. |
| **HTTP QPS dashboards** | Polling storms look like "healthy traffic". | 98% empty long/short polls; SSE looks "idle" while delivering. |
| **Browser Network panel** | One pending SSE request. | Whether tabs exhausted the H1 6-connection pool. |
| **Metrics to add** | Time-to-first-byte/token at the *client*, proxy buffer flags, empty-poll ratio, `Last-Event-ID` resume rate, H1 vs H2 mix for EventSource. | Nothing: they separate model/DB latency from transport/proxy lies. |

---

## Mathematical Model of Poll Waste, SSE Efficiency & Tab Limits

### 1. Worked Example: 10,000 Users, 1 Update/Minute

Short poll every $5$ s:

$$\frac{10{,}000}{5} = 2{,}000\text{ req/s},\quad \approx 98\%\text{ empty},\quad \mathbb{E}[\text{staleness}] = 2.5\text{ s}$$

SSE: $10{,}000$ idle connections and $\approx 10{,}000/60 \approx 170$ small events/s—roughly a **tenth** of the traffic (or less) with near-zero staleness.

### 2. Long-Poll Thundering Herd

If $N$ clients share an identical hold timeout $T$, reconnects synchronize every $T$ seconds at rate $\approx N$ handshakes in a spike. Jitter timeouts over $[T, T+\Delta]$ spreads load by $\sim\Delta$.

### 3. HTTP/1.1 Connection Starvation

With per-host limit $C = 6$, $k$ tabs each holding one SSE stream leave $\max(0, C-k)$ slots for REST. At $k \ge 6$, the next `fetch` waits until an SSE dies—serve SSE over HTTP/2 or share one stream via `SharedWorker`.

### 4. Time-to-First-Token vs Time-to-Last

Same $10$ s model completion: buffered response appears at $t=10$ s; SSE first token at $\sim 300$ ms. Users judge **TTFT**, not total generation time.

---

## Production War Story Post-Mortem: Buffered LLM Stream + Long-Poll Thundering Herd

- **Severity:** SEV-2 (`12`-Second Apparent Time-To-First-Token Freeze + Periodic `502` Spikes)
- **Detection / Resolution Time:** 14 minutes via `curl -N` timestamping; 10 minutes to deploy header & proxy fixes
- **Impact:** Product launched a streaming AI coding assistant over SSE. Internally it felt instant (`180 ms` to first token), yet production users stared at a blank spinner for `12` seconds before `400` tokens dumped onto the screen at once—while a separate legacy long-polling notification banner crashed auth pods every `30` seconds cleanly on the dot.

### What Happened

```mermaid
sequenceDiagram
    participant Browser as User Browser
    participant Nginx as Ingress Nginx (buffering + gzip)
    participant LLM as AI SSE Origin

    Browser->>Nginx: POST /v1/chat/stream
    Nginx->>LLM: Proxies request
    LLM-->>Nginx: Writes 24B SSE chunk + Flush() (T+180ms)
    Note over Nginx: Buffers 24B chunks into 32 KB gzip buffer!
    Note over Browser: Blank spinner for 12 seconds!
    LLM-->>Nginx: Reaches 32 KB / EOF at T+12s
    Nginx-->>Browser: Dumps all 400 tokens at once!
```

### Root Cause Analysis

1. **Ingress Buffering + `gzip` Compression:** Nginx had `proxy_buffering on` (default `8 KB` buffers) and `gzip on` enabled globally. Both mechanisms waited to accumulate multi-kilobyte blocks before flushing bytes to the browser, completely destroying SSE streaming latency!
2. **Synchronized Long-Poll Timeouts:** On a fallback endpoint using `30s` long polling, an ingress reload dropped `40,000` connections together; every client held an identical `30,000 ms` hold timer, locking all `40,000` users into synchronized `30s` waves forever.

### The Fix & Architectural Hardening

- **Anti-Buffering SSE Response Headers:** Emitted `X-Accel-Buffering: no`, `Cache-Control: no-cache, no-transform`, and `Content-Encoding: identity` from the origin handler, and explicitly bypassed Nginx `gzip` on `text/event-stream`.
- **Jittered Long-Poll Hold & Retry:** Changed fixed `30s` holds to `25s + random(0, 10s)` and enforced exponential backoff with full jitter on client reconnects.

---

## Multi-Language Production Implementation

Below is a production-structured **Resumable SSE Streaming Endpoint** supporting `Last-Event-ID` event replay from a bounded ring history, explicit `X-Accel-Buffering: no` / `Cache-Control: no-cache` headers, immediate response flushing, and `15s` `: keepalive` comment heartbeats across Go, TypeScript, Python, and C#.

````carousel
```go
package ssehandler

import (
	"fmt"
	"net/http"
	"strconv"
	"sync"
	"time"
)

type Event struct {
	ID   int64
	Name string
	Data string
}

type StreamServer struct {
	mu      sync.RWMutex
	history []Event // Bounded ring of recent events for Last-Event-ID replay
	subs    map[chan Event]struct{}
}

func NewStreamServer() *StreamServer {
	return &StreamServer{subs: make(map[chan Event]struct{})}
}

func (s *StreamServer) ServeSSE(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("X-Accel-Buffering", "no")       // Disable Nginx buffering
	w.Header().Set("Content-Encoding", "identity") // Prevent gzip chunk delay

	ch := make(chan Event, 64)
	s.mu.Lock()
	s.subs[ch] = struct{}{}
	// Replay missed events strictly newer than Last-Event-ID
	lastID, _ := strconv.ParseInt(r.Header.Get("Last-Event-ID"), 10, 64)
	var missed []Event
	for _, ev := range s.history {
		if ev.ID > lastID {
			missed = append(missed, ev)
		}
	}
	s.mu.Unlock()

	defer func() {
		s.mu.Lock()
		delete(s.subs, ch)
		close(ch)
		s.mu.Unlock()
	}()

	_, _ = fmt.Fprint(w, "retry: 3000\n\n")
	for _, ev := range missed {
		_, _ = fmt.Fprintf(w, "id: %d\nevent: %s\ndata: %s\n\n", ev.ID, ev.Name, ev.Data)
	}
	flusher.Flush()

	keepAlive := time.NewTicker(15 * time.Second)
	defer keepAlive.Stop()

	for {
		select {
		case <-r.Context().Done():
			return // Client disconnected cleanly
		case <-keepAlive.C:
			_, _ = fmt.Fprint(w, ": keepalive\n\n") // Colon comment resets proxy idle timer
			flusher.Flush()
		case ev := <-ch:
			_, _ = fmt.Fprintf(w, "id: %d\nevent: %s\ndata: %s\n\n", ev.ID, ev.Name, ev.Data)
			flusher.Flush()
		}
	}
}
```
<!-- slide -->
```typescript
import type { IncomingMessage, ServerResponse } from "node:http";

export interface SseEvent {
  id: number;
  event: string;
  data: string;
}

const history: SseEvent[] = []; // Bounded event log (keep last N in prod)
const clients = new Set<ServerResponse>();

export function handleSseRequest(req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",       // Disable Nginx reverse-proxy buffering
    "Content-Encoding": "identity",  // Bypass gzip buffering on streams
  });
  res.flushHeaders();
  res.write("retry: 3000\n\n");

  // Replay missed events if client reconnected with Last-Event-ID
  const lastIdHeader = req.headers["last-event-id"];
  const lastId = typeof lastIdHeader === "string" ? Number.parseInt(lastIdHeader, 10) || 0 : 0;
  for (const ev of history) {
    if (ev.id > lastId) {
      res.write(`id: ${ev.id}\nevent: ${ev.event}\ndata: ${ev.data}\n\n`);
    }
  }

  clients.add(res);
  const keepAlive = setInterval(() => {
    res.write(": keepalive\n\n"); // Ignored by EventSource, resets proxy idle timers
  }, 15_000);

  req.on("close", () => {
    clearInterval(keepAlive);
    clients.delete(res);
    res.end();
  });
}

export function publishSseEvent(ev: SseEvent): void {
  history.push(ev);
  if (history.length > 500) history.shift();
  const frame = `id: ${ev.id}\nevent: ${ev.event}\ndata: ${ev.data}\n\n`;
  for (const res of clients) {
    res.write(frame);
  }
}
```
<!-- slide -->
```python
import asyncio
from collections import deque
from fastapi import FastAPI, Header, Request
from fastapi.responses import StreamingResponse

app = FastAPI()
EVENT_HISTORY: deque[tuple[int, str, str]] = deque(maxlen=500)


@app.get("/events")
async def stream_events(
    request: Request,
    last_event_id: str | None = Header(default=None, alias="Last-Event-ID"),
) -> StreamingResponse:
    resume_after = int(last_event_id) if (last_event_id and last_event_id.isdigit()) else 0

    async def event_generator():
        yield "retry: 3000\n\n"
        # 1. Replay any missed events strictly newer than Last-Event-ID
        for ev_id, ev_name, payload in list(EVENT_HISTORY):
            if ev_id > resume_after:
                yield f"id: {ev_id}\nevent: {ev_name}\ndata: {payload}\n\n"

        # 2. Stream live events with 15s keep-alive comments
        cursor = resume_after
        while not await request.is_disconnected():
            sent = False
            for ev_id, ev_name, payload in list(EVENT_HISTORY):
                if ev_id > cursor:
                    cursor = ev_id
                    yield f"id: {ev_id}\nevent: {ev_name}\ndata: {payload}\n\n"
                    sent = True
            if not sent:
                yield ": keepalive\n\n"
            await asyncio.sleep(15.0)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",       # Prevent Nginx proxy buffering
            "Content-Encoding": "identity",  # Disable gzip chunk delay
        },
    )
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;

public sealed record SseItem(long Id, string EventName, string JsonData);

public static class SseEndpoints
{
    public static async Task StreamAsync(
        HttpContext ctx,
        IReadOnlyList<SseItem> recentHistory,
        IAsyncEnumerable<SseItem> liveEvents,
        CancellationToken ct)
    {
        ctx.Response.StatusCode = StatusCodes.Status200OK;
        ctx.Response.ContentType = "text/event-stream; charset=utf-8";
        ctx.Response.Headers.CacheControl = "no-cache, no-transform";
        ctx.Response.Headers["X-Accel-Buffering"] = "no";
        ctx.Response.Headers.ContentEncoding = "identity";

        await ctx.Response.WriteAsync("retry: 3000\n\n", ct);

        long.TryParse(ctx.Request.Headers["Last-Event-ID"].ToString(), out long lastId);
        foreach (var item in recentHistory)
        {
            if (item.Id > lastId)
            {
                await ctx.Response.WriteAsync(
                    $"id: {item.Id}\nevent: {item.EventName}\ndata: {item.JsonData}\n\n", ct);
            }
        }
        await ctx.Response.Body.FlushAsync(ct);

        using var keepAliveTimer = new PeriodicTimer(TimeSpan.FromSeconds(15));
        await using var enumerator = liveEvents.GetAsyncEnumerator(ct);
        var nextEventTask = enumerator.MoveNextAsync().AsTask();
        var nextPingTask = keepAliveTimer.WaitForNextTickAsync(ct).AsTask();

        while (!ct.IsCancellationRequested)
        {
            var finished = await Task.WhenAny(nextEventTask, nextPingTask);
            if (finished == nextEventTask)
            {
                if (!await nextEventTask) break;
                var ev = enumerator.Current;
                await ctx.Response.WriteAsync(
                    $"id: {ev.Id}\nevent: {ev.EventName}\ndata: {ev.JsonData}\n\n", ct);
                await ctx.Response.Body.FlushAsync(ct);
                nextEventTask = enumerator.MoveNextAsync().AsTask();
            }
            else
            {
                await nextPingTask;
                await ctx.Response.WriteAsync(": keepalive\n\n", ct);
                await ctx.Response.Body.FlushAsync(ct);
                nextPingTask = keepAliveTimer.WaitForNextTickAsync(ct).AsTask();
            }
        }
    }
}
```
````

---

## Practical Hands-On Verification CLI Workflows

### 1. Stream Live SSE Events Unbuffered and Test `Last-Event-ID` Resume

```bash
curl -N --no-buffer -i \
  -H "Accept: text/event-stream" \
  -H "Last-Event-ID: 100" \
  http://localhost:8080/events
```

**Expected Output:**

```text
HTTP/1.1 200 OK
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-cache, no-transform
X-Accel-Buffering: no
Content-Encoding: identity

retry: 3000

id: 101
event: token
data: {"delta":"Hello"}

: keepalive
```

Notice `-N` (`--no-buffer`) prevents `curl` itself from buffering stdout so you watch each chunk arrive in real time!

### 2. Detect Reverse-Proxy Buffering by Timing Token Arrivals

```bash
curl -N -sS https://api.example.com/v1/stream | awk '{ print strftime("%H:%M:%S"), $0; fflush(); }'
```

**Expected Output (Healthy Unbuffered Stream):**

```text
17:04:01 data: {"delta":"The"}
17:04:01 data: {"delta":" quick"}
17:04:02 data: {"delta":" brown"}
17:04:02 data: {"delta":" fox"}
```

If every line carries the **exact same final timestamp** after a `10`-second pause, an intermediate Nginx, CDN, or WAF proxy is still buffering!

### 3. Verify HTTP/2 Multiplexing on Concurrent SSE Streams

```bash
curl --http2 -sSI https://api.example.com/events | grep -iE 'HTTP/|content-type|x-accel-buffering|cache-control'
```

**Expected Output:**

```text
HTTP/2 200
content-type: text/event-stream; charset=utf-8
cache-control: no-cache, no-transform
x-accel-buffering: no
```

Confirm `HTTP/2 200`—meaning browser tabs share one TCP socket instead of tripping HTTP/1.1's `6`-connection domain ceiling!

---

## Pause and Think

> [!exercise] A customer support team reports that whenever they open `6` ticket tabs of your CRM in Chrome, clicking "Save Comment" on tab `1` spins forever until they close one of the tabs. Your backend logs show zero errors, low CPU, and healthy database latency, and the site serves over `HTTP/1.1` with an SSE stream per tab. Why does tab `1`'s `POST /save` hang? Decide before opening the answer.

<details><summary>Answer</summary>

Browsers enforce a strict **`6` persistent TCP connection limit per hostname over HTTP/1.1**. Each of the `6` open CRM tabs holds `1` open SSE `EventSource` TCP connection (`6 / 6` slots occupied). When the user clicks "Save Comment," `fetch("/api/save")` cannot open a `7th` TCP socket to the same host and stalls in Chrome's local socket queue indefinitely until a tab closes! Enabling **HTTP/2** on the edge load balancer solves this immediately because all `6` SSE streams plus `POST /api/save` multiplex cleanly as streams over **one** TCP connection.

</details>

---

## Operational Validation Checkpoints

<details><summary><strong>Checkpoint 1: SSE vs. WebSockets for a Multiplayer Whiteboard</strong></summary>

**Scenario:** You are designing a real-time collaborative whiteboard where `20` users drag shapes and stream live cursor coordinates at `30` updates/sec (`600` inbound + `12,000` outbound messages/sec). Would you choose SSE or WebSockets?

**Solution:**
Choose **WebSockets**. Cursor coordinates stream rapidly in **both** directions (`client -> server` and `server -> client`), often encoded compactly in binary (`Protobuf`/raw `Float32` structs). With SSE, the client would have to fire `30` separate HTTP `POST` requests/sec per user (`600` full HTTP header envelopes/sec) rather than tiny `2–6`-byte WebSocket frames over a single persistent socket.

</details>

<details><summary><strong>Checkpoint 2: Preventing Duplicate Events During `Last-Event-ID` Replay</strong></summary>

**Scenario:** Your SSE server assigns monotonic IDs (`1, 2, 3...`) stored in a Redis Stream (`XADD`). A mobile user loses Wi-Fi right after reading `id: 42`, reconnects with `Last-Event-ID: 42`, and your handler runs `XRANGE stream 42 +`. Why does the client render event `42` twice?

**Solution:**
Redis `XRANGE start end` is **inclusive** of `start`! When resuming from `Last-Event-ID: 42`, you want events **strictly greater than** `42` (`43+`), so use Redis exclusive syntax `(42` (`XRANGE stream (42 +`) or filter `if ev.ID > lastID` in application code.

</details>

<details><summary><strong>Checkpoint 3: Why `EventSource` Doesn't Support `POST` or Custom `Authorization` Headers</strong></summary>

**Scenario:** You try calling `new EventSource("/v1/chat/completions")` to stream an LLM response, but need to send a `4 KB` JSON prompt body (`POST`) and a `Bearer` token in the `Authorization` header. Why does `EventSource` fail here, and what do modern AI apps use instead?

**Solution:**
The browser `EventSource` API only supports HTTP `GET` and does **not** allow custom request headers (`Authorization`) or request bodies. Modern AI chat frontends therefore send a standard **`fetch("/v1/chat/completions", { method: "POST", headers: { Authorization: ... }, body: ... })`** and read the `text/event-stream` chunks incrementally from `response.body.getReader()` using a lightweight SSE line parser—getting `POST`, custom headers, *and* `HTTP/2` SSE streaming together!

</details>

---

## Common Mistakes & Troubleshooting

### What Goes Wrong

- **Serving SSE over `HTTP/1.1` on the main API domain:** Exhausts the browser's `6`-connection cap as soon as users open multiple tabs, deadlocking normal `fetch()` calls.
- **Leaving Nginx `gzip` or `proxy_buffering` active:** Buffers streaming AI tokens or notifications until kilobytes fill, turning instant `100 ms` UX into multi-second hangs.
- **Omitting `: keepalive\n\n` heartbeats:** Quiet SSE connections get killed silently every `60s` by AWS ALB or Cloudflare idle timeouts, forcing constant reconnects.

### Common Myths

- **"SSE is obsolete because WebSockets exist."** False. SSE is far simpler to scale behind HTTP L7 infrastructure, handles automatic reconnection and `Last-Event-ID` resume natively, and powers the vast majority of production AI LLM streaming APIs.
- **"SSE is limited to `6` connections everywhere."** False. That `6`-connection cap is an **HTTP/1.1** browser limit; over **HTTP/2** and **HTTP/3**, browsers negotiate `100+` concurrent SSE streams inside a single socket (`SETTINGS_MAX_CONCURRENT_STREAMS`).
- **"You don't need `X-Accel-Buffering: no` if your app calls `Flusher.Flush()`."** False. Calling `Flush()` in Go/Node/Python only flushes your application socket to the OS/proxy—Nginx or a CDN sits downstream and will still buffer unless told not to!

| Symptom | Root Cause | Fix |
| :--- | :--- | :--- |
| Browser tab #7 hangs indefinitely | HTTP/1.1 `6`-socket cap exhausted by SSE tabs | Upgrade edge/origin to HTTP/2 (`ALPN: h2`) |
| LLM tokens appear all at once at the end | Nginx `proxy_buffering on` or `gzip on` buffering stream | Send `X-Accel-Buffering: no` + `Content-Encoding: identity` |
| SSE disconnects cleanly every `60` seconds | Load balancer idle timeout during silent intervals | Emit `: keepalive\n\n` comment every `15–25s` |

---

## Recap in Three Lines

1. **Short polling** wastes bandwidth on empty loops and **long polling** risks `50k`-client timeout thundering herds, whereas **SSE** streams UTF-8 `text/event-stream` events natively over HTTP with automatic `Last-Event-ID` resume.
2. **SSE + HTTP/2** eliminates HTTP/1.1's `6`-tab connection starvation and powers AI LLM streaming without stateful WebSocket upgrade complexity.
3. Always pair SSE endpoints with `X-Accel-Buffering: no`, `Cache-Control: no-cache`, `Content-Encoding: identity`, and periodic `: keepalive\n\n` comments so proxies neither delay chunks nor snip quiet streams.

---

## Interview questions

> [!interview]
> **Why do modern AI LLM APIs stream tokens over SSE instead of WebSockets?**  
> LLM inference is a prompt-then-one-way-stream workflow. SSE keeps standard HTTP semantics—`POST` via `fetch()` + `ReadableStream`, `Authorization` headers, WAFs, `401`/`429` responses, and stateless L7 load balancers—without WebSocket `101` upgrade negotiation, custom ping framing, or sticky gateway meshes.

> [!interview]
> **Why does a dashboard freeze when a user opens 7 tabs using `EventSource`?**  
> HTTP/1.1 caps browsers at 6 concurrent TCP connections per host across all tabs. Six open `EventSource` streams consume all 6 slots, starving normal REST `fetch()` calls. Fix it by serving SSE over HTTP/2 (multiplexing 100+ streams on one socket) or sharing one stream across tabs with a `SharedWorker` / `BroadcastChannel`.

> [!interview]
> **How do you prevent proxies from buffering SSE chunks and dropping quiet connections?**  
> Return `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `X-Accel-Buffering: no`, and `Content-Encoding: identity` (disable gzip). Flush after every event and emit `: keepalive\n\n` comment lines every 15–25s so ALB/Cloudflare idle timers do not close silent streams.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question SSE, Long Polling & WebSockets Quiz](/practice/quizzes/networking-sse-vs-long-polling-vs-websockets/).

<details>
<summary><strong>1. When is SSE strictly preferred over WebSockets?</strong></summary>

When data flows primarily **server-to-client** (AI token streams, live feeds, build logs) and you want standard HTTP auth, stateless LBs, and built-in `Last-Event-ID` reconnection.
</details>

<details>
<summary><strong>2. What happens when you serve `EventSource` over HTTP/1.1 across multiple browser tabs?</strong></summary>

Six tabs exhaust the browser's 6-connection-per-domain cap, causing the 7th tab and any REST `fetch()` calls to hang until a socket closes.
</details>

<details>
<summary><strong>3. How does `EventSource` resume without losing events after a brief mobile drop?</strong></summary>

It automatically reconnects and sends the `Last-Event-ID` HTTP header containing the last `id:` received; the server replays missed events from a Redis stream or ring buffer.
</details>

<details>
<summary><strong>4. Why do LLM frontends use `fetch()` + `ReadableStream` instead of `new EventSource()`?</strong></summary>

`EventSource` only supports `GET` and cannot set custom headers like `Authorization: Bearer ...` or send a JSON `POST` prompt body.
</details>

<details>
<summary><strong>5. Which response headers stop Nginx from buffering or compressing an SSE stream?</strong></summary>

`X-Accel-Buffering: no`, `Cache-Control: no-cache`, and `Content-Encoding: identity` (disabling `gzip` on the stream).
</details>

<details>
<summary><strong>6. How do you prevent a 50,000-client thundering herd in Long Polling?</strong></summary>

Add random jitter to server hold timeouts and client reconnect backoff, and drain gateways gradually (15–30s) during deployments.
</details>

---

## Interview Practice Questions

Each question is tagged by kind: **Basic** (definitions), **Scenario** (apply it to a system), and **Tricky** (deep follow-ups). Answer out loud before opening the solution.

<details>
<summary><strong>1. When would you choose SSE over WebSockets? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
When data flows mainly server→client and you want plain HTTP, automatic reconnects with `Last-Event-ID`, and simple infrastructure: notifications, dashboards, streaming LLM tokens. Reserve WebSockets for high-frequency bidirectional traffic.

</details>

<details>
<summary><strong>2. How does long polling work? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
The client sends a request the server holds open until there is data or a timeout (e.g. 30 s). The client immediately sends another. Near real-time, works through any HTTP stack, but costs a full request/response per message and has a small gap between polls.

</details>

<details>
<summary><strong>3. Compare short poll, long poll, SSE, and WebSockets in one breath. [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Short poll = timer, mostly empty. Long poll = hold until news. SSE = one open HTTP response, server→client events. WebSocket = upgraded full-duplex pipe. Pick the simplest that matches data direction.

</details>

<details>
<summary><strong>4. What happens when you serve SSE over HTTP/1.1? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Browsers allow ~6 connections per host across tabs; each `EventSource` takes one. Six tabs starve REST. HTTP/2 multiplexes 100+ streams on one connection—serve SSE over H2 (or share one stream across tabs).

</details>

<details>
<summary><strong>5. Design token streaming for an AI chat product. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Accept the prompt (`POST`), return `text/event-stream`, yield each token as a `data:` line from an async generator, end with `[DONE]`. Disable proxy buffering, serve over HTTP/2, send `: keepalive` comments ~15 s, cancel generation on client disconnect. Prefer `fetch` streams for auth headers.

</details>

<details>
<summary><strong>6. Live scores arrive all at once at the end. What's wrong? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Something buffers: nginx `proxy_buffering`, gzip middleware, or CDN. Set `X-Accel-Buffering: no`, disable compression on the stream, `Cache-Control: no-cache`, and flush after each event. Verify with `curl -N` timestamps to origin vs through proxy.

</details>

<details>
<summary><strong>7. Dashboard freezes with seven tabs open. Why? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
HTTP/1.1 six-connection limit exhausted by six `EventSource` streams. Serve over HTTP/2 or share one SSE via a `SharedWorker`/BroadcastChannel across tabs.

</details>

<details>
<summary><strong>8. Why do major LLM APIs prefer SSE over WebSockets? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Prompt-then-one-way stream fits SSE; keeps ordinary HTTP auth, WAF, `401`/`429`, and stateless LBs—no upgrade, ping framing, or sticky gateway mesh required.

</details>

<details>
<summary><strong>9. `EventSource` can't set `Authorization`. How do you auth SSE? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Cookies (`withCredentials` cross-origin), short-lived token in the URL, or read the stream with `fetch()`/`ReadableStream` (allows headers and `POST`)—how most LLM clients work.

</details>

<details>
<summary><strong>10. Is long polling obsolete? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No. It needs nothing special from proxies/firewalls, so it remains a reliable fallback (e.g. Socket.IO starts on long poll and upgrades). It is just less efficient per message than SSE.

</details>

<details>
<summary><strong>11. How does SSE resume after a mobile blip without custom client code? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Server sends monotonic `id:` lines; `EventSource` reconnects with `Last-Event-ID`. Server replays events newer than that cursor from a short Redis/ring buffer, then resumes live push.

</details>

<details>
<summary><strong>12. What causes a long-poll thundering herd, and how do you stop it? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Identical hold timeouts or mass disconnects make $N$ clients reconnect in lockstep. Jitter server timeouts and client backoff; drain gateways over 15–30 s so deploys do not synchronize the herd.

</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] SSE vs Long Polling vs WebSockets — Master Cheat Sheet
> ### 1. Transport Selection by Data Direction
> - **Short Poll:** Fixed timer (`every 2–5s`); >95% empty responses; high wasted QPS.
> - **Long Poll:** Hold `GET` until event or timeout; works through any firewall; rebuilds HTTP request per message.
> - **SSE (`text/event-stream`):** One-way server→client HTTP stream; native `Last-Event-ID` resume; ideal for LLM tokens & feeds.
> - **WebSockets:** Full-duplex (`101 Switching Protocols`); best for high-frequency bidirectional chat, gaming, and collaborative cursors.
>
> ### 2. SSE Wire Format & Proxy Hygiene
> - **Wire syntax:** `id: 42\nevent: token\ndata: {"t":"hi"}\n\n` (`: keepalive\n\n` every 15–25s).
> - **Required headers:** `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `X-Accel-Buffering: no`, `Content-Encoding: identity`.
> - **Auth + POST:** Use `fetch()` + `response.body.getReader()` instead of `EventSource` when `Authorization` headers or `POST` bodies are needed.
>
> ### 3. Production Checklist
> - [ ] Serve SSE over **HTTP/2** (`ALPN: h2`) to avoid HTTP/1.1's 6-connection-per-origin browser cap.
> - [ ] Verify unbuffered streaming end-to-end with `curl -N` timestamps.
> - [ ] Back `Last-Event-ID` with a bounded Redis stream or ring buffer for gap-free reconnects.
> - [ ] Jitter long-poll timeouts and client backoff to prevent thundering herds.

---

## Free PDF notes

Download these notes as a printable PDF, including the transport decision matrix, SSE wire syntax, and interview answers: [SD-N-025.pdf](/notes/system-design/SD-N-025.pdf).

---

## Sources

- [WHATWG HTML Standard: Server-Sent Events (`text/event-stream`)](https://html.spec.whatwg.org/multipage/server-sent-events.html), `EventSource`, `id:`, `event:`, `retry:`, and `Last-Event-ID` specification.
- [RFC 6202: Known Issues and Best Practices for HTTP Long Polling and Streaming](https://www.rfc-editor.org/rfc/rfc6202), connection caps, proxy timeouts, and buffering pitfalls.
- [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113), stream multiplexing eliminating HTTP/1.1 connection limits.
- [MDN: Using Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events), browser behavior and event stream syntax.

---

## Next

Next comes [Lesson 26: HTTP Streaming, Chunked Transfer and Backpressure](../26-http-streaming-and-backpressure/README.md): how `Transfer-Encoding: chunked` and HTTP/2 `DATA` frames stream multi-gigabyte exports without blowing up RAM, and how TCP `rwnd` propagates backpressure all the way back to your database cursor. See [the track overview](../README.md) for the whole series.
