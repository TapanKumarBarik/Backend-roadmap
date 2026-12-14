# 2.2 · Designing a Property Graph Schema from Domain Requirements

<!-- hero: hld -->
**Track 02: Property Graphs & Neo4j · Lesson 2 of 5** · Prerequisites: [Lesson 1.6: Module 1 Review & ADR-01](../../01-foundations-of-graphs-and-kr/06-module-1-review-and-quiz/README.md), [Lesson 2.1: LPG Model](../01-lpg-model-nodes-relationships-properties/README.md) · Estimated Reading Time: 24 minutes · Target Audience: Backend and knowledge-graph engineers translating domain requirements into a Neo4j schema.

> [!sixty]
> 1. **Design from Competency Questions, not SQL tables.** Mirroring relational tables 1-to-1 or dumping raw JSON arrays into nodes destroys graph traversal performance.
> 2. **Promote shared, traversable concepts to nodes.** Attributes like `Topic`, `Institution`, and `Source` belong as nodes because queries traverse and group across them; unique attributes like `title` stay properties.
> 3. **Store one canonical relationship direction.** Neo4j's index-free adjacency traverses `-->` and `<--` at equal $O(1)$-per-hop speed, so storing both `AUTHORED` and `AUTHORED_BY` only doubles writes and causes drift.
> 4. **Put pair-specific metadata on relationships.** Attributes like `AUTHORED {position: 1}` or `HAS_TOPIC {score: 0.92}` belong on the edge between two entities.
> 5. **Version-control your schema contract.** Validating declared node labels, canonical IDs, and relationship endpoints in Python catches schema drift before ingestion.

The fastest way to ruin a graph database is to mirror your SQL tables 1-to-1—or worse, dump raw JSON keys into nodes without thinking about the questions users will ask. A good property graph schema is **question-driven**: every label, relationship, and direction exists to make real queries fast, readable, and unambiguous.

In this lesson, you will apply a repeatable 4-step modeling method to turn Competency Questions into the **v1 OpenAlex Property Graph Schema** (with parallel hints for MusicBrainz, Open Food Facts, and BYOD).

---

## Roadmap

A question-driven schema turns concrete domain queries into clean node labels, typed relationships, and minimal properties before any ETL code is written.

After this lecture you will be able to:
- Translate competency questions into node labels, relationship types, and directionality.
- Decide systematically when a field belongs as a **node property**, a **relationship property**, or a **separate node**.
- Design and validate the initial OpenAlex Neo4j property graph schema in Python.

> [!key]
> Drive every label and edge from Competency Questions: promote shared concepts to nodes, keep entity-specific attributes as properties, and store each relationship in one direction.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The SQL-Clone Graph & Bidirectional Edge Drift
A research analytics team migrated 12 PostgreSQL tables directly into Neo4j. They created `(:Work)` nodes with `topic_list: ["Machine Learning", "Graph Databases"]` as string arrays, and—to make queries "easier"—wrote *both* `(:Author)-[:AUTHORED]->(:Work)` and `(:Work)-[:AUTHORED_BY]->(:Author)`. Within three months, two bugs crippled production:
1. Rolling up papers by parent topic required scanning every `:Work` node and parsing string arrays in Python because `Topic` wasn't a node.
2. An ingestion hotfix updated `:AUTHORED` without updating `:AUTHORED_BY`, leaving 40,000 asymmetric ghost edges.

Switching to a **question-driven LPG schema**—promoting shared concepts (`Topic`, `Institution`, `Source`) to nodes and storing **one** canonical relationship direction—cut rollup latency by 40x and eliminated edge drift.

| Modeling Choice | Old Way (SQL-Clone / Raw JSON Dump) | New Way (Question-Driven LPG Schema) |
| :--- | :--- | :--- |
| **Shared Taxonomies** | String array `topics: ["AI", "ML"]` on `Work` | `(:Topic)-[:BROADER_THAN]->(:Topic)` node hierarchy |
| **Edge Direction** | Storing both `AUTHORED` and `AUTHORED_BY` | Single directed `(:Author)-[:AUTHORED]->(:Work)` (traverse both ways!) |
| **Pair Metadata** | Concatenated strings or extra join tables | Relationship properties: `[:AUTHORED {position: 1}]`, `[:HAS_TOPIC {score: 0.92}]` |
| **Schema Scope** | Importing all 60 raw API JSON fields blindly | Modeling only entities/edges needed by **Competency Questions** |

---

