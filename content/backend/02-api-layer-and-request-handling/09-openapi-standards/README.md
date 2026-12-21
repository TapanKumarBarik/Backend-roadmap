# Module 09: OpenAPI Standards

<!-- hero: hld -->
**Track 02: API Layer & Request Handling · Lesson 10 of 11** · Prerequisites: RESTful architecture & CRUD (`07-crud-deep-dive`, `08-restful-architecture-and-best-practices`)

> [!sixty]
> 1. **OpenAPI 3.1 is a machine-readable API contract.** Unlike wikis or Notion docs that drift within weeks, an OAS 3.1 spec drives interactive docs (Swagger/Redoc), typed SDKs, mocks, and gateway checks from one source of truth.
> 2. **Run `oasdiff -fail-on-breaking` in CI/CD.** Automated contract diffing blocks PRs that silently rename fields (`customer_id` → `account_id`), drop enum values, or break downstream SDKs.
> 3. **Use Spec-First + Prism mocks for parallel team delivery.** Merging `openapi.yaml` on Day 1 lets frontend/mobile teams build against a live `prism mock` server while backend teams implement the API concurrently.
> 4. **OpenAPI 3.1 aligns 100% with JSON Schema 2020-12.** Replace legacy 3.0 `nullable: true` with standard type arrays (`type: ["string", "null"]`) and `examples: [...]` arrays.
> 5. **Enforce contracts at compile time or runtime.** Tools like `oapi-codegen` (Go), `zod-to-openapi` (TS), and FastAPI/Pydantic (Python) eliminate manual sync between code and spec.

## Roadmap

Hand-written API docs drift immediately, blocking frontend teams for weeks and causing `$2.4M` production billing crashes when a backend engineer silently renames a JSON field.

After this lecture you will be able to:
- Author and read an OpenAPI 3.1 YAML contract (`info`, `servers`, `paths`, `components.schemas`, `securitySchemes`).
- Choose between **Spec-First** (multi-team/public APIs with Prism mocks) and **Code-First** (FastAPI / Zod) workflows.
- Prevent breaking schema drift in CI/CD using `oasdiff -fail-on-breaking`.
- Generate type-safe server interfaces (`oapi-codegen`) and typed client SDKs (`openapi-generator-cli`).

> [!key]
> Treat your OpenAPI 3.1 spec as executable code—gate every PR with automated breaking-change diffing (`oasdiff`) so no silent field rename ever reaches production.

## Why This Matters

Every architectural decision from modules 00–08—path parameter constraints, request bodies, error schemas, status codes, and HTTP verbs—represents a **binding contract** between your backend service and downstream consumers.

Hand-written documentation (wikis, Notion pages, Google Docs) drifts out of date within weeks of deployment. The **OpenAPI Specification (OAS 3.1)** provides a formal, language-agnostic, machine-readable standard describing every facet of your API:
* **Zero Documentation Drift:** Interactive documentation (Swagger UI, Redoc) is compiled dynamically from code annotations or strict schema contracts.
* **Automated Client SDK Generation:** Frontend and mobile teams generate fully typed TypeScript, Swift, Kotlin, and Go SDKs in seconds using `openapi-generator-cli`, eliminating manual fetch calls and handwritten type interfaces.
* **Parallel Frontend/Backend Development:** By adopting a **Contract-First** workflow, engineering teams agree on the OpenAPI contract upfront. Frontend developers mock the API using tools like Prism while backend engineers implement the services concurrently.

> [!TIP]
> **The Golden Rule:** Treat your OpenAPI specification as code. Run automated **OpenAPI Diff checks in CI/CD** to detect and block unintentional breaking schema changes (e.g. removed fields or altered types) before code is merged to main.

---

## The Mental Model: The OpenAPI Ecosystem Lifecycle

