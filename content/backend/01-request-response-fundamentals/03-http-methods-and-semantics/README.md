# Module 03: HTTP Methods and Semantics

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 4 of 14** · Prerequisites: HTTP wire framing and headers ([Module 01](../01-http-protocol-basics/README.md), [Module 02](../02-http-headers-deep-dive/README.md))

> [!sixty]
> 1. **Safety means read-only; idempotency means repeatable.** `GET`, `HEAD`, and `OPTIONS` are both safe and idempotent; `PUT` and `DELETE` are unsafe but idempotent; `POST` is neither.
> 2. **Never mutate state on `GET`.** Crawlers, link prefetchers, and email security scanners follow `GET` links automatically—mapping deletes or unsubscribes to `GET` causes mass accidental data loss.
> 3. **`PUT` replaces the whole resource; `PATCH` edits fields.** Sending `PUT /users/42` with only `{"name": "Alice"}` erases omitted fields (`email`, `age`), whereas `PATCH` applies a partial update.
> 4. **Client picks `PUT` URIs; server picks `POST` URIs.** `PUT /devices/7/readings/1700` overwrites a known address idempotently, while `POST /orders` allocates a new server-assigned ID and returns `201 Created` + `Location`.
> 5. **Protect `POST` retries with `Idempotency-Key`.** Because `POST` is non-idempotent, network timeouts cause double charges unless the client sends a UUID `Idempotency-Key` and the server caches the first outcome.

> [!NOTE]
> **The Golden Rule:** Never mutate state on a `GET` request, and never expose a billing, creation, or checkout `POST` endpoint without an `Idempotency-Key` mechanism.

## Roadmap

Choosing the right HTTP verb determines whether retries, caches, crawlers, and load balancers help your system or corrupt your database.

After this lecture you will be able to:
- Classify HTTP methods by **safety** and **idempotency** according to RFC 9110.
- Distinguish `PUT` (full replacement at client-known URI), `POST` (subordinate creation at server-assigned URI), and `PATCH` (partial update).
- Prevent double-charge bugs on unreliable networks using `Idempotency-Key` middleware.
- Return `405 Method Not Allowed` with an accurate `Allow` header for unsupported verbs.

> [!key]
> Safety protects you from **prefetchers and crawlers** (`GET` must never mutate), while idempotency protects you from **network retries** (repeating `PUT`, `DELETE`, or keyed `POST` leaves state identical).

---

## Why This Matters

The HTTP method is the verb of a web request. While the URL identifies *which* resource you are targeting (`/orders/42`), **the method specifies *what* you intend to do to it**:
* **Safety:** Declares whether an operation is strictly read-only and safe for search engine crawlers, browsers, and CDNs to prefetch or retry automatically.
* **Idempotency:** Dictates whether repeating the identical request $N$ times leaves the system in the exact same state as running it once—the cornerstone of building reliable microservices over unreliable networks.
* **Predictable Contracts:** Distinguishes between wholesale entity replacement (`PUT`), surgical partial edits (`PATCH`), and new entity allocation (`POST`).

---

## The Mental Model: Safety vs. Idempotency

```mermaid
flowchart LR
    S1["SAFE (Read-Only)<br/>GET / HEAD / OPTIONS"] --> SR["State never changes;<br/>safe for retries & cache"]
    UI1["UNSAFE + IDEMPOTENT<br/>PUT / DELETE"] --> UIR["1x == 100x state;<br/>deterministic"]
    NI1["NON-IDEMPOTENT<br/>POST / PATCH (delta)"] --> NIR["Side effects accumulate;<br/>needs Idempotency-Key"]
```

### The Safety & Idempotency Decision Matrix

