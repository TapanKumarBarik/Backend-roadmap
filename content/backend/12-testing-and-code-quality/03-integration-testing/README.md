# Module 03: Integration Testing

<!-- hero: hld -->
**Track 12: Testing & Code Quality · Lesson 4 of 9** · Prerequisites: [00-testing-fundamentals-and-the-test-pyramid](../00-testing-fundamentals-and-the-test-pyramid/README.md), [01-unit-testing-in-depth](../01-unit-testing-in-depth/README.md)

> [!sixty]
> 1. **Test against your real database engine.** Never substitute in-memory SQLite for PostgreSQL or MySQL; dialect gaps (`JSONB`, `@>`, FK cascades, MVCC locks) turn SQLite into a false oracle.
> 2. **Run HTTP integration tests in-process.** Use ASGI `TestClient`, Supertest, or ASP.NET `WebApplicationFactory` to verify routing, middleware, and validation in 15–50 ms without socket port collisions.
> 3. **Isolate 90% of tests with transaction rollbacks.** Start an outer `BEGIN` per test (with `SAVEPOINT` if app code calls `commit()`) and `ROLLBACK` in teardown for <2 ms isolation.
> 4. **Use `TRUNCATE` only for multi-transaction flows.** Reserve table truncation for background workers or sagas that genuinely span multiple committed transactions.
> 5. **Give parallel workers isolated schemas or DBs.** Under `pytest -n auto`, each `worker_id` needs its own database or schema so parallel tests never collide on rows.

> [!TIP]
> **The Golden Rule of Integration Testing**  
> Never test against an in-memory database engine (such as SQLite) if your production workload runs on PostgreSQL or MySQL. Subtle dialect differences, JSONB operator parsing, transaction isolation semantics, and foreign-key cascade behaviors make in-memory SQLite a false oracle. Run integration tests against **real, containerized database instances (via Testcontainers)** using **transaction-rollback per test** for lightning-fast isolation, reserving table truncation only for tests that explicitly verify multi-transaction commit semantics.

## Roadmap

Unit tests prove your domain math, but only integration tests prove your SQL queries, schema constraints, and HTTP serialization actually work against real infrastructure.

After this lecture you will be able to:
- Choose between **In-Process `TestClient`** testing and out-of-process socket testing for HTTP APIs.
- Spin up ephemeral **PostgreSQL Testcontainers** once per test session and isolate individual tests with **transaction rollbacks** or savepoints.
- Decide which behaviors belong in **Integration Tests** (SQL dialect operators, constraints, wire serialization) versus **Unit Tests**.
- Prevent parallel test race conditions (`UniqueViolation`) across `pytest -n auto` workers.

> [!key]
> High-fidelity integration tests pair a session-scoped real database container with per-test transaction rollbacks—giving you production SQL accuracy at near-unit-test speed.

---

## Visual Mental Models & Architecture

### In-Process TestClient vs Out-of-Process Socket Testing

Integration tests verify the real web application stack without paying the networking latency and port collision costs of opening an external TCP socket.

#### 1. In-Process TestClient / ASGI (15-50ms, Zero Socket Flake)

```mermaid
flowchart TD
    TestRunner1["🧪 Test Runner (pytest / Vitest)"] -->|Direct Memory Call| ASGI["⚡ Router + Middleware + Handler"]
    ASGI --> RealDB1[(🐳 Real Postgres Testcontainer)]

    style TestRunner1 fill:#d4edda,stroke:#28a745
    style ASGI fill:#d4edda,stroke:#28a745
    style RealDB1 fill:#d4edda,stroke:#28a745
```

#### 2. Out-of-Process Socket Testing (250-1500ms, Port Collisions)

```mermaid
flowchart TD
    TestRunner2["🧪 Test Runner"] -->|TCP :8080| Network["🌐 Localhost Socket + Web Server"]
    Network --> RealDB2[(PostgreSQL)]

    style TestRunner2 fill:#fff3cd,stroke:#856404
    style Network fill:#fff3cd,stroke:#856404
    style RealDB2 fill:#fff3cd,stroke:#856404
```

---

### Database Test Isolation: The Transaction Rollback Pattern

