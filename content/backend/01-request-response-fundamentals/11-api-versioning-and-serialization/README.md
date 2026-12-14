# Module 11: API Versioning and Serialization

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 12 of 14** · Prerequisites: [Module 05: HTTP Responses & Status Codes](../05-http-responses-and-status-codes/README.md), [Module 08: Content Negotiation & Compression](../08-content-negotiation-and-compression/README.md), [Module 10: Routing Fundamentals](../10-routing-fundamentals/README.md)

> [!sixty]
> 1. **An API is a binding contract with deployed clients.** You cannot force-upgrade mobile apps overnight—changing field types, nullability, or names without versioning crashes existing installs.
> 2. **URI path versioning (`/api/v1`, `/api/v2`) is the pragmatic default.** It is explicit, trivial to route, and naturally cacheable by CDNs without `Vary` header complexity.
> 3. **Never serialize raw database models directly.** Always map entities into explicit Data Transfer Objects (DTOs) so `password_hash`, `mfa_secret`, and internal IDs never leak over HTTP.
> 4. **Communicate retirements via RFC 8594 headers.** Emit `Deprecation`, `Sunset`, and `Link: <...>; rel="deprecation"` before turning off legacy endpoints.
> 5. **Protobuf tags are permanent.** Binary serialization cuts payloads by 60–80%, but reusing a deleted field tag causes silent wire-level type corruption—always mark old tags `reserved`.

## Roadmap

Every public and internal API evolves over time as database schemas change, mobile clients lag behind releases, and throughput demands shift from human-readable JSON to binary wire formats.

After this lecture you will be able to:
- Compare URI path, custom header, `Accept` content-negotiation, and query parameter versioning strategies.
- Distinguish non-breaking additive changes from breaking schema changes using Postel's Law.
- Isolate database entities from public HTTP contracts using explicit DTOs in Go, Express, and FastAPI.
- Emit RFC 8594 `Deprecation` and `Sunset` headers to manage API lifecycles safely.
- Avoid Protocol Buffers tag-reuse corruption and standardize timestamps with ISO 8601 UTC.

> [!key]
> Protect deployed clients by isolating database models behind explicit DTOs, versioning breaking changes via URI prefixes (`/v1`, `/v2`), and communicating retirements with RFC 8594 `Deprecation` and `Sunset` headers.

---

## Why This Matters

An API is a binding contract between your backend services and downstream consumers (mobile apps, single-page web frontends, third-party partner integrations, and internal microservices). Once a client integrates with your API, **you can no longer freely rename fields or alter data structures** without breaking their application:
* **Contract Evolution:** A routine database schema migration (e.g. splitting `name` into `first_name` and `last_name`) will crash older mobile apps on launch unless isolated behind an API version.
* **Data Sanitization & Leakage:** Without strict serialization schemas (Data Transfer Objects / DTOs), backend handlers frequently dump raw database rows into JSON responses, accidentally exposing `password_hash`, internal billing identifiers, and private user metadata.
* **Wire Efficiency:** High-throughput microservices cannot afford the CPU and payload overhead of redundant JSON strings. Transitioning to binary serialization (Protocol Buffers, Avro, MessagePack) cuts payload size by **60–80%** and accelerates serialization throughput by $5\times$.

> [!NOTE]
> **The Golden Rule:** Follow Postel's Law (*The Robustness Principle*): *"Be conservative in what you send, be liberal in what you accept."* Always use URL path versioning (`/v1`, `/v2`) for public APIs, and communicate retirement schedules using RFC 8594 `Deprecation` and `Sunset` headers.

---

## The Mental Model: Contract Evolution & DTO Serialization Pipeline

```mermaid
flowchart TD
    MobileApp["Legacy Mobile (v1)"] --> V1Router["/api/v1 Router<br/>(+ Deprecation)"]
    WebDashboard["Modern Web (v2)"] --> V2Router["/api/v2 Router"]

    V1Router --> V1DTO["UserV1DTO<br/>name: 'Ada Lovelace'"]
    V2Router --> V2DTO["UserV2DTO<br/>first_name, last_name"]

    V1DTO <--> UserEntity[("User DB Model<br/>id, first, last, password_hash,<br/>mfa_secret, stripe_id")]
    V2DTO <--> UserEntity

    style V1DTO fill:#fef3c7,stroke:#d97706,stroke-width:2px
    style V2DTO fill:#dcfce7,stroke:#16a34a,stroke-width:2px
```

