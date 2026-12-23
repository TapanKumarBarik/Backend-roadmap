# Module 06: Project — Build a Production gRPC Microservice System

<!-- hero: hld -->
**Track 16: gRPC Deep Dive · Lesson 7 of 7** · Prerequisites: [00-protobuf-schema-design-and-evolution](../00-protobuf-schema-design-and-evolution/README.md), [01-security-tls-mtls-and-auth](../01-security-tls-mtls-and-auth/README.md), [02-production-serving-health-lb-and-keepalive](../02-production-serving-health-lb-and-keepalive/README.md), [03-observability-and-testing](../03-observability-and-testing/README.md), [04-grpc-web-and-gateways](../04-grpc-web-and-gateways/README.md)

> [!sixty]
> 1. **Separate public REST ingress from internal gRPC hops.** A REST Gateway (`:8000`) validates external JWTs and translates HTTP calls into mTLS-authenticated gRPC calls to `Orders` (`:50051`) and `Inventory` (`:50052`).
> 2. **Enforce strictly shorter cascading deadlines at every hop.** If the Gateway has a `2.0s` budget, `Orders -> Inventory` must use `<= 1.5s` so downstream services abort abandoned work instead of exhausting threads.
> 3. **Guard server streams with `context.is_active()` / `CancellationToken`.** Checking cancellation before each `Send`/`WriteAsync` prevents zombie loops when clients disconnect mid-stream.
> 4. **Authenticate service-to-service traffic with mTLS + SANs, and propagate caller JWTs.** mTLS proves pod identity (`DNS:orders`), while forwarded `authorization` metadata enforces end-user permissions.
> 5. **Bypass auth on `grpc.health.v1.Health/Check` and isolate health threads.** Otherwise Kubernetes liveness probes fail during auth or worker-pool saturation, triggering crash loops.

> [!TIP]
> **The Golden Rule of Production gRPC Systems:** Real-world microservice architectures require strict separation of concerns across transport and domain boundaries: versioned Protocol Buffer contracts guard against breaking changes, mutual TLS authenticates service-to-service communication, distributed metadata propagates caller context and deadlines, fail-closed interceptors enforce security and metrics across all four RPC streaming modalities, and standard health protocols ensure zero-downtime rolling deploys.

## Roadmap

Knowing individual gRPC features—`.proto` evolution, mTLS, deadlines, streaming, and health probes—is only half the battle; production incidents happen at the seams where they interact. In this capstone, you wire all of them together into a three-tier e-commerce system (`Gateway -> Orders -> Inventory`).

After this lecture you will be able to:
- Design a three-tier microservice topology combining public REST ingress, unary gRPC, client-streaming (`BulkRestock`), and server-streaming (`WatchOrders`).
- Propagate cascading deadlines (`2.0s -> 1.5s`) and `authorization` metadata across hops without thread-pool exhaustion.
- Secure internal service-to-service calls with mTLS SAN certificates while keeping `grpc.health.v1.Health/Check` probes unblocked.
- Verify the end-to-end system using `openssl` PKI generation, JWT minting, `curl.exe`, and `grpcurl`.

> [!key]
> Combine versioned `.proto` contracts, mTLS with SANs, cascading hop deadlines (`gateway > downstream`), cancellation-aware streams, and isolated health probes so no single slow dependency can collapse the mesh.

```mermaid
sequenceDiagram
    autonumber
    participant GW as Gateway (:8000)
    participant Orders as Orders Svc (:50051)
    participant Inv as Inventory Svc (:50052)

    Note over GW: Client POST /v1/orders (JWT)
    GW->>Orders: CreateOrder() [mTLS + JWT, 2.0s]
    Note over Orders: Auth + OTel (:9102/metrics)
    Orders->>Inv: CheckStock() [mTLS + JWT, 1.5s]
    Inv-->>Orders: CheckStockResponse(available=True)
    Orders-->>GW: CreateOrderResponse(CONFIRMED)
    Note over GW: HTTP 201 JSON to Client
```

---

## 1. System Topology & Architectural Blueprint

This guided project constructs a complete three-tier production e-commerce fulfillment architecture:

> [!model]
> Think of **cascading deadlines across microservices** like **connecting flight layovers**: if your total trip to the customer's browser must finish in `2.0s`, the `Orders -> Inventory` leg must carry a shorter `1.5s` ticket. If `Inventory` stalls, `Orders` cancels cleanly before the Gateway's `2.0s` timer expires—instead of letting every service keep working on an already-abandoned request.