## Real-World Analogy & First-Principles Mental Model

Think of designing a property graph schema like **laying out a transit map**:
- **Stations (Nodes)** are places people transfer between (`Author`, `Work`, `Institution`, `Topic`). If thousands of riders pass through a hub, it deserves its own station!
- **Transit Lines (Relationships)** are the active connections between stations (`AUTHORED`, `CITES`, `AFFILIATED_WITH`). You don't build two separate train tracks for "Northbound" and "Southbound" when one track supports bidirectional travel—Neo4j's **index-free adjacency** traverses `-->` and `<--` at identical $O(1)$-per-hop speed.
- **Ticket / Schedule Details (Properties)** stay attached to the specific station (`work.title`) or specific ride (`AUTHORED {position: 1}`).

> [!model]
> Think of **Nodes** as transit stations, **Relationships** as single-track bidirectional lines, and **Properties** as ticket details attached to a station or a specific ride.

> [!pitfall]
> **Storing bidirectional inverse edges (`AUTHORED` and `AUTHORED_BY`).** Maintaining two edges for one fact doubles write amplification and leads to asymmetric ghost edges when a batch fails mid-flight; store one direction and traverse `<--` in Cypher.

---

## Core Concepts

### 1. The 4-Step Question-Driven Modeling Method
1. **List Competency Questions (CQs):** What must the graph answer?
   - *CQ1:* Which works did Author $X$ publish in Topic $T$ since 2023?
   - *CQ2:* Which institutions collaborate most frequently with Institution $Y$?
   - *CQ3:* What papers are 1–2 citation hops away from Work $W$?
2. **Extract Nouns → Candidate Nodes vs. Properties:**
   - **Rule of Thumb:** If an attribute is shared across many entities and you will **traverse or group by it** (e.g., `Institution`, `Topic`, `Source/Venue`), make it a **Node**. If it is descriptive metadata specific to one entity (e.g., `title`, `publication_year`, `is_oa`), keep it as a **Property**.
3. **Extract Verbs → Directed Relationships:**
   - Choose active, domain-meaningful verbs (`AUTHORED`, `CITES`, `PUBLISHED_IN`, `HAS_TOPIC`, `AFFILIATED_WITH`).
   - Pick the natural reading direction (`(:Author)-[:AUTHORED]->(:Work)`).
4. **Verify Against CQs:** Trace every CQ visually on your diagram before writing a single line of ingestion code.

---

## Node vs. Property Decision Guide

| Field | Keep as Property? | Promote to Node? | Why |
| :--- | :--- | :--- | :--- |
| `title`, `abstract` | Yes | No | Unique to a single `Work` |
| `publication_year` | Yes | Sometimes | Property for range filters (`>= 2023`); Year node only if doing timeline hubs |
| `topic` / `genre` / `category` | No | **Yes** | Shared across thousands of works; forms a hierarchy (`BROADER_THAN`) |
| `institution` / `brand` | No | **Yes** | Shared across authors/products; traversed for collaboration & lineage |

---

## Guided Project v1 Schema Diagram (Track A: OpenAlex)

```mermaid
flowchart TD
  A["Author<br/>(id, name, orcid)"] -->|":AUTHORED {position}"| W["Work<br/>(id, title, year,<br/>is_oa, cited_by_count)"]
  A -->|":AFFILIATED_WITH"| I["Institution<br/>(id, name,<br/>country, ror)"]
  W -->|":CITES"| W
  W -->|":PUBLISHED_IN"| S["Source<br/>(id, name, issn)"]
  W -->|":HAS_TOPIC {score}"| T["Topic<br/>(id, name, level)"]
  T -->|":BROADER_THAN"| T
```

*Caption: The v1 OpenAlex Labeled Property Graph schema connecting Authors, Works, Institutions, Sources, and hierarchical Topics.*

*(For **MusicBrainz**: `Artist -[:PERFORMED]-> Recording -[:ON_RELEASE]-> Release -[:BY_LABEL]-> Label`; for **Open Food Facts**: `Product -[:BY_BRAND]-> Brand`, `Product -[:CONTAINS_INGREDIENT]-> Ingredient`, `Product -[:IN_CATEGORY]-> Category`.)*

---

## Step-by-Step Walkthrough: Document & Validate Schema Metadata in Python

**Pinned Versions:** `Python 3.12+`

Create `src/m2_schema_check.py` to keep our schema contract explicit in version control and validate that every relationship references declared node labels:

```python
SCHEMA_V1 = {
    "nodes": {
        "Work": ["openalex_id", "title", "publication_year", "is_oa", "cited_by_count"],
        "Author": ["openalex_id", "name", "orcid"],
        "Institution": ["openalex_id", "name", "country_code", "ror"],
        "Source": ["openalex_id", "name", "issn"],
        "Topic": ["openalex_id", "name", "level"],
    },
    "relationships": [
        ("Author", "AUTHORED", "Work", ["position"]),
        ("Author", "AFFILIATED_WITH", "Institution", []),
        ("Work", "CITES", "Work", []),
        ("Work", "PUBLISHED_IN", "Source", []),
        ("Work", "HAS_TOPIC", "Topic", ["score"]),
        ("Topic", "BROADER_THAN", "Topic", []),
    ],
}


def validate_schema(schema: dict) -> list[str]:
    errors: list[str] = []
    declared_nodes = set(schema["nodes"].keys())
    for label, props in schema["nodes"].items():
        if "openalex_id" not in props:
            errors.append(f"Node '{label}' is missing canonical 'openalex_id' property.")
    for src, rel_type, dst, _ in schema["relationships"]:
        if src not in declared_nodes or dst not in declared_nodes:
            errors.append(f"Relationship '{rel_type}' references undeclared node ({src} -> {dst}).")
    return errors


if __name__ == "__main__":
    issues = validate_schema(SCHEMA_V1)
    assert not issues, f"Schema validation failed: {issues}"
    print("Schema v1 valid!")
    print("Nodes:", list(SCHEMA_V1["nodes"].keys()))
    print("Relationships:", [r[1] for r in SCHEMA_V1["relationships"]])
```

**Expected Output:**
```text
Schema v1 valid!
Nodes: ['Work', 'Author', 'Institution', 'Source', 'Topic']
Relationships: ['AUTHORED', 'AFFILIATED_WITH', 'CITES', 'PUBLISHED_IN', 'HAS_TOPIC', 'BROADER_THAN']
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Shared concepts as string arrays** | `topic_names: ["AI", "Graphs"]` forces full-label scans and blocks hierarchy traversal | Promote `(:Topic)` to a node linked via `[:BROADER_THAN]` |
| **Redundant inverse edges** | Storing both `AUTHORED` and `AUTHORED_BY` doubles writes and causes edge drift | Store **one** directed edge and traverse backwards (`<-[:AUTHORED]-`) |
| **SQL join-table mindset** | Creating empty intermediate nodes when no ternary/n-ary context exists | Use direct edges with properties (`[:HAS_TOPIC {score}]`) unless n-ary facts (like `Authorship` with `Author + Work + Institution`) require an intermediate node |
| **Generic relationship names** | Using `[:RELATED_TO]` or `[:HAS]` for everything prevents type-filtered traversal | Use specific, active domain verbs (`CITES`, `PUBLISHED_IN`, `AFFILIATED_WITH`) |

---

## Practice Exercises

### Easy: Node or Property?
For `doi`, `country_code`, and `publisher_name`, decide whether each should start as a property or its own node in OpenAlex v1.

<details>
<summary>Show Solution</summary>

- `doi`: Property on `:Work` (unique per paper).
- `country_code`: Property on `:Institution` (or `:Country` node if querying country-to-country collaboration networks heavily).
- `publisher_name`: Property on `:Source` (or `:Publisher` node if tracking publisher consolidation).

</details>

### Medium: Trace CQ2 on the Schema
Write the Cypher pattern (no execution needed yet) that traverses from `Institution` $Y$ to collaborating institutions via co-authored works.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (i1:Institution)<-[:AFFILIATED_WITH]-(:Author)-[:AUTHORED]->(w:Work)<-[:AUTHORED]-(:Author)-[:AFFILIATED_WITH]->(i2:Institution)
WHERE i1 <> i2
RETURN i2.name, count(DISTINCT w) AS shared_works
```

</details>

### Hard: Adapt Schema for Track B or C
Sketch the 5 core node labels and 5 relationship types for either **MusicBrainz** or **Open Food Facts** following the same naming conventions.

<details>
<summary>Show Solution</summary>

For **Open Food Facts**:
- Nodes: `Product`, `Brand`, `Ingredient`, `Allergen`, `Category`
- Rels: `(Product)-[:BY_BRAND]->(Brand)`, `(Product)-[:CONTAINS]->(Ingredient)`, `(Product)-[:HAS_ALLERGEN]->(Allergen)`, `(Product)-[:IN_CATEGORY]->(Category)`, `(Category)-[:BROADER_THAN]->(Category)`.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "In OpenAlex, an author can have *different* institutional affiliations on different papers over time. Why might `(:Author)-[:AFFILIATED_WITH]->(:Institution)` break down, and how do you evolve the schema?"

