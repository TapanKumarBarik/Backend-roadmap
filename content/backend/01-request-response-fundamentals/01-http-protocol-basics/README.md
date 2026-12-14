# Module 01: HTTP Protocol Basics

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 2 of 14** · Prerequisites: System overview, DNS, and TCP/TLS handshakes ([Module 00](../00-system-overview-and-request-flow/README.md)) · [SD-B-010: HTTP Fundamentals](https://backendroadmap.com/notes/system-design/SD-B-010.pdf) · [Phase 2, Networking (PDF)](https://backendroadmap.com/notes/system-design/Phase2_Networking_Notes.pdf)

> [!sixty]
> 1. **HTTP/1.1 is structured text on a TCP byte stream.** Every request and response has four parts: start line, headers, mandatory blank CRLF line (`\r\n\r\n`), and optional body.
> 2. **CRLF (`\r\n`) is non-negotiable.** Sending bare `\n` or omitting the final empty `\r\n` causes compliant HTTP/1.1 servers to hang waiting for more headers until `408 Request Timeout`.
> 3. **`Content-Length` counts UTF-8 bytes, not characters.** Multi-byte characters like `é` or `🚀` make `len(str)` smaller than byte length, truncating payloads or hanging sockets if miscalculated.
> 4. **Never combine `Content-Length` and `Transfer-Encoding`.** If a proxy reads `Content-Length` and a backend reads `Transfer-Encoding: chunked`, attackers can smuggle hidden requests onto shared Keep-Alive sockets (CL.TE desync).
> 5. **`Host` is mandatory in HTTP/1.1.** Cloud servers host hundreds of domains on a single IP (virtual hosting), so omitting `Host` triggers an immediate `400 Bad Request`.

> [!NOTE]
> **The Golden Rule of HTTP Wire Framing:** HTTP/1.1 is an ASCII/UTF-8 byte stream delimited strictly by CRLF (`\r\n`) and an empty line (`\r\n\r\n`), with body boundaries governed unambiguously by either `Content-Length` (exact byte count) or `Transfer-Encoding: chunked`—never both, and never bare `\n`.

## Roadmap

Understanding HTTP wire framing turns mysterious hangs, truncated JSON, and request-smuggling vulnerabilities into deterministic byte-level bugs you can spot with `curl -v`.

After this lecture you will be able to:
- Read and hand-craft raw HTTP/1.1 requests and responses with exact `\r\n` and `\r\n\r\n` delimiters.
- Choose between `Content-Length` (fixed size) and `Transfer-Encoding: chunked` (streaming) without causing socket hangs.
- Compute accurate UTF-8 byte lengths for payloads containing multi-byte characters.
- Explain and prevent CL.TE HTTP Request Smuggling under RFC 9112.

> [!key]
> HTTP/1.1 has no built-in packet boundaries on TCP—your parser relies 100% on `\r\n\r\n` to end headers and `Content-Length` or `Transfer-Encoding: chunked` to end the body.

---

## Why This Matters

Every API call, mobile sync, and web page load relies on one simple foundation: **HTTP is plain, structured text sent over a byte pipe**.

When you know its exact wire anatomy, troubleshooting becomes trivial:
* A `502 Bad Gateway` isn't magic — it's an upstream proxy failing to read a valid status line.
* A hanging request isn't a mysterious freeze — it's a missing `\r\n\r\n` boundary or a `Content-Length` mismatch.
* A security exploit like Request Smuggling isn't obscure — it's two servers disagreeing on message boundaries.

---

## 1. Architectural Mental Model & Wire Anatomy

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client
    participant Transport as TCP Socket
    participant Server as HTTP Server

    Note over Client,Transport: Plain Text Stream (ASCII / UTF-8)
    Client->>Transport: Request Line: GET /users HTTP/1.1\r\n
    Client->>Transport: Headers: Host, Accept + \r\n\r\n
    Transport->>Server: Kernel dispatches stream to App
    Note over Server: Executes handler & writes response
    Server->>Transport: HTTP/1.1 200 OK + Headers + \r\n
    Server->>Transport: Body: {"status":"healthy"}
    Transport-->>Client: Delivered & parsed by Client
```

When an HTTP/1.1 parser finishes reading the `\r\n\r\n` delimiter, it determines where the body ends using a strict RFC 9112 precedence tree:

```mermaid
flowchart LR
    Start["Headers End<br/>(\r\n\r\n)"] --> Check["Framing<br/>Check"]
    Check -->|CL & TE| Reject["400 Bad Request"]
    Check -->|TE: chunked| Chunked["Read Hex Chunks"]
    Check -->|CL: N| FixedBytes["Read N Bytes"]
    Check -->|Neither| NoBody["0-Byte / EOF"]
```

> [!model]
> Think of an HTTP/1.1 message like a **sealed shipping crate with a packing slip**: the start line is the shipping label, the headers are the packing slip, `\r\n\r\n` is the cardboard divider separating paperwork from cargo, and `Content-Length` (or chunked markers) tells the warehouse worker the exact weight to unload before opening the next crate.

> [!pitfall]
> **Assuming TCP delivers "one message per `recv()`".** TCP is an unstructured byte stream, not a message queue. A single HTTP request can arrive split across three `recv()` calls, or two pipelined/Keep-Alive requests can arrive in one `recv()`—your parser must buffer until `\r\n\r\n` and then read exact body bytes.

### Anatomy of the Wire Format

Both requests and responses follow an identical 4-part skeleton:

```mermaid
flowchart TD
    S1["1. Start Line (Request Target OR Response Status) + \r\n"] --> S2["2. Headers Block (Header-Name: Value) + \r\n"]
    S2 --> S3["3. Empty Line Separator (\r\n — Mandatory!)"]
    S3 --> S4["4. Optional Body (JSON, bytes, form data)"]
```

### Request vs. Response Comparison

| Component | HTTP Request | HTTP Response |
| :--- | :--- | :--- |
| **Start Line** | `POST /api/v1/orders HTTP/1.1` *(Method + Path + Version)* | `HTTP/1.1 201 Created` *(Version + Status Code + Reason)* |
| **Key Headers** | `Host: api.example.com`<br>`Content-Type: application/json` | `Content-Type: application/json`<br>`Content-Length: 32` |
| **Boundary** | `\r\n\r\n` (Double carriage return + line feed) | `\r\n\r\n` (Double carriage return + line feed) |
| **Body** | `{"item_id": 402, "qty": 1}` | `{"order_id": "ord_987", "status": "ok"}` |

![A GET request and the response to it, side by side. Each is a start line, headers, a blank line (CRLF) and a body.](images/http-request-and-response.svg)

> [!CAUTION]
> **The `\r\n\r\n` Trap:**
> HTTP mandates CRLF (`0x0D 0x0A`). If you send bare `\n` or forget the trailing empty line, the server will keep the socket open waiting for more headers until it hits an idle timeout (`408 Request Timeout`).

### Concrete Examples on the Wire

#### Example A: Minimal GET Request
```http
GET /healthz HTTP/1.1
Host: api.example.com
User-Agent: curl/8.5.0
Accept: */*

```
*(Notice the blank line after `Accept: */*` — without it, the request is incomplete).*

#### Example B: POST Request with JSON Body
```http
POST /checkout HTTP/1.1
Host: api.example.com
Content-Type: application/json
Content-Length: 26

{"plan": "pro", "seats": 3}
```
*(Here `Content-Length: 26` tells the parser to read exactly 26 bytes after the blank line).*

#### Example C: Chunked Streaming Response (Unknown Size)
When generating real-time data or large exports, calculating `Content-Length` upfront is impossible. HTTP uses `Transfer-Encoding: chunked`:

```http
HTTP/1.1 200 OK
Content-Type: text/plain
Transfer-Encoding: chunked

7
Backend
8
 Roadmap
0

```
*(Each chunk starts with its size in hex: `7` bytes (`Backend`), `8` bytes (` Roadmap`), terminated by a final `0` byte chunk).*

---

## 2. Systematic Comparison Grids & Command Reference

### Framing Mechanism & Protocol Evolution Matrix

| Mechanism | Message Boundary Marker | Streaming Support? | Keep-Alive Reuse Safe? | Primary Risk / Failure Mode |
| :--- | :--- | :--- | :--- | :--- |
| **`Content-Length: N`** | Exact `N` bytes after `\r\n\r\n` | No (size must be known upfront) | Yes | Hang/timeout if actual body `< N`; smuggling if `> N` |
| **`Transfer-Encoding: chunked`** | Hex chunk sizes ending in `0\r\n\r\n` | Yes (writes incrementally) | Yes | CL.TE desync if paired with `Content-Length` |
| **`Connection: close` (EOF)** | TCP `FIN` packet closes stream | Yes (responses only) | No (destroys TCP socket) | Truncated payload looks valid if network drops |
| **HTTP/2 & HTTP/3 Binary Frames** | Binary frame length prefix + `END_STREAM` flag | Yes (multiplexed streams) | Yes (single connection) | Eliminates HTTP/1.1 text boundary smuggling |

### Command Reference Cheat Sheet

| Command | Why you use it | What to inspect |
| :--- | :--- | :--- |
| `curl --http1.1 -v http://example.com/` | View exact raw wire text | `>` lines (Request), `<` lines (Response) |
| `curl -s -D - -o /dev/null http://example.com/` | Dump only status and headers | Check `Content-Length`, `Server`, cache tags |
| `curl -X POST -H "Content-Type: application/json" -d '{"ping":1}' -v URL` | Test body framing & payload length | Verify `Content-Length` matches payload bytes |
| `printf "GET / HTTP/1.1\r\nHost: example.com\r\n\r\n" \| nc example.com 80` | Speak raw HTTP directly via netcat | Test socket behavior and proxy timeouts |

---

## 3. Production War Story Post-Mortem: The Request Smuggling Catastrophe

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Cross-Tenant Session Hijacking & Admin Exposure) |
| **Detection / Resolution Time** | Detected in 40 minutes via anomaly alert on `/admin/export` logs / Patched in 18 minutes |
| **Impact** | Non-admin customers received administrative payloads and leaked victim `Authorization` cookies |