> [!pitfall]
> **Unbounded downstream calls (`timeout=None`) and unguarded streaming loops.** Omitting a downstream deadline lets a single slow DB lock exhaust all Gateway threads and starve Kubernetes `/healthz` probes into a reboot death spiral; omitting `context.is_active()` / `call.cancelled` checks in `WatchOrders` leaks goroutines/threads after clients disconnect.

```mermaid
flowchart TD
    ExtClient["Client (REST)"] -->|POST /v1/orders| GW["Gateway :8000"]
    GW -->|gRPC + JWT| ORD["Orders :50051"]
    ORD -->|gRPC CheckStock| INV["Inventory :50052"]
    Ops["Warehouse CLI"] -->|Client Stream| INV
    Obs["K8s & Prom"] -.->|Health + /metrics| ORD
    Obs -.->|Health + /metrics| INV
```

### Multi-Service Interface Contract Matrix

| Service | Port | Protocol | Exposed RPCs / Endpoints | Security & Auth |
| :--- | :--- | :--- | :--- | :--- |
| **Gateway** | `:8000` | HTTP/1.1 REST | `POST /v1/orders`<br/>`GET /v1/orders/:id`<br/>`GET /v1/customers/:id/orders` | Public Ingress; verifies user JWT |
| **Orders** | `:50051` | gRPC (HTTP/2) | `CreateOrder` (Unary)<br/>`GetOrder` (Unary)<br/>`WatchOrders` (Server Stream) | mTLS (`orders.crt`) + Bearer JWT metadata |
| **Inventory** | `:50052` | gRPC (HTTP/2) | `CheckStock` (Unary)<br/>`BulkRestock` (Client Stream) | mTLS (`inventory.crt`) + Bearer JWT metadata |

---

## 2. Advanced Streaming Flow Mechanics

#### Client Streaming: `BulkRestock()`

```mermaid
sequenceDiagram
    autonumber
    participant Warehouse as Warehouse CLI
    participant Inventory as Inventory (:50052)

    Warehouse->>Inventory: RestockItem("LAPTOP-X1", 50)
    Warehouse->>Inventory: RestockItem("MOUSE-A2", 200)
    Warehouse->>Inventory: Half-Close Stream
    Inventory-->>Warehouse: Summary(processed: 250, skus: 2)
```

#### Server Streaming: `WatchOrders()`

```mermaid
sequenceDiagram
    autonumber
    participant Client as Web Frontend
    participant Orders as Orders (:50051)

    Client->>Orders: WatchOrders("CUST-100", limit: 2)
    Orders-->>Client: Frame 1: Order(ORD-01, CONFIRMED)
    Orders-->>Client: Frame 2: Order(ORD-02, REJECTED)
    Orders-->>Client: Close Stream (grpc-status=0)
```

---

## 3. Production War Story: The Cascading Timeout Blackout

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (100% Platform Collapse via Thread-Pool Exhaustion & Liveness Probe Loops) |
| **Detection / Resolution Time** | Detected in 2 minutes via `504` ingress alerts / Mitigated in 25 minutes |
| **Impact** | Complete outage across all API Gateway routes due to unbounded downstream gRPC calls |

```mermaid
sequenceDiagram
    autonumber
    participant GW as Traffic / Gateway (64 threads)
    participant Orders as Orders Service
    participant Inv as Inventory + MySQL

    GW->>Orders: CreateOrder() [NO DEADLINE]
    Orders->>Inv: CheckStock() [NO DEADLINE]
    Inv->>Inv: Heavy Table Scan (Locks DB 12s)
    Note over GW,Orders: All 64 Gateway threads block!<br/>Health checks starve & K8s restarts pods!
    GW-->>GW: 504 Gateway Timeout on 100% of routes!
```

### Incident Post-Mortem

- **Root Cause**: The engineering team connected microservices using default gRPC client stubs without configuring per-call deadlines or context timeouts (`timeout=None`). When a database lock delayed the inventory service, upstream calls blocked indefinitely.
- **The Cascade**: The API Gateway exhausted its entire thread pool within 4 seconds. Inbound health check requests (`/healthz`) queued behind blocked checkout threads, causing Kubernetes liveness probes to fail and rebooting the ingress pods in a death spiral.
- **The Architecture Fix**:
  1. Enforced strict cascading deadlines: Gateway sets `timeout=2.0s`; Orders service reduces downstream inventory deadline to `timeout=1.5s`.
  2. Implemented deadline propagation: handlers check `context.is_active()` (or cancellation tokens) before executing expensive computations.
  3. Separated health check servers onto distinct execution threads immune to worker pool exhaustion.

