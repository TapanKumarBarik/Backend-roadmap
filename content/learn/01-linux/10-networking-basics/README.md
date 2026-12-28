# Module 10: Networking Basics and Wire Diagnostics

<!-- hero: hld -->
**Track 01: Linux · Lesson 11 of 20** · Prerequisites: [06 · Process Management](../06-process-management/README.md), [07 · I/O Redirection and Pipes](../07-io-redirection-and-pipes/README.md)

> [!sixty]
> 1. **Triage network failures from the bottom up.** Follow the stack in order: Link (`ip link`) -> Address (`ip addr`) -> Route (`ip route`) -> Socket (`ss -tulpn`) -> DNS (`dig`) -> Application (`curl -v`).
> 2. **Modern `iproute2` replaces legacy `net-tools`.** `ip` and `ss` query the kernel directly via Netlink binary sockets, running orders of magnitude faster than `ifconfig` and `netstat` on busy hosts.
> 3. **Bind `0.0.0.0`, not `127.0.0.1`, in containers.** Binding to loopback (`lo`) passes local `localhost` health checks while causing external traffic on `eth0` to fail with `TCP RST` and `502 Bad Gateway`.
> 4. **Separate DNS failures from TCP drops.** Use `dig +short` to verify name resolution and `nc -zv` or `curl -w` to distinguish `Connection refused` (no listener) from `Connection timed out` (firewall drop).
> 5. **Kernel routing and Netfilter govern every packet.** Even when a process is running, missing routes or `iptables`/`nftables` rules drop packets before they ever reach application logs.

## Roadmap

Every distributed backend outage eventually becomes a networking puzzle: a service is running, CPU is idle, yet requests time out or return `502 Bad Gateway`.

After this lecture you will be able to:
- Trace how packets move from application socket file descriptors through TCP/UDP, Netfilter, routing tables, and network interfaces.
- Replace deprecated `ifconfig`/`netstat` habits with `ip addr`, `ip route`, `ss -tulpn`, and `dig`.
- Distinguish loopback (`127.0.0.1`) from wildcard (`0.0.0.0`) socket bindings to prevent container black-hole outages.
- Run bottom-up CLI diagnostics with `ip`, `ss`, `nc`, and `curl -w` to pinpoint DNS, routing, firewall, or listener failures.

> [!key]
> A listening process is only reachable when it binds the right interface (`0.0.0.0` for external traffic), has a valid route, and passes kernel Netfilter rules.

<!-- play: learn-chmod-lab -->

> **Estimated Reading Time:** 25 minutes  
> **Target Audience:** Backend Developers, DevOps Engineers, Cloud Infrastructure Architects.

> [!TIP]
> **The Golden Rule of Linux Network Diagnostics:** When an API connection fails, **triage from the bottom up**: Link (`ip link`) ➔ Address (`ip addr`) ➔ Route (`ip route`) ➔ Listening Socket (`ss -tulpn`) ➔ DNS Resolution (`dig` / `nslookup`) ➔ Application Layer (`curl -v`). In containerized microservices, **never bind your HTTP server to `127.0.0.1`**; always bind to `0.0.0.0` so the process accepts routed packets from the bridge interface.

---

## 1. Architectural Mental Model: The Linux Network Subsystem

Every incoming and outgoing network packet traverses the Linux kernel's network stack before reaching application userspace:

**Step 1: Userspace & Kernel Transport Layer (Layer 4)**

```mermaid
flowchart TD
    App["Application Userspace\nBackend API / Nginx / Go (Socket FD, Buffer)"] <-->|"read() / write()"| SocketTable["Kernel Socket Table (ss / netlink)"]
    SocketTable <--> TCP["TCP / UDP Stack\n(SYN/ACK, Congestion Control)"]
```

**Step 2: Kernel Network (Layer 3) & Link Layer (Layer 2/1)**

```mermaid
flowchart TD
    Netfilter["Layer 3: Netfilter / iptables / nftables\n(NAT, Firewalls, Port Forwarding)"] <--> Routing["IP Routing Table (ip route)"]
    Routing <--> Interfaces["Layer 2/1: Network Interfaces\n(eth0, wlan0, lo, docker0, veth) <-> Wire/Switch"]
```

> [!model]
> Think of the Linux network stack like an **office building's mailroom**: `eth0` is the loading dock, `ip route` is the floor directory, `Netfilter` is building security screening packages, `ss` is the list of open reception desks, and binding `127.0.0.1` is locking your desk inside a private broom closet while external couriers knock at the front door.

