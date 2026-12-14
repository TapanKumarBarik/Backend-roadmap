# 3.7 · Bulk Ingestion: `LOAD CSV`, `UNWIND` Batching, and `neo4j-admin import`

<!-- hero: hld -->
**Track 03: Cypher & Graph Querying · Lesson 7 of 11** · Prerequisites: [Lesson 0.6: OpenAlex Slice](../../00-environment-setup/06-load-guided-project-dataset/README.md), [Lesson 3.5: `MERGE` Semantics](../05-merge-semantics-and-idempotent-writes/README.md) · Estimated Reading Time: 21 minutes · Target Audience: Data and backend engineers loading thousands to billions of nodes and edges into Neo4j.

> [!sixty]
> 1. **Use `UNWIND $rows AS row` batching for live production ETL.** Sending 200–1,000 rows per transaction amortizes Bolt round-trips and commits while staying idempotent with `MERGE`.
> 2. **Never run 1-row-per-transaction loops or 500k-row mega-transactions.** Single-row loops choke on network/commit overhead, while giant single transactions exhaust Neo4j's Java heap.
> 3. **Reserve `neo4j-admin database import` for empty offline bootstraps.** It loads billions of rows at maximum speed, but cannot run against a live database, Aura Free, or with `MERGE`.
> 4. **Use `LOAD CSV` + `IN TRANSACTIONS` for clean tabular CSVs.** It supports `MERGE` on live databases when CSV files are accessible via URL or Neo4j's `import/` directory.
> 5. **Load nodes before `:CITES` edges.** Running a second pass with `MATCH` for target `:Work` nodes prevents creating empty stub nodes for citations outside your dataset slice.

If you run 5,000 separate `MERGE` network round-trips from Python, each paying Bolt latency and transaction commit overhead, loading 5,000 papers takes minutes. Worse, putting 500,000 `MERGE`s inside a single giant transaction can blow up Neo4j's Java heap!

The production sweet spot is **`UNWIND $rows AS row` batching** (500–2,000 rows per transaction), while **`LOAD CSV`** handles quick ad-hoc CSVs and **`neo4j-admin database import`** loads billions of rows offline into a brand-new database.

---

## Roadmap

Choosing the right ingestion path balances throughput, idempotency (`MERGE`), transaction memory, and whether the target database is live or empty.

After this lesson you will be able to:
- Load OpenAlex JSONL data via parameterized `UNWIND` batches in Python.
- Compare `LOAD CSV`, driver `UNWIND` batching, and offline `neo4j-admin database import`.
- Perform two-pass ingestion so self-referential `:CITES` edges don't create stub nodes.

> [!key]
> Chunk live, idempotent ingestion into 200–1,000-row `UNWIND $rows AS row` transactions, load nodes before cross-entity edges, and reserve `neo4j-admin database import` for empty offline bootstraps.

---

## Ingestion Methods Compared

| Method | Speed | Idempotent (`MERGE`)? | Works on Live DB / Aura Free? | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **1-row-per-tx** | Slow | Yes | Yes | Never use for bulk |
| **Python `UNWIND` batches (500–1k)** | Fast | Yes | **Yes** | Production ETL & API syncs (Course Standard) |
| **`LOAD CSV` + `IN TRANSACTIONS`** | Fast | Yes | Yes (needs URL/import dir) | Clean tabular CSV files |
| **`neo4j-admin database import`** | Fastest (millions/sec) | No (empty DB only) | **No** (offline local/self-hosted only) | Initial billion-edge bootstrap |

```mermaid
flowchart TD
  JSONL["data/openalex_slice.jsonl"] -->|"Chunk 500-1,000 rows"| UNW["UNWIND $rows AS row"]
  UNW -->|"Idempotent"| MERGEW["MERGE (:Work)"]
  MERGEW -->|"FOREACH authorships"| AUTH["MERGE (:Author)-[:HAS_AUTHORSHIP]-><br/>(:Authorship)-[:FOR_WORK]->(:Work)"]
```

