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