> [!pitfall]
> **Testing only `curl http://localhost:8080` inside a container.** Loopback health checks pass even when the server is bound exclusively to `127.0.0.1`, masking a fatal configuration bug until the load balancer sends real traffic to `eth0` and receives `Connection refused`.

---

## 2. Taxonomic Reference: Modern `iproute2` vs. Deprecated Legacy Utilities

Older Linux tutorials frequently mention obsolete network tools. Modern Linux distributions replace the legacy `net-tools` package with `iproute2`, which communicates directly with the kernel via fast **Netlink sockets** rather than parsing slow text in `/proc`:

| Diagnostic Category | Deprecated Legacy Tool | Modern `iproute2` Standard | Command Example | Key Advantages |
| :--- | :--- | :--- | :--- | :--- |
| **Interface & IP Address** | `ifconfig` | **`ip addr`** (`ip a`) | `ip addr show eth0` | Shows CIDR masks, secondary IPs, and interface flags. |
| **Routing Table** | `route -n` | **`ip route`** (`ip r`) | `ip route show` | Instant next-hop gateway resolution and metric prioritization. |
| **Socket & Port Inspection** | `netstat -tulnp` | **`ss -tulpn`** | `ss -tulpn \| grep :8080` | **100x faster** on high-traffic servers with 50,000+ open connections. |
| **Neighbor / ARP Table** | `arp -n` | **`ip neigh`** | `ip neigh show` | Resolves IP-to-MAC hardware mappings across local segments. |
| **DNS Resolution** | `nslookup` | **`dig`** | `dig +short api.github.com` | Queries DNS root servers, returns TTLs, inspects CNAME chains. |

---

## 3. Systematic Breakdown: Loopback (`127.0.0.1`) vs. Wildcard (`0.0.0.0`)

Understanding socket binding addresses is mandatory for container and cloud deployments:

```
  ┌────────────────────────────────────────────────────────┐
  │ Physical Host / Container Namespace                    │
  │                                                        │
  │  ┌──────────────────────┐    ┌──────────────────────┐  │
  │  │ Loopback Interface   │    │ Network Interface    │  │
  │  │ lo (127.0.0.1)       │    │ eth0 (172.17.0.2)    │  │
  │  └──────────┬───────────┘    └──────────┬───────────┘  │
  │             │                           │              │
  │             ▼                           ▼              │
  │   Listening on 127.0.0.1        Listening on 0.0.0.0   │
  │   (Internal only; isolated)     (Accepts traffic from  │
  │                                  ALL local & ext IFs!) │
  └────────────────────────────────────────────────────────┘
```

| Bind Address | Interface Scope | Reachable From | Production Engineering Context |
| :--- | :--- | :--- | :--- |
| **`127.0.0.1`** (`localhost`) | `lo` (Loopback only) | Only processes on the **same local OS host** | Safe for local dev tools and intra-node proxies. |
| **`0.0.0.0`** (`INADDR_ANY`) | All IPv4 interfaces (`lo`, `eth0`, `docker0`) | Anyone on the LAN/WAN that can route to host | **Mandatory for Docker containers and public API servers**. |
| **`::`** (IPv6 Wildcard) | All IPv6 (and IPv4 via dual-stack) | Modern dual-stack cloud VPCs | Standard default in Go and Node.js when binding without an explicit IP. |

---

## 4. Production War Story: The `127.0.0.1` Container Black Hole Outage

```mermaid
sequenceDiagram
    participant Ingress as Client & K8s Ingress
    participant Bridge as Docker Bridge (172.17.0.1)
    participant Pod as Pod (eth0: 172.17.0.5)

    Note over Pod: Bound to 127.0.0.1:8080 - local probe passes (200 OK)
    Ingress->>Bridge: GET /api/v1/checkout -> 172.17.0.5:8080
    Bridge->>Pod: Packet arrives on container eth0
    Note over Pod: Kernel drops packet (port bound only to lo)!
    Pod-->>Bridge: TCP RST (Connection refused)
    Bridge-->>Ingress: HTTP 502 Bad Gateway (SEV-1)
```

### The Incident
Following a major Go microservice upgrade deployed to Amazon EKS, automated rollout health checks reported all pods in state `Running (Ready)`. However, customer traffic collapsed: the AWS Application Load Balancer immediately began returning `HTTP 502 Bad Gateway` across 100% of incoming checkout transactions.

### The Post-Mortem Data
* **Severity:** SEV-1 (Complete Checkout Outage)
* **Mean Time to Detect (MTTD):** 20 minutes (Synthetic alerting triggered on 502 spike)
* **Mean Time to Resolution (MTTR):** 10 minutes (Rollback and config patch)

