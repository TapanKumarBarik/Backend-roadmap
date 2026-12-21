# Querying and Joins: Relational Algebra & Query Execution Order

<!-- hero: hld -->
**Track 04: Databases & Data Layer · Lesson 3 of 12** · Prerequisites: [00-relational-vs-non-relational](../00-relational-vs-non-relational/README.md), [01-acid-and-cap-theorem](../01-acid-and-cap-theorem/README.md)

> [!sixty]
> 1. **SQL executes in logical order, not lexical order.** The engine evaluates `FROM` -> `JOIN` -> `WHERE` -> `GROUP BY` -> `HAVING` -> `SELECT` -> `DISTINCT` -> `ORDER BY` -> `LIMIT`, which explains why `WHERE` cannot reference `SELECT` aliases or aggregates.
> 2. **Putting right-table filters in `WHERE` breaks `LEFT JOIN`.** Filtering `o.status = 'COMPLETED'` in `WHERE` discards `NULL`-padded rows and silently turns a `LEFT JOIN` into an `INNER JOIN`; keep right-table conditions in `ON`.
> 3. **Joining two `1:N` child tables causes row multiplication.** Joining `subscriptions` (3 rows) and `support_tickets` (4 rows) produces 12 Cartesian rows per customer and inflates `SUM()` by 3x–4x; pre-aggregate each child in a CTE first.
> 4. **Three-valued logic makes `NOT IN` brittle with `NULL`.** A single `NULL` inside a `NOT IN (...)` subquery makes the entire predicate evaluate to `UNKNOWN`, returning zero rows—prefer `NOT EXISTS`.
> 5. **Window functions and `LATERAL` joins replace awkward self-joins.** Use `DENSE_RANK() OVER (...)` for rankings without collapsing rows, and `LEFT JOIN LATERAL (... LIMIT 1)` for Top-N per group.

> [!TIP]
> **The Golden Rule:** SQL is written declaratively, but executed procedurally. Always understand the **Logical Query Processing Order** (`FROM` $\rightarrow$ `JOIN` $\rightarrow$ `WHERE` $\rightarrow$ `GROUP BY` $\rightarrow$ `HAVING` $\rightarrow$ `SELECT` $\rightarrow$ `ORDER BY` $\rightarrow$ `LIMIT`). Never put right-table filters in the `WHERE` clause of a `LEFT JOIN` unless you intend to convert it into an `INNER JOIN`, and always watch for **row multiplication** distorting aggregates.

## Roadmap

Most SQL correctness bugs—overbilled invoices, missing zero-order customers, and empty `NOT IN` results—come from reading SQL top-to-bottom instead of following the engine's execution pipeline.

After this lecture you will be able to:
- Trace any SQL query through the 8-step logical execution order from `FROM`/`JOIN` through `LIMIT`.
- Choose the right join type (`INNER`, `LEFT`, `FULL`, `CROSS`, `LATERAL`) and place predicates in `ON` vs. `WHERE` accurately.
- Prevent Cartesian row-multiplication bugs in multi-table aggregations using pre-aggregated CTEs.
- Avoid SQL three-valued logic traps in `NOT IN` subqueries and write Top-N per group queries with `LATERAL` and window functions.

> [!key]
> Reason about SQL in logical execution order (`FROM` -> `WHERE` -> `GROUP BY` -> `HAVING` -> `SELECT` -> `ORDER BY` -> `LIMIT`), pre-aggregate independent `1:N` branches before joining, and use `NOT EXISTS` instead of `NOT IN` when `NULL`s are possible.

---

## 1. Visual Mental Model: The Logical SQL Execution Pipeline

The database engine processes SQL clauses in a strict mathematical sequence that differs fundamentally from how the query is written:

#### Phase 1: Source & Grouping (Steps 1–4)

```mermaid
flowchart TD
    Step1["1. FROM / JOIN: Build row set"] --> Step2["2. WHERE: Filter rows"]
    Step2 --> Step3["3. GROUP BY: Bucket rows"]
    Step3 --> Step4["4. HAVING: Filter groups"]

    classDef stage fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    class Step1,Step2,Step3,Step4 stage;
```

#### Phase 2: Projection, Sorting & Slicing (Steps 5–8)

