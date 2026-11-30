---
title: "0.2 Installing and Configuring Neo4j Desktop and Aura Free"
seo_title: "Install & Configure Neo4j + Python Driver 6.x (Lesson 0.2)"
description: "Set up Neo4j locally with Docker/Desktop or Aura Free, configure Bolt credentials safely, and run your first idempotent MERGE query in Python."
slug: "install-and-configure-neo4j"
primary_keyword: "install and configure neo4j python"
secondary_keywords:
  - "neo4j aura free setup"
  - "neo4j python driver 6"
  - "neo4j docker community"
  - "cypher merge idempotent"
difficulty: "Beginner"
reading_time: "30 min"
prerequisites:
  - "0.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
  neo4j_db: "5.x / Aura Free"
---

# 0.2 · Installing and Configuring Neo4j Desktop and Aura Free

Picture a bank's fraud detection team investigating a suspicious transfer. Account A sent money to Account B, which paid Shell Company C, whose director shares a phone number with Account D. In a relational database (SQL), every extra hop requires another `JOIN` across an index—so a 5-hop ring query scans millions of index entries and stalls at checkout.

**Neo4j** avoids that index-join penalty using **index-free adjacency**: every node directly stores physical pointers to its connected relationships on disk. Traversing from a researcher to their 50 papers and co-authors takes microseconds regardless of whether the entire database holds 10,000 papers or 100 million.

In this lesson, you will set up a running Neo4j instance (locally via Docker or Desktop, or in the cloud with **Neo4j Aura Free**), install the official **`neo4j` 6.x Python driver**, and execute your first idempotent graph write.

---

## Learning Objectives

- Install Neo4j locally (or provision Aura Free) and verify Bolt connectivity.
- Configure APOC and Graph Data Science (GDS) plugin readiness.

---

## Prerequisites

- [Lesson 0.1: Course Roadmap, Learning Tracks, and Guided Project Overview](../01-course-roadmap-and-guided-project/README.md) — `kg-course/` directory and Python `3.12+` `.venv` ready.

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

---

## Deployment Options Compared

| Option | Setup Speed | APOC & GDS Support | Cost | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Docker (`neo4j:5-community`)** | 1 command (fastest) | Full APOC + GDS plugins | Free | Developers with Docker installed |
| **Neo4j Desktop** | Installer GUI | One-click APOC & GDS | Free | Visual learners & local exploration |
| **Neo4j Aura Free** | Browser signup (zero install) | APOC Core only (no GDS) | Free (1 instance, 200k nodes) | Learners who cannot run Docker/Desktop locally |

---

## Benefits and Limitations

- **Benefits:** Constant-time neighborhood traversal, expressive visual **Cypher** syntax, native vector indexes (Module 10), and built-in Browser UI at `http://localhost:7474`.
- **Limitations:** Not designed for wide-column petabyte analytical scans (where Parquet/Spark/BigQuery shine) or formal OWL 2 open-world logical inference (where RDF/Protégé shine).

---

## Architecture Diagram

```mermaid
flowchart LR
  PY["Python 3.12+ (.venv)<br/>neo4j 6.x Driver"] -->|"Bolt / TLS (7687)<br/>Parameterized Cypher"| DB["Neo4j 5.x Engine"]
  DB --> LPG["Labeled Property Graph<br/>Nodes + Typed Relationships"]
  DB -.->|"Optional Plugins"| EXT["APOC Core & GDS"]
```

*Caption: Python communicates with Neo4j over the binary Bolt protocol (port 7687) using parameterized Cypher queries.*

---

## Hands-On Walkthrough: Connect Python to Neo4j

**Pinned Versions:** `Python 3.12+`, `neo4j` Python driver `6.x`, `Neo4j 5.x` (Docker or Aura Free)

### Step 1: Start Neo4j
**Option A — Docker (Recommended if installed):**
```bash
docker run -d \
  --name kg-neo4j \
  -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/kgcoursepassword \
  -e NEO4J_PLUGINS='["apoc","graph-data-science"]' \
  neo4j:5-community
```
Wait ~20 seconds, then open `http://localhost:7474` in your browser to confirm Neo4j Browser loads.

**Option B — Neo4j Aura Free:** Create a free instance at `https://neo4j.com/cloud/aura-free/`, download the generated `.txt` credentials file, and note your `neo4j+s://...` URI and password.

### Step 2: Install the Official `neo4j` 6.x Driver
Activate `.venv` inside `kg-course/` and install `neo4j` and `python-dotenv`:

```bash
pip install "neo4j>=6.0,<7.0" python-dotenv
```

### Step 3: Store Credentials Safely in `.env`
Create `.env` in `kg-course/` (and add `.env` to `.gitignore` so secrets are never committed):

```env
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=kgcoursepassword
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

## Quiz

1. Why does Neo4j outperform SQL databases on deep multi-hop traversals?
   - A) It compresses all data into CSV files
   - B) It uses index-free adjacency, storing direct relationship pointers on each node
   - C) It disables transactions
   - D) It keeps everything in Python dictionaries
2. Which Python package should you install for Neo4j in new projects?
   - A) `py2neo`
   - B) `neo4j-driver`
   - C) `neo4j` (6.x)
   - D) `sqlalchemy-neo4j`
3. What URI scheme does Neo4j Aura Free require?
   - A) `http://`
   - B) `neo4j+s://`
   - C) `ftp://`
   - D) `sqlite://`
4. Which statement about Neo4j Aura Free plugins is accurate?
   - A) It includes both GDS and APOC Extended
   - B) It includes APOC Core, but not GDS or APOC Extended
   - C) It supports no Cypher queries
   - D) It requires local Docker
5. Why should you create a uniqueness constraint before running `MERGE` at scale?
   - A) Without a constraint/index, `MERGE` falls back to full label scans and risks duplicate nodes under concurrency
   - B) `MERGE` refuses to run without APOC
   - C) Constraints automatically translate Cypher into SPARQL
   - D) Constraints encrypt node properties

<details>
<summary>Show Answer Key</summary>

1. **B** — Index-free adjacency avoids repeated global index lookups at each hop.
2. **C** — `neo4j` (6.x) is the official driver (`neo4j-driver` and `py2neo` are deprecated).
3. **B** — Aura requires TLS + routing (`neo4j+s://`).
4. **B** — Aura Free includes APOC Core; GDS and APOC Extended require local/self-hosted or higher tiers.
5. **A** — Constraints enforce uniqueness and provide an index for fast `MERGE` lookups.

</details>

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
- **Index-Free Adjacency:** A physical storage property where each node directly stores pointers to its connected relationships, making hop traversal $O(1)$ with respect to total graph size.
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

---

## BIBLE UPDATE
- **Lesson:** `0.2 — Installing and Configuring Neo4j Desktop and Aura Free` — Verified Neo4j Bolt connectivity using `neo4j` 6.x driver and idempotent `MERGE` + uniqueness constraint.
- **New Glossary Entries:** `Index-Free Adjacency`, `Bolt Protocol`, `Cypher`, `MERGE`, `APOC`, `GDS (Graph Data Science)`.
- **Project Schema & State:** `src/verify_neo4j.py` created; `Work(openalex_id)` uniqueness constraint established in Neo4j.
- **Technical Decisions:** Standardize on `driver.execute_query(..., database_="neo4j")` with `.env` credentials (`python-dotenv`).
- **Verification Items:** None.