<details>
<summary>Show Solution</summary>

"A direct `(:Author)-[:AFFILIATED_WITH]->(:Institution)` edge loses **which paper** the affiliation applied to—if Ada moved from Stanford in 2021 to MIT in 2024, a flat edge makes it look like she co-authored her 2021 paper from MIT. To model this **n-ary (ternary) relationship** cleanly in a Property Graph, we introduce an intermediate **reified event node** `(:Authorship)`—also called a hyperedge pattern: `(:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(:Work)` and `(:Authorship)-[:AT_INSTITUTION]->(:Institution)`, with `position` and `year` on `:Authorship`. That preserves exact historical provenance without duplicating `:Author` or `:Work` nodes."

</details>

---

## Practice Labs & Active Recall

### Guided Labs

> [!exercise] **Lab 1: Translating a Competency Question into Schema & Cypher**
> Competency Question: *"Which institutions produced the most `:Work` nodes in `:Topic {name: 'Graph Databases'}` since 2022?"*
> Write a Cypher query against the OpenAlex v1 schema (`Author`, `Work`, `Source`, `Topic`, `Institution`) using `:AUTHORED`, `:HAS_TOPIC`, and `:AFFILIATED_WITH` to return the top 5 institutions by distinct work count.
>
> **Expected Output:**
> ```text
> institution_name: 'ETH Zurich' | work_count: 14
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
MATCH (t:Topic {name: 'Graph Databases'})<-[:HAS_TOPIC]-(w:Work)
WHERE w.publication_year >= 2022
MATCH (w)<-[:AUTHORED]-(a:Author)-[:AFFILIATED_WITH]->(i:Institution)
RETURN i.display_name AS institution_name, count(DISTINCT w) AS work_count
ORDER BY work_count DESC
LIMIT 5;
```

**Why it works:** Starting from the selective `:Topic` node narrows the candidate `:Work` set immediately, filtering `publication_year >= 2022` before expanding to authors and institutions. Using `count(DISTINCT w)` prevents double-counting a paper when multiple co-authors share the same institution.

</details>

> [!exercise] **Lab 2: Schema Validation Check in Python**
> Write a Python snippet using `driver.execute_query` that verifies every `:Work` node has a `publication_year` integer and is connected to at least one `:Topic` via `:HAS_TOPIC`, returning the count of non-conforming works.
>
> **Expected Output:**
> ```text
> invalid_works: 0
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```python
records, _, _ = driver.execute_query(
    """
    MATCH (w:Work)
    WHERE w.publication_year IS NULL OR NOT EXISTS { (w)-[:HAS_TOPIC]->(:Topic) }
    RETURN count(w) AS invalid_works
    """,
    database_="neo4j",
)
print(f"invalid_works: {records[0]['invalid_works']}")
```

**Why it works:** Schema-on-write is enforced by constraints plus periodic data-quality assertions. `EXISTS { (w)-[:HAS_TOPIC]->(:Topic) }` short-circuits on the first matching edge without materializing all topics for each work.

</details>

### Spot the Bug Challenge

A developer modeled paper topics as a string array property on `:Work` and tried to answer *"Find co-occurring topics across papers"* with this Cypher:

```cypher
CREATE (:Work {
  openalex_id: 'W_901',
  title: 'Schema Anti-Pattern',
  topics: ['Graph Databases', 'Distributed Systems']
});

