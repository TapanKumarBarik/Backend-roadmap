# Authorization Models: RBAC, ABAC, ReBAC & BOLA/IDOR Defense

<!-- hero: hld -->
**Track 03: Authentication & Authorization · Lesson 7 of 9** · Prerequisites: Auth fundamentals (`00-auth-fundamentals-stateful-vs-stateless`), JWT deep dive (`02-jwt-deep-dive`)

> [!sixty]
> 1. **BOLA (IDOR) is the #1 OWASP API vulnerability.** Checking that a caller is logged in—or even has a role—is not enough; you must verify ownership and tenant isolation on every specific object (`WHERE id = :id AND tenant_id = :tenant_id`).
> 2. **Return `404 Not Found` on cross-tenant or unauthorized objects.** Returning `403 Forbidden` confirms that `record_10493` exists in the database, enabling sequential ID enumeration.
> 3. **RBAC scales well until "role explosion."** Static roles (`admin`, `editor`, `viewer`) work cleanly for standard CRUD, but multiplying regional/feature permutations creates dozens of unmaintainable roles.
> 4. **ABAC handles dynamic context policies.** Attribute-Based Access Control (often evaluated via OPA/Rego) combines subject, resource, action, and environment attributes (clearance, department, VPN IP).
> 5. **ReBAC models hierarchical sharing graphs.** Systems like Google Zanzibar and OpenFGA evaluate relationship tuples (`user:alice` -> `viewer` -> `folder:A` -> `parent` -> `doc:B`) in sub-millisecond graph traversals.

> [!TIP]
> **The Golden Rule:** Authentication confirms identity; Authorization verifies permission. **Deny by default.** Never rely solely on high-level role checks (`is_admin`) when accessing specific data rows: always enforce **Object-Level Authorization** (`WHERE id = :id AND tenant_id = :tenant_id`) to permanently eliminate Broken Object-Level Authorization (BOLA / IDOR)—the #1 threat on the OWASP API Security Top 10.

## Roadmap

Most catastrophic data leaks in production APIs are not broken cryptography—they are missing ownership checks where an authenticated user simply increments an object ID in the URL and reads another tenant's records.

After this lecture you will be able to:
- Compare RBAC, ABAC, and ReBAC (Zanzibar/OpenFGA) and choose the right model as permission complexity grows.
- Prevent Broken Object-Level Authorization (BOLA / IDOR) by scoping every database query to `tenant_id` and `owner_id`.
- Eliminate resource-existence enumeration by returning `404 Not Found` instead of `403 Forbidden` on cross-tenant lookups.
- Implement deny-by-default authorization dependencies and policy evaluators in Go, TypeScript, and Python.

> [!key]
> Never query a multi-tenant resource by primary key alone: enforce deny-by-default policy evaluation plus tenant- and owner-scoped data queries, returning `404` for cross-tenant objects.

---

## 1. Visual Mental Model: The Authorization Decision Function

Every authorization system implements a pure decision function:
$$\text{Decision} = f(\text{Subject}, \text{Action}, \text{Resource}, \text{Environment}) \longrightarrow \{\text{ALLOW}, \text{DENY}\}$$

#### 1a. Policy Decision Point (PDP) Models

```mermaid
flowchart TD
    Req["Subject, Action, Resource"] --> PDP{"PDP Evaluation"}
    PDP --> RBAC["RBAC (Role)"]
    PDP --> ABAC["ABAC (Attr)"]
    PDP --> ReBAC["ReBAC (Graph)"]

    classDef proc fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    class Req,RBAC,ABAC,ReBAC proc;
    class PDP check;
```

#### 1b. Data-Boundary BOLA Defense

```mermaid
flowchart TD
    Policy["Policy Allowed"] --> DB["Scoped Query:\nWHERE id=:id AND tenant_id=:tid"]
    DB --> Found{"Row Found?"}
    Found -- No --> Err["404 / 403 Denied"]
    Found -- Yes --> Ok["200 OK"]

    classDef proc fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef reject fill:#ef4444,stroke:#991b1b,stroke-width:2px,color:#fff;
    classDef success fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    class Policy,DB proc;
    class Found check;
    class Err reject;
    class Ok success;
```

---

## 2. Authorization Models Architectural Matrix

