# Module 08: RESTful Architecture and Best Practices

<!-- hero: hld -->
**Track 02: API Layer & Request Handling · Lesson 9 of 11** · Prerequisites: CRUD deep dive & HTTP semantics (`07-crud-deep-dive`)

> [!sixty]
> 1. **Model resources as plural nouns, not RPC verbs.** Use `GET /v1/users/42` and `DELETE /v1/users/42` instead of `POST /getUser?id=42`; standard HTTP verbs unlock caching, retries, and read-replica routing.
> 2. **"POST Soup" RPC APIs overload primary databases.** Because `POST` is unsafe/non-idempotent, load balancers and poolers cannot route `POST /getUser` to read-replicas—converting reads to `GET` cuts primary DB load dramatically.
> 3. **Keep resource nesting shallow (max 1 level).** Use `GET /projects/99/tasks` to list or create scoped items, but access single items directly via `GET /tasks/102` instead of 5-level URLs.
> 4. **Model non-CRUD transitions as sub-resources or `PATCH`.** Represent cancellations, refunds, or freezes as `POST /v1/orders/42/cancellations` (`201`) or `PATCH /v1/orders/42` (`{"status": "cancelled"}`).
> 5. **HATEOAS (`_links`) decouples client state machines.** Returning permissible action links dynamically lets backends evolve workflow rules without forcing frontend releases.

## Roadmap

When every endpoint is a `POST /doAction` RPC call or a 5-level nested path, load balancers cannot offload reads to replicas and clients break whenever internal relationships change.

After this lecture you will be able to:
- Classify APIs on the **Richardson Maturity Model** (Levels 0–3) and convert RPC antipatterns into RESTful plural-noun resources.
- Offload read traffic to database replicas by using safe `GET` semantics instead of "POST Soup."
- Apply the **Shallow Nesting Rule** (max 1 level) and model non-CRUD state transitions as sub-resources.
- Implement Level 3 HATEOAS `_links` in Go, Express, and FastAPI so clients discover valid transitions dynamically.

> [!key]
> Treat URLs as plural nouns, let HTTP verbs (`GET`, `POST`, `PATCH`, `DELETE`) carry the action semantics, and keep nesting shallow so proxies, caches, and clients stay decoupled.

## Why This Matters

REST (Representational State Transfer) is not a protocol, framework, or library—it is an **architectural style** established by Roy Fielding to maximize the scalability, predictability, and longevity of distributed web systems.

When an API is genuinely RESTful, a developer who has never read your documentation already knows:
* `GET /orders/42` fetches order 42.
* `DELETE /orders/42` removes it.
* `404 Not Found` means the entity does not exist.
* The operation is safe to retry automatically if it is idempotent.

Conversely, APIs that invent their own RPC-style URL actions (`POST /getOrderById`, `POST /doDelete`, `POST /cancelOrderNow`) discard standard HTTP semantics. Caches cannot cache them, reverse proxies cannot route read traffic to read-replicas, and every client SDK requires custom, bespoke integration logic.

> [!TIP]
> **The Golden Rule:** Model your API around **plural nouns (resources)**, use standard HTTP verbs (`GET`, `POST`, `PATCH`, `DELETE`) for actions, and model non-CRUD state transitions as sub-resources (e.g. `POST /orders/42/cancellations`) or controlled field patches (`PATCH /orders/42 {"status": "cancelled"}`).

---

## The Mental Model: The Richardson Maturity Model

```mermaid
flowchart LR
    subgraph Early["RPC / Basic"]
        direction TB
        L0["Level 0: POX\nSingle POST /api"] --> L1["Level 1: Resources\nUnique URIs, all POST"]
    end
    subgraph REST["RESTful"]
        direction TB
        L2["Level 2: HTTP Verbs\nGET/POST/PUT + Statuses"] --> L3["Level 3: HATEOAS\n_links hypermedia"]
    end
    Early --> REST

    style L0 fill:#fee2e2,stroke:#ef4444,stroke-width:2px
    style L1 fill:#fef3c7,stroke:#f59e0b,stroke-width:2px
    style L2 fill:#dcfce7,stroke:#22c55e,stroke-width:2px
    style L3 fill:#e0e7ff,stroke:#6366f1,stroke-width:2px
```

