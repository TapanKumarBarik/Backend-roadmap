# Module 10: Routing Fundamentals

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 11 of 14** · Prerequisites: [Module 02: HTTP Headers Deep Dive](../02-http-headers-deep-dive/README.md), [Module 03: HTTP Methods & Semantics](../03-http-methods-and-semantics/README.md), [Module 09: TLS/SSL and HTTPS](../09-tls-ssl-and-https/README.md)

> [!sixty]
> 1. **Routing is a deterministic `(Method, Path)` dispatch function.** Every HTTP request is matched by its verb and normalized path—never by `#fragment`, which browsers strip before sending over the wire.
> 2. **Path parameters identify; query parameters modify.** Use `/orders/42` for canonical resource identity and `/orders?status=open&limit=10` for filtering, sorting, and pagination.
> 3. **Order-dependent routers suffer from route shadowing.** Declaring `/users/{id}` before `/users/me` in Express or FastAPI traps `"me"` in `{id}` and triggers `500` or `422` errors.
> 4. **Radix Trees (Prefix Tries) beat linear regex scans at scale.** Linear `O(N)` route tables burn CPU when services grow to thousands of endpoints; Radix Trees resolve in `O(K)` proportional only to URL path length.
> 5. **Typed constraints reject garbage at the router edge.** Enforcing `{order_id:int}` or UUID regexes stops malformed traffic with `400`/`422` before it ever touches your database pool.

## Roadmap

Every backend framework—from Go `net/http` and FastAPI to Express and Spring Boot—relies on a router to map raw HTTP request lines into typed handler invocations.

After this lecture you will be able to:
- Dissect a URL into scheme, host, port, path, query string, and client-only fragment.
- Separate canonical path parameters from optional query modifiers in RESTful API design.
- Prevent route shadowing bugs in both order-dependent and specificity-scored routers.
- Explain why Radix Trees (`O(K)`) outperform linear regex arrays (`O(N)`) at high endpoint counts.
- Implement typed, modular sub-routers in Go, TypeScript/Express, and Python/FastAPI.

> [!key]
> A production router compiles `(HTTP Method, URL Path)` into a Radix Tree for `O(K)` lookup, enforces static-before-dynamic precedence, and validates path parameter types before invoking business logic.

---

## Why This Matters

Once an incoming HTTP request has traversed the network (module 00), completed TLS decryption (module 09), and parsed its method (module 03) and headers (module 02), the server must answer the core operational question: **which specific function in my codebase should execute for this request?**

That decision engine is **Routing**, and it is the backbone of every backend framework (FastAPI, Go Chi, Express, Spring Boot, Rails):
* **Deterministic Matching:** An API router maps the tuple `(HTTP Method, URL Path)` $\rightarrow$ `Handler Function`.
* **Path vs. Query Separation:** Path parameters (`/orders/42`) designate **identity** (which specific entity), while query parameters (`/orders?status=active&sort=desc`) designate **modifiers** (filtering, pagination, sorting).
* **Algorithmic Performance:** In high-scale services hosting thousands of routes, naive linear list searches ($O(N)$) cause severe CPU overhead. Production routers use **Radix Trees (Prefix Tries)** to achieve $O(K)$ lookup speeds proportional strictly to the length of the URL path.

> [!NOTE]
> **The Golden Rule:** In order-dependent routers (such as Express and FastAPI), always declare literal static routes (like `/users/me`) **before** dynamic parameter routes (like `/users/{id}`). Otherwise, the dynamic wildcard will "shadow" and intercept the literal path.

---

## The Mental Model: The Radix Tree (Prefix Trie)

Production web routers compile declared endpoints into a **Prefix Tree (Radix Trie)**. Each node represents a path segment or dynamic parameter, allowing millisecond route resolution regardless of whether you have 10 routes or 10,000 routes:

```mermaid
flowchart TD
    Root["/"] --> Users["users/"]
    Root --> Health["health<br/>(GET)"]
    Root --> Static["static/*<br/>(GET)"]

    Users --> UsersCol["GET / POST"]
    Users --> UsersMe["me (GET)"]
    Users --> UsersParam["{id}"]

    UsersParam --> UserDetail["GET/PUT/DEL"]
    UsersParam --> UserOrders["/orders"]

    style UsersMe fill:#dcfce7,stroke:#16a34a,stroke-width:2px
    style UsersParam fill:#fef3c7,stroke:#d97706,stroke-width:2px
```

> [!model]
> Think of a **Radix Tree** like a physical **postal sorting office**: instead of reading every street address in the country one-by-one (`O(N)`), the sorter branches first by state, then city, then street (`O(K)`), reaching the exact mailbox in a handful of hops regardless of total route count.

> [!pitfall]
> **Routing on query strings or `#fragments` for resource identity.** Placing entity IDs in `?id=42` breaks CDN path-based caching and nested sub-resources (`/orders/42/items`), while expecting `#fragment` on the server always fails because browsers never transmit fragments over TCP.

---

## 1. Quick Reference: URL Dissection & Route Shapes

### The Anatomy of a Web Address

```mermaid
flowchart LR
    S["Scheme<br/>https://"] --> H["Host<br/>api.example.com"]
    H --> P["Port<br/>:443"]
    P --> Path["Path (Routed)<br/>/v1/users/42/orders"]
    Path --> Q["Query String (Params)<br/>?status=open&limit=10"]
    Q --> F["Fragment (DOM Only)<br/>#invoice-summary"]

    style Path fill:#dcfce7,stroke:#16a34a,stroke-width:2px
    style Q fill:#dbeafe,stroke:#2563eb,stroke-width:2px
    style F fill:#fee2e2,stroke:#dc2626,stroke-width:2px
```

* **Path (`/v1/users/42/orders`):** Used by backend routers to locate code handlers.
* **Query (`?status=open&limit=10`):** Key-value parameters parsed into handler request dictionaries.
* **Fragment (`#invoice-summary`):** **Never transmitted across the network.** Browsers strip the `#fragment` before sending the HTTP request; backends never see it.

### The 5 Standard Route Shapes

| Route Type | Pattern Example | Matches | Use Case |
| :--- | :--- | :--- | :--- |
| **Literal Static** | `/healthz`, `/v1/auth/login` | Exact string match only | System health, login endpoints, static actions. |
| **Dynamic Parameter** | `/users/{id}` | `/users/42`, `/users/usr_9a8` | Fetching or mutating a specific resource by ID. |
| **Nested Resource** | `/teams/{tid}/members/{mid}` | `/teams/10/members/502` | Expressing relational hierarchy directly in the URL. |
| **Typed Constrained** | `/orders/{order_id:int}` | `/orders/1092` (Rejects `/orders/abc` with `422`) | Early validation before handler invocation. |
| **Catch-All Wildcard** | `/assets/{filepath:path}` | `/assets/css/theme/dark.css` | Serving static file directories, CDN origin proxies. |

---

## 2. Production War Story: The Route Shadowing Outage

```mermaid
sequenceDiagram
    actor Client as Client
    participant Router as Router (Order-Dependent)
    participant Handler as GetUserById + DB

    Note over Router: 1. GET /users/{id}<br/>2. GET /users/me (unreachable!)
    Client->>Router: GET /users/me
    Router->>Handler: Matches {id} -> GetUserById("me")
    Note over Handler: SQL: WHERE id = 'me' -> invalid integer!
    Handler-->>Client: 500 Internal Server Error
```

### The Incident
An identity provider pushed a new release allowing users to manage their own settings via `GET /users/me`. Immediately after deployment, customer support received thousands of tickets: whenever users clicked "Profile", the web app crashed with an uncaught `500 Internal Server Error`.

### The Root Cause
The web application router evaluated routes **sequentially in order of registration**:
```python
# BROKEN ORDER:
@app.get("/users/{user_id}") # Matches ANY string segment, including "me"
def get_user(user_id: int):
    return db.fetch_user(user_id)

@app.get("/users/me")         # DEAD CODE: Never reached!
def get_me(current_user: User = Depends(get_current_user)):
    return current_user
```
Because the dynamic `{user_id}` route was registered first, the router captured `"me"` as the `user_id`. When passed to the database query expecting an integer, Postgres threw an unhandled type conversion exception.