> [!model]
> Think of **DTOs** as **customs checkpoints** at a border: your internal database table is your private warehouse (containing `password_hash`, `mfa_secret`, and internal billing IDs), while each API version (`/v1`, `/v2`) is a separate export manifest that declares *only* the exact fields that client generation is cleared to receive.

> [!pitfall]
> **Changing a field from non-null to `null` in an unversioned endpoint.** To a Python or JS backend developer, returning `"shipping_address": null` feels harmless; to a statically typed Swift/Kotlin mobile app already installed on 500,000 phones, it triggers an immediate crash on launch.

---

## 1. Quick Reference: The 4 Versioning Strategies

| Strategy | Example Request | Pros | Cons & Caveats |
| :--- | :--- | :--- | :--- |
| **URI Path** *(Recommended)* | `GET /api/v1/orders/42` | **Explicit, readable, and highly cacheable** by CDNs. Easiest to route and debug. | Violates strict URI purism (same logical resource has multiple addresses). |
| **Custom Header** | `GET /orders/42`<br>`X-API-Version: 2026-11` | Clean URLs. Enables Stripe-style date-based release versions. | Invisible in browser address bars; requires strict `Vary: X-API-Version` on CDNs. |
| **Accept Header** *(Content Negotiation)* | `GET /orders/42`<br>`Accept: application/vnd.company.v2+json` | Purest REST implementation; aligns with RFC 9110 content negotiation. | Harder to test with curl/browsers; requires complex proxy header routing rules. |
| **Query Parameter** | `GET /orders/42?version=2` | Simple to implement on simple endpoints. | Mixes version contract with resource filtering and query parameters. |

### Communicating Sunsets: RFC 8594 Standards
When retiring older endpoints, do not simply turn them off unannounced. Emit standard HTTP headers:
```http
HTTP/1.1 200 OK
Deprecation: @1794228800
Sunset: Wed, 11 Nov 2026 00:00:00 GMT
Link: <https://api.example.com/docs/migration-v2>; rel="deprecation"
```

---

## 2. Production War Story: The Nullable Field Mobile App Crash

```mermaid
sequenceDiagram
    actor User as 500k Users
    participant App as iOS App (v1.2)
    participant API as Unversioned API

    Note over API: DB migration: address allows NULL
    User->>App: Opens App
    App->>API: GET /api/user/profile
    API-->>App: {"name": "Ada", "address": null}
    Note over App: Swift expects String -> uppercased()!<br/>500k apps crash on launch (48h fix)
```

### The Incident
An unversioned e-commerce API made the `shipping_address` field optional to accommodate digital goods. When a customer with no physical address logged into the mobile application, the API emitted `{"shipping_address": null}`. The native iOS client, compiled against the previous non-null contract, threw an uncaught null-pointer exception on launch. Half a million active users were locked out of the app.

### The Root Cause
The backend team treated the change as a minor bugfix without realizing that **altering field nullability is a breaking change for statically typed mobile clients**. Because the API had no version separation, the team could not alter the behavior of existing client installs.

### The Fix
1. **Preserve backwards compatibility on older versions:** Keep `/v1/user/profile` returning an empty string `""` or omitting the key entirely, while exposing `null` on `/v2/user/profile`.
2. **Implement automated schema validation contracts:** Run contract testing (Pact / OpenAPI diff) in CI/CD to block pull requests that alter existing field types.

---

## 3. Production War Story: The Raw Database Entity Leak

