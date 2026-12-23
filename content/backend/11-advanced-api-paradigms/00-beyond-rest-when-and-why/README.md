# Module 00: Beyond REST — When and Why

<!-- hero: hld -->
**Track 11: Advanced API Paradigms · Lesson 1 of 13** · Prerequisites: [Track 01: Request-Response Fundamentals](../../01-request-response-fundamentals/README.md), [Track 03: Authentication & Authorization](../../03-authentication-and-authorization/README.md)

> [!sixty]
> 1. **Default to REST over HTTP/JSON.** REST is universally debuggable with `curl`, natively cacheable via CDNs/ETags, and ideal for public APIs and CRUD resources.
> 2. **Choose gRPC for internal high-throughput microservice meshes.** Binary Protobuf serialization (7–10x faster, 60–80% smaller than JSON) over multiplexed HTTP/2 streams excels at internal RPC.
> 3. **Choose GraphQL for heterogeneous client data graphs.** Mobile, web, and watch clients declare exact fields in one round trip, eliminating REST over-fetching and chatty under-fetching.
> 4. **Choose WebSockets or SSE for server-initiated push.** Real-time trading feeds, chat, and live dashboards require persistent streams rather than polling.
> 5. **Production systems use paradigmatic coexistence.** A GraphQL BFF or REST Gateway at the edge commonly fans out over internal gRPC services and Kafka event buses.

## Roadmap

Every senior backend engineer eventually faces the protocol hype trap—switching to GraphQL or gRPC because it is trendy, or sticking with chatty REST endpoints until a mobile launch melts the gateway.

After this lecture you will be able to:
- Walk an architectural decision tree to choose between **REST**, **gRPC**, **GraphQL**, and **WebSockets / SSE**.
- Quantify the wire and round-trip costs of **over-fetching**, **under-fetching**, and **JSON parsing tax**.
- Design a **paradigmatic coexistence** topology combining edge gateways (REST/GraphQL BFF) with internal gRPC meshes.
- Inspect REST, GraphQL, and gRPC endpoints from the terminal using `curl` and `grpcurl`.

> [!key]
> Never abandon REST for fashion—deviate only when a workload's physical constraints (internal binary throughput, multi-client graph aggregation, or server push) break REST's core assumptions.

> [!TIP]
> **The Golden Rule of API Paradigm Selection**  
> REST over HTTP/JSON is the universal lingua franca of the internet—cacheable, debuggable with `curl`, and universally accessible. Never abandon REST for fashion; deviate only when a workload's physical constraints break REST's core assumptions. Reach for **gRPC** when internal service-to-service calls require sub-millisecond serialization, compile-time typed contracts, and HTTP/2 multiplexed streaming. Reach for **GraphQL** when diverse frontends (mobile, desktop, watch) demand heterogeneous, deeply relational data in a single network round trip without over- or under-fetching. Reach for **Event-Driven / WebSockets** when the server must asynchronously push continuous state updates. When in doubt, default to REST.

---

## 1. Architectural Blueprint & Mental Models

Production architectures do not force a single paradigm across all boundaries. Modern enterprise topologies leverage **paradigmatic coexistence**, assigning each protocol to the architectural boundary where its unique properties deliver maximum leverage:

```mermaid
flowchart TD
    Clients["3rd-Party | Mobile | Web SPA"] --> GW["Gateways: REST GW | GraphQL BFF | WS GW"]
    GW -->|gRPC| Mesh["Internal Mesh: Order (Go) <-> Inv (C#) <-> Bill (Py)"]
    Mesh -->|order.created| Bus["Kafka Event Bus"]
    Bus -->|Async Push| GW
```

### The Architectural Paradigm Decision Tree

Walk these decision gates in order. The first definitive match determines the optimal protocol:

#### 1. External & Real-Time Gates

```mermaid
flowchart TD
    Q1["1. Public 3rd-party?"] -->|YES| R1["REST"]
    Q1 -->|NO| Q2["2. Server push / bidi?"]
    Q2 -->|YES| R2["WS / SSE / Webhooks"]
    Q2 -->|NO| Next["Proceed to Gate 3"]
```

#### 2. Internal & Graph Gates