To execute hundreds of integration tests against a real database in seconds, tests execute inside an outer uncommitted transaction that rolls back automatically during fixture teardown.

```mermaid
sequenceDiagram
    autonumber
    participant Runner as Test / SUT
    participant Fixture as db_session Fixture
    participant DB as Real Postgres DB

    Runner->>Fixture: Request db_session
    Fixture->>DB: BEGIN outer_transaction
    Fixture-->>Runner: Yield bound session
    Runner->>DB: INSERT & SELECT tasks
    DB-->>Runner: Row visible in tx (PASS)
    Runner->>Fixture: Teardown trigger
    Fixture->>DB: ROLLBACK outer_transaction
    Note over DB: Pristine! Zero rows persisted.
```

> [!model]
> Think of **Testcontainers + Transaction Rollback** like a **film set with a reset button**: you build the real city block once at the start of the shoot (`session`-scoped container + schema migrations), and after each scene (`function`-scoped test), you rewind the tape (`ROLLBACK`) in 1 millisecond instead of demolishing and rebuilding the set.

> [!pitfall]
> **Using SQLite as a "fast" stand-in for PostgreSQL or letting app `db.commit()` break rollback isolation.** SQLite silently skips PostgreSQL `JSONB` operators, strict enum/type checks, and MVCC locking—while an un-wrapped `db.commit()` inside a route handler commits the outer test transaction unless you bind a nested `SAVEPOINT`.

---

## Systematic Reference Grids

### Database Isolation Strategies Comparison

| Dimension | Transaction Rollback per Test | Table Truncation (`TRUNCATE`) | Fresh Schema / Migration per Test |
| :--- | :--- | :--- | :--- |
| **Mechanic** | Run test inside `BEGIN`; issue `ROLLBACK` in fixture teardown. | Allow test to `COMMIT`; run `TRUNCATE TABLE ... CASCADE` across all tables in teardown. | Drop and re-run all Alembic/Flyway migrations for every single test. |
| **Execution Latency** | **< 2 milliseconds** per test. | **20 to 80 milliseconds** per test. | **500 to 3,000+ milliseconds** per test. |
| **DB State Fidelity** | High (Transactions are standard SQL). | Exact production commit semantics. | Exact production schema build. |
| **Limitation** | Cannot test code that manages its own internal `connection.commit()` or multi-threaded background workers. | Slower than rollback; requires foreign key cascade awareness. | Wildly impractical for large suites (&gt; 50 tests would take minutes). |
| **Recommended Use Case** | **90% of standard repository and API route tests**. | Background job tests, Celery task tests, multi-transaction sagas. | **Session-scoped once at startup** to initialize the testcontainer schema. |

---

### What Belongs in Integration vs Unit Tests

| Scenario / Behavior | Layer | Reasoning |
| :--- | :--- | :--- |
| **Complex Discount Math (e.g., 15% off carts &gt; \$100)** | **Unit Test** | Pure business logic; testing through database adds delay without testing any new seam. |
| **PostgreSQL JSONB Operator / GIN Index Querying** | **Integration Test** | SQLite and mocks cannot replicate Postgres JSONB indexing and operator semantics (`@>`, `?&`). |
| **Unique Constraint Race Condition & Foreign Key Cascades** | **Integration Test** | Verifies database engine enforcement and transaction isolation behavior. |
| **FastAPI Request Validation (Pydantic / Zod serialization)** | **Integration Test (In-Process)** | Proves HTTP wire serialization, header parsing, and `422 Unprocessable Entity` formatting. |
| **Third-Party Payment SDK Integration (Stripe / PayPal)** | **Unit (with Fake) + Contract** | Real payment calls charge money and are flaky; fake at the boundary. |

---

## Production Incident War Story: The SQLite Dialect Trap

### Incident Post-Mortem: SEV-1

* **Incident ID**: INC-4991
* **Severity Level**: SEV-1 (Production Database Crash & Service Outage)
* **Detection Time**: 2 minutes after production deployment
* **Time to Recovery (TTR)**: 24 minutes
* **Impact**: Total failure of product search and filtering across all mobile and web applications.

