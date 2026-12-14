# 2.3 · Neo4j Constraints, Indexes, and Identity Management

<!-- hero: hld -->
**Track 02: Property Graphs & Neo4j · Lesson 3 of 5** · Prerequisites: [Lesson 2.2: Designing a Property Graph Schema](../02-designing-property-graph-schema/README.md) · Estimated Reading Time: 22 minutes · Target Audience: Backend and data engineers enforcing entity identity and fast anchor lookups in Neo4j.

> [!sixty]
> 1. **Back every `MERGE` key with an `IS UNIQUE` constraint.** Without uniqueness constraints, concurrent or repeated `MERGE` calls create duplicate nodes and degrade to $O(N)$ full label scans.
> 2. **Constraints protect identity; indexes accelerate entry points.** A uniqueness constraint automatically creates a backing range index, while standalone range and composite indexes speed up filter properties like `publication_year`.
> 3. **Use Full-Text indexes for prose.** Lucene-backed `FULLTEXT` indexes tokenize `title` and `abstract` for keyword and phrase search that range indexes cannot do.
> 4. **Never persist Neo4j's internal `elementId()`.** Internal IDs can be reassigned across backups, restores, and rebuilds—always reference your own domain key (`openalex_id`, `mbid`, `code`).
> 5. **Validate required fields in Python on Community / Aura Free.** Property existence (`IS NOT NULL`) constraints require Neo4j Enterprise, so enforce non-null invariants in your ingestion layer before writing.

Imagine loading 5,000 OpenAlex papers where two threads—or two batches—both run `MERGE (a:Author {openalex_id: "A5023888391"})` without a uniqueness constraint. Under load or typo drift, you end up with **two separate nodes** for the same researcher, splitting their citations in half. Worse, every `MATCH (w:Work {publication_year: 2025})` scans *every* `:Work` node on disk if no index exists!

In Neo4j, **indexes** find your *starting nodes* fast, and **constraints** protect entity identity so duplicates can never sneak in.

---

## Roadmap

Every production graph needs schema rules that prevent duplicate entities and locate starting anchor nodes in $O(\log N)$ time before index-free adjacency takes over.

After this lesson you will be able to:
- Implement `UNIQUE` (and note Enterprise `NOT NULL`) constraints plus range, composite, and full-text indexes in Cypher.
- Measure how missing indexes cause full label scans and duplicate `MERGE` records.
- Enforce non-null invariants in Python when running Neo4j Community or Aura Free.

> [!key]
> Back every `MERGE` key with an `IS UNIQUE` constraint, index only selective entry-point and filter properties, and always use domain IDs instead of internal `elementId()` values.

---

## Core Concepts

### 1. Constraints vs. Indexes
- **Uniqueness Constraint (`IS UNIQUE`):** Guarantees no two nodes with the same label share the same property value, **and automatically creates a backing range index**.
- **Range Index (`CREATE INDEX`):** Speeds up equality (`=`), range (`>=`, `<`), `STARTS WITH`, and `IS NOT NULL` lookups on non-unique properties like `publication_year` or `name`.
- **Full-Text Index (`CREATE FULLTEXT INDEX`):** Powered by **Apache Lucene** *(a fast text search engine that splits sentences into searchable word tokens)* for fields like `w.title` and `w.abstract`.
- **Edition Note:** Property existence (`IS NOT NULL`) and Node Key constraints require **Neo4j Enterprise** (or Aura Professional/Enterprise). On **Community / Aura Free**, use `UNIQUE` constraints + application-level / Python validation before writing!

### 2. Never Rely on Internal Neo4j Node IDs
- Neo4j assigns internal numeric `elementId()` values, which **change** across backups, exports, and database rebuilds.
- **Rule:** Always use your own **domain natural/surrogate key** (`openalex_id`, `mbid`, `code`) backed by an `IS UNIQUE` constraint.

> [!model]
> Think of **indexes** as a library's card catalog (getting you to the right starting shelf in $O(\log N)$), and **index-free adjacency** as the physical cross-reference links between books on the shelves ($O(1)$ per hop).

> [!pitfall]
> **Running `MERGE` without a uniqueness constraint.** Without `IS UNIQUE`, `MERGE (w:Work {openalex_id: $id})` performs a full `:Work` label scan on every write and can still insert duplicate nodes under concurrent transactions.

---

## Constraint & Index Summary