> [!model]
> Think of REST like **the postal system's standardized envelopes**: every resource has a clean street address (`/v1/orders/42`), and the HTTP verb on the outside (`GET`, `POST`, `PATCH`, `DELETE`) tells every intermediary—caches, load balancers, and read-replicas—whether it's safe to cache, retry, or route to a replica without opening the envelope.

> [!pitfall]
> **RPC "POST Soup" and 5-level URL nesting.** Putting every read behind `POST /getUser` forces load balancers to send 100% of traffic to the primary DB (starving read-replicas), while `/orgs/1/teams/2/users/3/roles/4` breaks clients whenever an entity moves teams.

---

## 1. Quick Reference: REST vs. RPC Anti-Pattern Comparison

| Operation Intent | RPC Antipattern (Verbs in URL) | RESTful Standard (Nouns + HTTP Verbs) |
| :--- | :--- | :--- |
| **Fetch User** | `POST /getUser?id=42` | `GET /v1/users/42` |
| **List Orders** | `GET /getAllOrders` | `GET /v1/orders` |
| **Create Task** | `POST /createTask` | `POST /v1/tasks` |
| **Partial Edit** | `POST /updateTaskStatus` | `PATCH /v1/tasks/42` |
| **Delete Entity** | `POST /deleteUser?id=42` | `DELETE /v1/users/42` |
| **Cancel Order** | `POST /orders/cancelOrder?id=42` | `POST /v1/orders/42/cancellations` *(Or `PATCH /orders/42`)* |
| **Transfer Money**| `POST /transferMoneyBetweenAccounts` | `POST /v1/transfers` |

### The Shallow Nesting Guideline
A common pitfall is nesting resources too deeply:
```
# DEEP NESTING ANTIPATTERN (Hard to maintain, brittle URLs):
/organizations/1/departments/4/teams/12/projects/99/tasks/102

# SHALLOW NESTING RESTFUL BEST PRACTICE (Max 1 level deep):
GET  /projects/99/tasks       # List tasks belonging to project 99
POST /projects/99/tasks       # Create task under project 99
GET  /tasks/102               # Direct access to task 102 once ID is known
```

---

## 2. Production War Story: The RPC "POST Soup" Database Outage

```mermaid
sequenceDiagram
    actor Traffic as 80k req/s
    participant LB as Load Balancer
    participant DB as Primary DB (5 Replicas Idle)

    Note over Traffic: Anti-pattern: EVERYTHING is POST!
    Traffic->>LB: POST /getUser, /listCatalog, /getCart
    Note over LB: Cannot tell if POST is read or write!
    LB->>DB: Routes all 80k POSTs to Primary!
    Note over DB: CPU 100% · Replicas 0% · Outage!
```

### The Incident
A fast-growing fintech platform began experiencing severe database bottlenecks during peak market hours. While the infrastructure team had provisioned five read-replicas, the primary read-write database was crashing under 100% CPU utilization.

### The Root Cause
The legacy codebase was structured as an RPC-style API where every single endpoint used `POST`:
* `POST /api/getUserData`
* `POST /api/getCatalogItems`
* `POST /api/checkBalance`
Because HTTP specifications dictate that `POST` requests are unsafe and mutate state, API gateways, load balancers, and connection poolers could not safely route traffic to read-replicas. 80,000 read queries per second flooded the primary master database.

### The Fix
Refactor the API to use standard RESTful semantics:
1. Converted all read operations to `GET /users/{id}`, `GET /catalog`, `GET /accounts/{id}/balance`.
2. The AWS Application Load Balancer and PgBouncer connection pooler automatically routed all `GET` requests to the read-replica pool.
3. Master database load dropped by **82%**, resolving the outage permanently without upgrading database hardware.

---

## 3. Production War Story 2: The Infinite URL Regex Recursion

```mermaid
sequenceDiagram
    participant Client as Web Frontend
    participant Router as Regex Router (/orgs/:oid/teams/:tid/users/:uid/roles/:rid)

    Client->>Router: GET /orgs/1/teams/2/users/3/roles/4
    Note over Router: Nested URL requires evaluating 5 regular expression groups!
    Note over Router: Client frontend must build and maintain 120-character URLs!
    Note over Client: A 1-character ID typo in team ID invalidates the user's role query!
```