```mermaid
flowchart TD
    Step5["5. SELECT: Project & window"] --> Step6["6. DISTINCT: Deduplicate"]
    Step6 --> Step7["7. ORDER BY: Sort rows"]
    Step7 --> Step8["8. LIMIT: Slice window"]

    classDef stage fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef final fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    class Step5,Step6,Step7 stage;
    class Step8 final;
```

> [!model]
> Think of the **SQL execution pipeline** as an **assembly line**: `FROM`/`JOIN` builds the raw parts tray, `WHERE` tosses defective individual parts, `GROUP BY` packs parts into boxes, `HAVING` discards whole boxes, `SELECT` labels what goes on the manifest, and `ORDER BY`/`LIMIT` sorts and ships the top N boxes.

> [!pitfall]
> **Joining two independent `1:N` child tables before aggregating.** Joining `customers` to both `subscriptions` and `support_tickets` in one flat query creates a Cartesian product between the children, silently multiplying every `SUM()` and `COUNT()`.

---

## 2. Relational Join Taxonomy & Behavior

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Relational Join Types                           │
├─────────────────────┬──────────────────────────────────────────────────┤
│ Join Type           │ Behavior & Result Grain                          │
├─────────────────────┼──────────────────────────────────────────────────┤
│ INNER JOIN          │ Returns only rows with a match in BOTH tables    │
│ LEFT (OUTER) JOIN   │ Returns ALL rows from left, nulls for missing    │
│ RIGHT (OUTER) JOIN  │ Returns ALL rows from right, nulls for missing   │
│ FULL (OUTER) JOIN   │ Returns all rows from both tables, with nulls    │
│ CROSS JOIN          │ Unconditional Cartesian product (L * R rows)     │
│ LATERAL JOIN        │ Subquery evaluated per left row (correlated loop)│
└─────────────────────┴──────────────────────────────────────────────────┘
```

### The Critical Trap: `ON` vs `WHERE` in a `LEFT JOIN`

```sql
-- TRAP: Moving right-table condition into WHERE converts LEFT JOIN into INNER JOIN!
SELECT c.name, o.id, o.status
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'COMPLETED';  -- BUG: Eliminates customers with ZERO orders!

-- CORRECT: Keep filter in the ON clause to preserve customers without completed orders
SELECT c.name, o.id, o.status
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'COMPLETED';
```

---

## 3. Production War Story: The Row Multiplication Billing Disaster

### The Incident
A SaaS accounting platform generated end-of-month invoice summaries for corporate clients. A backend developer wrote a query to compute total billable subscription revenue and total hours of customer support usage:

```sql
SELECT 
    c.id, 
    c.name, 
    SUM(s.monthly_price_cents) AS total_subscription_revenue,
    SUM(t.logged_hours) AS total_support_hours
FROM customers c
LEFT JOIN subscriptions s ON s.customer_id = c.id
LEFT JOIN support_tickets t ON t.customer_id = c.id
GROUP BY c.id, c.name;
```

A customer had 3 active subscriptions and 4 support tickets. 
1. Joining `subscriptions` produced 3 rows.
2. Joining `support_tickets` multiplied those 3 rows by 4 tickets, resulting in **12 rows** for that single customer!
3. `SUM(monthly_price_cents)` summed the subscription prices 4 times instead of once.
4. `SUM(logged_hours)` summed the ticket hours 3 times instead of once.
5. Invoices were sent to 1,400 customers overbilling them by \$1,200,000, triggering an emergency weekend billing freeze.

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Backend Reporting Query
    participant DB as Postgres Engine

    Note over DB: Customer 1 has 3 Subscriptions ($100 each) and 4 Tickets (2h each)
    Dev->>DB: Execute naive double LEFT JOIN query
    Note over DB: Join 1: 1 Customer x 3 Subscriptions = 3 intermediate rows<br/>Join 2: 3 rows x 4 Tickets = 12 Cartesian rows!
    Note over DB: SUM(monthly_price) evaluates over 12 rows -> $1,200!<br/>Actual subscription cost was $300!
    DB-->>Dev: Overbilled by 400%!
```

### The Root Cause
**Row Multiplication across Independent One-to-Many Relationships:** Joining multiple child tables (`1:N` subscriptions and `1:N` tickets) creates a Cartesian product between the children, corrupting sum aggregates.