| Feature | Cypher 5 Syntax | Edition | Purpose |
| :--- | :--- | :--- | :--- |
| **Uniqueness** | `CREATE CONSTRAINT ... FOR (n:Work) REQUIRE n.openalex_id IS UNIQUE` | Community & Aura Free | Prevent duplicate IDs + fast `MERGE` |
| **Range Index** | `CREATE INDEX ... FOR (n:Work) ON (n.publication_year)` | Community & Aura Free | Fast filtering/sorting |
| **Composite Index** | `CREATE INDEX ... FOR (n:Work) ON (n.is_oa, n.publication_year)` | Community & Aura Free | Multi-column `WHERE` filters |
| **Full-Text Index** | `CREATE FULLTEXT INDEX ... FOR (n:Work) ON EACH [n.title, n.abstract]` | Community & Aura Free | Keyword search on prose |
| **Not-Null (`IS NOT NULL`)** | `CREATE CONSTRAINT ... REQUIRE n.title IS NOT NULL` | **Enterprise Only** | Mandatory property enforcement |

---

## Diagram: How Indexes + Adjacency Work Together

```mermaid
flowchart TD
  Q["Query: Find 2025 Works by Author A1"] --> IDX["1. Range/Unique Index Lookup<br/>Find Author A1 in O(log N)"]
  IDX --> ADJ["2. Index-Free Adjacency<br/>Follow [:AUTHORED] pointers in O(1) per hop"]
  ADJ --> RES["Filter Work.publication_year = 2025"]
```

*Caption: Indexes locate the starting anchor node(s); index-free adjacency handles every subsequent graph hop.*

---

## Hands-On Walkthrough: Apply Constraints & Indexes in Python

Create `src/m2_apply_constraints.py`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

DDL_STATEMENTS = [
    "CREATE CONSTRAINT work_id_unique IF NOT EXISTS FOR (w:Work) REQUIRE w.openalex_id IS UNIQUE",
    "CREATE CONSTRAINT author_id_unique IF NOT EXISTS FOR (a:Author) REQUIRE a.openalex_id IS UNIQUE",
    "CREATE CONSTRAINT inst_id_unique IF NOT EXISTS FOR (i:Institution) REQUIRE i.openalex_id IS UNIQUE",
    "CREATE CONSTRAINT source_id_unique IF NOT EXISTS FOR (s:Source) REQUIRE s.openalex_id IS UNIQUE",
    "CREATE CONSTRAINT topic_id_unique IF NOT EXISTS FOR (t:Topic) REQUIRE t.openalex_id IS UNIQUE",
    "CREATE INDEX work_year_idx IF NOT EXISTS FOR (w:Work) ON (w.publication_year)",
    "CREATE INDEX author_name_idx IF NOT EXISTS FOR (a:Author) ON (a.name)",
    "CREATE FULLTEXT INDEX work_text_ft IF NOT EXISTS FOR (w:Work) ON EACH [w.title, w.abstract]",
]


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        for stmt in DDL_STATEMENTS:
            driver.execute_query(stmt, database_="neo4j")
        print(f"Applied {len(DDL_STATEMENTS)} constraints and indexes.")

        records, _, _ = driver.execute_query("SHOW CONSTRAINTS YIELD name, type RETURN name, type", database_="neo4j")
        print("Active constraints:", [r.data() for r in records])


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Storing `elementId(n)` in external apps as a permanent foreign key.
   - **Fix:** Always reference `n.openalex_id` (or your domain ID).
2. **Mistake:** Expecting `IS NOT NULL` constraints to work on Neo4j Community / Aura Free.
   - **Fix:** Enforce required fields in Python (e.g. Pydantic/dataclass validation) before executing `MERGE`.
3. **Mistake:** Creating indexes on every single property blindly.
   - **Fix:** Index only **entry-point lookup** and **filter** properties—extra indexes slow down writes.

---

## Practice Exercises

### Easy: Show Indexes
Run `SHOW INDEXES YIELD name, type, state` via Python and verify all indexes reach `"ONLINE"`.

<details>
<summary>Show Solution</summary>

```python
recs, _, _ = driver.execute_query("SHOW INDEXES YIELD name, type, state RETURN name, type, state", database_="neo4j")
for r in recs:
    print(r.data())
```

</details>