```mermaid
sequenceDiagram
    actor Attacker as Attacker
    participant API as User API
    participant ORM as SQL ORM

    Attacker->>API: GET /api/v1/users/42
    Note over API: db.Users.Find(42) (no DTO!)
    API->>ORM: SELECT * FROM users WHERE id = 42
    ORM-->>API: Full User Row
    API-->>Attacker: 200 OK {id, email,<br/>pwd_hash, mfa_secret}
    Note over Attacker: Steals MFA & password hashes!
```

### The Solution: Explicit DTOs (Data Transfer Objects)
Never serialize database models directly to HTTP responses. Always map database models into explicit public DTO structs:
```go
// NEVER EXPOSE THIS DIRECTLY TO HTTP:
type UserModel struct {
    ID           int
    Email        string
    PasswordHash string
    MFASecret    string
}

// SAFE PUBLIC DTO:
type UserResponseDTO struct {
    ID    int    `json:"id"`
    Email string `json:"email"`
}
```

---

## 4. Multi-Language Implementation: Versioned API Routers & DTOs

### Go (`net/http` & Explicit DTOs)
```go
package main

import (
	"encoding/json"
	"net/http"
)

// Internal Domain Model
type User struct {
	ID           int
	FirstName    string
	LastName     string
	PasswordHash string // Must never leave backend
}

// V1 Response Contract (Legacy single name field)
type UserV1DTO struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

// V2 Response Contract (Modern separated fields)
type UserV2DTO struct {
	ID        int    `json:"id"`
	FirstName string `json:"first_name"`
	LastName  string `json:"last_name"`
}

var sampleUser = User{ID: 101, FirstName: "Grace", LastName: "Hopper", PasswordHash: "secret_hash"}

func userV1Handler(w http.ResponseWriter, r *http.Request) {
	// Set standard deprecation warning
	w.Header().Set("Deprecation", "true")
	w.Header().Set("Sunset", "Fri, 01 Jan 2027 00:00:00 GMT")
	w.Header().Set("Content-Type", "application/json")

	dto := UserV1DTO{
		ID:   sampleUser.ID,
		Name: sampleUser.FirstName + " " + sampleUser.LastName,
	}
	json.NewEncoder(w).Encode(dto)
}

func userV2Handler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	dto := UserV2DTO{
		ID:        sampleUser.ID,
		FirstName: sampleUser.FirstName,
		LastName:  sampleUser.LastName,
	}
	json.NewEncoder(w).Encode(dto)
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/users/profile", userV1Handler)
	mux.HandleFunc("GET /api/v2/users/profile", userV2Handler)
	http.ListenAndServe(":8080", mux)
}
```

### Node.js / Express (Modular Version Routers)
```typescript
import express, { Request, Response } from 'express';

const app = express();

const v1Router = express.Router();
const v2Router = express.Router();

// V1 Endpoint with Deprecation Headers
v1Router.get('/user', (req: Request, res: Response) => {
  res.setHeader('Deprecation', 'true');
  res.setHeader('Sunset', 'Wed, 31 Dec 2026 23:59:59 GMT');
  res.json({
    id: 42,
    name: 'Margaret Hamilton' // Old combined representation
  });
});

// V2 Endpoint with Clean DTO
v2Router.get('/user', (req: Request, res: Response) => {
  res.json({
    id: 42,
    first_name: 'Margaret',
    last_name: 'Hamilton' // New granular representation
  });
});

app.use('/api/v1', v1Router);
app.use('/api/v2', v2Router);

app.listen(3000, () => console.log('Versioned API running on 3000'));
```

### Python (FastAPI with Pydantic DTO Isolation)
```python
from fastapi import FastAPI, APIRouter, Response
from pydantic import BaseModel, ConfigDict

app = FastAPI()

# 1. Pydantic DTOs enforce field serialization boundaries
class UserV1Response(BaseModel):
    id: int
    name: str

class UserV2Response(BaseModel):
    id: int
    first_name: str
    last_name: str

v1_router = APIRouter(prefix="/v1")
v2_router = APIRouter(prefix="/v2")

@v1_router.get("/user", response_model=UserV1Response)
def get_user_v1(response: Response):
    response.headers["Deprecation"] = "true"
    response.headers["Sunset"] = "Fri, 01 Jan 2027 00:00:00 GMT"
    return {"id": 1, "name": "Alan Turing"}

@v2_router.get("/user", response_model=UserV2Response)
def get_user_v2():
    return {"id": 1, "first_name": "Alan", "last_name": "Turing"}

app.include_router(v1_router, prefix="/api")
app.include_router(v2_router, prefix="/api")
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Query Different Versions on the Same API
Test how production endpoints maintain distinct contracts across versions:

```bash
# Query v1 (legacy combined format):
curl -s -i https://jsonplaceholder.typicode.com/users/1 | grep -E "(name|username)"