### What Happened

A financial dashboard running an Nginx reverse proxy fronting Python Gunicorn backend services discovered that non-admin users were intermittently receiving administrative settings payloads and seeing other users' session tokens.

```mermaid
flowchart TD
    Attacker["Attacker Client"] -->|1. POST with CL + TE + GET /admin| LB["Front-End Proxy (Reads CL)"]
    LB -->|2. Forwards all bytes| Backend["Backend (Reads TE)"]
    Backend -->|3. Stops at 0-chunk; GET /admin buffered| Backend
    Victim["Next User"] -->|4. GET /profile on shared socket| Backend
    Backend -->|5. Runs GET /admin with victim auth| Victim
```

```mermaid
sequenceDiagram
    autonumber
    actor Clients as Attacker / Victim
    participant Proxy as Proxy (CL)
    participant Backend as Backend (TE)

    Clients->>Proxy: POST / (CL:42, TE:chunked) + GET /admin
    Proxy->>Backend: Forwards 42 bytes via CL
    Note over Backend: Stops at 0\r\n\r\n, GET /admin buffered
    Clients->>Proxy: Victim: GET /profile (Cookie)
    Proxy->>Backend: Reuses socket -> appends to GET /admin!
    Backend-->>Clients: Leaks /admin or victim headers
```

