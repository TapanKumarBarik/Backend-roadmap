# Module 02: Production Serving — Health, Load Balancing and Keepalive

<!-- hero: hld -->
**Track 16: gRPC Deep Dive · Lesson 3 of 7** · Prerequisites: [00-protobuf-schema-design-and-evolution](../00-protobuf-schema-design-and-evolution/README.md), [01-security-tls-mtls-and-auth](../01-security-tls-mtls-and-auth/README.md), [Load Balancing & Reverse Proxies](../../01-request-response-fundamentals/08-load-balancers-and-reverse-proxies/README.md)

> [!sixty]
> 1. **L4 load balancers pin all gRPC traffic to one pod.** Because gRPC multiplexes thousands of HTTP/2 streams over a single long-lived TCP connection, L4 balancers (NLB, `kube-proxy` ClusterIP) route only at TCP connect time—leaving other replicas idle.
> 2. **Use L7 per-stream proxies (Envoy/Istio) or client-side `round_robin` with Headless Services.** L7 proxies balance individual HTTP/2 streams; client-side `round_robin` requires `clusterIP: None` so DNS returns all pod IPs.
> 3. **Execute a phased graceful shutdown on `SIGTERM`.** First set `grpc.health.v1.Health` to `NOT_SERVING`, sleep 5–10s for LB/EndpointSlice propagation, and only then call `server.GracefulStop(grace=30s)` to send `GOAWAY` and drain in-flight RPCs.
> 4. **Align client and server keepalive timers to avoid `ENHANCE_YOUR_CALM`.** If a client sends HTTP/2 `PING` frames faster than the server's `min_ping_interval_without_data_ms` (default 5m), the server disconnects with `GOAWAY ENHANCE_YOUR_CALM`.
> 5. **Raise `max_receive_message_length` symmetrically when needed.** The default 4 MB limit is enforced independently on client and server; larger payloads trigger `RESOURCE_EXHAUSTED`.

> [!TIP]
> **The Golden Rule of Production gRPC Serving:**
> gRPC multiplexes all RPCs over long-lived HTTP/2 TCP connections. L4 load balancers make routing decisions per-connection, resulting in 100% of traffic pinning to a single backend replica while other pods idle. To serve gRPC reliably in production, you must enforce L7 per-stream load balancing (or client-side DNS round-robin across headless services), implement the standard `grpc.health.v1.Health` protocol, and execute phased graceful shutdowns that allow load balancers to deregister the pod before closing sockets.

## Roadmap

HTTP/2 connection multiplexing makes gRPC blazingly fast—but it breaks almost every assumption that traditional HTTP/1.1 load balancers, Kubernetes `ClusterIP` services, and container shutdown hooks rely on.

After this lecture you will be able to:
- Explain why Layer 4 TCP load balancers pin gRPC traffic to a single pod and how L7 proxies (Envoy/Istio) or Headless Services (`clusterIP: None` + `round_robin`) distribute streams evenly.
- Implement `grpc.health.v1.Health` and Server Reflection for zero-downtime Kubernetes readiness probes and `grpcurl` discovery.
- Choreograph a phased `SIGTERM` shutdown (`NOT_SERVING` → propagation sleep → `GracefulStop` + `GOAWAY`) that prevents deploy-time `UNAVAILABLE`/`502` spikes.
- Tune `keepalive_time_ms`, `min_ping_interval_without_data_ms`, `max_connection_age_ms`, and `max_receive_message_length` without triggering `ENHANCE_YOUR_CALM`.

> [!key]
> Because gRPC multiplexes streams over persistent HTTP/2 connections, production serving requires L7 per-stream balancing (or headless client-side `round_robin`), aligned keepalive timers, and phased `NOT_SERVING` → sleep → `GracefulStop` shutdowns.

#### Phase 1: Fail Readiness & Evict Pod

