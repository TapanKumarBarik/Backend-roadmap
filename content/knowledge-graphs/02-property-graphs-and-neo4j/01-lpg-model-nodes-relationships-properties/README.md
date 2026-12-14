# 2.1 · Labeled Property Graph (LPG) Model: Nodes, Relationships, Labels, and Properties

<!-- hero: hld -->
**Track 02: Property Graphs & Neo4j · Lesson 1 of 5** · Prerequisites: [Lesson 0.2: Installing and Configuring Neo4j](../../00-environment-setup/02-install-and-configure-neo4j/README.md), [Lesson 1.2: Graph Theory Fundamentals](../../01-foundations-of-graphs-and-kr/02-graph-theory-fundamentals/README.md) · Estimated Reading Time: 20 minutes · Target Audience: Backend and data engineers modeling entities and relationships in Neo4j.

> [!sixty]
> 1. **Four primitives define every LPG.** A Labeled Property Graph consists of **Nodes** (entities), **Labels** (zero or more role tags per node), **Relationships** (typed, directed edges), and **Properties** (key-value attributes on both nodes and edges).
> 2. **Relationships carry first-class properties.** Unlike RDF 1.1 triples or SQL join tables, Neo4j lets you attach `{position: "first", year: 2025}` directly onto `[:AUTHORED]` edges.
> 3. **Direction is mandatory on write, optional on read.** Every stored edge has one direction (`->` or `<-`), but Cypher traverses both directions at identical $O(1)$-per-hop speed via index-free adjacency.
> 4. **Properties only accept primitives or homogeneous primitive lists.** Never store nested JSON objects on a node or relationship—promote nested entities like `Venue` or `Source` to connected nodes.
> 5. **Use `DETACH DELETE` for connected nodes.** Neo4j forbids dangling relationships, so `DELETE n` fails if `n` still has incident edges.

Suppose you are building an academic knowledge graph where an author writes a paper *as first author in 2025 while affiliated with MIT*. In a relational database, you must create an `authorships` join table with extra columns (`position`, `year`, `institution_id`). In **RDF 1.1**, edges cannot carry properties directly without blank-node reification or RDF 1.2 triple terms.

In a **Labeled Property Graph (LPG)** like Neo4j, relationships themselves can hold key-value properties! You can attach `{position: "first", year: 2025}` directly onto the `[:AUTHORED]` arrow between `(:Author)` and `(:Work)`.

---

## Roadmap

Every Neo4j graph starts by mapping domain entities, roles, and pair-specific facts onto the four LPG building blocks without falling into relational or document-store habits.

After this lesson you will be able to:
- Model entities, typed directed relationships, and key-value properties in an LPG.
- Explain why Neo4j stores relationships as first-class physical pointers.
- Apply standard Neo4j naming conventions (`PascalCase` labels, `UPPER_SNAKE_CASE` relationship types, consistent property keys).

> [!key]
> Model entities as labeled nodes, pair-specific facts as properties on single-direction typed relationships, and nested structures as separate connected nodes.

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

> [!model]
> Think of an **LPG** as a whiteboard of labeled index cards (**nodes**) pinned with colored yarn (**relationships**): each card can have multiple role stickers (**labels**), and both the cards and the yarn strips can carry sticky notes (**properties**).

> [!pitfall]
> **Storing nested JSON maps as node properties.** Neo4j rejects nested dictionaries (`{"venue": {"name": "NeurIPS"}}`) with a serialization error; promote nested objects to their own labeled node (`(:Work)-[:PUBLISHED_IN]->(:Source)`).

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
flowchart TD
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

## Practice Labs & Active Recall

### Guided Labs

> [!exercise] **Lab 1: Multi-Label Nodes & Relationship Properties**
> Create a `:Work:Preprint` node (`openalex_id: 'W_LAB_1'`, `title: 'Graph Index Basics'`, `publication_year: 2025`), an `:Author` node (`openalex_id: 'A_LAB_1'`, `display_name: 'Ada Lovelace'`), and an `:AUTHORED {position: 'first', is_corresponding: true}` edge, then return the author's name, labels on the work, and authorship position.
>
> **Expected Output:**
> ```text
> author_name: 'Ada Lovelace' | work_labels: ['Work', 'Preprint'] | position: 'first'
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
CREATE (w:Work:Preprint {
  openalex_id: 'W_LAB_1',
  title: 'Graph Index Basics',
  publication_year: 2025
})
CREATE (a:Author {openalex_id: 'A_LAB_1', display_name: 'Ada Lovelace'})
CREATE (a)-[:AUTHORED {position: 'first', is_corresponding: true}]->(w)
RETURN a.display_name AS author_name, labels(w) AS work_labels, 'first' AS position;
```