| Model | Decision Basis | Typical Rules | Scalability / Complexity | Best Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **RBAC** (Role-Based) | User's static assigned role (`admin`, `member`, `guest`) | `if user.has_role('finance_admin')` | Simple, fast, but suffers from "role explosion" | Internal tools, SaaS admin panels, standard CRUD |
| **ABAC** (Attribute-Based) | Attributes of Subject, Resource, Action, & Environment | `if user.clearance >= doc.classification AND ip_in_vpn` | Highly expressive, complex policy engine (OPA / Rego) | Banking, healthcare, zero-trust enterprise compliance |
| **ReBAC** (Relationship-Based) | Graph of relationships between subjects and objects | `if user is member_of(org) which owns(folder) which contains(doc)` | Graph traversals, Zanzibar / OpenFGA architecture | Google Docs, GitHub permissions, Notion-style workspaces |

> [!model]
> Think of **RBAC** like a **building badge** (Floor 3 access), **ABAC** like a **security checkpoint** (clearance >= 4 AND inside office hours AND on corporate VPN), and **ReBAC** like a **family tree of sharing** (Alice is an editor of Folder A, which owns Document B). BOLA happens when the guard checks your badge at the lobby door, then hands you *any* safe-deposit box number you ask for.

> [!pitfall]
> **Querying `WHERE id = :id` without `AND tenant_id = :tid`, or returning `403` on cross-tenant IDs.** Unscoped primary-key queries let any logged-in user enumerate sequential IDs across all customers, while returning `403 Forbidden` instead of `404 Not Found` leaks which record IDs exist.

---

## 3. Production War Story: The BOLA / IDOR Medical Record Exfiltration

### The Incident
A telehealth portal provided an endpoint for patients to download their lab results and prescription histories:
`GET /api/v1/patients/{patient_id}/records/{record_id}`

The backend implemented strict JWT authentication. When a user logged in, the handler verified that the JWT was valid and had the scope `"patient"`. However, the handler executed the following raw SQL query:
`SELECT * FROM medical_records WHERE id = record_id;`

A patient noticed that their `record_id` was an auto-incrementing integer (`record_id=10492`). By writing a 5-line bash loop incrementing the integer from `1` to `500000`, the patient downloaded the confidential medical records, diagnoses, and Social Security numbers of **412,000 other patients** across the entire hospital system.

```mermaid
sequenceDiagram
    autonumber
    actor Attacker as Patient 88
    participant API as Telehealth API
    participant DB as Postgres DB

    Attacker->>API: GET /records/10492 (JWT: 88)
    API->>DB: SELECT * WHERE id = 10492
    DB-->>API: Patient 88's Record
    API-->>Attacker: 200 OK

    Note over Attacker,DB: BUG: No ownership check on ID!
    Attacker->>API: GET /records/10493 (JWT: 88)
    API->>DB: SELECT * WHERE id = 10493
    DB-->>API: Patient 99's Record!
    API-->>Attacker: 200 OK (412k leaked)
```

### The Root Cause
1. **Broken Object-Level Authorization (BOLA):** The endpoint verified that the user was *logged in*, but never verified that the logged-in user had permission to read the *specific requested object*.
2. **Unscoped Database Queries:** The database query omitted tenant and user ownership constraints.

### The Verified Fix
- **Enforce Scoped Ownership in Data Layer:** Never fetch an object by primary key alone. Always filter by the authenticated user's ID or tenant ID:
  `SELECT * FROM medical_records WHERE id = :record_id AND patient_id = :authenticated_user_id;`
- **Return 404 on Missing or Unauthorized Records:** If the query returns 0 rows, emit `404 Not Found` rather than `403 Forbidden` to prevent object existence enumeration.

---

## 4. Multi-Language Production Implementation

### Go: Context-Driven Ownership Scoping & RBAC Middleware