```mermaid
flowchart TD
    Contract["OpenAPI 3.1 Spec (openapi.yaml)"] --> Dev
    Contract --> Ops
    subgraph Dev["Dev & Testing"]
        direction TB
        Doc["1. Docs (Swagger)"] ~~~ SDK["2. SDKs (TS / Go)"] ~~~ Mock["3. Mocks (Prism)"]
    end
    subgraph Ops["Runtime & CI"]
        direction TB
        GW["4. Gateway Check"] ~~~ CI["5. CI (oasdiff)"]
    end

    style Contract fill:#e0e7ff,stroke:#6366f1,stroke-width:2px
    style Dev fill:#dcfce7,stroke:#22c55e,stroke-width:2px
    style Ops fill:#fef3c7,stroke:#f59e0b,stroke-width:2px
```

> [!model]
> Think of an OpenAPI 3.1 spec like **architectural blueprints with an automated building inspector**: frontend, mobile, and backend contractors all build simultaneously from the same blueprint (`openapi.yaml` + Prism mock), and `oasdiff` in CI is the inspector that refuses sign-off if anyone moves a load-bearing wall (`customer_id`) without a versioned plan.

> [!pitfall]
> **Relying on manual docs or shipping without `oasdiff` in CI.** Hand-written Notion docs go stale immediately, and renaming a response field or making an optional field required without automated contract diffing breaks compiled client SDKs in production.

---

## 1. Quick Reference: Core Anatomy of an OpenAPI 3.1 Document

```yaml
openapi: 3.1.0                    # Standard Specification Version
info:
  title: Production Order API
  version: 2.1.0                  # Your Application API Version
  description: High-throughput idempotent ordering and checkout service.
servers:
  - url: https://api.example.com/v1
    description: Production Cluster
paths:
  /orders/{id}:
    get:
      summary: Retrieve Order by ID
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: integer
      responses:
        "200":
          description: Order found successfully
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/OrderResponse'
        "404":
          description: Order not found
components:
  schemas:
    OrderResponse:
      type: object
      required: [id, status, amount]
      properties:
        id:
          type: integer
        status:
          type: string
          enum: [pending, paid, cancelled]
        amount:
          type: number
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
security:
  - bearerAuth: []
```

### Key Upgrades in OpenAPI 3.1 (JSON Schema 2020-12 Alignment)
* **True Nullable Arrays:** Replaced the legacy `nullable: true` flag with standardized JSON Schema type arrays: `type: ["string", "null"]`.
* **Standardized Examples:** Replaced single `example` strings with robust `examples: [...]` arrays.
* **Mutual Exclusivity:** Supports `prefixItems` for tuple definitions and full JSON Schema validation keywords.

---

## 2. Production War Story: The Silent Schema Drift Breaking Enterprise Billing

```mermaid
sequenceDiagram
    actor Cron as Partner Billing Cron
    participant API as Order API
    participant DB as Postgres DB

    Note over API: Renamed 'customer_id' -> 'account_id'<br/>without updating OpenAPI spec!
    Cron->>API: GET /v1/orders/10294
    API-->>Cron: 200 OK {"account_id": "cust_882"}
    Note over Cron: SDK reads client.customer_id.upper()<br/>AttributeError! $2.4M billing halted!
```

### The Incident
At the end of the fiscal quarter, an enterprise B2B partner reported that their automated reconciliation pipeline crashed with null-pointer exceptions, failing to process \$2.4M in accounts-receivable invoices.

### The Root Cause
A backend engineer refactored an internal entity, renaming `customer_id` to `account_id` in the API output. Because the team used hand-written documentation and had no automated contract diffing in their GitHub Actions CI pipeline, the pull request was merged without warning. The partner's statically typed client SDK (compiled against the old OpenAPI contract) failed immediately upon encountering the missing field.

### The Fix
Implement automated **OpenAPI Breaking Change Detection** in CI/CD using `oasdiff`:
```bash
# In GitHub Actions:
oasdiff -base openapi-main.yaml -revision openapi-pr.yaml -fail-on-breaking
```
If a developer renames a field, deletes an enum value, or alters a status code, the CI pipeline fails automatically, preventing breaking changes from reaching staging or production.

---

## 3. Production War Story: The 3-Week Frontend Blocker