### The Fix
Always position literal routes ahead of dynamic variable patterns, or enforce integer regex constraints:
```python
# PRODUCTION CORRECT:
@app.get("/users/me")         # 1. Specific static route evaluated FIRST
def get_me(current_user: User = Depends(get_current_user)):
    return current_user

@app.get("/users/{user_id}") # 2. General dynamic fallback
def get_user(user_id: int):
    return db.fetch_user(user_id)
```

---

## 3. Production War Story: The Linear Scan CPU Degradation

```mermaid
sequenceDiagram
    participant Traffic as 50k Req/s
    participant Router as Regex Router O(N)
    participant App as Handler

    Note over Router: 1,800 regex routes loaded
    Traffic->>Router: GET /v2/inventory/items/998
    Note over Router: Scans 0..1,799 (12ms CPU!) -> 100% CPU
    Router->>App: Runs handler (0.4ms)
```

### The Solution: Radix Trees vs. Regex Arrays
* **The Problem:** In frameworks using linear regex arrays (early Express/Sinatra), the router iterates through every declared endpoint from top to bottom until a match is found. As enterprise monolithic services grow to thousands of endpoints, route resolution latency compounds, creating massive CPU overhead.
* **The Radix Tree Fix:** Modern frameworks (Fastify, Go `chi`, `httprouter`, Spring Boot) compile URLs into a prefix tree. Resolution traverses node branches character-by-character, resolving in **$O(K)$ time** (where $K$ is the length of the URL path, typically $< 50$ characters), regardless of whether the application has 10 routes or 10,000 routes.

---

## 4. Multi-Language Implementation: Production Routing

### Go (Standard Library `net/http` in Go 1.22+)
Starting in Go 1.22, the standard library includes built-in pattern matching and method-aware routing without external dependencies:

```go
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
)

func main() {
	mux := http.NewServeMux()

	// 1. Literal route
	mux.HandleFunc("GET /users/me", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"id": 1, "username": "admin", "role": "superuser"}`))
	})

	// 2. Dynamic path parameter using {id}
	mux.HandleFunc("GET /users/{id}", func(w http.ResponseWriter, r *http.Request) {
		idStr := r.PathValue("id")
		id, err := strconv.Atoi(idStr)
		if err != nil {
			http.Error(w, "Invalid user ID: must be an integer", http.StatusBadRequest)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `{"id": %d, "username": "user_%d"}`, id, id)
	})

	// 3. Catch-all wildcard using {path...}
	mux.HandleFunc("GET /static/{path...}", func(w http.ResponseWriter, r *http.Request) {
		filePath := r.PathValue("path")
		fmt.Fprintf(w, "Serving asset from disk: %s", filePath)
	})

	fmt.Println("Server running on :8080")
	http.ListenAndServe(":8080", mux)
}
```

### Node.js / Express (Modular Sub-Routers)
```typescript
import express, { Request, Response } from 'express';

const app = express();
const usersRouter = express.Router();

// Static route MUST precede dynamic parameter route
usersRouter.get('/me', (req: Request, res: Response) => {
  res.json({ id: 'usr_current', role: 'admin' });
});

// Dynamic parameter route
usersRouter.get('/:id', (req: Request, res: Response) => {
  const userId = req.params.id;
  if (!/^\d+$/.test(userId)) {
    return res.status(400).json({ error: 'User ID must be numeric' });
  }
  res.json({ id: userId, name: `User ${userId}` });
});

// Mount sub-router under /api/v1/users prefix
app.use('/api/v1/users', usersRouter);

app.listen(3000, () => console.log('API listening on port 3000'));
```

### Python (FastAPI with Typed Parameters & Sub-Routers)
```python
from fastapi import FastAPI, APIRouter, HTTPException, Query, status

app = FastAPI()
orders_router = APIRouter(prefix="/v1/orders", tags=["Orders"])

