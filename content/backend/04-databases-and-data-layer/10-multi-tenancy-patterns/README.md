# Multi-Tenancy Patterns: Database-per-Tenant, Schemas & Postgres RLS

<!-- hero: hld -->
**Track 04: Databases & Data Layer · Lesson 11 of 12** · Prerequisites: [03-schema-design-and-indexing](../03-schema-design-and-indexing/README.md), [07-query-optimization-and-connection-pooling](../07-query-optimization-and-connection-pooling/README.md)

> [!sixty]
> 1. **Never rely solely on developers remembering `WHERE tenant_id = :id`.** Enforce tenant isolation in the PostgreSQL kernel using Row-Level Security (`ENABLE` + `FORCE ROW LEVEL SECURITY`).
> 2. **Always use `FORCE ROW LEVEL SECURITY` and a non-superuser role.** Table owners and superusers silently bypass RLS policies unless `FORCE` is set and the app connects as a restricted `app_user`.
> 3. **Use `SET LOCAL` inside a transaction—never bare `SET`—with PgBouncer.** `SET LOCAL app.current_tenant = $1` resets automatically at `COMMIT`/`ROLLBACK` so Tenant A's context never leaks onto Tenant B's pooled transaction.
> 4. **Schema-per-tenant hits a catalog wall past ~1,000 tenants.** Thousands of schemas bloat `pg_class`/`pg_attribute` and turn migrations into multi-hour lock storms; use Shared Table + RLS for scale and DB-per-tenant for enterprise whales.
> 5. **Put `tenant_id` first in composite indexes and cap noisy neighbors.** Composite indexes `(tenant_id, status, created_at)` keep RLS scans fast, while `SET LOCAL statement_timeout = '3000ms'` isolates rogue tenants.

> [!TIP]
> **The Golden Rule:** Never rely solely on application developers remembering to append `WHERE tenant_id = :id` to every query. In shared-table multi-tenancy, enforce **PostgreSQL Row-Level Security (RLS)** with `FORCE ROW LEVEL SECURITY`. This pushes tenant isolation into the database engine kernel itself, guaranteeing that an accidental missing filter returns only the active tenant's rows.

## Roadmap

A single omitted `AND tenant_id = ?` in a shared B2B SaaS database can leak thousands of competitor records in one HTTP response.

After this lecture you will be able to:
- Compare Shared Table + RLS, Schema-per-Tenant, and Database-per-Tenant across isolation, scale, and migration cost.
- Configure PostgreSQL Row-Level Security (`ENABLE` + `FORCE ROW LEVEL SECURITY`) with `USING` and `WITH CHECK` policies.
- Inject tenant context safely under PgBouncer transaction pooling using `SET LOCAL app.current_tenant = $1`.
- Prevent noisy-neighbor outages and catalog bloat using leading `tenant_id` indexes, `statement_timeout`, and hybrid whale tiering.

> [!key]
> Default to Shared Table + PostgreSQL RLS (`FORCE ROW LEVEL SECURITY` + `SET LOCAL` + `tenant_id`-first indexes) for scalable SaaS isolation, reserving Database-per-Tenant for regulated enterprise whales.

---

## 1. Visual Mental Model: Multi-Tenancy Architectures

B2B SaaS architectures trade off operational complexity against physical isolation:

```mermaid
flowchart LR
    Root{"Multi-Tenancy\nModel"}
    Root --> Shared["1. Shared Table + RLS\n100k+ tenants, lowest cost"]
    Root --> Schema["2. Schema-per-Tenant\nDegrades >1k schemas"]
    Root --> DB["3. DB-per-Tenant\nHIPAA / FinTech whales"]

    classDef shared fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef schema fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef db fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;

    class Shared shared;
    class Schema schema;
    class DB db;
```

> [!model]
> Think of **PostgreSQL Row-Level Security (RLS)** like **keycard-gated floors in a shared office tower**: every tenant shares the same building plumbing (one schema, one connection pool, one migration), but the elevator (`SET LOCAL app.current_tenant`) physically refuses to open any floor other than your own—even if a receptionist forgets to check your badge (`WHERE tenant_id = ...`).