#### 1. What Happened
A software engineering team migrated their integration test suite to in-memory SQLite (`sqlite:///:memory:`) to speed up CI pipelines from 12 minutes to 45 seconds.

A backend engineer added a new query to fetch active promotions:
```python
# repository.py
def get_active_promotions(session: Session, tags: list[str]):
    # Uses PostgreSQL array containment and reserved column name 'window'
    return session.execute(
        text("SELECT id, name, window FROM promotions WHERE tags @> :tags"),
        {"tags": tags}
    ).fetchall()
```

When tests ran against in-memory SQLite in CI, a custom SQLite user-defined function stubbed the `@>` operator, and SQLite permitted the unquoted reserved keyword `window`. All 350 integration tests passed green in 45 seconds.

Upon deployment to production on PostgreSQL 16:
1. PostgreSQL failed to parse `window` because it is a reserved SQL keyword for window functions, throwing a syntax error: `ERROR: syntax error at or near "window"`.
2. PostgreSQL rejected the `@>` operator because the column was defined as a `VARCHAR` string instead of a native `VARCHAR[]` array in the production migration.

Every search request failed with HTTP 500 Internal Server Error, taking down the entire product catalog.

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Developer
    participant CI as CI (SQLite in-mem)
    participant Prod as Prod (Postgres 16)

    Dev->>CI: Push query using 'window' & '@>'
    Note over CI: SQLite allows 'window' & stubs '@>'
    CI-->>Dev: ✅ 350 Tests PASSED (45s)!
    Dev->>Prod: Deploy to Production
    Note over Prod: 💥 'window' is reserved! Type mismatch!
    Prod--xDev: HTTP 500 on 100% of Catalog Searches
```

#### 2. Root Cause Analysis
1. **Engine Divergence (The SQLite Trap)**: Integration testing used SQLite while production operated PostgreSQL. SQLite's permissive type affinity and relaxed keyword grammar hid fatal PostgreSQL syntax and typing bugs.
2. **False Confidence from Mocked Operators**: Stubbing database-specific operators in SQLite masked missing database migration types.
3. **Absence of Ephemeral Containerized Parity**: The team prioritized test speed over architectural fidelity.

#### 3. The Architectural Hardening & Resolution
1. **Adoption of Testcontainers**: Replaced in-memory SQLite with containerized PostgreSQL (`testcontainers.postgres.PostgresContainer("postgres:16")`) running in Docker.
2. **Transaction Rollback Fixtures**: Optimized PostgreSQL testcontainer execution using session-scoped containers with function-scoped transaction rollback, running the 350 tests in 8 seconds.
3. **CI Architectural Ban on SQLite**: Added a CI pre-flight check failing any PR configuring `sqlite://` in backend integration test suites.

---

## Multi-Language Production Code Tabs: Real Integration Tests with Testcontainers

The following implementations demonstrate production-grade integration testing:
1. Spinning up a disposable PostgreSQL container (or ephemeral engine).
2. Applying the **Transaction Rollback per Test** pattern.
3. Driving HTTP routes via in-process test clients with dependency overrides.

```
### Language Tabs
1. Python (FastAPI + SQLAlchemy + Testcontainers + TestClient)
2. Go (net/http + testcontainers-go + pgx transaction rollback)
3. Node.js / TypeScript (Express + testcontainers + pg + Supertest)
4. C# (ASP.NET Core WebApplicationFactory + Testcontainers.PostgreSql)
```