# 1. Path parameter with strict integer validation
@orders_router.get("/{order_id}")
async def get_order(
    order_id: int, # FastAPI automatically returns 422 if order_id is not integer
    expand: bool = Query(False, description="Expand line items") # Query parameter
):
    return {
        "order_id": order_id,
        "expanded": expand,
        "status": "processing"
    }

# 2. Nested sub-resource route
@orders_router.get("/{order_id}/items/{item_id}")
async def get_order_item(order_id: int, item_id: int):
    return {"order_id": order_id, "item_id": item_id}

app.include_router(orders_router)
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Observe Path vs. Query Parameters
Send requests demonstrating how routers distinguish path identification from query filters:

```bash
# 1. Path parameter (Identifying specific resource #42)
curl -s https://jsonplaceholder.typicode.com/posts/42 | grep -E "(id|title)"

# 2. Query parameter (Filtering collection by userId=1)
curl -s "https://jsonplaceholder.typicode.com/posts?userId=1" | grep -c '"userId": 1'
```

### Exercise 2: Witness Type-Constrained Route Rejections (422)
Demonstrate how modern typed routers stop invalid path parameter types before handler logic executes:

```bash
# If using FastAPI from the snippet above:
# Valid integer path:
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/v1/orders/102
# Output: 200

# Invalid string passed to integer path parameter:
curl -s -i http://localhost:8000/v1/orders/invalid-string | grep -E "(HTTP\/|detail)"
# Output: 422 Unprocessable Entity
```

---

## Practice Labs & Active Recall

> [!exercise]
> **Guided Lab 1: Radix Tree Precedence & Dispatch Trace**
>
> **Inputs:** A Go 1.22+ `http.ServeMux` (specificity-scored) registers these four routes in order:
> 1. `GET /v1/products/{id}`
> 2. `GET /v1/products/featured`
> 3. `POST /v1/products`
> 4. `GET /v1/assets/{path...}`
>
> Trace what happens for each incoming request:
> - `A`: `GET /v1/products/featured`
> - `B`: `DELETE /v1/products`
> - `C`: `GET /v1/products/42/reviews`
> - `D`: `GET /v1/assets/img/hero.png`
>
> **Expected Output:** Handler name (or HTTP status code `404`/`405`) and extracted path parameter values.
>
> <details>
> <summary><strong>Solution</strong></summary>
>
> - **Request A (`GET /v1/products/featured`):** Matches Route 2 (`GET /v1/products/featured`). In Go 1.22+ `ServeMux` (and Radix Trie routers), literal static segments have higher specificity than `{id}` wildcards regardless of registration order.
> - **Request B (`DELETE /v1/products`):** Returns **`405 Method Not Allowed`** with `Allow: POST` (the path `/v1/products` exists in the tree, but `DELETE` is not registered on that node).
> - **Request C (`GET /v1/products/42/reviews`):** Returns **`404 Not Found`**. `{id}` matches only a single path segment (`42`), not multi-segment suffixes like `/42/reviews`.
> - **Request D (`GET /v1/assets/img/hero.png`):** Matches Route 4 (`GET /v1/assets/{path...}`), extracting `path = "img/hero.png"`.
> </details>

> [!exercise]
> **Guided Lab 2: Designing Canonical Route Shapes**
>
> **Inputs:** You are building a multi-tenant SaaS billing API that needs endpoints to:
> 1. Fetch organization `acme`
> 2. List only `unpaid` invoices for `acme`, sorted by `due_date`, page 2
> 3. Download a specific invoice PDF (`inv_882`) belonging to `acme`
> 4. Jump the browser UI directly to the `tax-breakdown` section on the client page
>
> **Expected Output:** Exact HTTP method + URL pattern for each requirement, identifying path params, query params, and client-side fragment handling.
>
> <details>
> <summary><strong>Solution</strong></summary>
>
> 1. `GET /v1/orgs/{org_id}` (e.g., `/v1/orgs/acme`) — Path param `org_id` identifies the organization.
> 2. `GET /v1/orgs/{org_id}/invoices?status=unpaid&sort=due_date&page=2` — Nested resource path identifies the parent org's invoice collection; query parameters filter, sort, and paginate.
> 3. `GET /v1/orgs/{org_id}/invoices/{invoice_id}/pdf` (or `Accept: application/pdf` on `/v1/orgs/{org_id}/invoices/{invoice_id}`).
> 4. Client-side only: `/billing/invoices/inv_882#tax-breakdown`. The backend router never receives `#tax-breakdown` and must not depend on it.
> </details>