### Root Cause Analysis: Desync Between Proxy and Backend

HTTP/1.1 historically left ambiguity when both `Content-Length` (CL) and `Transfer-Encoding` (TE) headers appeared on the same request:

1. **The Front-End Proxy** parsed `Content-Length` and believed the entire message (including the smuggled prefix) belonged to Request 1's body, forwarding all bytes down a persistent backend connection.
2. **The Backend Server** prioritized `Transfer-Encoding: chunked`. It read `0\r\n\r\n` and concluded Request 1 ended early.
3. **The Smuggled Payload:** The remaining bytes (`GET /admin/export HTTP/1.1`) sat unread in the backend's persistent TCP buffer.
4. **The Hijack:** When the *next customer* sent `GET /profile`, the backend concatenated it with the leftover socket buffer, executing the attacker's smuggled admin request with the victim's credentials.

### The Fix & Architectural Hardening

1. **Enforce RFC 9112:** Strictly reject any incoming request containing both `Content-Length` and `Transfer-Encoding` (or duplicate conflicting `Content-Length` headers) with `400 Bad Request`.
2. **End-to-End HTTP/2 or HTTP/3:** Use binary length-prefixed framing on proxy-to-origin links instead of plain text delimitations, making boundary ambiguity mathematically impossible.

---

## 4. Multi-Language Production Implementation: Raw Socket Inspection

Here is how production systems read and write raw HTTP/1.1 streams across Go, TypeScript/Node.js, Python, and C# directly over TCP sockets:

````carousel
```go
package main

import (
	"bufio"
	"fmt"
	"net"
	"net/http"
)

func main() {
	ln, err := net.Listen("tcp", ":8080")
	if err != nil {
		panic(err)
	}
	defer ln.Close()
	fmt.Println("Listening on :8080 (Raw TCP Socket)...")

	for {
		conn, err := ln.Accept()
		if err != nil {
			continue
		}
		go func(c net.Conn) {
			defer c.Close()
			// Read raw HTTP/1.1 message while enforcing RFC 9112 header validation
			req, err := http.ReadRequest(bufio.NewReader(c))
			if err != nil {
				_, _ = c.Write([]byte("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n"))
				return
			}
			fmt.Printf("Received %s %s from %s\n", req.Method, req.URL.Path, req.RemoteAddr)

			// Hand-craft raw HTTP response directly onto the TCP socket
			body := `{"message":"Hello from raw Go socket"}`
			resp := fmt.Sprintf(
				"HTTP/1.1 200 OK\r\n"+
					"Content-Type: application/json\r\n"+
					"Content-Length: %d\r\n"+
					"Connection: close\r\n\r\n%s",
				len(body), body,
			)
			_, _ = c.Write([]byte(resp))
		}(conn)
	}
}
```
<!-- slide -->
```typescript
import net from 'node:net';

// Raw TCP server handling HTTP/1.1 framing without the 'http' abstraction
const server = net.createServer((socket) => {
  let buffer = Buffer.alloc(0);

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    const headerEnd = buffer.indexOf('\r\n\r\n');
    if (headerEnd === -1) {
      return; // Wait until full CRLF-CRLF header delimiter arrives
    }

    const headerBlock = buffer.subarray(0, headerEnd).toString('utf8');
    const [startLine, ...headerLines] = headerBlock.split('\r\n');
    const hasCL = headerLines.some((h) => h.toLowerCase().startsWith('content-length:'));
    const hasTE = headerLines.some((h) => h.toLowerCase().startsWith('transfer-encoding:'));

    if (hasCL && hasTE) {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      return;
    }

    console.log(`[RAW HTTP INCOMING] ${startLine}`);
    const payload = JSON.stringify({ framework: 'Node.js Raw Socket', status: 'ready' });
    const response =
      `HTTP/1.1 200 OK\r\n` +
      `Content-Type: application/json\r\n` +
      `Content-Length: ${Buffer.byteLength(payload)}\r\n` +
      `Connection: close\r\n` +
      `\r\n` +
      payload;

    socket.end(response);
  });
});

server.listen(8080, () => console.log('Raw socket server running on port 8080'));
```
<!-- slide -->
```python
import socket

# Handcraft an exact HTTP/1.1 request byte-for-byte
sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
sock.settimeout(5.0)
sock.connect(("example.com", 80))

raw_request = (
    b"GET / HTTP/1.1\r\n"
    b"Host: example.com\r\n"
    b"User-Agent: RawSocketPython/1.0\r\n"
    b"Connection: close\r\n"
    b"\r\n"  # Mandatory blank CRLF line
)

sock.sendall(raw_request)

response = b""
while True:
    chunk = sock.recv(4096)
    if not chunk:
        break
    response += chunk

sock.close()

# Split response into header block and body on exact CRLF-CRLF delimiter
headers, _, body = response.partition(b"\r\n\r\n")
print(f"Status & Headers:\n{headers.decode('latin-1')}")
print(f"\nBody preview: {len(body)} bytes received.")
```
<!-- slide -->
```csharp
using System.Net;
using System.Net.Sockets;
using System.Text;

var listener = new TcpListener(IPAddress.Loopback, 8080);
listener.Start();
Console.WriteLine("Listening on 127.0.0.1:8080 (Raw TCP Socket)...");

while (true)
{
    using TcpClient client = await listener.AcceptTcpClientAsync();
    using NetworkStream stream = client.GetStream();

    var buffer = new byte[4096];
    int bytesRead = await stream.ReadAsync(buffer);
    string raw = Encoding.ASCII.GetString(buffer, 0, bytesRead);

    // Require strict CRLF-CRLF header delimiter
    int boundary = raw.IndexOf("\r\n\r\n", StringComparison.Ordinal);
    if (boundary == -1)
    {
        byte[] badReq = Encoding.ASCII.GetBytes("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
        await stream.WriteAsync(badReq);
        continue;
    }

    string startLine = raw[..boundary].Split("\r\n")[0];
    Console.WriteLine($"[RAW HTTP INCOMING] {startLine}");

    string body = """{"framework":"C# Raw Socket","status":"ready"}""";
    int bodyByteLength = Encoding.UTF8.GetByteCount(body);
    string response =
        "HTTP/1.1 200 OK\r\n" +
        "Content-Type: application/json\r\n" +
        $"Content-Length: {bodyByteLength}\r\n" +
        "Connection: close\r\n\r\n" +
        body;

    await stream.WriteAsync(Encoding.UTF8.GetBytes(response));
}
```
````

