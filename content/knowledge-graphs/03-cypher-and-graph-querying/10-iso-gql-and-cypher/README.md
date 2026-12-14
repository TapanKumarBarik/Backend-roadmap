# 3.10 · ISO GQL (`ISO/IEC 39075:2024`) and Its Relationship to Cypher

<!-- hero: hld -->
**Track 03: Cypher and Graph Querying · Lesson 10 of 11** · Prerequisites: [Lesson 3.1](../01-cypher-fundamentals-match-where-return/README.md), [Lesson 3.6](../06-subqueries-call-exists-count/README.md) · Estimated Reading Time: 18 minutes · Target Audience: Backend and graph architects evaluating property graph standards, Cypher 5/25 evolution, and SQL/PGQ.

> [!sixty]
> 1. **ISO GQL (`ISO/IEC 39075:2024`) is the first international standard for Property Graphs.** Published in April 2024, it gives Labeled Property Graphs an ISO peer to SQL (`ISO/IEC 9075`) and W3C SPARQL.
> 2. **ISO GQL is NOT GraphQL.** GraphQL is an application-layer API query language; **GQL** is a full database query language with pattern matching, quantified paths, and graph updates.
> 3. **Cypher directly shaped GQL and adopts its syntax.** Modern Neo4j Cypher (`5.23+`) supports GQL boolean label expressions (`:Work&!Retracted`, `:Work|Preprint`), quantified paths (`->{1,4}`), and `FINISH`.
> 4. **Quantified Path Patterns (QPP) go beyond single-edge `*1..4`.** GQL lets you repeat *multi-node subpatterns* like `((:Author)-[:AUTHORED]->(:Work)<-[:AUTHORED]-(:Author)){1,3}` and use `ANY SHORTEST` directly in `MATCH`.
> 5. **Know when SQL/PGQ suffices.** `SQL/PGQ` (part of `SQL:2023`) enables read-only `GRAPH_TABLE` pattern matching over relational tables without deploying a separate graph database.

For nearly 40 years, relational databases had **SQL** (an international ISO standard), and RDF graphs had **SPARQL** (a W3C standard)—but Labeled Property Graphs had no universal standard: Neo4j used Cypher, TinkerPop used Gremlin, and TigerGraph used GSQL.

In **April 2024**, ISO published **`ISO/IEC 39075:2024` — GQL (Graph Query Language)**, the first international standard query language for Property Graphs, heavily influenced by Cypher and SQL/PGQ. *(Maturity: **Emerging industry standard**, rapidly being adopted into Cypher 5/25 and peer graph engines.)*

---

## Roadmap

Understanding `ISO/IEC 39075:2024` helps you write future-proof Cypher and distinguish graph database standards from API or RDF tooling.

After this lesson you will be able to:
- Explain the structure and goals of the `ISO/IEC 39075:2024` GQL standard.
- Map classic Cypher syntax to standardized GQL pattern matching (`&`/`|` label expressions, `->{1,4}` quantified paths, `FINISH`).
- Distinguish **ISO GQL** (graph database query language) from **GraphQL** (application API query language).

> [!key]
> `ISO/IEC 39075:2024` (GQL) standardizes Property Graph querying around Cypher-style ASCII patterns, boolean label expressions (`&`, `|`, `!`), quantified path patterns (`->{1,4}`), and `FINISH`—complementing SQL/PGQ for tables and W3C SPARQL for RDF.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Vendor Lock-In Rewrite
An enterprise compliance team built 180 graph analytics queries in Gremlin on a cloud graph database. Two years later, when they migrated to a dedicated Neo4j cluster for better traversal performance and APOC support, **every single query had to be rewritten by hand** because there was no portable Property Graph query standard—unlike SQL migrations between PostgreSQL and DuckDB.

With **`ISO/IEC 39075:2024` (GQL)**, Property Graph vendors now converge on a shared ASCII-art pattern syntax `(a)-[e]->(b)`, standardized quantified path patterns (`->{1,4}`), and boolean label expressions (`:Work&OpenAccess`)—giving teams portable skills and future-proofed queries.

