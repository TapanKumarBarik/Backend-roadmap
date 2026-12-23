# Module 05: Performance and Benchmarking

<!-- hero: hld -->
**Track 16: gRPC Deep Dive · Lesson 6 of 7** · Prerequisites: [00-protobuf-schema-design-and-evolution](../00-protobuf-schema-design-and-evolution/README.md), [02-production-serving-health-lb-and-keepalive](../02-production-serving-health-lb-and-keepalive/README.md), [Latency, Throughput & Saturation](../../01-request-response-fundamentals/04-latency-throughput-and-saturation/README.md)

> [!sixty]
> 1. **"gRPC is 10× faster than REST" is usually a benchmark artifact.** Comparing persistent HTTP/2 gRPC channels against unpooled `requests.get()` REST calls measures TCP/TLS handshakes, not protocol speed.
> 2. **In database-backed services, serialization is noise (~0.3 ms vs. ~25 ms SQL).** Adopt gRPC for strict contracts, codegen, and streaming—not for phantom 10× end-to-end speedups.
> 3. **Always run open-loop benchmarks (`ghz --rps`), not just closed-loop (`-c 50`).** Closed-loop generators wait for responses before sending the next request, hiding queue buildup via coordinated omission.
> 4. **Little's Law ($L = \lambda \times W$) bounds your concurrency.** A 16-worker pool handling 20 ms queries saturates at $16 / 0.02 = 800\text{ RPS}$; extra offered load queues and explodes p99 latency.
> 5. **Report p95/p99 latencies and verify 0% errors before trusting throughput.** Also avoid Gzip compression on small (< 1 KB) LAN payloads where CPU cost exceeds wire savings.

> [!TIP]
> **The Golden Rule of gRPC Benchmarking:**
> "gRPC is 10× faster than REST" is an industry myth born of flawed benchmarks that compare persistent gRPC channels against unpooled HTTP/1.1 connections. In real-world systems where handlers query a database, serialization is negligible (~0.3ms vs ~25ms SQL latency). Never measure closed-loop concurrency alone (which conceals tail queueing via self-throttling)—always benchmark open-loop load (`ghz --rps`), report p95/p99 percentiles instead of means, and verify zero error rates before trusting throughput numbers.

## Roadmap

Many teams spend months migrating REST services to gRPC expecting a 10× latency drop, only to see p99 drop by 1%. Flawed benchmarks—unpooled REST clients, concurrency=1 runs, and closed-loop coordinated omission—hide where time is actually spent.

After this lecture you will be able to:
- Separate real gRPC advantages (HTTP/2 multiplexing, compact binary framing, HPACK) from flawed strawman benchmarks.
- Design fair three-way benchmarks comparing Naive REST, Pooled REST, and persistent gRPC channels under identical DB workloads.
- Avoid coordinated omission by running open-loop load tests (`ghz --rps`) and applying Little's Law ($L = \lambda \times W$) to thread/worker pools.
- Tune Go, Node.js, and Python gRPC servers (`InitialWindowSize`, `MaxConcurrentStreams`, `grpc.so_reuseport`) without hurting latency via unnecessary compression.

> [!key]
> Benchmark fairly against pooled REST with identical backend I/O, use open-loop `ghz --rps` tests to catch queue collapse, and judge results by p95/p99 latency at 0% error rate.

```mermaid
sequenceDiagram
    autonumber
    participant Client as Load Gen (ghz / HTTP/2)
    participant Server as gRPC Microservice
    participant DB as PostgreSQL

    Note over Client,DB: HONEST LATENCY BUDGET (Total: 25.4ms)
    Client->>Server: Binary Frame + HTTP/2 Demux (0.2ms)
    Server->>Server: Unmarshal Protobuf (0.2ms)
    Server->>DB: SELECT * FROM orders (98% of latency!)
    DB-->>Server: Row Data (25.0ms)
    Server-->>Client: Marshal & HTTP/2 Frame (0.2ms)
```

---

## 1. Where gRPC Wins (and Where It Doesn't)

gRPC derives its performance advantages from four specific architectural mechanisms:

> [!model]
> Think of **closed-loop vs. open-loop benchmarking** like **a tollbooth vs. a highway**: in closed-loop (`-c 50`), only 50 cars exist and a new car enters only when one exits—so traffic never backs up even if the booth slows down. In open-loop (`--rps 2500`), cars arrive at 2,500/sec regardless of whether earlier cars cleared the booth, immediately revealing the queue explosion at saturation.

> [!pitfall]
> **Benchmarking at `concurrency = 1`, using unpooled REST clients, or enabling Gzip on < 1 KB payloads.** `concurrency = 1` leaves HTTP/2 multiplexing idle; unpooled REST measures TCP/TLS handshakes instead of JSON vs. Protobuf; and Gzip on tiny LAN payloads burns hundreds of microseconds of CPU to save a few dozen bytes.

```mermaid
flowchart TD
    subgraph gRPCWins["The 4 Drivers of gRPC Performance"]
        direction TB
        W1["1. Binary Wire Framing (30-70% smaller)<br/>2. HTTP/2 Stream Multiplexing (1 TCP conn)"]
        W2["3. Persistent Connections (0 handshake/call)<br/>4. HPACK Header Compression"]
    end

    subgraph BottleneckReality["Production Reality Check"]
        direction TB
        R1["If handler queries Postgres or Stripe (30-200ms),<br/>0.3ms saved on serialization is statistical noise!"]
    end

    gRPCWins --> BottleneckReality
```

### The Three-Way Benchmark Taxonomy

When measuring gRPC against REST, you must evaluate three distinct configurations to isolate variables:

| Test Configuration | Connection Strategy | Payload Format | What the Measurement Actually Isolates |
| :--- | :--- | :--- | :--- |
| **Naive REST (The Strawman)** | New TCP/TLS socket per request | ASCII JSON | **Connection Handshake Penalty**: Measures TCP 3-way handshakes and TLS exchanges, not the protocol. |
| **Pooled REST (The Honest Baseline)** | Persistent HTTP/1.1 Keep-Alive pool | ASCII JSON | **Real-World REST**: Reuses persistent sockets via `httpx.Client()` or Go `http.Client`. |
| **gRPC Channel** | Multiplexed HTTP/2 persistent channel | Binary Protobuf | **Protocol Advantage**: Isolates protobuf compact serialization and multiplexing efficiency. |

---

## 2. Load Testing Traps: Closed-Loop vs. Open-Loop

#### Closed-Loop Testing (Fixed Concurrency: `-c 50`)

```mermaid
flowchart TD
    CL1["Client sends 50 parallel requests"] --> CL2["Server slows down under load"]
    CL2 --> CL3["Client waits for response before next!"]
    CL3 --> CL4["FLAW: Load self-throttles!<br/>Latency looks flat while throughput collapses."]
```

#### Open-Loop Testing (Constant Arrival Rate: `--rps 2500`)

```mermaid
flowchart TD
    OL1["Client injects requests at constant rate"] --> OL2["Server slows down under load"]
    OL2 --> OL3["Requests queue up relentlessly"]
    OL3 --> OL4["REALISTIC: p99 latency spikes,<br/>revealing true collapse point!"]
```

### Little's Law in gRPC Serving

$$\text{Concurrency } (L) = \text{Throughput } (\lambda) \times \text{Latency } (W)$$

If a Python server runs with a fixed thread pool of `max_workers = 16` and each handler performs a 20ms database query ($W = 0.02\text{s}$):
$$\text{Max Throughput } (\lambda) = \frac{16}{0.02\text{s}} = 800\text{ requests/sec}$$

Any offered load beyond 800 RPS will not execute in parallel; incoming calls queue up, causing p99 latency to explode while CPU utilization appears low.

---

## 3. Production War Story: The 14× Migration Fiasco

```mermaid
sequenceDiagram
    autonumber
    participant Team as Eng Lead / 4 Squads
    participant Execs as Engineering VP
    participant Prod as Prod K8s Cluster

    Team->>Execs: Demo: "gRPC is 14x faster than REST!"
    Note over Team: Flawed test: unpooled requests.get()<br/>vs stubbed gRPC with zero DB calls!
    Execs->>Team: Mandate: Migrate 24 services to gRPC!
    Team->>Prod: 6 months later: Deploy v1.0 gRPC
    Note over Prod: DataDog APM p99: 184ms -> 182ms (1% delta!)
    Execs->>Team: "We spent $800k to save 2ms?!"
```