### Python (pytest + Testcontainers + FastAPI)
````carousel
```python
import pytest
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, Column, Integer, String, select
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from testcontainers.postgres import PostgresContainer

Base = declarative_base()

class TaskModel(Base):
    __tablename__ = "tasks"
    id = Column(Integer, primary_key=True, autoincrement=True)
    title = Column(String(100), unique=True, nullable=False)

# App Setup
app = FastAPI()

def get_db():
    raise NotImplementedError("Replaced by dependency override")

@app.post("/v1/tasks", status_code=status.HTTP_201_CREATED)
def create_task(title: str, db: Session = Depends(get_db)):
    existing = db.execute(select(TaskModel).where(TaskModel.title == title)).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="Task title already exists")
    task = TaskModel(title=title)
    db.add(task)
    db.flush()
    return {"id": task.id, "title": task.title}

# ==========================================
# TESTCONTAINER FIXTURE STACK
# ==========================================
@pytest.fixture(scope="session")
def postgres_engine():
    with PostgresContainer("postgres:16-alpine") as postgres:
        engine = create_engine(postgres.get_connection_url())
        Base.metadata.create_all(bind=engine)
        yield engine
        engine.dispose()

@pytest.fixture
def db_session(postgres_engine):
    """Transaction rollback per test: guarantees complete isolation."""
    connection = postgres_engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection)

    yield session

    session.close()
    transaction.rollback() # Rollback everything written during the test
    connection.close()

@pytest.fixture
def client(db_session):
    """Injects rollback-isolated session into FastAPI routing stack."""
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()

# ==========================================
# INTEGRATION TESTS
# ==========================================
@pytest.mark.integration
def test_create_task_persists_and_returns_201(client, db_session):
    response = client.post("/v1/tasks?title=Deploy%20Service")
    assert response.status_code == 201
    assert response.json()["title"] == "Deploy Service"

    # Verify directly against database
    persisted = db_session.execute(select(TaskModel).where(TaskModel.title == "Deploy Service")).scalar_one()
    assert persisted.id == response.json()["id"]

@pytest.mark.integration
def test_create_duplicate_task_returns_409(client):
    # First create succeeds
    res1 = client.post("/v1/tasks?title=Unique%20Job")
    assert res1.status_code == 201

    # Second create with duplicate title returns 409 Conflict
    res2 = client.post("/v1/tasks?title=Unique%20Job")
    assert res2.status_code == 409
```

<!-- slide -->

### Go (testcontainers-go + pgx)
```go
package integration_test

import (
	"context"
	"database/sql"
	"fmt"
	"testing"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
	"github.com/testcontainers/testcontainers-go/wait"
)

var globalDB *sql.DB

func TestMain(m *testing.M) {
	ctx := context.Background()
	// 1. Spin up real PostgreSQL container once per session
	pgContainer, err := postgres.RunContainer(ctx,
		testcontainers.WithImage("postgres:16-alpine"),
		postgres.WithDatabase("testdb"),
		postgres.WithUsername("postgres"),
		postgres.WithPassword("password"),
		testcontainers.WithWaitStrategy(
			wait.ForLog("database system is ready to accept connections").
				WithOccurrence(2).WithStartupTimeout(15*time.Second)),
	)
	if err != nil {
		panic(fmt.Sprintf("failed to start container: %v", err))
	}
	defer pgContainer.Terminate(ctx)

	connStr, _ := pgContainer.ConnectionString(ctx, "sslmode=disable")
	globalDB, _ = sql.Open("pgx", connStr)
	defer globalDB.Close()

	// Initialize Schema
	_, _ = globalDB.Exec(`CREATE TABLE tasks (id SERIAL PRIMARY KEY, title TEXT UNIQUE NOT NULL);`)

	m.Run()
}

func TestTaskRepository_TransactionRollback(t *testing.T) {
	ctx := context.Background()

	// Begin outer transaction for test
	tx, err := globalDB.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("failed to begin tx: %v", err)
	}
	defer tx.Rollback() // Guarantees zero leftover rows

	// Act: Insert row inside transaction
	_, err = tx.ExecContext(ctx, "INSERT INTO tasks (title) VALUES ($1);", "Order Verification")
	if err != nil {
		t.Fatalf("expected insert to succeed, got: %v", err)
	}

	// Assert: Read back inside transaction
	var count int
	_ = tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM tasks WHERE title = $1;", "Order Verification").Scan(&count)
	if count != 1 {
		t.Errorf("expected count 1, got %d", count)
	}
	// On exit, tx.Rollback() restores DB to pristine state
}
```
````