Or in a single read-after-write `MATCH`:

```cypher
MATCH (a:Author {openalex_id: 'A_LAB_1'})-[r:AUTHORED]->(w:Work {openalex_id: 'W_LAB_1'})
RETURN a.display_name AS author_name, labels(w) AS work_labels, r.position AS position;
```

**Why it works:** Neo4j nodes store an arbitrary set of labels (`:Work:Preprint`), while `r:AUTHORED` holds pair-specific metadata (`position`, `is_corresponding`) directly on the relationship record instead of polluting `:Author` or `:Work`.

</details>

> [!exercise] **Lab 2: Safe Node Removal with `DETACH DELETE` in Python**
> Given the graph from Lab 1, delete `W_LAB_1` cleanly using the Neo4j Python driver (`driver.execute_query`) and verify zero remaining nodes with `openalex_id = 'W_LAB_1'`.
>
> **Expected Output:**
> ```text
> remaining_nodes: 0
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```python
driver.execute_query(
    "MATCH (w:Work {openalex_id: $wid}) DETACH DELETE w",
    wid="W_LAB_1",
    database_="neo4j",
)
records, _, _ = driver.execute_query(
    "MATCH (w:Work {openalex_id: $wid}) RETURN count(w) AS remaining_nodes",
    wid="W_LAB_1",
    database_="neo4j",
)
print(f"remaining_nodes: {records[0]['remaining_nodes']}")
```

**Why it works:** Plain `DELETE w` throws `ConstraintValidationFailed` if `w` still has an incoming `:AUTHORED` relationship. `DETACH DELETE w` atomically removes all incident relationships before deleting the node record.

</details>

### Spot the Bug Challenge

A teammate wrote this Cypher snippet to store a paper's venue metadata directly on `:Work` and then delete the paper:

```cypher
CREATE (w:Work {
  openalex_id: 'W_BUG_1',
  title: 'Broken Nested Map',
  venue: {name: 'NeurIPS', issn: '1049-5258'}
});

MATCH (w:Work {openalex_id: 'W_BUG_1'})
DELETE w;
```

Identify **both** bugs before opening the fix.

<details>
<summary>Show Bug Diagnosis & Fix</summary>

1. **Nested map property (`venue: {...}`):** Neo4j LPG properties only allow primitives (`STRING`, `INTEGER`, `FLOAT`, `BOOLEAN`, temporal/spatial) or homogeneous lists of primitives. Storing a nested map fails with `CypherTypeError`. Promote `:Source` to its own node connected via `:PUBLISHED_IN`.
2. **Unsafe `DELETE w`:** If `w` has any relationships (such as `:PUBLISHED_IN`), `DELETE w` fails at runtime. Use `DETACH DELETE w` (or delete incident edges first).

```cypher
CREATE (s:Source {source_id: 'S_NEURIPS', name: 'NeurIPS', issn: '1049-5258'})
CREATE (w:Work {openalex_id: 'W_BUG_1', title: 'Fixed Node Model'})
CREATE (w)-[:PUBLISHED_IN]->(s);

MATCH (w:Work {openalex_id: 'W_BUG_1'})
DETACH DELETE w;
```

</details>

### What Breaks at 10x Scale? & Execution Trace

Suppose your graph grows from 100k works to **10M works** and **80M `:AUTHORED` edges**, and you store `venue_name` as a string property on `:Work` instead of a `:Source` node:
- **Without a `:Source` node:** Finding all papers in `'NeurIPS'` requires an `AllNodesScan` or a property index lookup touching **10M `:Work` records** (e.g., `NodeByLabelScan` ≈ 10,000,001 DB hits without an index), and renaming `'NeurIPS'` forces updating **50,000+ `:Work` properties** under write locks.
- **With a `:Source` node:** `NodeIndexSeek` on `:Source(name)` costs **~2 DB hits**, followed by `Expand(All)` over `(s)<-[:PUBLISHED_IN]-(w)` touching only the **~50k matching works** (~50,002 DB hits total).

```mermaid
flowchart LR
    A["NodeIndexSeek :Source(name) (~2 db hits)"] --> B["Expand(All) &lt;-[:PUBLISHED_IN]- (~50k db hits)"]
    B --> C["Projection w.title (0 extra hops)"]
