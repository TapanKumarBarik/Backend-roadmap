# Module 03: Observability and Testing

<!-- hero: hld -->
**Track 16: gRPC Deep Dive · Lesson 4 of 7** · Prerequisites: [00-protobuf-schema-design-and-evolution](../00-protobuf-schema-design-and-evolution/README.md), [01-security-tls-mtls-and-auth](../01-security-tls-mtls-and-auth/README.md), [02-production-serving-health-lb-and-keepalive](../02-production-serving-health-lb-and-keepalive/README.md), [Observability & Telemetry](../../08-observability-and-operational-readiness/README.md)

> [!sixty]
> 1. **Key metrics, logs, and traces by `handler_call_details.method`.** gRPC has no REST URL paths; every RPC is identified by `/package.Service/Method` and its status `code` (`OK`, `NOT_FOUND`, `DEADLINE_EXCEEDED`).
> 2. **Always record Prometheus metrics in a `finally` block using dynamic `context.code()`.** Recording `code="OK"` after `handler()` returns skips metrics whenever `context.abort()` raises, creating "false-green" dashboards during outages.
> 3. **Wrap streaming generators to measure true duration.** A `unary_stream` or `stream_stream` handler returns a generator object in ~0.1 ms; you must wrap the generator and record latency/status in its `finally` block.
> 4. **Never attach high-cardinality labels (`order_id`, `user_id`) to Prometheus metrics.** Restrict labels to `method` and `code` to prevent time-series cardinality explosions and OOM crashes.
> 5. **Test against a real in-process server on `localhost:0`—never mock `servicer.MyMethod()`.** Direct method calls bypass protobuf serialization, interceptors, deadlines, and status trailers; ephemeral `localhost:0` ports also enable parallel `pytest -n 4` runs.

> [!TIP]
> **The Golden Rule of gRPC Observability & Testing:**
> Because gRPC lacks URL paths, `handler_call_details.method` is your primary grouping key for logs, metrics, and traces. Never test gRPC by calling servicer classes directly with mocked contexts—always execute tests against a real in-process gRPC server bound to ephemeral port `localhost:0`. Always wrap streaming handlers by consuming the generator in a `finally` block, and record status codes dynamically to prevent silent dashboard blind spots.

## Roadmap

When a gRPC service degrades in production, standard HTTP access logs won't tell you which RPC failed or why—and unit tests that mock `servicer.MyMethod()` won't catch broken interceptors, deadlines, or serialization bugs.

After this lecture you will be able to:
- Instrument all four gRPC RPC modalities (`unary_unary`, `unary_stream`, `stream_unary`, `stream_stream`) with the Golden Four Prometheus metrics without false-green blind spots.
- Propagate W3C Trace Context (`traceparent`) across gRPC metadata hops to preserve end-to-end distributed traces.
- Prevent Prometheus memory explosions by bounding metric labels strictly to `method` and `code`.
- Write high-fidelity, parallelizable (`pytest -n 4`) integration tests against real in-process gRPC servers bound to `localhost:0`.

> [!key]
> Instrument every gRPC modality inside `try ... finally` blocks (including wrapped streaming generators), propagate `traceparent` metadata across hops, and test against real ephemeral `localhost:0` servers.

```mermaid
sequenceDiagram
    participant Client as Frontend Gateway
    participant OTel as OTel Interceptor + Prom
    participant Handler as OrderService.GetOrder()

    Client->>OTel: GetOrder() [traceparent] -> Inc(started)
    OTel->>Handler: Invoke continuation()
    alt Success
        Handler-->>OTel: *pb.Order -> Inc(OK) + Observe(sec)
    else Not Found
        Handler-->>OTel: Abort(NOT_FOUND) -> Inc(NOT_FOUND)
    end
    OTel-->>Client: HTTP/2 Frame + Trailers
```

---

## 1. Interceptor Architecture: The Four RPC Modalities

In REST, every request is a single request/response cycle. In gRPC, a call can take four distinct forms. A naive interceptor that only wraps `unary_unary` will **silently fail to record metrics, logs, or traces for all streaming RPCs**.

```mermaid
flowchart TD
    Type["RPC Handler Modality"]
    Type -->|Unary Out| UGroup["unary_unary / stream_unary<br/>(GetOrder / UploadTelemetry)"]
    Type -->|Stream Out| SGroup["unary_stream / stream_stream<br/>(MUST wrap generator!)"]
    UGroup --> WrapExec["Rebuild Handler & Run in try/finally<br/>Record Metrics with context.code()"]
    SGroup --> WrapExec
```