> [!model]
> Think of `UNWIND $rows AS row` as **shipping pallets instead of single envelopes**: packing 200–1,000 records per Bolt transaction eliminates 99% of network and commit overhead without overloading Neo4j's transaction memory.

> [!pitfall]
> **Using `MERGE` on citation targets (`ref:Work`) during a sliced load.** If a paper cites an external work not in your 200-work slice, `MERGE (ref:Work {openalex_id: ref_id})` creates an empty stub `:Work` node with no title or year. Use a second pass with `MATCH` on `ref` to link only works inside your slice.

---

## Hands-On Walkthrough: Load `data/openalex_slice.jsonl` into Neo4j

Create `src/load_neo4j_openalex.py`:

```python
import json
import os
from pathlib import Path
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])
DATA_PATH = Path("data/openalex_slice.jsonl")

LOAD_WORKS_CYPHER = """
UNWIND $rows AS row
MERGE (w:Work {openalex_id: row.id})
SET w.title = row.title,
    w.publication_year = row.year,
    w.is_oa = row.is_oa,
    w.cited_by_count = row.cited_by_count,
    w.abstract = row.abstract
FOREACH (au IN row.authorships |
  MERGE (a:Author {openalex_id: au.author_id})
  SET a.name = au.author_name
  MERGE (auth:Authorship {authorship_id: row.id + '::' + au.author_id})
  SET auth.position = au.position, auth.year = row.year
  MERGE (a)-[:HAS_AUTHORSHIP]->(auth)
  MERGE (auth)-[:FOR_WORK]->(w)
  FOREACH (inst IN au.institutions |
    MERGE (i:Institution {openalex_id: inst.id})
    SET i.name = inst.name, i.country_code = inst.country
    MERGE (auth)-[:AT_INSTITUTION]->(i)
  )
)
"""


def batched(items: list[dict], size: int = 200):
    for i in range(0, len(items), size):
        yield items[i : i + size]


def main() -> None:
    rows = []
    for line in DATA_PATH.read_text(encoding="utf-8").splitlines():
        w = json.loads(line)
        authorships = []
        for au in w.get("authorships", []):
            author = au.get("author") or {}
            if not author.get("id"):
                continue
            insts = [
                {"id": ins["id"], "name": ins.get("display_name", ""), "country": ins.get("country_code", "")}
                for ins in au.get("institutions", []) if ins.get("id")
            ]
            authorships.append({
                "author_id": author["id"],
                "author_name": author.get("display_name", ""),
                "position": au.get("author_position", ""),
                "institutions": insts,
            })
        rows.append({
            "id": w["id"],
            "title": w.get("title") or "Untitled",
            "year": w.get("publication_year"),
            "is_oa": bool((w.get("open_access") or {}).get("is_oa")),
            "cited_by_count": w.get("cited_by_count", 0),
            "abstract": w.get("abstract_text", ""),
            "authorships": authorships,
        })

    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        for chunk in batched(rows, 200):
            driver.execute_query(LOAD_WORKS_CYPHER, rows=chunk, database_="neo4j")
    print(f"Idempotently loaded {len(rows)} OpenAlex works into Neo4j.")


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Passing 100,000 rows in a single `UNWIND` without chunking.
   - **Fix:** Chunk into batches of `200–1,000` rows in Python (or `CALL { ... } IN TRANSACTIONS OF 500 ROWS`).
2. **Mistake:** Trying to run `neo4j-admin database import` on an already populated database or Aura Free.
   - **Fix:** `neo4j-admin import` is offline-only for brand-new empty databases.

---

## Practice Exercises

### Easy: Verify Loaded Counts
Run `MATCH (w:Work) RETURN count(w)` and `MATCH (a:Author) RETURN count(a)` after running `src/load_neo4j_openalex.py`.

<details>
<summary>Show Solution</summary>

Both counts should be positive and match the distinct works/authors in `data/openalex_slice.jsonl`.

</details>

---

> [!cheatsheet] Bulk Ingestion (`LOAD CSV`, `UNWIND`, `neo4j-admin`) — Master Cheat Sheet
> ### 1. Ingestion Method Selection
> - **Python `UNWIND` (200–1,000 rows):** Live DB & Aura Free; idempotent with `MERGE` (Course Standard).
> - **`LOAD CSV` + `IN TRANSACTIONS`:** Live DB with clean CSVs via URL or `import/` folder.
> - **`neo4j-admin database import`:** Offline-only, empty DB only, fastest billion-edge bootstrap.
>
> ### 2. Two-Pass & Batching Rules
> - **Pass 1 (Nodes):** `UNWIND $rows AS row` + `MERGE` entities on `IS UNIQUE` keys.
> - **Pass 2 (Self-Edges like `:CITES`):** `MATCH` both endpoints so out-of-slice targets don't create stub nodes.
>
> ### 3. Ingestion Checklist
> - [ ] `UNWIND` payload is chunked into 200–1,000 rows per transaction
> - [ ] All `MERGE` keys have `IS UNIQUE` constraints active before loading
> - [ ] `:CITES` pass uses `MATCH` on target `:Work` nodes to avoid stub creation

### Medium: Add Topic Hierarchy Loading
Extend `load_neo4j_openalex.py` to `MERGE` `primary_topic` (`Topic`) nodes and `[:HAS_TOPIC]` edges.

<details>
<summary>Show Solution</summary>

Add `MERGE (t:Topic {openalex_id: row.topic_id}) SET t.name = row.topic_name MERGE (w)-[:HAS_TOPIC]->(t)` inside `LOAD_WORKS_CYPHER`.

</details>

---

> [!cheatsheet] Bulk Ingestion (`LOAD CSV`, `UNWIND`, `neo4j-admin`) — Master Cheat Sheet
> ### 1. Ingestion Method Selection
> - **Python `UNWIND` (200–1,000 rows):** Live DB & Aura Free; idempotent with `MERGE` (Course Standard).
> - **`LOAD CSV` + `IN TRANSACTIONS`:** Live DB with clean CSVs via URL or `import/` folder.
> - **`neo4j-admin database import`:** Offline-only, empty DB only, fastest billion-edge bootstrap.
>
> ### 2. Two-Pass & Batching Rules
> - **Pass 1 (Nodes):** `UNWIND $rows AS row` + `MERGE` entities on `IS UNIQUE` keys.
> - **Pass 2 (Self-Edges like `:CITES`):** `MATCH` both endpoints so out-of-slice targets don't create stub nodes.
>
> ### 3. Ingestion Checklist
> - [ ] `UNWIND` payload is chunked into 200–1,000 rows per transaction
> - [ ] All `MERGE` keys have `IS UNIQUE` constraints active before loading
> - [ ] `:CITES` pass uses `MATCH` on target `:Work` nodes to avoid stub creation

### Challenging: Add `:CITES` Edges Safely
Write a second pass after all `:Work` nodes exist that `MATCH`es `(w:Work {openalex_id: row.id})` and `(ref:Work {openalex_id: ref_id})` (ignoring referenced works outside the slice!) and `MERGE`s `(w)-[:CITES]->(ref)`.

<details>
<summary>Show Solution</summary>

Using `MATCH` (instead of `MERGE`) for `ref:Work` ensures we only link citations whose target work is inside our local slice without creating stub empty nodes.

</details>

---

> [!cheatsheet] Bulk Ingestion (`LOAD CSV`, `UNWIND`, `neo4j-admin`) — Master Cheat Sheet
> ### 1. Ingestion Method Selection
> - **Python `UNWIND` (200–1,000 rows):** Live DB & Aura Free; idempotent with `MERGE` (Course Standard).
> - **`LOAD CSV` + `IN TRANSACTIONS`:** Live DB with clean CSVs via URL or `import/` folder.
> - **`neo4j-admin database import`:** Offline-only, empty DB only, fastest billion-edge bootstrap.
>
> ### 2. Two-Pass & Batching Rules
> - **Pass 1 (Nodes):** `UNWIND $rows AS row` + `MERGE` entities on `IS UNIQUE` keys.
> - **Pass 2 (Self-Edges like `:CITES`):** `MATCH` both endpoints so out-of-slice targets don't create stub nodes.
>
> ### 3. Ingestion Checklist
> - [ ] `UNWIND` payload is chunked into 200–1,000 rows per transaction
> - [ ] All `MERGE` keys have `IS UNIQUE` constraints active before loading
> - [ ] `:CITES` pass uses `MATCH` on target `:Work` nodes to avoid stub creation

---

## Practice Labs & Active Recall

### Guided Labs

> [!exercise] **Lab 1: Batched `UNWIND` Node Ingestion in Python**
> Write a Python function `ingest_works_batch(driver, batch)` that takes a list of dicts `[{"id": "W_1", "title": "Graph ETL", "year": 2025}, ...]` and upserts `:Work` nodes in a single parameterized `UNWIND $rows AS row` transaction, returning the number of `nodes_created` from `summary.counters`.
>
> **Expected Output:**
> ```text
> nodes_created: 2
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```python
def ingest_works_batch(driver, batch: list[dict]) -> int:
    _, summary, _ = driver.execute_query(
        """
        UNWIND $rows AS row
        WITH row WHERE row.id IS NOT NULL
        MERGE (w:Work {openalex_id: row.id})
        ON CREATE SET w.title = row.title, w.publication_year = row.year
        ON MATCH SET w.title = row.title, w.publication_year = row.year
        """,
        rows=batch,
        database_="neo4j",
    )
    return summary.counters.nodes_created
```