```go
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
)

type UserContextKey struct{}

type AuthUser struct {
	ID       string `json:"id"`
	TenantID string `json:"tenant_id"`
	Role     string `json:"role"`
}

type Document struct {
	ID       string `json:"id"`
	TenantID string `json:"tenant_id"`
	OwnerID  string `json:"owner_id"`
	Content  string `json:"content"`
}

var ErrForbidden = errors.New("insufficient permissions")
var ErrNotFound = errors.New("resource not found")

type DocumentRepository struct {
	db *sql.DB
}

// GetScopedDocument strictly prevents BOLA by scoping queries to tenant and ownership
func (r *DocumentRepository) GetScopedDocument(ctx context.Context, docID string, user AuthUser) (*Document, error) {
	var query string
	var args []any

	if user.Role == "admin" {
		// Admin can access any document within their tenant
		query = "SELECT id, tenant_id, owner_id, content FROM documents WHERE id = $1 AND tenant_id = $2"
		args = []any{docID, user.TenantID}
	} else {
		// Regular user can ONLY access documents they personally own
		query = "SELECT id, tenant_id, owner_id, content FROM documents WHERE id = $1 AND tenant_id = $2 AND owner_id = $3"
		args = []any{docID, user.TenantID, user.ID}
	}

	row := r.db.QueryRowContext(ctx, query, args...)
	var doc Document
	err := row.Scan(&doc.ID, &doc.TenantID, &doc.OwnerID, &doc.Content)
	if errors.Is(err, sql.ErrNoRows) {
		// Return 404 to avoid leaking existence
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}

	return &doc, nil
}

func DocumentHandler(repo *DocumentRepository) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user, ok := r.Context().Value(UserContextKey{}).(AuthUser)
		if !ok {
			http.Error(w, `{"error":"unauthenticated"}`, http.StatusUnauthorized)
			return
		}

		docID := strings.TrimPrefix(r.URL.Path, "/v1/documents/")
		doc, err := repo.GetScopedDocument(r.Context(), docID, user)
		if errors.Is(err, ErrNotFound) {
			http.Error(w, `{"error":"not_found"}`, http.StatusNotFound)
			return
		}
		if err != nil {
			http.Error(w, `{"error":"server_error"}`, http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(doc)
	}
}
```

---

### Node.js (TypeScript): Attribute-Based Access Control (ABAC) & BOLA Defense

```typescript
import express, { Request, Response, NextFunction } from 'express';

export interface UserPrincipal {
  id: string;
  tenantId: string;
  department: string;
  clearanceLevel: number;
}

export interface MedicalRecord {
  id: string;
  tenantId: string;
  patientId: string;
  classificationLevel: number;
  data: string;
}

const mockDatabase = new Map<string, MedicalRecord>([
  ['rec_1', { id: 'rec_1', tenantId: 'tenant_nyc', patientId: 'usr_pat_1', classificationLevel: 2, data: 'Blood test normal' }],
  ['rec_2', { id: 'rec_2', tenantId: 'tenant_sfo', patientId: 'usr_pat_2', classificationLevel: 4, data: 'Confidential genetics' }],
]);

const app = express();
app.use(express.json());

// ABAC Policy Evaluator
function evaluatePolicy(user: UserPrincipal, record: MedicalRecord, action: 'read' | 'write'): boolean {
  // Rule 1: Multi-tenant boundary
  if (user.tenantId !== record.tenantId) return false;

  // Rule 2: Object ownership or high clearance
  const isOwner = user.id === record.patientId;
  const hasClearance = user.clearanceLevel >= record.classificationLevel;

  if (action === 'read') {
    return isOwner || hasClearance;
  }
  return isOwner; // Only owner can modify
}

app.get('/v1/records/:recordId', (req: Request, res: Response) => {
  // Simulated authenticated user
  const user: UserPrincipal = {
    id: 'usr_pat_1',
    tenantId: 'tenant_nyc',
    department: 'patients',
    clearanceLevel: 1,
  };

  const recordId = req.params.recordId;
  const record = mockDatabase.get(recordId);

  // Enforce BOLA defense: Return 404 if record doesn't exist OR policy fails
  if (!record || !evaluatePolicy(user, record, 'read')) {
    return res.status(404).json({
      type: 'https://api.example.com/errors/not_found',
      title: 'Not Found',
      status: 404,
      detail: 'The requested record does not exist',
    });
  }

  return res.json(record);
});

app.listen(3000, () => console.log('ABAC Service listening on port 3000'));
```

---

### Python: FastAPI Dependency-Based Object Scoping & Policy Checking