### Incident Post-Mortem

- **Root Cause**: The benchmarking engineer tested REST using `requests.get()`, which tore down and re-established a TCP/TLS connection on every call (adding ~20ms of local handshake latency). Meanwhile, gRPC used a single persistent channel. Furthermore, the gRPC handler returned a hardcoded mock, while the REST handler queried an unindexed SQL table.
- **The Reality**: In production, services spend 95% of their wall-clock time waiting on relational databases, cache misses, and third-party APIs. Shaving 0.2ms off serialization resulted in an unnoticeable 1% delta in production p99.
- **The Lesson**:
  1. Always enforce **identical database workloads** when comparing transports.
  2. Adopt gRPC for **schema contracts, streaming, and strong types**—not for phantom 10× speedups.

---

## 4. Multi-Language Implementation: High-Throughput Server Tuning

Below, we configure production-grade servers optimized for high-concurrency throughput:
- Go: Native goroutine multiplexing with buffer tuning.
- Node.js: Event-loop optimization with connection tuning.
- Python: Multi-worker process scaling with `grpc.so_reuseport`.

````carousel
```go
// tuned_server.go (Go Implementation)
package main

import (
	"context"
	"net"
	"runtime"
	"time"

	pb "github.com/backendroadmap/gen/shop/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/keepalive"
)

type BenchmarkServer struct {
	pb.UnimplementedOrderServiceServer
}

func (s *BenchmarkServer) GetOrder(ctx context.Context, req *pb.GetOrderRequest) (*pb.Order, error) {
	// Simulate realistic 5ms database query
	time.Sleep(5 * time.Millisecond)
	return &pb.Order{Id: req.Id, Quantity: 2}, nil
}

func main() {
	runtime.GOMAXPROCS(runtime.NumCPU())

	lis, err := net.Listen("tcp", ":50051")
	if err != nil {
		panic(err)
	}

	opts := []grpc.ServerOption{
		grpc.InitialWindowSize(1024 * 1024 * 2),     // 2MB HTTP/2 flow control window
		grpc.InitialConnWindowSize(1024 * 1024 * 4), // 4MB connection window
		grpc.MaxConcurrentStreams(2000),             // High stream multiplexing
		grpc.KeepaliveParams(keepalive.ServerParameters{
			MaxConnectionIdle: 15 * time.Minute,
			Time:              30 * time.Second,
		}),
	}

	server := grpc.NewServer(opts...)
	pb.RegisterOrderServiceServer(server, &BenchmarkServer{})
	server.Serve(lis)
}
```
<!-- slide -->
```typescript
// tunedServer.ts (Node.js / TypeScript Implementation)
import * as grpc from '@grpc/grpc-js';

const server = new grpc.Server({
  'grpc.max_concurrent_streams': 2000,
  'grpc.initial_reconnect_backoff_ms': 1000,
  'grpc.max_reconnect_backoff_ms': 5000,
  'grpc.so_reuseport': 1,
  'grpc.default_compression_algorithm': 0, // Disable compression for small payloads
});

server.addService(
  {
    getOrder: (call: any, callback: any) => {
      // Simulate realistic 5ms async I/O
      setTimeout(() => {
        callback(null, {
          id: call.request.id,
          quantity: 2,
        });
      }, 5);
    },
  },
  {}
);

server.bindAsync('0.0.0.0:50051', grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) throw err;
  server.start();
  console.log(`Tuned Node.js gRPC Server listening on port ${port}`);
});
```
<!-- slide -->
```python
# tuned_server.py (Python Implementation: Multi-Process so_reuseport)
import multiprocessing
import os
import time
from concurrent import futures
import grpc
from gen.shop.v1 import order_pb2, order_pb2_grpc

class BenchmarkServicer(order_pb2_grpc.OrderServiceServicer):
    def GetOrder(self, request, context):
        # Simulate realistic 5ms I/O
        time.sleep(0.005)
        return order_pb2.Order(id=request.id, quantity=2)

def run_worker():
    # Multi-process scaling: each worker binds the same port via SO_REUSEPORT
    options = [
        ("grpc.so_reuseport", 1),
        ("grpc.max_concurrent_streams", 1000),
        ("grpc.max_receive_message_length", 16 * 1024 * 1024),
    ]

    server = grpc.server(
        futures.ThreadPoolExecutor(max_workers=32),
        options=options
    )
    order_pb2_grpc.add_OrderServiceServicer_to_server(BenchmarkServicer(), server)
    server.add_insecure_port("[::]:50051")
    server.start()
    server.wait_for_termination()

if __name__ == "__main__":
    cpu_count = multiprocessing.cpu_count()
    print(f"Starting {cpu_count} gRPC worker processes on :50051 via SO_REUSEPORT...")
    workers = []
    for _ in range(cpu_count):
        p = multiprocessing.Process(target=run_worker)
        p.start()
        workers.append(p)

    for p in workers:
        p.join()
```
````