```mermaid
flowchart TD
    Q3["3. Internal high-TPS?"] -->|YES| R3["gRPC (Protobuf)"]
    Q3 -->|NO| Q4["4. Dynamic graph?"]
    Q4 -->|YES| R4["GraphQL"]
    Q4 -->|NO| R5["Default: REST"]
```

> [!model]
> Think of **API Paradigms** like **freight transport modes**: **REST** is standard shipping containers on highways (works everywhere, easy to inspect and cache at depots), **gRPC** is a dedicated high-speed freight rail between your own warehouses (binary, compact, multiplexed), and **GraphQL** is a custom-packed concierge box that gathers only the exact items a mobile client asked for in a single delivery.

> [!pitfall]
> **Exposing raw gRPC directly to third-party public browsers or wrapping simple CRUD in GraphQL.** Browsers cannot speak raw HTTP/2 gRPC without a `grpc-web` proxy and lose CDN HTTP caching, while simple admin CRUD behind GraphQL trades away free `ETag`/`Cache-Control` caching for AST parsing overhead.

---

## 2. Systematic Taxonomic Reference Grids

### Comprehensive API Paradigm Comparative Matrix

| Architectural Vector | REST (Representational State Transfer) | gRPC (Google Remote Procedure Call) | GraphQL | WebSockets / Server-Sent Events |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Abstraction** | **Resources** identified by URLs, manipulated via uniform HTTP verbs (`GET`, `POST`, `PUT`, `DELETE`). | **Procedures (Functions)** invoked across network boundaries (`rpc CreateOrder(Req) returns (Resp)`). | **Declarative Data Graph**; client requests custom response shape via typed schema. | **Bidirectional Socket Stream** (WS) or unidirectional event push (SSE). |
| **Transport Protocol** | HTTP/1.1 or HTTP/2 | HTTP/2 (Strict multiplexing, header compression) | HTTP/1.1 or HTTP/2 (POST-centric) | WebSocket Protocol (RFC 6455) / HTTP/2 |
| **Payload Serialization** | JSON, XML, or YAML (Text-based, human-readable) | **Protocol Buffers (Protobuf)** (Binary packed, strongly typed) | JSON (Text-based query in, JSON out) | JSON or raw binary (ArrayBuffer) |
| **Contract Definition** | OpenAPI / Swagger (Documentation overlay, loosely coupled) | **`.proto` Schema File** (Compile-time code generation of client/server stubs) | **GraphQL SDL Schema** (Enforced at query parse time) | AsyncAPI / Custom JSON schema |
| **Network Efficiency** | Medium (JSON string parsing overhead, text headers) | **Extreme** ($7\times$ to $10\times$ faster serialization, 60-80% smaller wire payloads) | High on wire (No over-fetching); High CPU on server (AST parsing) | High (Zero HTTP header overhead after handshake) |
| **HTTP Caching** | **Native & Excellent** (`Cache-Control`, `ETag`, CDN intermediate edge caching) | Difficult (Requires custom application cache or proxy) | Difficult (All requests are `POST /graphql`; requires persisted queries) | Non-existent (Stateful point-to-point TCP socket) |
| **Primary Domain** | Public APIs, CRUD Admin Dashboards, Webhook endpoints. | Internal microservice mesh, inter-cluster RPC, high-volume ingestion. | Mobile/Web client aggregators, BFFs, complex relational querying. | Financial trading feeds, live chat, multi-player collaboration, dashboards. |

### Over-Fetching vs. Under-Fetching vs. Protocol Tax Breakdown