---

## 4. Multi-Language Implementation: The Core Microservices

Below is the complete implementation demonstrating:
1. Versioned Protocol Buffer Schemas.
2. The Inventory Microservice (supporting Unary `CheckStock` and Client-Streaming `BulkRestock`).
3. The Orders Microservice with deadline propagation and downstream client pooling.
4. Fail-closed Auth and Observability Interceptors.

### 4.1 Shared Protocol Buffer Contract (`proto/shop/v1/shop.proto`)

```protobuf
// proto/shop/v1/shop.proto
syntax = "proto3";
package shop.v1;

import "google/protobuf/timestamp.proto";

enum OrderStatus {
  ORDER_STATUS_UNSPECIFIED = 0;
  ORDER_STATUS_PENDING     = 1;
  ORDER_STATUS_CONFIRMED   = 2;
  ORDER_STATUS_REJECTED    = 3;
}

message LineItem {
  string sku = 1;
  int32  quantity = 2;
}

message Order {
  reserved 4;
  reserved "total_cents";

  string id = 1;
  string customer_id = 2;
  repeated LineItem items = 3;
  OrderStatus status = 5;
  google.protobuf.Timestamp created_at = 6;
  double total = 7;
  optional string rejection_reason = 8;
}

service InventoryService {
  rpc CheckStock(CheckStockRequest) returns (CheckStockResponse);
  rpc BulkRestock(stream RestockItem) returns (BulkRestockSummary);
}

message CheckStockRequest  { repeated LineItem items = 1; }
message StockResult        { string sku = 1; int32 available = 2; bool sufficient = 3; double unit_price = 4; }
message CheckStockResponse { repeated StockResult results = 1; bool all_available = 2; }
message RestockItem        { string sku = 1; int32 quantity = 2; }
message BulkRestockSummary { int32 items_processed = 1; int32 skus_updated = 2; }

service OrderService {
  rpc CreateOrder(CreateOrderRequest) returns (CreateOrderResponse);
  rpc WatchOrders(WatchOrdersRequest) returns (stream Order);
}

message CreateOrderRequest  { string customer_id = 1; repeated LineItem items = 2; }
message CreateOrderResponse { Order order = 1; }
message WatchOrdersRequest  { string customer_id = 1; int32 limit = 2; }
```

### 4.2 Multi-Language `OrderService` Implementation