> [!exercise]
> **Spot the Bug: Express Router Shadowing & Overly Broad Wildcard**
>
> Inspect this Express TypeScript router:
> ```typescript
> const router = express.Router();
>
> router.get('/files/:bucket/:key', downloadFile);
> router.get('/files/health', healthCheck);
> router.get('/users/:id', getUserById);
> router.get('/users/me', getCurrentUser);
>
> app.use('/api', router);
> ```
> Identify **two** routing bugs that will break production traffic and provide the corrected order/constraints.
>
> <details>
> <summary><strong>Fix</strong></summary>
>
> 1. **Bug 1 (`/users/me` shadowed by `/users/:id`):** Express evaluates routes sequentially in registration order. `GET /api/users/me` matches `/:id` with `id = "me"`, so `getCurrentUser` is dead code. **Fix:** Declare `router.get('/users/me', getCurrentUser)` *before* `router.get('/users/:id', getUserById)`.
> 2. **Bug 2 (`/files/health` vs `/files/:bucket/:key`):** While `/files/health` has 2 segments and `/:bucket/:key` has 3, if someone later adds `/:bucket`, it would shadow `/files/health`. Always place all literal static routes (`/files/health`, `/users/me`) at the top of the router file before any parameterized routes, and validate `:id` (e.g., `^\d+$` or UUID) inside middleware/regex constraints.
> </details>

### What Breaks at 10x Scale? & Trace

* **At 1x (50 routes, 500 RPS):** A linear regex array scans ~25 routes on average per request (~0.02 ms). Route lookup is invisible in flamegraphs.
* **At 10x (2,500 routes, 50,000 RPS):** A linear `O(N)` router averages 1,250 regex evaluations per request. At 5–12 ms per request across 50k RPS, routing alone saturates 100% of app-server CPU cores before a single database query runs.
* **Request Trace (Radix Tree Fix):**
  1. Incoming `GET /v2/inventory/items/998` splits on `/` into 4 segments: `v2` $\rightarrow$ `inventory` $\rightarrow$ `items` $\rightarrow$ `{id}`.
  2. Each hop is a direct prefix/map lookup in `O(K)` where `K = 26` characters (~0.005 ms, constant regardless of whether there are 50 or 10,000 total routes).
  3. Typed constraint `{id:int}` rejects `abc` with `422` in memory without acquiring a DB connection.

### When to Use vs. When NOT to Use

| Routing Pattern | When to Use | When NOT to Use |
| :--- | :--- | :--- |
| **Literal Static (`/users/me`)** | Fixed actions, health checks, current-user aliases | Per-entity lookups (creates route explosion) |
| **Dynamic Param (`/users/{id}`)** | Canonical identity of a specific resource | Optional filters, sorting, or pagination |
| **Query String (`?status=open`)** | Filtering, sorting, cursor/page pagination, search | Unique resource identity (breaks REST & CDN keys) |
| **Nested Resource (`/orgs/{id}/members`)** | Clear ownership hierarchy (max 2–3 levels deep) | Deeply nested chains (`>3` levels become brittle) |
| **Catch-All Wildcard (`/{path...}`)** | Static asset servers, reverse proxy pass-throughs | Standard JSON APIs (masks `404` errors) |

### Explain Out Loud in 60s

<details>
<summary><strong>Prompt 1: Explain why Radix Trees scale better than regex arrays.</strong></summary>

Linear routers store routes in an array and test regexes sequentially (`O(N)`). As a monolith grows to thousands of endpoints, every request pays a CPU tax proportional to total route count. A Radix Tree (Prefix Trie) merges shared path prefixes into tree nodes, so lookup time is `O(K)`—proportional only to the length of the incoming URL path, staying sub-millisecond whether you have 10 routes or 10,000.
</details>