---

## 5. Practical Hands-On Verification CLI Workflows

### Lab 1: Inspect Raw HTTP Framing with cURL

```bash
curl --http1.1 -v http://example.com/ 2>&1 | head -25
```

**Expected Output:**
```text
> GET / HTTP/1.1
> Host: example.com
> User-Agent: curl/8.5.0
> Accept: */*
>
< HTTP/1.1 200 OK
< Content-Type: text/html; charset=UTF-8
< Content-Length: 1256
<
```

**Look for:**
* `> GET / HTTP/1.1` (Request line)
* `> Host: example.com` (Mandatory header)
* `>` (The empty delimiter line)
* `< HTTP/1.1 200 OK` (Status line)

### Lab 2: Intentionally Trigger a Socket Hang (Missing `\r\n\r\n`)

Run this Python snippet that forgets the trailing `\r\n\r\n`:

```python
import socket
s = socket.create_connection(("example.com", 80))
s.sendall(b"GET / HTTP/1.1\r\nHost: example.com\r\n")  # Missing final blank line!
s.settimeout(3.0)
try:
    s.recv(1024)
except socket.timeout:
    print("Socket timed out! Server is waiting forever for header completion.")
s.close()
```

**Expected Output:**
```text
Socket timed out! Server is waiting forever for header completion.
```

### Lab 3: Verify Multi-Byte UTF-8 `Content-Length` Counting

Check why `len(str)` in characters differs from `Content-Length` in bytes when sending UTF-8 payloads:

```bash
python -c "payload = '{\"note\":\"café 🚀\"}'; print('Chars:', len(payload), 'Bytes:', len(payload.encode('utf-8')))"
curl -s -D - -o /dev/null http://example.com/
```

**Expected Output:**
```text
Chars: 17 Bytes: 21
HTTP/1.1 200 OK
Content-Type: text/html; charset=UTF-8
Content-Length: 1256
```

If a client declares `Content-Length: 17` instead of `21`, the server truncates the final 4 bytes (`🚀"`), producing corrupt JSON!

---

## 6. Common Mistakes & Troubleshooting

- **Sending bare `\n` instead of `\r\n` when testing raw sockets.** Many strict proxies and RFC 9112 servers reject bare LF or hang waiting for `\r\n\r\n`. Always emit explicit CRLF (`0x0D 0x0A`).
- **Using string character length instead of UTF-8 byte length for `Content-Length`.** Accented characters and emojis occupy 2–4 bytes in UTF-8. Always compute `Buffer.byteLength()` / `len(s.encode('utf-8'))` / `Encoding.UTF8.GetByteCount()`.
- **Forwarding both `Content-Length` and `Transfer-Encoding` across proxy hops.** This opens CL.TE / TE.CL Request Smuggling vectors. Reject dual-framed requests immediately with `400 Bad Request`.
- **Omitting the `Host` header in HTTP/1.1.** Virtual hosting relies on `Host` to route traffic on shared IP addresses; omitting it yields an immediate `400 Bad Request`.

---

## 7. Operational Validation Checkpoints

<details>
<summary><strong>Question 1: The Hanging Webhook (Production Scenario)</strong></summary>

**Scenario:** A 3rd-party payment gateway sends JSON webhooks to your API. Under high load, 10% of their requests hang for 30 seconds and fail with `ETIMEDOUT`. When you inspect raw TCP packets, the payload is:
```http
POST /webhook HTTP/1.1
Host: api.yourapp.com
Content-Type: application/json
Content-Length: 50

{"event": "payment_success"}
```
What is the root cause?

**Answer:**
The `Content-Length` is declared as `50`, but the JSON body `{"event": "payment_success"}` is only **28 bytes**. The server read 28 bytes and is holding the TCP socket open waiting for the remaining 22 bytes before handing the request to your application code.

</details>