### Medium: Test Uniqueness Enforcement
Try running `CREATE (:Work {openalex_id: 'DUP_1'})` twice and observe the `ConstraintValidationFailed` error.

<details>
<summary>Show Solution</summary>

```python
from neo4j.exceptions import ConstraintError

try:
    driver.execute_query("CREATE (:Work {openalex_id: 'DUP_1'})", database_="neo4j")
    driver.execute_query("CREATE (:Work {openalex_id: 'DUP_1'})", database_="neo4j")
except ConstraintError as err:
    print("Caught duplicate:", err.code)
finally:
    driver.execute_query("MATCH (w:Work {openalex_id: 'DUP_1'}) DELETE w", database_="neo4j")
```

</details>

### Challenging: Python Pre-Write Validator
Write `validate_work(doc: dict)` raising `ValueError` if `openalex_id` or `title` is missing/empty (replacing Enterprise `IS NOT NULL` on Community/Aura Free).

<details>
<summary>Show Solution</summary>

```python
def validate_work(doc: dict) -> None:
    if not doc.get("openalex_id") or not doc.get("title"):
        raise ValueError("Work requires non-empty openalex_id and title")
```

</details>

---

## Practice Labs & Active Recall

### Guided Labs

> [!exercise] **Lab 1: Enforcing Uniqueness & Inspecting the Query Plan**
> Create a uniqueness constraint on `:Work(openalex_id)` and a range index on `:Work(publication_year)`. Then run `EXPLAIN` on a lookup by `openalex_id` to verify Neo4j chooses `NodeUniqueIndexSeek` instead of `NodeByLabelScan`.
>
> **Expected Output:**
> ```text
> Operator: NodeUniqueIndexSeek | Index: :Work(openalex_id)
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
CREATE CONSTRAINT work_openalex_id_unique IF NOT EXISTS
FOR (w:Work) REQUIRE w.openalex_id IS UNIQUE;

CREATE INDEX work_pub_year_idx IF NOT EXISTS
FOR (w:Work) REQUIRE w.publication_year IS NOT NULL;
```

Wait—to create a range index on `publication_year` (Community & Enterprise):

```cypher
CREATE RANGE INDEX work_pub_year_idx IF NOT EXISTS
FOR (w:Work) REQUIRE (w.publication_year);

EXPLAIN
MATCH (w:Work {openalex_id: 'W2741809807'})
RETURN w.title;
```

**Why it works:** Every `UNIQUE` constraint automatically creates a backing unique range index. `EXPLAIN` confirms the planner uses `NodeUniqueIndexSeek` ($O(\log N)$ lookup) rather than scanning all `:Work` nodes.

</details>

> [!exercise] **Lab 2: Replacing Fragile `id()` with Stable Business Keys in Python**
> Write a Python function using `driver.execute_query` that fetches a `:Work` by `openalex_id` and returns both its `elementId(w)` (for internal debugging only) and `w.openalex_id` (for external APIs).
>
> **Expected Output:**
> ```text
> external_id: 'W2741809807' | internal_element_id: '4:...:0'
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```python
records, _, _ = driver.execute_query(
    """
    MATCH (w:Work {openalex_id: $wid})
    RETURN w.openalex_id AS external_id, elementId(w) AS internal_element_id
    """,
    wid="W2741809807",
    database_="neo4j",
)
row = records[0]
print(f"external_id: {row['external_id']!r} | internal_element_id: {row['internal_element_id']!r}")
```

**Why it works:** Neo4j's internal `id()` (deprecated in 5.x) and `elementId()` can be recycled after node deletion or change across backup/restore/cluster migrations. Storing and indexing an immutable domain key (`openalex_id`) guarantees stable external references.

</details>

### Spot the Bug Challenge

A developer added an index on `:Work(title)` and wondered why this query still performed a full `NodeByLabelScan` in `PROFILE`:

```cypher
CREATE INDEX work_title_idx IF NOT EXISTS
FOR (w:Work) REQUIRE (w.title);

