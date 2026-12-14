# 3.6 · Subqueries (`CALL { ... }`) and Composable Cypher Pipelines

<!-- hero: hld -->
**Track 03: Cypher & Graph Querying · Lesson 6 of 11** · Prerequisites: [Lesson 3.3: Aggregations & `WITH`](../03-aggregations-grouping-and-with/README.md) · Estimated Reading Time: 23 minutes · Target Audience: Graph engineers implementing top-N-per-group queries, post-`UNION` sorting, and zero-fanout inline predicates.

> [!sixty]
> 1. **Use correlated `CALL { WITH t ... }` for top-N-per-group.** Unlike global `ORDER BY ... LIMIT 3`, a `CALL` subquery runs independently once per outer row, solving per-topic leaderboards in one round-trip.
> 2. **Use `EXISTS { ... }` and `COUNT { ... }` to avoid row multiplication.** Both evaluate graph patterns inline inside `WHERE` or `RETURN` without expanding the outer row stream.
> 3. **Never re-return an imported variable from `CALL { WITH t ... }`.** Variables imported via `WITH` remain in outer scope; returning them again raises `Variable already declared`.
> 4. **Mind zero-row inner `CALL` drops.** Like an inner join, if an inner `CALL` returns 0 rows, the outer row is dropped—use `OPTIONAL CALL { ... }` (5.24+) or `OPTIONAL MATCH` inside `CALL` to preserve it.
> 5. **Wrap `UNION` inside `CALL { ... }` to sort or limit the combined output.** Top-level `UNION` cannot be followed by `ORDER BY` or `LIMIT`, whereas `CALL { ... UNION ... }` can.

Suppose you want to fetch the **top 3 most-cited papers *per* Topic** in one query. A plain `ORDER BY ... LIMIT 3` gives you 3 papers *globally*, not 3 *per topic*!

Cypher's **`CALL (topic) { ... }`** (or Neo4j 5 `CALL { WITH topic ... }`) subquery runs an isolated pipeline **once per outer row**, making top-N-per-group, isolated `UNION` branches, and safe post-subquery projections effortless.

---

## Roadmap

Composable subqueries eliminate N+1 application loops and row-multiplication bugs by scoping `LIMIT`, `UNION`, and neighborhood checks inside Neo4j.

After this lesson you will be able to:
- Isolate per-row aggregations, `LIMIT`, and `UNION` branches using `CALL { ... }` subqueries.
- Apply `EXISTS { ... }` and `COUNT { ... }` predicates without multiplying outer rows.
- Handle zero-row inner `CALL` behavior using `OPTIONAL CALL` or `OPTIONAL MATCH`.

> [!key]
> Use correlated `CALL { ... }` subqueries for per-row `LIMIT` or post-`UNION` sorting, and prefer inline `EXISTS { ... }` / `COUNT { ... }` over `OPTIONAL MATCH` when you only need booleans or counts.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The N+1 Topic Leaderboard & Row-Multiplication Bug
A research portal needed a homepage widget showing the **top 3 papers for each of 50 Topics**. The original backend ran 1 query to fetch 50 topics, then fired **50 separate Python queries** (`N+1` round-trips) with `LIMIT 3`—adding 900 ms of network latency. A developer tried to combine them into a single Cypher query using `collect(w)[0..3]` after sorting, but sorting 200,000 works globally in memory before grouping blew the heap budget.

Replacing the `N+1` loop with a single **correlated `CALL { WITH t ... LIMIT 3 }` subquery** pushed per-topic sorting and slicing into Neo4j's execution engine, cutting latency from 900 ms to **28 ms**.

| Aspect | Old Way (`N+1` Queries / Global `collect()[0..3]`) | New Way (`CALL { ... }` + `EXISTS` / `COUNT`) |
| :--- | :--- | :--- |
| **Top-N per group** | 50 separate Bolt round-trips or sorting all works in memory | `CALL { WITH t ... ORDER BY cites DESC LIMIT 3 }` in 1 query |
| **Counting neighbors** | `OPTIONAL MATCH (w)<-[:CITES]-(c)` multiplies rows before `RETURN` | Inline `COUNT { (w)<-[:CITES]-(:Work) }` returns an integer with 0 row fan-out |
| **Existence checks** | `OPTIONAL MATCH` + `WHERE x IS NOT NULL` | Inline `WHERE EXISTS { (w)-[:CITES]->(w2) WHERE w2.is_oa = true }` |
| **Post-`UNION` sorting** | Impossible in classic top-level `UNION` | Wrap `UNION` inside `CALL { ... }` and sort/limit afterward |