> [!pitfall]
> **Connecting as the table owner/superuser or using bare `SET` instead of `SET LOCAL` with PgBouncer.** Superusers silently bypass RLS unless `FORCE ROW LEVEL SECURITY` and a non-owner role are used, while bare `SET` leaks Tenant A's session variable onto Tenant B's next pooled transaction.

---

## 2. Multi-Tenancy Architecture Comparison Matrix

| Pattern | Isolation Strength | Operational Overhead | Max Scale (Tenants) | Blast Radius of Code Bug |
| :--- | :--- | :--- | :--- | :--- |
| **Shared Table + RLS** | High (Engine kernel enforced) | **Lowest** (1 schema, 1 migration, 1 pool) | 100,000+ tenants | Minimal (RLS blocks cross-tenant reads even if `WHERE` is omitted) |
| **Schema-per-Tenant** | High (Namespace separation) | Moderate (Migrations run across all schemas) | ~1,000 schemas per DB | Contained to schema unless cross-schema join is made |
| **Database-per-Tenant** | **Absolute** (Physical separation) | **Highest** (N databases, N connection pools) | 50 to 500 enterprise tenants | Zero cross-tenant data access possible |

---

## 3. Production War Story: The Missing WHERE Clause Enterprise Leak

### The Incident
A healthcare compliance SaaS managed incident reporting across 250 enterprise hospitals using a shared PostgreSQL database. A developer shipped a new analytics feature with the following query:

```sql
-- Intended: SELECT * FROM incidents WHERE tenant_id = 'hosp_nyc' AND status = 'OPEN';
-- Shipped Bug:
SELECT * FROM incidents WHERE status = 'OPEN' ORDER BY created_at DESC;
```

The developer forgot to append `AND tenant_id = :current_tenant`. When the Chief Compliance Officer of Hospital A logged into their dashboard, the UI rendered **open malpractice investigations and patient data from 250 competing hospital networks**.

The incident triggered mandatory HIPAA breach notifications, a \$3,500,000 regulatory investigation, and an immediate halt to all new customer onboarding.

```mermaid
sequenceDiagram
    autonumber
    actor AdminA as Hospital A Officer
    participant API as SaaS API
    participant DB as Shared Postgres

    AdminA->>API: GET /v1/incidents?status=OPEN
    Note over API: Missing "AND tenant_id = :id"!
    API->>DB: SELECT * FROM incidents WHERE status='OPEN'
    DB-->>API: Returns rows for Hospitals A, B, C, D...
    API-->>AdminA: Leaks 4,200 competitor records!
    Note over AdminA: Catastrophic HIPAA Breach!
```

### The Root Cause
1. **Developer-Dependent Security:** Tenant isolation was enforced solely through manual application-level SQL filtering (`WHERE tenant_id = ?`).
2. **Missing Defense-in-Depth:** The database engine was not configured with kernel-level boundaries to prevent human coding error.

### The Verified Fix
- **PostgreSQL Row-Level Security (RLS):**
  ```sql
  ALTER TABLE incidents ENABLE ROW LEVEL SECURITY;
  ALTER TABLE incidents FORCE ROW LEVEL SECURITY;

  CREATE POLICY tenant_isolation_policy ON incidents
    FOR ALL
    USING (tenant_id = current_setting('app.current_tenant', true))
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true));
  ```
- **Session Context Injection:** On every checkout from the connection pool, execute `SET LOCAL app.current_tenant = :tenant_id;`. Even if a developer writes `SELECT * FROM incidents;`, PostgreSQL automatically injects the tenant filter at the storage engine level.

---

## 3.5 Production Anti-Patterns & Pitfalls