<details>
<summary><strong>Prompt 2: Explain route shadowing and how to prevent it.</strong></summary>

Route shadowing happens in order-dependent routers (like Express or FastAPI) when a broad dynamic route like `/users/{id}` is registered before a literal route like `/users/me`. The router matches `"me"` to `{id}`, leaving `/users/me` unreachable and crashing handlers that expect an integer ID. Prevent it by always registering static routes before dynamic routes, using typed path constraints (`{id:int}`), or using specificity-scored Radix routers.
</details>

<details>
<summary><strong>Prompt 3: Explain the difference between path parameters, query strings, and URL fragments.</strong></summary>

Path parameters (`/orders/42`) identify *which* canonical resource is being addressed. Query strings (`?status=open&limit=10`) modify *how* a collection is filtered, sorted, or paginated. URL fragments (`#section-2`) are strictly client-side DOM anchors—browsers strip them before sending the HTTP request, so backend routers never see them.
</details>

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The Missing URL Fragment</strong></summary>

**Scenario:** A frontend engineer calls:
`fetch('https://api.example.com/checkout#payment-step')`
In the backend router logs, you observe that the request path is logged strictly as `/checkout`. The `#payment-step` fragment is nowhere to be found in the path, headers, or query parameters.

Why did the backend router not receive the fragment?

**Answer:**
**Because URL fragments (`#...`) are strictly client-side DOM identifiers and are never transmitted over the wire.**

According to RFC 3986 and RFC 9110, the fragment component of a URI is interpreted solely by the user agent (web browser) for local document anchor scrolling or client-side SPA state. 

Web browsers and compliant HTTP client libraries deliberately strip everything from the `#` symbol onward before constructing the HTTP request line. Backends will never receive or route on URL fragments.
</details>

<details>
<summary><strong>Question 2: Path Parameter vs. Query Parameter Placement</strong></summary>

**Scenario:** You are designing an API to fetch invoices. An engineer proposes:
`GET /invoices?id=10294`
Another proposes:
`GET /invoices/10294`

Which design is semantically superior in REST architecture, and why?

**Answer:**
**`GET /invoices/10294` is semantically superior.**

* **Path parameters** represent the **unique identity and hierarchy** of a specific resource. In REST semantics, every distinct entity has its own canonical URI. Removing `10294` fundamentally alters *which resource* is being addressed.
* **Query parameters** represent **optional modifiers, filters, or views** on a collection (e.g. `GET /invoices?status=unpaid&limit=20`).

Using query parameters for identity (`?id=10294`) mimics RPC (Remote Procedure Call) patterns and creates awkward caching and nested sub-resource routing (`GET /invoices?id=10294&action=items` vs `GET /invoices/10294/items`).
</details>

<details>
<summary><strong>Question 3: Resolving Route Ambiguities in Catch-Alls</strong></summary>

**Scenario:** You register two routes:
Route A: `GET /reports/annual`
Route B: `GET /reports/{report_name}`

In a router that uses prefix-length scoring (Radix Trie), what happens when a client requests `GET /reports/annual`?

**Answer:**
**The router will invoke Route A (`/reports/annual`).**

In modern Radix Tree routers, literal static path matches always have a higher specificity weight than parameterized dynamic wildcards. Even if Route B was registered first, the tree evaluation engine prefers the exact static branch over the variable branch, preventing accidental shadowing. 

*(Note: In linear routers like Express, registration order still dictates the winner, which is why ordering static routes first is a universal best practice).*
</details>

---

## Interview questions

> [!interview]
> **Why do production web frameworks compile routes into a Radix Tree instead of a list of regular expressions?**  
> A linear regex list evaluates routes top-to-bottom in `O(N)` time, where `N` is the total number of registered endpoints—causing severe CPU degradation in large services. A Radix Tree (Prefix Trie) merges shared path prefixes so lookup time is `O(K)` proportional only to the length of the incoming URL path, staying constant-time regardless of total route count.

