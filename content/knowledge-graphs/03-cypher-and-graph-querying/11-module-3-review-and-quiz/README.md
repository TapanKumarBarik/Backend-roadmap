# 3.11 · Module 3 Review & Cypher Querying Quiz

You can now ingest, query, aggregate, traverse, and performance-tune a live Neo4j Knowledge Graph from Python. Before pivoting to **W3C RDF, Turtle, JSON-LD, and SPARQL** in Module 4, lock in Module 3 with this synthesis review and automated `PROFILE` verification.

---

## Learning Objectives

- Audit Cypher read/write patterns for index usage, cardinality safety, and idempotent batch ingestion.
- Programmatically verify via `PROFILE` in Python (`neo4j 6.x`) that entry-point lookups use `NodeUniqueIndexSeek`.
- Diagnose and eliminate common Cypher performance traps before moving to RDF & SPARQL.

---

## Prerequisites

- Lessons `3.1` through `3.10`.

---

## Module 3 Synthesis

```mermaid
flowchart LR
  R["Read: MATCH / OPTIONAL MATCH / WITH"] --> P["Paths: *1..4 & shortestPath"]
  P --> W["Write: MERGE + UNWIND Batches"]
  W --> T["Tune: EXPLAIN / PROFILE & APOC"]
  T --> G["Standard: ISO/IEC 39075:2024 GQL"]
```

---

## Cypher Performance & Ingestion Triage Flow

When a Cypher query slows down or an ETL script stalls, follow this `PROFILE`-driven diagnostic loop:

```mermaid
flowchart TD
  RUN["Run PROFILE on Cypher Query"] --> SCAN{"Operator is<br/>NodeByLabelScan?"}
  SCAN -->|"Yes"| IDX["Add UNIQUE Constraint or<br/>RANGE Index on lookup key"]
  SCAN -->|"No"| ROWS{"DB Hits / Rows spike<br/>across OPTIONAL MATCH?"}
  ROWS -->|"Yes"| SUB["Replace with COUNT { ... }<br/>or CALL { ... } subquery"]
  ROWS -->|"No"| WRITE{"Bulk ingestion > 10s<br/>for 10k rows?"}
  WRITE -->|"Yes"| BATCH["Batch with UNWIND $rows<br/>(200-1,000 rows per tx)"]
  WRITE -->|"No"| OK["Query & ETL Tuned"]
```

---

## Runnable Python Verification Script

Save and run `src/verify_module_3.py` (Python `3.12+`, `neo4j 6.x`) to verify that `src/load_neo4j_openalex.py` exists, your OpenAlex slice is loaded, and `PROFILE` confirms `NodeUniqueIndexSeek` on `Work.openalex_id`:

```python
from __future__ import annotations

import os
from pathlib import Path
from neo4j import GraphDatabase


def _collect_operators(plan: dict) -> set[str]:
    ops = {plan.get("operatorType", "").split("@")[0]}
    for child in plan.get("children", []):
        ops |= _collect_operators(child)
    return ops


def verify_module_3(root: Path) -> None:
    loader = root / "src" / "load_neo4j_openalex.py"
    if not loader.exists():
        raise FileNotFoundError(f"Missing ingestion script: {loader}")
    print(f"[OK] Found {loader}")

    uri = os.getenv("NEO4J_URI", "bolt://localhost:7687")
    user = os.getenv("NEO4J_USER", "neo4j")
    password = os.getenv("NEO4J_PASSWORD", "")
    if not password:
        raise EnvironmentError("NEO4J_PASSWORD must be set in .env or environment")

    with GraphDatabase.driver(uri, auth=(user, password)) as driver:
        driver.verify_connectivity()

        records, _, _ = driver.execute_query(
            "MATCH (w:Work) RETURN count(w) AS total, min(w.openalex_id) AS sample_oid"
        )
        total = records[0]["total"]
        sample_oid = records[0]["sample_oid"]
        assert total > 0, "No :Work nodes found; run src/load_neo4j_openalex.py first"
        print(f"[OK] Loaded {total:,} :Work nodes (sample: {sample_oid})")

        _, summary, _ = driver.execute_query(
            "PROFILE MATCH (w:Work {openalex_id: $oid}) "
            "RETURN w.title AS title, COUNT { (w)<-[:CITES]-(:Work) } AS citations",
            oid=sample_oid,
        )
        ops = _collect_operators(summary.profile)
        assert "NodeUniqueIndexSeek" in ops, f"Expected NodeUniqueIndexSeek, got {ops}"
        assert "NodeByLabelScan" not in ops, f"Unexpected full label scan in plan: {ops}"
        print(f"[OK] PROFILE verified NodeUniqueIndexSeek (operators: {sorted(ops)})")


if __name__ == "__main__":
    verify_module_3(Path.cwd())
```

---

## Quick Reference: Production Cypher & GQL Patterns

