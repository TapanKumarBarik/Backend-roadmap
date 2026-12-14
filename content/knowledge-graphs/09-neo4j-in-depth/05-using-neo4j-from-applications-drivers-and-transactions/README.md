# 9.5 · Using Neo4j from Applications: Drivers, Sessions and Managed Transactions

<!-- hero: hld -->
**Track 09: Neo4j in Depth · Lesson 5 of 8** · Prerequisites: [Lesson 9.1](../01-inside-neo4j-storage-transactions-and-memory/README.md), [Lesson 3.5](../../03-cypher-and-graph-querying/05-merge-semantics-and-idempotent-writes/README.md) · Estimated Reading Time: 35 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Create one `GraphDatabase.driver` per process.** The driver is thread-safe and owns the connection pool and routing table; creating a driver per request exhausts connections and adds TCP/auth overhead.
> 2. **Sessions are short-lived and not thread-safe.** Open one session per unit of work (or use `driver.execute_query`), and never share a session across threads.
> 3. **Use managed transactions (`execute_read` / `execute_write` / `execute_query`) for automatic retries.** Because transaction functions may re-run after transient errors, make them idempotent (`MERGE` on constrained keys) with zero external side effects inside.
> 4. **Always parameterise queries (`$id`), never f-strings.** Parameters prevent Cypher injection and let Neo4j reuse compiled query plans; validate dynamic labels/types against an allow-list.
> 5. **Use `neo4j://` + bookmarks on clusters.** `neo4j://` routes writes to the leader and reads to followers, while bookmarks guarantee read-your-writes across secondaries.

Every lesson so far ran queries from a script. A real service runs thousands of them per second, from many threads, against a database that sometimes restarts or fails over. The official **driver** handles most of that for you, if you use it the way it was designed.

---

## Roadmap

Building a resilient service layer on Neo4j requires proper driver lifecycle management, idempotent managed transactions, parameterised queries, and cluster-aware routing with bookmarks.

After this lecture you will be able to:
- Create **one driver per process** and understand its connection pool.
- Use `execute_query` for simple calls and **managed transactions** (`execute_read`, `execute_write`) for retries.
- Always **parameterise** queries, and map results to plain data.
- Use **bookmarks** to read your own writes across servers.

> [!key]
> Instantiate one process-wide `Driver`, run parameterised queries inside idempotent managed transactions (`execute_query` / `execute_write`), connect to clusters via `neo4j://` with bookmarks, and surface `ServiceUnavailable` as HTTP 503 rather than an empty list.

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

> [!model]
> Think of **`neo4j://` + bookmarks** like a courier tracking slip: when your write finishes on the primary, you get receipt `b1`; handing `b1` to a secondary makes it wait until its ledger catches up to `b1` before answering your read.

> [!pitfall]
> **Calling external APIs or sending emails inside `execute_write`, or swallowing `ServiceUnavailable`.** Because managed transactions automatically retry on transient errors, side effects inside `execute_write` will fire twice—and returning `[]` on `ServiceUnavailable` disguises a database outage as "no data."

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
  participant D as App / Driver
  participant P as Primary
  participant S as Secondary
  D->>P: execute_write
  P-->>D: commit + bookmark b1
  D->>S: execute_read (bookmark b1)
  S-->>D: waits for b1, returns new write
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

## Practice Labs & Active Recall