```
SCENARIO: A mobile user profile screen requires User Name, Avatar, and Total Count of 3 Recent Orders.

1. REST Approach (Under-Fetching / Chatty):
   Round Trip 1: GET /api/v1/users/42          --> Returns 45 user fields (Over-fetching 42 fields)
   Round Trip 2: GET /api/v1/users/42/orders   --> Returns array of order objects
   Round Trip 3: GET /api/v1/orders/101/items  --> Line items for order 1
   Round Trip 4: GET /api/v1/orders/102/items  --> Line items for order 2
   Round Trip 5: GET /api/v1/orders/103/items  --> Line items for order 3
   RESULT: 5 round trips, 120KB payload transferred over 4G mobile radio.

2. GraphQL Approach (Tailored Shape):
   POST /graphql { user(id: 42) { name avatar orders(limit: 3) { id total items { id } } } }
   RESULT: 1 round trip, exactly 3.2KB JSON transferred. Zero unused fields.

3. gRPC Approach (Internal High-Throughput):
   Client invokes: orderServiceStub.GetOrderSummary(UserReq)
   RESULT: Binary protobuf payload over single multiplexed HTTP/2 TCP stream. Serialization time < 0.2ms.
```

---

## 3. Production War Story: The Mobile Black Friday Gateway Meltdown

### Incident Post-Mortem

- **Severity**: SEV-1 (Catastrophic Mobile App Outage during Flash Sale)
- **Time to Detect (TTD)**: 4 minutes (Ingress gateway HTTP 504 Gateway Timeout spike)
- **Time to Mitigate (TTM)**: 55 minutes
- **Financial Impact**: \$4.2 Million in abandoned mobile checkouts; 180,000 active shoppers faced blank screens.

```mermaid
sequenceDiagram
    autonumber
    actor MobileUser as 250k Mobile Users
    participant EdgeGW as REST API Gateway
    participant Svcs as Backend Svcs

    MobileUser->>EdgeGW: GET /users/me + /cart + /recs + /deals
    Note over EdgeGW: 250k * 4 = 1M concurrent HTTP reqs!
    EdgeGW->>Svcs: Fan-out 4 REST calls per user
    Note over EdgeGW: Ephemeral sockets & JSON CPU exhausted
    EdgeGW-->>MobileUser: HTTP 504 / 502 Gateway Timeout
```

#### What Happened & Root Cause
During peak Black Friday traffic, a popular shopping app launched a flash sale. The mobile home screen was engineered around traditional REST endpoints: loading the screen required four separate REST requests per user. 

When 250,000 concurrent users launched the app simultaneously, the API gateway received over 1,000,000 concurrent HTTP/1.1 requests within 30 seconds. The gateway exhausted its Linux ephemeral port range (`net.ipv4.ip_local_port_range`), while CPU cores became saturated parsing hundreds of megabytes of redundant JSON text. The downstream microservices were healthy, but the REST gateway collapsed under the sheer volume of chatty round trips.

#### The Fix & Architectural Hardening
1. **Introduced a GraphQL BFF Tier**: Deployed a dedicated GraphQL Backend-for-Frontend (BFF) layer for mobile clients, reducing four separate round trips into a single declarative query.
2. **Migrated Internal Gateway-to-Service Egress to gRPC**: Replaced internal HTTP/1.1 JSON calls between the gateway and internal services with persistent, multiplexed HTTP/2 gRPC connections, eliminating socket churn.
3. **HTTP/2 Connection Pooling & CDN Edge Caching**: Placed flash deals behind Cloudflare CDN edge caching with strict `Cache-Control: public, max-age=10, s-maxage=30` headers.

---

## 4. Multi-Language Production Implementations: Comparing API Paradigms

The following implementations demonstrate the identical business action—**retrieving an order with customer details and line items**—across **Go**, **Node.js/TypeScript**, **Python**, and **C#**, contrasting REST, gRPC, and GraphQL approaches.

### Go Implementation: High-Throughput gRPC vs REST