```

### When to Use vs. When NOT to Use

| Decision | When to Use | When NOT to Use (Anti-Pattern) |
|---|---|---|
| **Multi-label node (`:Work:Preprint`)** | Entity naturally belongs to overlapping classifications you filter on independently | Creating one label per property value (e.g., `:Year2024`, `:Year2025` label explosion) |
| **Relationship property (`[:AUTHORED {position}]`)** | Fact belongs strictly to the pair `(Author, Work)` and has no further relationships | Storing a list of all co-authors or nested JSON blobs inside a single edge property |
| **`DETACH DELETE n`** | Removing a node and its incident edges during cleanup or test teardown | Calling `DETACH DELETE` on a supernode with millions of edges in one transaction (causes OOM; batch edge deletes first) |

### Explain Out Loud in 60s (Active Recall)

1. **Why can a Neo4j node have multiple labels while a relationship has exactly one type?**
<details>
<summary>Show Model Answer</summary>

A node represents an entity that can play multiple roles simultaneously (e.g., `:Work` and `:Preprint`), and Neo4j stores a compact label set per node for fast `NodeByLabelScan` filtering. A relationship represents a single specific directed fact between two nodes; requiring exactly one type (`:AUTHORED`, `:CITES`) keeps fixed-size relationship records dense in memory so pointer-chasing (`Expand`) stays $O(1)$ per edge without scanning variable-length type lists.

</details>

2. **How do you decide whether a datum belongs on a node property, a relationship property, or a new node?**
<details>
<summary>Show Model Answer</summary>

Put scalar attributes that describe a single entity and are not shared/linked further on the node property. Put facts that describe the interaction between exactly two nodes (like authorship `position` or `citation_context`) on the relationship property. Promote a concept to its own node whenever it is shared by many entities, has its own attributes (like a `:Source` with `issn` and `type`), or participates in relationships of its own.

</details>

3. **Why does `DELETE n` fail on connected nodes, and what happens internally when you run `DETACH DELETE n`?**
<details>
<summary>Show Model Answer</summary>

In an LPG, relationships cannot dangle without both start and end nodes, so Neo4j rejects `DELETE n` if any incident edge exists. `DETACH DELETE n` first traverses the node's relationship chain, deletes every connected relationship record (updating the neighbor nodes' adjacency pointers), and only then deletes the node record itself.

</details>

---

## Interview questions

> [!interview]
> **How does a Labeled Property Graph differ from a relational database or RDF 1.1 when modeling edge metadata?**  
> In an RDBMS, metadata about a connection (such as `position: "first"` on an authorship) requires a separate junction table with foreign keys. In RDF 1.1, triples `(s, p, o)` cannot directly hold key-value attributes without reification. In an LPG, relationships are first-class records that store key-value properties directly on the edge.

> [!interview]
> **Why does Neo4j require a direction when storing a relationship even if queries traverse it undirected?**  
> Direction establishes the semantic subject and object at write time (`Author -[:AUTHORED]-> Work`), avoiding ambiguity. Under the hood, Neo4j stores doubly-linked adjacency pointers on both endpoints, so Cypher can match `(a)-[:AUTHORED]-(b)` in either direction at identical speed.

> [!interview]
> **When should you use multiple labels on a node versus a boolean property?**  
> Use multiple labels (e.g., `:Work:OpenAccess`) when the subset is frequently queried as an entry point or index target, because Neo4j maintains a fast label scan store per label. Keep low-cardinality flags (`is_oa`) as properties when you only filter on them after reaching the node.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question LPG Model Quiz](/practice/quizzes/kg-lpg-model/).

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

> [!cheatsheet] Labeled Property Graph (LPG) Model — Master Cheat Sheet
> ### 1. LPG Primitives
> - **Nodes:** Entities with 0+ `PascalCase` labels (`:Work`, `:Author`).
> - **Relationships:** Directed edges with exactly 1 `UPPER_SNAKE_CASE` type (`:AUTHORED`).
> - **Properties:** Key-value pairs on nodes or edges (primitives or homogeneous primitive lists only).
>
> ### 2. Modeling & Deletion Rules
> - **Nested Objects:** Promote to separate connected nodes (`(:Work)-[:PUBLISHED_IN]->(:Source)`).
> - **Pair-Specific Facts:** Store on the relationship (`[:AUTHORED {position: "first"}]`).
> - **Safe Node Removal:** Use `DETACH DELETE n` whenever a node may have incident edges.
>
> ### 3. Design Review Checklist
> - [ ] Node labels use `PascalCase` singular nouns and relationships use `UPPER_SNAKE_CASE` verbs
> - [ ] No nested maps/JSON objects are stored inside node or relationship properties
> - [ ] Cleanup scripts use `DETACH DELETE` on nodes with relationships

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