# Observe sunset headers on deprecated APIs:
curl -s -I https://api.github.com/ | grep -iE "(deprecation|sunset)"
```

### Exercise 2: Compare JSON vs. Binary Protobuf Serialization
Inspect wire size differences between JSON and Protocol Buffers:
* A JSON payload with 50 fields: ~**1,850 bytes**
* The equivalent Protobuf binary message: ~**420 bytes** (**>75% wire reduction**)

---

## Practice Labs & Active Recall

> [!exercise]
> **Guided Lab 1: Breaking vs. Non-Breaking Contract Audit**
>
> **Inputs:** Your `/api/v1/orders/{id}` endpoint currently returns:
> ```json
> {
>   "order_id": 1092,
>   "status": "paid",
>   "total_cents": 4999,
>   "created_at": "2026-11-09T19:30:00Z"
> }
> ```
> Product asks for four changes:
> 1. Add optional `"currency": "USD"` to the JSON response.
> 2. Change `"order_id"` from integer `1092` to string `"ord_1092"`.
> 3. Rename `"total_cents"` to `"amount_cents"`.
> 4. Add a new optional query parameter `?include_items=true` (defaults to `false`).
>
> **Expected Output:** Classify each change as **Safe in `/v1`** or **Requires `/v2`** and state why.
>
> <details>
> <summary><strong>Solution</strong></summary>
>
> 1. **Add `"currency": "USD"`:** **Safe in `/v1`.** Compliant clients follow the Tolerant Reader pattern and ignore unknown JSON keys.
> 2. **Change `"order_id"` from `int` to `string`:** **Requires `/v2`.** Statically typed clients (Swift, Kotlin, Go, TypeScript) will fail JSON deserialization.
> 3. **Rename `"total_cents"` to `"amount_cents"`:** **Requires `/v2`** (unless you temporarily emit *both* fields in `/v1` during a deprecation window).
> 4. **Add optional `?include_items=true` defaulting to `false`:** **Safe in `/v1`.** Existing callers omit the param and receive the exact same response shape.
> </details>

> [!exercise]
> **Guided Lab 2: Designing a Safe Sunset & Migration Header Set**
>
> **Inputs:** You are retiring `GET /api/v1/users/profile` on January 1, 2027 at midnight UTC, and the migration guide lives at `https://api.example.com/docs/v2-migration`.
>
> **Expected Output:** Write the exact HTTP/1.1 response headers for `GET /api/v1/users/profile` following RFC 8594.
>
> <details>
> <summary><strong>Solution</strong></summary>
>
> ```http
> HTTP/1.1 200 OK
> Content-Type: application/json; charset=utf-8
> Deprecation: @1798761600
> Sunset: Fri, 01 Jan 2027 00:00:00 GMT
> Link: <https://api.example.com/docs/v2-migration>; rel="deprecation"
> ```
> Automated SDKs and API gateways can inspect `Deprecation` and `Sunset` to surface warnings in logs and dashboards months before `/v1` returns `410 Gone`.
> </details>