```mermaid
sequenceDiagram
    autonumber
    participant K8s as K8s Kubelet
    participant LB as L7 Proxy / LB
    participant Server as Server + Health

    K8s->>Server: Send SIGTERM
    Server->>Server: SetHealth("", NOT_SERVING)
    LB->>Server: Health Check Probe
    Server-->>LB: 200 OK (NOT_SERVING)
    LB->>LB: Evict Pod from Pool
```

#### Phase 2: Propagation Wait & Graceful Drain

```mermaid
sequenceDiagram
    autonumber
    participant K8s as K8s Kubelet
    participant Server as gRPC Server
    participant InFlight as In-Flight RPCs

    Server->>Server: sleep(5s - 10s) for LB propagation
    Server->>Server: GracefulStop(grace=30s)
    Note over Server: Send HTTP/2 GOAWAY
    InFlight-->>Server: Active RPCs finish cleanly
    Server-->>K8s: Exit 0 (0 Dropped Requests)
```

---

## 1. The gRPC Load Balancing Problem: L4 vs. L7

Because HTTP/1.1 creates and recycles many short-lived TCP connections, traditional Layer 4 (TCP) load balancers (AWS NLB, Azure Load Balancer, Kubernetes `kube-proxy`) evenly distribute requests across backend pods. 

In gRPC, a client establishes **one single TCP connection** and multiplexes thousands of concurrent RPCs as HTTP/2 binary streams over that single connection. An L4 balancer makes a routing decision only once during the initial TCP handshake—binding that client permanently to one backend.

#### Broken: L4 TCP Load Balancing

```mermaid
flowchart TD
    C1["gRPC Client"] -->|1 Persistent TCP Conn| L4["L4 LB (NLB / kube-proxy)"]
    L4 -->|Pins all streams| P1["Pod 1: 100% CPU"]
    L4 -.->|Idle| P2["Pod 2: 0% CPU"]
    L4 -.->|Idle| P3["Pod 3: 0% CPU"]
```

#### Correct: L7 Per-Stream Load Balancing

```mermaid
flowchart TD
    C2["gRPC Client"] -->|1 Persistent TCP Conn| L7["L7 Proxy (Envoy / Istio)"]
    L7 -->|Stream 1| B1["Pod 1 (33%)"]
    L7 -->|Stream 2| B2["Pod 2 (33%)"]
    L7 -->|Stream 3| B3["Pod 3 (33%)"]
```

> [!model]
> Think of L4 vs. L7 gRPC load balancing like **highway tollbooths vs. airport baggage sorters**: an L4 balancer only assigns a lane when a freight train (TCP connection) first arrives, so all 1,000 cargo containers (HTTP/2 streams) on that train go to one warehouse. An L7 proxy opens the train cars and routes each container individually across every warehouse.

> [!pitfall]
> **Calling `server.stop(0)` immediately on `SIGTERM` or setting aggressive client keepalive pings without tuning the server.** Immediate shutdowns sever in-flight RPCs before EndpointSlice/LB deregistration propagates, while client `PING`s faster than the server's `min_ping_interval_without_data_ms` trigger `GOAWAY ENHANCE_YOUR_CALM` disconnects.

### Load Balancing Architecture Comparison

| Architecture | Mechanism | Pros | Cons / Gotchas |
| :--- | :--- | :--- | :--- |
| **L7 Proxy (Envoy / Istio)** | Proxy speaks HTTP/2, parses frames, balances per-stream | Zero client code changes; supports circuit breaking & canary routing | Adds an extra network hop (~0.5ms latency) and proxy infrastructure overhead |
| **Client-Side Round Robin** | Client resolves all backend pod IPs via DNS and balances streams itself | Direct pod-to-pod communication; zero proxy hop latency | Requires **Headless Service** (`clusterIP: None`); puts routing logic into client binaries |
| **`MAX_CONNECTION_AGE`** | Server forces clients to reconnect periodically by sending `GOAWAY` | Works with L4 balancers with zero client changes | Mitigation, not a true fix; causes periodic TCP/TLS reconnection bursts |