| Aspect | Old Way (Fragmented Vendor Dialects) | New Way (ISO GQL `ISO/IEC 39075:2024`) |
| :--- | :--- | :--- |
| **Cross-vendor portability** | Cypher vs. Gremlin vs. GSQL (zero shared syntax) | Standardized ISO pattern matching across GQL-compliant engines |
| **Label boolean logic** | Verbose `WHERE n:Work AND (n:Dataset OR n:Preprint)` | Concise inline `(n:Work&(Dataset\|Preprint))` |
| **Quantified path patterns** | Classic `[:CITES*1..4]` (relationship-only repetition) | `((:Work)-[:CITES]->(:Work)){1,4}` (multi-hop subpattern repetition!) |
| **Write-only termination** | Implicitly returning empty result | Explicit `FINISH` statement |

---

## Real-World Analogy & First-Principles Mental Model

Think of **`ISO/IEC 39075:2024` GQL** as **POSIX / ANSI SQL for Property Graphs**:
- Just as SQL standardized `SELECT ... FROM ... WHERE` across Oracle, PostgreSQL, and SQLite (even though each keeps vendor extensions), **GQL** standardizes `(a:Author)-[:AUTHORED]->(w:Work)`, `FILTER`, `LET`, and quantified path patterns across Property Graph databases.
- **SQL/PGQ** (part of SQL:2023) is GQL's sibling: it lets you run read-only `GRAPH_TABLE` pattern queries *inside* relational SQL databases, while **GQL** is the standalone, full read-write graph database language.

> [!model]
> Think of **`ISO/IEC 39075:2024` GQL** as **ANSI/ISO SQL for Property Graphs**: just as PostgreSQL, DuckDB, and Oracle share `SELECT ... FROM ... WHERE` while keeping vendor extensions, GQL gives Property Graph engines a shared core for `(a)-[e]->(b)` patterns, `FILTER`, and quantified paths.

> [!pitfall]
> **Confusing ISO GQL with GraphQL or mixing old/new quantifiers.** GraphQL is an HTTP API query language, not a graph database standard. Also avoid mixing legacy `[:CITES*1..3]` and GQL `[:CITES]->{1,3}` inside the same pattern, and check `CALL dbms.components()` before using `FINISH` on Neo4j versions older than `5.23`.

---

## Cypher vs. ISO GQL Mapping

| Concept | Classic Cypher | ISO GQL / Modern Cypher 5.23+ |
| :--- | :--- | :--- |
| **Graph Pattern** | `(a:Author)-[:AUTHORED]->(w:Work)` | `(a:Author)-[:AUTHORED]->(w:Work)` |
| **Label Boolean Expressions** | `(n:Work:OpenAccess)` | `(n:Work&OpenAccess)` / `(n:Work\|Dataset)` |
| **Bounded Quantified Path** | `[:CITES*1..4]` | `-[:CITES]->{1,4}` |
| **Filter** | `FILTER` / `WHERE` | `FILTER` & `WHERE` |
| **Finish without Return** | *(write-only)* | `FINISH` |

### Key GQL Capabilities Beyond Classic Cypher
- **Quantified Path Patterns (QPP):** Repeat *multi-node* subpatterns, e.g., `((:Author)-[:AUTHORED]->(:Work)<-[:AUTHORED]-(:Author)){1,3}`, not just single edges.
- **Selective Path Modes (`SHORTEST 1`, `ANY SHORTEST`):** Standardized shortest-path semantics directly inside `MATCH` without needing legacy `shortestPath(...)` function wrappers.
- **Typed Graph Schemas (Catalogs & Graphs):** GQL defines first-class `CREATE GRAPH` and graph-type catalog operations for multi-graph environments.

---

## Visual Diagram: Standards Landscape

```mermaid
flowchart LR
  SQL["SQL (ISO/IEC 9075)<br/>Tables & SQL/PGQ"] --- GQL["GQL (ISO/IEC 39075:2024)<br/>Property Graphs"]
  CYP["Neo4j Cypher<br/>(Major GQL Contributor)"] --> GQL
  W3C["SPARQL 1.1 / 1.2<br/>(W3C Standard)"] --- RDF["RDF Knowledge Graphs"]
```

*Caption: Property Graphs now have ISO/IEC 39075:2024 (GQL), paralleling SQL for tables and W3C SPARQL for RDF.*