> [!interview]
> **What is route shadowing, and why does `GET /users/me` often fail with `500` or `422` in production?**  
> In order-dependent routers (like Express or FastAPI), if `GET /users/{id}` is registered before `GET /users/me`, the dynamic parameter captures `"me"` as `id`, making `/users/me` unreachable dead code. If the handler expects an integer ID, it either fails validation (`422`) or crashes the database query (`500`). Always declare literal static routes before dynamic routes.

> [!interview]
> **When should a value go in a path parameter versus a query parameter, and what happens to URL fragments?**  
> Path parameters (`/orders/42`) designate canonical resource identity and hierarchy; query parameters (`/orders?status=open&limit=20`) designate optional filtering, sorting, or pagination. URL fragments (`#summary`) are strictly client-side DOM identifiers stripped by browsers before sending the HTTP request—backends never see them.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Routing Fundamentals Quiz](/practice/quizzes/backend-rr-routing-fundamentals/).

<details>
<summary><strong>1. Which part of `https://api.example.com:443/v1/users/42?expand=true#bio` is never sent to the backend server?</strong></summary>

`#bio` (the URL fragment). Browsers and HTTP clients strip everything from `#` onward before constructing the HTTP request.
</details>

<details>
<summary><strong>2. What is the time complexity of route lookup in a Radix Tree (Prefix Trie) router?</strong></summary>

`O(K)`, where `K` is the length of the incoming URL path—independent of the total number of registered routes `N`.
</details>

<details>
<summary><strong>3. In FastAPI or Express, what happens if you register `/users/{id}` before `/users/me`?</strong></summary>

Route shadowing: requests to `/users/me` match `/users/{id}` with `id = "me"`, so the `/users/me` handler is never reached.
</details>

<details>
<summary><strong>4. What HTTP status code should a router return when a path exists (`/v1/orders`) for `GET` and `POST`, but the client sends `DELETE`?</strong></summary>

`405 Method Not Allowed`, accompanied by an `Allow: GET, POST` response header.
</details>

<details>
<summary><strong>5. Why should `/orders/{order_id:int}` validate the integer type at the router layer?</strong></summary>

Typed path constraints reject non-integer inputs (like `/orders/abc`) early with `400` or `422` before the handler acquires a database connection or throws an unhandled SQL cast error.
</details>

<details>
<summary><strong>6. In Go 1.22+ `http.NewServeMux()`, what does the wildcard pattern `GET /static/{path...}` match?</strong></summary>

A multi-segment catch-all suffix (e.g., `/static/css/theme/dark.css`), extracting `path = "css/theme/dark.css"` via `r.PathValue("path")`.
</details>

---

> [!cheatsheet] Routing Fundamentals — Master Cheat Sheet
> ### 1. URL Anatomy & Semantics
> - **Path (`/v1/orders/42`):** Canonical resource identity and hierarchy (routed by backend).
> - **Query (`?status=open&limit=20`):** Optional filters, sorting, and pagination modifiers.
> - **Fragment (`#section`):** Client-side DOM state only; **never sent over the wire**.
>
> ### 2. Router Algorithms & Precedence
> - **Linear Regex Array (`O(N)`):** Order-dependent; CPU degrades as route count grows.
> - **Radix Tree / Prefix Trie (`O(K)`):** Scales to 10,000+ routes; static beats dynamic by specificity.
> - **Golden Rule:** Always declare literal static routes (`/users/me`) **before** dynamic parameters (`/users/{id}`).
>
> ### 3. Production Checklist
> - [ ] Separate resource identity (path) from collection modifiers (query)
> - [ ] Declare all static routes above dynamic `{param}` routes
> - [ ] Enforce typed path constraints (`:int`, UUID regex) before DB calls
> - [ ] Return `405 Method Not Allowed` with `Allow` header for unsupported verbs on valid paths

---

## Next Step

Now that you have mastered backend routing architecture and path semantics, proceed to **[11-api-versioning-and-serialization](../11-api-versioning-and-serialization/README.md)** to master API versioning strategies, JSON/Protobuf serialization, and breaking-change mitigation.
