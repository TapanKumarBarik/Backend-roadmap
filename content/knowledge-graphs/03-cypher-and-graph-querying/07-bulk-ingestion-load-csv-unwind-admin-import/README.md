---
title: "3.7 Bulk Ingestion: LOAD CSV, UNWIND Batching, and neo4j-admin import"
seo_title: "Neo4j Bulk Ingestion: UNWIND, LOAD CSV & Admin Import (3.7)"
description: "Load OpenAlex JSONL into Neo4j 100x faster using parameterized Python UNWIND batches, and compare LOAD CSV and neo4j-admin import."
slug: "bulk-ingestion-load-csv-unwind-admin-import"
primary_keyword: "neo4j unwind batch import python"
secondary_keywords:
  - "neo4j load csv"
  - "neo4j-admin database import"
  - "idempotent bulk ingestion"
difficulty: "Intermediate"
reading_time: "40 min"
prerequisites:
  - "3.5"
  - "0.6"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
---

# 3.7 · Bulk Ingestion: `LOAD CSV`, `UNWIND` Batching, and `neo4j-admin import`

If you run 5,000 separate `MERGE` network round-trips from Python, each paying Bolt latency and transaction commit overhead, loading 5,000 papers takes minutes. Worse, putting 500,000 `MERGE`s inside a single giant transaction can blow up Neo4j's Java heap!

The production sweet spot is **`UNWIND $rows AS row` batching** (500–2,000 rows per transaction), while **`LOAD CSV`** handles quick ad-hoc CSVs and **`neo4j-admin database import`** loads billions of rows offline into a brand-new database.

---

## Learning Objectives

- Load OpenAlex JSONL data via parameterized `UNWIND` batches in Python.
- Compare `LOAD CSV`, driver `UNWIND` batching, and offline `neo4j-admin database import`.

---

## Prerequisites

- [Lesson 0.6: OpenAlex Slice](../../00-environment-setup/06-load-guided-project-dataset/README.md) and [Lesson 3.5: `MERGE` Semantics](../05-merge-semantics-and-idempotent-writes/README.md).

---

## Ingestion Methods Compared

| Method | Speed | Idempotent (`MERGE`)? | Works on Live DB / Aura Free? | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **1-row-per-tx** | Slow | Yes | Yes | Never use for bulk |
| **Python `UNWIND` batches (500–1k)** | Fast | Yes | **Yes** | Production ETL & API syncs (Course Standard) |
| **`LOAD CSV` + `IN TRANSACTIONS`** | Fast | Yes | Yes (needs URL/import dir) | Clean tabular CSV files |
| **`neo4j-admin database import`** | Fastest (millions/sec) | No (empty DB only) | **No** (offline local/self-hosted only) | Initial billion-edge bootstrap |

```mermaid
flowchart LR
  JSONL["data/openalex_slice.jsonl"] -->|"Chunk 500-1,000 rows"| UNW["UNWIND $rows AS row"]
  UNW -->|"Idempotent"| MERGEW["MERGE (:Work)"]
  MERGEW -->|"FOREACH authorships"| AUTH["MERGE (:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(:Work)"]
```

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

### Medium: Add Topic Hierarchy Loading
Extend `load_neo4j_openalex.py` to `MERGE` `primary_topic` (`Topic`) nodes and `[:HAS_TOPIC]` edges.

<details>
<summary>Show Solution</summary>

Add `MERGE (t:Topic {openalex_id: row.topic_id}) SET t.name = row.topic_name MERGE (w)-[:HAS_TOPIC]->(t)` inside `LOAD_WORKS_CYPHER`.

</details>

### Challenging: Add `:CITES` Edges Safely
Write a second pass after all `:Work` nodes exist that `MATCH`es `(w:Work {openalex_id: row.id})` and `(ref:Work {openalex_id: ref_id})` (ignoring referenced works outside the slice!) and `MERGE`s `(w)-[:CITES]->(ref)`.

<details>
<summary>Show Solution</summary>

Using `MATCH` (instead of `MERGE`) for `ref:Work` ensures we only link citations whose target work is inside our local slice without creating stub empty nodes.

</details>

---

## Quiz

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

---

## BIBLE UPDATE
- **Lesson:** `3.7 — Bulk Ingestion` — Built `src/load_neo4j_openalex.py` loading OpenAlex works, authors, authorships, and institutions via `UNWIND` batches.
- **New Glossary Entries:** `UNWIND`, `neo4j-admin database import`.
- **Project Schema & State:** `data/openalex_slice.jsonl` loaded into Neo4j v1 schema.
- **Technical Decisions:** Standardize on 200–1,000 row Python `UNWIND` batches; two-pass `:CITES` linking.
- **Verification Items:** None.