---

## Step-by-Step Walkthrough: Modern GQL-Aligned Cypher in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.23+`

Create `src/m3_gql_syntax.py` to run modern GQL-aligned Cypher queries (label expressions `&` / `|`, quantified relationship syntax `->{1,3}`, and `FINISH` for write-only statements):

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

# 1. GQL-aligned label expression (& / |) and quantified path (->{1,3})
GQL_READ_QUERY = """
MATCH (w:Work&!Retracted)-[:CITES]->{1,3}(cited:Work|Preprint)
WHERE w.openalex_id = $oid
RETURN DISTINCT cited.title AS cited_title
LIMIT 10
"""

# 2. GQL FINISH keyword for write-only operations
GQL_WRITE_QUERY = """
MERGE (t:Topic {openalex_id: 'T_GQL_DEMO'})
ON CREATE SET t.name = 'ISO GQL Standard'
FINISH
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        _, write_summary, _ = driver.execute_query(GQL_WRITE_QUERY, database_="neo4j")
        print("FINISH write -> nodes_created:", write_summary.counters.nodes_created)

        records, _, _ = driver.execute_query(
            GQL_READ_QUERY, oid="W1", database_="neo4j"
        )
        print("GQL quantified path results:", [r["cited_title"] for r in records])

        driver.execute_query(
            "MATCH (t:Topic {openalex_id: 'T_GQL_DEMO'}) DELETE t FINISH",
            database_="neo4j",
        )


if __name__ == "__main__":
    main()
```

**Expected Output (example):**
```text
FINISH write -> nodes_created: 1
GQL quantified path results: ['Property Graph Standards', 'Cypher to GQL']
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Confusing ISO GQL with GraphQL** | Architects design REST/GraphQL schemas thinking they are adopting ISO GQL | **GraphQL** is an API query language; **GQL** (`ISO/IEC 39075:2024`) is a graph DB query language |
| **Mixing `[:CITES*1..3]` and `->{1,3}` in one pattern** | Syntax error in Neo4j 5.23+ if old and new quantifiers are mixed carelessly | Pick one style consistently per query (prefer `->{1,3}` on Neo4j 5.23+/25) |
| **Assuming 100% GQL parity on older Neo4j** | `FINISH` or `CALL (x) { ... }` fails on Neo4j 5.15 | Check server version (`CALL dbms.components()`) before using 5.23+ GQL features |
| **Ignoring `SQL/PGQ` when data stays in SQL** | Deploying a separate graph DB when read-only SQL/PGQ suffices | Evaluate SQL/PGQ for lightweight read-only pattern matching over existing tables |

---

## Practice Exercises

### Easy: GQL vs. GraphQL
Explain in one sentence why `ISO/IEC 39075:2024` GQL is completely different from GraphQL.

<details>
<summary>Show Solution</summary>

GraphQL is an application-layer API query language; ISO GQL is a full database query language for property graphs (with pattern matching, quantified paths, and graph updates).

</details>

### Medium: Translate Label Expressions
Rewrite `(n:Work:OpenAccess)` using GQL label-expression syntax (`&` / `|`).

<details>
<summary>Show Solution</summary>

`(n:Work&OpenAccess)` matches nodes with both labels; `(n:Work|Dataset)` matches either label.

</details>

### Hard: Quantified Path Pattern
Translate `MATCH (a:Work)-[:CITES*1..3]->(b:Work)` into GQL quantified path syntax.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (a:Work)-[:CITES]->{1,3}(b:Work)
RETURN a.title, b.title
```

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "How do **ISO GQL (`ISO/IEC 39075:2024`)**, **Cypher**, **SQL/PGQ**, and **SPARQL** relate to one another in a modern data architecture?"

<details>
<summary>Show Solution</summary>

"They cover two distinct graph models and two standardization bodies. **SPARQL** (W3C) is the query language for **RDF triple/quad Knowledge Graphs** with URIs and formal OWL/SHACL semantics. **ISO GQL** (`ISO/IEC 39075:2024`) is the international ISO standard for **Labeled Property Graphs (LPGs)**—heavily shaped by Neo4j's **Cypher**, which is actively adopting GQL syntax like `&`/`|` label expressions, `->{1,4}` quantified paths, and `FINISH`. Meanwhile, **SQL/PGQ** (part of SQL:2023) brings read-only GQL-style pattern matching directly onto relational tables inside SQL engines."

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Rewrite Legacy Label & Path Filters Using GQL Syntax (Neo4j 5.23+)**
>
> **Input Query (Classic Cypher):**
> ```cypher
> MATCH (w:Work)-[:CITES*1..3]->(target:Work)
> WHERE NOT target:Retracted AND (target:OpenAccess OR target:Preprint)
>   AND w.openalex_id = 'W1'
> RETURN DISTINCT target.title;
> ```
>
> **Task:** Rewrite this query using ISO GQL inline boolean label expressions (`&`, `|`, `!`) and GQL quantified relationship syntax (`->{1,3}`).
>
> **Expected Output:**
> ```text
> Identical distinct `target.title` rows with a single inline pattern expression.
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> MATCH (w:Work {openalex_id: 'W1'})-[:CITES]->{1,3}(target:Work&!Retracted&(OpenAccess|Preprint))
> RETURN DISTINCT target.title;
> ```
>
> **Why it works:** GQL label expressions (`&` for AND, `|` for OR, `!` for NOT) evaluate label predicates inline during traversal rather than in a separate post-filter step, and `-[:CITES]->{1,3}` is the standardized ISO GQL bounded quantifier replacing legacy `*1..3`.
>
> </details>

> [!exercise]
> **Lab 2: Multi-Node Quantified Path Pattern (QPP) for Co-Authorship Hops**
>
> **Input Graph:**
> ```cypher
> CREATE (a1:Author {name: 'Ada'})-[:AUTHORED]->(w1:Work {title: 'P1'})<-[:AUTHORED]-(a2:Author {name: 'Grace'})
> CREATE (a2)-[:AUTHORED]->(w2:Work {title: 'P2'})<-[:AUTHORED]-(a3:Author {name: 'Alan'});
> ```
>
> **Task:** Write a GQL Quantified Path Pattern (`((...)){1,2}`) that finds all co-author collaborators 1 to 2 paper-hops away from `'Ada'` without returning `'Ada'` herself.
>
> **Expected Output:**
> ```text
> collaborator: 'Grace', 'Alan'
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> MATCH (start:Author {name: 'Ada'})
>       ((:Author)-[:AUTHORED]->(:Work)<-[:AUTHORED]-(:Author)){1,2}
>       (collab:Author)
> WHERE collab <> start
> RETURN DISTINCT collab.name AS collaborator;
> ```
>
> **Why it works:** Unlike classic `[:AUTHORED*1..4]` (which cannot enforce the alternating `Author -> Work <- Author` direction), a GQL Quantified Path Pattern repeats an entire multi-node subpattern 1 to 2 times, guaranteeing every hop passes through a shared `:Work`.
>
> </details>

---

### Spot the Bug Challenge

Find the two compatibility and syntax bugs in this Neo4j 5.23+ query:

```cypher
MATCH (w:Work {openalex_id: 'W1'})-[:CITES*1..2]->{1,2}(c:Work)
SET c.flagged = true
RETURN FINISH;
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Mixed Quantifier Syntax (`*1..2` + `->{1,2}`):** Combining legacy Cypher `*1..2` and GQL `->{1,2}` on the same relationship pattern is a syntax error.
2. **Invalid `RETURN FINISH`:** `FINISH` is a standalone terminating clause replacing `RETURN` for write-only queries—you never write `RETURN FINISH`.

**Fixed Query:**
```cypher
MATCH (w:Work {openalex_id: 'W1'})-[:CITES]->{1,2}(c:Work)
SET c.flagged = true
FINISH;
```

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (e.g., **10M `:Work` nodes** with an average out-degree of 25 citations), an unbounded or overly deep Quantified Path Pattern `((:Work)-[:CITES]->(:Work)){1,6}` fans out exponentially ($25^6 \approx 2.4 \times 10^8$ candidate paths) unless constrained by `ANY SHORTEST` or tight hop bounds.

```mermaid
flowchart LR
  S["Start: (w:Work {openalex_id: 'W1'})"] -->|"Hop 1: 25 Works"| H1["25 paths"]
  H1 -->|"Hop 2: x25"| H2["625 paths"]
  H2 -->|"Hop 4 (Unselective)"| H4["~390,000 paths (Memory Spike)"]
  S -->|"GQL ANY SHORTEST"| SH["Pruned BFS: <1,000 paths, fast exit"]
```

- **1x (1M works, `{1,2}`):** ~625 paths evaluated, <5 ms.
- **10x (10M works, `{1,6}` without `ANY SHORTEST`):** Hundreds of millions of paths; switching to `MATCH ANY SHORTEST (w)-[:CITES]->{1,6}(target)` or bounding `{1,3}` keeps traversal bounded.

---

### When to Use vs. When NOT to Use

| Scenario | Use ISO GQL / Modern Cypher 5.23+? | Better Alternative / Anti-Pattern Warning |
| :--- | :--- | :--- |
| **Multi-node repeating patterns (`Author -> Work <- Author`)** | **Yes** (Quantified Path Patterns) | Classic `[:REL*1..4]` cannot enforce alternating node/edge types |
| **Write-only Cypher scripts with no result table** | **Yes** (`FINISH`) | Don't write `RETURN count(*)` just to satisfy old syntax |
| **Read-only pattern matching over existing Postgres/SQL tables** | **No** (Evaluate `SQL/PGQ`) | Anti-pattern: standing up a separate graph DB when `GRAPH_TABLE` suffices |
| **Frontend HTTP/JSON API schema for React clients** | **No** (Use **GraphQL**) | Never confuse **ISO GQL** (DB query language) with **GraphQL** (API layer) |

---

### Explain Out Loud in 60s (Active Recall)

1. **How is ISO GQL (`ISO/IEC 39075:2024`) different from GraphQL and SPARQL?**
   <details>
   <summary>Model Answer</summary>
   ISO GQL (`ISO/IEC 39075:2024`) is the international database query language standard for Labeled Property Graphs, shaped heavily by Cypher. GraphQL is an application-level HTTP API query language for fetching JSON trees, and SPARQL is the W3C query language for RDF triple/quad graphs.
   </details>

2. **What can a GQL Quantified Path Pattern (QPP) express that classic `[:CITES*1..4]` cannot?**
   <details>
   <summary>Model Answer</summary>
   Classic `*1..4` only repeats a single relationship type. A GQL QPP can repeat an entire multi-node, multi-edge subpattern with inline label expressions and `WHERE` filters—such as `((:Author)-[:AUTHORED]->(:Work)<-[:AUTHORED]-(:Author)){1,3}`—and combine with `ANY SHORTEST`.
   </details>

3. **When should an architect choose `SQL/PGQ` instead of deploying a dedicated GQL/Cypher database?**
   <details>
   <summary>Model Answer</summary>
   When the source of truth already lives in a relational database and the workload only needs read-only `GRAPH_TABLE` pattern matching (part of `SQL:2023`), `SQL/PGQ` avoids ETL duplication and operational overhead. Deploy a dedicated GQL/Neo4j engine when you need deep recursive traversals, graph-native writes, or APOC/GDS algorithms.
   </details>

---

## Interview questions

> [!interview]
> **How do ISO GQL (`ISO/IEC 39075:2024`), Cypher, SQL/PGQ, and SPARQL fit together in a modern data stack?**  
> **SPARQL** (W3C) queries **RDF triple/quad** graphs with IRIs and formal OWL/SHACL semantics. **ISO GQL** is the ISO standard for **Labeled Property Graphs**, heavily shaped by **Cypher** (which now adopts GQL label expressions `&`/`|`, `->{1,4}` quantified paths, and `FINISH`). **SQL/PGQ** (`SQL:2023`) adds read-only `GRAPH_TABLE` pattern matching on top of relational tables.

> [!interview]
> **What can GQL Quantified Path Patterns (QPPs) express that classic Cypher `[:REL*1..4]` cannot?**  
> Classic `[:REL*1..4]` only repeats a single relationship type. GQL QPPs can repeat an entire **multi-node subpattern** with inline predicates—such as `((:Author)-[:AUTHORED]->(:Work)<-[:AUTHORED]-(:Author)){1,3}`—and pair with `ANY SHORTEST` directly inside `MATCH`.

> [!interview]
> **A stakeholder asks whether adopting GraphQL makes your backend "GQL-compliant." How do you respond?**  
> No—**GraphQL** is an application-level API query language for fetching JSON trees over HTTP, whereas **ISO GQL** (`ISO/IEC 39075:2024`) is a database query language for Property Graphs with pattern matching, graph updates, and typed graph catalogs.

---

## Quiz

Test your understanding with these 4 quick questions, or take the full [16-question ISO GQL & Cypher Quiz](/practice/quizzes/kg-iso-gql-and-cypher/).

1. When was `ISO/IEC 39075` (GQL) officially published?
   - A) April 2024
   - B) 1998
   - C) 2012
   - D) Not yet published
2. Is GQL the same thing as GraphQL?
   - A) No — GQL is an ISO property-graph database query language; GraphQL is an API query language
   - B) Yes, identical
   - C) GraphQL is for SQL only
   - D) GQL is only for CSS
3. Which syntax expresses 1-to-4 hops in GQL quantified path patterns?
   - A) `->{1,4}`
   - B) `->[1:4]`
   - C) `->(1..4)`
   - D) `->?`
4. What does the GQL `FINISH` keyword indicate?
   - A) A query that performs side effects (writes) without returning a result table
   - B) Shutting down the Neo4j server
   - C) Committing a Python virtual environment
   - D) Exporting RDF Turtle

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A**

</details>

---

> [!cheatsheet] ISO GQL & Modern Cypher — Master Cheat Sheet
> ### 1. Standards Map
> - **ISO GQL (`ISO/IEC 39075:2024`):** Standalone read/write Property Graph database standard (April 2024).
> - **SQL/PGQ (`SQL:2023`):** Read-only `GRAPH_TABLE` pattern matching inside relational SQL engines.
> - **W3C SPARQL:** Standard query language for RDF triple/quad Knowledge Graphs.
> - **GraphQL:** Application API query language (unrelated to ISO GQL).
>
> ### 2. Classic Cypher → GQL Syntax
> - **Label Logic:** `(n:Work:OpenAccess)` → `(n:Work&OpenAccess)` / `(n:Work|Preprint)` / `(n:Work&!Retracted)`.
> - **Quantified Paths:** `[:CITES*1..4]` → `-[:CITES]->{1,4}` or multi-node `((a)-[r]->(b)){1,4}`.
> - **Write Termination:** Explicit `FINISH` at the end of write-only statements.
>
> ### 3. Adoption Checklist
> - [ ] Check server version (`CALL dbms.components()`) before using `FINISH` or `->{1,4}`
> - [ ] Keep one quantifier style consistently per query (prefer `->{1,4}` on Neo4j 5.23+/25)
> - [ ] Evaluate `SQL/PGQ` before standing up a separate graph DB for read-only relational pattern queries
> - [ ] Never conflate ISO GQL with GraphQL in architecture docs

---

## Guided Project Update
- **Added:** Awareness of GQL (`ISO/IEC 39075:2024`) label expressions (`&`, `|`), quantified paths (`->{1,4}`), and `FINISH` alongside classic Cypher.

---

## Summary
1. **`ISO/IEC 39075:2024` (GQL)** is the international standard query language for Property Graphs.
2. Neo4j Cypher heavily shaped GQL and adopts GQL features (`&`/`|` label expressions, `->{1,4}` quantified paths, `FINISH`).
3. Do not confuse **ISO GQL** with **GraphQL** or **W3C SPARQL**.

---

## Glossary
- **GQL (`ISO/IEC 39075:2024`):** The international ISO standard query language for Labeled Property Graphs, published in April 2024.
- **SQL/PGQ:** The Property Graph Queries extension to SQL:2023 enabling read-only graph pattern matching over relational tables.

---

## Next Lesson
In [Lesson 3.11: Module 3 Review & Cypher Querying Quiz](../11-module-3-review-and-quiz/README.md), you will consolidate all of Module 3 before entering the **RDF & Semantic Web** half of the course in **Module 4**!

---

## Further Reading
- [Neo4j Cypher Manual & GQL Alignment](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
