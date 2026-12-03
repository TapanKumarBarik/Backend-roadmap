# 9.5 · Using Neo4j from Applications: Drivers, Sessions and Managed Transactions

Every lesson so far ran queries from a script. A real service runs thousands of them per second, from many threads, against a database that sometimes restarts or fails over. The official **driver** handles most of that for you, if you use it the way it was designed.

---

## Learning Objectives

- Create **one driver per process** and understand its connection pool.
- Use `execute_query` for simple calls and **managed transactions** (`execute_read`, `execute_write`) for retries.
- Always **parameterise** queries, and map results to plain data.
- Use **bookmarks** to read your own writes across servers.

---

## Prerequisites

- [Lesson 9.1: Inside Neo4j](../01-inside-neo4j-storage-transactions-and-memory/README.md) and [Lesson 3.5: MERGE and Idempotent Writes](../../03-cypher-and-graph-querying/05-merge-semantics-and-idempotent-writes/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: A Driver per Request
A FastAPI service created `GraphDatabase.driver(...)` inside every request handler "to be safe". At 50 requests per second, each request paid a fresh TCP and authentication handshake, the database hit its connection limit within minutes, and a brief network blip turned into a flood of 500s. The fix was three lines: create the driver **once at startup**, reuse it everywhere, close it at shutdown, and use managed transactions so that transient errors were retried. Errors dropped from thousands per hour to zero, and p95 latency fell from 180 ms to 12 ms.

| Aspect | Old Way (Per-request connections) | New Way (One driver, managed transactions) |
| :--- | :--- | :--- |
| **Connections** | New one per request | Shared pool inside one driver object |
| **Transient errors** | Surface as 500 | Retried automatically in managed transactions |
| **Query building** | String concatenation | Parameters (`$id`), plans are cached and injection is impossible |
| **Read after write** | Sometimes stale on a cluster | Pass the **bookmark** (or use one session chain) |

---

## Real-World Analogy & First-Principles Mental Model

The **driver** is a **taxi company** with a fleet of cars (connections) already running. A **session** is one trip booking. A **transaction** is the trip itself. You do not buy a new car for every trip: you call the company, it assigns a free car, and if a car breaks down in the middle of a trip it sends another and restarts the trip. That restart is why the trip must be **safe to repeat**, which is called *idempotent*.

---

## Core Concepts

### 1. The Driver
Create it once, share it across threads, close it on shutdown. It is thread-safe. Sessions are **not**: make one per unit of work and close it.

| Object | Lifetime | Thread-safe | Holds |
| :--- | :--- | :--- | :--- |
| **Driver** | Whole process | Yes | Connection pool, routing table, TLS config |
| **Session** | One request or unit of work | No | A bookmark chain and a leased connection |
| **Transaction** | One logical operation | No | Locks and an open unit of work |

### 2. Three Ways to Run a Query

| API | Use when | Retries |
| :--- | :--- | :--- |
| `driver.execute_query(q, params, database_=...)` | A single query, most cases | Yes |
| `session.execute_read(fn)` / `execute_write(fn)` | Several statements that must succeed together | Yes, re-runs `fn` |
| `session.run(q)` (auto-commit) | `CALL { } IN TRANSACTIONS`, schema commands | **No** |

The function you pass to `execute_write` may be **run more than once**, so it must not send emails or call other services inside, and must not rely on state from an earlier attempt.

### 3. Parameters, Not Strings
Parameters keep user input as data and let the server reuse the compiled plan:

```python
# GOOD
"MATCH (w:Work {openalex_id: $oid}) RETURN w.title AS title", oid=work_id
# BAD: injection risk and a new plan per value
f"MATCH (w:Work {{openalex_id: '{work_id}'}}) RETURN w.title"
```

Labels and relationship types cannot be parameters. If they come from a user, check them against an allow-list first.

### 4. Routing and Bookmarks
The URI scheme decides the behaviour:

| Scheme | Meaning |
| :--- | :--- |
| `bolt://host:7687` | Direct connection to one server |
| `neo4j://host:7687` | Fetch a **routing table**, send writes to the leader, reads to any member |
| `neo4j+s://` / `bolt+s://` | Same, with TLS (verified certificate) |

On a cluster, a read on a *secondary* may not yet see a write you just made on the *primary*. A **bookmark** is a marker for "the state after my write". Sessions that share a bookmark wait until the server has caught up. `execute_query` and sessions on one driver pass bookmarks along when you use a shared `BookmarkManager`.

```mermaid
sequenceDiagram
  participant App
  participant Drv as Driver
  participant P as Primary
  participant S as Secondary
  App->>Drv: execute_write
  Drv->>P: write
  P-->>Drv: commit and bookmark b1
  App->>Drv: execute_read with b1
  Drv->>S: read after b1
  S-->>Drv: waits until b1 applied, then answers
  Drv-->>App: includes the new write
```

*Caption: A bookmark makes a read on another server wait until it contains your earlier write.*

---

## Step-by-Step Walkthrough: A Small Data-Access Layer

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m9_repository.py`:

```python
import os
from neo4j import GraphDatabase, RoutingControl, Driver

_driver: Driver | None = None


def start() -> None:
    """Call once at process start."""
    global _driver
    _driver = GraphDatabase.driver(
        os.environ["NEO4J_URI"],
        auth=(os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"]),
        max_connection_pool_size=50,
        connection_acquisition_timeout=10,
    )
    _driver.verify_connectivity()


def stop() -> None:
    if _driver:
        _driver.close()


def get_work(openalex_id: str) -> dict | None:
    """One query, routed to a reader, retried on transient errors."""
    records, _, _ = _driver.execute_query(
        "MATCH (w:Work {openalex_id: $oid}) RETURN w.title AS title, w.publication_year AS year",
        oid=openalex_id,
        database_="neo4j",
        routing_=RoutingControl.READ,
    )
    return records[0].data() if records else None


def _cite(tx, citing: str, cited: str) -> None:
    # Idempotent: MERGE means a retry creates nothing twice
    tx.run(
        """
        MATCH (a:Work {openalex_id: $citing}), (b:Work {openalex_id: $cited})
        MERGE (a)-[:CITES]->(b)
        """,
        citing=citing, cited=cited,
    )


def add_citation(citing: str, cited: str) -> None:
    with _driver.session(database="neo4j") as session:
        session.execute_write(_cite, citing, cited)
```

Use it from a web framework by calling `start()` in the startup hook and `stop()` in the shutdown hook.

**Expected Output (shape):**
```text
>>> start(); add_citation("W1", "W2"); get_work("W1")
{'title': 'Attention Is All You Need', 'year': 2017}
```

> [!WARNING]
> Never swallow `neo4j.exceptions.ServiceUnavailable`. When it escapes after retries, the right response is a 503 and an alert, not an empty result. An empty list that means "database down" looks identical to "no data" and corrupts business logic silently.

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Driver per request** | Connection exhaustion, high latency | One driver per process |
| **Sharing a session across threads** | Corrupt state, odd errors | One session per task |
| **Side effects inside `execute_write`** | Duplicate emails on retry | Do side effects after the transaction commits |
| **String-built Cypher** | Injection, plan-cache misses | Use parameters |
| **Reading all rows of a huge result into a list** | Out of memory in the app | Iterate lazily with a session and process in batches |
| **Using `bolt://` against a cluster** | No failover, writes fail on followers | Use `neo4j://` |

---

## Practice Exercises

### Easy: Fix the Query
Rewrite `f"MATCH (a:Author {{name: '{name}'}}) RETURN a"` safely.

<details>
<summary>Show Solution</summary>

`driver.execute_query("MATCH (a:Author {name: $name}) RETURN a", name=name, database_="neo4j")`

</details>

### Medium: Why Must the Function Be Idempotent?
Explain what goes wrong with `CREATE` inside `execute_write` if the first attempt commits but the connection drops before the reply.

<details>
<summary>Show Solution</summary>

The driver cannot tell whether the commit happened, so it retries. `CREATE` then runs twice and makes a duplicate. Use `MERGE` on a uniquely constrained key so the second run is a no-op.

</details>

### Hard: Read Your Own Write
On a cluster, a user posts a comment, is redirected to a page that reads from a secondary, and the comment is missing. Give two fixes.

<details>
<summary>Show Solution</summary>

(1) Use a shared bookmark manager (or pass the bookmark from the write session into the read session) so the secondary waits. (2) Route that single read to the primary with `RoutingControl.WRITE` for the first seconds after a write.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "How do you use the Neo4j driver in a web service, and what do you do about transient failures?"

<details>
<summary>Show Solution</summary>

"One driver created at startup and closed at shutdown, because it owns the pool and routing table and is thread-safe. A session per request, never shared. Reads and writes go through `execute_query` or managed transactions, which retry transient errors such as deadlocks or leader changes, so my transaction functions are idempotent: `MERGE` on constrained keys, no external side effects inside. All queries are parameterised. On a cluster I use `neo4j://` for routing and bookmarks for read-your-writes. If retries are exhausted I return a 503, never an empty result."

</details>

---

## Quiz

1. How many drivers should a process create?
   - A) One, shared
   - B) One per request
   - C) One per query
   - D) One per thread