---

## 5. Practical Hands-On Verification CLI

### Step 1: Execute Open-Loop Rate Benchmark with `ghz`

Run an open-loop load test at a fixed arrival rate of 2,500 requests per second across 4 persistent TCP connections:

```bash
ghz --insecure \
  --proto ./proto/shop/v1/order.proto \
  --import-paths ./proto \
  --call shop.v1.OrderService/GetOrder \
  -d '{"id":"ORD-42"}' \
  --rps 2500 \
  -z 30s \
  --connections 4 \
  localhost:50051
```

### Step 2: Analyze Empirical Output & Tail Latencies

```text
Summary:
  Count:        75000
  Total:        30.00 s
  Slowest:      28.41 ms
  Fastest:      4.92 ms
  Average:      5.81 ms
  Requests/sec: 2500.04

Response time histogram:
  4.921  [3120]  |■■
  7.270  [68240] |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■
  14.318 [3510]  |■■
  28.410 [130]   |

Latency distribution:
  10 % in 5.12 ms
  50 % in 5.64 ms
  90 % in 6.42 ms
  95 % in 8.11 ms
  99 % in 16.32 ms

Status code distribution:
  [OK]   75000 responses
```

### Step 3: Run Baseline REST Comparison via `hey`

Run the pooled REST equivalent under identical concurrency and workload:

```bash
hey -z 30s -c 50 http://localhost:8080/v1/orders/ORD-42
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why does testing gRPC at concurrency = 1 completely fail to demonstrate its primary performance advantage?</strong></summary>

**Multiplexing Invisibility:**
At concurrency = 1, exactly one request is in-flight at any given time. The client sends a request, waits for the response, and then sends the next. In this sequential mode, HTTP/2 multiplexing (the ability to interleave hundreds of concurrent streams without head-of-line blocking) is entirely idle. Concurrency = 1 measures only single-call round-trip serialization and network transit time.
</details>

<details>
<summary><strong>Checkpoint 2: Why does closed-loop load testing hide severe latency degradation during system overload?</strong></summary>

**Coordinated Omission:**
In closed-loop testing (`-c 50`), the load generator only issues a new request after an existing request completes. When the server slows down or queues requests, the load generator automatically slows down its request generation rate. The system self-throttles, reporting artificially stable latency because fewer requests are offered per second. An open-loop test (`--rps 2500`) injects requests at fixed wall-clock intervals regardless of whether previous requests have completed, accurately exposing queue buildup.
</details>

<details>
<summary><strong>Checkpoint 3: When does enabling Gzip compression on a gRPC channel degrade performance?</strong></summary>

**CPU vs. Wire Overhead Tradeoff:**
For small payloads (e.g., standard microservice JSON or Protobuf messages under 1 KB), CPU compression algorithms (such as Gzip or Deflate) add several hundred microseconds of CPU encoding and decoding overhead while saving only a few dozen bytes on the wire. Over low-latency datacenter networks (10 Gbps LAN), the CPU compression penalty far exceeds any network transmission savings, degrading both p99 latency and server throughput.
</details>

---

> [!cheatsheet] gRPC Performance & Benchmarking — Master Cheat Sheet
> ### 1. Fair Benchmark Rules
> - **Compare fairly:** Benchmark gRPC against **Pooled REST** (HTTP/1.1 Keep-Alive), not unpooled `requests.get()`.
> - **Isolate real work:** Include identical DB/cache I/O in both handlers; pure echo benchmarks exaggerate serialization savings.
> - **Open-loop load:** Use `ghz --rps <rate>` to prevent coordinated omission; inspect p95/p99 and status code distribution.
> - **Little's Law:** $L = \lambda \times W$ (Concurrency = Throughput × Latency).
>
> ### 2. Server Tuning Checklist
> - [ ] Verify `concurrency > 1` across persistent HTTP/2 connections so multiplexing is exercised
> - [ ] Size Go HTTP/2 flow-control windows (`InitialWindowSize`, `InitialConnWindowSize`) and `MaxConcurrentStreams`
> - [ ] Scale Python gRPC across CPU cores using `multiprocessing` + `grpc.so_reuseport`
> - [ ] Disable Gzip compression on small (< 1 KB) low-latency LAN payloads

---

## Interview questions

> [!interview]
> **Why do many "gRPC is 10× faster than REST" benchmarks fail to translate to production?**  
> They typically compare a persistent HTTP/2 gRPC channel against an unpooled HTTP/1.1 REST client (paying TCP + TLS handshake costs on every REST call) or use mock handlers with no DB I/O. In production, pooled REST reuses sockets and handlers spend ~95% of latency waiting on databases, making serialization differences (~0.3 ms) negligible.

> [!interview]
> **What is coordinated omission in closed-loop load testing, and how do you avoid it?**  
> In closed-loop tests (`-c 50`), each virtual user waits for a response before sending the next request—so when the server slows down, the client automatically throttles its arrival rate and hides queueing delay. Avoid it with open-loop load generation (`ghz --rps 2500`), which injects requests at a fixed rate regardless of server stalls.

> [!interview]
> **How do you scale a CPU-bound or synchronous Python gRPC server across multiple cores?**  
> A single Python process is constrained by the GIL for CPU work and thread-pool size (`max_workers`). Spawn one worker process per CPU core via `multiprocessing` and set `("grpc.so_reuseport", 1)` so the OS kernel load-balances incoming connections across all processes bound to the same port.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question gRPC Performance and Benchmarking Quiz](/practice/quiz/backend-grpc-performance-and-benchmarking/).

<details>
<summary><strong>1. Why does comparing a gRPC channel against Python `requests.get()` without a `Session` produce misleading results?</strong></summary>

Unpooled `requests.get()` opens a new TCP and TLS connection on every call, measuring handshake overhead rather than Protobuf vs. JSON protocol speed.
</details>

<details>
<summary><strong>2. What does `ghz --rps 2500 -z 30s` test that `-c 50` does not?</strong></summary>

Open-loop constant arrival rate—it keeps sending 2,500 requests/sec even when the server slows down, exposing true queueing and p99 latency collapse.
</details>

<details>
<summary><strong>3. Using Little's Law, what is the max throughput of a 16-thread synchronous server if each DB query takes 20 ms?</strong></summary>

$\lambda = L / W = 16 / 0.02\text{ s} = 800\text{ RPS}$; any higher arrival rate queues and spikes p99 latency.
</details>

<details>
<summary><strong>4. Why does benchmarking gRPC at `concurrency = 1` hide HTTP/2's main advantage?</strong></summary>

With only one in-flight call at a time, HTTP/2 stream multiplexing is never used.
</details>

<details>
<summary><strong>5. How does Python's `grpc.so_reuseport` option help throughput?</strong></summary>

It allows multiple worker processes to bind the same port (`:50051`) so the kernel distributes connections across CPU cores, bypassing single-process GIL limits.
</details>

<details>
<summary><strong>6. When does enabling Gzip compression on gRPC calls hurt performance?</strong></summary>

On small (< 1 KB) messages over fast datacenter networks, where CPU compression/decompression time exceeds the bytes saved on the wire.
</details>