> [!exercise]
> **Spot the Bug: Protobuf Evolution & Raw ORM Leak**
>
> Inspect these two snippets from a service upgrade:
> ```protobuf
> // v1/user.proto
> message User {
>   int64 id = 1;
>   string email = 2;
>   string role = 3;
> }
>
> // v2/user.proto (edited in place!)
> message User {
>   int64 id = 1;
>   string phone_number = 2; // Replaced unused email
>   string role = 3;
> }
> ```
> And in the REST gateway:
> ```python
> @app.get("/api/v2/users/{user_id}")
> def get_user(user_id: int, db: Session = Depends(get_db)):
>     return db.query(UserORM).filter(UserORM.id == user_id).first()
> ```
> Identify **both** critical bugs and write the fixed versions.
>
> <details>
> <summary><strong>Fix</strong></summary>
>
> 1. **Protobuf Tag Reuse Bug:** Protobuf sends numeric field tags (`1`, `2`, `3`), not field names. Reassigning tag `2` from `email` to `phone_number` causes older services to read `phone_number` as `email`. **Fix:** Mark tag `2` as `reserved 2; reserved "email";` and assign `phone_number = 4;`.
> 2. **Raw ORM Serialization Leak:** Returning `UserORM` directly without `response_model=UserV2Response` serializes every column on the database table (including `password_hash`, `mfa_secret`, etc.). **Fix:** Add `response_model=UserV2Response` (or explicitly map to a Pydantic DTO) so only allowlisted fields leave the process.
> </details>

### What Breaks at 10x Scale? & Trace

* **At 1x (500 RPS, 200-byte JSON):** JSON `Marshal`/`Unmarshal` takes ~0.05 ms per request; network egress is ~100 KB/s. JSON is completely fine.
* **At 10x (50,000 RPS internal service-to-service mesh, 1,850-byte JSON):** JSON serialization burns ~25–35% of total CPU cores parsing repeated field keys (`"created_at"`, `"customer_id"`), and egress hits ~92 MB/s.
* **Request Trace (Protobuf Upgrade):**
  1. Internal gRPC services switch from JSON to Protobuf (`~420 bytes` vs `~1,850 bytes`, **>75% wire reduction**).
  2. CPU spent on serialization drops by **~5x**, and network bandwidth drops by **>4x**.
  3. Public browser/partner edge remains on `/api/v1` and `/api/v2` JSON DTOs for human debuggability.

### When to Use vs. When NOT to Use

| Strategy / Format | When to Use | When NOT to Use |
| :--- | :--- | :--- |
| **URI Path (`/api/v1/`)** | Public REST APIs, CDN-cached GETs, easy debugging | When strict REST purists forbid versioned URIs |
| **Custom Header (`X-API-Version`)** | Date-based rolling versions (e.g., Stripe) with CDN `Vary` | Browser-only links or teams without `Vary` discipline |
| **JSON + Explicit DTOs** | Public web/mobile APIs, browser debugging, third-party webhooks | Ultra-high-throughput internal microservice meshes |
| **Protobuf / gRPC** | Internal microservice-to-microservice RPCs, mobile telemetry | Public browser APIs without a gRPC-Web/JSON gateway |

### Explain Out Loud in 60s

<details>
<summary><strong>Prompt 1: Why must you never return an ORM database model directly from an API handler?</strong></summary>

Database models contain sensitive columns like `password_hash`, `mfa_secret`, and internal billing IDs, and they couple your public API contract to your internal database schema. If you return the ORM object directly, adding a column or renaming a table can either leak secrets to attackers or break every mobile client. Mapping to an explicit DTO acts as a strict allowlist and decouples DB migrations from API versions.
</details>

<details>
<summary><strong>Prompt 2: What is the difference between a breaking and non-breaking API change?</strong></summary>

A non-breaking change lets existing clients keep working untouched—for example, adding a new optional response field or an optional query parameter with a backward-compatible default. A breaking change alters what existing clients expect: renaming or removing fields, changing a field's type or nullability (e.g., string to `null`), or changing status codes. Breaking changes require a new API version (`/v2`).
</details>

<details>
<summary><strong>Prompt 3: Why are Protobuf field numbers (`= 1`, `= 2`) sacred?</strong></summary>

Unlike JSON, Protocol Buffers does not send field names over the wire—only the numeric field tag and wire type. If you delete `email = 2` and reuse tag `2` for `phone = 2`, older services still reading tag `2` as `email` will silently store phone numbers into the email column. Always mark retired tags as `reserved` and allocate a new tag number.
</details>

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The Non-Breaking vs. Breaking Change Test</strong></summary>