### The Standard Golden Four Prometheus Metrics

| Metric Identifier | Metric Type | Label Dimensions | Semantic Intent |
| :--- | :--- | :--- | :--- |
| `grpc_server_started_total` | Counter | `method` | Total number of RPC streams initiated |
| `grpc_server_handled_total` | Counter | `method`, `code` | Total RPCs finalized, partitioned by canonical gRPC status code |
| `grpc_server_handling_seconds` | Histogram | `method` | RPC execution duration from invocation to trailer emission |
| `grpc_server_msg_sent_total` | Counter | `method` | Total discrete protobuf messages yielded across streaming responses |

> [!CAUTION]
> **Cardinality Explosion Trap**: Never attach high-cardinality values such as `order_id`, `user_id`, or `ip_address` as Prometheus metric labels. Label exclusively by `method` and `code`. Unbounded metric labels will overwhelm Prometheus memory, causing scrape timeouts and monitoring blackouts.

---

## 2. Distributed Context Propagation (W3C Trace Context)

gRPC metadata is the native carrier for distributed tracing context. If a service receives an incoming RPC and dispatches a downstream call without forwarding the incoming metadata, the distributed trace graph is severed.

```mermaid
sequenceDiagram
    autonumber
    participant Gateway as API Gateway
    participant OrderSvc as Order Service
    participant PaymentSvc as Payment Service

    Gateway->>Gateway: Generate TraceID (4bf9...)
    Gateway->>OrderSvc: CreateOrder() [traceparent: ...-01]
    Note over OrderSvc: Extract traceparent & start Span
    OrderSvc->>PaymentSvc: Charge() [traceparent: ...-02]
    Note over PaymentSvc: Child Span linked to TraceID!
```

> [!model]
> Think of a gRPC observability interceptor like a **flight data recorder (black box) bolted to the aircraft hull**: it wraps both short hops (unary) and multi-leg flights (streaming generators) inside a `try ... finally` casing so even if the flight aborts mid-air (`context.abort()`), the black box still logs the exact failure code and duration. Testing a servicer method directly with a mock context is like testing an airplane engine on a table without wings or fuel lines.

> [!pitfall]
> **Recording metrics only after `continuation()` returns, or testing servicers directly with mocked contexts.** When `context.abort()` fires, post-return metric code is skipped—producing a 0% error rate during a 100% outage—and direct unit calls skip protobuf marshalling, deadlines, metadata propagation, and interceptor chains.

---

## 3. Production War Story: The False-Green Dashboard Disaster

```mermaid
sequenceDiagram
    autonumber
    participant Client as Web / PagerDuty Alert
    participant Interceptor as Flawed Interceptor
    participant Handler as Handler / Postgres DB

    Client->>Interceptor: CreateOrder()
    Interceptor->>Handler: Forward Request
    Handler-->>Interceptor: DB Pool Exhausted -> abort(RESOURCE_EXHAUSTED)
    Note over Interceptor: No try/finally! inc(code="OK")<br/>is skipped on exception!
    Client->>Client: Error Rate = 0.00% (Green Dashboard!)
    Note over Client: Silent 100% checkout blackout!
```

### Incident Post-Mortem

- **Root Cause**: The engineering team wrote a custom metrics interceptor where `RPC_HANDLED.labels(method=method, code="OK").inc()` was executed after the handler returned. When the database pool failed, `context.abort()` raised an exception internally, bypassing the metric increment entirely.
- **The Failure Mode**: The error-rate Prometheus calculation evaluated a numerator of zero. The dashboard reported a 100% success rate during a total checkout blackout lasting 45 minutes.
- **Remediation**:
  1. Refactored the interceptor to place all metrics recording inside a mandatory `finally` block.
  2. Dynamically extracted `context.code()` (or mapped unhandled exceptions to `codes.Unknown`), ensuring failures are always explicitly incremented with their actual error enum.

---

## 4. Multi-Language Implementation: Observability Interceptor & Ephemeral Test Suite

Below is the complete implementation demonstrating:
1. Production metric and tracing interceptor handling unary and streaming RPCs.
2. In-process test harness using ephemeral port `localhost:0`.
3. Strict assertions verifying canonical gRPC status codes and error details.