PROFILE
MATCH (w:Work)
WHERE toLower(w.title) CONTAINS 'transformer'
RETURN w.openalex_id, w.title;
```

Why did the planner ignore `work_title_idx`?

<details>
<summary>Show Bug Diagnosis & Fix</summary>

1. **Function wrapping & `CONTAINS` on a Range Index:** Wrapping `w.title` in `toLower(...)` prevents a standard range index from being used, and range indexes only accelerate `=`, `<`, `>`, `STARTS WITH`, or `IN`—not arbitrary substring `CONTAINS` (unless using a `TEXT` index on exact case, or a `FULLTEXT` index for case-insensitive token search).
2. **Fix:** Use a `FULLTEXT` index for case-insensitive keyword search, or store a normalized lowercase property with a `TEXT` index if substring matching is required.

```cypher
CREATE FULLTEXT INDEX work_title_ft IF NOT EXISTS
FOR (w:Work) ON EACH [w.title];

PROFILE
CALL db.index.fulltext.queryNodes('work_title_ft', 'transformer')
YIELD node AS w, score
RETURN w.openalex_id, w.title, score;
```

</details>

### What Breaks at 10x Scale? & Execution Trace

Suppose `:Work` grows from 100k to **10M nodes**, and an ETL job runs `MERGE (w:Work {openalex_id: $id})` **without** a `UNIQUE` constraint:
- **Without `UNIQUE` constraint:** Concurrent workers both miss the node before either commits, creating **duplicate `:Work` nodes**. Worse, each `MERGE` falls back to `NodeByLabelScan` (**~10M DB hits per row**), collapsing ingestion throughput to single-digit rows/sec.
- **With `UNIQUE` constraint:** Each `MERGE` executes `NodeUniqueIndexSeek` (**~2 DB hits**) and acquires an index-entry lock on `openalex_id`, preventing duplicates even under concurrent writes.

```mermaid
flowchart LR
    A["NodeUniqueIndexSeek :Work(openalex_id) (~2 db hits)"] --> B["Lock Index Key (prevents race)"]
    B --> C["Merge/Create Node (0 duplicates)"]