<details>
<summary><strong>Question 2: Why HTTP/1.1 Mandates the Host Header</strong></summary>

**Scenario:** Why is `Host: example.com` mandatory in HTTP/1.1, whereas in HTTP/1.0 it was optional? What breaks on modern cloud infrastructure if it is omitted?

**Answer:**
Modern cloud servers use **Virtual Hosting** (one IP address hosting hundreds of different domains via SNI/reverse proxy). In HTTP/1.0, the server only received the path (`GET /index.html`), making it impossible to know which website's files to serve. Omitting `Host` in HTTP/1.1 causes modern web servers to reject the request with `400 Bad Request`.

</details>

<details>
<summary><strong>Question 3: Identifying Request Smuggling Vectors</strong></summary>

**Scenario:** A load balancer forwards requests using `Content-Length`. An internal microservice uses `Transfer-Encoding: chunked`. What vulnerability occurs if an attacker sends both headers on a persistent connection?

**Answer:**
**HTTP Request Smuggling (CL.TE Desync)**. The proxy determines request boundaries using `Content-Length`, while the backend determines them using `Transfer-Encoding`. This allows the attacker to hide a second request inside the body of the first, poisoning the backend socket for the next unsuspecting customer.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Hand-Craft a Raw HTTP/1.1 Request Over TCP
> **Goal:** Send a valid HTTP/1.1 `GET` request using Python's raw `socket` module (no `requests` or `http.client`) and split the response on `\r\n\r\n`.
>
> **Input:** Connect to `example.com` on port `80` and send `GET / HTTP/1.1` with `Host: example.com` and `Connection: close`.
>
> **Expected Output:**
> ```text
> HTTP/1.1 200 OK
> Content-Type: text/html; charset=UTF-8
> ...
> Body bytes received: 1256
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run this script:
>    ```python
>    import socket
>
>    with socket.create_connection(("example.com", 80), timeout=5.0) as sock:
>        raw = (
>            b"GET / HTTP/1.1\r\n"
>            b"Host: example.com\r\n"
>            b"Connection: close\r\n"
>            b"\r\n"
>        )
>        sock.sendall(raw)
>        chunks = []
>        while data := sock.recv(4096):
>            chunks.append(data)
>    headers, _, body = b"".join(chunks).partition(b"\r\n\r\n")
>    print(headers.decode("latin-1"))
>    print("Body bytes received:", len(body))
>    ```
> 2. **Why it works:** The trailing `b"\r\n"` forms `b"\r\n\r\n"`, signaling the end of headers so the server immediately processes the request, and `Connection: close` tells the server to close the socket after sending the body so `recv()` terminates cleanly.
>
> </details>

> [!exercise] Lab 2: Prove UTF-8 Byte Length vs. Character Length for `Content-Length`
> **Goal:** Measure why `len(text)` fails as `Content-Length` when JSON contains non-ASCII characters.
>
> **Input:** Serialize `{"note": "café 🚀"}` in Python and compare character length to UTF-8 byte length.
>
> **Expected Output:**
> ```text
> Chars: 18
> UTF-8 Bytes: 22
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run:
>    ```bash
>    python -c "import json; s = json.dumps({'note': 'café 🚀'}, ensure_ascii=False); print('Chars:', len(s)); print('UTF-8 Bytes:', len(s.encode('utf-8')))"
>    ```
> 2. **Why it works:** `é` takes 2 bytes and `🚀` takes 4 bytes in UTF-8. HTTP `Content-Length` strictly counts octets (bytes), not Unicode code points—using `len(s)` would leave 4 bytes unread or truncated on the wire.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: Raw Socket Webhook Client That Hangs and Truncates
> Diagnose why this Python webhook sender hangs for 30 seconds on some servers and sends corrupted JSON when `message` contains emojis:
>
> ```python
> import json, socket
>
> def send_webhook(host: str, port: int, message: str) -> bytes:
>     body = json.dumps({"msg": message}, ensure_ascii=False)
>     req = (
>         f"POST /webhook HTTP/1.1\n"
>         f"Host: {host}\n"
>         f"Content-Type: application/json\n"
>         f"Content-Length: {len(body)}\n"
>         f"\n"
>         f"{body}"
>     ).encode("utf-8")
>     with socket.create_connection((host, port), timeout=30) as s:
>         s.sendall(req)
>         return s.recv(4096)
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug 1 (Bare `\n` instead of `\r\n`):** Strict RFC 9112 servers/proxies require `\r\n` line endings and `\r\n\r\n` to end headers; bare `\n` can cause the server to hang until timeout (`408`).
> 2. **Bug 2 (`len(body)` instead of UTF-8 byte length):** If `message` has emojis or accented characters, `len(body)` is smaller than `len(body.encode("utf-8"))`, truncating the JSON payload on the server.
> 3. **Bug 3 (Single `s.recv(4096)`):** A response larger than 4096 bytes or split across TCP packets will be read incompletely.
> 4. **Fix:** Encode `body_bytes = body.encode("utf-8")`, set `Content-Length: {len(body_bytes)}`, use `\r\n` everywhere with `Connection: close`, and loop `s.recv(4096)` until empty.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose a proxy-to-origin fleet scales **10x** (from 500 to 5,000 concurrent Keep-Alive connections) while running legacy HTTP/1.1 text framing with mismatched proxy/backend header parsers:

1. **CL.TE Request Smuggling Blast Radius:** On shared persistent connections, a single desynchronized request leaves trailing bytes in the backend socket buffer, poisoning the *next* user's request—so at 5,000 RPS, cross-tenant session leaks occur within milliseconds.
2. **Head-of-Line (HoL) Blocking on Text Streams:** HTTP/1.1 allows only one active request/response per TCP connection at a time (without fragile pipelining); slow chunked responses stall the socket for subsequent requests.
3. **Trace:** `5,000 RPS Shared Keep-Alive -> CL/TE Ambiguity -> Leftover Buffer Bytes -> Next Victim Request Appended -> Cross-Tenant Data Leak`.

### When to Use vs. When NOT to Use Raw Sockets / `chunked` vs. `Content-Length`

| Scenario | Recommended Framing / Tool | Better Alternative / Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Known-size JSON API response | **`Content-Length`** | Avoid `Transfer-Encoding: chunked` for small fixed JSON payloads (adds framing overhead) |
| Streaming CSV export or LLM token stream | **`Transfer-Encoding: chunked`** (or SSE) | **Anti-pattern:** Buffering 500 MB in RAM just to compute `Content-Length` |
| Proxy-to-origin internal links | **HTTP/2 or HTTP/3** (binary framing) | **Anti-pattern:** Tolerating both `Content-Length` and `Transfer-Encoding` on HTTP/1.1 |

### Explain Out Loud in 60s (Active Recall)

1. **What are the four parts of every HTTP/1.1 message, and what happens if the blank line is missing?**
   <details>
   <summary>Model Answer</summary>

   Start line, headers block, mandatory empty CRLF line (`\r\n\r\n`), and optional body. Without the empty CRLF line, the server cannot tell where headers end and body begins, so it keeps the TCP socket open waiting for more header lines until it times out (`408 Request Timeout`).
   </details>

2. **How does `CL.TE` HTTP Request Smuggling work on a persistent connection?**
   <details>
   <summary>Model Answer</summary>

   When a request contains both `Content-Length` and `Transfer-Encoding: chunked`, a front-end proxy using `Content-Length` forwards all bytes, while a backend using `Transfer-Encoding` stops reading at `0\r\n\r\n`. The leftover bytes stay in the shared TCP buffer and get prepended to the next victim's request.
   </details>

3. **Why is `Host` mandatory in HTTP/1.1 when the client already connected to the server's IP address?**
   <details>
   <summary>Model Answer</summary>

   Because of virtual hosting: a single cloud load balancer IP often serves hundreds of distinct domains. Since the HTTP start line only contains the path (`GET /users`), the server needs `Host: api.example.com` to know which tenant or site to route the request to.
   </details>

---

> [!cheatsheet] HTTP Protocol Basics — Master Cheat Sheet
> ### 1. Wire Skeleton
> - **Start Line:** `METHOD /path HTTP/1.1\r\n` (Request) or `HTTP/1.1 200 OK\r\n` (Response)
> - **Headers:** `Key: Value\r\n` (`Host` mandatory in HTTP/1.1)
> - **Boundary:** `\r\n\r\n` (double CRLF, never bare `\n`)
>
> ### 2. Body Framing Rules (RFC 9112)
> - **`Content-Length: N`** — exact UTF-8 byte count (not `len(str)`).
> - **`Transfer-Encoding: chunked`** — hex chunk size + `\r\n` + data + `\r\n`, ending in `0\r\n\r\n`.
> - **Never both:** Reject `CL + TE` with `400 Bad Request`.
>
> ### 3. Wire Debugging Checklist
> - [ ] Use `curl --http1.1 -v` to inspect exact `>` request and `<` response lines
> - [ ] Compute `Content-Length` from encoded UTF-8 bytes
> - [ ] Loop `sock.recv()` until EOF or `Content-Length` bytes are read
> - [ ] Prefer HTTP/2+ between proxies and origins to eliminate text-boundary desync

---

## Interview questions

> [!interview]
> **Why does HTTP/1.1 require `Content-Length` or `Transfer-Encoding: chunked` on requests with bodies?**  
> TCP is a continuous byte stream with no message boundaries. Once the server reads `\r\n\r\n`, it needs to know how many bytes belong to the body before the next request starts on a Keep-Alive connection. `Content-Length` gives an exact byte count upfront, while `Transfer-Encoding: chunked` frames streaming data with hex length prefixes ending in `0\r\n\r\n`.

> [!interview]
> **What is HTTP Request Smuggling (CL.TE) and how do you prevent it?**  
> CL.TE smuggling happens when a front-end proxy and a back-end server disagree on which header (`Content-Length` vs `Transfer-Encoding`) defines a request's boundary on a shared persistent connection, allowing an attacker to leave a partial second request in the backend buffer. You prevent it by enforcing RFC 9112 (rejecting any request with both headers or conflicting `Content-Length` headers with `400`) and using binary-framed HTTP/2+ internally.

> [!interview]
> **A client sends `Content-Length: 50` for a 28-byte JSON body. What happens on the server?**  
> The server reads the 28 bytes and keeps the socket open waiting for the remaining 22 bytes that never arrive, eventually timing out with `408 Request Timeout` (or `504` at an upstream proxy). Conversely, declaring a `Content-Length` that is too small truncates the JSON and causes a parse error.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question HTTP Protocol Basics Quiz](/practice/quizzes/backend-rr-http-protocol-basics/).

<details>
<summary><strong>1. What exact byte sequence separates HTTP/1.1 headers from the message body?</strong></summary>

`\r\n\r\n` (`0x0D 0x0A 0x0D 0x0A`) — a CRLF ending the last header line followed immediately by an empty CRLF line.
</details>

<details>
<summary><strong>2. Why does <code>len("café 🚀")</code> produce the wrong <code>Content-Length</code>?</strong></summary>

`len()` counts Unicode characters (7), whereas HTTP `Content-Length` counts UTF-8 bytes (`café 🚀` is 11 bytes because `é` is 2 bytes and `🚀` is 4 bytes).
</details>

<details>
<summary><strong>3. When should you use <code>Transfer-Encoding: chunked</code> instead of <code>Content-Length</code>?</strong></summary>

When streaming a response whose total byte size isn't known upfront (such as large database exports or server-generated streams), so you can flush chunks incrementally without buffering the whole payload in RAM.
</details>

<details>
<summary><strong>4. What must an RFC 9112-compliant server do if a request includes both <code>Content-Length</code> and <code>Transfer-Encoding: chunked</code>?</strong></summary>

Reject the request immediately with `400 Bad Request` and close the connection to prevent HTTP Request Smuggling.
</details>

<details>
<summary><strong>5. Why does omitting the <code>Host</code> header in an HTTP/1.1 request trigger <code>400 Bad Request</code>?</strong></summary>

Because virtual hosting lets one IP address serve many domains; without `Host`, the server doesn't know which domain/tenant should handle the path.
</details>

<details>
<summary><strong>6. Why is reading a raw socket with a single <code>sock.recv(4096)</code> call a bug?</strong></summary>

TCP is a byte stream, not message-framed: a single `recv()` may return only part of the headers or part of a >4 KB body, so you must loop until `\r\n\r\n` and all body bytes arrive.
</details>

---

## 8. Free PDF Notes

Download these notes as a printable PDF, with every diagram and interview question: [SD-B-010: HTTP Fundamentals](https://backendroadmap.com/notes/system-design/SD-B-010.pdf). Each section in one file: [Phase 2, Networking (PDF)](https://backendroadmap.com/notes/system-design/Phase2_Networking_Notes.pdf).

---

## 9. Next Step

Now that you've mastered the wire framing, proceed to **[02-http-headers-deep-dive](../02-http-headers-deep-dive/README.md)** to categorize and master request, response, representation, and security headers.