### The Verified Fix
- **Aggregate in Separate Common Table Expressions (CTEs):** Pre-aggregate each child table before joining:
```sql
WITH sub_totals AS (
    SELECT customer_id, SUM(monthly_price_cents) AS total_subscription_revenue
    FROM subscriptions
    GROUP BY customer_id
),
ticket_totals AS (
    SELECT customer_id, SUM(logged_hours) AS total_support_hours
    FROM support_tickets
    GROUP BY customer_id
)
SELECT 
    c.id, 
    c.name, 
    COALESCE(s.total_subscription_revenue, 0) AS total_revenue,
    COALESCE(t.total_support_hours, 0) AS total_hours
FROM customers c
LEFT JOIN sub_totals s ON s.customer_id = c.id
LEFT JOIN ticket_totals t ON t.customer_id = c.id;
```

---

## 4. Multi-Language Production Implementation

### Go: Advanced Query with CTE Pre-Aggregation

```go
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"log/slog"
	"net/http"
	"time"

	_ "github.com/lib/pq"
)

type CustomerBillingSummary struct {
	CustomerID      int64  `json:"customer_id"`
	CustomerName    string `json:"customer_name"`
	RevenueCents    int64  `json:"revenue_cents"`
	SupportHours    int64  `json:"support_hours"`
}

type BillingRepository struct {
	db *sql.DB
}

// GetBillingSummaries uses CTEs to prevent row multiplication bugs
func (r *BillingRepository) GetBillingSummaries(ctx context.Context, tenantID string) ([]CustomerBillingSummary, error) {
	query := `
		WITH sub_totals AS (
			SELECT customer_id, SUM(monthly_price_cents) AS total_revenue
			FROM subscriptions
			WHERE tenant_id = $1
			GROUP BY customer_id
		),
		ticket_totals AS (
			SELECT customer_id, SUM(logged_hours) AS total_hours
			FROM support_tickets
			WHERE tenant_id = $1
			GROUP BY customer_id
		)
		SELECT 
			c.id, 
			c.name, 
			COALESCE(s.total_revenue, 0) AS revenue_cents,
			COALESCE(t.total_hours, 0) AS support_hours
		FROM customers c
		LEFT JOIN sub_totals s ON s.customer_id = c.id
		LEFT JOIN ticket_totals t ON t.customer_id = c.id
		WHERE c.tenant_id = $1
		ORDER BY revenue_cents DESC
		LIMIT 50;
	`

	rows, err := r.db.QueryContext(ctx, query, tenantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var summaries []CustomerBillingSummary
	for rows.Next() {
		var s CustomerBillingSummary
		if err := rows.Scan(&s.CustomerID, &s.CustomerName, &s.RevenueCents, &s.SupportHours); err != nil {
			return nil, err
		}
		summaries = append(summaries, s)
	}

	return summaries, nil
}
```

---

### Node.js (TypeScript): Window Functions & Subquery Joins

```typescript
import { Pool } from 'pg';

export interface TopSpender {
  customerId: number;
  customerName: string;
  orderTotalCents: number;
  rank: number;
}

export class AnalyticsService {
  constructor(private pool: Pool) {}

  // Demonstrates Window Function: DENSE_RANK() OVER (ORDER BY ...)
  async getTopSpendersByQuarter(tenantId: string): Promise<TopSpender[]> {
    const query = `
      SELECT 
        c.id AS "customerId",
        c.name AS "customerName",
        SUM(o.total_cents) AS "orderTotalCents",
        DENSE_RANK() OVER (ORDER BY SUM(o.total_cents) DESC) AS "rank"
      FROM customers c
      JOIN orders o ON o.customer_id = c.id
      WHERE c.tenant_id = $1 AND o.status = 'COMPLETED'
      GROUP BY c.id, c.name
      LIMIT 10;
    `;

    const result = await this.pool.query(query, [tenantId]);
    return result.rows;
  }
}
```

---

### Python: FastAPI Correlated Lateral Join