| Method | Safe? | Idempotent? | Request Body? | Typical Success Status | Core Responsibility |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **`GET`** | **Yes** | **Yes** | No | `200 OK` | Retrieve resource representation without side effects. |
| **`HEAD`** | **Yes** | **Yes** | No | `200 OK` | Fetch exact headers as `GET`, omitting the body (existence & freshness check). |
| **`OPTIONS`** | **Yes** | **Yes** | No | `204 No Content` / `200 OK` | Query server capabilities and allowed verbs (CORS preflight). |
| **`PUT`** | No | **Yes** | **Yes** | `200 OK` / `204 No Content` | **Wholesale replacement** of resource at client-specified URL. |
| **`DELETE`** | No | **Yes** | Rare | `204 No Content` / `200 OK` | Purge resource; consecutive calls leave state unchanged. |
| **`PATCH`** | No | **Conditional** | **Yes** | `200 OK` | **Surgical update** of specific fields; delta modification. |
| **`POST`** | No | **No** | **Yes** | `201 Created` | Subordinate resource creation, processing, or non-idempotent action. |

---

## 1. Quick Reference: PUT vs. POST vs. PATCH

The single most common source of confusion in REST API design is distinguishing between these three mutation verbs:

> [!model]
> Think of **Safe** as *looking through a museum glass case* (nothing changes), **Idempotent** as *pressing an elevator call button* (pressing it 5 times has the exact same effect as pressing it once), and **Non-idempotent (`POST`)** as *dropping a coin into a vending machine* (every press charges another coin unless you attach a transaction token).

> [!pitfall]
> **Confusing idempotency with returning the same HTTP status code.** If `DELETE /items/99` returns `204 No Content` the first time and `404 Not Found` on retry, it is still **100% idempotent**—idempotency is defined by the resulting *server state* (item 99 is gone), not the response status code.

```mermaid
flowchart LR
    PUT["PUT /users/42<br/>Replace ENTIRE Resource<br/>Sent: {name: 'Alice'}<br/>Result: email & age ERASED<br/>Idempotent: YES"]
    POST["POST /users<br/>Create NEW Subordinate<br/>Sent: {name: 'Bob'}<br/>Result: Creates /users/43<br/>Idempotent: NO"]
    PATCH["PATCH /users/42<br/>Partial / Delta Update<br/>Sent: {status: 'active'}<br/>Result: Only status updated<br/>Idempotent: Usually YES"]
```

### The Key Distinctions
1. **URI Allocation:**
   * In `PUT /users/42`, the **client** decides the exact URI of the resource.
   * In `POST /users`, the **server** decides the URI (e.g. assigning UUID/ID `43`) and announces it via the `Location: /users/43` header.
2. **Wholesale vs. Partial (The "Omitted Field" Trap):**
   * If you send `PUT /users/42` with only `{"name": "Alice"}`, any existing fields like `"email"` or `"roles"` **must be wiped clean** according to HTTP semantics.
   * If you want to alter only the `"email"` without disturbing other fields, use `PATCH /users/42`.

---

## 2. Production War Story: The Accidental Deletion Web Accelerator Outage

```mermaid
sequenceDiagram
    actor Crawler as Web Accelerator
    participant App as Proxy + App
    participant DB as Production DB

    Note over Crawler: Prefetches all <a> tags
    Crawler->>App: GET /admin/delete-user?id=1092
    Note over App: App mapped deletion to GET!
    App->>DB: DELETE FROM users WHERE id = 1092
    DB-->>App: OK (Row Deleted)
    App-->>Crawler: HTTP/1.1 200 OK
    Note over Crawler,DB: 15,000 accounts wiped in 10 minutes
```

### The Incident
In 2005, shortly after Google released the Google Web Accelerator (a browser plugin that prefetched web links in the background to accelerate browsing), multiple corporate intranets and discussion boards suffered catastrophic data loss. Moderators reported that thousands of accounts, threads, and databases were mysteriously deleted in minutes without any human clicking "Confirm".

### The Root Cause
Developers had created administrative action links in HTML:
```html
<a href="/admin/users/delete?id=42">Delete User</a>
```
Because HTML links emit `GET` requests, the developers coded the backend route to execute database mutations on `GET`. Google Web Accelerator followed the HTTP specification (RFC 9110), which guarantees that **`GET` is a safe, read-only method**. The crawler crawled every link on the page to cache the response, inadvertently triggering mass deletions.

### The Fix
1. **Strictly enforce Safe Method semantics:** Never trigger database writes, deletions, or external state changes in `GET` or `HEAD` handlers.
2. Require destructive actions to use `POST` or `DELETE` with CSRF protection:
```html
<form method="POST" action="/admin/users/42/delete">
  <input type="hidden" name="_csrf" value="...">
  <button type="submit">Delete User</button>
</form>
```