### Node.js / TypeScript (Supertest + Testcontainers)
````carousel
```typescript
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Pool, PoolClient } from 'pg';
import express from 'express';
import request from 'supertest';

let container: StartedPostgreSqlContainer;
let pool: Pool;
let client: PoolClient;
let app: express.Express;

beforeAll(async () => {
  // 1. Start disposable PostgreSQL testcontainer
  container = await new PostgreSqlContainer('postgres:16-alpine').start();
  pool = new Pool({ connectionString: container.getConnectionUri() });

  await pool.query(`CREATE TABLE tasks (id SERIAL PRIMARY KEY, title VARCHAR(100) UNIQUE NOT NULL);`);

  // 2. Initialize in-process Express app
  app = express();
  app.use(express.json());
  app.post('/tasks', async (req, res) => {
    try {
      const result = await client.query('INSERT INTO tasks (title) VALUES ($1) RETURNING *;', [req.body.title]);
      res.status(201).json(result.rows[0]);
    } catch (err: any) {
      if (err.code === '23505') return res.status(409).json({ error: 'Duplicate' });
      res.status(500).json({ error: err.message });
    }
  });
}, 30000);

afterAll(async () => {
  await pool.end();
  await container.stop();
});

beforeEach(async () => {
  // 3. Begin transaction before each test
  client = await pool.connect();
  await client.query('BEGIN');
});

afterEach(async () => {
  // 4. Rollback transaction after each test
  await client.query('ROLLBACK');
  client.release();
});

describe('Tasks API Integration Tests', () => {
  it('should persist task and return 201', async () => {
    const res = await request(app).post('/tasks').send({ title: 'Containerized Test' });
    expect(res.status).toBe(201);
    expect(res.body.title).toBe('Containerized Test');
  });

  it('should reject duplicate titles with 409 Conflict', async () => {
    await request(app).post('/tasks').send({ title: 'Unique Task' });
    const res = await request(app).post('/tasks').send({ title: 'Unique Task' });
    expect(res.status).toBe(409);
  });
});
```

<!-- slide -->

### C# (ASP.NET Core WebApplicationFactory + Testcontainers)
```csharp
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Testcontainers.PostgreSql;
using Xunit;

public class TaskItem { public int Id { get; set; } public string Title { get; set; } = ""; }

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> opts) : base(opts) { }
    public DbSet<TaskItem> Tasks => Set<TaskItem>();
}

public class IntegrationTestFixture : IAsyncLifetime
{
    public PostgreSqlContainer Container { get; } = new PostgreSqlBuilder()
        .WithImage("postgres:16-alpine")
        .Build();

    public async Task InitializeAsync() => await Container.StartAsync();
    public async Task DisposeAsync() => await Container.DisposeAsync();
}

public class TaskApiTests : IClassFixture<IntegrationTestFixture>
{
    private readonly IntegrationTestFixture _fixture;

    public TaskApiTests(IntegrationTestFixture fixture) => _fixture = fixture;

    [Fact]
    public async Task PostTask_Returns201AndPersists()
    {
        var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.ConfigureServices(services =>
            {
                // Swap DbContext to Point to Postgres Container
                services.AddDbContext<AppDbContext>(opts =>
                    opts.UseNpgsql(_fixture.Container.GetConnectionString()));
            });
        });

        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/tasks", new { Title = "Ship dotnet API" });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }
}
```
````

---

## Practical Hands-On Verification Workflows

### 1. Execute Integration Tests via Pytest Markers

Filter test execution to run fast unit tests by default, and execute the integration suite against Docker testcontainers when requested:

```bash
# Run ONLY unit tests (0 I/O, blazing fast)
pytest -m "not integration" -v
```

**Expected Terminal Output:**
```text
collected 14 items / 2 deselected / 12 selected
tests/test_pricing.py::test_discount_valid PASSED               [ 50%]
tests/test_policy.py::test_password_policy PASSED               [100%]
====================== 12 passed, 2 deselected in 0.08s =======================
```

```bash
# Run ONLY containerized integration tests
pytest -m "integration" -v
```

**Expected Terminal Output:**
```text
collected 14 items / 12 deselected / 2 selected
tests/test_tasks_api.py::test_create_task_persists_and_returns_201 PASSED [ 50%]
tests/test_tasks_api.py::test_create_duplicate_task_returns_409 PASSED    [100%]
====================== 2 passed, 12 deselected in 1.45s =======================
```

---

## Operational Validation Checkpoints (Scenario Quizzes)

<details>
<summary><strong>Checkpoint 1: The Transaction Rollback Leaking Seam</strong></summary>