```python
import asyncpg
from typing import List
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="Relational Query Engine")
db_pool: asyncpg.Pool = None

@app.on_event("startup")
async def startup():
    global db_pool
    db_pool = await asyncpg.create_pool("postgresql://postgres:pass@localhost:5432/app_db")

class CustomerRecentOrder(BaseModel):
    customer_id: int
    customer_name: str
    latest_order_id: int
    latest_order_cents: int

@app.get("/v1/customers/latest-orders", response_model=List[CustomerRecentOrder])
async def get_latest_orders_per_customer():
    # LATERAL JOIN allows subquery to reference outer table row (c.id) for Top-N per group
    query = """
        SELECT 
            c.id AS customer_id,
            c.name AS customer_name,
            latest.id AS latest_order_id,
            latest.total_cents AS latest_order_cents
        FROM customers c
        LEFT JOIN LATERAL (
            SELECT id, total_cents 
            FROM orders o 
            WHERE o.customer_id = c.id 
            ORDER BY created_at DESC 
            LIMIT 1
        ) latest ON true
        LIMIT 20;
    """
    async with db_pool.acquire() as conn:
        records = await conn.fetch(query)
        return [dict(r) for r in records]
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Run Correlated Aggregation Query
```bash
curl.exe -i http://localhost:8000/v1/customers/latest-orders
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

[
  {
    "customer_id": 1,
    "customer_name": "Globex Corp",
    "latest_order_id": 9812,
    "latest_order_cents": 45000
  }
]
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The WHERE vs HAVING Filter Execution Trap</b></summary>

**Scenario:** A developer writes:
`SELECT category, COUNT(*) FROM products WHERE COUNT(*) > 10 GROUP BY category;`
PostgreSQL rejects the query with: `ERROR: aggregate functions are not allowed in WHERE`. Why?

**Correct Analysis:** Under the Logical Query Execution Order, `WHERE` executes in Step 2, *before* rows are collapsed into groups in Step 3. At Step 2, `COUNT(*)` does not exist because grouping has not yet occurred. The aggregate filter must be placed in the `HAVING` clause (`HAVING COUNT(*) > 10`), which executes in Step 4 *after* grouping.
</details>

<details>
<summary><b>Checkpoint 2: The Cartesian Product Memory Exhaustion</b></summary>

**Scenario:** A developer executes: `SELECT * FROM users, orders;` omitting the `ON users.id = orders.user_id` join condition. If `users` has 50,000 rows and `orders` has 200,000 rows, what happens to the database?

**Correct Analysis:** An accidental `CROSS JOIN` (Cartesian Product) produces:
$$50,000 \times 200,000 = 10,000,000,000 \text{ rows}$$
Evaluating 10 billion rows causes massive disk spilling to `pgsql_tmp`, saturating disk I/O, exhausting temporary tablespace storage, and locking worker processes until the query times out or the server crashes from out-of-memory.
</details>

<details>
<summary><b>Checkpoint 3: The NULL Comparison Trap in NOT IN Subqueries</b></summary>

**Scenario:** An application queries: `SELECT * FROM customers WHERE id NOT IN (SELECT customer_id FROM blacklisted_users)`. If a single row in `blacklisted_users` has `customer_id IS NULL`, the entire query returns 0 rows, even though valid customers exist. Why?

**Correct Analysis:** Three-Valued Logic in SQL (TRUE, FALSE, UNKNOWN). In SQL, `id NOT IN (1, 2, NULL)` is mathematically equivalent to:
$$\text{id} \ne 1 \text{ AND } \text{id} \ne 2 \text{ AND } \text{id} \ne \text{NULL}$$
Because any equality comparison with `NULL` yields `UNKNOWN`, the boolean `AND` chain evaluates to `UNKNOWN` or `FALSE` for every single row. To prevent this bug, either filter out nulls (`WHERE customer_id IS NOT NULL`) or use `NOT EXISTS (SELECT 1 FROM blacklisted_users b WHERE b.customer_id = customers.id)`.
</details>

---

## Further Reading & Sources