````carousel
```go
// orders_service.go (Go Implementation)
package main

import (
	"context"
	"fmt"
	"sync"
	"time"

	pb "github.com/backendroadmap/gen/shop/v1"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/types/known/timestamppb"
)

type OrdersServer struct {
	pb.UnimplementedOrderServiceServer
	inventoryClient pb.InventoryServiceClient
	mu              sync.RWMutex
	orders          map[string]*pb.Order
}

func (s *OrdersServer) CreateOrder(ctx context.Context, req *pb.CreateOrderRequest) (*pb.CreateOrderResponse, error) {
	if len(req.Items) == 0 {
		return nil, status.Error(codes.InvalidArgument, "items cannot be empty")
	}

	// 1. Propagate caller token & enforce cascading downstream deadline (1.5s < 2.0s gateway budget)
	md, _ := metadata.FromIncomingContext(ctx)
	downstreamCtx, cancel := context.WithTimeout(metadata.NewOutgoingContext(ctx, md), 1500*time.Millisecond)
	defer cancel()

	// 2. Call Downstream Inventory Service
	invResp, err := s.inventoryClient.CheckStock(downstreamCtx, &pb.CheckStockRequest{Items: req.Items})
	if err != nil {
		if status.Code(err) == codes.DeadlineExceeded {
			return nil, status.Error(codes.Unavailable, "inventory service timed out")
		}
		return nil, status.Errorf(codes.Unavailable, "inventory service failure: %v", err)
	}

	order := &pb.Order{
		Id:         fmt.Sprintf("ORD-%d", time.Now().UnixNano()),
		CustomerId: req.CustomerId,
		Items:      req.Items,
		CreatedAt:  timestamppb.Now(),
	}

	if invResp.AllAvailable {
		order.Status = pb.OrderStatus_ORDER_STATUS_CONFIRMED
		var total float64
		for i, r := range invResp.Results {
			qty := float64(req.Items[i].Quantity)
			total += r.UnitPrice * qty
		}
		order.Total = total
	} else {
		order.Status = pb.OrderStatus_ORDER_STATUS_REJECTED
		reason := "insufficient inventory for selected items"
		order.RejectionReason = &reason
	}

	s.mu.Lock()
	s.orders[order.Id] = order
	s.mu.Unlock()

	return &pb.CreateOrderResponse{Order: order}, nil
}

func (s *OrdersServer) WatchOrders(req *pb.WatchOrdersRequest, stream pb.OrderService_WatchOrdersServer) error {
	s.mu.RLock()
	var matching []*pb.Order
	for _, o := range s.orders {
		if o.CustomerId == req.CustomerId {
			matching = append(matching, o)
		}
	}
	s.mu.RUnlock()

	limit := int(req.Limit)
	if limit == 0 || limit > len(matching) {
		limit = len(matching)
	}

	for i := 0; i < limit; i++ {
		if stream.Context().Err() != nil {
			return stream.Context().Err()
		}
		if err := stream.Send(matching[i]); err != nil {
			return err
		}
	}
	return nil
}
```
<!-- slide -->
```typescript
// ordersService.ts (Node.js / TypeScript @grpc/grpc-js Implementation)
import * as grpc from '@grpc/grpc-js';
import { randomUUID } from 'node:crypto';

interface LineItem { sku: string; quantity: number }
interface CreateOrderReq { customerId: string; items: LineItem[] }
interface WatchOrdersReq { customerId: string; limit: number }

export class OrdersServiceHandler {
  private orders = new Map<string, any>();

  constructor(private inventoryClient: any) {}

  createOrder = (
    call: grpc.ServerUnaryCall<CreateOrderReq, any>,
    callback: grpc.sendUnaryData<any>
  ): void => {
    const req = call.request;
    if (!req.items || req.items.length === 0) {
      callback({ code: grpc.status.INVALID_ARGUMENT, message: 'items cannot be empty' });
      return;
    }

    // 1. Propagate caller authorization metadata and enforce 1.5s cascading deadline
    const outMeta = new grpc.Metadata();
    const authValues = call.metadata.get('authorization');
    if (authValues.length > 0) {
      outMeta.set('authorization', authValues[0]);
    }
    const deadline = new Date(Date.now() + 1500);

    // 2. Call Downstream Inventory Service
    this.inventoryClient.checkStock(
      { items: req.items },
      outMeta,
      { deadline },
      (err: grpc.ServiceError | null, stock: any) => {
        if (err) {
          const message = err.code === grpc.status.DEADLINE_EXCEEDED
            ? 'downstream inventory timed out'
            : `inventory error: ${err.message}`;
          callback({ code: grpc.status.UNAVAILABLE, message });
          return;
        }

        const order: any = {
          id: `ORD-${randomUUID().slice(0, 8)}`,
          customerId: req.customerId,
          items: req.items,
          status: stock.allAvailable ? 'ORDER_STATUS_CONFIRMED' : 'ORDER_STATUS_REJECTED',
          total: stock.allAvailable
            ? stock.results.reduce((acc: number, r: any, i: number) => acc + r.unitPrice * req.items[i].quantity, 0)
            : 0,
          rejectionReason: stock.allAvailable ? undefined : 'insufficient inventory',
        };

        this.orders.set(order.id, order);
        callback(null, { order });
      }
    );
  };

  watchOrders = (call: grpc.ServerWritableStream<WatchOrdersReq, any>): void => {
    const { customerId, limit } = call.request;
    const matching = [...this.orders.values()].filter((o) => o.customerId === customerId);
    const maxItems = limit > 0 ? Math.min(limit, matching.length) : matching.length;

    for (let i = 0; i < maxItems; i++) {
      if (call.cancelled) {
        return; // Prevent zombie reads if client disconnected mid-stream
      }
      call.write(matching[i]);
    }
    call.end();
  };
}
```
<!-- slide -->
```python
# orders_service.py (Python Implementation)
import uuid
import threading
import datetime as dt
import grpc
from google.protobuf.timestamp_pb2 import Timestamp
from gen.shop.v1 import common_pb2, orders_pb2, orders_pb2_grpc, inventory_pb2, inventory_pb2_grpc


class OrderService(orders_pb2_grpc.OrderServiceServicer):
    def __init__(self, inventory_channel):
        self._inv = inventory_pb2_grpc.InventoryServiceStub(inventory_channel)
        self._orders = {}
        self._lock = threading.Lock()

    def CreateOrder(self, request, context):
        if not request.items:
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "items must not be empty")

        # 1. Forward auth token & enforce 1.5s cascading deadline
        token = dict(context.invocation_metadata()).get("authorization", "")
        try:
            stock = self._inv.CheckStock(
                inventory_pb2.CheckStockRequest(items=request.items),
                metadata=[("authorization", token)],
                timeout=1.5,
            )
        except grpc.RpcError as e:
            if e.code() == grpc.StatusCode.DEADLINE_EXCEEDED:
                context.abort(grpc.StatusCode.UNAVAILABLE, "downstream inventory timed out")
            context.abort(grpc.StatusCode.UNAVAILABLE, f"inventory error: {e.details()}")

        ts = Timestamp()
        ts.FromDatetime(dt.datetime.now(dt.timezone.utc))

        order = common_pb2.Order(
            id=f"ORD-{uuid.uuid4().hex[:8]}",
            customer_id=request.customer_id,
            items=list(request.items),
            created_at=ts,
        )

        if stock.all_available:
            order.status = common_pb2.ORDER_STATUS_CONFIRMED
            order.total = sum(r.unit_price * i.quantity for r, i in zip(stock.results, request.items))
        else:
            order.status = common_pb2.ORDER_STATUS_REJECTED
            order.rejection_reason = "Out of stock for one or more requested items"

        with self._lock:
            self._orders[order.id] = order

        return orders_pb2.CreateOrderResponse(order=order)

    def WatchOrders(self, request, context):
        with self._lock:
            matching = [o for o in self._orders.values() if o.customer_id == request.customer_id]

        limit = request.limit or len(matching)
        for order in matching[:limit]:
            if not context.is_active():
                return
            yield order
```
<!-- slide -->
```csharp
// OrdersService.cs (C# / Grpc.AspNetCore Implementation)
using System.Collections.Concurrent;
using Google.Protobuf.WellKnownTypes;
using Grpc.Core;
using Shop.V1;

public sealed class OrdersServiceImpl(InventoryService.InventoryServiceClient inventoryClient)
    : OrderService.OrderServiceBase
{
    private readonly ConcurrentDictionary<string, Order> _orders = new();

    public override async Task<CreateOrderResponse> CreateOrder(
        CreateOrderRequest request, ServerCallContext context)
    {
        if (request.Items.Count == 0)
        {
            throw new RpcException(new Status(StatusCode.InvalidArgument, "items cannot be empty"));
        }

        // 1. Propagate authorization metadata & enforce 1.5s cascading downstream deadline
        var headers = new Metadata();
        var auth = context.RequestHeaders.GetValue("authorization");
        if (!string.IsNullOrEmpty(auth))
        {
            headers.Add("authorization", auth);
        }

        CheckStockResponse invResp;
        try
        {
            invResp = await inventoryClient.CheckStockAsync(
                new CheckStockRequest { Items = { request.Items } },
                headers: headers,
                deadline: DateTime.UtcNow.AddMilliseconds(1500),
                cancellationToken: context.CancellationToken);
        }
        catch (RpcException ex) when (ex.StatusCode == StatusCode.DeadlineExceeded)
        {
            throw new RpcException(new Status(StatusCode.Unavailable, "downstream inventory timed out"));
        }

        var order = new Order
        {
            Id = $"ORD-{Guid.NewGuid():N}"[..12],
            CustomerId = request.CustomerId,
            CreatedAt = Timestamp.FromDateTime(DateTime.UtcNow),
            Status = invResp.AllAvailable
                ? OrderStatus.Confirmed
                : OrderStatus.Rejected,
        };
        order.Items.AddRange(request.Items);

        if (invResp.AllAvailable)
        {
            order.Total = invResp.Results
                .Zip(request.Items, (r, item) => r.UnitPrice * item.Quantity)
                .Sum();
        }
        else
        {
            order.RejectionReason = "Out of stock for one or more requested items";
        }

        _orders[order.Id] = order;
        return new CreateOrderResponse { Order = order };
    }

    public override async Task WatchOrders(
        WatchOrdersRequest request, IServerStreamWriter<Order> responseStream, ServerCallContext context)
    {
        var matching = _orders.Values
            .Where(o => o.CustomerId == request.CustomerId)
            .Take(request.Limit > 0 ? request.Limit : int.MaxValue);

        foreach (var order in matching)
        {
            if (context.CancellationToken.IsCancellationRequested)
            {
                break;
            }
            await responseStream.WriteAsync(order);
        }
    }
}
```
````