| Anti-Pattern / Mistake | Production Symptom | Verified Fix |
| :--- | :--- | :--- |
| **Connecting as Superuser / Table Owner** | Postgres bypasses RLS policies silently, exposing all tenants | Execute `FORCE ROW LEVEL SECURITY` and connect as a non-owner `app_user` role. |
| **Using `SET` Instead of `SET LOCAL` with PgBouncer** | Tenant A's session variable leaks onto Tenant B's pooled transaction | Always use `SET LOCAL app.current_tenant = $1` inside an explicit `BEGIN...COMMIT`. |
| **Missing Leading `tenant_id` in Composite Indexes** | Queries scan rows across all tenants before RLS filters them out | Put `tenant_id` **first** in every composite index: `(tenant_id, status, created_at)`. |
| **Scaling Schema-per-Tenant Past 1,000+ Tenants** | `pg_class` catalog bloat, multi-hour migrations, high connection RAM | Use **Shared Table + RLS** for >1,000 tenants; reserve DB-per-tenant for whales. |
| **Unbounded Noisy-Neighbor Queries** | One tenant's un-indexed report saturates 100% CPU for all tenants | Enforce `SET LOCAL statement_timeout = '3000ms'` + per-tenant API rate limits. |

---

## 4. Multi-Language Production Implementation: Postgres RLS Integration

### Go: PostgreSQL Row-Level Security Transaction Wrapper

```go
package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"

	_ "github.com/lib/pq"
)

type TenantRepository struct {
	db *sql.DB
}

// WithTenantTransaction sets the session context variable for Postgres RLS
func (r *TenantRepository) WithTenantTransaction(ctx context.Context, tenantID string, fn func(tx *sql.Tx) error) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// Inject tenant context into PostgreSQL session (SET LOCAL restricts to current tx)
	setTenantQuery := fmt.Sprintf("SET LOCAL app.current_tenant = %s", pqQuoteLiteral(tenantID))
	if _, err := tx.ExecContext(ctx, setTenantQuery); err != nil {
		return fmt.Errorf("failed to set tenant RLS context: %w", err)
	}

	if err := fn(tx); err != nil {
		return err
	}

	return tx.Commit()
}

func pqQuoteLiteral(s string) string {
	return "'" + strings.ReplaceAll(s, "'", "''") + "'"
}
```

---

### Node.js (TypeScript): Tenant-Isolated Middleware with Row-Level Security

```typescript
import { Pool, PoolClient } from 'pg';
import { Request, Response, NextFunction } from 'express';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function withTenantContext<T>(
  tenantId: string,
  operation: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    
    // Set RLS session variable for current transaction
    await client.query('SET LOCAL app.current_tenant = $1', [tenantId]);

    const result = await operation(client);
    
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Handler execution
export async function listIncidentsHandler(req: Request, res: Response) {
  const tenantId = (req as any).tenantId; // Resolved from JWT/session

  const incidents = await withTenantContext(tenantId, async (client) => {
    // NOTICE: Query omits "WHERE tenant_id = ..."!
    // Postgres RLS automatically filters rows to ONLY this tenant!
    const query = 'SELECT id, title, status FROM incidents WHERE status = $1';
    const result = await client.query(query, ['OPEN']);
    return result.rows;
  });

  res.json({ incidents });
}
```

---

### Python: FastAPI Dependency-Injected Postgres RLS Session

```python
import asyncpg
from typing import Annotated
from fastapi import FastAPI, Depends, Header, HTTPException
from pydantic import BaseModel

app = FastAPI(title="RLS Multi-Tenancy API")
db_pool: asyncpg.Pool = None

@app.on_event("startup")
async def startup():
    global db_pool
    db_pool = await asyncpg.create_pool("postgresql://postgres:pass@localhost:5432/saas_db")

def get_tenant_id(x_tenant_id: Annotated[str, Header()]) -> str:
    if not x_tenant_id:
        raise HTTPException(status_code=400, detail="Missing X-Tenant-ID header")
    return x_tenant_id

@app.get("/v1/incidents")
async def get_incidents(tenant_id: Annotated[str, Depends(get_tenant_id)]):
    async with db_pool.acquire() as conn:
        async with conn.transaction():
            # Inject tenant context into PostgreSQL RLS engine
            await conn.execute("SET LOCAL app.current_tenant = $1", tenant_id)

            # RLS ensures zero cross-tenant row leakage
            rows = await conn.fetch("SELECT id, title, status FROM incidents")
            return [dict(r) for r in rows]
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Query Incidents as Tenant Alpha
```bash
curl.exe -i http://localhost:8000/v1/incidents \
  -H "X-Tenant-ID: tenant_alpha"