- [PostgreSQL Documentation: Chapter 7. Queries (Table Expressions & Joins)](https://www.postgresql.org/docs/current/queries-table-expressions.html)
- [Use The Index, Luke: SQL Joins and Performance](https://use-the-index-luke.com/)
- [Modern SQL: LATERAL Joins & Window Functions](https://modern-sql.com/)

---

> [!cheatsheet] Querying and Joins — Master Cheat Sheet
> ### 1. Logical Query Execution Order
> - **1. `FROM` / `JOIN` -> 2. `WHERE` -> 3. `GROUP BY` -> 4. `HAVING` -> 5. `SELECT` -> 6. `DISTINCT` -> 7. `ORDER BY` -> 8. `LIMIT`.**
> - Filter individual rows in `WHERE`; filter post-grouping aggregates in `HAVING`.
>
> ### 2. Join & Subquery Rules
> - **`LEFT JOIN` filters:** Put right-table filters in `ON`, not `WHERE` (otherwise `NULL` rows drop).
> - **Multiple `1:N` joins:** Pre-aggregate each child table in a CTE before joining to avoid row multiplication.
> - **Anti-joins:** Prefer `NOT EXISTS` over `NOT IN` when the subquery column can contain `NULL`.
>
> ### 3. SQL Review Checklist
> - [ ] Verify every `LEFT JOIN` right-table condition lives in `ON` unless an inner join is intended
> - [ ] Check whether joining multiple `1:N` tables inflates `SUM()` or `COUNT()`
> - [ ] Replace `NOT IN (subquery)` with `NOT EXISTS` on nullable foreign keys
> - [ ] Use `LATERAL` joins or window functions (`DENSE_RANK()`) for Top-N per group queries

---

## Interview questions

> [!interview]
> **Why does `SELECT category, COUNT(*) FROM products WHERE COUNT(*) > 10 GROUP BY category` fail, and how do you fix it?**  
> Under SQL's logical execution order, `WHERE` runs before `GROUP BY`, so `COUNT(*)` has not been computed yet. Move the aggregate predicate to `HAVING COUNT(*) > 10`, which executes after grouping.

> [!interview]
> **A reporting query joins `customers` to both `subscriptions` and `support_tickets` and `SUM(monthly_price_cents)` is 4x too high. Why?**  
> Joining two independent one-to-many child tables creates a Cartesian product per customer (3 subscriptions x 4 tickets = 12 intermediate rows). Fix it by pre-aggregating each child table in its own CTE (`GROUP BY customer_id`) before `LEFT JOIN`ing them to `customers`.

> [!interview]
> **Why can `WHERE id NOT IN (SELECT customer_id FROM blacklisted_users)` return zero rows even when valid customers exist?**  
> SQL uses three-valued logic (`TRUE`, `FALSE`, `UNKNOWN`). If `blacklisted_users.customer_id` contains even one `NULL`, `id != NULL` evaluates to `UNKNOWN`, making the entire `AND` chain `UNKNOWN` for every row. Use `NOT EXISTS` or filter `WHERE customer_id IS NOT NULL`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Querying and Joins Quiz](/practice/quiz/backend-db-querying-and-joins/).

<details>
<summary><strong>1. In what order does SQL logically evaluate <code>HAVING</code>, <code>WHERE</code>, <code>ORDER BY</code>, and <code>FROM</code>?</strong></summary>

`FROM` -> `WHERE` -> `HAVING` -> `ORDER BY`.
</details>

<details>
<summary><strong>2. What happens if you write <code>LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'COMPLETED'</code>?</strong></summary>

Customers without any orders have `o.status = NULL`, which fails the `WHERE` predicate—silently converting the `LEFT JOIN` into an `INNER JOIN`.
</details>

<details>
<summary><strong>3. How do you prevent row multiplication when summing metrics from two separate <code>1:N</code> tables?</strong></summary>

Pre-aggregate each child table in its own CTE (or derived subquery) grouped by the parent key before joining them to the parent table.
</details>

<details>
<summary><strong>4. Why does <code>DENSE_RANK() OVER (ORDER BY SUM(o.total_cents) DESC)</code> work alongside <code>GROUP BY</code>?</strong></summary>

Window functions execute during the `SELECT` phase (Step 5), *after* `GROUP BY` (Step 3) and `HAVING` (Step 4) have already aggregated the rows.
</details>

<details>
<summary><strong>5. When is a <code>LEFT JOIN LATERAL</code> ideal compared to a regular join?</strong></summary>

When you need a correlated Top-N per group query (such as fetching each customer's single most recent order using `ORDER BY created_at DESC LIMIT 1`).
</details>

<details>
<summary><strong>6. What happens if you omit the join condition in <code>SELECT * FROM users, orders</code>?</strong></summary>

The engine performs an unconditional `CROSS JOIN` (Cartesian product), multiplying every row in `users` by every row in `orders` and risking temporary disk spill or OOM.
</details>

---

## Next Steps

Advance to the next module:
[../03-schema-design-and-indexing/README.md](../03-schema-design-and-indexing/README.md)
Explore database normalization (1NF through 3NF), B-Tree vs Hash vs GIN indexes, composite index column ordering rules, and covering indexes.
