# 2.5 · Module 2 Review & Property Graph Modeling Quiz

<!-- hero: hld -->
**Track 02: Property Graphs & Neo4j · Lesson 5 of 5** · Prerequisites: Lessons `2.1` through `2.4` · Estimated Reading Time: 18 minutes · Target Audience: Graph engineers verifying the v1 OpenAlex Neo4j schema before bulk Cypher ingestion.

> [!sixty]
> 1. **Lock down all 6 entity keys with `IS UNIQUE`.** `Author`, `Work`, `Institution`, `Source`, `Topic`, and `Authorship` must all have uniqueness constraints before bulk loading.
> 2. **Pair range and full-text indexes with workload queries.** Index `Work.publication_year` with a `RANGE` index for timeline filters and `Work(title, abstract)` with a `FULLTEXT` index for keyword search.
> 3. **Reify `:Authorship` to preserve historical affiliations.** Connecting `Author -> Authorship -> Work` and `Authorship -> Institution` prevents affiliation drift across career moves.
> 4. **Keep low-cardinality flags as properties.** Attributes like `is_oa` stay on `:Work` so they never create million-edge supernodes.
> 5. **Verify schema readiness programmatically.** Run `src/verify_module_2.py` to confirm every constraint and index is `ONLINE` before starting Module 3.

You have now mastered Neo4j's **Labeled Property Graph** model from primitives (`Node`, `Label`, `Relationship`, `Property`) through question-driven schema design, uniqueness constraints, range/full-text indexes, and reification/supernode trade-offs.

---

## Roadmap

Before moving to Cypher querying and bulk ingestion in Module 3, this review consolidates the finalized v1 OpenAlex schema and verifies that your database constraints and indexes are live.

After this lesson you will be able to:
- Diagnose schema flaws (supernodes, missing constraints, un-reified $N$-ary facts) in property graph designs.
- Verify that your v1 OpenAlex Neo4j schema constraints and indexes are live and active via Python.
- Finalize the v1 OpenAlex Neo4j schema before bulk Cypher ingestion in Module 3.

> [!key]
> A production-ready LPG schema combines question-driven labels, single-direction relationships, reified N-ary nodes, `IS UNIQUE` constraints on every `MERGE` key, and selective range/full-text indexes.

---

## Finalized v1 OpenAlex Neo4j Schema

#### Author, Authorship, Work & Institution

```mermaid
flowchart TD
  A["Author<br/>UNIQUE openalex_id"] -->|":HAS_AUTHORSHIP"| AU["Authorship<br/>UNIQUE authorship_id<br/>{position, year}"]
  AU -->|":FOR_WORK"| W["Work<br/>UNIQUE openalex_id<br/>INDEX publication_year<br/>FULLTEXT title, abstract"]
  AU -->|":AT_INSTITUTION"| I["Institution<br/>UNIQUE openalex_id"]
```

#### Work Citations, Sources & Topic Hierarchy

```mermaid
flowchart TD
  W["Work<br/>UNIQUE openalex_id"] -->|":CITES"| W
  W -->|":PUBLISHED_IN"| S["Source<br/>UNIQUE openalex_id"]
  W -->|":HAS_TOPIC {score}"| T["Topic<br/>UNIQUE openalex_id"]
  T -->|":BROADER_THAN"| T
```

---

## LPG Modeling Decision Flow: Node, Property, or Reified Entity?

Use this decision tree whenever a new OpenAlex field or business requirement arrives so you never accidentally create a supernode or lose $N$-ary context:

> [!model]
> Use a **3-question filter** for every new field: (1) Is it a low-cardinality flag? → **Property**. (2) Does it link 3+ entities or carry temporal context? → **Reified Node**. (3) Is it shared and traversed across entities? → **Labeled Node**.

> [!pitfall]
> **Skipping schema verification before bulk ingestion.** Loading thousands of rows before `SHOW INDEXES` reports `ONLINE` causes slow full-label scans and can leave duplicate nodes if a `UNIQUE` constraint wasn't applied.

```mermaid
flowchart TD
  CARD("Low-cardinality flag?") -->|"Yes"| PROP["Node Property<br/>(No Supernode)"]
  CARD -->|"No"| NARY("Involves 3+ entities?")
  NARY -->|"Yes"| REIFY["Reified Node<br/>(:Authorship)"]
  NARY -->|"No"| REL("Connects 2 nodes?")
  REL -->|"Yes"| EDGE["Typed Relationship<br/>(:HAS_TOPIC {score})"]
  REL -->|"No"| NODE["Labeled Node<br/>(UNIQUE id)"]
```