```
**Expected Response (Only Tenant Alpha records returned by RLS):**
```http
HTTP/1.1 200 OK
Content-Type: application/json

[
  {"id": 1, "title": "Alpha Server Crash", "status": "OPEN"}
]
```

### Step 2: Query Incidents as Tenant Beta
```bash
curl.exe -i http://localhost:8000/v1/incidents \
  -H "X-Tenant-ID: tenant_beta"
```
**Expected Response (Only Tenant Beta records returned by RLS):**
```http
HTTP/1.1 200 OK
Content-Type: application/json

[
  {"id": 2, "title": "Beta Network Degraded", "status": "OPEN"}
]
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: Why FORCE ROW LEVEL SECURITY is Mandatory</b></summary>

**Scenario:** A DBA enables RLS on a table: `ALTER TABLE orders ENABLE ROW LEVEL SECURITY;`. The backend application connects to PostgreSQL as the database owner/superuser `postgres`. When a query runs without a tenant ID, all tenant records are returned. Why did RLS fail to apply?

**Correct Analysis:** Superuser / Table Owner Bypass. By default in PostgreSQL, table owners and superusers bypass all Row-Level Security policies. To enforce that RLS applies even to the table owner, you must explicitly execute: **`ALTER TABLE orders FORCE ROW LEVEL SECURITY;`**. Additionally, production applications should connect using a dedicated non-superuser role (e.g. `app_user`) that has zero bypass privileges.
</details>

<details>
<summary><b>Checkpoint 2: The Schema-per-Tenant Migration Scalability Wall</b></summary>

**Scenario:** A B2B startup chooses Schema-per-Tenant. At 3,000 customers, running a database migration takes 4 hours and PostgreSQL starts throwing memory allocation warnings on connection startup. Why?

**Correct Analysis:** PostgreSQL Catalog Bloat and Cache Contention. In PostgreSQL, each table in each schema consumes entries in internal system catalogs (`pg_class`, `pg_attribute`). With 3,000 schemas each having 50 tables, the database manages 150,000 distinct tables! System catalog queries degrade, connection startup RAM explodes, and running schema migrations sequentially across 3,000 schemas requires hours of DDL locks. For large tenant counts ($>1,000$), shared tables with RLS scale vastly better.
</details>

<details>
<summary><b>Checkpoint 3: Noisy Neighbor Protection in Multi-Tenant Databases</b></summary>

**Scenario:** In a shared multi-tenant database, Tenant A runs an un-indexed reporting query that consumes 95% of database CPU for 10 minutes. Tenants B through Z experience severe query timeouts. How do you prevent one tenant from degrading others?

**Correct Analysis:** Resource Isolation & Hybrid Tiering. First, enforce strict statement timeouts on application connections (`SET statement_timeout = '3000'`). Second, implement query concurrency limits per tenant in the application or API gateway. Third, for large enterprise "whale" customers with high volume, migrate them to an isolated **dedicated database instance (Database-per-Tenant)** while keeping smaller standard tier customers on the shared RLS database.
</details>

---

## Further Reading & Sources