---

## 3. Production War Story: The Double-Charge Timeout Disaster

```mermaid
sequenceDiagram
    actor Mobile as Mobile App
    participant API as Payment API
    participant Ledger as Bank / Ledger

    Mobile->>API: 1. POST /v1/charges ($50)
    API->>Ledger: 2. Debit $50
    Ledger-->>API: 3. Success (#9910)
    Note over Mobile,API: Network drop! Timeout after 5000ms
    Mobile->>API: 4. RETRY: POST /v1/charges ($50)
    API->>Ledger: 5. Debit $50 AGAIN!
    Ledger-->>API: 6. Success (#9911)
    API-->>Mobile: 201 Created (#9911)
```

### The Solution: The `Idempotency-Key` Pattern
Because `POST` is not idempotent, network timeouts leave clients in an ambiguous state: **did the server fail before charging, or did the response drop after charging?**
By attaching a client-generated UUID in the `Idempotency-Key` header:
```http
POST /v1/charges HTTP/1.1
Host: api.stripe.com
Idempotency-Key: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d
Content-Type: application/json

{"amount": 5000, "currency": "usd"}
```
The server checks Redis/Postgres for the key. If seen, it returns the cached original response without re-executing the payment.

---

## 4. Multi-Language Implementation: Idempotency & Safe Routing

### Go (`net/http`)
Production implementation of safe methods, `405 Method Not Allowed`, and an in-memory Idempotency Cache:

```go
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
)

type OrderRequest struct {
	Item   string  `json:"item"`
	Amount float64 `json:"amount"`
}

type OrderResponse struct {
	ID     string  `json:"id"`
	Status string  `json:"status"`
	Item   string  `json:"item"`
	Amount float64 `json:"amount"`
}

var (
	idempotencyStore = make(map[string]OrderResponse)
	storeMu          sync.Mutex
)

func ordersHandler(w http.ResponseWriter, r *http.Request) {
	// 1. Guard Supported Methods (Return 405 Method Not Allowed with Allow header)
	if r.Method != http.MethodGet && r.Method != http.MethodPost {
		w.Header().Set("Allow", "GET, POST")
		http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
		return
	}

	// 2. GET is safe and idempotent
	if r.Method == http.MethodGet {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`[{"id":"ord_1","item":"MacBook","amount":1999.00}]`))
		return
	}

	// 3. POST: Enforce Idempotency-Key for write operations
	idempotencyKey := r.Header.Get("Idempotency-Key")
	if idempotencyKey == "" {
		http.Error(w, "Missing mandatory 'Idempotency-Key' header", http.StatusBadRequest)
		return
	}

	storeMu.Lock()
	defer storeMu.Unlock()

	// Check if this exact request was already processed
	if cachedResp, exists := idempotencyStore[idempotencyKey]; exists {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("X-Cache-Lookup", "HIT-IDEMPOTENT")
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(cachedResp)
		return
	}

	// Process new order
	var req OrderRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid JSON payload", http.StatusBadRequest)
		return
	}

	orderID := fmt.Sprintf("ord_%d", len(idempotencyStore)+100)
	resp := OrderResponse{
		ID:     orderID,
		Status: "confirmed",
		Item:   req.Item,
		Amount: req.Amount,
	}

	idempotencyStore[idempotencyKey] = resp

	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Location", "/orders/"+orderID)
	w.WriteHeader(http.StatusCreated) // 201 Created for new resource
	json.NewEncoder(w).Encode(resp)
}

func main() {
	http.HandleFunc("/orders", ordersHandler)
	http.ListenAndServe(":8080", nil)
}
```

