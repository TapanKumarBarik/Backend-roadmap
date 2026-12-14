# 3.4 · Variable-Length Paths, `shortestPath`, and Cycle Avoidance

<!-- hero: hld -->
**Track 03: Cypher & Graph Querying · Lesson 4 of 11** · Prerequisites: [Lesson 3.1: Cypher Fundamentals](../01-cypher-fundamentals-match-where-return/README.md) · Estimated Reading Time: 22 minutes · Target Audience: Graph developers traversing multi-hop hierarchies, citation chains, and shortest paths safely.

> [!sixty]
> 1. **Never run unbounded `[*]` on production graphs.** Unbounded variable-length traversals across dense citation or social hubs trigger combinatorial path blowup and transaction OOMs.
> 2. **Always bind relationship type, direction, and hop cap.** Write `[:CITES*1..3]` or `[:BROADER_THAN*0..4]` to keep the search frontier bounded.
> 3. **Use `*0..N` when the starting node itself qualifies.** A 0-hop lower bound includes the leaf `Topic` itself during taxonomy rollups.
> 4. **Relationship isomorphism prevents edge loops, not node revisits.** Cypher never traverses the exact same edge twice in one path, but dense triangles can still explode path counts without an upper bound.
> 5. **Use `shortestPath()` for reachability and distance.** `shortestPath((a)-[:CITES*1..6]->(b))` stops at the first shortest hit instead of enumerating all paths and sorting.

Suppose you want to know: *"Which broad Domain does this granular paper topic belong to, even if the taxonomy is 3 or 4 levels deep?"* or *"How many citation hops separate Paper A from Paper B?"* Writing four nested `MATCH` patterns breaks as soon as a hierarchy has five levels.

Cypher's **variable-length path syntax** (`-[:BROADER_THAN*1..5]->`) traverses arbitrary hop ranges cleanly—and Neo4j automatically prevents infinite edge cycles by ensuring **no relationship is traversed twice in the same path**.

---

## Roadmap

Multi-hop traversals unlock hierarchies and citation chains, provided you bound depth, direction, and path enumeration.

After this lesson you will be able to:
- Traverse bounded multi-hop paths (`*1..4`, `*0..4`) for citation and taxonomy chains.
- Prevent combinatorial path explosion using hop bounds, directionality, and `shortestPath()`.
- Explain relationship isomorphism vs. node revisitation in cyclic graphs.

> [!key]
> Always bound variable-length paths with a specific type, direction, and max hop count (`[:TYPE*1..4]`), and use `shortestPath()` for distance or reachability queries.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Unbounded `[*]` Outage
A junior engineer shipped a "Related Papers" endpoint using `MATCH (w1:Work {openalex_id: $id})-[*]->(w2:Work) RETURN w2 LIMIT 20`. On a small 50-node test graph, it returned in 8 milliseconds. In production—where a single seminal AI paper has 12,000 incoming citations and 40 outgoing citations—Neo4j attempted to enumerate paths across millions of dense citation triangles before hitting `LIMIT 20`. Transaction memory spiked to 14 GB and triggered an OOM restart.

Replacing `[*]` with **bounded, typed, directed paths** (`[:CITES*1..3]`) and **`shortestPath((w1)-[:CITES*..6]->(w2))`** dropped p99 latency to **19 milliseconds** with flat memory usage.

| Aspect | Old Way (Unbounded `[*]` / Hardcoded Hops) | New Way (Bounded `[:TYPE*min..max]` / `shortestPath`) |
| :--- | :--- | :--- |
| **Taxonomy depth** | Hardcoding 4 separate `OPTIONAL MATCH` clauses | `[:BROADER_THAN*0..5]` handles any depth up to 5 cleanly |
| **Safety on dense graphs** | `[*]` causes exponential path blowup & OOM | Bounded `*1..3` + relationship type + direction caps search space |
| **Reachability / Distance** | Enumerating all paths then sorting by `length(p)` | `shortestPath((a)-[:CITES*..6]->(b))` stops at first shortest hit |
| **Cycle handling** | Manual visited-set tracking in Python | Built-in **relationship isomorphism** prevents edge loops automatically |

---

## Real-World Analogy & First-Principles Mental Model