---

## 5. Practical Hands-On Verification CLI

Execute the full verification workflow across all three services:

### Step 1: Generate PKI Certificates with SAN Names

```bash
mkdir -p certs && cd certs
openssl req -x509 -newkey rsa:2048 -nodes -days 365 -keyout ca.key -out ca.crt -subj "/CN=shop-ca"

for name in inventory orders gateway; do
  openssl req -newkey rsa:2048 -nodes -keyout "$name.key" -out "$name.csr" -subj "/CN=$name"
  openssl x509 -req -in "$name.csr" -CA ca.crt -CAkey ca.key -CAcreateserial \
    -out "$name.crt" -days 365 -extfile <(printf "subjectAltName=DNS:localhost,DNS:%s,IP:127.0.0.1" "$name")
  rm "$name.csr"
done
cd ..
```

### Step 2: Mint Development JWT Token

```bash
TOKEN=$(python -c "
import jwt, datetime as dt
print(jwt.encode({'sub': 'usr_42', 'exp': dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=1)}, 'dev-secret-key-must-be-32-chars-long', algorithm='HS256'))
")
echo "Generated Token: $TOKEN"
```

### Step 3: Verify Health Probe Bypass (Without Token)

Confirm standard health check works without credentials:

```bash
grpcurl -plaintext localhost:50051 grpc.health.v1.Health/Check
```