---

## Runnable Python Verification Script

Save and run `src/verify_module_2.py` (Python `3.12+`, `neo4j 6.x`) to confirm that all required `UNIQUE` constraints, `RANGE` indexes, and `FULLTEXT` indexes are `ONLINE` in your Neo4j instance:

```python
from __future__ import annotations

import os
from neo4j import GraphDatabase

EXPECTED_CONSTRAINTS = {
    ("Author", "openalex_id"),
    ("Work", "openalex_id"),
    ("Authorship", "authorship_id"),
    ("Institution", "openalex_id"),
    ("Source", "openalex_id"),
    ("Topic", "openalex_id"),
}


def verify_schema() -> None:
    uri = os.getenv("NEO4J_URI", "bolt://localhost:7687")
    user = os.getenv("NEO4J_USER", "neo4j")
    password = os.getenv("NEO4J_PASSWORD", "")
    if not password:
        raise EnvironmentError("NEO4J_PASSWORD must be set in .env or environment")

    with GraphDatabase.driver(uri, auth=(user, password)) as driver:
        driver.verify_connectivity()

        constraints, _, _ = driver.execute_query(
            "SHOW CONSTRAINTS YIELD labelsOrTypes, properties, type RETURN labelsOrTypes, properties, type"
        )
        found_unique = {
            (rec["labelsOrTypes"][0], rec["properties"][0])
            for rec in constraints
            if rec["type"] == "UNIQUENESS" and rec["labelsOrTypes"] and rec["properties"]
        }
        missing_constraints = EXPECTED_CONSTRAINTS - found_unique
        if missing_constraints:
            raise AssertionError(f"Missing UNIQUENESS constraints: {missing_constraints}")
        print(f"[OK] All {len(EXPECTED_CONSTRAINTS)} UNIQUENESS constraints active")

        indexes, _, _ = driver.execute_query(
            "SHOW INDEXES YIELD name, type, state, labelsOrTypes, properties "
            "RETURN name, type, state, labelsOrTypes, properties"
        )
        online = [r for r in indexes if r["state"] == "ONLINE"]
        has_year_range = any(
            r["type"] == "RANGE" and r["labelsOrTypes"] == ["Work"] and r["properties"] == ["publication_year"]
            for r in online
        )
        has_work_fulltext = any(
            r["type"] == "FULLTEXT" and r["labelsOrTypes"] == ["Work"]
            for r in online
        )
        assert has_year_range, "Missing ONLINE RANGE index on Work(publication_year)"
        assert has_work_fulltext, "Missing ONLINE FULLTEXT index on Work(title, abstract)"
        print("[OK] Work RANGE (publication_year) and FULLTEXT indexes are ONLINE")


if __name__ == "__main__":
    verify_schema()
```

---

## Quick Reference: LPG Schema Primitives

| Primitive | Purpose in OpenAlex v1 | Constraint / Index Strategy |
| :--- | :--- | :--- |
| `:Work`, `:Author`, `:Institution`, `:Source`, `:Topic` | Core domain entities | `UNIQUE` constraint on `openalex_id` |
| `:Authorship` | Reified $N$-ary paper-author-institution edge | `UNIQUE` constraint on `authorship_id` |
| `:CITES`, `:PUBLISHED_IN`, `:HAS_TOPIC`, `:BROADER_THAN` | Directed typed relationships | Single direction; optional `{score}` property |
| `publication_year`, `title`, `abstract` | Filterable & searchable attributes | `RANGE` index (`publication_year`), `FULLTEXT` (`title`, `abstract`) |

---

## Common Module 2 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Turning booleans/enums (`is_open_access`) into shared nodes | Single node accumulates millions of edges (**supernode**), stalling traversals | Keep low-cardinality flags as properties on `:Work` and index only if selective |
| Running `MERGE` on a property without a `UNIQUE` constraint | Full label scan on every write (`O(N)` per row) and duplicate nodes under concurrency | Create `CREATE CONSTRAINT ... FOR (n:Label) REQUIRE n.openalex_id IS UNIQUE` first |
| Storing paper-specific affiliations directly on `:Author` | Cannot tell *which* institution an author belonged to on a specific 2019 vs. 2024 paper | Reify `:Authorship` linking `:Author`, `:Work`, and `:Institution` |
| Creating bidirectional inverse edges (`:CITES` and `:CITED_BY`) | Doubles storage and risks asymmetric updates during partial ETL failures | Store `:CITES` in one direction; Neo4j traverses `<-[:CITES]-` in $O(1)$ per hop |