---

## 2. Phased Graceful Shutdown Timeline

A common mistake in containerized gRPC environments is calling `server.stop(0)` or immediately killing the container upon receiving `SIGTERM`. This severs active streams, causing clients to experience bursts of `UNAVAILABLE` errors during rolling deployments.

```mermaid
flowchart TD
    S1["Running (Health: SERVING)"] -->|SIGTERM| S2["Deregistering: Set NOT_SERVING + Sleep 5-10s"]
    S2 -->|LB evicts pod| S3["Draining: GracefulStop (GOAWAY + drain)"]
    S3 -->|All streams done| S4["Terminated (Exit 0)"]
```

### Essential Channel Tuning Flags

| Flag Name | Default | Recommended Value | Architectural Impact |
| :--- | :--- | :--- | :--- |
| `grpc.keepalive_time_ms` | `7200000` (2h) | `30000` (30s) | Emits HTTP/2 PING frames to prevent silent connection drop by NAT/firewalls |
| `grpc.keepalive_timeout_ms` | `20000` (20s) | `10000` (10s) | Time allowed for peer to acknowledge PING frame before declaring socket dead |
| `grpc.http2.min_ping_interval_without_data_ms` | `300000` (5m) | `10000` (10s) | **Server setting**: Minimum interval between pings to prevent `ENHANCE_YOUR_CALM` disconnects |
| `grpc.max_connection_age_ms` | $\infty$ | `300000` (5m) | Periodically issues `GOAWAY` to force L4 balancers to re-place connections |
| `grpc.max_receive_message_length` | `4194304` (4MB) | `16777216` (16MB) | Enforced independently on client and server; prevents `RESOURCE_EXHAUSTED` |

---

## 3. Production War Story: The Deploy-Time 502 Spike

```mermaid
sequenceDiagram
    autonumber
    participant K8s as K8s Control Plane
    participant OldPod as Terminating Pod v1
    participant Client as Client / kube-proxy

    K8s->>OldPod: Rollout v1.1 -> Send SIGTERM
    Note over OldPod: Calls server.stop(0) IMMEDIATELY!
    OldPod-->>Client: RST_STREAM on 450 active calls!
    Client->>Client: 450 Failures: UNAVAILABLE (14)
    K8s->>Client: Update EndpointSlice (takes 2.4s)
    Client->>OldPod: New RPCs sent during 2.4s window
    OldPod-->>Client: ECONNREFUSED
```

### Incident Post-Mortem

- **Root Cause**: The gRPC server executed an immediate shutdown (`server.stop(0)`) upon receiving `SIGTERM`. Kubernetes removes terminating pod IPs from iptables/EndpointSlices asynchronously, which typically takes 2–5 seconds. For several seconds, kube-proxy continued routing incoming RPCs to a socket that was already closed. Simultaneously, in-flight checkout RPCs were violently killed.
- **Remediation**:
  1. Updated the shutdown hook: upon `SIGTERM`, set the gRPC health status to `NOT_SERVING` and enforce a mandatory 5-second `time.Sleep()` before calling `GracefulStop()`.
  2. Defined native Kubernetes `readinessProbe` targeting gRPC health port 50051 with `periodSeconds: 2`.
  3. Deploys achieved zero-downtime with zero dropped streams across 15,000 active checkout connections.

---

## 4. Multi-Language Implementation: Production Server & Client

Below is the complete implementation of:
1. `grpc.health.v1.Health` servicer integration.
2. Graceful shutdown handler with pre-drain sleep.
3. Server reflection.
4. Client-side round-robin load balancing configuration over DNS.