**Why it works:** Sending 1,000–5,000 rows in one `UNWIND $rows` call amortizes network round-trips, query planning, and transaction commit overhead across the entire batch instead of paying it per row.

</details>

> [!exercise] **Lab 2: Two-Pass Ingestion for `:CITES` Without Stub Nodes**
> Assume all `:Work` nodes were loaded in Pass 1. Write the Pass 2 `UNWIND $edges AS e` Cypher query (`e = {"src": "W_1", "dst": "W_2"}`) that creates `:CITES` edges using `MATCH` on both endpoints so missing external target IDs are skipped rather than turned into empty stub `:Work` nodes.
>
> **Expected Output:**
> ```text
> relationships_created: 1
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
UNWIND $edges AS e
MATCH (src:Work {openalex_id: e.src})
MATCH (dst:Work {openalex_id: e.dst})
MERGE (src)-[:CITES]->(dst);
```

**Why it works:** Using `MATCH` instead of `MERGE` for `src` and `dst` in Pass 2 ensures that if `e.dst` is outside our ingested corpus, the row is safely dropped instead of polluting the graph with property-less stub nodes.

</details>

### Spot the Bug Challenge

A developer loaded 500k rows with `LOAD CSV` in one giant transaction and also used `MERGE` for `:CITES` targets:

```cypher
LOAD CSV WITH HEADERS FROM 'file:///citations.csv' AS row
MERGE (src:Work {openalex_id: row.src_id})
MERGE (dst:Work {openalex_id: row.dst_id})
MERGE (src)-[:CITES]->(dst);
```

What are the **two** critical production bugs in this script?

<details>
<summary>Show Bug Diagnosis & Fix</summary>

1. **Single monolithic transaction (OOM):** Loading 500k rows without `CALL { ... } IN TRANSACTIONS OF 1000 ROWS` buffers the entire transaction state in Neo4j's heap, causing `OutOfMemoryError` or massive GC stalls.
2. **Stub node creation via `MERGE (dst)`:** If `row.dst_id` wasn't in the primary works file, `MERGE` silently creates an empty `:Work` stub node with no `title` or `publication_year`. Use `MATCH` for Pass 2 edge loading.

```cypher
LOAD CSV WITH HEADERS FROM 'file:///citations.csv' AS row
CALL {
  WITH row
  MATCH (src:Work {openalex_id: row.src_id})
  MATCH (dst:Work {openalex_id: row.dst_id})
  MERGE (src)-[:CITES]->(dst)
} IN TRANSACTIONS OF 1000 ROWS;
```

</details>

### What Breaks at 10x Scale? & Execution Trace