### Node.js / Express
```typescript
import express, { Request, Response, NextFunction } from 'express';

const app = express();
app.use(express.json());

const idempotencyCache = new Map<string, { status: number; body: any }>();

// Idempotency Middleware for mutating routes
function idempotencyMiddleware(req: Request, res: Response, next: NextFunction) {
  if (req.method !== 'POST') return next();

  const key = req.headers['idempotency-key'] as string;
  if (!key) {
    return res.status(400).json({ error: "Missing required 'Idempotency-Key' header" });
  }

  if (idempotencyCache.has(key)) {
    const cached = idempotencyCache.get(key)!;
    res.setHeader('X-Cache-Lookup', 'HIT-IDEMPOTENT');
    return res.status(cached.status).json(cached.body);
  }

  // Intercept response to store in cache
  const originalJson = res.json.bind(res);
  res.json = (body: any) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      idempotencyCache.set(key, { status: res.statusCode, body });
    }
    return originalJson(body);
  };

  next();
}

app.post('/api/orders', idempotencyMiddleware, (req: Request, res: Response) => {
  const newOrderId = `ord_${Date.now()}`;
  const order = { id: newOrderId, ...req.body, status: 'processed' };

  res.setHeader('Location', `/api/orders/${newOrderId}`);
  res.status(201).json(order);
});

// Explicit 405 Method Not Allowed handler
app.all('/api/orders', (req: Request, res: Response) => {
  res.setHeader('Allow', 'GET, POST');
  res.status(405).json({ error: `Method ${req.method} not allowed on /api/orders` });
});
```

### Python (FastAPI)
```python
from fastapi import FastAPI, Header, HTTPException, Response, status
from pydantic import BaseModel
from typing import Dict, Optional
import uuid

app = FastAPI()

class OrderInput(BaseModel):
    item: str
    price: float

orders_db: Dict[str, dict] = {}
idempotency_table: Dict[str, dict] = {}

@app.post("/orders", status_code=status.HTTP_201_CREATED)
def create_order(
    order: OrderInput,
    response: Response,
    idempotency_key: Optional[str] = Header(None)
):
    if not idempotency_key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Header 'Idempotency-Key' is required for order creation"
        )

    # Return cached response if idempotency key exists
    if idempotency_key in idempotency_table:
        response.headers["X-Cache-Lookup"] = "HIT-IDEMPOTENT"
        return idempotency_table[idempotency_key]

    order_id = f"ord_{uuid.uuid4().hex[:8]}"
    created_order = {
        "id": order_id,
        "item": order.item,
        "price": order.price,
        "status": "confirmed"
    }

    orders_db[order_id] = created_order
    idempotency_table[idempotency_key] = created_order

    response.headers["Location"] = f"/orders/{order_id}"
    return created_order

@app.delete("/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_order(order_id: str):
    # Idempotent deletion: popping non-existent key leaves system in same deleted state
    orders_db.pop(order_id, None)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Witness PUT "Wholesale Wipeout" vs. PATCH
Run these commands against a test endpoint or your local server to observe the destructive nature of `PUT`:

```bash
# 1. Inspect existing resource
curl -s https://jsonplaceholder.typicode.com/posts/1

# 2. Issue a PUT updating ONLY the title
curl -s -X PUT -H "Content-Type: application/json" \
  -d '{"title": "Only Title Provided"}' \
  https://jsonplaceholder.typicode.com/posts/1

# Observe: The returned object lacks "body" and "userId" because PUT wiped unmentioned fields!

# 3. Issue a PATCH updating ONLY the title
curl -s -X PATCH -H "Content-Type: application/json" \
  -d '{"title": "Only Title Provided"}' \
  https://jsonplaceholder.typicode.com/posts/1

# Observe: The returned object preserves "body" and "userId", editing only the title!
```

### Exercise 2: Verify `405 Method Not Allowed` & the `Allow` Header
Verify that well-behaved HTTP servers inform the client which verbs are supported:

```bash
# Attempt to send DELETE to the root of GitHub's API
curl -s -i -X DELETE https://api.github.com/ | grep -E "(HTTP\/|Allow:)"
```
**Look for:**
* Status `405 Method Not Allowed`
* Header `Allow: GET, POST, HEAD, OPTIONS`

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The Safe Method Violation</strong></summary>

**Scenario:** An engineering team notices that email unsubscribe links look like:
`https://api.newsletter.com/unsubscribe?user_id=8192`
When Microsoft Outlook's automated spam scanner previews inbound email links, thousands of users are unsubscribed without ever opening the email.

What HTTP design error occurred, and what is the standard fix?

**Answer:**
The endpoint violated **Safety Semantics** by executing a state mutation (database update) on a `GET` request. 