Think of variable-length paths like **exploring a subway network**:
- **Bounded Traversal (`*1..4`)** is saying: *"Show me every station I can reach in 1 to 4 stops."* Adding a hop cap (`4`) and a line filter (`:CITES`) keeps you from wandering across the entire continent.
- **0-Hop Bound (`*0..4`)** includes the **station you are already standing in** (super useful when a paper is already tagged at a top-level `Topic`!).
- **Relationship Isomorphism** means you can never ride the exact same track segment twice in one trip—preventing infinite loops—though in a dense grid you *could* still visit the same station via different tracks, which is why **upper bounds** and **`shortestPath`** are essential.

> [!model]
> Think of `[:TYPE*1..4]` as a **metro trip with a 4-stop ticket**: you can't ride the same track segment twice in one trip (relationship isomorphism), and the 4-stop cap guarantees you never wander across the whole network.

> [!pitfall]
> **Sorting all paths to find the shortest (`ORDER BY length(p) LIMIT 1`).** Enumerating every 1–5 hop path first and sorting afterward can blow up memory on dense hubs; use `shortestPath((a)-[:CITES*1..6]->(b))` so Neo4j stops as soon as it finds a shortest path.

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
flowchart TD
  W["Work"] -->|":HAS_TOPIC"| T0["Topic (0 hops)"]
  T0 -->|":BROADER_THAN (1 hop)"| T1["Subfield"]
  T1 -->|":BROADER_THAN (2 hops)"| T2["Field"]
  T2 -->|":BROADER_THAN (3 hops)"| T3["Domain"]
```

*Caption: `[:BROADER_THAN*0..4]` walks cleanly from a leaf Topic up through Subfield, Field, and Domain without needing separate `MATCH` clauses per depth.*

---

## Step-by-Step Walkthrough: Taxonomy Rollup & Citation Shortest Path in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_paths.py` to run both a bounded taxonomy rollup (`*0..4`) and a bounded `shortestPath` citation chain lookup:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

ROLLUP_QUERY = """
MATCH path = (w:Work)-[:HAS_TOPIC]->(t:Topic)-[:BROADER_THAN*0..4]->(ancestor:Topic)
RETURN w.title AS work,
       t.name AS leaf_topic,
       ancestor.name AS ancestor_topic,
       length(path) - 1 AS taxonomy_hops,
       [n IN nodes(path)[1..] | n.name] AS hierarchy
LIMIT 10
"""

