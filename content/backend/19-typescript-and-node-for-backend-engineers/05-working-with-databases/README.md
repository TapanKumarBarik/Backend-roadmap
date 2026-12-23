# Working with Databases

<!-- hero: hld -->
**Track 19: TypeScript & Node.js for Backend Engineers · Lesson 6 of 8** · Prerequisites: Lesson 04 (`04-validation-and-error-handling`), SQL & Relational Databases

> [!sixty]
> 1. **Parameterize every query—never interpolate strings.** Using `$1, $2` placeholders (`pg` / `postgres.js`) or a typed query builder prevents SQL injection regardless of user input.
> 2. **Understand the driver → query builder → ORM spectrum.** Raw drivers (`pg`) give full SQL control; typed query builders (`Kysely`, `Drizzle`) give compile-time SQL safety; ORMs (`Prisma`) speed up CRUD at the cost of N+1 and abstraction leaks.
> 3. **Connection pools are finite—size them deliberately.** A Node.js service shares one pool (`max: 10–20` per pod); multiplying 50 pods × 50 connections crashes PostgreSQL unless you bound pool size or use `PgBouncer`.
> 4. **Wrap multi-step writes in explicit transactions.** Use `BEGIN` / `COMMIT` / `ROLLBACK` (with `try/finally` releasing the client!) so partial failures never leave orphaned rows or inconsistent balances.
> 5. **Migrations must be forward-only and zero-downtime.** Use expand-and-contract (add nullable column → backfill → switch code → drop old column) so rolling deployments never break old pods.

## Roadmap

Database code is where most backend reliability, security, and performance bugs live: SQL injection from string interpolation, leaked connections from forgotten `client.release()`, N+1 query loops, and broken migrations during rolling deploys.

After this lecture you will be able to:
- Choose between raw SQL drivers (`pg`, `postgres.js`), typed query builders (`Kysely`, `Drizzle`), and ORMs (`Prisma`) for a TypeScript backend.
- Write SQL-injection-proof parameterized queries and explicit `BEGIN`/`COMMIT`/`ROLLBACK` transactions with guaranteed connection release.
- Size PostgreSQL connection pools safely across horizontally scaled Node.js pods.
- Apply expand-and-contract schema migrations without breaking live traffic during rolling deployments.

> [!key]
> A TypeScript database layer should give you two guarantees: **compile-time awareness of your SQL schema** and **runtime discipline over connections, transactions, and migrations**.

---

## Why This Matters

In Node.js, a single process handles hundreds of concurrent requests on one event loop, all sharing one database connection pool. If one route handler checks out a dedicated client for a transaction and forgets `client.release()` inside a `finally` block on error, your pool leaks one connection per failed request—and 20 errors later, the entire service hangs waiting for a free connection.

---

## 1. Architectural Mental Model: Connection Pooling & Transaction Lifecycle

Your Node.js app never opens a new TCP+TLS+auth handshake to PostgreSQL on every query. Instead, it borrows a warm socket from a bounded `Pool`, runs parameterized SQL, and returns the socket.

```mermaid
flowchart LR
    Req1["Concurrent Request 1"] --> Pool["pg.Pool (max: 10)"]
    Req2["Concurrent Request 2"] --> Pool
    Pool -->|Borrow / Return| C1["Warm PG Conn #1"]
    Pool -->|Borrow / Return| C2["Warm PG Conn #2"]
    C1 --> PG["PostgreSQL Server<br/>(max_connections: 100)"]
    C2 --> PG
```

> [!model]
> Think of a database connection pool like **a shared fleet of 10 delivery vans**: thousands of orders (HTTP requests) arrive, each borrows a van for 5 ms to deliver a query, and **must return the key (`client.release()`)** in `finally`—even if the delivery fails—otherwise the fleet hits zero vans and every future order stalls.

> [!pitfall]
> **Calling `pool.query('BEGIN')` directly on the pool instead of a checked-out `client`.** `pool.query()` runs each statement on *whichever* idle connection happens to be free—meaning `BEGIN`, `INSERT`, and `COMMIT` can land on three different PostgreSQL sessions! Always check out one `client = await pool.connect()` for multi-statement transactions.

---

## 2. Systematic Comparison Grids

### Drivers vs Query Builders vs ORMs in TypeScript

