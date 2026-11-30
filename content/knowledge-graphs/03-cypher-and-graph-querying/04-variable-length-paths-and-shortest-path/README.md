---
title: "3.4 Variable-Length Paths, shortestPath, and Cycle Avoidance"
seo_title: "Cypher Variable-Length Paths & shortestPath (Lesson 3.4)"
description: "Traverse bounded multi-hop paths (*1..4), find shortest citation paths, and prevent exponential blowup in Neo4j Cypher."
slug: "variable-length-paths-and-shortest-path"
primary_keyword: "cypher variable length paths"
secondary_keywords:
  - "neo4j shortestpath"
  - "cypher cycle avoidance"
  - "multi-hop graph traversal"
difficulty: "Intermediate"
reading_time: "30 min"
prerequisites:
  - "3.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
---

# 3.4 · Variable-Length Paths, `shortestPath`, and Cycle Avoidance

Suppose you want to know: *"Which broad Domain does this granular paper topic belong to, even if the taxonomy is 3 or 4 levels deep?"* or *"How many citation hops separate Paper A from Paper B?"* Writing four nested `MATCH` patterns breaks as soon as a hierarchy has five levels.

Cypher's **variable-length path syntax** (`-[:BROADER_THAN*1..5]->`) traverses arbitrary hop ranges cleanly—and Neo4j automatically prevents infinite edge cycles by ensuring **no relationship is traversed twice in the same path**.

---

## Learning Objectives

- Traverse bounded multi-hop paths (`*1..4`) for citation and taxonomy chains.
- Prevent exponential blowup using relationship uniqueness and path limits.

---

## Prerequisites

- [Lesson 3.1: Cypher Fundamentals](../01-cypher-fundamentals-match-where-return/README.md).

---

## Core Concepts

### 1. Bounded Variable-Length Paths (`*min..max`)
- `[:CITES*1..3]` matches paths of 1, 2, or 3 `:CITES` hops.
- `[:BROADER_THAN*0..4]` includes `0` hops (the starting node itself!).
- **Golden Safety Rule:** **Never** write unbounded `[*]` on a dense production graph—always set a reasonable upper bound (`*1..4`) and `LIMIT`.

### 2. Relationship Uniqueness vs. Exponential Blowup
- By default, Cypher enforces **relationship isomorphism** (each relationship appears at most once per path), preventing infinite loops—but in dense graphs, nodes can still be revisited via *different* edges, causing combinatorial blowup.
- Use **`shortestPath((a)-[:CITES*..6]->(b))`** (or modern Cypher `SHORTEST 1`) when you only need a shortest connection!

---

## Visual Diagram: Bounded Variable-Length Traversal

```mermaid
flowchart LR
  W["Work"] -->|":HAS_TOPIC"| T0["Topic (0 hops)"]
  T0 -->|":BROADER_THAN (1 hop)"| T1["Subfield"]
  T1 -->|":BROADER_THAN (2 hops)"| T2["Field"]
  T2 -->|":BROADER_THAN (3 hops)"| T3["Domain"]
```

*Caption: `[:BROADER_THAN*0..4]` walks cleanly from a leaf Topic up through Subfield, Field, and Domain without needing separate `MATCH` clauses per depth.*

---

## Hands-On Walkthrough: Taxonomy Rollup & Citation Shortest Path in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_paths.py`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

ROLLUP_QUERY = """
MATCH path = (w:Work)-[:HAS_TOPIC]->(t:Topic)-[:BROADER_THAN*0..4]->(ancestor:Topic)
RETURN w.title AS work, t.name AS leaf_topic, [n IN nodes(path)[1..] | n.name] AS hierarchy
LIMIT 10
"""