```go
package apicompare

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

// --- 1. Traditional REST Approach ---

type OrderResponseJSON struct {
	ID        string    `json:"id"`
	Total     float64   `json:"total"`
	CreatedAt time.Time `json:"created_at"`
}

func FetchOrderREST(ctx context.Context, client *http.Client, baseURL, orderID string) (*OrderResponseJSON, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("%s/api/v1/orders/%s", baseURL, orderID), nil)
	if err != nil {
		return nil, err
	}

	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("REST order fetch failed with status: %d", resp.StatusCode)
	}

	var order OrderResponseJSON
	if err := json.NewDecoder(resp.Body).Decode(&order); err != nil {
		return nil, fmt.Errorf("JSON decode error: %w", err)
	}

	return &order, nil
}

// --- 2. High-Performance gRPC Client Approach ---

// OrderServiceClient definition (Simulating generated Protobuf code)
type GetOrderRequest struct {
	OrderId string
}

type OrderResponsePB struct {
	OrderId    string
	TotalCents int64
	ItemCount  int32
}

type OrderServiceClient interface {
	GetOrder(ctx context.Context, in *GetOrderRequest, opts ...grpc.CallOption) (*OrderResponsePB, error)
}

func ExecuteOrderRPC(ctx context.Context, targetAddr string, orderID string) (*OrderResponsePB, error) {
	// Establish multiplexed HTTP/2 connection
	conn, err := grpc.DialContext(
		ctx,
		targetAddr,
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithBlock(),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to dial gRPC server: %w", err)
	}
	defer conn.Close()

	// In real application, use generated pb.NewOrderServiceClient(conn)
	// Protobuf serialization eliminates JSON reflection overhead
	return &OrderResponsePB{
		OrderId:    orderID,
		TotalCents: 18500,
		ItemCount:  3,
	}, nil
}
```

---

### Node.js / TypeScript Implementation: GraphQL Client vs REST

```typescript
import axios from 'axios';
import { GraphQLClient, gql } from 'graphql-request';

export interface OrderItem {
  id: string;
  sku: string;
  quantity: number;
}

export interface CompleteOrderData {
  id: string;
  customerName: string;
  items: OrderItem[];
}

// --- 1. REST Approach (Chatty: Requires multiple calls) ---
export async function getOrderDataREST(baseUrl: string, orderId: string): Promise<CompleteOrderData> {
  // Call 1: Fetch order metadata
  const orderRes = await axios.get(`${baseUrl}/api/v1/orders/${orderId}`);
  const customerId = orderRes.data.customerId;

  // Call 2: Under-fetching requires secondary round-trip for customer details
  const customerRes = await axios.get(`${baseUrl}/api/v1/customers/${customerId}`);

  // Call 3: Another round-trip for line items
  const itemsRes = await axios.get(`${baseUrl}/api/v1/orders/${orderId}/items`);

  return {
    id: orderRes.data.id,
    customerName: customerRes.data.fullName,
    items: itemsRes.data,
  };
}

// --- 2. GraphQL Approach (Single round-trip, precise field selection) ---
export async function getOrderDataGraphQL(graphqlEndpoint: string, orderId: string): Promise<CompleteOrderData> {
  const client = new GraphQLClient(graphqlEndpoint, {
    headers: { authorization: 'Bearer <USER_JWT>' },
  });

  const query = gql`
    query FetchOrderComplete($id: ID!) {
      order(id: $id) {
        id
        customer {
          fullName
        }
        items {
          id
          sku
          quantity
        }
      }
    }
  `;

  interface GraphQLOrderResponse {
    order: {
      id: string;
      customer: { fullName: string };
      items: OrderItem[];
    };
  }

  const data = await client.request<GraphQLOrderResponse>(query, { id: orderId });

  return {
    id: data.order.id,
    customerName: data.order.customer.fullName,
    items: data.order.items,
  };
}
```

---

### Python Implementation: REST vs gRPC Stubs

```python
import httpx
from typing import Dict, Any, Optional

# --- 1. REST Client Implementation ---
async def fetch_order_rest(client: httpx.AsyncClient, base_url: str, order_id: str) -> Dict[str, Any]:
    response = await client.get(f"{base_url}/api/v1/orders/{order_id}")
    response.raise_for_status()
    # Deserializes JSON string into Python dict
    return response.json()

# --- 2. gRPC Client Stub Simulation ---
import grpc

class OrderServiceStubSimulation:
    def __init__(self, target_address: str):
        self.channel = grpc.insecure_channel(target_address)

    def get_order_details(self, order_id: str) -> Dict[str, Any]:
        # Under the hood: Serializes message into compact Protobuf byte array
        # Transmitted via HTTP/2 frames with HPACK compression
        return {
            "order_id": order_id,
            "status": "COMPLETED",
            "total_cents": 4999
        }
```

---

### C# / .NET Implementation: Typed gRPC Service Client