MATCH (w1:Work), (w2:Work)
WHERE w1 <> w2 AND any(t IN w1.topics WHERE t IN w2.topics)
RETURN w1.openalex_id, w2.openalex_id;
```

What breaks in this schema and query?

<details>
<summary>Show Bug Diagnosis & Fix</summary>

1. **String list instead of `:Topic` nodes:** Storing `topics` as a list property forces an $O(N^2)$ Cartesian product `(w1:Work), (w2:Work)` with list-intersection scans because Neo4j cannot traverse from a string inside an array to other papers.
2. **Fix:** Promote `:Topic` to a first-class node with `:HAS_TOPIC` edges so Neo4j traverses the bipartite `(w1)-[:HAS_TOPIC]->(t)<-[:HAS_TOPIC]-(w2)` pattern using index-free adjacency.

```cypher
MATCH (w1:Work)-[:HAS_TOPIC]->(t:Topic)<-[:HAS_TOPIC]-(w2:Work)
WHERE w1.openalex_id < w2.openalex_id
RETURN w1.openalex_id, w2.openalex_id, collect(t.name) AS shared_topics;
```

</details>

### What Breaks at 10x Scale? & Execution Trace

At **100k works**, the Cartesian `MATCH (w1:Work), (w2:Work)` produces $10^{10}$ pairs (~10B DB hits, timing out). At **1M works**, it is $10^{12}$ pairs. With `:Topic` promoted to a node:
- `NodeIndexSeek` on `:Work(openalex_id)` for a single paper costs **~2 DB hits**.
- `Expand(All)` over `[:HAS_TOPIC]` (~3 topics/paper) costs **~4 DB hits**.
- `Expand(All)` over `<-[:HAS_TOPIC]-` (~500 papers/topic) costs **~1,500 DB hits** total—independent of total graph size.

```mermaid
flowchart LR
    A["NodeIndexSeek :Work(openalex_id) (~2 db hits)"] --> B["Expand(All) -[:HAS_TOPIC]-> (~4 db hits)"]
    B --> C["Expand(All) &lt;-[:HAS_TOPIC]- (~1,500 db hits)"]
    C --> D["Filter w1 &lt;&gt; w2 &amp; Collect"]