````carousel
```go
// production_server.go (Go Implementation)
package main

import (
	"context"
	"fmt"
	"net"
	"os"
	"os/signal"
	"syscall"
	"time"

	pb "github.com/backendroadmap/gen/shop/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/health"
	healthpb "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/keepalive"
	"google.golang.org/grpc/reflection"
)

type OrderServer struct {
	pb.UnimplementedOrderServiceServer
}

func (s *OrderServer) GetOrder(ctx context.Context, req *pb.GetOrderRequest) (*pb.Order, error) {
	return &pb.Order{Id: req.Id, Quantity: 10}, nil
}

func main() {
	lis, err := net.Listen("tcp", ":50051")
	if err != nil {
		panic(err)
	}

	// Server Keepalive & Connection Age Policies
	serverOpts := []grpc.ServerOption{
		grpc.KeepaliveParams(keepalive.ServerParameters{
			MaxConnectionAge:      5 * time.Minute, // Forces periodic L4 rebalancing
			MaxConnectionAgeGrace: 30 * time.Second,
			Time:                  30 * time.Second, // Ping idle clients
			Timeout:               10 * time.Second,
		}),
		grpc.KeepaliveEnforcementPolicy(keepalive.EnforcementPolicy{
			MinTime:             10 * time.Second, // Allow clients to ping every 10s
			PermitWithoutStream: true,
		}),
		grpc.MaxRecvMsgSize(16 * 1024 * 1024), // 16MB ceiling
	}

	s := grpc.NewServer(serverOpts...)
	pb.RegisterOrderServiceServer(s, &OrderServer{})

	// 1. Register Health Server
	healthSvc := health.NewServer()
	healthpb.RegisterHealthServer(s, healthSvc)
	healthSvc.SetServingStatus("", healthpb.HealthCheckResponse_SERVING)
	healthSvc.SetServingStatus("shop.v1.OrderService", healthpb.HealthCheckResponse_SERVING)

	// 2. Enable Server Reflection for grpcurl
	reflection.Register(s)

	// 3. Phased Graceful Shutdown Goroutine
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		<-sigChan
		fmt.Println("[SHUTDOWN] SIGTERM received. Initiating phased graceful drain...")

		// Step A: Mark health as NOT_SERVING so LB removes pod from pool
		healthSvc.SetServingStatus("", healthpb.HealthCheckResponse_NOT_SERVING)
		healthSvc.SetServingStatus("shop.v1.OrderService", healthpb.HealthCheckResponse_NOT_SERVING)

		// Step B: Sleep 5s to allow LB and Kubernetes iptables to propagate removal
		time.Sleep(5 * time.Second)

		// Step C: Stop accepting new streams and drain in-flight calls
		stopped := make(chan struct{})
		go func() {
			s.GracefulStop()
			close(stopped)
		}()

		select {
		case <-stopped:
			fmt.Println("[SHUTDOWN] All active RPCs drained successfully.")
		case <-time.After(30 * time.Second):
			fmt.Println("[SHUTDOWN] Drain timeout exceeded. Forcing hard stop.")
			s.Stop()
		}
	}()

	fmt.Println("Production gRPC Server listening on :50051")
	s.Serve(lis)
}
```
<!-- slide -->
```typescript
// productionServer.ts (Node.js / TypeScript Implementation)
import * as grpc from '@grpc/grpc-js';
import { HealthImplementation } from 'grpc-health-check';

const statusMap: { [key: string]: string } = {
  '': 'SERVING',
  'shop.v1.OrderService': 'SERVING',
};

const healthImpl = new HealthImplementation(statusMap);

const server = new grpc.Server({
  'grpc.keepalive_time_ms': 30000,
  'grpc.keepalive_timeout_ms': 10000,
  'grpc.http2.min_ping_interval_without_data_ms': 10000,
  'grpc.max_connection_age_ms': 300000,
  'grpc.max_receive_message_length': 16 * 1024 * 1024,
});

healthImpl.addToServer(server);

server.bindAsync('0.0.0.0:50051', grpc.ServerCredentials.createInsecure(), (err, port) => {
  if (err) throw err;
  console.log(`Production gRPC server listening on port ${port}`);
  server.start();
});

// Phased Graceful Shutdown Handling
const shutdown = () => {
  console.log('SIGTERM received: Starting phased graceful shutdown...');

  // 1. Mark NOT_SERVING to evict from Load Balancer
  healthImpl.setStatus('', 'NOT_SERVING');

  // 2. Propagation delay: wait 5s for endpoints to update
  setTimeout(() => {
    console.log('Draining active in-flight calls...');
    server.tryShutdown((err) => {
      if (err) {
        console.error('Graceful shutdown failed, forcing exit:', err);
        server.forceShutdown();
      }
      process.exit(0);
    });
  }, 5000);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
```
<!-- slide -->
```python
# production_server.py (Python Implementation)
from concurrent import futures
import time
import signal
import sys
import grpc
from grpc_health.v1 import health, health_pb2, health_pb2_grpc
from grpc_reflection.v1alpha import reflection
from gen.shop.v1 import order_pb2, order_pb2_grpc

class OrderService(order_pb2_grpc.OrderServiceServicer):
    def GetOrder(self, request, context):
        return order_pb2.Order(id=request.id, quantity=10)

def serve():
    options = [
        ("grpc.keepalive_time_ms", 30000),
        ("grpc.keepalive_timeout_ms", 10000),
        ("grpc.http2.min_ping_interval_without_data_ms", 10000),
        ("grpc.http2.max_ping_strikes", 0),
        ("grpc.max_connection_age_ms", 300000),
        ("grpc.max_receive_message_length", 16 * 1024 * 1024),
    ]

    server = grpc.server(futures.ThreadPoolExecutor(max_workers=32), options=options)
    order_pb2_grpc.add_OrderServiceServicer_to_server(OrderService(), server)

    # 1. Add Health Servicer
    health_servicer = health.HealthServicer()
    health_pb2_grpc.add_HealthServicer_to_server(health_servicer, server)
    health_servicer.set("", health_pb2.HealthCheckResponse.SERVING)

    # 2. Add Reflection
    SERVICE_NAMES = (
        order_pb2.DESCRIPTOR.services_by_name["OrderService"].full_name,
        health_pb2.DESCRIPTOR.services_by_name["Health"].full_name,
        reflection.SERVICE_NAME,
    )
    reflection.enable_server_reflection(SERVICE_NAMES, server)

    server.add_insecure_port("[::]:50051")
    server.start()
    print("Serving production gRPC on [::]:50051")

    # 3. Phased Graceful Shutdown Handler
    def graceful_shutdown(signum, frame):
        print("\n[SHUTDOWN] SIGTERM received. Setting health status to NOT_SERVING...")
        health_servicer.set("", health_pb2.HealthCheckResponse.NOT_SERVING)
        
        # Wait 5 seconds for Kubernetes Endpoints and proxies to update
        time.sleep(5)
        
        print("[SHUTDOWN] Draining active RPCs with 30s grace window...")
        server.stop(grace=30).wait()
        print("[SHUTDOWN] Process terminated cleanly.")
        sys.exit(0)

    signal.signal(signal.SIGTERM, graceful_shutdown)
    signal.signal(signal.SIGINT, graceful_shutdown)
    server.wait_for_termination()

if __name__ == "__main__":
    serve()
```
````