**Scenario:** You need to update an active production API currently consumed by 200,000 mobile app users. 
Which of the following changes can be safely made **without** releasing a new `/v2` API version?

1. Renaming `created_date` to `created_at`.
2. Changing the type of `order_id` from an integer (`1092`) to a UUID string (`"9f8a-..."`).
3. Adding a new optional field `"loyalty_tier": "gold"` to the JSON response.
4. Changing an existing endpoint from returning `200 OK` to returning `301 Moved Permanently`.

**Answer:**
**Only Change 3 (Adding a new optional field) is non-breaking.**

* Changes 1 and 2 break statically typed client parsers that expect the exact old field names and types.
* Change 4 breaks older client libraries that do not automatically follow redirects on mutation requests.
* Change 3 adheres to Postel's Law and the "Tolerant Reader" pattern: compliant JSON deserializers ignore unexpected or unrecognized new fields, allowing old clients to continue functioning without modification.
</details>

<details>
<summary><strong>Question 2: Standardizing Timestamps in APIs</strong></summary>

**Scenario:** A developer serializes timestamps using their local machine format:
`{"created_at": "11/09/2026 07:30 PM"}`
Clients in London, Tokyo, and New York complain that events appear 8 hours off and sorting breaks.

What is the universal international standard for API timestamp serialization?

**Answer:**
**ISO 8601 UTC format with explicit offset or 'Z' timezone indicator (RFC 3339).**

Example: `2026-11-09T19:30:00Z` or `2026-11-09T19:30:00.000+00:00`.

* Timestamps must **always be stored and serialized in UTC**.
* The ISO 8601 format is strictly lexicographically sortable as plain strings (`YYYY-MM-DDTHH:MM:SSZ`), unambiguous across all international locales, and parseable by standard date libraries in every programming language without locale configuration.
</details>

<details>
<summary><strong>Question 3: Protobuf Field Numbering Trap</strong></summary>

**Scenario:** In a Protocol Buffers schema, a developer updates:
```protobuf
// OLD:
message User {
    string name = 1;
    string email = 2;
}

// NEW:
message User {
    string full_name = 1; // Renamed
    string phone = 2;     // Replaced email with phone!
}
```
What catastrophic error will occur when older microservices communicate with updated services?

**Answer:**
**Severe data corruption and type confusion.**

Protocol Buffers **does not transmit field names across the wire**; it transmits only the numeric tag field identifier (`1`, `2`, `3`). 

When an updated service sends a `User` message, field `2` contains a phone number (`"+1-555-0199"`). When an older service reads field `2`, it assumes tag `2` is the user's `email`. The older service will store the phone number directly into the user's email field without any serialization error. 

In Protocol Buffers, field tags must **never be reused**. When deprecating a field, tag it as `reserved 2;` so the tag can never be reassigned.
</details>

---

## Interview questions

> [!interview]
> **What are the trade-offs between URI path versioning (`/v1/orders`) and header versioning (`X-API-Version`)?**  
> URI path versioning is explicit, trivial to inspect in logs/curl, and works out-of-the-box with CDN path-based caching. Header versioning keeps URLs cleaner and supports date-based releases (like Stripe), but requires `Vary: X-API-Version` on every cacheable response and makes browser/curl testing less transparent.

> [!interview]
> **How do you evolve an API without breaking 500,000 existing mobile app installs?**  
> Keep `/v1` DTOs strictly backward-compatible (never rename fields, change types, or flip non-null fields to `null` in place). Make additive optional changes in `/v1`, introduce breaking changes in `/v2`, emit RFC 8594 `Deprecation` and `Sunset` headers on `/v1`, and enforce OpenAPI/Pact contract tests in CI.

> [!interview]
> **When would you choose Protocol Buffers over JSON, and what is the #1 schema evolution rule?**  
> Choose JSON for public web/mobile APIs where human readability and browser tooling matter; choose Protobuf for high-throughput internal service-to-service meshes where 60–80% smaller payloads and ~5x faster serialization reduce CPU and network costs. Never reuse a deleted Protobuf field tag—always mark it `reserved`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question API Versioning & Serialization Quiz](/practice/quizzes/backend-rr-api-versioning-serialization/).