**Scenario:** A developer implements transaction rollback per test. In their FastAPI route handler:
```python
@app.post("/tasks")
def create_task(title: str, db: Session = Depends(get_db)):
    task = TaskModel(title=title)
    db.add(task)
    db.commit() # Notice the explicit commit!
    return task
```
When running the integration test suite, tests begin failing with duplicate key errors because the rollback fixture no longer cleans up the rows. Why did this occur, and how must database transaction fixtures be structured when application code calls `db.commit()`?

**Answer:**
- **The Cause**: The application code explicitly invoked `db.commit()`. In standard SQL, committing an active transaction terminates the transaction boundary and makes all changes permanent, rendering the outer fixture's subsequent `rollback()` call ineffective.
- **The Fix**:
  1. Use **Nested Transactions (Savepoints)** in SQLAlchemy / Hibernate:
     ```python
     @pytest.fixture
     def db_session(engine):
         connection = engine.connect()
         trans = connection.begin()
         session = Session(bind=connection, join_transaction_mode="create_savepoint")
         yield session
         session.close()
         trans.rollback()
         connection.close()
     ```
     With savepoints (`SAVEPOINT my_savepoint`), application `db.commit()` calls merely release the inner savepoint without committing the outer physical database transaction.
  2. If savepoints are unsupported by your ORM, switch from the Rollback strategy to the **Table Truncation (`TRUNCATE`)** strategy in fixture teardown.
</details>

<details>
<summary><strong>Checkpoint 2: The Shared Test Database Race Condition</strong></summary>

**Scenario:** An engineering team configures their CI runners to execute tests in parallel using `pytest -n auto` (running across 8 worker processes). All 8 processes point to a single static staging PostgreSQL database. The tests randomly fail with `UniqueViolation` and foreign-key missing errors. What architectural change resolves this flakiness?

**Answer:**
- **The Cause**: Multiple concurrent test workers are executing read, write, and truncate operations simultaneously against the exact same database tables. Worker 1 inserts a row with `id=10`, while Worker 2 truncates the table, causing Worker 1 to fail unexpectedly.
- **The Resolution**:
  1. **Dynamic Database Isolation per Worker**: When using testcontainers with parallel workers, each worker process must either spin up its own isolated container or create its own isolated database instance (e.g. `test_db_worker_1`, `test_db_worker_2`).
  2. In pytest-xdist, use the `worker_id` fixture to dynamically assign and migrate a dedicated database schema per process: `create_database(f"test_db_{worker_id}")`.
</details>

<details>
<summary><strong>Checkpoint 3: The False Equivalence of Unit and Integration Tests</strong></summary>

**Scenario:** A developer proposes: *"We have 100% unit test coverage using mock repositories for our User registration endpoint. Therefore, writing an integration test against a real PostgreSQL database is redundant waste."* Name three critical failure modes that only a real integration test can detect.

**Answer:**
1. **Schema Migration & Mapping Desynchronization**: A unit test with mocks cannot verify whether the SQLAlchemy/Entity Framework column mappings match the real PostgreSQL column names, types, or nullability constraints.
2. **SQL Constraint Violations**: Uncaught foreign-key violations (`FOREIGN KEY constraint failed`), unique index collisions, and check constraints (`CHECK (age >= 18)`) are enforced strictly by the database engine and remain completely invisible to unit mocks.
3. **Session Lifecycle & Transaction Commits**: A unit test cannot prove that the HTTP request handler properly acquired, committed, and closed the database connection session without leaking connections in the connection pool.
</details>

---