```mermaid
sequenceDiagram
    participant FE as Frontend Team
    participant BE as Backend Team
    participant Prism as Prism Mock Server

    Note over FE,BE: Spec-First Parallel Workflow
    BE->>FE: Day 1: Merge openapi.yaml
    FE->>Prism: prism mock openapi.yaml
    Note over FE: Builds 100% UI against live mock
    Note over BE: Builds DB & API against same spec
    Note over FE,BE: Day 14: Swap URL -> 0 integration bugs!
```

### The Solution: Contract-First Architecture
* **The Antipattern:** Writing backend code first, allowing the backend framework to auto-generate a spec after 3 weeks of work, while frontend teams wait.
* **The Production Fix:** Design the `openapi.yaml` contract on Day 1. Run **Prism** (`npx @stoplight/prism-cli mock openapi.yaml`) to instantly generate a local HTTP mock server that emits valid dummy data. Both teams code concurrently in parallel, cutting feature delivery cycles by **60%**.

---

## 4. Multi-Language Implementation: Contract Generation & Validation

### Go (`oapi-codegen` Type-Safe Handlers)
In Go, `oapi-codegen` generates strict interface contracts directly from the OpenAPI YAML file:

```go
package main

import (
	"encoding/json"
	"net/http"
)

// Auto-generated types from openapi.yaml
type OrderResponse struct {
	Id     int    `json:"id"`
	Status string `json:"status"`
	Amount float64 `json:"amount"`
}

// Auto-generated ServerInterface forces compile-time contract compliance
type ServerInterface interface {
	GetOrdersId(w http.ResponseWriter, r *http.Request, id int)
}

type Server struct{}

func (s *Server) GetOrdersId(w http.ResponseWriter, r *http.Request, id int) {
	resp := OrderResponse{
		Id:     id,
		Status: "paid",
		Amount: 99.50,
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}
```

### Node.js / TypeScript (Generating OpenAPI 3.1 via Zod)
```typescript
import { z } from 'zod';
import { extendZodWithOpenApi, OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);
const registry = new OpenAPIRegistry();

// Define schema with Zod & OpenAPI metadata
const UserSchema = registry.register(
  'User',
  z.object({
    id: z.number().openapi({ example: 42 }),
    email: z.string().email().openapi({ example: 'ada@example.com' }),
    role: z.enum(['admin', 'member']).openapi({ example: 'member' }),
  })
);

// Register Path Contract
registry.registerPath({
  method: 'get',
  path: '/users/{id}',
  summary: 'Get user by ID',
  responses: {
    200: {
      description: 'User details',
      content: { 'application/json': { schema: UserSchema } },
    },
  },
});

// Generate OpenAPI 3.1 Document dynamically:
const generator = new OpenApiGeneratorV31(registry.definitions);
export const openApiDoc = generator.generateDocument({
  openapi: '3.1.0',
  info: { title: 'User Service', version: '1.0.0' },
});
```

### Python (FastAPI Metadata & OpenAPI Customization)
```python
from fastapi import FastAPI, Path, status
from pydantic import BaseModel, Field

app = FastAPI(
    title="Enterprise Order API",
    version="3.1.0",
    description="Mission-critical ordering service adhering to OpenAPI 3.1 specifications.",
    openapi_url="/api/v1/openapi.json", # Machine-readable spec
    docs_url="/docs",                   # Swagger UI
    redoc_url="/redoc",                 # Redoc Documentation
)

class OrderDTO(BaseModel):
    id: int = Field(..., example=101, description="Unique 64-bit Order ID")
    sku: str = Field(..., example="DESK-MAT-01")
    total: float = Field(..., gt=0, example=29.99)

@app.get(
    "/orders/{order_id}",
    response_model=OrderDTO,
    status_code=status.HTTP_200_OK,
    summary="Fetch an existing order",
    tags=["Orders"],
    responses={
        404: {"description": "The specified order ID was not found"},
        401: {"description": "Bearer token missing or expired"},
    }
)
async def get_order(
    order_id: int = Path(..., description="The integer ID of the target order", ge=1)
):
    return {"id": order_id, "sku": "DESK-MAT-01", "total": 29.99}
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Extract Machine-Readable OpenAPI Schema via `curl`
Fetch the complete JSON OpenAPI contract from any running FastAPI service:

```bash
curl -s http://localhost:8000/api/v1/openapi.json | jq .paths
```
**Look for:** Every path, method, schema definition, and validation boundary.

### Exercise 2: Generate a TypeScript Client in 5 Seconds
Run the official OpenAPI Generator CLI to produce a fully typed client library:

```bash
npx @openapitools/openapi-generator-cli generate \
  -i http://localhost:8000/api/v1/openapi.json \
  -g typescript-axios \
  -o ./client-sdk