### The Root Cause & The Fix
* **The Failure:** Teams modeled relational database foreign keys directly into the URL path, producing deeply nested routes like `/orgs/10/departments/4/teams/12/users/99/roles/2`. Deep nesting introduces brittle client routing, excessive URL parsing overhead, and breaks when an entity moves to a different department.
* **The Fix: The Shallow Nesting Rule:**
  * Use nesting **only** when scoping a collection to an owner: `GET /teams/12/users`.
  * For single-resource lookups, access the resource directly via its unique ID: `GET /users/99` and `GET /roles/2`.

---

## 4. Multi-Language Implementation: HATEOAS & Resource Controllers

### Go (`net/http` with HAL Hypermedia Links)
```go
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
)

type Link struct {
	Href   string `json:"href"`
	Method string `json:"method"`
}

type OrderResponse struct {
	ID     string          `json:"id"`
	Status string          `json:"status"`
	Amount float64         `json:"amount"`
	Links  map[string]Link `json:"_links"` // Level 3 HATEOAS
}

func getOrderHandler(w http.ResponseWriter, r *http.Request) {
	orderID := "ord_4029"
	status := "pending_payment"

	// Dynamically declare permissible next actions based on current entity state
	links := map[string]Link{
		"self": {Href: fmt.Sprintf("/v1/orders/%s", orderID), Method: "GET"},
	}

	if status == "pending_payment" {
		links["payment"] = Link{Href: fmt.Sprintf("/v1/orders/%s/payments", orderID), Method: "POST"}
		links["cancel"] = Link{Href: fmt.Sprintf("/v1/orders/%s/cancellations", orderID), Method: "POST"}
	} else if status == "shipped" {
		links["tracking"] = Link{Href: fmt.Sprintf("/v1/orders/%s/tracking", orderID), Method: "GET"}
	}

	resp := OrderResponse{
		ID:     orderID,
		Status: status,
		Amount: 149.50,
		Links:  links,
	}

	w.Header().Set("Content-Type", "application/hal+json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(resp)
}
```

### Node.js / Express (RESTful Resource Controllers)
```typescript
import express, { Request, Response } from 'express';

const app = express();
app.use(express.json());

// 1. Primary Resource Collection
app.get('/v1/orders', (req: Request, res: Response) => {
  res.json({ items: [{ id: 'ord_1', status: 'completed' }] });
});

// 2. Individual Resource Item
app.get('/v1/orders/:id', (req: Request, res: Response) => {
  res.json({
    id: req.params.id,
    status: 'pending',
    _links: {
      self: { href: `/v1/orders/${req.params.id}` },
      cancel: { href: `/v1/orders/${req.params.id}/cancellations`, method: 'POST' },
    },
  });
});

// 3. Non-CRUD Action Modeled as Sub-Resource Creation
app.post('/v1/orders/:id/cancellations', (req: Request, res: Response) => {
  res.status(201).json({
    orderId: req.params.id,
    cancellationId: 'cnl_882',
    cancelledAt: new Date().toISOString(),
  });
});

app.listen(3000);
```