SHORTEST_QUERY = """
MATCH p = shortestPath((w1:Work {openalex_id: $from_id})-[:CITES*1..6]->(w2:Work {openalex_id: $to_id}))
RETURN length(p) AS hops, [n IN nodes(p) | n.title] AS chain
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        records, _, _ = driver.execute_query(ROLLUP_QUERY, database_="neo4j")
        for rec in records:
            print(rec.data())


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Running `MATCH (a)-[*]-(b)` without bounds or `LIMIT`.
   - **What you will observe:** Query hangs or hits transaction memory limits.
   - **Fix:** Always bound depth (`*1..4`) and specify relationship type(s) (`[:CITES*1..4]`).
2. **Mistake:** Using `shortestPath` without specifying a max length (`*..6`).
   - **Fix:** Bound `shortestPath` to avoid scanning the entire connected component when no path exists.

---

## Practice Exercises

### Easy: Direct + 2-Hop Citations
Match all works within 1 to 2 outgoing `:CITES` hops of a given work `W1`, returning `DISTINCT` titles.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (:Work {openalex_id: 'W1'})-[:CITES*1..2]->(cited:Work)
RETURN DISTINCT cited.title
```

</details>

### Medium: All Ancestor Topics
Return all ancestor topics (`level`, `name`) for a leaf topic using `[:BROADER_THAN*1..5]`.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (:Topic {openalex_id: $tid})-[:BROADER_THAN*1..5]->(anc:Topic)
RETURN anc.level, anc.name ORDER BY anc.level
```

</details>

### Challenging: Co-Authorship Degrees of Separation
Find the shortest co-authorship path (max 4 paper hops) between two researchers via `:HAS_AUTHORSHIP` / `:FOR_WORK`.

<details>
<summary>Show Solution</summary>

```cypher
MATCH p = shortestPath(
  (a1:Author {openalex_id: $a1})-[:HAS_AUTHORSHIP|FOR_WORK*..8]-(a2:Author {openalex_id: $a2})
)
RETURN length(p) / 2 AS coauthor_hops
```

</details>

---

## Quiz

1. What does `[:CITES*1..3]` match?
   - A) Exactly 3 hops
   - B) Paths of 1, 2, or 3 `:CITES` relationships
   - C) 0 hops only
   - D) Unlimited hops
2. Why is unbounded `[*]` dangerous on large graphs?
   - A) Combinatorial path explosion can exhaust memory and time out
   - B) Cypher forbids `*`
   - C) It deletes nodes
   - D) It ignores indexes
3. What does `0` in `[*0..3]` include?
   - A) The starting node itself (0-hop path)
   - B) Null nodes
   - C) Deleted edges
   - D) Inverse edges
4. What does `shortestPath(...)` return?
   - A) One shortest path connecting the two endpoints within the hop bound
   - B) Every path in the graph
   - C) Only 0-hop paths
   - D) Node degree
5. What cycle protection does Cypher apply by default within a single `MATCH`?
   - A) Relationship uniqueness (no edge is traversed twice in the same path)
   - B) Disables all cycles in the DB
   - C) Drops all labels
   - D) Converts graph to tree

<details>
<summary>Show Answer Key</summary>

1. **B** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** Bounded taxonomy rollup (`[:BROADER_THAN*0..4]`) and citation `shortestPath` queries.

---

## Summary
1. Use bounded `[:TYPE*min..max]` for multi-hop paths—never unbounded `[*]`.
2. Use `0` lower bound (`*0..4`) to include the starting node.
3. Use `shortestPath(...)` with an upper bound for reachability/separation queries.

---

## Glossary
- **Variable-Length Path:** A Cypher pattern matching a range of relationship hops (`*min..max`).
- **Relationship Isomorphism:** Cypher's rule preventing the same relationship instance from being traversed more than once in a single path.

---

## Next Lesson
In [Lesson 3.5: `MERGE` Semantics, `ON CREATE` / `ON MATCH`, and Idempotent Writes](../05-merge-semantics-and-idempotent-writes/README.md), you will learn how to make ingestion scripts safe to re-run without duplicating data.

---

## Further Reading
- [Neo4j Cypher Manual: Patterns & Shortest Path](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `3.4 — Variable-Length Paths & shortestPath` — Covered bounded path syntax, `shortestPath`, and cycle/blowup protection.
- **New Glossary Entries:** `Variable-Length Path`, `Relationship Isomorphism`.
- **Project Schema & State:** No schema changes.
- **Technical Decisions:** Always bound variable-length paths (`*1..4` / `*..6`).
- **Verification Items:** None.