### The Root Cause
A developer copied configuration from a local debugging session where the HTTP server was bound explicitly to `127.0.0.1:8080`:
```go
server := &http.Server{Addr: "127.0.0.1:8080"}
```
The Kubernetes readiness probe ran `curl http://localhost:8080/healthz` *inside* the container, which routed through the loopback interface (`lo`) and succeeded. 

However, external traffic from the load balancer arrived across the container's virtual ethernet interface (`eth0`, IP `172.17.0.5`). Because the socket was bound strictly to `127.0.0.1`, the Linux kernel dropped incoming packets on `eth0`, returning `TCP RST (Connection Refused)` to the ingress gateway.

### The Fix & Hardening
1. **Bind to Wildcard Address `0.0.0.0`:**
```go
// Bind to all interfaces inside the container
server := &http.Server{Addr: "0.0.0.0:8080"}
```
2. **Container Linter Enforcement:** Add static linting to CI pipelines that flags any backend configuration binding to `127.0.0.1` inside Docker containers.

---

## 5. Multi-Language Production Code: Production Network Sockets

Backend applications must properly configure bind addresses, socket reuse, and dial timeouts.

### Go
```go
package main

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"time"
)

func startServer() {
	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"healthy"}`))
	})

	// 0.0.0.0:8080 binds across all host/container interfaces
	server := &http.Server{
		Addr:         "0.0.0.0:8080",
		Handler:      mux,
		ReadTimeout:  5 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	fmt.Println("🚀 Production HTTP server active on 0.0.0.0:8080")
	_ = server.ListenAndServe()
}

// DialWithTimeout performs a resilient TCP handshake check
func DialWithTimeout(targetAddr string) error {
	d := net.Dialer{Timeout: 3 * time.Second}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	conn, err := d.DialContext(ctx, "tcp", targetAddr)
	if err != nil {
		return fmt.Errorf("TCP connection to %s failed: %w", targetAddr, err)
	}
	defer conn.Close()

	fmt.Printf("✅ TCP handshake verified with %s\n", targetAddr)
	return nil
}

func main() {
	go startServer()
	time.Sleep(100 * time.Millisecond)
	_ = DialWithTimeout("127.0.0.1:8080")
}
```

### Node.js / TypeScript
````carousel
```typescript
import * as http from 'http';
import * as dns from 'dns/promises';

const PORT = 8080;
// '0.0.0.0' binds across all container/host network interfaces
const HOST = '0.0.0.0';

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Network socket ready' }));
});

server.listen(PORT, HOST, () => {
  console.log(`🚀 Node.js server actively listening on ${HOST}:${PORT}`);
});

// Diagnostic DNS resolver utility
export async function testDnsResolution(hostname: string): Promise<string[]> {
  try {
    const addresses = await dns.resolve4(hostname);
    console.log(`✅ DNS resolved ${hostname} -> [${addresses.join(', ')}]`);
    return addresses;
  } catch (err: any) {
    console.error(`❌ DNS lookup failed for ${hostname}: ${err.message}`);
    throw err;
  }
}
```

<!-- slide -->

### Python
```python
import socket
import sys

def check_tcp_port(host: str, port: int, timeout_sec: float = 3.0) -> bool:
    """
    Attempts a raw TCP 3-way handshake to verify socket reachability.
    """
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(timeout_sec)
    try:
        sock.connect((host, port))
        sock.close()
        return True
    except (socket.timeout, ConnectionRefusedError, OSError):
        return False

if __name__ == "__main__":
    target = "8.8.8.8"
    port = 53
    is_open = check_tcp_port(target, port)
    print(f"TCP Check {target}:{port} -> {'REACHABLE' if is_open else 'UNREACHABLE'}")
```
````

---

## 6. Practical Hands-On Verification CLI Workflows

Follow these workflows in your Ubuntu terminal:

### Workflow 1: Inspect Local IP Configuration and Routing
```bash
# 1. Show all network interfaces and IP addresses
ip -brief addr show

# 2. Inspect kernel IP routing table (default gateway)
ip route show
```
**Expected Output:**
```text
lo               UNKNOWN        127.0.0.1/8 ::1/128
eth0             UP             172.28.140.85/20 fe80::...
default via 172.28.128.1 dev eth0 proto kernel onlink
```

### Workflow 2: Discover Listening Sockets with `ss`
```bash
# Start a temporary background Python web server
python3 -m http.server 8080 &
SRV_PID=$!
sleep 1

# Inspect listening TCP sockets, display numeric ports, and owning PID
ss -tulpn | grep :8080

