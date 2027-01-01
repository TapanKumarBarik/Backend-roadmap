# 0.2 · How to Install Neo4j on Windows, macOS or Linux

<!-- hero: hld -->
**Track 00 · Environment Setup · Lesson 2 of 7**

To install Neo4j locally, download **Neo4j Desktop**, create a database instance and start it. Open **Query** and run `RETURN 1 AS ready`. If you see **1**, you can run Cypher. You can do this first check without Python, plugins or a dataset.

## Install Neo4j Desktop

Choose **Neo4j Desktop** in the [official download center](https://neo4j.com/deployment-center/). Pick the installer for your operating system.

| System | Install and open Desktop |
| --- | --- |
| Windows | Run the downloaded installer, complete the setup wizard and open Neo4j Desktop from Start. |
| macOS | Open the downloaded `.dmg`, drag Neo4j Desktop into Applications and launch it there. |
| Linux | Make the downloaded AppImage executable in its file properties, then open it. If it will not start, check the [Linux requirements](https://neo4j.com/docs/desktop/current/installation/). |

## Create and start your first database

1. In a new Desktop installation, choose **Get started**. In an existing project, choose **Create** and select a local instance.
2. Name it `first-graph`. Keep the suggested database version unless your project needs a specific one. Save the database username and password.
3. Select **Create**. If the instance says **New**, select **Start** and wait until it is running.
4. Open **Query** for that instance. Select the user database, usually `neo4j`. The `system` database is for administration.

An **instance** is the server process. A **database** is where your graph lives. Installing Desktop gives you the management app. Starting the instance gives your query a server to talk to. See [Neo4j’s illustrated instance setup](https://neo4j.com/docs/desktop/current/operations/instance-management/) if your screen looks different.

**Already using Docker or Aura?** Keep that instance and use its connection details. The Python walkthrough below includes both alternatives.

## Verify your first query

Open Query for the running instance. Run these two statements separately in the same database.

```cypher
RETURN 1 AS ready
```

```cypher
MATCH (n) RETURN count(n) AS nodes
```

The first result should be **1**. The second can be **0** on a fresh database. That zero means the query worked and the database has no nodes yet.

| What you see | Check first |
| --- | --- |
| Connection refused | Check that the local instance is running and copy its Bolt address. The browser HTTP port is a different service. |
| Authentication failed | Use the database credentials for this instance. Your Aura account login is separate. |
| Query works in the browser but Python fails | Compare the URI, encryption scheme and database name. For Aura, copy the supplied URI including `neo4j+s://`. |

> [!sixty]
> 1. **Start with a connection test.** Run `RETURN 1 AS ready` before loading data. A result of `1` confirms that this session can execute Cypher.
> 2. **Use the official `neo4j` 6.x Python driver.** Legacy `neo4j-driver` and `py2neo` are deprecated; connect over Bolt (`bolt://localhost:7687` locally or `neo4j+s://...` for Aura Free).
> 3. **Know your plugin boundaries.** Docker (`neo4j:5-community`) and Neo4j Desktop support full APOC and GDS; Aura Free includes APOC Core only (use our NetworkX fallbacks for GDS).
> 4. **Keep secrets in `.env` and gitignored.** Never commit database passwords or Aura credentials to Git.
> 5. **Pair `CREATE CONSTRAINT ... IS UNIQUE` with `MERGE` and `$parameters`.** Uniqueness constraints prevent duplicate nodes under concurrency, and parameter binding prevents Cypher injection while enabling query-plan caching.

Picture a bank's fraud detection team investigating a suspicious transfer. Account A sent money to Account B, which paid Shell Company C, whose director shares a phone number with Account D. In a relational database (SQL), every extra hop requires another `JOIN` across an index—so a 5-hop ring query scans millions of index entries and stalls at checkout.

**Neo4j** avoids that index-join penalty using **index-free adjacency**: every node directly stores physical pointers to its connected relationships on disk. Traversing from a researcher to their 50 papers and co-authors takes microseconds regardless of whether the entire database holds 10,000 papers or 100 million.

In this lesson, you will set up a running Neo4j instance (locally via Docker or Desktop, or in the cloud with **Neo4j Aura Free**), install the official **`neo4j` 6.x Python driver**, and execute your first idempotent graph write.

---

## Roadmap

After this lesson, you will be able to:
- Install Neo4j locally (via Docker or Desktop) or provision Neo4j Aura Free and verify Bolt connectivity.
- Configure APOC and Graph Data Science (GDS) plugin readiness and understand Aura Free's plugin boundaries.
- Execute an idempotent `MERGE` write with uniqueness constraints and `$parameter` binding using `neo4j` 6.x.

> [!key]
> Use a uniqueness constraint for a stable identifier. A repeated import should match the existing person even when their display name changes.

---

## Core Concepts

### 1. Neo4j & Index-Free Adjacency
- **Formal Definition (Neo4j Documentation):** Neo4j is a native graph database storing data as a **Labeled Property Graph (LPG)**—nodes with labels and properties, connected by typed, directed relationships with properties—using **index-free adjacency** so each node directly references its adjacent relationships.
- **Plain-English Explanation:** Instead of looking up foreign keys in a separate table at query time, each Neo4j node already knows the exact memory/disk addresses of its neighbors.
- **Analogy:** A SQL `JOIN` is like looking up every person's phone number in a city directory every time you make a call; index-free adjacency is having speed-dial buttons wired directly between friends.
- **Maturity:** **Widely used in industry** (finance, supply chain, recommendations, identity/access graphs, GraphRAG).

### 2. Bolt Protocol & The Official `neo4j` 6.x Python Driver
- **Plain-English Explanation:** **Bolt** is Neo4j's binary TCP protocol (port `7687`) used by drivers to send **Cypher** queries and stream typed records efficiently.
- **URI Schemes:**
  - `bolt://localhost:7687` — unencrypted direct connection to a single local instance.
  - `neo4j+s://xxxx.databases.neo4j.io` — TLS-encrypted, routing-aware connection required by **Neo4j Aura**.
- **Driver Rule:** Always install `neo4j` (v6.x). The legacy `neo4j-driver` package name is deprecated starting in 6.0.0, and `py2neo` is unmaintained/deprecated.

### 3. Plugins: APOC & Graph Data Science (GDS)
- **APOC (Awesome Procedures on Cypher):** A standard utility library adding batching (`apoc.periodic.iterate`), JSON loading, and graph refactoring.
- **GDS (Graph Data Science):** Neo4j's analytics engine for PageRank, Louvain community detection, node embeddings, and link prediction.
- **Edition Note:** **Neo4j Aura Free** includes **APOC Core** out of the box, **but does not include GDS or APOC Extended**. Whenever a later lesson uses GDS, we will provide both the Neo4j GDS version (local Desktop/Docker) **and** a pure-Python **NetworkX** fallback for Aura Free learners.

> [!model]
> **Traversal cost.** A graph can follow relationships from a known starting node. The work still depends on how many edges the query visits. A single celebrity with millions of followers can make one hop expensive. Compare actual plans with `PROFILE`.

> [!pitfall]
> **Unconstrained `MERGE` + String Interpolation:** Running `MERGE` without a uniqueness constraint falls back to full label scans and can create duplicate nodes under concurrent writes. Likewise, interpolating Python f-strings into Cypher disables query-plan caching and opens Cypher injection—always use `$param` binding.

---

## Deployment Options Compared

| Option | Setup Speed | APOC & GDS Support | Cost | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Docker (`neo4j:5-community`)** | 1 command (fastest) | Full APOC + GDS plugins | Free | Developers with Docker installed |
| **Neo4j Desktop** | Installer GUI | One-click APOC & GDS | Free | Visual learners & local exploration |
| **Neo4j Aura Free** | Browser signup (zero install) | APOC Core only (no GDS) | Free tier | Learners who cannot run Docker/Desktop locally |

---

## Benefits and Limitations

- **Benefits:** Constant-time neighborhood traversal, expressive visual **Cypher** syntax, native vector indexes (Module 10), and built-in Browser UI at `http://localhost:7474`.
- **Limitations:** Not designed for wide-column petabyte analytical scans (where Parquet/Spark/BigQuery shine) or formal OWL 2 open-world logical inference (where RDF/Protégé shine).

---

## Architecture Diagram

```mermaid
flowchart TD
  PY["Python 3.12+ (.venv)<br/>neo4j 6.x Driver"] -->|"Bolt / TLS (7687)<br/>Parameterized Cypher"| DB["Neo4j 5.x Engine"]
  DB --> LPG["Labeled Property Graph<br/>Nodes + Typed Relationships"]
  DB -.->|"Optional Plugins"| EXT["APOC Core & GDS"]
```

*Caption: Python communicates with Neo4j over the binary Bolt protocol (port 7687) using parameterized Cypher queries.*

---

## Hands-On Walkthrough: Connect Python to Neo4j

**Python example** · Python 3.12 or newer, the Neo4j 6.x driver and a running instance.

### Step 1: Start Neo4j
**Desktop** · If your query returned 1, use that instance. Copy its Bolt URI and skip to Step 2.

**Docker** · For a separate local instance, use a free pair of host ports. This Bash example prompts for a fresh password and binds the two ports to your machine. Skip it if Desktop already uses these ports.
```bash
read -rsp 'Choose a new Neo4j password: ' KG_PASSWORD
echo
docker run -d \
  --name kg-neo4j \
  -p 127.0.0.1:7474:7474 -p 127.0.0.1:7687:7687 \
  -e "NEO4J_AUTH=neo4j/${KG_PASSWORD:?Enter a password}" \
  -e NEO4J_PLUGINS='["apoc","graph-data-science"]' \
  neo4j:5-community
unset KG_PASSWORD
```
Open `http://localhost:7474` after startup and sign in as `neo4j`. Use `docker logs kg-neo4j` if the server does not start. The password is available to anyone with permission to inspect the container. Use this setup for local practice only.

**Aura Free** · Create a free instance at `https://neo4j.com/cloud/aura-free/`, download the generated `.txt` credentials file, and note your `neo4j+s://...` URI and password.

### Step 2: Install the Official `neo4j` 6.x Driver
Activate `.venv` inside `kg-course/` and install `neo4j` and `python-dotenv`:

```bash
pip install "neo4j>=6.0,<7.0" python-dotenv
```

### Step 3: Store Credentials Safely in `.env`
Add `.env` to `.gitignore`. In `kg-course/.env`, replace the example values with your instance URI, database username and password. Keep the full encrypted URI for Aura.

```env
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=replace_with_your_database_password
```

### Step 4: Verify Connectivity & Run an Idempotent `MERGE`
Create `src/verify_neo4j.py`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()

URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        # 1. Verify network & auth handshake
        driver.verify_connectivity()
        print("Connected to Neo4j:", URI)

        # 2. Enforce uniqueness constraint (idempotent)
        driver.execute_query(
            "CREATE CONSTRAINT work_id_unique IF NOT EXISTS "
            "FOR (w:Work) REQUIRE w.openalex_id IS UNIQUE",
            database_="neo4j",
        )

        # 3. Idempotent write with MERGE + parameter binding
        records, summary, _ = driver.execute_query(
            """
            MERGE (w:Work {openalex_id: $oid})
            ON CREATE SET w.title = $title, w.year = $year
            RETURN w.openalex_id AS id, w.title AS title
            """,
            oid="W_SMOKE_TEST_001",
            title="Smoke Test Paper on Knowledge Graphs",
            year=2026,
            database_="neo4j",
        )
        print("Created/Matched:", records[0].data())
        print("Nodes created:", summary.counters.nodes_created)

        # 4. Cleanup smoke-test node
        driver.execute_query(
            "MATCH (w:Work {openalex_id: $oid}) DELETE w",
            oid="W_SMOKE_TEST_001",
            database_="neo4j",
        )
        print("Smoke-test node cleaned up.")


if __name__ == "__main__":
    main()
```

**Run it:**
```bash
python src/verify_neo4j.py
```

**Expected Output (first run):**
```text
Connected to Neo4j: bolt://localhost:7687
Created/Matched: {'id': 'W_SMOKE_TEST_001', 'title': 'Smoke Test Paper on Knowledge Graphs'}
Nodes created: 1
Smoke-test node cleaned up.
```

---

## Common Mistakes

1. **Mistake:** Installing `py2neo` or `neo4j-driver` instead of `neo4j`.
   - **What you will observe:** Deprecation warnings or incompatibility with Neo4j 5.x/6.x features.
   - **Fix:** Always use `pip install neo4j` (`6.x`).
2. **Mistake:** Using `bolt://` instead of `neo4j+s://` when connecting to Aura Free.
   - **What you will observe:** Connection/TLS handshake failure.
   - **Fix:** Copy the exact `neo4j+s://...` URI from your Aura console into `.env`.
3. **Mistake:** Using string f-strings (`f"MERGE (w:Work {{title: '{title}'}})"`) instead of `$parameters`.
   - **What you will observe:** Cypher injection vulnerability and missed query-plan caching.
   - **Fix:** Always pass values as `$param` arguments to `driver.execute_query(...)`.

---

## Practice Exercises

### Easy: Check APOC Availability
Write a Cypher query via `driver.execute_query("RETURN apoc.version() AS v")` inside a `try/except` block to report whether APOC is installed.

<details>
<summary>Show Solution</summary>

```python
try:
    records, _, _ = driver.execute_query("RETURN apoc.version() AS v", database_="neo4j")
    print("APOC version:", records[0]["v"])
except Exception as err:
    print("APOC not available:", err)
```

</details>

### Medium: Idempotency Proof
Remove the cleanup `DELETE` temporarily and run the `MERGE` block twice in a row. Assert that `summary.counters.nodes_created` is `1` on the first run and `0` on the second run.

<details>
<summary>Show Solution</summary>

```python
for run in (1, 2):
    _, summary, _ = driver.execute_query(
        "MERGE (w:Work {openalex_id: $oid}) ON CREATE SET w.title = $t",
        oid="W_IDEM_TEST",
        t="Idempotency Check",
        database_="neo4j",
    )
    print(f"Run {run} nodes_created:", summary.counters.nodes_created)
# Run 1 -> 1, Run 2 -> 0
```

</details>

### Challenging: Multi-Track Smoke Node
Extend `verify_neo4j.py` to accept a track name (`openalex`, `musicbrainz`, `openfoodfacts`) from `sys.argv` and create/clean up a domain-appropriate constrained node (`Work`, `Artist`, or `Product`) with a matching uniqueness constraint.

<details>
<summary>Show Solution</summary>

```python
TRACK_MAP = {
    "openalex": ("Work", "openalex_id", "W_TEST"),
    "musicbrainz": ("Artist", "mbid", "A_TEST"),
    "openfoodfacts": ("Product", "code", "P_TEST"),
}
label, key, val = TRACK_MAP.get(track, TRACK_MAP["openalex"])
driver.execute_query(
    f"CREATE CONSTRAINT IF NOT EXISTS FOR (n:{label}) REQUIRE n.{key} IS UNIQUE",
    database_="neo4j",
)
driver.execute_query(
    f"MERGE (n:{label} {{{key}: $val}}) DELETE n",
    val=val,
    database_="neo4j",
)
```

</details>

---

## Practice Labs & Active Recall

### Query Execution & Constraint Flow

```mermaid
sequenceDiagram
  participant Py as Python (neo4j 6.x)
  participant Bolt as Bolt Pool (7687)
  participant Eng as Neo4j 5.x Engine
  Py->>Bolt: execute_query(MERGE + $oid, database_="neo4j")
  Bolt->>Eng: Lookup unique index on :Work(openalex_id)
  alt Node exists
    Eng-->>Py: Match node (nodes_created = 0)
  else New node
    Eng-->>Py: Create node + ON CREATE SET (nodes_created = 1)
  end
```

*Caption: A uniqueness constraint lets Neo4j use an index to find a node by its identifier before deciding whether to create it.*

### In-Page Guided Labs

> [!exercise] Lab 1: Verify Parameterized `MERGE` Idempotency
> **Goal:** Prove that running the same constrained `MERGE` twice creates exactly 1 node on the first execution and 0 nodes on the second.
>
> **Input:** Run `driver.execute_query(...)` twice with `oid="W_LAB_001"` and `title="Idempotency Lab"` after creating `work_id_unique`.
>
> **Expected Output:**
> ```text
> Run 1: nodes_created=1, title='Idempotency Lab'
> Run 2: nodes_created=0, title='Idempotency Lab'
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Ensure the uniqueness constraint exists first (`CREATE CONSTRAINT work_id_unique IF NOT EXISTS FOR (w:Work) REQUIRE w.openalex_id IS UNIQUE`).
> 2. Execute:
>    ```python
>    cypher = """
>    MERGE (w:Work {openalex_id: $oid})
>    ON CREATE SET w.title = $title
>    RETURN w.title AS title
>    """
>    for run in (1, 2):
>        records, summary, _ = driver.execute_query(
>            cypher, oid="W_LAB_001", title="Idempotency Lab", database_="neo4j"
>        )
>        print(f"Run {run}: nodes_created={summary.counters.nodes_created}, title={records[0]['title']!r}")
>    ```
> 3. **Why it works:** The uniqueness constraint creates a backing index and acquires a lock on the key `W_LAB_001`, guaranteeing that concurrent or repeated `MERGE` calls never insert duplicate `Work` nodes.
>
> </details>

> [!exercise] Lab 2: Inspect Bolt & Plugin Capabilities Across Editions
> **Goal:** Write a capability probe that reports whether your Neo4j instance supports APOC and GDS (distinguishing local Docker/Desktop from Aura Free).
>
> **Input:** Execute `RETURN apoc.version() AS apoc` and `RETURN gds.version() AS gds` inside separate `try/except` blocks.
>
> **Expected Output:**
> ```text
> Local Docker/Desktop: apoc=5.x.x, gds=2.x.x
> Aura Free:            apoc=5.x.x (Core), gds=UNAVAILABLE (use NetworkX fallback)
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run each procedure in its own `try/except Neo4jError` block:
>    ```python
>    from neo4j.exceptions import Neo4jError
>
>    for name, q in [("APOC", "RETURN apoc.version() AS v"), ("GDS", "RETURN gds.version() AS v")]:
>        try:
>            recs, _, _ = driver.execute_query(q, database_="neo4j")
>            print(f"{name}: {recs[0]['v']}")
>        except Neo4jError as err:
>            print(f"{name}: UNAVAILABLE ({err.code})")
>    ```
> 2. **Why it works:** Detecting plugin availability at runtime lets your pipeline automatically switch from `gds.*` procedures to NetworkX fallbacks on Aura Free without crashing mid-job.
>
> </details>

### Spot the Bug Challenge

Identify the **three** production bugs in this Neo4j loader snippet:

```python
from neo4j import GraphDatabase

driver = GraphDatabase.driver("bolt://my-aura-id.databases.neo4j.io:7687", auth=("neo4j", "hardcoded123"))

def upsert_work(oid: str, title: str) -> None:
    query = f"MERGE (w:Work {{openalex_id: '{oid}'}}) SET w.title = '{title}'"
    driver.execute_query(query)
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug 1 (Wrong URI scheme for Aura):** Aura requires `neo4j+s://...` (TLS + routing), not `bolt://`.
2. **Bug 2 (Hardcoded secret):** Password is in source code instead of `os.environ["NEO4J_PASSWORD"]` via `.env`.
3. **Bug 3 (Cypher injection & plan-cache miss):** Using an f-string breaks if `title` contains an apostrophe (`'`), opens Cypher injection, and forces Neo4j to recompile a new query plan on every call.
4. **Fix:**
   ```python
   driver.execute_query(
       "MERGE (w:Work {openalex_id: $oid}) SET w.title = $title",
       oid=oid,
       title=title,
       database_="neo4j",
   )
   ```

</details>

### What Breaks at 10x Scale? & Trace

Suppose you load **10x** more papers (**1,000,000 `Work` nodes**) **without** a uniqueness constraint on `:Work(openalex_id)`:

1. **Without Constraint:** Every `MERGE (w:Work {openalex_id: $oid})` performs a `NodeByLabelScan` across all existing `:Work` nodes.
   - At **100k nodes**, 100k `MERGE`s scan ~5 billion node checks (~50k avg × 100k) -> minutes.
   - At **1M nodes** (10x), 1M `MERGE`s scan **~500 billion** node checks (`O(N^2)`) -> hours/timeouts, plus concurrent writers create duplicate `:Work` nodes!
2. **With a uniqueness constraint:** Check the plan for a unique index seek. Time the same import twice and compare row counts. The index reduces lookup work, while batching, storage and transaction size still affect elapsed time.
3. **Trace:** `No Constraint -> NodeByLabelScan per MERGE -> O(N^2) CPU & Page-Cache Thrash -> Timeouts + Duplicate Nodes`.

### When to Use vs. When NOT to Use Neo4j (LPG)

| Scenario | Use Neo4j? | Better Alternative / Anti-Pattern |
| :--- | :--- | :--- |
| 3–6 hop neighborhood traversals, fraud rings, citation paths | **Yes** — index-free adjacency | **Anti-pattern:** Deep `WITH RECURSIVE` SQL joins |
| Storing edge attributes (`year`, `weight`, `role`) directly on relationships | **Yes** — native relationship properties | N/A |
| Wide-column petabyte aggregations (`SUM`/`AVG` over 10B rows) | **No** | Use DuckDB, Parquet, Spark, or BigQuery |
| Formal OWL 2 open-world logical entailment & W3C SHACL contracts | **No** (alone) | Use RDF/OWL/SHACL (Modules 4–7) or bridge with `n10s` |

### Explain Out Loud in 60s (Active Recall)

1. **What is index-free adjacency and why does it matter for multi-hop queries?**
   <details>
   <summary>Model Answer</summary>

   Each node in Neo4j stores direct physical pointers to its adjacent relationships on disk. Following an edge is a pointer dereference rather than a global B-Tree index lookup, so per-hop traversal cost depends on the node's local degree rather than total database size.
   </details>

2. **Why must `MERGE` always be paired with a uniqueness constraint and `$parameters`?**
   <details>
   <summary>Model Answer</summary>

   Without a uniqueness constraint, `MERGE` falls back to scanning all nodes with that label (`O(N^2)` for bulk loads) and can create duplicates under concurrency. `$parameters` prevent Cypher injection and allow Neo4j to reuse compiled query execution plans.
   </details>

3. **How do local Docker/Desktop Neo4j and Neo4j Aura Free differ in plugin support?**
   <details>
   <summary>Model Answer</summary>

   Local Docker (`neo4j:5-community`) and Desktop can run both full APOC and Graph Data Science (GDS). Aura Free includes APOC Core only and excludes GDS—so GDS lessons provide pure-Python NetworkX fallbacks for Aura Free users.
   </details>

---

## Interview questions

> [!interview]
> **Why does Neo4j outperform relational databases on deep multi-hop traversals?**  
> Neo4j uses **index-free adjacency**: each node directly stores physical pointers to its adjacent relationships on disk. Traversing 4–6 hops only touches the visited neighborhood rather than probing global B-Tree indexes at every hop.

> [!interview]
> **Why must you create a uniqueness constraint before running `MERGE` in production?**  
> Without a uniqueness constraint (and its backing index), `MERGE` performs a label scan and is vulnerable to race conditions where two concurrent transactions both see no match and create duplicate nodes.

> [!interview]
> **Why should Cypher queries always use `$parameters` instead of Python string formatting?**  
> Parameterized queries (`$oid`, `$title`) prevent Cypher injection and allow Neo4j to compile and cache the query execution plan once across thousands of calls.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Neo4j Setup & Driver Quiz](/practice/quiz/kg-install-and-configure-neo4j/).

<details>
<summary><strong>1. Why does Neo4j outperform SQL databases on deep multi-hop traversals?</strong></summary>

It uses **index-free adjacency**, storing direct physical relationship pointers on each node instead of probing global join indexes on every hop.
</details>

<details>
<summary><strong>2. Which Python package should you install for Neo4j in new projects?</strong></summary>

The official **`neo4j` (6.x)** package (`neo4j-driver` and `py2neo` are deprecated).
</details>

<details>
<summary><strong>3. What URI scheme does Neo4j Aura Free require?</strong></summary>

**`neo4j+s://`** (TLS-encrypted, routing-aware Bolt connection).
</details>

<details>
<summary><strong>4. Which statement about Neo4j Aura Free plugins is accurate?</strong></summary>

It includes **APOC Core**, but **not** GDS or APOC Extended (use local Docker/Desktop for GDS or the course's NetworkX fallbacks).
</details>

<details>
<summary><strong>5. Why should you create a uniqueness constraint before running <code>MERGE</code> at scale?</strong></summary>

Without a constraint/index, `MERGE` falls back to full label scans and risks duplicate nodes under concurrent writes.
</details>

---

> [!cheatsheet] Neo4j Setup & Python Driver — Master Cheat Sheet
> ### 1. Connection & Auth
> - **Local Bolt:** `bolt://localhost:7687` (Docker/Desktop)
> - **Aura Free:** `neo4j+s://<id>.databases.neo4j.io` (TLS + routing)
> - **Driver:** `pip install "neo4j>=6.0,<7.0" python-dotenv`
>
> ### 2. Safe Write Pattern
> - **Constraint first:** `CREATE CONSTRAINT work_id_unique IF NOT EXISTS FOR (w:Work) REQUIRE w.openalex_id IS UNIQUE`
> - **Idempotent write:** `driver.execute_query("MERGE (w:Work {openalex_id: $oid}) ...", oid=..., database_="neo4j")`
>
> ### 3. Setup Checklist
> - [ ] Neo4j 5.x running (Docker `neo4j:5-community`, Desktop, or Aura Free)
> - [ ] `.env` created with `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD` and added to `.gitignore`
> - [ ] `driver.verify_connectivity()` succeeds
> - [ ] `python src/verify_neo4j.py` creates and cleans up smoke node idempotently

---

## Guided Project Update
- **Added:** `.env` credential template, `.gitignore` safety rule, and `src/verify_neo4j.py` proving Bolt connectivity, uniqueness constraint creation (`Work.openalex_id`), and idempotent `MERGE` writes.
- **Verification:** Run `python src/verify_neo4j.py` and confirm `Nodes created: 1` followed by clean deletion.

---

## Summary
1. Neo4j stores Labeled Property Graphs with **index-free adjacency** for fast multi-hop traversals.
2. Always use the official **`neo4j` 6.x** Python driver (`GraphDatabase.driver`) with `$parameter` binding.
3. Local Docker/Desktop supports full **APOC** and **GDS**; **Aura Free** supports **APOC Core** (we will provide NetworkX fallbacks for GDS).
4. Keep credentials in `.env` (never committed to Git).
5. Pair `CREATE CONSTRAINT ... IS UNIQUE` with `MERGE` for safe, idempotent graph writes.

---

## Glossary
- **Index-Free Adjacency:** Once the starting node is known, a traversal can follow its relationships directly. The number of matching paths still matters.
- **Bolt Protocol:** Neo4j's binary TCP protocol (default port `7687`) used by drivers to execute Cypher queries.
- **Cypher:** Neo4j's declarative ASCII-art graph query language (e.g., `(a)-[:CITES]->(b)`).
- **`MERGE`:** A Cypher clause that matches an existing pattern or creates it if missing, enabling idempotent writes.
- **APOC:** *Awesome Procedures on Cypher* — Neo4j's standard library of utility procedures and functions.
- **GDS (Graph Data Science):** Neo4j's graph analytics and machine-learning plugin (PageRank, Louvain, FastRP, link prediction).

---

## Next Lesson
In [Lesson 0.3: Installing Protégé and Configuring Ontology Reasoners](../03-install-protege-and-reasoners/README.md), you will install Protégé `5.6.9`, run the HermiT reasoner on your first OWL 2 ontology, and inspect the resulting Turtle file in Python.

---

## Further Reading
- [Neo4j Python Driver Manual (`6.x`)](https://neo4j.com/docs/python-manual/current/) — Neo4j Official Documentation
- [Neo4j Cypher Manual (`MERGE` & Constraints)](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
- [Neo4j Data Modeling Guide](https://neo4j.com/docs/getting-started/current/data-modeling/) — Neo4j Official Documentation