RFC 9110 specifies that `GET` is safe and read-only. Automated bots, virus scanners, and web crawlers are permitted to pre-fetch any `GET` URL without warning. The fix is to make the email link lead to a landing page with a confirmation button that submits a `POST` request (`POST /subscriptions/unsubscribe`), or require an explicit confirmation token.
</details>

<details>
<summary><strong>Question 2: Idempotency Under Network Partitions</strong></summary>

**Scenario:** A client submits `DELETE /items/99`. The server finds item 99, deletes it from Postgres, and returns `204 No Content`. 

Due to a temporary Wi-Fi blip, the client never receives the packet and times out after 3 seconds. The client's retry engine re-sends `DELETE /items/99`. This time, the server returns `404 Not Found`.

Did the server violate HTTP idempotency guarantees?

**Answer:**
**No.** Idempotency is defined by the **resulting server state**, not the HTTP status code. 

Before the first request, item 99 existed. After the first request, item 99 was gone. After the second (retried) request, item 99 was still gone. Because $N$ requests left the server state identical to 1 request, the method is strictly idempotent.
</details>

<details>
<summary><strong>Question 3: Choosing Between PUT and POST</strong></summary>

**Scenario:** You are architecting an IoT sensor ingest pipeline. 10,000 temperature sensors report readings every 10 seconds. Network connectivity in the field is unstable, causing frequent request timeouts and automatic retries.

Should the ingest endpoint be designed as:
Option A: `POST /readings`
Option B: `PUT /devices/{device_id}/readings/{timestamp}`

Why?

**Answer:**
**Option B (`PUT`) is vastly superior for unstable networks.**

Because `PUT` is idempotent and uses a client-known URI (`{device_id}/readings/{timestamp}`), if a sensor experiences a timeout and retries the upload 5 times, it will simply overwrite the reading with the exact same data without creating duplicates. 

Option A (`POST /readings`) is non-idempotent; every retry would insert duplicate rows into the database unless complex idempotency-key deduplication tables are maintained.
</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Compare `PUT` Replacement vs. `PATCH` Partial Update
> **Goal:** Observe how `PUT` replaces the entire resource representation while `PATCH` modifies only the specified fields.
>
> **Input:** Send a `PUT` and then a `PATCH` with `{"title": "Only Title Provided"}` to `https://jsonplaceholder.typicode.com/posts/1`.
>
> **Expected Output:**
> ```json
> // PUT response (userId and body omitted -> wiped):
> { "title": "Only Title Provided", "id": 1 }
>
> // PATCH response (userId and body preserved):
> { "userId": 1, "id": 1, "title": "Only Title Provided", "body": "..." }
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run:
>    ```bash
>    curl -s -X PUT -H "Content-Type: application/json" -d '{"title": "Only Title Provided"}' https://jsonplaceholder.typicode.com/posts/1
>    curl -s -X PATCH -H "Content-Type: application/json" -d '{"title": "Only Title Provided"}' https://jsonplaceholder.typicode.com/posts/1
>    ```
> 2. **Why it works:** Under RFC 9110, `PUT` replaces the target resource with the enclosed representation, so omitted fields disappear. `PATCH` applies a partial diff, leaving unmentioned fields intact.
>
> </details>

> [!exercise] Lab 2: Verify `405 Method Not Allowed` and the `Allow` Header
> **Goal:** Confirm that an API rejects unsupported HTTP methods with `405` and advertises valid methods in `Allow`.
>
> **Input:** Send `DELETE` to `https://api.github.com/`.
>
> **Expected Output:**
> ```http
> HTTP/2 405
> allow: GET, POST, HEAD, OPTIONS
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run:
>    ```bash
>    curl -s -i -X DELETE https://api.github.com/
>    ```
> 2. **Why it works:** RFC 9110 requires a `405 Method Not Allowed` response to include an `Allow` header listing the methods supported by that target URI. Returning `404` or `500` instead misleads clients into thinking the route doesn't exist or crashed.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: Double-Charging `POST` & Non-Idempotent `Idempotency-Key`
> Diagnose the three critical bugs in this Python FastAPI payment endpoint:
>
> ```python
> from fastapi import FastAPI
>
> app = FastAPI()
> charges = []
>
> @app.get("/charges/refund/{charge_id}")
> def refund_charge(charge_id: str):
>     charges.append({"refund": charge_id})
>     return {"status": "refunded"}
>
> @app.post("/charges")
> def create_charge(amount: int, idempotency_key: str | None = None):
>     # Process payment first, check key later
>     tx = {"id": len(charges) + 1, "amount": amount, "key": idempotency_key}
>     charges.append(tx)
>     return tx
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug 1 (State mutation on `GET`):** `/charges/refund/{charge_id}` mutates state on `GET`, meaning email scanners, browser prefetchers, or crawlers can trigger unsolicited refunds. Use `POST /charges/{charge_id}/refund`.
> 2. **Bug 2 (`idempotency_key` never checked or deduplicated):** Retrying `POST /charges` after a timeout appends duplicate charges every time. Require `Idempotency-Key` in headers, check an atomic store (Redis/Postgres unique constraint) *before* charging, and return the cached response on repeat keys.
> 3. **Bug 3 (Missing `201 Created` + `Location`):** Return `201 Created` with `Location: /charges/{id}` on initial creation.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose an e-commerce checkout API scales **10x** (from 500 to 5,000 orders/minute) over flaky mobile 4G networks without `Idempotency-Key` deduplication or atomic key locking:

1. **Duplicate Charges on Mobile Retries:** When 5% of mobile responses drop after DB commit, client retry loops re-send `POST /v1/charges`, producing ~250 duplicate charges/minute.
2. **Concurrent Race on Same `Idempotency-Key`:** At high concurrency, two retries arriving 5 ms apart both miss an in-memory/non-atomic check and double-charge unless backed by a DB `UNIQUE` constraint or Redis `SET NX` lock.
3. **Trace:** `5,000 POST/min -> 5% Mobile Timeout -> Client Retry -> Missing Atomic Idempotency Lock -> Duplicate Ledger Debits & Chargebacks`.

### When to Use vs. When NOT to Use `PUT` vs. `POST` vs. `PATCH`

| Scenario | Recommended Method | Better Alternative / Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Creating a resource where the server generates the ID (`/orders`) | **`POST`** (+ `Idempotency-Key` + `201 Created`) | **Anti-pattern:** `POST` without `Idempotency-Key` on payment/order endpoints |
| Upserting at a client-known deterministic URI (`/devices/{id}/readings/{ts}`) | **`PUT`** (idempotent full replacement) | **Anti-pattern:** Using `PUT` when you only send 1 of 10 fields (wipes the other 9) |
| Updating 1–2 fields on an existing resource (`{"status": "cancelled"}`) | **`PATCH`** | **Anti-pattern:** Using `GET /orders/42/cancel` (violates safety) |

### Explain Out Loud in 60s (Active Recall)

1. **What is the difference between a *safe* method and an *idempotent* method?**
   <details>
   <summary>Model Answer</summary>

   A **safe** method (`GET`, `HEAD`, `OPTIONS`) promises not to modify server state at all, so browsers and crawlers can prefetch it freely. An **idempotent** method (`PUT`, `DELETE`, plus all safe methods) may modify state, but repeating the identical request $N$ times leaves the server in the exact same state as executing it once.
   </details>

2. **Why is `PUT /users/42` dangerous if a client only sends `{"email": "new@example.com"}`?**
   <details>
   <summary>Model Answer</summary>

   HTTP `PUT` semantics mean wholesale replacement of the resource at `/users/42` with the enclosed representation. Any existing fields omitted from the payload (such as `name` or `roles`) are erased—partial updates belong on `PATCH`.
   </details>

3. **How does `Idempotency-Key` make `POST` safe to retry across unreliable networks?**
   <details>
   <summary>Model Answer</summary>

   The client generates a unique UUID in the `Idempotency-Key` header before sending `POST`. The server stores the key atomically alongside the first response; if the client times out and retries with the same key, the server returns the stored response without re-executing the charge or creation.
   </details>

---