---

## Practice Labs & Active Recall

### Guided Labs

> [!exercise] **Lab 1: End-to-End Schema Verification Query**
> Write a single Cypher query against the finalized OpenAlex v1 schema that verifies a `:Work` (`openalex_id: 'W_REVIEW_1'`) is reachable through `:Authorship` -> `:Author`, `:HAS_TOPIC` -> `:Topic`, and `:PUBLISHED_IN` -> `:Source` in one projection.
>
> **Expected Output:**
> ```text
> work_id: 'W_REVIEW_1' | authors: ['Ada Lovelace'] | topics: ['Graph Theory'] | source: 'JMLR'
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
MATCH (w:Work {openalex_id: 'W_REVIEW_1'})
OPTIONAL MATCH (w)-[:HAS_AUTHORSHIP]->(:Authorship)-[:BY_AUTHOR]->(a:Author)
OPTIONAL MATCH (w)-[:HAS_TOPIC]->(t:Topic)
OPTIONAL MATCH (w)-[:PUBLISHED_IN]->(s:Source)
RETURN w.openalex_id AS work_id,
       collect(DISTINCT a.display_name) AS authors,
       collect(DISTINCT t.name) AS topics,
       s.display_name AS source;
```

**Why it works:** Using `OPTIONAL MATCH` for each branch ensures a missing topic or source does not drop the `:Work` row, and `collect(DISTINCT ...)` prevents multiplicative cross-product duplication between authors and topics.

</details>

> [!exercise] **Lab 2: Auditing Constraints & Indexes via `SHOW CONSTRAINTS`**
> Run a Cypher metadata check in Python (`driver.execute_query`) to list all active constraints and verify that `:Work(openalex_id)`, `:Author(openalex_id)`, and `:Authorship(authorship_id)` each have a `UNIQUENESS` constraint.
>
> **Expected Output:**
> ```text
> missing_constraints: []
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```python
records, _, _ = driver.execute_query(
    "SHOW CONSTRAINTS YIELD labelsOrTypes, properties, type RETURN labelsOrTypes, properties, type",
    database_="neo4j",
)
existing = {
    (tuple(r["labelsOrTypes"]), tuple(r["properties"]), r["type"])
    for r in records
}
required = [
    (("Work",), ("openalex_id",), "UNIQUENESS"),
    (("Author",), ("openalex_id",), "UNIQUENESS"),
    (("Authorship",), ("authorship_id",), "UNIQUENESS"),
]
missing = [req for req in required if req not in existing]
print(f"missing_constraints: {missing}")
```

**Why it works:** `SHOW CONSTRAINTS` queries Neo4j's live schema catalog directly, giving an automated pre-flight check before any bulk `MERGE` pipeline starts.

</details>

### Spot the Bug Challenge

A reviewer spotted this schema setup script before bulk ingestion:

```cypher
CREATE INDEX work_id_idx IF NOT EXISTS FOR (w:Work) REQUIRE (w.openalex_id);

MATCH (w:Work)
WHERE id(w) = 42
RETURN w.title;
```

What are the two architectural bugs in this snippet?

<details>
<summary>Show Bug Diagnosis & Fix</summary>

1. **Plain `INDEX` instead of `UNIQUE` constraint on `openalex_id`:** A plain range index does not prevent duplicate `:Work` nodes during concurrent `MERGE` writes. Use `CREATE CONSTRAINT ... IS UNIQUE`.
2. **Relying on internal `id(w) = 42`:** Internal node IDs are deprecated in Neo4j 5.x and can be recycled after deletion or restore. Always query by the immutable business key (`w.openalex_id`).

```cypher
CREATE CONSTRAINT work_openalex_id_unique IF NOT EXISTS
FOR (w:Work) REQUIRE w.openalex_id IS UNIQUE;