- [PostgreSQL Documentation: Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [AWS Architecture: SaaS Storage Strategies](https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/storage-layer.html)
- [Multi-Tenant Data Architecture Guide](https://martinfowler.com/articles/patterns-of-distributed-systems/)

---

> [!cheatsheet] Multi-Tenancy Patterns — Master Cheat Sheet
> ### 1. Model Selection Ladder
> - **Shared Table + RLS:** 100k+ tenants, 1 schema, 1 migration, 1 pool; kernel-enforced isolation.
> - **Schema-per-Tenant:** Degrades past ~1,000 schemas due to `pg_class` catalog bloat and N-schema migrations.
> - **Database-per-Tenant:** Physical isolation for 50–500 HIPAA/FinTech enterprise whales.
>
> ### 2. Bulletproof Postgres RLS Recipe
> - `ALTER TABLE t ENABLE ROW LEVEL SECURITY;` + `ALTER TABLE t FORCE ROW LEVEL SECURITY;`
> - Connect as non-owner `app_user` role (never `postgres` superuser).
> - Inside `BEGIN ... COMMIT`: `SET LOCAL app.current_tenant = $1;`
> - Lead every composite index with `tenant_id`: `(tenant_id, status, created_at)`.
>
> ### 3. Multi-Tenancy Checklist
> - [ ] Enable and `FORCE` RLS on every shared multi-tenant table with a non-superuser app role
> - [ ] Use `SET LOCAL` (never `SET`) inside transactions so PgBouncer never leaks tenant context
> - [ ] Put `tenant_id` first in every composite index to avoid cross-tenant scans
> - [ ] Enforce `SET LOCAL statement_timeout = '3000ms'` to contain noisy neighbors

---

## Interview questions

> [!interview]
> **Why did enabling RLS (`ENABLE ROW LEVEL SECURITY`) still leak all tenants' rows when the app connected as `postgres`?**  
> Table owners and superusers bypass RLS policies by default in PostgreSQL. You must also run `ALTER TABLE ... FORCE ROW LEVEL SECURITY` and connect the application using a dedicated non-superuser role (`app_user`).

> [!interview]
> **Why must you use `SET LOCAL app.current_tenant = $1` instead of `SET app.current_tenant = $1` behind PgBouncer?**  
> In PgBouncer `transaction` pooling mode, the physical connection is handed to another client after `COMMIT`. A session-level `SET` persists on that backend connection and leaks Tenant A's identity to Tenant B's next request, whereas `SET LOCAL` is scoped strictly to the current transaction.

> [!interview]
> **Why does Schema-per-Tenant hit a wall around 1,000–3,000 customers in PostgreSQL?**  
> Every table in every schema adds rows to `pg_class` and `pg_attribute` (3,000 schemas x 50 tables = 150,000 tables), bloating system catalogs and connection startup memory while turning every schema migration into a multi-hour loop across thousands of schemas.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Multi-Tenancy Patterns Quiz](/practice/quiz/backend-db-multi-tenancy-patterns/).

<details>
<summary><strong>1. Which multi-tenancy model scales to 100,000+ tenants with a single schema and connection pool?</strong></summary>

**Shared Table + PostgreSQL Row-Level Security (RLS)**.
</details>

<details>
<summary><strong>2. What two commands are required so RLS applies even if the table owner queries the table?</strong></summary>

`ALTER TABLE t ENABLE ROW LEVEL SECURITY;` followed by `ALTER TABLE t FORCE ROW LEVEL SECURITY;` (plus connecting as a non-superuser role).
</details>

<details>
<summary><strong>3. Why is <code>SET LOCAL</code> mandatory instead of <code>SET</code> when injecting <code>app.current_tenant</code>?</strong></summary>

`SET LOCAL` resets automatically when the transaction commits or rolls back, preventing cross-tenant context leakage across PgBouncer pooled connections.
</details>

<details>
<summary><strong>4. Why should <code>tenant_id</code> be the leading column in composite indexes on RLS-protected tables?</strong></summary>

Without `tenant_id` first, queries scan matching rows across *all* tenants before RLS filters them out. Putting `tenant_id` first jumps straight to the active tenant's subtree.
</details>

<details>
<summary><strong>5. How do you protect a shared RLS database from one noisy-neighbor tenant running a 10-minute unindexed report?</strong></summary>

Enforce `SET LOCAL statement_timeout = '3000ms'`, apply per-tenant API rate limits, and move high-volume enterprise whales to dedicated Database-per-Tenant instances.
</details>

<details>
<summary><strong>6. What does the <code>WITH CHECK (...)</code> clause on a Postgres RLS policy enforce?</strong></summary>

While `USING (...)` filters existing rows on `SELECT`/`UPDATE`/`DELETE`, `WITH CHECK (...)` validates newly inserted or updated rows so a tenant cannot write rows belonging to another `tenant_id`.
</details>

---

## Next Steps

Advance to the Step 4 Capstone:
[../11-capstone-project/README.md](../11-capstone-project/README.md)
Build the complete production Data Layer Subsystem integrating ACID transactions, row locking, connection pooling, and multi-tenant RLS.