```

### When to Use vs. When NOT to Use

| Index / Constraint | When to Use | When NOT to Use (Anti-Pattern) |
|---|---|---|
| **`UNIQUE` constraint** | Natural/external primary keys (`Work.openalex_id`, `Author.orcid`) | High-cardinality mutable fields like `display_name` where collisions are valid |
| **`RANGE` index** | Equality, range (`publication_year >= 2020`), `STARTS WITH` | Substring `CONTAINS` or `ENDS WITH` on large text fields |
| **`TEXT` / `FULLTEXT` index** | Substring `CONTAINS` (`TEXT`) or tokenized keyword search (`FULLTEXT`) | Exact ID lookups (use `UNIQUE` range index instead) |
| **`elementId(n)`** | Ephemeral cursor/debug handles within a single session | Persisting in external SQL DBs, URLs, or API responses |

### Explain Out Loud in 60s (Active Recall)

1. **Why is a `UNIQUE` constraint mandatory—not optional—for `MERGE` keys in production?**
<details>
<summary>Show Model Answer</summary>

Without a `UNIQUE` constraint, two concurrent transactions running `MERGE (w:Work {openalex_id: 'W1'})` can both check the index, see no node, and both create `'W1'`, corrupting the graph with duplicates. A `UNIQUE` constraint places a lock on the key in the index during `MERGE`, serializing concurrent creates for the same ID.

</details>

2. **Why does Neo4j only use indexes for starting points rather than every hop in a traversal?**
<details>
<summary>Show Model Answer</summary>

Indexes locate the initial anchor nodes in $O(\log N)$. Once at a node, Neo4j switches to index-free adjacency—chasing direct physical relationship pointers in $O(1)$ per hop—which is orders of magnitude faster than doing repeated $O(\log N)$ index lookups at every step.

</details>

3. **When does `WHERE toLower(n.prop) = 'foo'` bypass an index, and how do you fix it?**
<details>
<summary>Show Model Answer</summary>

Applying a function like `toLower()` to an indexed property prevents the planner from matching the raw indexed values in a range index. You fix it by storing a pre-lowercased property (e.g., `title_lower`) and indexing that, or by using a `FULLTEXT` index for case-insensitive search.

</details>

---

## Interview questions

> [!interview]
> **What is the difference between a Neo4j uniqueness constraint and a range index?**  
> Both create a range index for $O(\log N)$ lookups, but an `IS UNIQUE` constraint also enforces that no two nodes with that label share the same property value—preventing duplicate nodes under concurrent `MERGE` operations.

> [!interview]
> **Why should external applications never store Neo4j's `elementId()` as a foreign key?**  
> `elementId()` is an internal storage locator that can be reassigned when a database is dumped, restored, or compacted. External systems should always store and query immutable domain identifiers (`openalex_id`, `uuid`) backed by a uniqueness constraint.

> [!interview]
> **How do you handle `NOT NULL` requirements on Neo4j Community Edition or Aura Free?**  
> Property existence (`IS NOT NULL`) constraints are Enterprise-only. On Community or Aura Free, validate required properties in your application or ingestion pipeline (e.g., Pydantic or dataclass checks) before issuing `MERGE` or `CREATE`.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Constraints & Indexes Quiz](/practice/quizzes/kg-neo4j-constraints-indexes/).

1. What does a `UNIQUE` constraint create automatically in Neo4j?
   - A) A backing index for fast lookups
   - B) A SPARQL endpoint
   - C) A full-text Lucene index
   - D) An OWL reasoner
2. Why should you never persist Neo4j's internal `elementId()` as an external ID?
   - A) It can change across restores and rebuilds
   - B) It is always `None`
   - C) It is encrypted
   - D) It is slower than SQL
3. Which constraint requires Neo4j Enterprise Edition?
   - A) `IS UNIQUE`
   - B) `IS NOT NULL` (property existence)
   - C) `CREATE INDEX`
   - D) `CREATE FULLTEXT INDEX`
4. Which index supports keyword search over `w.title` and `w.abstract`?
   - A) Range index
   - B) Full-text index
   - C) Composite integer index
   - D) Uniqueness constraint
5. Why shouldn't you index every property on every node?
   - A) Each index adds write overhead and memory usage
   - B) Neo4j allows max 1 index per database
   - C) Indexes disable `MERGE`
   - D) Indexes break Bolt

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **B** · 4. **B** · 5. **A**

</details>

---

> [!cheatsheet] Neo4j Constraints, Indexes & Identity — Master Cheat Sheet
> ### 1. Constraint & Index Matrix
> - **`IS UNIQUE`:** Enforces uniqueness + creates backing range index (Community & Aura Free).
> - **`RANGE` Index:** Speeds up `=`, `>=`, `<`, `STARTS WITH`, `IS NOT NULL` on filter keys.
> - **`FULLTEXT` Index:** Lucene-backed tokenized search on prose (`title`, `abstract`).
> - **`IS NOT NULL`:** Enterprise-only; validate in Python on Community/Aura Free.
>
> ### 2. Identity & Performance Rules
> - **Domain Keys Only:** Never persist `elementId()`; always use `openalex_id` / natural keys.
> - **Selective Indexing:** Index entry-point and filter properties only—avoid over-indexing write-heavy graphs.
>
> ### 3. Operations Checklist
> - [ ] Every `MERGE` key has an `IS UNIQUE` constraint created `IF NOT EXISTS`
> - [ ] `SHOW INDEXES YIELD name, type, state` confirms all indexes are `ONLINE`
> - [ ] Required properties are validated in Python before bulk ingestion

---

## Guided Project Update
- **Added:** `src/m2_apply_constraints.py` creating all 5 uniqueness constraints, 2 range indexes, and 1 full-text index for OpenAlex v1.

---

## Summary
1. **Constraints** protect entity identity; **Indexes** accelerate starting-node lookups.
2. Always back every `MERGE` key with an `IS UNIQUE` constraint.
3. Never use internal Neo4j IDs as external references—use domain IDs.
4. Enforce `NOT NULL` rules in Python when running Community or Aura Free.
5. Add full-text indexes for prose fields (`title`, `abstract`).

---

## Glossary
- **Uniqueness Constraint:** A schema rule guaranteeing no two nodes of a label share the same property value, backed by an index.
- **Range Index:** A B-tree-like index accelerating equality, range, and prefix queries.
- **Full-Text Index:** A Lucene-backed text index enabling tokenized keyword/phrase search on string properties.

---

## Next Lesson
In [Lesson 2.4: Property Graph Modeling Trade-Offs](../04-modeling-tradeoffs-supernodes-reification/README.md), you will learn how to handle **supernodes**, **relationship reification** (like intermediate `Authorship` nodes), and **graph refactoring**.

---

## Further Reading
- [Neo4j Cypher Manual: Constraints & Indexes](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
- [Neo4j Python Driver Manual](https://neo4j.com/docs/python-manual/current/) — Neo4j Official Documentation
