---
title: "2.1 Labeled Property Graph (LPG) Model: Nodes, Relationships, Labels, and Properties"
seo_title: "Labeled Property Graph (LPG) Model in Neo4j (Lesson 2.1)"
description: "Learn the four building blocks of Neo4j's Labeled Property Graph model—nodes, labels, typed relationships, and properties—with Python examples."
slug: "lpg-model-nodes-relationships-properties"
primary_keyword: "labeled property graph model"
secondary_keywords:
  - "neo4j nodes and relationships"
  - "relationship properties vs node properties"
  - "neo4j labels"
  - "property graph vs rdf"
difficulty: "Beginner"
reading_time: "25 min"
prerequisites:
  - "1.2"
  - "0.2"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
  neo4j_db: "5.x / Aura Free"
---

# 2.1 · Labeled Property Graph (LPG) Model: Nodes, Relationships, Labels, and Properties

In a relational database, if an author writes a paper *as first author in 2025 while affiliated with MIT*, you have to create an `authorships` join table with extra columns (`position`, `year`, `institution_id`). In **RDF 1.1**, edges cannot carry properties directly without blank-node reification or RDF 1.2 triple terms.

In a **Labeled Property Graph (LPG)** like Neo4j, relationships themselves can hold key-value properties! You can attach `{position: "first", year: 2025}` directly onto the `[:AUTHORED]` arrow between `(:Author)` and `(:Work)`.

---

## Learning Objectives

- Model entities, typed directed relationships, and key-value properties in an LPG.
- Explain why Neo4j stores relationships as first-class physical pointers.

---

## Prerequisites

- [Lesson 0.2: Installing and Configuring Neo4j](../../00-environment-setup/02-install-and-configure-neo4j/README.md) and [Lesson 1.2: Graph Theory Fundamentals](../../01-foundations-of-graphs-and-kr/02-graph-theory-fundamentals/README.md).

---

## Core Concepts

### 1. The Four LPG Building Blocks
1. **Nodes:** Represent entities/things (e.g., a researcher, paper, or institution).
2. **Labels:** Named tags grouping nodes by role (`:Work`, `:Author`, `:OpenAccessWork`). A single node can carry **zero or more labels**.
3. **Relationships:** Directed, named connections between a start node and an end node (`(:Author)-[:AUTHORED]->(:Work)`). Every relationship has **exactly one type** and a **direction** (though Cypher can traverse it in either direction!).
4. **Properties:** Key-value pairs stored on **both** nodes and relationships (primitives or homogeneous lists of primitives—never nested JSON objects!).

### 2. Why Direction Is Mandatory on Storage, Optional on Read
- Every relationship in Neo4j must be stored with a direction (`->` or `<-`), because that defines its semantic subject and object (`Author -[:AUTHORED]-> Work`).
- At query time, if you don't care about direction (e.g., symmetric co-authorship), Cypher lets you match `(a)-[:CO_AUTHORED]-(b)` with no arrowhead.

### 3. Naming Conventions (Neo4j Standard)
- **Node Labels:** `PascalCase` singular nouns (`:Work`, `:Author`, `:Institution`, `:Topic`).
- **Relationship Types:** `UPPER_SNAKE_CASE` verbs (`:AUTHORED`, `:CITES`, `:AFFILIATED_WITH`, `:HAS_TOPIC`).
- **Properties:** `camelCase` or `snake_case` consistently (`openalex_id`, `publication_year`, `citation_count`).

---

## LPG vs. Relational Mapping

| Relational Concept | LPG Equivalent | Example |
| :--- | :--- | :--- |
| Table | Node Label | `works` table → `:Work` |
| Row | Node | One paper → `(:Work {openalex_id: "W1"})` |
| Foreign Key / Join Table | Relationship + Properties | `(:Author)-[:AUTHORED {position: "first"}]->(:Work)` |
| Column | Property | `title`, `publication_year` |

---

## Visual Diagram

```mermaid
flowchart LR
  A["(:Author)<br/>openalex_id: 'A1'<br/>name: 'Ada Lovelace'"] -->|":AUTHORED<br/>position: 'first'<br/>year: 1843"| W["(:Work:OpenAccess)<br/>openalex_id: 'W1'<br/>title: 'Analytical Engine'"]
  W -->|":HAS_TOPIC<br/>score: 0.92"| T["(:Topic)<br/>name: 'Computing'"]
  A -->|":AFFILIATED_WITH"| I["(:Institution)<br/>name: 'Royal Society'"]
```

*Caption: A Labeled Property Graph showing multi-label nodes (`:Work:OpenAccess`), typed directed relationships, and properties on both nodes and edges.*

---

## Hands-On Walkthrough: Create & Inspect an LPG Fragment in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m2_lpg_basics.py`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        driver.execute_query(
            """
            MERGE (a:Author {openalex_id: $aid})
            SET a.name = $aname
            MERGE (w:Work:OpenAccess {openalex_id: $wid})
            SET w.title = $title, w.year = $year
            MERGE (a)-[r:AUTHORED]->(w)
            SET r.position = $pos
            """,
            aid="A_DEMO_1",
            aname="Ada Lovelace",
            wid="W_DEMO_1",
            title="Notes on the Analytical Engine",
            year=1843,
            pos="first",
            database_="neo4j",
        )

        records, _, _ = driver.execute_query(
            """
            MATCH (a:Author {openalex_id: $aid})-[r:AUTHORED]->(w:Work)
            RETURN a.name AS author, labels(w) AS labels, r.position AS pos, w.title AS title
            """,
            aid="A_DEMO_1",
            database_="neo4j",
        )
        for rec in records:
            print(rec.data())

        # Cleanup demo nodes
        driver.execute_query(
            "MATCH (n) WHERE n.openalex_id IN ['A_DEMO_1', 'W_DEMO_1'] DETACH DELETE n",
            database_="neo4j",
        )