### Python (FastAPI HATEOAS & Sub-Resource Architecture)
```python
from fastapi import FastAPI, status
from pydantic import BaseModel
from typing import Dict

app = FastAPI()

class Link(BaseModel):
    href: str
    method: str

class OrderHAL(BaseModel):
    id: str
    status: str
    amount: float
    links: Dict[str, Link]

@app.get("/v1/orders/{order_id}", response_model=OrderHAL)
def get_order(order_id: str):
    return OrderHAL(
        id=order_id,
        status="awaiting_shipment",
        amount=89.99,
        links={
            "self": Link(href=f"/v1/orders/{order_id}", method="GET"),
            "ship": Link(href=f"/v1/orders/{order_id}/shipments", method="POST"),
            "refund": Link(href=f"/v1/orders/{order_id}/refunds", method="POST")
        }
    )

# Non-CRUD action modeled RESTfully as sub-resource creation
@app.post("/v1/orders/{order_id}/refunds", status_code=status.HTTP_201_CREATED)
def refund_order(order_id: str):
    return {"order_id": order_id, "refund_id": "ref_9a8f", "status": "refunded"}
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Query a HATEOAS Endpoint & Follow Hypermedia Links
Query a RESTful order endpoint and observe the dynamic `_links` block:

```bash
curl -s http://localhost:8000/v1/orders/102 | jq .
```

**Expected Outcome:**
```json
{
  "id": "102",
  "status": "awaiting_shipment",
  "amount": 89.99,
  "links": {
    "self": { "href": "/v1/orders/102", "method": "GET" },
    "ship": { "href": "/v1/orders/102/shipments", "method": "POST" }
  }
}
```

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: Modeling Non-CRUD State Transitions RESTfully</strong></summary>

**Scenario:** You need an API operation that allows a customer service representative to freeze a compromised credit card.
A developer proposes: `POST /api/freezeCreditCard?cardId=491`

How should this operation be redesigned to adhere strictly to RESTful resource modeling?

**Answer:**
There are two standardized RESTful approaches:

1. **Sub-Resource Creation (Recommended for auditability):**
   `POST /v1/cards/491/freezes`
   Returns `201 Created` with a new freeze record (`{"freeze_id": "frz_9a", "reason": "compromised", "timestamp": "..."}`).
2. **Controlled Field Patch:**
   `PATCH /v1/cards/491`
   Body: `{"status": "frozen"}`
   Returns `200 OK`.

Both approaches preserve nouns in the URL and use standard HTTP verbs rather than inventing custom action names.
</details>

<details>
<summary><strong>Question 2: Plural vs. Singular Collection Nouns</strong></summary>

**Scenario:** Why does the industry standardize on plural nouns for collections (e.g. `/v1/users`, `/v1/orders`) rather than singular nouns (`/v1/user`, `/v1/order`)?

**Answer:**
**Because `/users` naturally represents the entire collection of entities.**

* `GET /users`: Represents the set of all users.
* `POST /users`: Adds a new user to the collection of users.
* `GET /users/42`: Accesses user 42 within the collection of users.

Using singular nouns (`GET /user/42`) becomes confusing on collection endpoints (`GET /user` reads as asking for a single user rather than a list). Plural nouns provide consistent, unambiguous grammar across collections and single items.
</details>

<details>
<summary><strong>Question 3: HATEOAS in Machine-to-Machine Decoupling</strong></summary>

**Scenario:** What is the primary architectural benefit of Richardson Maturity Model Level 3 (HATEOAS) for frontend clients?

**Answer:**
**The client does not need to hardcode business state transitions or URL routing rules.**

Without HATEOAS, frontend code must contain duplicate business logic:
`if (order.status === 'pending' && user.isOwner) showCancelButton()`

With HATEOAS, the backend calculates permissions and permissible transitions dynamically and returns the valid action URLs in `_links`. The frontend simply checks:
`if (order._links.cancel) renderButton(order._links.cancel)`

If business rules change to allow cancellation under new conditions, the backend updates the link generation without requiring a new frontend release.
</details>

---

> [!cheatsheet] RESTful Architecture & Best Practices — Master Cheat Sheet
> ### 1. Richardson Maturity Model
> - **Level 0 (POX):** Single `POST /api` endpoint for everything.
> - **Level 1 (Resources):** Distinct resource URIs, still all `POST`.
> - **Level 2 (HTTP Verbs):** Plural nouns + `GET`/`POST`/`PATCH`/`DELETE` + accurate status codes (`200`, `201`, `204`, `404`).
> - **Level 3 (HATEOAS):** Responses include `_links` declaring valid next actions dynamically.
>
> ### 2. URI & Transition Rules
> - **Plural Nouns:** `/v1/users`, `/v1/orders/42` (never `/getUser` or `/user/42`).
> - **Shallow Nesting (Max 1 Level):** `GET /projects/99/tasks` for scoped collections, `GET /tasks/102` for direct items.
> - **State Transitions:** `POST /v1/orders/42/cancellations` (`201`) or `PATCH /v1/orders/42` (`{"status":"cancelled"}`).
>
> ### 3. Production Checklist
> - [ ] Zero read endpoints use `POST` (unlocking CDN caching & read-replica routing)
> - [ ] Collection URIs use plural nouns and nesting never exceeds 1 parent-child level
> - [ ] Non-CRUD actions (refunds, freezes, cancellations) are modeled as sub-resources or `PATCH`
> - [ ] Critical state-machine responses expose `_links` for discoverable next actions

---

## Interview questions

> [!interview]
> **Why did converting `POST /api/getUserData` and `POST /api/getCatalogItems` to `GET` drop primary database load by 82%?**  
> HTTP defines `POST` as unsafe and non-idempotent, so API gateways, load balancers, and connection poolers (like PgBouncer) cannot safely cache `POST` or route it to read-replicas. Switching reads to `GET /users/{id}` and `GET /catalog` allowed infrastructure to route read traffic automatically to the 5 idle read-replicas.

> [!interview]
> **How do you model a non-CRUD action like "cancel order" or "freeze credit card" in a strict REST API?**  
> Either as **sub-resource creation** (`POST /v1/orders/42/cancellations` or `POST /v1/cards/491/freezes` returning `201 Created` with an audit record) or as a **controlled partial update** (`PATCH /v1/cards/491` with `{"status": "frozen"}` returning `200 OK`). Both keep URLs noun-based and preserve standard HTTP verb semantics.

> [!interview]
> **What is the Shallow Nesting Rule, and why is `/orgs/1/teams/2/users/3/roles/4` an antipattern?**  
> Keep nesting to at most 1 level (`GET /teams/12/users` for listing/creating scoped resources), and access individual resources directly by ID (`GET /users/99`, `GET /roles/2`). Deeply nested URLs mirror internal DB foreign keys, require complex regex routing, force clients to carry 4+ parent IDs, and break if an entity moves parents.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question RESTful Architecture & Best Practices Quiz](/practice/quiz/backend-api-restful-architecture-and-best-practices/).

<details>
<summary><strong>1. Which Richardson Maturity Model level introduces standard HTTP verbs (`GET`, `POST`, `PUT`, `DELETE`) and status codes?</strong></summary>

Level 2. (Level 0 is single-URI POX, Level 1 introduces resource URIs, Level 2 adds HTTP verbs/statuses, and Level 3 adds HATEOAS `_links`.)
</details>

<details>
<summary><strong>2. Why is `POST /getUser?id=42` harmful at infrastructure scale?</strong></summary>

Because `POST` is unsafe/non-idempotent, reverse proxies, CDNs, and DB poolers cannot cache it or route it to read-replicas, overloading the primary database.
</details>

<details>
<summary><strong>3. How should `GET /orgs/1/departments/4/teams/12/projects/99/tasks/102` be simplified under the Shallow Nesting Rule?</strong></summary>

Use `GET /projects/99/tasks` to list tasks in project 99, and `GET /tasks/102` to access task 102 directly by its unique ID.
</details>

<details>
<summary><strong>4. Why does REST standardize on plural nouns (`/v1/users`) instead of singular (`/v1/user`)?</strong></summary>

`/users` unambiguously represents the collection (`GET /users`), addition (`POST /users`), and single item (`GET /users/42`) with one consistent grammar.
</details>

<details>
<summary><strong>5. Name two RESTful ways to model freezing a credit card without putting `freezeCreditCard` in the URL.</strong></summary>

`POST /v1/cards/491/freezes` (sub-resource creation, `201 Created`) or `PATCH /v1/cards/491` with `{"status": "frozen"}` (`200 OK`).
</details>

<details>
<summary><strong>6. What problem does HATEOAS (`_links`) solve for frontend and mobile clients?</strong></summary>

Clients don't have to duplicate backend state-machine/permission logic; they simply check whether a link like `_links.cancel` is present in the response.
</details>

---

## Free PDF Notes

Download the notes for each video on this page as a printable PDF, with every diagram and interview question: [SD-C-001: REST Principles](/notes/system-design/SD-C-001.pdf), [SD-C-005: API Resource Modeling & URI Design](/notes/system-design/SD-C-005.pdf). Each section in one file: [Phase 2, APIs (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf).

---

## Next Step

Now that you have mastered RESTful resource modeling and Richardson Maturity concepts, proceed to **[09-openapi-standards](../09-openapi-standards/README.md)** to master OpenAPI 3.1 contracts, contract-first design, Swagger UI, and automated client SDK generation.