# Clean up
kill -15 $SRV_PID
```
**Expected Output:**
```text
tcp   LISTEN 0      5            0.0.0.0:8080      0.0.0.0:*    users:(("python3",pid=12345,fd=3))
```

### Workflow 3: Full-Stack Wire Diagnostics with `curl`
```bash
# Connect with verbose output, timing breakdowns, and IP resolution
curl -iv -o /dev/null -s -w "DNS: %{time_namelookup}s | TCP: %{time_connect}s | Total: %{time_total}s\n" https://api.github.com/
```
**Expected Output:**
```text
* Connected to api.github.com (140.82.112.6) port 443
* SSL connection using TLSv1.3
< HTTP/2 200 
DNS: 0.021s | TCP: 0.054s | Total: 0.182s
```

---

## 7. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The Container `Connection Refused` Diagnostic</strong></summary>

**Scenario:** A backend API running in container `A` attempts to connect to a Redis database running in container `B`: `redis-cli -h 172.17.0.3 -p 6379`. The command fails with:
`Error: Connection refused`.
Inside container `B`, the developer runs `redis-cli ping` and receives `PONG`.

What is the root cause, and how does `ss -tulpn` reveal it?

**Answer:**
Redis in container `B` is configured to listen strictly on `127.0.0.1` (`bind 127.0.0.1` in `redis.conf`). 

Inside container `B`, `redis-cli ping` uses `localhost` (`lo` interface) and succeeds. However, traffic from container `A` arrives on container `B`'s ethernet interface `172.17.0.3` (`eth0`). Because Redis is not bound to `0.0.0.0`, the kernel immediately rejects the TCP SYN packet with `Connection refused`.

Running `ss -tulpn` inside container `B` will display:
`tcp LISTEN 127.0.0.1:6379` instead of `0.0.0.0:6379`.

**The Fix:** Set `bind 0.0.0.0` in `redis.conf`.
</details>

<details>
<summary><strong>Question 2: Diagnosing DNS Failure vs. TCP Timeout</strong></summary>

**Scenario:** An automated billing cron job fails intermittently. The developer suspects the third-party payment gateway is down. 
How do you determine from the CLI whether the failure is a **DNS resolution failure** or a **network packet drop / firewall block**?

**Answer:**
Triage the two layers separately:
1. **Test DNS Resolution:**
   ```bash
   dig +short api.stripe.com
   ```
   If `dig` returns no IP address or reports `SERVFAIL` / `NXDOMAIN`, the problem is in `/etc/resolv.conf` or the upstream DNS provider.
2. **Test TCP Connectivity:**
   ```bash
   nc -zv -w 3 <RESOLVED_IP> 443
   ```
   * If it reports `Connection refused`, the host is reachable but no service is listening.
   * If it hangs for 3 seconds and times out (`Connection timed out`), packets are being dropped by a firewall, security group, or routing black hole.
</details>

<details>
<summary><strong>Question 3: Why `ss` Replaced `netstat` on High-Throughput Linux</strong></summary>

**Scenario:** On a Kubernetes cluster node handling 100,000 active web connections, an engineer runs `netstat -an`. The command takes 45 seconds to finish and pegs the CPU at 100%. When they run `ss -t`, the command finishes in 0.15 seconds.

What is the underlying Linux kernel architectural difference between `netstat` and `ss`?

**Answer:**
`netstat` is a legacy utility that gathers connection data by opening, reading, and parsing the pseudo-filesystem file `/proc/net/tcp` line by line. On a high-scale server with 100,000 sockets, formatting and parsing this gigantic virtual text file in userspace imposes massive CPU memory-copy overhead.

`ss` (Socket Statistics) bypasses `/proc` entirely. It queries the Linux kernel's networking stack directly using **Netlink kernel sockets (`NETLINK_INET_DIAG`)**. The kernel packages socket metadata as raw binary structs directly from its internal hash tables, eliminating text serialization and returning results in milliseconds.
</details>

---

> [!cheatsheet] Linux Networking & Wire Diagnostics — Master Cheat Sheet
> ### 1. Bottom-Up Triage Commands (`iproute2`)
> - `ip -brief addr show` — inspect interfaces and assigned IPv4/IPv6 CIDR addresses
> - `ip route show` — inspect default gateway and routing table
> - `ss -tulpn` — list listening TCP/UDP sockets, ports, and owning PIDs via Netlink
> - `dig +short <host>` — verify DNS A/AAAA resolution and TTLs
> - `curl -iv -w "DNS:%{time_namelookup} TCP:%{time_connect} Total:%{time_total}\n" <url>` — attribute wire latency
>
> ### 2. Socket Binding Rules
> - **`127.0.0.1` (`lo`):** Localhost-only; unreachable from other containers or hosts.
> - **`0.0.0.0` (`INADDR_ANY`):** All IPv4 interfaces; required for containerized and public services.
>
> ### 3. Production Network Checklist
> - [ ] Bind container/cloud services to `0.0.0.0` (or `::`), never `127.0.0.1`
> - [ ] Use `ss -tulpn` instead of `netstat` on high-connection hosts
> - [ ] Separate DNS checks (`dig`) from TCP reachability checks (`nc -zv`)
> - [ ] Configure explicit `DialTimeout`, `ReadTimeout`, and `WriteTimeout` on all network clients/servers

---

## Interview questions

> [!interview]
> **Your microservice container passes its local `localhost:8080/healthz` probe, yet the Kubernetes Ingress returns `502 Bad Gateway` for every external request. Why?**  
> The server is almost certainly bound to `127.0.0.1:8080` instead of `0.0.0.0:8080`. Local probes inside the container traverse the `lo` interface and succeed, while external traffic arrives on `eth0` (the pod IP) and is rejected by the kernel with `TCP RST`. Running `ss -tulpn` inside the container confirms the `127.0.0.1:8080` bind.

> [!interview]
> **Why did `ss` replace `netstat` on high-throughput Linux servers?**  
> `netstat` reads and parses text pseudo-files like `/proc/net/tcp` line by line in userspace, which burns CPU and stalls when tens of thousands of sockets exist. `ss` communicates directly with the kernel over `NETLINK_INET_DIAG` binary sockets, reading socket hash tables in milliseconds.

> [!interview]
> **A backend job fails to reach an external payment API. How do you distinguish a DNS failure from a firewall drop?**  
> First run `dig +short api.provider.com` to see if name resolution returns a valid IP (or `SERVFAIL`/`NXDOMAIN`). Then run `nc -zv -w 3 <IP> 443`: `Connection refused` means the host is reachable with no listener, whereas `Connection timed out` indicates packets are being silently dropped by a firewall, security group, or missing route.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Networking Basics & Wire Diagnostics Quiz](/practice/quiz/learn-linux-10-networking-basics/).

<details>
<summary><strong>1. What is the correct bottom-up order for Linux network triage?</strong></summary>

Link (`ip link`) -> Address (`ip addr`) -> Route (`ip route`) -> Listening Socket (`ss -tulpn`) -> DNS (`dig`) -> Application (`curl -v`).
</details>

<details>
<summary><strong>2. Why is `ss -tulpn` preferred over `netstat -tulnp` on modern Linux?</strong></summary>

`ss` queries kernel socket hash tables directly via Netlink sockets (`NETLINK_INET_DIAG`), making it dramatically faster than `netstat`, which parses `/proc/net/*` text files in userspace.
</details>

<details>
<summary><strong>3. What happens when a Dockerized API binds to `127.0.0.1:8080` instead of `0.0.0.0:8080`?</strong></summary>

Requests from outside the container arrive on `eth0` and are rejected by the kernel with `TCP RST` (`Connection refused`), while `curl localhost:8080` inside the container still succeeds over `lo`.
</details>

<details>
<summary><strong>4. What does `nc -zv -w 3 10.0.1.5 5432` hanging until timeout usually indicate?</strong></summary>

A firewall, security group, or routing black hole is silently dropping packets (unlike `Connection refused`, which means packets reached the host and no process is listening on port 5432).
</details>

<details>
<summary><strong>5. Which command shows the kernel's default gateway and interface routes?</strong></summary>

`ip route show` (or `ip r`).
</details>

<details>
<summary><strong>6. In `curl -w`, what does `time_namelookup` vs `time_connect` measure?</strong></summary>

`time_namelookup` measures DNS resolution duration, while `time_connect` measures cumulative time from start until the TCP 3-way handshake completes.
</details>

---

## Summary

- **Bottom-up triage saves hours:** Check link, IP, route, socket, DNS, and HTTP in order instead of guessing at application code.
- **`iproute2` is the modern standard:** Use `ip addr`, `ip route`, `ip neigh`, and `ss -tulpn` instead of legacy `ifconfig` and `netstat`.
- **Bind `0.0.0.0` for reachable services:** Keep `127.0.0.1` strictly for local-only processes that must never accept traffic over `eth0`.
- **Always bound network I/O with timeouts:** Configure explicit dial, read, and idle timeouts in Go, Node.js, and Python so hung sockets do not exhaust workers.

---

## Next Step

Now that you have mastered networking, wire diagnostics, and socket bindings, proceed to **[11 · Systemd Services and Daemons](../11-systemd-services/README.md)** to manage long-running background services, unit files, restarts, and runtime dependencies.