```
**Outcome:** Generates typed TypeScript interfaces (`OrderDTO.ts`) and API methods (`OrdersApi.ts`) with zero manual coding.

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: Spec-First vs. Code-First Selection</strong></summary>

**Scenario:** When should an engineering organization adopt a **Spec-First** approach (writing YAML contracts before code) versus a **Code-First** approach (writing Pydantic/Zod models and generating specs)?

**Answer:**
* **Adopt Spec-First when:**
  * Multiple independent teams (Frontend, iOS, Android, Backend) or external third-party partners need to coordinate on an API. Spec-First allows mock servers to run immediately, enabling teams to build in parallel.
  * Public-facing commercial APIs (e.g. Stripe, Twilio) where contracts must undergo legal and architectural reviews before coding begins.
* **Adopt Code-First when:**
  * Rapid prototyping in small, co-located teams using typed frameworks (FastAPI, NestJS). Code-First eliminates YAML synchronization overhead because the running code **is** the contract source of truth.
</details>

<details>
<summary><strong>Question 2: OpenAPI 3.0 vs 3.1 Nullable Standards</strong></summary>

**Scenario:** In OpenAPI 3.0, an optional string was defined as:
```yaml
type: string
nullable: true
```
How is this modeled in OpenAPI 3.1, and why was the change made?

**Answer:**
**In OpenAPI 3.1, it is defined using JSON Schema 2020-12 type arrays:**
```yaml
type: [string, "null"]
```
OpenAPI 3.0 diverged from the official JSON Schema standard by inventing custom keywords like `nullable: true`. This caused widespread incompatibility between JSON Schema validation engines and OpenAPI parsers. OpenAPI 3.1 fully embraced JSON Schema 2020-12, allowing complete interoperability between schema validators (like Pydantic and AJV) and the OpenAPI specification.
</details>

<details>
<summary><strong>Question 3: Automated Contract Drift Detection</strong></summary>

**Scenario:** How does automated contract testing in CI/CD prevent breaking changes from reaching production?

**Answer:**
**By running semantic schema comparisons against the previous release.**

During pull request builds, tools like `oasdiff` or `prism` compare the newly generated OpenAPI spec against the production spec (`main` branch). 

If the comparison engine detects a **breaking change** (such as removing a field, renaming an enum, making an optional field required, or removing an endpoint), the CI check fails with a non-zero exit code, physically blocking the pull request from being merged.
</details>

---

> [!cheatsheet] OpenAPI Standards — Master Cheat Sheet
> ### 1. OpenAPI 3.1 Upgrades (JSON Schema 2020-12)
> - **Nullable Types:** `type: ["string", "null"]` (replaces OpenAPI 3.0 `nullable: true`).
> - **Examples & Tuples:** `examples: [...]` arrays and `prefixItems` for tuple schemas.
>
> ### 2. Spec-First vs. Code-First
> - **Spec-First:** Write `openapi.yaml` on Day 1 → run `prism mock` for frontend/mobile → implement with `oapi-codegen` (best for multi-team/public APIs).
> - **Code-First:** Generate `openapi.json` from FastAPI/Pydantic or `zod-to-openapi` (best for small, fast-moving teams).
>
> ### 3. Production Checklist
> - [ ] CI runs `oasdiff -base openapi-main.yaml -revision openapi-pr.yaml -fail-on-breaking`
> - [ ] `securitySchemes` (`bearerAuth` / JWT) and `401`/`404`/`422` responses are explicitly declared
> - [ ] Client SDKs are generated from the spec (`openapi-generator-cli`), never hand-typed
> - [ ] Frontend teams mock unbuilt endpoints with `prism mock openapi.yaml`

---

## Interview questions

> [!interview]
> **When should a team choose Spec-First vs. Code-First OpenAPI development?**  
> Choose **Spec-First** when multiple independent teams (Web, iOS, Android, Backend) or external partners need to build in parallel or review contracts upfront—merging `openapi.yaml` on Day 1 lets frontend teams run `prism mock` immediately. Choose **Code-First** (FastAPI, NestJS, `zod-to-openapi`) for small, co-located teams prototyping rapidly where maintaining separate YAML would slow iteration.

> [!interview]
> **How do you prevent a backend refactor (like renaming `customer_id` to `account_id`) from silently breaking partner SDKs in production?**  
> Treat the OpenAPI spec as a CI-enforced contract using `oasdiff -base openapi-main.yaml -revision openapi-pr.yaml -fail-on-breaking`. Any breaking change—removing/renaming fields, narrowing enums, or adding required request fields—fails the PR build before it can merge.

> [!interview]
> **What changed between OpenAPI 3.0 and OpenAPI 3.1 regarding nullable fields?**  
> OpenAPI 3.0 invented a non-standard `nullable: true` keyword that diverged from JSON Schema. OpenAPI 3.1 achieved 100% alignment with **JSON Schema 2020-12**, replacing `nullable: true` with standard type arrays (`type: ["string", "null"]`) so tools like Pydantic and AJV interoperate natively.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question OpenAPI Standards Quiz](/practice/quiz/backend-api-openapi-standards/).

<details>
<summary><strong>1. How is a nullable string represented in OpenAPI 3.1 vs. OpenAPI 3.0?</strong></summary>

OpenAPI 3.1 uses JSON Schema 2020-12 type arrays (`type: ["string", "null"]`) instead of OpenAPI 3.0's `nullable: true`.
</details>

<details>
<summary><strong>2. What tool blocks PRs that introduce breaking API schema changes in CI/CD?</strong></summary>

`oasdiff` (e.g., `oasdiff -base openapi-main.yaml -revision openapi-pr.yaml -fail-on-breaking`).
</details>

<details>
<summary><strong>3. How does Prism (`@stoplight/prism-cli`) unblock frontend teams in a Spec-First workflow?</strong></summary>

It spins up a local HTTP mock server directly from `openapi.yaml` that validates requests and returns schema-compliant dummy responses before the backend is built.
</details>

<details>
<summary><strong>4. What does `oapi-codegen` generate for Go backends from an OpenAPI YAML file?</strong></summary>

Strongly-typed request/response structs and a `ServerInterface` that enforces compile-time contract compliance on handlers.
</details>

<details>
<summary><strong>5. In FastAPI, what endpoint serves the machine-readable OpenAPI JSON contract by default (or via `openapi_url`)?</strong></summary>

`/openapi.json` (or custom `openapi_url="/api/v1/openapi.json"`), alongside `/docs` (Swagger UI) and `/redoc`.
</details>

<details>
<summary><strong>6. Name three breaking changes that `oasdiff -fail-on-breaking` catches before merge.</strong></summary>

Renaming or removing a response field, deleting an enum value, making an optional request field required, or removing an endpoint/status code.
</details>

---

## Free PDF Notes

Download these notes as a printable PDF, with every diagram and interview question: [SD-C-022: API Contracts & OpenAPI](/notes/system-design/SD-C-022.pdf). Each section in one file: [Phase 2, APIs (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf).

---

## Next Step

Now that you have mastered OpenAPI specifications, contract testing, and schema documentation, proceed to the **[10-capstone-project](../10-capstone-project/README.md)** to build and validate the complete Production API Layer and Request Handling engine synthesizing all 10 modules.