MATCH (w:Work {openalex_id: $openalex_id})
RETURN w.title;
```

</details>

### What Breaks at 10x Scale? & Execution Trace

If you scale OpenAlex from **10k works** to **10M works** without `UNIQUENESS` constraints and without reifying `:Authorship`:
- `MERGE` on unindexed keys degrades from ~2 ms to **multi-second `NodeByLabelScan`s** (~10M DB hits/row) and produces duplicate nodes under concurrency.
- Career-level `:AFFILIATED_WITH` edges on `:Author` cannot answer historical institution-per-paper queries without scanning/filtering external logs, whereas `(:Work)-[:HAS_AUTHORSHIP]->(:Authorship)-[:AT_INSTITUTION]->(:Institution)` answers it in **3 constant-time pointer hops** (~5–20 DB hits per paper).

### When to Use vs. When NOT to Use

| Module 2 Pattern | When to Use | When NOT to Use (Anti-Pattern) |
|---|---|---|
| **LPG Node + Edge + Property** | Connected domain queries (multi-hop citations, co-authorship, taxonomy rollups) | Purely tabular append-only logs with zero entity relationships |
| **Reified `:Authorship`** | Paper-specific author + institution + position facts | Simple binary links with no third entity or independent edges |
| **`UNIQUE` constraint** | Every node merge key in ETL pipelines | High-churn non-unique attributes like `title` |

### Explain Out Loud in 60s (Active Recall)

1. **Walk through the 4-step workflow for turning domain requirements into an OpenAlex Neo4j schema.**
<details>
<summary>Show Model Answer</summary>

First, list the Competency Questions the graph must answer. Second, extract entities into `PascalCase` nodes and verbs into `UPPER_SNAKE_CASE` directed relationships, promoting shared concepts (`:Topic`, `:Source`) and n-ary facts (`:Authorship`) to nodes. Third, attach scalar attributes to nodes/edges and forbid nested maps. Fourth, add `UNIQUE` constraints on all merge keys and range/fulltext indexes on filter properties.

</details>

2. **Why is storing both `:CITES` and `:CITED_BY` an anti-pattern in Neo4j?**
<details>
<summary>Show Model Answer</summary>

Neo4j stores physical pointers in both directions for every single relationship, so `<-[:CITES]-` traverses in the same $O(1)$ per-hop time as `-[:CITES]->`. Maintaining a second inverse edge doubles storage and risks inconsistent state if one edge fails to write.

</details>

3. **How do you protect a graph against both duplicate entities and supernode bottlenecks before loading data?**
<details>
<summary>Show Model Answer</summary>

Enforce `UNIQUE` constraints on every node's immutable external ID so `MERGE` locks keys and avoids duplicates. For supernodes, separate relationship types by target entity, avoid generic catch-all edges, and start queries from the selective side of the pattern.

</details>

---

## Interview questions

> [!interview]
> **Walk through how you would review a proposed Neo4j schema before approving it for production ingestion.**  
> Check four things: (1) every label and relationship maps to a real Competency Question, (2) every `MERGE` identifier has an `IS UNIQUE` constraint, (3) no low-cardinality flags (`is_oa`, `language`) are modeled as supernodes, and (4) N-ary relationships (like paper-specific affiliations) are reified with deterministic composite keys.

> [!interview]
> **Why does the v1 OpenAlex schema use both a `RANGE` index on `publication_year` and a `FULLTEXT` index on `title, abstract`?**  
> `RANGE` indexes handle exact equality and numeric inequalities (`>= 2023`) in $O(\log N)$, while `FULLTEXT` indexes use Apache Lucene to tokenize prose for keyword, phrase, and relevance-ranked search.

> [!interview]
> **How do you prevent duplicate `:Authorship` nodes when re-running an ETL pipeline?**  
> Assign each `:Authorship` node a deterministic `authorship_id` (e.g., `work_id::author_id`) backed by a uniqueness constraint, and write with `MERGE (au:Authorship {authorship_id: $id})`.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Property Graphs & Neo4j Review Quiz](/practice/quizzes/kg-property-graphs-review/).

1. Why should `title` and `abstract` have a **Full-Text Index** while `openalex_id` has a **Uniqueness Constraint**?
   - A) `openalex_id` needs exact $O(\log N)$ lookup and duplicate prevention; `title`/`abstract` need tokenized keyword search
   - B) Uniqueness constraints cannot index strings
   - C) Full-text indexes prevent duplicates
   - D) Range indexes only work on booleans

<details>
<summary>Show Answer</summary>

**A) `openalex_id` needs exact $O(\log N)$ lookup and duplicate prevention; `title`/`abstract` need tokenized keyword search** — Uniqueness constraints back exact-match `MERGE` keys and enforce entity identity, whereas Lucene-backed Full-Text indexes tokenize prose for phrase, fuzzy, and relevance-scored search.

</details>

2. Which mistake creates a **supernode**?
   - A) Promoting `is_open_access: true/false` into a shared `:OpenAccessStatus` node linked to 5 million papers
   - B) Giving `:Work` a `publication_year` property
   - C) Constraining `Author.openalex_id`
   - D) Using `MERGE`

<details>
<summary>Show Answer</summary>

**A) Promoting `is_open_access: true/false` into a shared `:OpenAccessStatus` node linked to 5 million papers** — A node with millions of incident relationships forces degree-explosion during pattern matching and lock contention during writes. Keep low-cardinality flags as node properties.

</details>

3. How do you model an Author's **paper-specific** university affiliation in an LPG?
   - A) Store all universities in a comma-separated string on `:Author`
   - B) Reify `:Authorship` as an intermediate node connecting `Author`, `Work`, and `Institution`
   - C) Delete `Institution`
   - D) Use `DETACH DELETE`

<details>
<summary>Show Answer</summary>

**B) Reify `:Authorship` as an intermediate node connecting `Author`, `Work`, and `Institution`** — Because a property graph edge can only connect two nodes, an $N$-ary relationship (`Author` + `Work` + `Institution` + `position`) must be reified as a first-class `:Authorship` node.

</details>

4. Why do we store `(:Author)-[:HAS_AUTHORSHIP]->(:Authorship)` in one direction instead of storing inverse edges too?
   - A) Neo4j traverses incoming and outgoing relationships equally fast; storing both wastes space and risks inconsistency
   - B) Cypher cannot match `<-`
   - C) Neo4j Community only allows 1 relationship per node
   - D) Inverse edges require Protégé

<details>
<summary>Show Answer</summary>

**A) Neo4j traverses incoming and outgoing relationships equally fast; storing both wastes space and risks inconsistency** — Neo4j stores doubly-linked relationship chains in both directions at the storage layer, so `<-[:HAS_AUTHORSHIP]-` is just as fast as `-[:HAS_AUTHORSHIP]->`.

</details>

5. On Neo4j Community / Aura Free, how should you enforce `NOT NULL` on `Work.title`?
   - A) Validate in Python before running `MERGE` (since `IS NOT NULL` constraints are Enterprise-only)
   - B) Use `CREATE FULLTEXT`
   - C) Ignore missing titles
   - D) Use `py2neo`

<details>
<summary>Show Answer</summary>

**A) Validate in Python before running `MERGE` (since `IS NOT NULL` constraints are Enterprise-only)** — Property existence (`IS NOT NULL`) and property type constraints require Neo4j Enterprise; on Community/Aura Free, enforce non-null invariants in your Python Pydantic/ingestion layer before writing.

</details>

---

> [!cheatsheet] Property Graphs & Neo4j (Module 2) — Master Cheat Sheet
> ### 1. Finalized v1 OpenAlex Entities & Keys
> - **Core Nodes (`IS UNIQUE` on `openalex_id`):** `:Author`, `:Work`, `:Institution`, `:Source`, `:Topic`.
> - **Reified Node (`IS UNIQUE` on `authorship_id`):** `:Authorship` (`W::A`, `{position, year}`).
> - **Relationships (Single Direction):** `:HAS_AUTHORSHIP`, `:FOR_WORK`, `:AT_INSTITUTION`, `:CITES`, `:PUBLISHED_IN`, `:HAS_TOPIC {score}`, `:BROADER_THAN`.
>
> ### 2. Index & Validation Strategy
> - **Range Index:** `Work(publication_year)` and `Author(name)`.
> - **Full-Text Index:** `Work(title, abstract)`.
> - **Community / Aura Free:** Enforce `NOT NULL` invariants in Python before `MERGE`.
>
> ### 3. Pre-Ingestion Readiness Checklist
> - [ ] All 6 `UNIQUENESS` constraints are active (`SHOW CONSTRAINTS`)
> - [ ] `Work` `RANGE` and `FULLTEXT` indexes report `state = 'ONLINE'`
> - [ ] `src/verify_module_2.py` exits with `[OK]` for all checks

---

## Summary
1. You can design clean LPG schemas from Competency Questions.
2. Every `MERGE` key is backed by a `UNIQUE` constraint.
3. Reified `:Authorship` nodes capture exact $N$-ary paper-author-institution facts.
4. Low-cardinality flags stay as properties to avoid supernodes.
5. Your v1 Neo4j schema is ready for full Cypher querying and bulk ingestion in **Module 3**!

---

## Next Lesson
In **Module 3**, Lesson `3.1`: *Cypher Fundamentals: `MATCH`, `WHERE`, `RETURN`, `ORDER BY`, and `LIMIT`*, you will start querying and loading data into your Neo4j graph!

---

## Further Reading
- [Neo4j Data Modeling Guide](https://neo4j.com/docs/getting-started/data-modeling/guide-data-modeling/) — Neo4j Official Docs
- [Neo4j Cypher Constraints & Indexes](https://neo4j.com/docs/cypher-manual/current/constraints/) — Neo4j Cypher Manual