### Lab 1: Process-Wide Driver + Idempotent `execute_write`
> [!exercise]
> **Goal:** Refactor a FastAPI repository function so it reuses a single process-wide `Driver`, uses parameterised `MERGE` inside `execute_write`, and maps `ServiceUnavailable` to HTTP 503 instead of returning `[]`.
>
> **Concrete Input:**
> - Request payload: `{"src": "W1001", "dst": "W2002"}`
> - Simulated transient network drop right after primary commit ACK.
>
> **Expected Output:**
> - Driver retries `add_citation` automatically; `MERGE` on `(:Work {id: $src})-[:CITES]->(:Work {id: $dst})` produces **1** edge (0 duplicates).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> def _merge_citation(tx, src: str, dst: str):
>     tx.run(
>         "MATCH (a:Work {id: $src}), (b:Work {id: $dst}) "
>         "MERGE (a)-[:CITES]->(b)",
>         src=src, dst=dst,
>     )
>
> def add_citation(driver, src: str, dst: str):
>     try:
>         with driver.session(database="neo4j") as session:
>             session.execute_write(_merge_citation, src, dst)
>     except ServiceUnavailable as exc:
>         raise HTTPException(status_code=503, detail="Graph database unavailable") from exc
> ```
> **Why it works:** One `Driver` owns the connection pool and routing table; `execute_write` retries `TransientError`s safely because `MERGE` is idempotent, and `$src`/`$dst` parameters enable query plan caching and block Cypher injection.
>
> </details>

### Lab 2: Causal Consistency with Bookmarks (`read-your-writes`)
> [!exercise]
> **Goal:** Guarantee that an immediate `GET /works/{id}` routed to a cluster secondary sees the citation just written by `POST /citations`.
>
> **Concrete Input:**
> - Cluster: 3 primaries + 2 secondaries via `neo4j://cluster.example.com:7687`.
> - Replication lag to Secondary 2: `120 ms`.
>
> **Expected Output:**
> - Read session receives the write session's bookmark (`b1`), waits `~120 ms` for Secondary 2 to reach `b1`, and returns the newly written citation (zero stale reads).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> with driver.session(database="neo4j") as write_sess:
>     write_sess.execute_write(_merge_citation, "W1001", "W2002")
>     bookmarks = write_sess.last_bookmarks()
>
> with driver.session(database="neo4j", bookmarks=bookmarks) as read_sess:
>     rows = read_sess.execute_read(_get_citations, "W1001")
> ```
> (Or pass a shared `driver.execute_query(..., bookmark_manager=...)` across related requests.)
> **Why it works:** Passing `bookmarks` forces the receiving secondary to wait until its Raft transaction log has applied at least transaction `b1` before executing the read.
>
> </details>

### Spot the Bug: Bookmark-less Stale Read & Side Effects in `execute_write`
> [!exercise]
> **Find the 2 bugs** in this cluster service code:
> ```python
> def create_and_notify(driver, work_id: str):
>     def _tx(tx):
>         tx.run(f"CREATE (w:Work {{id: '{work_id}'}})")
>         requests.post("https://hooks.slack.com/notify", json={"id": work_id})
>     with driver.session() as s:
>         s.execute_write(_tx)
>     # Immediate follow-up read in a fresh session with NO bookmark:
>     return driver.execute_query("MATCH (w:Work {id: $id}) RETURN w", id=work_id, routing_="r")
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (String interpolation + non-idempotent `CREATE` + external HTTP call inside `execute_write`):** f-string interpolation risks Cypher injection and prevents plan caching; on a network blip, `execute_write` retries `_tx`, creating duplicate nodes and firing the Slack webhook twice! **Fix:** Use `$work_id` parameter, `MERGE` with a `UNIQUE` constraint, and send webhooks *after* `execute_write` returns.
> 2. **Bug 2 (Bookmark-less read-after-write on a cluster):** `routing_="r"` can hit a secondary that hasn't replicated the write yet, returning `[]` (stale read). **Fix:** Pass `bookmarks` (or share a `BookmarkManager`) between the write and follow-up read.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale (`500 req/s` across 8 FastAPI workers):
- **Per-request `GraphDatabase.driver()`:** 500 TCP + TLS + auth handshakes/sec = 4,000+ sockets in `TIME_WAIT`, exhausting Neo4j's Bolt thread pool in <60 seconds and spiking p95 latency from `12 ms` to `180+ ms`.
- **Single-driver-per-process trace:** 8 workers × 1 driver each (pool size 50) = max 400 pooled Bolt connections; warm queries reuse connections in `<2 ms` with zero handshake overhead, and `neo4j://` refreshes the routing table automatically every ~300 s or on leader change.

```mermaid
sequenceDiagram
    participant App as FastAPI Worker
    participant L as Primary Leader
    participant F as Secondary Follower
    App->>L: execute_write (MERGE)
    L-->>App: Commit OK + Bookmark b1
    App->>F: execute_read (bookmarks=[b1])
    Note over F: Wait <=120 ms until log >= b1
    F-->>App: Fresh Result (Read-Your-Writes)
```