```python
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException, status
from pydantic import BaseModel

app = FastAPI(title="BOLA-Proof Authorization Engine")

class AuthPrincipal(BaseModel):
    user_id: str
    tenant_id: str
    role: str

class OrderEntity(BaseModel):
    id: str
    tenant_id: str
    owner_id: str
    amount_cents: int

# Simulated DB
orders_db: dict[str, OrderEntity] = {
    "ord_101": OrderEntity(id="ord_101", tenant_id="tenant_alpha", owner_id="usr_alice", amount_cents=5000),
    "ord_102": OrderEntity(id="ord_102", tenant_id="tenant_beta", owner_id="usr_bob", amount_cents=12000),
}

# Simulated AuthN
def get_current_user() -> AuthPrincipal:
    return AuthPrincipal(user_id="usr_alice", tenant_id="tenant_alpha", role="member")

# Scoped Object Loader: Enforces BOLA defense before handler execution
def get_authorized_order(
    order_id: str,
    user: Annotated[AuthPrincipal, Depends(get_current_user)],
) -> OrderEntity:
    order = orders_db.get(order_id)
    
    # Check 1: Record existence
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    # Check 2: Tenant isolation
    if order.tenant_id != user.tenant_id:
        # Return 404 to prevent resource existence enumeration!
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    # Check 3: Object-level permission
    if user.role != "admin" and order.owner_id != user.user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access to order denied")

    return order

@app.get("/v1/orders/{order_id}")
async def get_order(
    order: Annotated[OrderEntity, Depends(get_authorized_order)]
):
    return order
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Query Owned Object (Successful Access)
```bash
curl.exe -i http://localhost:8000/v1/orders/ord_101
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "ord_101",
  "tenant_id": "tenant_alpha",
  "owner_id": "usr_alice",
  "amount_cents": 5000
}
```

### Step 2: Attempt Cross-Tenant IDOR / BOLA Access
```bash
curl.exe -i http://localhost:8000/v1/orders/ord_102
```
**Expected Response (Constant 404 Defense):**
```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"detail":"Order not found"}
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: 403 Forbidden vs 404 Not Found in BOLA Defense</b></summary>

**Scenario:** When User A requests `/v1/documents/doc_999` (which belongs to User B), the API responds with `403 Forbidden: You do not own this document`. Why is this considered an information disclosure vulnerability?

**Correct Analysis:** Returning `403 Forbidden` confirms to an attacker that document `doc_999` exists in the database. By sequentially iterating through ID ranges, an attacker can enumerate active customer IDs, invoice numbers, or private user handles. To prevent resource enumeration, the API must return `404 Not Found` whenever a requested resource does not belong to the authenticated caller's tenant.
</details>

<details>
<summary><b>Checkpoint 2: Role Explosion in RBAC Architectures</b></summary>

**Scenario:** A company starts with 3 roles: `admin`, `editor`, and `viewer`. Over two years, customers request custom permissions: "Viewers who can export CSVs", "Editors who cannot delete", "Admins restricted to EMEA region". The system grows to 87 distinct roles and authorization code becomes unmaintainable. What model solves this?

**Correct Analysis:** **Attribute-Based Access Control (ABAC)** or fine-grained permission sets. Instead of hardcoding 87 static role permutations, decouple roles from permissions. Users are assigned granular permissions (`documents:read`, `csv:export`) paired with environmental attributes (region, department, tenant). Policy engines like Open Policy Agent (OPA) evaluate rules dynamically without requiring hundreds of custom roles.
</details>

<details>
<summary><b>Checkpoint 3: Zanzibar and Relationship-Based Access Control (ReBAC)</b></summary>

**Scenario:** In an enterprise document editor, Folder A contains Document B. User Alice is granted "Viewer" permission on Folder A. Why is standard relational RBAC inefficient at resolving whether Alice can view Document B at high scale?

**Correct Analysis:** Deep hierarchical inheritance. In nested folders, finding if Alice has access requires recursive relational SQL joins or repeated table scans across nested parent hierarchies ($O(D)$ tree traversal depth). Systems like Google Zanzibar / OpenFGA model authorization as a directed graph of tuples: `(folder:A#viewer@user:alice)` and `(doc:B#parent@folder:A)`. Authorization decisions use memoized graph reachability algorithms, scaling to trillions of relations with sub-millisecond latencies.
</details>

---

> [!cheatsheet] Authorization Models & BOLA Defense — Master Cheat Sheet
> ### 1. Model Selection Matrix
> - **RBAC:** User → Role (`admin`, `member`) → Permissions. Best for standard CRUD; beware role explosion.
> - **ABAC:** $f(\text{Subject}, \text{Action}, \text{Resource}, \text{Environment})$ via OPA / Rego. Best for compliance & dynamic context.
> - **ReBAC:** Directed tuple graph (`Zanzibar` / `OpenFGA`). Best for nested folders, orgs, and Google-Docs-style sharing.
>
> ### 2. BOLA / IDOR Prevention Rules
> - **Scoped Queries:** Always include `tenant_id` (and `owner_id` for non-admins) in the SQL `WHERE` clause.
> - **Anti-Enumeration:** Return `404 Not Found` when a record is missing OR belongs to another tenant.
> - **Deny by Default:** Reject any request where no explicit allow rule matches.
>
> ### 3. Production Checklist
> - [ ] Never fetch multi-tenant records by primary key `id` alone
> - [ ] Return `404 Not Found` (not `403`) for cross-tenant resource lookups
> - [ ] Centralize authorization checks in repository/dependency layers rather than ad-hoc handler `if` statements
> - [ ] Migrate from RBAC to ABAC or ReBAC before role permutations explode