Scaling from **50k** to **50M edges**:
- **Row-by-row Python `execute_query`:** 50M network round-trips at ~0.5 ms each = **~7 hours** just in network latency.
- **Unchunked `UNWIND` of 50M rows:** Exhausts transaction heap and crashes.
- **Chunked `UNWIND` (2,000 rows/tx) or `CALL { ... } IN TRANSACTIONS OF 2000 ROWS`:** Reduces round-trips to **25,000 batches** (~50–150k edges/sec with `UNIQUE` constraints), and `neo4j-admin database import` loads **100M+ records offline in minutes** by writing store files directly without transaction logs.

```mermaid
flowchart LR
    A["Python/CSV Chunks (2,000 rows/batch)"] --> B["UNWIND $rows / IN TRANSACTIONS"]
    B --> C["NodeUniqueIndexSeek (~2 db hits/row)"]
    C --> D["Batch Commit (bounded heap)"]
```

### When to Use vs. When NOT to Use

| Ingestion Method | When to Use | When NOT to Use (Anti-Pattern) |
|---|---|---|
| **`UNWIND $rows` (1k–5k/batch)** | Online/incremental Python ETL into a live Neo4j database | Passing 1M rows in one `UNWIND` without chunking (heap OOM) |
| **`LOAD CSV` + `IN TRANSACTIONS`** | Ad-hoc tabular imports from Neo4j `import/` directory | Huge 100M+ initial loads when offline `neo4j-admin` is available |
| **`neo4j-admin database import`** | Cold-start bulk load of tens/hundreds of millions of records into a new DB | Incremental updates or upserts into an already-running production DB |

### Explain Out Loud in 60s (Active Recall)

1. **Why is `UNWIND $rows` in batches of 1,000–5,000 rows dramatically faster than calling `execute_query` per record?**
<details>
<summary>Show Model Answer</summary>

Per-record calls pay Bolt network round-trip latency, query parsing/caching lookup, and transaction log `fsync` overhead on every single row. Batching 1,000–5,000 rows with `UNWIND` amortizes all of that overhead across thousands of rows while still keeping transaction memory bounded.

</details>

2. **Why do we load nodes in Pass 1 and relationships in Pass 2 using `MATCH`?**
<details>
<summary>Show Model Answer</summary>

Loading nodes first lets us batch and deduplicate each label cleanly. In Pass 2, using `MATCH` on both endpoints avoids creating empty stub nodes for dangling references and allows us to sort or partition edge batches to minimize lock contention.

</details>

3. **When should you choose `neo4j-admin database import` over Cypher `UNWIND` or `LOAD CSV`?**
<details>
<summary>Show Model Answer</summary>

Choose `neo4j-admin database import` for initial cold-start loads of tens of millions to billions of nodes and edges into a brand-new offline database, because it bypasses Cypher execution and transaction logging to write Neo4j's binary store files directly at maximum disk speed.

</details>

---

## Interview questions

> [!interview]
> **Why does `UNWIND $rows AS row` in 500-row batches outperform both 1-row-per-transaction loops and 500,000-row single transactions?**  
> 1-row-per-transaction loops pay Bolt network latency and transaction commit overhead on every record. A 500,000-row single transaction buffers too much uncommitted state in Neo4j's Java heap, risking OOM. Chunking `UNWIND` into 200–1,000 rows hits the throughput/memory sweet spot.

> [!interview]
> **When should you choose `neo4j-admin database import` over `UNWIND` batching?**  
> Choose `neo4j-admin database import` only when bootstrapping a brand-new, empty, offline local/self-hosted database with tens of millions or billions of rows. For live databases, Aura Free, or idempotent `MERGE` syncs, use `UNWIND` batching.