### When to Use vs. When NOT to Use Driver Patterns
| Scenario | Pattern to Use | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Web API / microservice** | **1 `Driver` per process + `execute_read`/`execute_write`** | Reuses Bolt pool + routing table; retries transient errors automatically. |
| **Immediate read after user write on a cluster** | **Pass `bookmarks` / `BookmarkManager`** | Guarantees causal read-your-writes on secondaries. |
| **Bulk 1M-row backfill (`CALL { } IN TRANSACTIONS`)** | **`session.run` (auto-commit)** | Managed transactions (`execute_write`) forbid `IN TRANSACTIONS` sub-commits. |
| **Sending emails/webhooks inside `execute_write`** | **No (anti-pattern)** | Retries will fire external side effects multiple times. |

### Explain Out Loud in 60s (Active Recall)
1. **Why should you create one `GraphDatabase.driver` per process, yet one `Session` per unit of work?**
   <details><summary>Model Answer</summary>The `Driver` is thread-safe and owns the expensive connection pool and cluster routing table, whereas a `Session` is lightweight, not thread-safe, and tracks causal bookmarks for a single logical unit of work.</details>
2. **Why must functions passed to `execute_write` be idempotent with no external side effects?**
   <details><summary>Model Answer</summary>If a transient error or dropped ACK occurs after commit, the driver automatically retries the transaction function; `MERGE` on a constrained key prevents duplicates, and keeping side effects outside avoids double-firing webhooks.</details>
3. **How do bookmarks solve stale reads on a Neo4j cluster without forcing all reads onto the leader?**
   <details><summary>Model Answer</summary>After a write commits, the server returns a bookmark token (`b1`); passing `b1` to a subsequent read session lets any secondary serve the read as soon as its replication log reaches `b1`.</details>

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

[Take the full 16-question quiz →](/practice/quizzes/kg-neo4j-drivers-transactions/)

---

## Interview questions

> [!interview]
> How do you structure the Neo4j driver in a high-throughput Python web service, and how do you handle transient failures?

<details><summary>What a strong answer covers</summary>

- Create one thread-safe `GraphDatabase.driver(...)` at startup and close it at shutdown so it manages the connection pool and routing table.
- Open one short-lived session per request (never share across threads) or use `driver.execute_query`.
- Use managed transactions (`execute_read`/`execute_write`) with idempotent Cypher (`MERGE` on constrained keys, no external side effects inside), parameterise all inputs, and return HTTP 503 if `ServiceUnavailable` escapes after retries.

</details>

> [!interview]
> What happens if you use `CREATE` instead of `MERGE` inside `execute_write` during a network blip?

<details><summary>What a strong answer covers</summary>

- If the server commits the transaction but the TCP connection drops before the client receives the ACK, the driver cannot tell whether the commit succeeded.
- The managed transaction automatically retries the function, executing `CREATE` a second time and creating duplicate nodes/edges.
- Using `MERGE` backed by a `UNIQUE` constraint makes the retry a safe no-op.

</details>

> [!interview]
> A user writes a record on a Neo4j cluster, is redirected to a read endpoint on a secondary, and does not see their write. How do you fix it?

<details><summary>What a strong answer covers</summary>

- Pass the write session's **bookmark** into the read session (or use `driver.execute_query` with a shared `BookmarkManager`) so the secondary waits until it has replicated that transaction.
- Alternatively, route that immediate follow-up read to the primary with `RoutingControl.WRITE`.

</details>

---

> [!cheatsheet] Neo4j Drivers & Transactions — Master Cheat Sheet
> ### 1. Driver & Transaction API
> - **Driver:** One per process (`start()` / `stop()`); thread-safe; owns pool + routing table.
> - **Session:** One per unit of work; **not** thread-safe.
> - **`execute_query` / `execute_read` / `execute_write`:** Automatic retries on `TransientError` (must be idempotent, no side effects).
> - **`session.run`:** Auto-commit, **no** retries (use for `CALL { } IN TRANSACTIONS` / DDL).
>
> ### 2. Security & Cluster Routing
> - **Parameters:** Always `$param` (allow-list dynamic labels/types).
> - **URI Scheme:** `neo4j://` / `neo4j+s://` for cluster routing; `bolt://` for single instance.
> - **Read-Your-Writes:** Use shared `BookmarkManager` or pass `bookmarks=`.
>
> ### 3. Production Checklist
> - [ ] Single `Driver` initialized at app startup and closed at shutdown
> - [ ] All queries parameterised (`$param`) with no string interpolation
> - [ ] `execute_write` functions are idempotent (`MERGE` + `UNIQUE` constraints) with no external side effects
> - [ ] `ServiceUnavailable` surfaces as 503 + alert, never an empty result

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