<details>
<summary><strong>1. Which change to an active `/v1` JSON response is non-breaking?</strong></summary>

Adding a new optional field (e.g., `"loyalty_tier": "gold"`). Renaming fields, changing types, or flipping non-null strings to `null` are all breaking changes.
</details>

<details>
<summary><strong>2. Why should timestamps always be serialized as ISO 8601 UTC (`2026-11-09T19:30:00Z`)?</strong></summary>

It eliminates timezone ambiguity across regions, parses cleanly without locale settings, and is lexicographically sortable as a plain string.
</details>

<details>
<summary><strong>3. Which RFC 8594 headers announce that an API version is scheduled for retirement?</strong></summary>

`Deprecation` (timestamp or boolean), `Sunset` (HTTP-date when the endpoint will stop working), and `Link: <url>; rel="deprecation"`.
</details>

<details>
<summary><strong>4. What security risk occurs when a handler returns a raw SQL/ORM model directly?</strong></summary>

Sensitive internal columns (such as `password_hash`, `mfa_secret`, or internal billing IDs) are serialized into the HTTP JSON response.
</details>

<details>
<summary><strong>5. Why does reusing a deleted Protobuf tag (`= 2`) corrupt data across services?</strong></summary>

Protobuf sends numeric tags rather than field names on the wire, so older services decode the new field's bytes as the old field. Always mark deleted tags `reserved`.
</details>

<details>
<summary><strong>6. What extra HTTP header is required if you version an API using a custom request header (`X-API-Version`) behind a CDN?</strong></summary>

`Vary: X-API-Version`, so the CDN caches separate responses per API version instead of serving a `v1` response to a `v2` client.
</details>

---

> [!cheatsheet] API Versioning & Serialization — Master Cheat Sheet
> ### 1. Versioning Strategies
> - **URI Path (`/api/v1/`):** Default for public APIs; explicit, curl-friendly, CDN-cacheable.
> - **Custom Header (`X-API-Version`):** Clean URIs, requires `Vary: X-API-Version` on CDNs.
> - **Sunset Lifecycle (RFC 8594):** Emit `Deprecation`, `Sunset`, and `Link: ...; rel="deprecation"`.
>
> ### 2. Serialization & Evolution Rules
> - **Postel's Law:** Conservative in what you send, liberal in what you accept.
> - **DTO Isolation:** Never serialize raw DB/ORM models; map to explicit public DTOs.
> - **Timestamps:** Always store and serialize in ISO 8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`).
> - **Protobuf:** ~60–80% smaller than JSON; **never reuse field tags** (`reserved 2;`).
>
> ### 3. Production Checklist
> - [ ] Map every DB entity through an explicit DTO (`ResponseModel` / `struct`)
> - [ ] Keep additive changes in `/v1`; isolate type/nullability/rename changes in `/v2`
> - [ ] Add `Deprecation` and `Sunset` headers before retiring any endpoint
> - [ ] Run OpenAPI diff or Pact contract tests in CI to catch accidental breaks

---

## Free PDF Notes

Download the notes for each video on this page as a printable PDF, with every diagram and interview question: [SD-C-006: API Versioning Without Breaking Clients](https://backendroadmap.com/notes/system-design/SD-C-006.pdf), [SD-C-023: API Backward Compatibility](https://backendroadmap.com/notes/system-design/SD-C-023.pdf). Each section in one file: [Phase 2, APIs (PDF)](https://backendroadmap.com/notes/system-design/Phase2_APIs_Notes.pdf).

---

## Next Step

Now that you have mastered API versioning, deprecation lifecycle, and serialization boundaries, proceed to **[12-cdn-and-edge-caching](../12-cdn-and-edge-caching/README.md)** to master edge points of presence (PoPs), Anycast routing, Origin Shielding, and CDN cache invalidation.