> [!cheatsheet] Integration Testing — Master Cheat Sheet
> ### 1. Execution & Database Fidelity
> - **In-Process (`TestClient` / Supertest / `WebApplicationFactory`):** 15–50 ms, tests real router, middleware, and validation without TCP port conflicts.
> - **Real Engine (Testcontainers):** Always match production DB engine (Postgres/MySQL/Redis), never SQLite.
>
> ### 2. Per-Test Isolation Strategies
> - **Transaction Rollback (<2 ms):** Default for 90% of repository/API tests; use `join_transaction_mode="create_savepoint"` when handlers call `db.commit()`.
> - **Table Truncation (20–80 ms):** Use for multi-transaction background workers or sagas.
> - **Worker Isolation:** Assign per-worker DBs (`test_db_{worker_id}`) when running parallel `pytest -n auto`.
>
> ### 3. Integration Testing Checklist
> - [ ] Testcontainer starts once per `session` and runs Alembic/Flyway migrations once
> - [ ] Every test runs inside an isolated transaction/savepoint or truncates cleanly
> - [ ] Postgres-specific queries (`JSONB`, `GIN`, `SELECT ... FOR UPDATE`, FK cascades) have real DB tests
> - [ ] Markers (`-m integration`) separate fast unit tests from containerized integration tests

---

## Interview questions

> [!interview]
> **Why is testing against in-memory SQLite dangerous when production runs PostgreSQL?**  
> SQLite has a different SQL dialect, type affinity system, and locking model. It lacks PostgreSQL-specific operators (`JSONB @>`, array types, `ILIKE` nuances), often ignores foreign-key or strict type constraints by default, and serializes writes instead of using MVCC—allowing broken queries and race conditions to pass CI and crash in production.

> [!interview]
> **How do you keep an integration suite of 300+ database tests running in a few seconds instead of minutes?**  
> Boot the PostgreSQL Testcontainer and run migrations once at `session` scope, execute HTTP requests in-process via `TestClient` (avoiding socket overhead), and wrap each `function`-scoped test in an outer transaction (with `SAVEPOINT` support if the app calls `commit()`), rolling back in teardown in under 2 ms.

> [!interview]
> **What failure modes can an integration test catch that 100% unit-tested mocks will always miss?**  
> ORM-to-schema column/type desynchronization, real database constraint violations (foreign keys, unique indexes, check constraints), SQL syntax or dialect errors, HTTP request/response serialization mismatches (`422` validation), and connection pool or transaction lifecycle leaks.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Integration Testing Quiz](/practice/quiz/backend-test-integration-testing/).

<details>
<summary><strong>1. Why is in-process `TestClient` preferred over out-of-process `localhost` socket testing for most API integration tests?</strong></summary>

It executes the real router, middleware, and serialization in 15–50 ms with zero TCP port binding collisions or network socket flakiness.
</details>

<details>
<summary><strong>2. What happens when route code calls `db.commit()` inside a standard transaction-rollback fixture?</strong></summary>

The commit finalizes the outer transaction so the teardown `rollback()` cannot undo the rows; using nested `SAVEPOINT`s (or `TRUNCATE`) solves this.
</details>

<details>
<summary><strong>3. Which fixture scope should own starting a PostgreSQL Testcontainer and running schema migrations?</strong></summary>

`session` scope, so the container boots and migrates once per test run rather than before every test.
</details>

<details>
<summary><strong>4. When should you choose Table Truncation (`TRUNCATE ... CASCADE`) instead of Transaction Rollback?</strong></summary>

When testing background workers, Celery tasks, or multi-transaction sagas that must genuinely commit across separate connections.
</details>

<details>
<summary><strong>5. How do you prevent `UniqueViolation` races when running integration tests in parallel (`pytest -n auto`)?</strong></summary>

Give each worker process its own isolated database or schema (keyed by `worker_id`) and generate unique IDs/emails per test.
</details>

<details>
<summary><strong>6. Should complex discount arithmetic (e.g., 15% off orders over $100) be tested in an Integration Test or a Unit Test?</strong></summary>

In a **Unit Test**—it is pure business logic, and routing it through a database adds latency without testing any new integration seam.
</details>

---

## Further Reading & Next Steps

* [Testcontainers Official Documentation](https://testcontainers.com/) - Multi-language libraries for containerized integration testing.
* [FastAPI Documentation: Testing with Databases](https://fastapi.tiangolo.com/advanced/testing-database/) - Dependency overrides and transactional session wiring.
* [Martin Fowler: Integration Testing](https://martinfowler.com/bliki/IntegrationTest.html) - Structural concepts and scope boundaries.
* Next up: [04-mocking-and-dependency-injection-for-testability](../04-mocking-and-dependency-injection-for-testability/README.md) to control external services, third-party payment gateways, and the system clock.