| Pattern | Use Case | Why It Matters |
| :--- | :--- | :--- |
| `MERGE (n:Label {key: $id}) ON CREATE SET ...` | Idempotent entity upserts | Prevents duplicate nodes on pipeline retries |
| `UNWIND $rows AS row` (200–1,000 rows) | Bulk Python → Neo4j ETL | Balances Bolt round-trips and transaction heap |
| `COUNT { (w)<-[:CITES]-(:Work) }` | Inline degree aggregation | Eliminates `OPTIONAL MATCH` row multiplication |
| `PROFILE` + `NodeUniqueIndexSeek` | Query plan verification | Guarantees $O(\log N)$ entry instead of $O(N)$ label scan |
| `[:CITES*1..4]` / `shortestPath(...)` | Bounded multi-hop traversal | Prevents runaway recursion on cyclic citation graphs |

---

## Common Module 3 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Putting mutable properties inside `MERGE (w:Work {openalex_id: $oid, title: $t})` | Duplicate-key `ConstraintValidationFailed` or unintended duplicate nodes when `title` changes | `MERGE` on the immutable key only; set mutable fields via `ON CREATE SET` / `ON MATCH SET` |
| Chaining multiple `OPTIONAL MATCH` clauses before `count()` | Cartesian row multiplication inflates citation and authorship counts | Use `COUNT { (w)<-[:CITES]-(:Work) }` or `WITH` aggregation boundaries |
| Unbounded variable-length paths `MATCH (a)-[:CITES*]->(b)` | Memory exhaustion / query timeout on cyclic or dense citation subgraphs | Always bound hops (`[:CITES*1..4]`) or use `shortestPath(...)` |
| Committing 100k rows in 1-row transactions or a single giant transaction | Either Bolt round-trip latency explodes or Neo4j heap OOMs | Chunk into `200–1,000`-row batches using `UNWIND $rows AS row` |

---

## Module 3 Mastery Quiz

1. Which Cypher clause keeps rows when an optional pattern is missing?
   - A) `OPTIONAL MATCH`
   - B) `WHERE NOT`
   - C) `UNWIND`
   - D) `MERGE`

<details>
<summary>Show Answer</summary>

**A) `OPTIONAL MATCH`** — Like a SQL `LEFT OUTER JOIN`, `OPTIONAL MATCH` preserves the incoming row and binds unmatched pattern variables to `null` rather than filtering the row out.

</details>

2. Why should `MERGE (w:Work {openalex_id: $oid})` contain *only* `openalex_id` inside `{...}`?
   - A) Putting mutable properties in `MERGE` causes duplicate-key errors or unwanted new nodes when those properties change
   - B) Cypher forbids more than 1 property per node
   - C) It disables `RETURN`
   - D) Required by `rdflib`

<details>
<summary>Show Answer</summary>

**A) Putting mutable properties in `MERGE` causes duplicate-key errors or unwanted new nodes when those properties change** — `MERGE` matches the *entire* map pattern. If `title` differs slightly, `MERGE` attempts to create a new node, colliding with the `UNIQUE` constraint on `openalex_id`.

</details>

3. Which operator in `PROFILE` signals a missing index on an entry-point lookup?
   - A) `NodeByLabelScan`
   - B) `NodeUniqueIndexSeek`
   - C) `ProduceResults`
   - D) `Limit`

<details>
<summary>Show Answer</summary>

**A) `NodeByLabelScan`** — `NodeByLabelScan` scans every node carrying that label ($O(N)$), whereas `NodeUniqueIndexSeek` jumps directly to the matching node ($O(\log N)$) using your `UNIQUE` constraint.

</details>

4. Which batching pattern is recommended for live Python ETL into Neo4j?
   - A) `UNWIND $rows AS row` in chunks of 200–1,000 rows
   - B) 1 transaction per row for 100,000 rows
   - C) 1 transaction for 1,000,000 rows
   - D) `neo4j-admin import` on a live Aura Free DB

<details>
<summary>Show Answer</summary>

**A) `UNWIND $rows AS row` in chunks of 200–1,000 rows** — Chunked `UNWIND` amortizes network and transaction-commit overhead without exhausting heap memory on a single massive transaction.

</details>

5. What does `COUNT { (w)<-[:CITES]-(:Work) }` avoid compared to `OPTIONAL MATCH`?
   - A) Multiplying outer rows and distorting aggregations
   - B) Using Bolt
   - C) Creating constraints
   - D) Sorting

<details>
<summary>Show Answer</summary>

**A) Multiplying outer rows and distorting aggregations** — A `COUNT { ... }` subquery evaluates per row without expanding the working table, preventing cross-product inflation when you later aggregate other relationships.

</details>

---

## Guided Project Milestone Check
- [x] `src/load_neo4j_openalex.py` loads `data/openalex_slice.jsonl` idempotently into Neo4j.
- [x] `PROFILE` confirms `NodeUniqueIndexSeek` on `Work.openalex_id`.

---

## Next Lesson
Proceed to **Module 4: RDF and Linked Data** (`4.1`: *RDF Fundamentals: Triples, IRIs, Literals, and Blank Nodes*) to build the Semantic Web / OWL side of your Knowledge Graph!

---

## Further Reading
- [Neo4j Cypher Manual](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