---

## Interview questions

> [!interview]
> **What is BOLA (Broken Object-Level Authorization / IDOR), and how do you eliminate it structurally?**  
> BOLA occurs when an endpoint verifies that the caller is authenticated (and perhaps has a general role like `patient`), but fails to verify that the caller owns or belongs to the specific requested object ID—allowing them to iterate `/records/10492`, `/records/10493`, etc. You eliminate it structurally by scoping every repository query to `tenant_id` and `owner_id` from the authenticated `Principal`, and returning `404 Not Found` on empty results.

> [!interview]
> **Why should a multi-tenant API return `404 Not Found` instead of `403 Forbidden` when User A requests User B's document ID?**  
> Returning `403 Forbidden` proves to an attacker that the resource ID exists in the database, enabling resource enumeration across tenants. Returning `404 Not Found` makes missing and unauthorized cross-tenant IDs indistinguishable.

> [!interview]
> **How do RBAC, ABAC, and ReBAC differ, and when do you outgrow RBAC?**  
> RBAC maps users to static roles and works well for simple CRUD apps, but suffers from "role explosion" when permissions depend on region, department, or time. ABAC evaluates attributes of the subject, resource, action, and environment (e.g., via OPA) to avoid role permutations. ReBAC (e.g., Google Zanzibar / OpenFGA) models permissions as a relationship graph, solving deep nested inheritance like folders and shared workspaces without expensive recursive SQL joins.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Authorization Models & BOLA Defense Quiz](/practice/quiz/backend-auth-authorization-models/).

<details>
<summary><strong>1. Why is BOLA (IDOR) ranked #1 on the OWASP API Security Top 10?</strong></summary>

Because authentication checks alone do not verify object ownership; forgetting `AND tenant_id = :tid` or `AND owner_id = :uid` in a single query exposes every customer's records to any logged-in user.
</details>

<details>
<summary><strong>2. What should a multi-tenant endpoint return when User A requests an order ID owned by Tenant B?</strong></summary>

`404 Not Found`—identical to a nonexistent ID—so attackers cannot enumerate valid IDs across tenants.
</details>

<details>
<summary><strong>3. What problem does "role explosion" refer to in RBAC?</strong></summary>

Combining multiple dimensions (e.g., region × export × delete × tier) forces teams to create dozens or hundreds of brittle static roles instead of evaluating attributes or relationships.
</details>

<details>
<summary><strong>4. Which authorization model evaluates rules over subject, resource, action, and environment attributes (often using OPA / Rego)?</strong></summary>

Attribute-Based Access Control (ABAC).
</details>

<details>
<summary><strong>5. Why is Relationship-Based Access Control (ReBAC / Zanzibar) preferred over plain SQL RBAC for Google Docs or GitHub-style nested permissions?</strong></summary>

Because nested folder/team inheritance requires expensive recursive SQL joins at scale, whereas ReBAC stores relationship tuples and resolves reachability with memoized graph lookups in sub-millisecond time.
</details>

<details>
<summary><strong>6. What is the "deny by default" principle in authorization design?</strong></summary>

Access is rejected unless an explicit policy rule grants permission—preventing accidental open access when new routes or roles are added.
</details>

---

## Download Printable Reference & Diagrams

Download these notes as a printable PDF, with every diagram and interview questions: [SD-C-016: API Authorization & BOLA](/notes/system-design/SD-C-016.pdf). Each section in one file: [Phase 2, APIs (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf).

---

## Further Reading & Sources

- [OWASP API Security Top 10 — API1: Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)
- [Google Zanzibar: A Global Distributed Authorization System](https://research.google/pubs/pub48190/)
- [Open Policy Agent (OPA) Architecture Documentation](https://www.openpolicyagent.org/docs/latest/)

---

## Next Steps

Advance to the next module:
[../07-securing-auth-in-practice/README.md](../07-securing-auth-in-practice/README.md)
Explore operational security defenses: Timing attacks, Brute-force protection with Redis rate-limiting, Account lockouts, and Credential stuffing mitigations.