````carousel
```go
// server_test.go (Go Implementation)
package main

import (
	"context"
	"net"
	"testing"
	"time"

	pb "github.com/backendroadmap/gen/shop/v1"
	"github.com/stretchr/testify/assert"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"
)

type MockOrderServer struct {
	pb.UnimplementedOrderServiceServer
}

func (s *MockOrderServer) GetOrder(ctx context.Context, req *pb.GetOrderRequest) (*pb.Order, error) {
	if req.Id == "missing-id" {
		return nil, status.Errorf(codes.NotFound, "order %s not found", req.Id)
	}
	return &pb.Order{Id: req.Id, Quantity: 5}, nil
}

// In-process test harness using dynamic OS port assignment
func startTestServer(t *testing.T) (*grpc.ClientConn, func()) {
	lis, err := net.Listen("tcp", "localhost:0") // 0 = OS picks free port
	assert.NoError(t, err)

	server := grpc.NewServer()
	pb.RegisterOrderServiceServer(server, &MockOrderServer{})

	go func() {
		_ = server.Serve(lis)
	}()

	conn, err := grpc.Dial(lis.Addr().String(), grpc.WithTransportCredentials(insecure.NewCredentials()))
	assert.NoError(t, err)

	cleanup := func() {
		conn.Close()
		server.GracefulStop()
		lis.Close()
	}

	return conn, cleanup
}

func TestGetOrder_ContractValidation(t *testing.T) {
	conn, cleanup := startTestServer(t)
	defer cleanup()

	client := pb.NewOrderServiceClient(conn)

	// Test Case 1: Happy Path
	resp, err := client.GetOrder(context.Background(), &pb.GetOrderRequest{Id: "ORD-99"})
	assert.NoError(t, err)
	assert.Equal(t, "ORD-99", resp.Id)
	assert.Equal(t, int32(5), resp.Quantity)

	// Test Case 2: Strict Status Code Contract on Failure
	_, err = client.GetOrder(context.Background(), &pb.GetOrderRequest{Id: "missing-id"})
	assert.Error(t, err)
	st, ok := status.FromError(err)
	assert.True(t, ok)
	assert.Equal(t, codes.NotFound, st.Code())
	assert.Contains(t, st.Message(), "order missing-id not found")
}
```
<!-- slide -->
```typescript
// server.test.ts (Node.js / TypeScript Implementation)
import * as grpc from '@grpc/grpc-js';
import { OrderServiceClient } from './gen/shop/v1/order_grpc_pb';
import { GetOrderRequest, Order } from './gen/shop/v1/order_pb';

describe('gRPC OrderService In-Process Integration Tests', () => {
  let server: grpc.Server;
  let client: OrderServiceClient;
  let boundPort: number;

  beforeAll((done) => {
    server = new grpc.Server();
    server.addService(
      {
        getOrder: (call: any, callback: any) => {
          if (call.request.getId() === 'missing-id') {
            return callback({
              code: grpc.status.NOT_FOUND,
              details: 'Order not found',
            });
          }
          const order = new Order();
          order.setId(call.request.getId());
          order.setQuantity(5);
          callback(null, order);
        },
      },
      {}
    );

    // Ephemeral port binding (port 0)
    server.bindAsync('localhost:0', grpc.ServerCredentials.createInsecure(), (err, port) => {
      if (err) return done(err);
      boundPort = port;
      server.start();
      client = new OrderServiceClient(`localhost:${boundPort}`, grpc.credentials.createInsecure());
      done();
    });
  });

  afterAll((done) => {
    client.close();
    server.tryShutdown(done);
  });

  test('Validates Happy Path Contract', (done) => {
    const req = new GetOrderRequest();
    req.setId('ORD-101');
    client.getOrder(req, (err, resp) => {
      expect(err).toBeNull();
      expect(resp?.getId()).toBe('ORD-101');
      expect(resp?.getQuantity()).toBe(5);
      done();
    });
  });

  test('Asserts Canonical NOT_FOUND Status Code Contract', (done) => {
    const req = new GetOrderRequest();
    req.setId('missing-id');
    client.getOrder(req, (err, resp) => {
      expect(err).not.toBeNull();
      expect(err?.code).toBe(grpc.status.NOT_FOUND);
      expect(err?.details).toContain('Order not found');
      done();
    });
  });
});
```
<!-- slide -->
```python
# test_order_service.py (Python Implementation)
from concurrent import futures
import pytest
import grpc
from gen.shop.v1 import order_pb2, order_pb2_grpc

class MockOrderServicer(order_pb2_grpc.OrderServiceServicer):
    def GetOrder(self, request, context):
        if request.id == "missing-id":
            context.abort(grpc.StatusCode.NOT_FOUND, f"Order {request.id} not found")
        return order_pb2.Order(id=request.id, quantity=5)

@pytest.fixture(scope="module")
def grpc_channel():
    # 1. Ephemeral Port localhost:0 prevents port collisions in parallel CI
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=4))
    order_pb2_grpc.add_OrderServiceServicer_to_server(MockOrderServicer(), server)
    port = server.add_insecure_port("localhost:0")
    server.start()

    with grpc.insecure_channel(f"localhost:{port}") as channel:
        yield channel

    server.stop(grace=None)

def test_get_order_happy_path(grpc_channel):
    stub = order_pb2_grpc.OrderServiceStub(grpc_channel)
    resp = stub.GetOrder(order_pb2.GetOrderRequest(id="ORD-101"))
    assert resp.id == "ORD-101"
    assert resp.quantity == 5

def test_get_order_not_found_contract(grpc_channel):
    stub = order_pb2_grpc.OrderServiceStub(grpc_channel)
    with pytest.raises(grpc.RpcError) as exc_info:
        stub.GetOrder(order_pb2.GetOrderRequest(id="missing-id"))
    
    # Assert canonical contract details
    assert exc_info.value.code() == grpc.StatusCode.NOT_FOUND
    assert "Order missing-id not found" in exc_info.value.details()

def test_get_order_deadline_exceeded(grpc_channel):
    stub = order_pb2_grpc.OrderServiceStub(grpc_channel)
    with pytest.raises(grpc.RpcError) as exc_info:
        # Pass impossibly short timeout
        stub.GetOrder(order_pb2.GetOrderRequest(id="ORD-101"), timeout=0.000001)
    assert exc_info.value.code() == grpc.StatusCode.DEADLINE_EXCEEDED
```
````