SHORTEST_QUERY = """
MATCH p = shortestPath(
  (w1:Work {openalex_id: $from_id})-[:CITES*1..6]->(w2:Work {openalex_id: $to_id})
)
RETURN length(p) AS hops, [n IN nodes(p) | n.title] AS chain
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        records, _, _ = driver.execute_query(ROLLUP_QUERY, database_="neo4j")
        print("--- Taxonomy Rollups ---")
        for rec in records:
            print(rec.data())

        sp_records, _, _ = driver.execute_query(
            SHORTEST_QUERY, from_id="W1", to_id="W2", database_="neo4j"
        )
        print("--- Shortest Citation Path ---")
        for rec in sp_records:
            print(rec.data())


if __name__ == "__main__":
    main()
```

**Expected Output (example):**
```text
--- Taxonomy Rollups ---
{'work': 'GraphRAG in Production', 'leaf_topic': 'Knowledge Graphs', 'ancestor_topic': 'Computer Science', 'taxonomy_hops': 2, 'hierarchy': ['Knowledge Graphs', 'Artificial Intelligence', 'Computer Science']}
--- Shortest Citation Path ---
{'hops': 2, 'chain': ['Paper A', 'Bridge Paper', 'Paper B']}
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Unbounded `MATCH (a)-[*]-(b)`** | Query hangs or triggers transaction memory OOM on dense hubs | Always specify relationship type, direction, and max hops (`[:CITES*1..4]`) |
| **Unbounded `shortestPath((a)-[*]-(b))`** | Scans entire connected component when no path exists between `a` and `b` | Cap `shortestPath` depth (`*..6`) |
| **Forgetting `DISTINCT` on endpoints** | Same `cited:Work` returned 15 times via 15 different 2-hop paths | Use `RETURN DISTINCT cited.title` when you only care about reachable nodes |
| **Sorting all paths to find shortest** | `MATCH p=(a)-[:CITES*1..5]->(b) RETURN p ORDER BY length(p) LIMIT 1` enumerates all paths first | Use `shortestPath(...)` (BFS from both ends) instead |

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

---

> [!cheatsheet] Variable-Length Paths & `shortestPath` — Master Cheat Sheet
> ### 1. Path Syntax
> - **`[:TYPE*1..3]`:** 1 to 3 hops of `:TYPE`.
> - **`[:TYPE*0..4]`:** 0 to 4 hops (includes the starting node itself).
> - **`shortestPath((a)-[:TYPE*1..6]->(b))`:** Bounded shortest connection.
>
> ### 2. Safety & Cycle Rules
> - **Relationship Isomorphism:** Same edge never traversed twice in one path.
> - **Cap Everything:** Always specify relationship type, direction (`->`), and max depth.
> - **Deduplicate Endpoints:** Use `RETURN DISTINCT` when multiple paths reach the same node.
>
> ### 3. Traversal Checklist
> - [ ] No unbounded `[*]` or `[*..]` exists in production queries
> - [ ] `shortestPath()` includes a hop ceiling (`*1..6`)
> - [ ] `DISTINCT` is applied when only unique reachable nodes are needed

### Medium: All Ancestor Topics
Return all ancestor topics (`level`, `name`) for a leaf topic using `[:BROADER_THAN*1..5]`.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (:Topic {openalex_id: $tid})-[:BROADER_THAN*1..5]->(anc:Topic)
RETURN anc.level, anc.name ORDER BY anc.level
```

</details>

---

> [!cheatsheet] Variable-Length Paths & `shortestPath` — Master Cheat Sheet
> ### 1. Path Syntax
> - **`[:TYPE*1..3]`:** 1 to 3 hops of `:TYPE`.
> - **`[:TYPE*0..4]`:** 0 to 4 hops (includes the starting node itself).
> - **`shortestPath((a)-[:TYPE*1..6]->(b))`:** Bounded shortest connection.
>
> ### 2. Safety & Cycle Rules
> - **Relationship Isomorphism:** Same edge never traversed twice in one path.
> - **Cap Everything:** Always specify relationship type, direction (`->`), and max depth.
> - **Deduplicate Endpoints:** Use `RETURN DISTINCT` when multiple paths reach the same node.
>
> ### 3. Traversal Checklist
> - [ ] No unbounded `[*]` or `[*..]` exists in production queries
> - [ ] `shortestPath()` includes a hop ceiling (`*1..6`)
> - [ ] `DISTINCT` is applied when only unique reachable nodes are needed

### Hard: Co-Authorship Degrees of Separation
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

> [!cheatsheet] Variable-Length Paths & `shortestPath` — Master Cheat Sheet
> ### 1. Path Syntax
> - **`[:TYPE*1..3]`:** 1 to 3 hops of `:TYPE`.
> - **`[:TYPE*0..4]`:** 0 to 4 hops (includes the starting node itself).
> - **`shortestPath((a)-[:TYPE*1..6]->(b))`:** Bounded shortest connection.
>
> ### 2. Safety & Cycle Rules
> - **Relationship Isomorphism:** Same edge never traversed twice in one path.
> - **Cap Everything:** Always specify relationship type, direction (`->`), and max depth.
> - **Deduplicate Endpoints:** Use `RETURN DISTINCT` when multiple paths reach the same node.
>
> ### 3. Traversal Checklist
> - [ ] No unbounded `[*]` or `[*..]` exists in production queries
> - [ ] `shortestPath()` includes a hop ceiling (`*1..6`)
> - [ ] `DISTINCT` is applied when only unique reachable nodes are needed

### Architecture: 2-Minute Interview Answer
*Prompt:* "If Neo4j already prevents infinite loops via relationship isomorphism, why can `MATCH (a)-[:CITES*1..6]-(b)` still blow up memory in a production graph?"

<details>
<summary>Show Solution</summary>

"Relationship isomorphism only guarantees that the *same edge* isn't traversed twice in a single path—it does **not** prevent visiting the same *node* via different edges, and it still enumerates **every** valid simple-edge path! In a dense citation graph with hub papers (degree $d \approx 1,000$), an undirected 6-hop traversal has a branching factor up to $1000^6$ combinations. That's why we always (1) specify edge **direction** (`->`), (2) cap depth tightly (`*1..3`), (3) use **`shortestPath`** when we only need reachability/distance, and (4) use `DISTINCT` or `EXISTS { ... }` when we don't need every intermediate path."

</details>

---

> [!cheatsheet] Variable-Length Paths & `shortestPath` — Master Cheat Sheet
> ### 1. Path Syntax
> - **`[:TYPE*1..3]`:** 1 to 3 hops of `:TYPE`.
> - **`[:TYPE*0..4]`:** 0 to 4 hops (includes the starting node itself).
> - **`shortestPath((a)-[:TYPE*1..6]->(b))`:** Bounded shortest connection.
>
> ### 2. Safety & Cycle Rules
> - **Relationship Isomorphism:** Same edge never traversed twice in one path.
> - **Cap Everything:** Always specify relationship type, direction (`->`), and max depth.
> - **Deduplicate Endpoints:** Use `RETURN DISTINCT` when multiple paths reach the same node.
>
> ### 3. Traversal Checklist
> - [ ] No unbounded `[*]` or `[*..]` exists in production queries
> - [ ] `shortestPath()` includes a hop ceiling (`*1..6`)
> - [ ] `DISTINCT` is applied when only unique reachable nodes are needed

---

## Practice Labs & Active Recall

### Guided Labs

> [!exercise] **Lab 1: Bounded Variable-Length Taxonomy Rollup**
> Starting from `:Topic {name: 'Graph Neural Networks'}`, traverse up `:SUBTOPIC_OF*1..4` to find all ancestor `:Topic` nodes along with their hop distance (`length(p)`), returning each unique ancestor once.
>
> **Expected Output:**
> ```text
> ancestor: 'Machine Learning' | hops: 1
> ancestor: 'Computer Science' | hops: 2
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
MATCH p = (:Topic {name: 'Graph Neural Networks'})-[:SUBTOPIC_OF*1..4]->(ancestor:Topic)
RETURN ancestor.name AS ancestor, min(length(p)) AS hops
ORDER BY hops ASC, ancestor ASC;
```

**Why it works:** Bounding the traversal with `*1..4` prevents runaway scans on deep or cyclic graphs, and `min(length(p))` collapses multiple paths to the same ancestor into its shortest hop count.

</details>

> [!exercise] **Lab 2: Bounded `shortestPath()` Between Two Works**
> Find the shortest directed citation path (up to 6 hops) from `:Work {openalex_id: 'W_NEW'}` to `:Work {openalex_id: 'W_FOUNDATION'}` via `:CITES*1..6`, returning the path length and ordered list of `openalex_id`s along the path.
>
> **Expected Output:**
> ```text
> hops: 3 | path_ids: ['W_NEW', 'W_MID_1', 'W_MID_2', 'W_FOUNDATION']
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
MATCH (src:Work {openalex_id: 'W_NEW'}),
      (dst:Work {openalex_id: 'W_FOUNDATION'})
MATCH p = shortestPath((src)-[:CITES*1..6]->(dst))
RETURN length(p) AS hops,
       [n IN nodes(p) | n.openalex_id] AS path_ids;
```

**Why it works:** `shortestPath()` uses bidirectional BFS between `src` and `dst`, stopping as soon as the two search frontiers meet. Capping at `*1..6` protects latency when two papers are disconnected or far apart.

</details>

### Spot the Bug Challenge

A developer wrote this query to find all papers reachable within 3 citation hops of a seed paper:

```cypher
MATCH (seed:Work {openalex_id: 'W_SEED'})-[:CITES*]-(other:Work)
RETURN other.openalex_id, other.title;
```

Identify **two** critical performance/correctness bugs in this pattern.

<details>
<summary>Show Bug Diagnosis & Fix</summary>

1. **Unbounded `*` without a max hop:** `[:CITES*]` has no upper bound, allowing the traversal to explore the entire connected component of the citation graph until OOM or timeout.
2. **Undirected `-[...]-` and missing `DISTINCT`:** Traversing both incoming and outgoing `:CITES` edges explodes the branching factor exponentially, and without `DISTINCT`, the same `other` paper is returned once per distinct path.

```cypher
MATCH (seed:Work {openalex_id: 'W_SEED'})-[:CITES*1..3]->(other:Work)
RETURN DISTINCT other.openalex_id, other.title;
```

</details>

### What Breaks at 10x Scale? & Execution Trace

With an average out-degree of **25 citations/paper**, an unbounded or undirected `[:CITES*1..5]` traversal explores $25^5 \approx \mathbf{9.7\text{ million}}$ paths (~20M+ DB hits) from a single seed!
- **Bounded directed `[:CITES*1..3]`** visits at most $25^3 \approx 15,625$ paths (~30k DB hits).
- **`shortestPath((src)-[:CITES*1..6]->(dst))`** uses bidirectional BFS, meeting at depth 3 from both sides: $2 \times 25^3 \approx \mathbf{31,250}$ edges instead of $25^6 \approx \mathbf{244\text{ million}}$!

```mermaid
flowchart LR
    A["NodeUniqueIndexSeek src &amp; dst (~4 db hits)"] --> B["ShortestPath Bidirectional BFS (*1..6)"]
    B --> C["Projection length(p), nodes(p) ids"]
```

### When to Use vs. When NOT to Use

| Path Pattern | When to Use | When NOT to Use (Anti-Pattern) |
|---|---|---|
| **`-[:REL*1..k]->` (bounded)** | Shallow reachability, DAG rollups, 1–4 hop neighborhoods | Unbounded `*` or `*1..10` on dense graphs (exponential blowup) |
| **`shortestPath((a)-[:R*1..6]->(b))`** | Minimum-hop connection between two known endpoints | Running `allShortestPaths()` across millions of pairs without a hop cap |
| **`RETURN DISTINCT target`** | Unique reachable nodes regardless of path count | Returning raw `p` paths when you only need endpoint IDs (wastes memory tracking every path) |

### Explain Out Loud in 60s (Active Recall)

1. **Why is an unbounded `[*]` relationship pattern almost never safe in production?**
<details>
<summary>Show Model Answer</summary>

In a connected graph with branching factor $b$ and depth $d$, path count grows as $O(b^d)$. Without an upper bound like `*1..4`, a single query can traverse the entire connected component, exhausting memory and timing out the database.

</details>

2. **How does `shortestPath()` avoid exploring $b^6$ paths on a 6-hop query?**
<details>
<summary>Show Model Answer</summary>

`shortestPath()` runs a bidirectional breadth-first search from both the source and destination simultaneously. Instead of expanding $b^d$ from one end, it expands $b^{d/2}$ from each end until the frontiers intersect, cutting work by orders of magnitude.

</details>

3. **Why does Neo4j's relationship-uniqueness rule still allow exponential path counts on bounded traversals?**
<details>
<summary>Show Model Answer</summary>

Cypher guarantees that no single *relationship* is traversed twice within the same path, which prevents infinite loops. However, in dense graphs there are still exponentially many *distinct* paths between nodes (especially with undirected edges), so you still need tight hop caps and `DISTINCT` when you only want unique nodes.

</details>

---

## Interview questions

> [!interview]
> **How does Cypher prevent infinite loops in cyclic graphs during a variable-length `MATCH`?**  
> By default, Cypher enforces **relationship isomorphism** within a single `MATCH`: no relationship instance can be traversed more than once in the same path.

> [!interview]
> **Why can `MATCH (a)-[:CITES*1..6]-(b)` still cause an OOM even with relationship isomorphism?**  
> Relationship isomorphism prevents reusing the same *edge*, not revisiting the same *node* via different edges, and it still enumerates every valid path. In a dense graph, branching factor $d^6$ explodes combinatorially unless you bound direction, depth, or use `shortestPath()`.

> [!interview]
> **When would you use `*0..4` instead of `*1..4`?**  
> Use `*0..4` when the starting node itself is a valid answer—for example, rolling up a `Work`'s `Topic` where the paper might already be tagged at the top-level ancestor `Topic` (0 hops away).

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Variable-Length Paths Quiz](/practice/quizzes/kg-variable-length-paths/).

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

> [!cheatsheet] Variable-Length Paths & `shortestPath` — Master Cheat Sheet
> ### 1. Path Syntax
> - **`[:TYPE*1..3]`:** 1 to 3 hops of `:TYPE`.
> - **`[:TYPE*0..4]`:** 0 to 4 hops (includes the starting node itself).
> - **`shortestPath((a)-[:TYPE*1..6]->(b))`:** Bounded shortest connection.
>
> ### 2. Safety & Cycle Rules
> - **Relationship Isomorphism:** Same edge never traversed twice in one path.
> - **Cap Everything:** Always specify relationship type, direction (`->`), and max depth.
> - **Deduplicate Endpoints:** Use `RETURN DISTINCT` when multiple paths reach the same node.
>
> ### 3. Traversal Checklist
> - [ ] No unbounded `[*]` or `[*..]` exists in production queries
> - [ ] `shortestPath()` includes a hop ceiling (`*1..6`)
> - [ ] `DISTINCT` is applied when only unique reachable nodes are needed

---

## Guided Project Update
- **Added:** Bounded taxonomy rollup (`[:BROADER_THAN*0..4]`) and citation `shortestPath` queries.

---

## Summary
1. Use bounded `[:TYPE*min..max]` for multi-hop paths—never unbounded `[*]`.
2. Use `0` lower bound (`*0..4`) to include the starting node.
3. Use `shortestPath(...)` with an upper bound for reachability/separation queries.
4. Remember: relationship isomorphism prevents infinite loops, not combinatorial path explosion.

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