---

## 5. Practical Hands-On Verification CLI

### Step 1: Probe Health Endpoints via `grpcurl`

Inspect overall cluster and per-service health readiness:

```bash
# Query default service health
grpcurl -plaintext localhost:50051 grpc.health.v1.Health/Check
```

```json
{
  "status": "SERVING"
}
```

```bash
# Query specific service health
grpcurl -plaintext -d '{"service": "shop.v1.OrderService"}' \
  localhost:50051 grpc.health.v1.Health/Check
```

```json
{
  "status": "SERVING"
}
```

### Step 2: Discover API Endpoints with Server Reflection

Query the server schema dynamically without requiring local `.proto` files:

```bash
grpcurl -plaintext localhost:50051 list
```

```text
grpc.health.v1.Health
grpc.reflection.v1alpha.ServerReflection
shop.v1.OrderService
```

Describe a specific RPC definition:

```bash
grpcurl -plaintext localhost:50051 describe shop.v1.OrderService.GetOrder
```

```text
rpc GetOrder ( .shop.v1.GetOrderRequest ) returns ( .shop.v1.Order );
```

### Step 3: Configure Client-Side Round-Robin Balancing

To achieve client-side stream balancing without a proxy, point your client at a headless Kubernetes service with explicit `round_robin` service config:

```python
# Client-side stream balancing
channel = grpc.insecure_channel(
    "dns:///orders-headless.default.svc.cluster.local:50051",
    options=[(
        "grpc.service_config",
        '{"loadBalancingConfig": [{"round_robin": {}}]}'
    )]
)
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why does a standard Kubernetes ClusterIP Service fail to load balance gRPC client requests?</strong></summary>

**DNS & Connection Mechanics:**
A standard Kubernetes `ClusterIP` resolves to a single virtual IP address. When a gRPC client connects, it establishes one long-lived TCP connection to that virtual IP. `kube-proxy` selects one backend pod during the initial TCP handshake, and all subsequent multiplexed HTTP/2 streams flow to that exact same pod. To achieve client-side balancing, you must configure a **Headless Service** (`spec.clusterIP: None`), enabling DNS A-record lookups to return the individual IP addresses of every active pod in the replica set.
</details>

<details>
<summary><strong>Checkpoint 2: What is the root cause of an `ENHANCE_YOUR_CALM` disconnect error?</strong></summary>

**Keepalive Policy Mismatch:**
HTTP/2 servers protect themselves from Denial of Service (DoS) attacks caused by ping flooding. If a client sends keepalive PING frames more frequently than the server's `grpc.http2.min_ping_interval_without_data_ms` (which defaults to 5 minutes in standard gRPC implementations), the server increments a strike counter. When strikes exceed `max_ping_strikes` (default 2), the server unilaterally transmits a `GOAWAY` frame with error code `ENHANCE_YOUR_CALM` and severs the TCP socket.
</details>

<details>
<summary><strong>Checkpoint 3: Why is a 5-second sleep necessary between setting `NOT_SERVING` and calling `server.GracefulStop()`?</strong></summary>

**Asynchronous Network Propagation Delay:**
In Kubernetes and cloud environments, health check polling runs periodically (e.g., every 2–10 seconds), and iptables/EndpointSlice propagation to ingress controllers or Envoy sidecars takes several hundred milliseconds to a few seconds. If a server stops immediately, incoming traffic already in-flight through the network fabric will reach closed ports, generating `ECONNREFUSED` or 502 Bad Gateway errors. The sleep window ensures that upstream proxies stop routing new traffic to the pod *before* the pod stops listening.
</details>

---

> [!cheatsheet] Production gRPC Serving — Master Cheat Sheet
> ### 1. Load Balancing & Keepalive Reference
> - **L7 Proxy (Envoy/Istio):** Per-stream HTTP/2 balancing with zero client config changes.
> - **Headless Service (`clusterIP: None`):** DNS returns all pod IPs for client-side `round_robin`.
> - **Keepalive Alignment:** Match server `grpc.http2.min_ping_interval_without_data_ms` (e.g., `10000`) to client `grpc.keepalive_time_ms` (`30000`) to avoid `ENHANCE_YOUR_CALM`.
>
> ### 2. Zero-Downtime Deployment Checklist
> - [ ] Implement `grpc.health.v1.Health` and expose it to Kubernetes readiness probes
> - [ ] On `SIGTERM`: set health to `NOT_SERVING` → sleep 5–10s → call `GracefulStop(grace=30s)`
> - [ ] Avoid L4 `ClusterIP` for gRPC unless paired with an L7 proxy or `MAX_CONNECTION_AGE` mitigation
> - [ ] Set `grpc.max_receive_message_length` identically on both client and server if > 4 MB

---

## Interview questions

> [!interview]
> **You scale a gRPC service from 1 to 5 pods behind a Kubernetes `ClusterIP` Service, yet Pod 1 is at 100% CPU while Pods 2–5 sit at 0%. Why?**  
> Kubernetes `ClusterIP` (`kube-proxy`) operates at Layer 4 (TCP). A gRPC client opens one persistent HTTP/2 TCP connection and multiplexes all RPCs over it, so `kube-proxy` pins 100% of those streams to the single pod chosen at TCP connect time. Fix this with an L7 proxy (Envoy/Istio) or a Headless Service (`clusterIP: None`) + client-side `round_robin`.

> [!interview]
> **Walk through the exact `SIGTERM` graceful shutdown sequence for a production gRPC server.**  
> 1) Catch `SIGTERM` and immediately set `grpc.health.v1.Health` status to `NOT_SERVING`. 2) Sleep 5–10 seconds so Kubernetes EndpointSlice/iptables and upstream L7 proxies observe the failure and remove the pod from their pools. 3) Call `server.GracefulStop(grace=30s)`, which emits HTTP/2 `GOAWAY` frames and waits for in-flight RPCs to complete before exiting `0`.

> [!interview]
> **What causes a gRPC server to abruptly close a client connection with `ENHANCE_YOUR_CALM`?**  
> The client is sending HTTP/2 keepalive `PING` frames more frequently than the server's `grpc.http2.min_ping_interval_without_data_ms` (which defaults to 5 minutes). After exceeding `max_ping_strikes` (default 2), the server sends `GOAWAY` with `ENHANCE_YOUR_CALM` and drops the socket. Lower the server's `min_ping_interval_without_data_ms` (e.g., to `10000` ms) to match your client keepalive settings.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Production gRPC Serving Quiz](/practice/quiz/backend-grpc-production-serving/).

<details>
<summary><strong>1. Why does a standard L4 load balancer fail to distribute gRPC RPCs across multiple backend pods?</strong></summary>

L4 load balancers route at the TCP connection level, and gRPC multiplexes all RPCs as HTTP/2 streams over a single persistent TCP connection.
</details>

<details>
<summary><strong>2. What Kubernetes Service setting is required for client-side `round_robin` DNS load balancing?</strong></summary>

A Headless Service (`spec.clusterIP: None`) so DNS lookups return every backend pod's individual IP address.
</details>

<details>
<summary><strong>3. What happens during `SIGTERM` if you call `server.GracefulStop()` immediately without sleeping after setting `NOT_SERVING`?</strong></summary>

In-flight requests routed by proxies before health-check/EndpointSlice propagation completes hit a closing server, causing `UNAVAILABLE` or `502` spikes.
</details>

<details>
<summary><strong>4. What triggers an HTTP/2 `GOAWAY` with error code `ENHANCE_YOUR_CALM`?</strong></summary>

A client sending keepalive `PING` frames faster than the server's `grpc.http2.min_ping_interval_without_data_ms` threshold.
</details>

<details>
<summary><strong>5. How does `grpc.max_connection_age_ms` help when you are stuck behind an L4 load balancer?</strong></summary>

It forces the server to periodically emit `GOAWAY`, prompting clients to open new TCP connections that the L4 balancer can place on newer pods (a mitigation, not a true per-stream fix).
</details>

<details>
<summary><strong>6. What is the default `grpc.max_receive_message_length`, and what error occurs when it is exceeded?</strong></summary>

4 MB (`4194304` bytes); exceeding it fails the RPC with `RESOURCE_EXHAUSTED`.
</details>