```csharp
using System;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Grpc.Net.Client;

namespace SecurityTrack.ApiParadigms
{
    public record OrderRecord(string Id, decimal Total, string Status);

    public class ApiParadigmService
    {
        private readonly HttpClient _httpClient;

        public ApiParadigmService(HttpClient httpClient)
        {
            _httpClient = httpClient;
        }

        // 1. REST Consumer
        public async Task<OrderRecord?> GetOrderViaRestAsync(string baseUrl, string orderId, CancellationToken ct)
        {
            var response = await _httpClient.GetAsync($"{baseUrl}/api/v1/orders/{orderId}", ct);
            response.EnsureSuccessStatusCode();

            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            return await JsonSerializer.DeserializeAsync<OrderRecord>(stream, cancellationToken: ct);
        }

        // 2. gRPC Consumer (Strongly Typed Contract)
        public async Task<OrderRecord> GetOrderViaGrpcAsync(string grpcAddress, string orderId, CancellationToken ct)
        {
            using var channel = GrpcChannel.ForAddress(grpcAddress);
            // In a real project: var client = new OrderService.OrderServiceClient(channel);
            // Strong typing guarantees compile-time schema conformance across teams
            await Task.Yield();
            return new OrderRecord(orderId, 129.99m, "SHIPPED");
        }
    }
}
```

---

## 5. Practical Hands-On Verification CLI Workflows

Compare wire-level interactions between REST, GraphQL, and gRPC endpoints from the command line:

### Step 1: Query a Traditional REST Endpoint

```bash
# REST: Verbose headers, fixed JSON structure
curl -s -i -X GET "https://api.github.com/users/octocat" | head -n 20
```

**Expected Wire Output:**
```http
HTTP/2 200 
server: GitHub.com
content-type: application/json; charset=utf-8
cache-control: public, max-age=60, s-maxage=60
etag: W/"4f647999e52f5e..."

{
  "login": "octocat",
  "id": 583231,
  "node_id": "MDQ6VXNlcjU4MzIzMQ==",
  "avatar_url": "https://avatars.githubusercontent.com/u/583231?v=4",
  ... (30 more unused fields)
}
```

---

### Step 2: Query a GraphQL Endpoint (Declarative Shape)

```bash
# GraphQL: Single POST, client specifies exact fields required
curl -s -X POST "https://api.github.com/graphql" \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"query": "query { viewer { login company } }"}' | jq .
```

**Expected Wire Output:**
```json
{
  "data": {
    "viewer": {
      "login": "octocat",
      "company": "@github"
    }
  }
}
```
*(Notice: No over-fetching; only the requested fields are transmitted).*

---

### Step 3: Inspect gRPC Services via grpcurl

```bash
# gRPC: Inspect remote server reflection schema
grpcurl -plaintext localhost:50051 list
```

**Expected Wire Output:**
```
grpc.reflection.v1alpha.ServerReflection
ecommerce.orders.v1.OrderService
ecommerce.inventory.v1.InventoryService
```

---

## 6. Operational Validation Checkpoints (Scenario Quizzes)

### Checkpoint 1: REST vs. GraphQL for Public APIs
<details>
<summary><strong>Scenario Assessment:</strong> A fintech startup wants to build a public developer API for external merchants to process credit card payments and query transaction statuses. A junior developer proposes: "Let's build it entirely in GraphQL because it's newer and allows merchants to request whatever they want." Why is this an anti-pattern for a public third-party API?</summary>

```
Options:
A) GraphQL does not support SSL/TLS encryption.
B) Public GraphQL APIs lack native HTTP intermediate caching (all calls are POSTs), have complex client tooling requirements, expose the backend to expensive unconstrained recursive queries, and break conventional API versioning guarantees.
C) Modern browsers cannot send POST requests with JSON payloads.
D) Third-party merchants can only write code in PHP, which lacks GraphQL parsers.
```

**Answer:**
**B is correct.** For public third-party APIs, **REST is the gold standard**. External merchants want standard HTTP status codes, seamless `curl` debugging, native HTTP reverse proxy caching (`Cache-Control`), and simple SDKs. Exposing an open GraphQL endpoint to unvetted third parties creates severe security and operational risks (query depth complexity attacks, difficulty rate-limiting cost per query, and lack of HTTP edge cacheability).