2. Which API retries on transient errors?
   - A) `execute_read` / `execute_write` and `execute_query`
   - B) Auto-commit `session.run`
   - C) None
   - D) Only `driver.close`
3. Why must code inside `execute_write` be safe to repeat?
   - A) The driver may re-run it after an ambiguous failure
   - B) Python requires it
   - C) Cypher forbids side effects
   - D) Sessions are thread-safe
4. What does `neo4j://` do that `bolt://` does not?
   - A) Uses a routing table to find the leader and readers
   - B) Encrypts data
   - C) Compresses data
   - D) Caches results
5. What is a bookmark for?
   - A) Making a later read wait until it includes an earlier write
   - B) Saving a favourite query
   - C) Marking an index
   - D) Naming a database

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m9_repository.py` with `start`, `stop`, `get_work` and `add_citation` for the OpenAlex service.

---

## Summary
1. One driver per process, one session per unit of work.
2. Managed transactions retry. Keep them idempotent.
3. Parameterise everything. Labels and types cannot be parameters.
4. Use `neo4j://` and bookmarks on clusters.

---

## Glossary
- **Driver:** The thread-safe object that owns connections and routing.
- **Managed transaction:** A transaction function the driver can retry.
- **Routing table:** The list of which servers can take reads and writes.
- **Bookmark:** A token naming a committed state, used for read-your-writes.

---

## Next Lesson
In [Lesson 9.6: Running Neo4j in Production](../06-running-neo4j-in-production-docker-security-backup-and-monitoring/README.md), you will configure, secure, back up and monitor a server.

---

## Further Reading
- [Neo4j Python Driver Manual](https://neo4j.com/docs/python-manual/current/) — Neo4j Official Documentation
- [Neo4j Driver: Transactions and retries](https://neo4j.com/docs/python-manual/current/transactions/) — Neo4j Official Documentation
- [Neo4j Operations Manual: Causal consistency](https://neo4j.com/docs/operations-manual/current/clustering/introduction/) — Neo4j Official Documentation