if __name__ == "__main__":
    main()
```

**Expected Output:**
```text
{'author': 'Ada Lovelace', 'labels': ['Work', 'OpenAccess'], 'pos': 'first', 'title': 'Notes on the Analytical Engine'}
```

---

## Common Mistakes

1. **Mistake:** Trying to store nested dictionaries (`{"venue": {"name": "NeurIPS"}}`) as a Neo4j property.
   - **What you will observe:** `TypeError` or driver serialization error—Neo4j properties only allow primitives or homogeneous lists of primitives.
   - **Fix:** Promote nested objects like `Venue` / `Source` into their own connected node (`(:Work)-[:PUBLISHED_IN]->(:Source)`).
2. **Mistake:** Using `DELETE` on a node that still has relationships.
   - **What you will observe:** Neo4j refuses with a constraint error because dangling relationships cannot exist.
   - **Fix:** Use `DETACH DELETE` to remove the node and its incident relationships together.

---

## Practice Exercises

### Easy: Multi-Label Query
Modify the `MATCH` query to filter specifically for `:Work:OpenAccess` nodes.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (a:Author)-[r:AUTHORED]->(w:Work:OpenAccess)
RETURN a.name, w.title
```

</details>

### Medium: Relationship Properties vs. Node Properties
Why should `position: "first"` live on `[:AUTHORED]` instead of on `(:Author)`?

<details>
<summary>Show Solution</summary>

An author can be `"first"` author on Paper 1 and `"last"` author on Paper 2. The authorship position describes the **relationship** between a specific author and a specific paper, not a permanent attribute of the author.

</details>

### Challenging: Add `Institution` and `CITES`
Extend `src/m2_lpg_basics.py` to add `(:Institution {openalex_id: "I_DEMO_1", name: "MIT"})`, link `(a)-[:AFFILIATED_WITH {year: 2025}]->(i)`, and clean up all 3 demo nodes.

<details>
<summary>Show Solution</summary>

```python
driver.execute_query(
    """
    MERGE (a:Author {openalex_id: 'A_DEMO_1'})
    MERGE (i:Institution {openalex_id: 'I_DEMO_1'}) SET i.name = 'MIT'
    MERGE (a)-[af:AFFILIATED_WITH]->(i) SET af.year = 2025
    """,
    database_="neo4j",
)
```

</details>

---

## Quiz

1. Which LPG element can hold **zero or more** tags on a single entity?
   - A) Relationship type
   - B) Node labels
   - C) Property key
   - D) Bolt port
2. How many types can a single Neo4j relationship have?
   - A) Zero
   - B) Exactly one
   - C) Unlimited
   - D) Two
3. Which property value is **invalid** in Neo4j?
   - A) `"2025"`
   - B) `["AI", "Graphs"]`
   - C) `{"nested": {"key": "value"}}`
   - D) `42`
4. Why does `DELETE n` fail if `n` still has edges?
   - A) Relationships cannot exist without both start and end nodes; use `DETACH DELETE n`
   - B) Neo4j is read-only
   - C) Labels prevent deletion
   - D) You must restart Docker first
5. What is the standard Neo4j naming convention for relationship types?
   - A) `camelCase`
   - B) `UPPER_SNAKE_CASE`
   - C) `kebab-case`
   - D) `lowercase`

<details>
<summary>Show Answer Key</summary>

1. **B** · 2. **B** · 3. **C** · 4. **A** · 5. **B**

</details>

---

## Guided Project Update
- **Added:** `src/m2_lpg_basics.py` testing multi-label nodes and relationship properties in Neo4j.

---

## Summary
1. LPGs have four primitives: **Nodes**, **Labels**, **Relationships**, and **Properties**.
2. Nodes can have multiple labels; relationships have **exactly one** type and direction.
3. Properties hold primitives (or primitive lists)—promote nested structures to nodes.
4. Always use `DETACH DELETE` when removing connected nodes.
5. Store pair-specific facts (like authorship order) on **relationships**, not nodes.

---

## Glossary
- **Node:** An entity record in a Labeled Property Graph.
- **Label:** A named classification tag attached to a node (e.g., `:Work`).
- **Relationship Type:** The single named verb classifying a directed edge (e.g., `:AUTHORED`).
- **Property:** A key-value attribute stored on a node or relationship.
- **`DETACH DELETE`:** A Cypher clause that deletes a node along with all relationships attached to it.

---

## Next Lesson
In [Lesson 2.2: Designing a Property Graph Schema from Domain Requirements](../02-designing-property-graph-schema/README.md), you will translate Competency Questions into our full OpenAlex Neo4j v1 schema.

---

## Further Reading
- [Neo4j Graph Data Modeling Guide](https://neo4j.com/docs/getting-started/current/data-modeling/) — Neo4j Official Documentation
- [Neo4j Python Driver Manual](https://neo4j.com/docs/python-manual/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `2.1 — Labeled Property Graph (LPG) Model` — Covered nodes, labels, relationships, properties, and `DETACH DELETE`.
- **New Glossary Entries:** `Node`, `Label`, `Relationship Type`, `Property`, `DETACH DELETE`.
- **Project Schema & State:** `src/m2_lpg_basics.py` added.
- **Technical Decisions:** Enforce Neo4j naming conventions (`PascalCase` labels, `UPPER_SNAKE_CASE` relationship types, `snake_case` property keys).
- **Verification Items:** None.