| Layer | Examples | Type Safety | SQL Control | Tradeoffs |
| :--- | :--- | :--- | :--- | :--- |
| **Raw Driver** | `pg`, `postgres` (`postgres.js`) | Manual (`query<Row>(...)`) | 100% raw SQL | Zero abstraction; SQL typos only caught at runtime/tests |
| **Typed Query Builder** | **Drizzle**, **Kysely** | Compile-time SQL & column inference | ~95% SQL (joins, CTEs, returning) | Best balance of TypeScript safety + predictable SQL |
| **Full ORM** | **Prisma** | Generated client types from `schema.prisma` | Abstracted (`include`, `where`) | Fast CRUD, but easy to trigger N+1 queries or rigid migrations |

### Pool Sizing Formula & Timeout Settings

| Setting | Recommended Value | Why |
| :--- | :--- | :--- |
| **`max` (per pod)** | `10`–`20` (keep `pods × max < PG max_connections`) | Prevents exhausting Postgres memory/locks during scale-out |
| **`connectionTimeoutMillis`** | `3_000`–`5_000` ms | Fail fast with `503` instead of hanging requests forever |
| **`idleTimeoutMillis`** | `30_000` ms | Reclaims unused sockets cleanly |
| **`statement_timeout`** | `5_000`–`10_000` ms (Postgres session) | Kills runaway full-table-scan queries before they pile up |

---

## 3. Production War Story Post-Mortem: The Leaked Transaction Connection

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Total API Hang Across All Endpoints) |
| **Detection / Resolution Time** | Detected in 4 minutes via `connectionTimeoutMillis` spikes / Fixed in 20 minutes |
| **Impact** | Every endpoint querying PostgreSQL timed out after 10 failed checkout transactions |

### What Happened

A `transferFunds` handler checked out `const client = await pool.connect()`, ran `BEGIN`, and threw an `InsufficientFundsError` before reaching `client.release()`. Because `client.release()` was not inside a `finally` block, each failed transfer permanently leaked 1 of the 10 pool connections. After 10 insufficient-fund errors, the pool hit `0` available connections and every endpoint on the server froze.

### The Fix & Architectural Hardening

Wrapped every `pool.connect()` transaction in a reusable `withTransaction(pool, fn)` helper that guarantees `ROLLBACK` on error and `client.release()` in `finally`.

---

## 4. Production Implementation: Safe `withTransaction` Helper & Parameterized Queries

````carousel
```typescript
// src/db.ts — parameterized query + guaranteed-safe transaction helper
import { Pool, type PoolClient } from 'pg';

export const pool = new Pool({
  connectionString: process.env['DATABASE_URL'],
  max: 15,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 3_000,
});

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {
      // Preserve original error if ROLLBACK also fails on a broken socket
    });
    throw err;
  } finally {
    client.release();
  }
}
```
<!-- slide -->
```typescript
// src/orders.repo.ts — SQL-injection-proof parameterized queries
import { withTransaction } from './db.js';

export interface OrderRow {
  id: string;
  user_id: string;
  total_cents: number;
}

export async function createOrderWithDebit(
  userId: string,
  amountCents: number
): Promise<OrderRow> {
  return withTransaction(async (client) => {
    const debit = await client.query<{ id: string }>(
      `UPDATE accounts
       SET balance_cents = balance_cents - $1
       WHERE user_id = $2 AND balance_cents >= $1
       RETURNING id`,
      [amountCents, userId]
    );

    if (debit.rowCount === 0) {
      throw new Error('Insufficient balance');
    }

    const inserted = await client.query<OrderRow>(
      `INSERT INTO orders (user_id, total_cents)
       VALUES ($1, $2)
       RETURNING id, user_id, total_cents`,
      [userId, amountCents]
    );

    const row = inserted.rows[0];
    if (!row) throw new Error('Insert failed');
    return row;
  });
}
```
````

---

## 5. Hands-On Verification Workflow

Verify zero-downtime migration discipline and parameterized SQL checks:

```bash
# 1. Check PostgreSQL connection & active pool count
psql "$DATABASE_URL" -c "SELECT count(*) FROM pg_stat_activity WHERE state = 'active';"

# 2. Verify expand-and-contract migration order:
# Phase A (Expand): ALTER TABLE users ADD COLUMN full_name TEXT;
# Phase B (Deploy): App writes both old + new columns, reads new with fallback
# Phase C (Contract): Drop old column only after 0 old pods remain
```