---

## 5. Practical Hands-On Verification CLI

### Step 1: Scrape gRPC Prometheus Metrics Endpoint

Validate that `code` status labels differentiate successful calls from failures:

```bash
curl.exe -s http://localhost:9090/metrics | Select-String "grpc_server_handled_total"
```

```text
grpc_server_handled_total{code="OK",method="/shop.v1.OrderService/GetOrder"} 1420
grpc_server_handled_total{code="NOT_FOUND",method="/shop.v1.OrderService/GetOrder"} 38
grpc_server_handled_total{code="DEADLINE_EXCEEDED",method="/shop.v1.OrderService/GetOrder"} 4
```

### Step 2: Calculate Production Error Rate with PromQL

```promql
sum(rate(grpc_server_handled_total{code!="OK"}[5m]))
  /
sum(rate(grpc_server_handled_total[5m]))
```

### Step 3: Run Parallel Integration Tests via pytest-xdist

Verify that using ephemeral `localhost:0` ports enables frictionless parallel CI execution:

```bash
pytest -n 4 tests/test_order_service.py
```

```text
[gw0] PASSED tests/test_order_service.py::test_get_order_happy_path 
[gw1] PASSED tests/test_order_service.py::test_get_order_not_found_contract 
[gw2] PASSED tests/test_order_service.py::test_get_order_deadline_exceeded 
=== 3 passed in 0.42s ===
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why does timing a server-streaming gRPC handler without consuming its generator yield an incorrect 0ms latency?</strong></summary>

**Execution Mechanics:**
In Python and other generator-based gRPC implementations, executing a streaming handler returns an un-evaluated generator object immediately. If an interceptor measures time from before invoking the handler to when the generator object is returned, it measures only generator initialization latency (~0.1ms). The actual execution, database queries, and network serialization take place as client code iterates over the stream. The interceptor must wrap the generator in an iterator and record the completion timestamp inside its `finally` block.
</details>

<details>
<summary><strong>Checkpoint 2: Why does omitting `request_deserializer` and `response_serializer` break rebuilt interceptor handlers?</strong></summary>

**gRPC Marshalling Pipeline:**
When rebuilding an RPC handler in an interceptor (e.g., calling `grpc.unary_unary_rpc_method_handler`), gRPC requires the protobuf marshaller functions. If these serializer references are omitted, gRPC treats incoming payloads as raw bytes rather than deserializing them into strongly-typed protobuf messages. Handlers receive byte strings instead of generated message objects, causing immediate attribute errors.
</details>

<details>
<summary><strong>Checkpoint 3: Why should unit tests never test gRPC servicers by invoking `servicer.MyMethod(req, mock_context)` directly?</strong></summary>

**Testing Fidelity Blindspot:**
Directly calling class methods bypasses the entire gRPC protocol engine: protobuf serialization/deserialization, interceptor chains, deadline enforcement, HTTP/2 framing, metadata propagation, and status code trailer mapping. Bugs in field tags, auth interceptors, or deadline handling will go completely undetected. Tests must dial an actual in-process gRPC socket using `localhost:0`.
</details>

---

> [!cheatsheet] gRPC Observability & Testing — Master Cheat Sheet
> ### 1. Golden Four Prometheus Metrics
> - `grpc_server_started_total{method}` (Counter)
> - `grpc_server_handled_total{method, code}` (Counter)
> - `grpc_server_handling_seconds{method}` (Histogram)
> - `grpc_server_msg_sent_total{method}` (Counter for streaming responses)
>
> ### 2. Observability & Testing Checklist
> - [ ] Record `grpc_server_handled_total` and latency inside `finally:` using dynamic `context.code()`
> - [ ] Wrap streaming generators (`unary_stream`, `stream_stream`) so metrics fire when iteration ends
> - [ ] Preserve `request_deserializer` and `response_serializer` when rebuilding interceptor handlers
> - [ ] Forward incoming W3C `traceparent` metadata on downstream gRPC calls
> - [ ] Bind test servers to ephemeral `localhost:0` for full-fidelity, parallel CI tests

---

## Interview questions

> [!interview]
> **Your Prometheus dashboard shows 0% errors during a 45-minute gRPC outage where `context.abort(RESOURCE_EXHAUSTED)` was firing on every request. Why?**  
> The metrics interceptor incremented `grpc_server_handled_total` *after* the handler returned normally. Because `context.abort()` raises an internal exception to short-circuit the RPC, the post-handler increment was skipped. Always record handled counts and latency inside a `finally` block using `context.code()`.

> [!interview]
> **Why does timing a `unary_stream` handler before returning show `0.1 ms` latency even when the stream takes 5 seconds?**  
> Calling a Python generator handler returns an un-evaluated generator object immediately. To measure true streaming duration and catch mid-stream aborts, the interceptor must wrap the generator in an iterator whose `try ... finally` block records metrics when the stream finishes or fails.

> [!interview]
> **Why should gRPC tests bind an in-process server to `localhost:0` instead of calling `servicer.GetOrder(req, mock_ctx)` directly?**  
> Direct calls bypass protobuf wire serialization, interceptors, deadlines, metadata propagation, and HTTP/2 status trailers. Binding to `localhost:0` lets the OS assign a conflict-free ephemeral port per worker, giving full protocol fidelity and parallel `pytest -n 4` execution.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question gRPC Observability & Testing Quiz](/practice/quiz/backend-grpc-observability-and-testing/).

<details>
<summary><strong>1. What is the primary grouping key for gRPC metrics, logs, and traces instead of an HTTP URL path?</strong></summary>

`handler_call_details.method` (e.g., `/shop.v1.OrderService/GetOrder`).
</details>

<details>
<summary><strong>2. Why must `grpc_server_handled_total` be incremented inside a `finally` block?</strong></summary>

Because `context.abort()` and unhandled exceptions unwind the stack—without `finally`, failed RPCs are never counted, creating a false-green dashboard.
</details>

<details>
<summary><strong>3. Which Prometheus labels are safe on gRPC server metrics, and which cause cardinality explosions?</strong></summary>

`method` and `code` are safe; high-cardinality IDs like `order_id`, `user_id`, or `ip_address` cause memory explosions and scrape timeouts.
</details>

<details>
<summary><strong>4. What happens if a rebuilt interceptor handler omits `request_deserializer` and `response_serializer`?</strong></summary>

gRPC passes raw `bytes` instead of deserialized protobuf objects to the handler, causing immediate attribute errors.
</details>

<details>
<summary><strong>5. Which W3C metadata header links distributed spans across gRPC hops?</strong></summary>

`traceparent` — incoming `traceparent` metadata must be extracted and forwarded on downstream gRPC calls.
</details>

<details>
<summary><strong>6. Why is binding test servers to `localhost:0` ideal for parallel CI suites like `pytest -n 4`?</strong></summary>

Port `0` tells the OS kernel to allocate a unique free ephemeral port for each test worker, preventing port-collision flakiness.
</details>