---

## Real-World Analogy & First-Principles Mental Model

Think of a correlated **`CALL { ... }` subquery** like a **function call inside a Python `for` loop**:
```python
for topic in topics:          # Outer MATCH (t:Topic)
    top_3 = get_top_3(topic)  # CALL { WITH t ... LIMIT 3 }
```
Each `topic` enters the `CALL` block **one row at a time**, runs its own `MATCH`, `ORDER BY`, and `LIMIT 3` in complete isolation from other topics, and emits its 3 rows back to the outer stream.

Meanwhile, **`EXISTS { ... }`** and **`COUNT { ... }`** are like **boolean/integer helper expressions**: they inspect the graph neighborhood of the current node *without* expanding the outer row stream.

> [!model]
> Think of a correlated `CALL { WITH t ... }` subquery as a **per-row function call** inside a loop, while `EXISTS { ... }` and `COUNT { ... }` are **read-only probes** that return a boolean or integer without multiplying rows.

> [!pitfall]
> **Re-returning an imported variable inside `CALL { WITH t ... RETURN t, title }`.** Because `t` is already in the outer scope, returning `t` again triggers `Variable 't' already declared`. Only `RETURN` newly computed columns from the subquery.

---

## Core Concepts

### 1. Correlated `CALL { ... }` Subqueries
- Each outer row enters the `CALL` block, runs its own `MATCH`/`ORDER BY`/`LIMIT`, and returns results back to the outer query without affecting sibling outer rows.
- In Neo4j 5.23+/GQL, `CALL (t) { ... }` imports `t` directly; in earlier 5.x, start the block with `WITH t`.
- **Important:** If an inner `CALL { ... }` returns **0 rows**, the outer row is dropped (just like an inner join). Use `OPTIONAL CALL { ... }` (Neo4j 5.24+) or `OPTIONAL MATCH` if you need to keep outer rows with zero matches.

### 2. `EXISTS { ... }` and `COUNT { ... }` Subquery Expressions
- **`EXISTS { (w)-[:CITES]->(:Work) }`:** Returns `true`/`false` cleanly without multiplying rows or distorting outer `count()`s.
- **`COUNT { (w)<-[:CITES]-(:Work) }`:** Counts matching patterns inline inside `RETURN` or `WHERE` without needing a separate `OPTIONAL MATCH` + `WITH`!

---

## Visual Diagram: Correlated `CALL { ... }` Per-Row Scope

```mermaid
flowchart TD
  OUT["Outer Rows: Topic t1, t2, t3"] -->|"1 row at a time"| SUB["CALL { WITH t ...<br/>ORDER BY local_cites DESC LIMIT 3 }"]
  SUB --> RES["Top 3 Works PER Topic"]
```

*Caption: Unlike global `LIMIT 3`, a correlated `CALL { ... }` subquery applies `ORDER BY` and `LIMIT 3` independently for each outer `Topic` row.*

---

## Step-by-Step Walkthrough: Top 3 Papers per Topic + Inline `COUNT { ... }` in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_subqueries.py` to fetch the top 3 works per topic using `CALL { ... }` and inline `COUNT { ... }`, plus a second query showing `EXISTS { ... }` filtering:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

TOP_PER_TOPIC_QUERY = """
MATCH (t:Topic)
WHERE t.level = 3
CALL {
  WITH t
  MATCH (w:Work)-[:HAS_TOPIC]->(t)
  RETURN w.title AS title,
         COUNT { (w)<-[:CITES]-(:Work) } AS local_cites
  ORDER BY local_cites DESC, w.openalex_id ASC
  LIMIT 3
}
RETURN t.name AS topic, title, local_cites
ORDER BY topic ASC, local_cites DESC
"""

