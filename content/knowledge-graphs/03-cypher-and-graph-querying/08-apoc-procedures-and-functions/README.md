---
title: "3.8 Extending Cypher with APOC Procedures and Functions"
seo_title: "Neo4j APOC Core Procedures & Functions (Lesson 3.8)"
description: "Use APOC Core utilities in Neo4j—apoc.periodic.iterate, JSON/text helpers, and graph refactoring—and know Aura Free vs Extended limits."
slug: "apoc-procedures-and-functions"
primary_keyword: "neo4j apoc procedures"
secondary_keywords:
  - "apoc periodic iterate"
  - "apoc core vs extended"
  - "neo4j aura apoc"
difficulty: "Intermediate"
reading_time: "30 min"
prerequisites:
  - "3.7"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_db: "5.x / Aura Free"
---

# 3.8 · Extending Cypher with APOC Procedures and Functions

Pure Cypher handles 90% of graph queries cleanly—but sooner or later you need to **batch-delete 2 million stale nodes without blowing up RAM**, **normalize messy Unicode strings**, or **dynamically merge duplicate nodes**. That is why Neo4j built **APOC (*Awesome Procedures on Cypher*)**.

---

## Learning Objectives

- Use core APOC utilities (`apoc.periodic.iterate`, `apoc.text`, `apoc.refactor`).
- Distinguish Community/Aura-available **APOC Core** vs. **APOC Extended**.

---

## Prerequisites

- [Lesson 3.7: Bulk Ingestion](../07-bulk-ingestion-load-csv-unwind-admin-import/README.md).

---

## APOC Core vs. APOC Extended

| Tier | Where Available | Key Capabilities |
| :--- | :--- | :--- |
| **APOC Core** | Neo4j Community, Docker, **Aura Free** | `apoc.periodic.iterate`, `apoc.text.*`, `apoc.coll.*`, `apoc.refactor.*`, `apoc.map.*` |
| **APOC Extended** | Self-hosted / Desktop plugin | `apoc.load.jdbc`, custom triggers, file-system exports |

*(Note: In Neo4j 5+, `CALL { ... } IN TRANSACTIONS OF 1000 ROWS` also provides native batching without needing APOC!)*

---

## Visual Diagram: Chunked Batching (`apoc.periodic.iterate` vs. `IN TRANSACTIONS`)

```mermaid
flowchart LR
  ALL["Outer Read: 100,000 Works"] --> B1["Tx Batch 1 (500 rows) -> Commit"]
  ALL --> B2["Tx Batch 2 (500 rows) -> Commit"]
  ALL --> BN["Tx Batch N (500 rows) -> Commit"]
```

*Caption: Batching splits one giant write into small bounded transactions so Neo4j's heap memory stays flat.*

---

## Hands-On Walkthrough: Safe Batching & APOC Check in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_apoc_batch.py`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        recs, _, _ = driver.execute_query("RETURN apoc.version() AS version", database_="neo4j")
        print("APOC Core version:", recs[0]["version"])

        batch_res, _, _ = driver.execute_query(
            """
            CALL apoc.periodic.iterate(
              "MATCH (w:Work) WHERE w.title_lower IS NULL RETURN w",
              "SET w.title_lower = toLower(w.title)",
              {batchSize: 500, parallel: false}
            ) YIELD batches, total
            RETURN batches, total
            """,
            database_="neo4j",
        )
        print("Batch result:", batch_res[0].data())


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Setting `parallel: true` in `apoc.periodic.iterate` when creating/updating shared relationships.
   - **What you will observe:** Deadlock / lock-contention errors when two threads modify the same node concurrently.
   - **Fix:** Keep `parallel: false` whenever multiple batches touch shared nodes or relationships.
2. **Mistake:** Assuming `apoc.load.jdbc` works on Aura Free (it belongs to APOC Extended).

---

## Practice Exercises

### Easy: Check `apoc.coll.flatten`
Use `RETURN apoc.coll.toSet(['AI', 'KG', 'AI'])` to deduplicate a list in Cypher.

<details>
<summary>Show Solution</summary>

`RETURN apoc.coll.toSet(['AI', 'KG', 'AI']) AS unique_tags` → `['AI', 'KG']`.

</details>

### Medium: Safe Batch Cleanup
Write an `apoc.periodic.iterate` call that deletes all `:TempNode` nodes in batches of 1,000.

<details>
<summary>Show Solution</summary>

```cypher
CALL apoc.periodic.iterate(
  "MATCH (n:TempNode) RETURN n",
  "DETACH DELETE n",
  {batchSize: 1000, parallel: false}
)
```

</details>

### Challenging: Native `IN TRANSACTIONS` Alternative
Rewrite the batch `title_lower` update using Neo4j 5 native `CALL { ... } IN TRANSACTIONS OF 500 ROWS` (zero APOC required).

<details>
<summary>Show Solution</summary>

```cypher
MATCH (w:Work) WHERE w.title_lower IS NULL
CALL {
  WITH w
  SET w.title_lower = toLower(w.title)
} IN TRANSACTIONS OF 500 ROWS
```

</details>

---

## Quiz

1. Which APOC tier is included on Neo4j Aura Free?
   - A) APOC Core
   - B) APOC Extended
   - C) Neither
   - D) Only `apoc.load.jdbc`
2. Why set `parallel: false` in `apoc.periodic.iterate` when writing relationships?
   - A) Prevents lock contention / deadlocks on shared endpoint nodes
   - B) Required by Python
   - C) Disables transactions
   - D) Doubles memory usage
3. What native Cypher 5 feature can replace `apoc.periodic.iterate` for simple batch updates?
   - A) `CALL { ... } IN TRANSACTIONS OF N ROWS`
   - B) `OPTIONAL MATCH`
   - C) `UNWIND`
   - D) `SHACL`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** Batch property normalization using `apoc.periodic.iterate` (and native `IN TRANSACTIONS` fallback).

---

## Summary
1. **APOC Core** is available everywhere (including Aura Free); **APOC Extended** is self-hosted only.
2. Keep `parallel: false` in `apoc.periodic.iterate` when batches touch shared nodes.
3. Neo4j 5+ `IN TRANSACTIONS` handles simple chunking natively without plugins.

---

## Glossary
- **APOC Core / Extended:** The two distributions of Neo4j's APOC utility library; Core is Aura-compatible, Extended requires self-hosted plugins.

---

## Next Lesson
In [Lesson 3.9: Cypher Query Tuning with `EXPLAIN` and `PROFILE`](../09-query-tuning-explain-and-profile/README.md), you will read execution plans and eliminate `NodeByLabelScan` and `Eager` bottlenecks.

---

## Further Reading
- [Neo4j APOC Documentation](https://neo4j.com/docs/apoc/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `3.8 — Extending Cypher with APOC` — Covered `apoc.periodic.iterate`, Core vs. Extended, and native `IN TRANSACTIONS`.
- **New Glossary Entries:** `APOC Core / Extended`.
- **Project Schema & State:** No schema changes.
- **Technical Decisions:** Prefer APOC Core or native `IN TRANSACTIONS` for Aura Free compatibility.
- **Verification Items:** None.