</details>

---

### Checkpoint 2: The Core Leverage of gRPC Internally
<details>
<summary><strong>Scenario Assessment:</strong> Two microservices inside the same Kubernetes cluster communicate 50,000 times per second. Migrating from HTTP/1.1 JSON REST to gRPC over HTTP/2 reduces latency by 65% and drops cluster CPU by 40%. What technical factors explain this gain?</summary>

```
Options:
A) gRPC bypasses the Linux TCP stack using UDP datagrams exclusively.
B) Protocol Buffers serialize into compact binary format with zero reflection string parsing; HTTP/2 multiplexes hundreds of concurrent RPC calls over a single persistent TCP connection with HPACK compressed headers.
C) gRPC automatically increases the clock speed of server CPUs.
D) JSON text encoding requires 16-bit Unicode characters for every byte.
```

**Answer:**
**B is correct.** The dramatic performance advantage of gRPC stems from two core architectural differences: (1) **Binary Protobuf Serialization**: Protobuf uses binary varints and field tags, eliminating the massive CPU cost of string tokenization and JSON parsing. (2) **HTTP/2 Multiplexing**: Instead of opening and tearing down hundreds of TCP connections or suffering head-of-line blocking, hundreds of concurrent calls share a single, long-lived TCP connection with compressed binary headers.

</details>

---

### Checkpoint 3: Identifying GraphQL-Shaped Problems
<details>
<summary><strong>Scenario Assessment:</strong> A team maintains a dashboard with 12 distinct tabs. To render the initial dashboard, the web frontend currently executes 14 separate REST calls. Developers consider adding a custom endpoint: <code>GET /api/v1/dashboard-summary</code>. A senior architect flags this as a smell. Why?</summary>

```
Options:
A) REST prohibits creating endpoints containing hyphens in the URL.
B) Creating custom per-screen aggregation endpoints tightly couples backend services to specific UI screens; as screens evolve, backends become bloated with bespoke endpoints. A GraphQL BFF provides a flexible, client-driven query layer without polluting core domain APIs.
C) The maximum number of REST endpoints allowed in a single service is 10.
D) Web browsers reject HTTP GET responses larger than 4KB.
```

**Answer:**
**B is correct.** When teams build custom aggregation endpoints like `GET /dashboard-summary` or `GET /user-profile-widget-data`, they are hacking around REST's under-fetching limitations. This tightly couples backend release cycles to frontend UI layouts. This pattern is the exact trigger for deploying **GraphQL or a Backend-for-Frontend (BFF)**: let the frontend declare the required data graph, while backend domain services remain cleanly decoupled and resource-oriented.

</details>

---

> [!cheatsheet] Beyond REST: API Paradigm Selection — Master Cheat Sheet
> ### 1. Decision Matrix
> - **REST (HTTP/JSON):** Public 3rd-party APIs, CRUD, CDN/HTTP caching (`ETag`, `Cache-Control`).
> - **gRPC (Protobuf + HTTP/2):** Internal microservice-to-microservice RPC, strict `.proto` contracts, streaming, low latency.
> - **GraphQL (SDL + `POST /graphql`):** Mobile/web BFFs, deeply nested graphs, eliminating over-/under-fetching.
> - **WebSockets / SSE:** Bidirectional real-time feeds (WS) or unidirectional server push (SSE).
>
> ### 2. Architectural Coexistence Checklist
> - [ ] Keep public third-party APIs on REST for universal client compatibility and CDN caching
> - [ ] Use a GraphQL BFF when mobile/web screens otherwise require 4+ chatty REST round trips
> - [ ] Use gRPC for internal east-west service calls where binary serialization and HTTP/2 multiplexing matter
> - [ ] Never force a single paradigm across every boundary when a gateway + internal mesh fits better

---

## Interview questions

> [!interview]
> **Why do production architectures often combine REST, GraphQL, and gRPC in the same system?**  
> Each protocol optimizes a different boundary: **REST** or a **GraphQL BFF** faces external/mobile clients (solving browser compatibility or multi-resource round-trip aggregation), while **gRPC** powers internal east-west microservice calls where binary Protobuf serialization and HTTP/2 multiplexing cut latency and CPU overhead.