OA_CITING_QUERY = """
MATCH (w:Work)
WHERE EXISTS {
  (w)-[:CITES]->(cited:Work)
  WHERE cited.is_oa = true
}
RETURN w.title AS title,
       COUNT { (w)-[:CITES]->(:Work) } AS total_refs
LIMIT 5
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        records, _, _ = driver.execute_query(TOP_PER_TOPIC_QUERY, database_="neo4j")
        print("--- Top 3 Works per Topic ---")
        for rec in records:
            print(rec.data())

        oa_recs, _, _ = driver.execute_query(OA_CITING_QUERY, database_="neo4j")
        print("--- Works Citing >=1 OA Paper ---")
        for rec in oa_recs:
            print(rec.data())


if __name__ == "__main__":
    main()
```

**Expected Output (example):**
```text
--- Top 3 Works per Topic ---
{'topic': 'Knowledge Graphs', 'title': 'SHACL Validation at Scale', 'local_cites': 18}
{'topic': 'Knowledge Graphs', 'title': 'Property Graph Modeling', 'local_cites': 11}
--- Works Citing >=1 OA Paper ---
{'title': 'GraphRAG Survey 2025', 'total_refs': 42}
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Re-returning imported variable `t`** | `Variable 't' already declared` error inside `CALL { WITH t ... RETURN t, title }` | Only `RETURN` *new* columns from `CALL`; `t` is already in outer scope |
| **Expecting `CALL` to keep 0-row topics** | Topics with 0 papers silently disappear from results | Use `OPTIONAL CALL { ... }` (5.24+) or `OPTIONAL MATCH` inside `CALL` + `RETURN` |
| **Using `OPTIONAL MATCH` just to count edges** | Multiplies outer rows and distorts sibling `sum()`/`count()` calls | Use inline `COUNT { (w)<-[:CITES]-(:Work) }` |
| **Top-level `UNION` without `CALL`** | Cannot `ORDER BY` or `LIMIT` across the combined `UNION` output | Wrap the `UNION` inside `CALL { ... }` and apply `ORDER BY`/`LIMIT` outside |

---

## Practice Exercises

### Easy: Filter with `EXISTS`
Find all `Work` nodes that cite at least one open-access work (`w2.is_oa = true`).

<details>
<summary>Show Solution</summary>

```cypher
MATCH (w:Work)
WHERE EXISTS { (w)-[:CITES]->(w2:Work) WHERE w2.is_oa = true }
RETURN w.title
```

</details>

---

> [!cheatsheet] Subqueries (`CALL`, `EXISTS`, `COUNT`) — Master Cheat Sheet
> ### 1. Subquery Tools
> - **Per-Row Pipeline:** `CALL { WITH t ... ORDER BY ... LIMIT 3 }` for top-N-per-group.
> - **Boolean Probe:** `WHERE EXISTS { (w)-[:CITES]->(w2) WHERE w2.is_oa = true }`.
> - **Integer Probe:** `COUNT { (w)<-[:CITES]-(:Work) } AS cites` (zero row multiplication).
>
> ### 2. Scoping & `UNION` Rules
> - **No Duplicate Returns:** Never `RETURN` an imported variable (`t`) from `CALL { WITH t ... }`.
> - **Post-`UNION` Sorting:** Wrap `UNION` inside `CALL { ... }` to apply outer `ORDER BY`/`LIMIT`.
> - **Zero-Row Preservation:** Use `OPTIONAL CALL { ... }` or `OPTIONAL MATCH` inside `CALL`.
>
> ### 3. Subquery Checklist
> - [ ] Imported variables are not re-returned from `CALL { ... }`
> - [ ] `EXISTS` / `COUNT` expressions replace `OPTIONAL MATCH` when only existence or count is needed
> - [ ] `UNION` branches inside `CALL` return identical column names and types

### Medium: `COUNT { ... }` in `ORDER BY`
Order authors by `COUNT { (a)-[:HAS_AUTHORSHIP]->(:Authorship) }` descending.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (a:Author)
RETURN a.name, COUNT { (a)-[:HAS_AUTHORSHIP]->(:Authorship) } AS papers
ORDER BY papers DESC LIMIT 10
```

</details>

---

> [!cheatsheet] Subqueries (`CALL`, `EXISTS`, `COUNT`) — Master Cheat Sheet
> ### 1. Subquery Tools
> - **Per-Row Pipeline:** `CALL { WITH t ... ORDER BY ... LIMIT 3 }` for top-N-per-group.
> - **Boolean Probe:** `WHERE EXISTS { (w)-[:CITES]->(w2) WHERE w2.is_oa = true }`.
> - **Integer Probe:** `COUNT { (w)<-[:CITES]-(:Work) } AS cites` (zero row multiplication).
>
> ### 2. Scoping & `UNION` Rules
> - **No Duplicate Returns:** Never `RETURN` an imported variable (`t`) from `CALL { WITH t ... }`.
> - **Post-`UNION` Sorting:** Wrap `UNION` inside `CALL { ... }` to apply outer `ORDER BY`/`LIMIT`.
> - **Zero-Row Preservation:** Use `OPTIONAL CALL { ... }` or `OPTIONAL MATCH` inside `CALL`.
>
> ### 3. Subquery Checklist
> - [ ] Imported variables are not re-returned from `CALL { ... }`
> - [ ] `EXISTS` / `COUNT` expressions replace `OPTIONAL MATCH` when only existence or count is needed
> - [ ] `UNION` branches inside `CALL` return identical column names and types

### Hard: `CALL { ... }` with `UNION`
Combine direct citations and co-authored works for a researcher inside one `CALL { ... }` block using `UNION`.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (a:Author {openalex_id: $aid})
CALL {
  WITH a
  MATCH (a)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w:Work)
  RETURN w.title AS title, 'authored' AS relation
  UNION
  WITH a
  MATCH (a)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(:Work)-[:CITES]->(w:Work)
  RETURN w.title AS title, 'cited' AS relation
}
RETURN title, relation
```

</details>

---

> [!cheatsheet] Subqueries (`CALL`, `EXISTS`, `COUNT`) — Master Cheat Sheet
> ### 1. Subquery Tools
> - **Per-Row Pipeline:** `CALL { WITH t ... ORDER BY ... LIMIT 3 }` for top-N-per-group.
> - **Boolean Probe:** `WHERE EXISTS { (w)-[:CITES]->(w2) WHERE w2.is_oa = true }`.
> - **Integer Probe:** `COUNT { (w)<-[:CITES]-(:Work) } AS cites` (zero row multiplication).
>
> ### 2. Scoping & `UNION` Rules
> - **No Duplicate Returns:** Never `RETURN` an imported variable (`t`) from `CALL { WITH t ... }`.
> - **Post-`UNION` Sorting:** Wrap `UNION` inside `CALL { ... }` to apply outer `ORDER BY`/`LIMIT`.
> - **Zero-Row Preservation:** Use `OPTIONAL CALL { ... }` or `OPTIONAL MATCH` inside `CALL`.
>
> ### 3. Subquery Checklist
> - [ ] Imported variables are not re-returned from `CALL { ... }`
> - [ ] `EXISTS` / `COUNT` expressions replace `OPTIONAL MATCH` when only existence or count is needed
> - [ ] `UNION` branches inside `CALL` return identical column names and types

### Architecture: 2-Minute Interview Answer
*Prompt:* "When should you use `COUNT { ... }` vs. `OPTIONAL MATCH` + `count()`, and how does `CALL { ... }` solve top-N-per-group?"

<details>
<summary>Show Solution</summary>

"I use **`COUNT { (w)<-[:CITES]-(:Work) }`** whenever I only need the *integer count* of a pattern without binding the neighbor nodes. Unlike `OPTIONAL MATCH`, `COUNT { ... }` never multiplies the outer row stream, so it can't inflate sibling aggregations. For **top-N-per-group** (e.g., top 3 papers per topic), a global `ORDER BY ... LIMIT 3` only returns 3 rows total; wrapping `ORDER BY ... LIMIT 3` inside a correlated **`CALL { WITH t ... }`** subquery executes the sort and slice independently for each outer `t` row in one database round-trip."

</details>

---

> [!cheatsheet] Subqueries (`CALL`, `EXISTS`, `COUNT`) — Master Cheat Sheet
> ### 1. Subquery Tools
> - **Per-Row Pipeline:** `CALL { WITH t ... ORDER BY ... LIMIT 3 }` for top-N-per-group.
> - **Boolean Probe:** `WHERE EXISTS { (w)-[:CITES]->(w2) WHERE w2.is_oa = true }`.
> - **Integer Probe:** `COUNT { (w)<-[:CITES]-(:Work) } AS cites` (zero row multiplication).
>
> ### 2. Scoping & `UNION` Rules
> - **No Duplicate Returns:** Never `RETURN` an imported variable (`t`) from `CALL { WITH t ... }`.
> - **Post-`UNION` Sorting:** Wrap `UNION` inside `CALL { ... }` to apply outer `ORDER BY`/`LIMIT`.
> - **Zero-Row Preservation:** Use `OPTIONAL CALL { ... }` or `OPTIONAL MATCH` inside `CALL`.
>
> ### 3. Subquery Checklist
> - [ ] Imported variables are not re-returned from `CALL { ... }`
> - [ ] `EXISTS` / `COUNT` expressions replace `OPTIONAL MATCH` when only existence or count is needed
> - [ ] `UNION` branches inside `CALL` return identical column names and types

---

## Interview questions

> [!interview]
> **How do you implement a "top 3 papers per topic" query in a single Cypher round-trip?**  
> Match the `Topic` nodes in the outer query, then run a correlated `CALL { WITH t MATCH (w:Work)-[:HAS_TOPIC]->(t) RETURN w.title ORDER BY w.cited_by_count DESC LIMIT 3 }` subquery so `ORDER BY` and `LIMIT 3` execute independently for each topic.

> [!interview]
> **When should you prefer `COUNT { ... }` over `OPTIONAL MATCH` + `count()`?**  
> Use `COUNT { (w)<-[:CITES]-(:Work) }` whenever you only need the integer count of a pattern and don't need to bind the neighbor nodes. Unlike `OPTIONAL MATCH`, `COUNT { ... }` does not multiply outer rows or distort sibling aggregations.

> [!interview]
> **What happens when a correlated `CALL { ... }` subquery produces 0 rows for an outer row, and how do you preserve that outer row?**  
> A standard `CALL { ... }` drops outer rows that yield 0 inner rows (like an inner join). To keep them, use `OPTIONAL CALL { ... }` (Neo4j 5.24+) or use `OPTIONAL MATCH` inside the `CALL` block.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Subqueries (`CALL`, `EXISTS`, `COUNT`) Quiz](/practice/quizzes/kg-subqueries-call-exists/).

1. What problem does `CALL { WITH t ... LIMIT 3 }` solve?
   - A) Top-N results **per group** (`t`)
   - B) Global `LIMIT 3`
   - C) Creating indexes
   - D) Exporting Turtle
2. Why is `EXISTS { ... }` preferred over `OPTIONAL MATCH` for existence checks?
   - A) It returns a boolean without multiplying rows
   - B) It deletes edges
   - C) It skips constraints
   - D) It runs only in Python
3. What does `COUNT { (w)<-[:CITES]-(:Work) }` return?
   - A) Integer count of incoming `:CITES` edges on `w`
   - B) A list of nodes
   - C) Boolean
   - D) `null`
4. Can `CALL { ... }` wrap a `UNION` query so you can sort/limit the combined result afterward?
   - A) Yes! Outer `ORDER BY` and `LIMIT` apply to the unified subquery output
   - B) No
   - C) Only in SQL
   - D) Only in Protégé
5. What happens if a `CALL` subquery returns 0 rows for an outer row?
   - A) That outer row is dropped (use `OPTIONAL CALL` in newer Neo4j 5.24+ or `OPTIONAL MATCH` if you want to keep it)
   - B) Neo4j crashes
   - C) It returns `1`
   - D) It deletes the node

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

> [!cheatsheet] Subqueries (`CALL`, `EXISTS`, `COUNT`) — Master Cheat Sheet
> ### 1. Subquery Tools
> - **Per-Row Pipeline:** `CALL { WITH t ... ORDER BY ... LIMIT 3 }` for top-N-per-group.
> - **Boolean Probe:** `WHERE EXISTS { (w)-[:CITES]->(w2) WHERE w2.is_oa = true }`.
> - **Integer Probe:** `COUNT { (w)<-[:CITES]-(:Work) } AS cites` (zero row multiplication).
>
> ### 2. Scoping & `UNION` Rules
> - **No Duplicate Returns:** Never `RETURN` an imported variable (`t`) from `CALL { WITH t ... }`.
> - **Post-`UNION` Sorting:** Wrap `UNION` inside `CALL { ... }` to apply outer `ORDER BY`/`LIMIT`.
> - **Zero-Row Preservation:** Use `OPTIONAL CALL { ... }` or `OPTIONAL MATCH` inside `CALL`.
>
> ### 3. Subquery Checklist
> - [ ] Imported variables are not re-returned from `CALL { ... }`
> - [ ] `EXISTS` / `COUNT` expressions replace `OPTIONAL MATCH` when only existence or count is needed
> - [ ] `UNION` branches inside `CALL` return identical column names and types

---

## Guided Project Update
- **Added:** Top-N-per-Topic and inline `COUNT { ... }` query patterns.

---

## Summary
1. `CALL { ... }` isolates per-row subqueries (top-N-per-group, `UNION` post-processing).
2. `EXISTS { ... }` and `COUNT { ... }` evaluate patterns inline without multiplying outer rows.
3. Never re-return an imported variable from `CALL { WITH t ... }`.

---

## Glossary
- **Correlated Subquery (`CALL { ... }`):** A nested Cypher block executed once per row from the outer query.
- **Subquery Expression (`EXISTS` / `COUNT`):** An inline expression evaluating a graph pattern to a boolean or integer count.

---

## Next Lesson
In [Lesson 3.7: Bulk Ingestion: `LOAD CSV`, `UNWIND` Batching, and `neo4j-admin import`](../07-bulk-ingestion-load-csv-unwind-admin-import/README.md), you will load the entire `data/openalex_slice.jsonl` dataset idempotently into Neo4j!

---

## Further Reading
- [Neo4j Cypher Manual: Subqueries](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