**Expected Output:**
```json
{
  "status": "SERVING"
}
```

### Step 4: Dispatch Order via REST Ingress Gateway

```bash
curl.exe -i -X POST http://localhost:8000/v1/orders \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "customer_id": "CUST-100",
    "items": [{"sku": "SKU-1", "quantity": 2}]
  }'
```

**Expected Output:**
```http
HTTP/1.1 201 Created
Content-Type: application/json

{
  "id": "ORD-93af7c12",
  "customer_id": "CUST-100",
  "status": "ORDER_STATUS_CONFIRMED",
  "total": 19.98,
  "items": [
    {"sku": "SKU-1", "quantity": 2}
  ]
}
```

### Step 5: Test Client Streaming via Warehouse Restock

```bash
grpcurl -plaintext -H "authorization: Bearer $TOKEN" \
  -d '{"sku": "SKU-3", "quantity": 100} {"sku": "SKU-3", "quantity": 50}' \
  localhost:50052 shop.v1.InventoryService/BulkRestock
```

**Expected Output:**
```json
{
  "itemsProcessed": 2,
  "skusUpdated": 1
}
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why must downstream RPC deadlines be shorter than upstream ingress deadlines?</strong></summary>

**Cascading Cancellation Mechanics:**
If the API Gateway enforces a 2.0-second HTTP timeout on incoming client requests, any downstream gRPC call made by the Orders service to the Inventory service must have a strictly shorter deadline (e.g., 1.5 seconds). If downstream calls have equal or longer deadlines, the Gateway will abort and return a 504 Gateway Timeout while the Orders and Inventory services continue burning CPU, memory, and database connections processing work that the client has already abandoned.

</details>

<details>
<summary><strong>Checkpoint 2: Why must `context.is_active()` be checked during server-streaming RPC iterations?</strong></summary>

**Resource Leak Prevention:**
In server streaming RPCs (`WatchOrders`), a client may disconnect, navigate away from the browser, or encounter a network disruption mid-stream. If the server loop does not inspect `context.is_active()`, the server thread or goroutine will continue fetching database records and emitting messages into a dead TCP socket, generating zombie threads and uncollected garbage until the process runs out of memory.

</details>

<details>
<summary><strong>Checkpoint 3: How does mutual TLS with SAN validation protect against microservice impersonation?</strong></summary>

**Cryptographic Identity Isolation:**
In an internal service mesh, IP addresses can be spoofed or reused across dynamic container lifecycles. With mTLS, every service presents an X.509 certificate signed by the internal cluster Certificate Authority. The receiving server validates the digital signature against the CA certificate and matches the `subjectAltName` (e.g., `DNS:orders`) against its authorized caller policy. Even if an attacker compromises a pod in the cluster, they cannot impersonate the Orders service without possessing its private key.

</details>

---

> [!cheatsheet] Production gRPC Microservice System — Master Cheat Sheet
> ### 1. End-to-End Architecture & Budgets
> - **Ingress:** Gateway (`:8000` REST) -> Orders (`:50051` gRPC) -> Inventory (`:50052` gRPC).
> - **Deadlines:** Gateway `2.0s` -> Orders-to-Inventory `1.5s` (strictly decreasing per hop).
> - **Modalities:** `CreateOrder` / `CheckStock` (Unary), `BulkRestock` (Client Stream), `WatchOrders` (Server Stream).
>
> ### 2. Production Readiness Checklist
> - [ ] Reserve retired `.proto` field numbers and names (`reserved 4; reserved "total_cents";`) and set enum `0` to `*_UNSPECIFIED`
> - [ ] Propagate `authorization` metadata and enforce strictly shorter downstream deadlines on every hop
> - [ ] Check `context.is_active()` / `call.cancelled` / `CancellationToken` inside all streaming loops
> - [ ] Validate mTLS SANs (`DNS:orders`, `DNS:inventory`) and exempt `grpc.health.v1.Health` from JWT auth
> - [ ] Isolate health probe execution from saturated business worker pools

---

## Interview questions

> [!interview]
> **How do cascading deadlines prevent a single slow downstream database from taking down an entire microservice mesh?**  
> Each upstream hop sets a strictly shorter deadline on downstream RPCs (e.g., Gateway `2.0s`, Orders->Inventory `1.5s`). When Inventory stalls, `Orders` receives `DEADLINE_EXCEEDED` before the Gateway times out, frees its worker thread immediately, and prevents thread-pool exhaustion and liveness-probe crash loops.

> [!interview]
> **In a multi-service gRPC mesh, why use both mTLS and forwarded JWT metadata?**  
> mTLS authenticates **service-to-service identity** at the transport layer (verifying X.509 SANs like `DNS:orders` so rogue pods can't impersonate services), while forwarded `authorization` JWT metadata carries **end-user identity and claims** across hops.

> [!interview]
> **Why should `grpc.health.v1.Health/Check` bypass the JWT auth interceptor and avoid sharing the main worker pool?**  
> Kubernetes kubelets call health probes without user JWTs; requiring auth would cause every pod to fail readiness/liveness checks. Isolating health checks from saturated business worker pools also prevents transient load spikes from triggering unnecessary pod restarts.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Production gRPC Microservice System Quiz](/practice/quiz/backend-grpc-project-microservice-system/).

<details>
<summary><strong>1. If the API Gateway has a 2.0s request timeout, what deadline should Orders set when calling Inventory?</strong></summary>

Strictly less than 2.0s (e.g., 1.5s) so Orders can handle `DEADLINE_EXCEEDED` and return cleanly before the Gateway gives up.
</details>

<details>
<summary><strong>2. Which gRPC streaming pattern does `InventoryService/BulkRestock` use?</strong></summary>

Client streaming (`rpc BulkRestock(stream RestockItem) returns (BulkRestockSummary)`), where the warehouse CLI streams items and half-closes to receive one summary.
</details>

<details>
<summary><strong>3. What happens if `WatchOrders` omits `context.is_active()` / `call.cancelled` checks?</strong></summary>

When a client disconnects mid-stream, the server keeps fetching records and writing to a dead stream, leaking threads/goroutines and memory.
</details>

<details>
<summary><strong>4. Why must internal mTLS certificates include `subjectAltName` (SAN) entries like `DNS:orders`?</strong></summary>

Modern TLS libraries validate hostnames against SANs (not `CN`), and SANs cryptographically bind pod identity rather than ephemeral container IPs.
</details>

<details>
<summary><strong>5. Why does `Order` in `shop.proto` include `reserved 4; reserved "total_cents";`?</strong></summary>

To prevent future engineers from reusing field number `4` or field name `"total_cents"` after retiring that field, avoiding wire and JSON collisions.
</details>

<details>
<summary><strong>6. Which gRPC status code should `Orders` return if `Inventory` is unreachable or times out?</strong></summary>

`UNAVAILABLE` (mapped from downstream `DEADLINE_EXCEEDED` or transport failure), signaling to callers that the dependency is temporarily degraded.
</details>