> [!cheatsheet] HTTP Methods & Semantics — Master Cheat Sheet
> ### 1. Method Semantics Matrix
> - **Safe & Idempotent:** `GET`, `HEAD`, `OPTIONS` (read-only)
> - **Unsafe & Idempotent:** `PUT` (full replace at client URI), `DELETE` (remove resource)
> - **Unsafe & Non-Idempotent:** `POST` (create at server URI / process action)
> - **Partial Update:** `PATCH` (modify specific fields)
>
> ### 2. Status Codes & Headers
> - `POST` create → `201 Created` + `Location` | `DELETE` → `204 No Content` | Bad verb → `405 Method Not Allowed` + `Allow`
>
> ### 3. Production API Checklist
> - [ ] Never mutate state in `GET` or `HEAD` handlers
> - [ ] Require `Idempotency-Key` on payment/order `POST` endpoints
> - [ ] Use `PATCH` for partial updates and `PUT` only for full replacements
> - [ ] Return `405` with `Allow` header when a route rejects a method

---

## Interview questions

> [!interview]
> **If `DELETE /items/99` returns `204 No Content` the first time and `404 Not Found` on a retry, is it still idempotent?**  
> Yes. Idempotency is defined by the resulting **server state**, not the HTTP status code. After the first request, item 99 is deleted; after the second request, item 99 is still deleted. Repeating the call $N$ times leaves the system in the exact same state as running it once.

> [!interview]
> **When would you design an ingestion endpoint as `PUT /devices/{id}/readings/{ts}` instead of `POST /readings`?**  
> On unstable IoT or mobile networks where timeouts trigger automatic retries. Because `PUT` uses a client-known deterministic URI and is idempotent, retrying the same reading overwrites the identical record without creating duplicates, whereas `POST /readings` would insert duplicate rows unless you maintain an `Idempotency-Key` store.

> [!interview]
> **Why did an email "unsubscribe" `GET` link cause thousands of users to be unsubscribed automatically?**  
> Corporate email security scanners and browser prefetchers automatically crawl `GET` links to check for malware or speed up navigation. Because RFC 9110 defines `GET` as safe (read-only), mutating state on `GET` causes scanners to trigger deletions/unsubscribes. Destructive actions must use `POST` or `DELETE` behind explicit user submission.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [HTTP Methods, Status Codes, and REST Quiz](/practice/quizzes/http-methods-status-codes-and-rest/).

<details>
<summary><strong>1. Which HTTP methods are both safe and idempotent?</strong></summary>

`GET`, `HEAD`, and `OPTIONS` — they only read state or capabilities, so calling them once or 100 times changes nothing.
</details>

<details>
<summary><strong>2. User 42 has a name and email. A client sends <code>PUT /users/42</code> with only <code>{"email": "new@example.com"}</code>. What should happen?</strong></summary>

`PUT` replaces the entire resource with the sent representation, so the omitted `name` field is erased. Use `PATCH` to update only `email`.
</details>

<details>
<summary><strong>3. What is the conventional response when <code>POST /users</code> creates a new user?</strong></summary>

`201 Created` with a `Location` header pointing to the newly created resource URI (e.g., `Location: /users/43`).
</details>

<details>
<summary><strong>4. Why does a payment API require an <code>Idempotency-Key</code> header on <code>POST /v1/charges</code>?</strong></summary>

Because `POST` is not idempotent: if a network drop hides the `201` response and the client retries, the server uses `Idempotency-Key` to return the cached original result instead of double-charging the card.
</details>

<details>
<summary><strong>5. Which header must a server include when returning <code>405 Method Not Allowed</code>?</strong></summary>

`Allow` (e.g., `Allow: GET, POST`), listing the HTTP methods supported by that endpoint.
</details>

<details>
<summary><strong>6. Why is <code>GET /orders/42/cancel</code> an anti-pattern in REST?</strong></summary>

It violates `GET` safety (crawlers/prefetchers could cancel orders) and puts a verb in the URL instead of modeling a state transition via `PATCH /orders/42` with `{"status": "cancelled"}`.
</details>

---

## Next Step

Now that you have mastered HTTP method semantics and idempotency, proceed to **[04-cors-and-preflight-requests](../04-cors-and-preflight-requests/README.md)** to understand cross-origin browser security, preflight `OPTIONS` handshakes, and credential rules.