> [!cheatsheet] Working with Databases — Master Cheat Sheet
> ### 1. Safety & Correctness
> - **Parameterized SQL:** Always pass values via `$1, $2` placeholders—never template literals `${userInput}`.
> - **Transactions:** Always use a single checked-out `PoolClient` with `BEGIN` / `COMMIT` / `ROLLBACK` and `finally { client.release(); }`.
>
> ### 2. Scaling & Migrations
> - **Pool Sizing:** `pods × pool.max < Postgres max_connections` (or sit behind `PgBouncer` in transaction pooling mode).
> - **Zero-Downtime Migrations:** Expand (add nullable) → Backfill → Deploy new code → Contract (drop old).
>
> ### 3. Production Checklist
> - [ ] Set `connectionTimeoutMillis` and `statement_timeout` so slow DBs fail fast
> - [ ] Close `pool.end()` during graceful `SIGTERM` shutdown
> - [ ] Use `SELECT ... FOR UPDATE` or atomic `WHERE balance >= $1` updates to prevent race conditions

---

## Interview questions

> [!interview]
> **Why is `await pool.query('BEGIN'); await pool.query('INSERT ...'); await pool.query('COMMIT');` a bug in `node-postgres` (`pg`)?**  
> Each `pool.query()` call checks out any available connection from the pool and immediately returns it. `BEGIN`, `INSERT`, and `COMMIT` can execute on three different PostgreSQL connections, breaking transaction atomicity. You must check out one `client = await pool.connect()`, run all statements on `client`, and call `client.release()` in a `finally` block.

> [!interview]
> **Your Node.js service scales from 5 pods to 40 pods during a traffic spike and PostgreSQL starts rejecting connections. Why, and how do you fix it?**  
> If each pod has `pool.max = 20`, 40 pods attempt up to `800` simultaneous connections, exceeding PostgreSQL's default `max_connections` (typically 100–200). Fix it by lowering per-pod `max` (e.g., 5–10) and placing **PgBouncer** (in transaction pooling mode) between the Node.js pods and PostgreSQL.

> [!interview]
> **How do you rename or drop a column in production without causing 500 errors during a rolling deployment?**  
> Use the **expand-and-contract** pattern: first add the new column as nullable and deploy code that dual-writes both columns; backfill existing rows; deploy code that reads only the new column; and only after all old pods are terminated, drop the old column in a final migration.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Working with Databases Quiz](/practice/quiz/backend-ts-working-with-databases/).

<details>
<summary><strong>1. Why do parameterized queries (`$1, $2`) prevent SQL injection?</strong></summary>

The database driver sends the SQL template and the parameter values separately on the wire protocol, so PostgreSQL never parses user input as SQL syntax.
</details>

<details>
<summary><strong>2. What happens if an exception is thrown inside a `pool.connect()` block and `client.release()` is NOT in a `finally` block?</strong></summary>

The checked-out connection is leaked forever; once `pool.max` errors occur, the pool is exhausted and all future queries hang until `connectionTimeoutMillis`.
</details>

<details>
<summary><strong>3. What is the difference between a query builder (Kysely/Drizzle) and an ORM (Prisma)?</strong></summary>

Query builders mirror SQL structure closely with compile-time TypeScript table/column checking, while ORMs abstract tables into object graphs and relations (which can hide N+1 queries).
</details>

<details>
<summary><strong>4. Why does `WHERE balance_cents >= $1` inside an `UPDATE` statement prevent double-spend race conditions?</strong></summary>

PostgreSQL acquires a row-level lock during the `UPDATE` and evaluates the predicate atomically, whereas a separate `SELECT` followed by `UPDATE` has a check-then-act race.
</details>

<details>
<summary><strong>5. Why is `connectionTimeoutMillis` important on a `pg.Pool`?</strong></summary>

It ensures requests fail fast (e.g., after 3 seconds) when the pool is saturated rather than queuing indefinitely and piling up memory.
</details>

<details>
<summary><strong>6. What is the first step of an expand-and-contract migration when replacing a column?</strong></summary>

**Expand:** add the new column as nullable (or with a safe default) without dropping the old column so currently running pods continue working.
</details>

---

## Further Reading & Sources

- [node-postgres (`pg`) Pooling & Transactions Docs](https://node-postgres.com/features/pooling)
- [Drizzle ORM Documentation](https://orm.drizzle.team/docs/overview)
- [Kysely Type-Safe SQL Query Builder](https://kysely.dev/)
- [PostgreSQL Documentation: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)

---

## Next

Previous: [Validation and Error Handling](../04-validation-and-error-handling/README.md) · Next: [Testing and Tooling](../06-testing-and-tooling/README.md) · Track overview: [Track: TypeScript and Node.js for Backend Engineers](../README.md)