```

### When to Use vs. When NOT to Use

| Modeling Choice | When to Use | When NOT to Use (Anti-Pattern) |
|---|---|---|
| **Promote concept to `:Node`** | Shared across entities, has its own properties, or serves as a traversal hub (`:Topic`, `:Source`) | Wrapping every scalar flag (e.g., `:IsOpenAccess` boolean) into its own node |
| **Keep attribute as property** | Leaf scalar value queried for filtering/display (`publication_year`, `cited_by_count`) | Storing foreign keys (`source_id`) or comma-separated IDs instead of relationships |
| **Directed single-verb edge (`:CITES`)** | Clear semantic direction from source to target | Creating duplicate reverse edges (`:CITED_BY`) that double write work and risk drift |

### Explain Out Loud in 60s (Active Recall)

1. **Why do we start property graph schema design from Competency Questions rather than existing SQL tables?**
<details>
<summary>Show Model Answer</summary>

SQL tables are normalized around storage redundancy and foreign keys, which often hide multi-hop traversal patterns. Competency Questions capture the exact questions and latency-critical paths the application must answer, ensuring hubs like `:Topic` and `:Source` become traversable nodes rather than unindexed string properties.

</details>

2. **Why should you never store a foreign key like `source_id` on `:Work` in Neo4j?**
<details>
<summary>Show Model Answer</summary>

A foreign key property forces Neo4j to perform an index lookup (or scan) for every join hop, losing index-free adjacency. Replacing `source_id` with a `(:Work)-[:PUBLISHED_IN]->(:Source)` relationship lets Neo4j follow direct physical pointers in $O(1)$ per hop.

</details>

3. **How does `w1.openalex_id < w2.openalex_id` help in co-topic or co-author queries?**
<details>
<summary>Show Model Answer</summary>

Undirected/symmetric patterns like `(w1)-[:HAS_TOPIC]->(t)<-[:HAS_TOPIC]-(w2)` match every pair twice—once as `(A, B)` and once as `(B, A)`. Enforcing a deterministic ordering predicate (`w1.openalex_id < w2.openalex_id`) eliminates self-matches and cuts duplicate symmetric pairs in half.

</details>

---

## Interview questions

> [!interview]
> **How do you decide whether an attribute should be a node property or its own labeled node?**  
> Promote an attribute to its own node when it is shared across many entities, participates in traversals or groupings (e.g., `Topic`, `Institution`), or forms a hierarchy (`BROADER_THAN`). Keep attributes that describe a single entity (`title`, `publication_year`, `doi`) as node properties.

> [!interview]
> **Why is storing both `(:Author)-[:AUTHORED]->(:Work)` and `(:Work)-[:AUTHORED_BY]->(:Author)` an anti-pattern in Neo4j?**  
> Neo4j stores doubly-linked pointers for every relationship, so traversing `<-[:AUTHORED]-` is just as fast as `-[:AUTHORED]->`. Duplicating inverse edges doubles write volume and risks out-of-sync ghost edges during partial updates.

> [!interview]
> **What breaks when you model a domain with generic relationships like `[:RELATED_TO]`?**  
> Generic edge types force Neo4j to traverse and inspect every incident relationship on a node instead of skipping directly to the relevant relationship type chain, degrading both query readability and traversal selectivity.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Property Graph Schema Quiz](/practice/quizzes/kg-property-graph-schema/).

1. When should an attribute become its own Node instead of a Property?
   - A) Never
   - B) When it is shared across entities and traversed/grouped in queries
   - C) Whenever it is a boolean
   - D) Only when it is longer than 10 characters
2. Why shouldn't you store both `(:Author)-[:AUTHORED]->(:Work)` and `(:Work)-[:AUTHORED_BY]->(:Author)`?
   - A) Neo4j traverses relationships in both directions at equal speed; storing both doubles writes and risks drift
   - B) Cypher forbids two relationship types in one database
   - C) It breaks Python imports
   - D) Neo4j cannot traverse `<-`
3. What drives a clean property graph schema?
   - A) Alphabetical column sorting
   - B) Concrete Competency Questions
   - C) Copying SQL foreign keys verbatim
   - D) Maximum node count
4. In `(:Work)-[:HAS_TOPIC {score: 0.92}]->(:Topic)`, why is `score` on the relationship?
   - A) The relevance score belongs to that specific Work–Topic pairing
   - B) Neo4j doesn't allow floats on nodes
   - C) Topics can only have 1 property
   - D) Scores are global constants
5. Which property belongs on `:Work` rather than `:Author`?
   - A) `orcid`
   - B) `publication_year`
   - C) `author_name`
   - D) `affiliation_country`

<details>
<summary>Show Answer Key</summary>

1. **B** · 2. **A** · 3. **B** · 4. **A** · 5. **B**

</details>

---

> [!cheatsheet] Property Graph Schema Design — Master Cheat Sheet
> ### 1. 4-Step Modeling Method
> - **1. List Competency Questions:** Define the exact multi-hop questions the graph must answer.
> - **2. Extract Nouns:** Shared/traversable concepts → **Nodes**; entity-specific fields → **Properties**.
> - **3. Extract Verbs:** Active, specific domain verbs (`AUTHORED`, `CITES`) in **one** canonical direction.
> - **4. Verify:** Trace every CQ on the diagram before writing ingestion code.
>
> ### 2. Schema Anti-Patterns to Avoid
> - **String Arrays for Taxonomies:** Replace `topics: ["AI"]` with `(:Topic)-[:BROADER_THAN]->(:Topic)`.
> - **Inverse Edges:** Never store both `AUTHORED` and `AUTHORED_BY`.
> - **Generic Verbs:** Avoid `[:RELATED_TO]`; use specific relationship types.
>
> ### 3. Design Review Checklist
> - [ ] Every node label and relationship type traces back to at least one Competency Question
> - [ ] Each relationship is stored in one direction only
> - [ ] Schema contract (`SCHEMA_V1`) is validated in code before ingestion

---

## Guided Project Update
- **Added:** `src/m2_schema_check.py` defining and validating our v1 OpenAlex LPG schema (5 node labels, 6 relationship types).

---

## Summary
1. Design schemas around **Competency Questions**, not raw JSON dumps.
2. Promote shared, traversable concepts (`Institution`, `Topic`, `Source`) to **Nodes**.
3. Store **one** relationship direction and traverse both ways in Cypher.
4. Put pair-specific attributes (`position`, `score`) on **relationships** (and use intermediate `:Authorship` nodes for ternary context).
5. Keep an explicit, validated schema spec in source control.

---

## Glossary
- **Schema:** The structural contract of node labels, relationship types, properties, and constraints in a graph.
- **Competency Question (CQ):** A concrete domain question used to design and verify a graph schema or ontology.
- **Hyperedge / Reified Relationship Node:** An intermediate node (e.g., `:Authorship`) representing an n-ary relationship connecting 3+ entities (`Author`, `Work`, `Institution`).

---

## Next Lesson
In [Lesson 2.3: Neo4j Constraints, Indexes, and Identity Management](../03-neo4j-constraints-indexes-identity/README.md), you will lock down node identity with uniqueness constraints and speed up lookups with B-tree/range and full-text indexes.

---

## Further Reading
- [Neo4j Graph Data Modeling Best Practices](https://neo4j.com/docs/getting-started/current/data-modeling/) — Neo4j Official Documentation
- [OpenAlex Documentation](https://docs.openalex.org/) — OpenAlex