> [!interview]
> **Why should `:CITES` edges be loaded in a second pass using `MATCH` rather than `MERGE`?**  
> Loading all `:Work` nodes in Pass 1 and then using `MATCH (ref:Work {openalex_id: ref_id})` in Pass 2 ensures that citations pointing outside your local dataset slice are cleanly ignored instead of creating empty stub `:Work` nodes.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Bulk Ingestion Quiz](/practice/quizzes/kg-bulk-ingestion/).

1. Why does `UNWIND $rows AS row` outperform 1-row-per-transaction loops?
   - A) Amortizes Bolt network round-trips and transaction commits across 200–1,000 rows
   - B) Disables constraints
   - C) Deletes existing nodes
   - D) Skips Bolt
2. Which tool loads billions of rows fastest into a **new, empty offline** Neo4j database?
   - A) `neo4j-admin database import`
   - B) 1-row Python loop
   - C) Protégé
   - D) `curl`
3. Why chunk `UNWIND` batches instead of sending 500,000 rows in one transaction?
   - A) Prevents transaction heap/memory exhaustion
   - B) Cypher limits lists to 5 items
   - C) Aura forbids batches
   - D) Python cannot slice lists
4. Which Cypher clause expands a list parameter `$rows` into individual rows?
   - A) `UNWIND`
   - B) `EXPAND`
   - C) `SPLIT`
   - D) `FOREACH` only
5. Why load `:CITES` edges in a **second pass** with `MATCH` rather than `MERGE`?
   - A) So citations pointing outside our 200-work slice don't create empty stub `:Work` nodes
   - B) Because `CITES` cannot be `MERGE`d
   - C) To disable indexes
   - D) Required by Fuseki

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

> [!cheatsheet] Bulk Ingestion (`LOAD CSV`, `UNWIND`, `neo4j-admin`) — Master Cheat Sheet
> ### 1. Ingestion Method Selection
> - **Python `UNWIND` (200–1,000 rows):** Live DB & Aura Free; idempotent with `MERGE` (Course Standard).
> - **`LOAD CSV` + `IN TRANSACTIONS`:** Live DB with clean CSVs via URL or `import/` folder.
> - **`neo4j-admin database import`:** Offline-only, empty DB only, fastest billion-edge bootstrap.
>
> ### 2. Two-Pass & Batching Rules
> - **Pass 1 (Nodes):** `UNWIND $rows AS row` + `MERGE` entities on `IS UNIQUE` keys.
> - **Pass 2 (Self-Edges like `:CITES`):** `MATCH` both endpoints so out-of-slice targets don't create stub nodes.
>
> ### 3. Ingestion Checklist
> - [ ] `UNWIND` payload is chunked into 200–1,000 rows per transaction
> - [ ] All `MERGE` keys have `IS UNIQUE` constraints active before loading
> - [ ] `:CITES` pass uses `MATCH` on target `:Work` nodes to avoid stub creation

---

## Guided Project Update
- **Added:** `src/load_neo4j_openalex.py` loading `Work`, `Author`, `Authorship`, and `Institution` nodes/edges from `data/openalex_slice.jsonl` idempotently.

---

## Summary
1. Use **Python `UNWIND` batches (200–1,000 rows)** for fast, idempotent live ingestion.
2. Use `neo4j-admin database import` only for initial offline empty-DB loads.
3. Load nodes first, then relationship edges (especially self-referential `:CITES`).

---

## Glossary
- **`UNWIND`:** A Cypher clause transforming a list into a stream of rows for batch processing.
- **`neo4j-admin database import`:** Neo4j's offline CLI bulk importer for bootstrapping empty databases at maximum throughput.

---

## Next Lesson
In [Lesson 3.8: Extending Cypher with APOC Procedures and Functions](../08-apoc-procedures-and-functions/README.md), you will learn practical APOC Core utilities (`apoc.periodic.iterate`, `apoc.text`, `apoc.refactor`).

---

## Further Reading
- [Neo4j Cypher Manual: UNWIND & LOAD CSV](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
- [Neo4j Operations Manual: Import](https://neo4j.com/docs/operations-manual/current/) — Neo4j Official Documentation