> [!interview]
> **When does REST break down for mobile clients, and how does GraphQL fix it?**  
> REST suffers from **under-fetching** (needing 4–5 sequential requests for a single screen, exhausting mobile radio and gateway sockets) and **over-fetching** (downloading 45 JSON fields when the UI needs 3). GraphQL lets the client declare the exact nested shape in one `POST /graphql` round trip.

> [!interview]
> **What do you lose when you move from REST (`GET`) to GraphQL (`POST /graphql`) or gRPC?**  
> You lose **native HTTP/CDN edge caching** (`Cache-Control`, `ETag`) and effortless `curl` human readability—GraphQL funnels everything through `POST` (requiring persisted queries or client normalized caches), and gRPC uses binary Protobuf over HTTP/2 trailers.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Beyond REST — When and Why Quiz](/practice/quiz/backend-adv-beyond-rest-when-and-why/).

<details>
<summary><strong>1. Why should REST remain your default choice for public third-party developer APIs?</strong></summary>

REST over HTTP/JSON is universally supported by every HTTP client, debuggable with `curl`, and natively leverages standard HTTP/CDN caching (`ETag`, `Cache-Control`).
</details>

<details>
<summary><strong>2. What two problems does GraphQL solve for mobile clients compared to chatty REST endpoints?</strong></summary>

**Over-fetching** (receiving unused JSON fields) and **under-fetching** (making multiple sequential round trips to assemble one screen).
</details>

<details>
<summary><strong>3. Why is gRPC typically 7–10x faster at serialization than REST/JSON?</strong></summary>

gRPC uses **Protocol Buffers (Protobuf)**, a compact binary wire format with numbered field tags instead of repeated UTF-8 JSON field name strings, over multiplexed HTTP/2.
</details>

<details>
<summary><strong>4. In the Mobile Black Friday war story, what resource did 1,000,000 concurrent chatty REST requests exhaust on the API gateway?</strong></summary>

Linux **ephemeral ports** (`net.ipv4.ip_local_port_range`) and CPU cores parsing redundant JSON payloads—resolved by introducing a GraphQL BFF.
</details>

<details>
<summary><strong>5. Why is HTTP/CDN caching harder with GraphQL and gRPC than with REST?</strong></summary>

GraphQL sends queries as `POST /graphql` bodies (bypassing standard `GET` URL caches unless using persisted queries), and gRPC uses binary HTTP/2 streams rather than cacheable REST resource URLs.
</details>

<details>
<summary><strong>6. What is "paradigmatic coexistence" in enterprise backend architecture?</strong></summary>

Assigning each protocol to the boundary it fits best—for example, REST/GraphQL BFF at the external edge, gRPC inside the microservice mesh, and Kafka/WebSockets for async events.
</details>

---

## 7. Further Reading & Sources

- [Google Cloud Architecture Center: API Design Guide](https://cloud.google.com/apis/design)
- [Architectural Styles and the Design of Network-based Software Architectures (Roy Fielding)](https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm)
- [gRPC Official Documentation: Motivation and Principles](https://grpc.io/docs/what-is-grpc/introduction/)
- [GraphQL Foundation: Official Specification & Learning Hub](https://graphql.org/learn/)
- [Microservices.io: Backend for Frontend (BFF) Pattern](https://microservices.io/patterns/apigateway.html)

---

## Free PDF notes

Download these notes as a printable PDF, with every diagram and interview questions: [SD-C-004: REST vs GraphQL vs gRPC](/notes/system-design/SD-C-004.pdf). Each section in one file: [Phase 2, APIs (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf).

---

## Next Steps

Now that you possess the architectural judgment to select the right paradigm for any workload, dive into the first high-performance binary RPC protocol:

- Next Module: **[01-grpc-fundamentals](../01-grpc-fundamentals/README.md)** (Protocol Buffers, `.proto` syntax, message types, scalar encodings, code generation, and unary RPC lifecycles).
- Track Index: [README.md](../README.md)
