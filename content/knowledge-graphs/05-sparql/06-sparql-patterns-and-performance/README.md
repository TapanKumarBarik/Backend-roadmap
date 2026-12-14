# 5.6 · Practical SPARQL Patterns and Performance Considerations

<!-- hero: hld -->
**Track 05: SPARQL · Lesson 6 of 7** · Prerequisites: [Lesson 5.3: Property Paths](../03-sparql-property-paths/README.md) and [Lesson 5.4: Aggregations & Subqueries](../04-sparql-aggregation-grouping-subqueries/README.md)

> [!sixty]
> 1. **Put the most selective pattern first.** Start `WHERE` with a concrete IRI, `VALUES` table, or narrow literal so subsequent joins touch dozens of triples instead of millions.
> 2. **Use `VALUES ?w { ... }`, never `FILTER(STR(?w) IN (...))`.** Casting IRIs with `STR()` bypasses the triple store's B+Tree IRI dictionary index and forces a full linear scan.
> 3. **Eliminate Cartesian products.** Disconnected triple groups (`?a :p ?b . ?c :q ?d .`) multiply $N \times M$ rows—always connect patterns or isolate independent counts in subqueries.
> 4. **Defer `OPTIONAL` label joins until after `LIMIT`.** Push `ORDER BY` + `LIMIT` into an inner `SELECT` subquery so optional labels are fetched only for the top-$N$ winners.
> 5. **Anchor `*`/`+` paths and offload `REGEX`.** Never leave both ends of a transitive property path unbound, and use full-text indexes (`jena:text`) instead of raw `REGEX` over all literals.

Just like Cypher's `NodeByLabelScan` and `CartesianProduct` traps (Lesson 3.9), a poorly ordered SPARQL query can turn a 10 ms lookup into a 60-second timeout—especially when you start with an unselective pattern like `?s rdf:type schema:ScholarlyArticle` across millions of triples before filtering by one specific ID.

---

## Roadmap

After this lesson, you will be able to:
- Eliminate `OPTIONAL` + `FILTER` traps, `STR()` index-bypass casts, and Cartesian-product patterns.
- Tune triple-store queries using selectivity-first ordering, `VALUES`, and bottom-up subqueries.
- Benchmark `VALUES` vs. `FILTER(STR(...))` in Python (`rdflib 7.6.0`).

> [!key]
> Keep triple-store queries fast at scale by anchoring `WHERE` on selective IRIs via `VALUES`, avoiding `STR()` casts in `FILTER`, preventing disconnected Cartesian products, and deferring `OPTIONAL` joins outside inner `LIMIT` subqueries.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The `FILTER(STR(?w) IN (...))` Full-Graph Scan

A GraphRAG retrieval service needed metadata for 50 paper IRIs returned by a vector database. The developer generated `FILTER(STR(?w) IN ("https://.../W1", ...))` after `?w a schema:ScholarlyArticle ; dcterms:title ?title`. On 20 million triples, every API call took **14 seconds**! Why? Casting `?w` with `STR(?w)` forced the triple store to scan *all* `ScholarlyArticle` IRIs, convert each IRI to a string, and evaluate `IN` row-by-row—completely bypassing the B+Tree IRI dictionary index. Replacing `FILTER(STR(?w) IN (...))` with **`VALUES ?w { oa:W1 oa:W2 ... }`** let the engine jump straight to the 50 indexed IRIs, cutting latency from 14 seconds to **8 milliseconds**.

### High-Impact SPARQL Optimization Rules

| Anti-Pattern | Why It's Slow | Fast Replacement |
| :--- | :--- | :--- |
| **`FILTER(REGEX(?t, "..."))` on all nodes** | Full string scan across every literal | Filter by exact type/year/ID first, or use full-text index (`jena:text`) |
| **Disconnected patterns** (`?a :p ?b . ?c :q ?d .`) | Multiplies $N \times M$ rows (**Cartesian product**) | Connect patterns or move independent counts to subqueries |
| **Unbounded `skos:broader*`** from root | Explodes traversal fan-out | Anchor at a specific starting IRI (`oa:W1 dcterms:subject/skos:broader* ?anc`) |
| **`FILTER(STR(?id) IN (...))` on 100 IRIs** | Bypasses IRI dictionary index; evaluates per row | Use **`VALUES ?id { ... }`** so the engine uses native index joins |

---

## Real-World Analogy & First-Principles Mental Model

Think of a **triple store** as a **library with 3 sorted card catalogs** (`SPO`, `POS`, `OSP` indexes):

- **`VALUES ?w { oa:W1 }`** is **walking straight to shelf `W1`** using the call number—$O(\log N)$ lookup.
- **`FILTER(STR(?w) = "...")`** is **pulling every book off every shelf**, reading its title aloud, and checking if the string matches—$O(N)$ full scan.
- **Selectivity-First Ordering** means narrowing down to the smallest possible set of candidates in line 1 of `WHERE` (specific IRI > narrow literal > class `rdf:type`), so every subsequent join touches dozens of triples instead of millions.

---

## Visual Diagram: Selectivity-First Pattern Ordering

```mermaid
flowchart LR
  BAD["Slow: ?w a ScholarlyArticle (1M) -> FILTER(?yr=2025) -> REGEX"] --> SLOW["Scans 1M rows"]
  GOOD["Fast: VALUES ?w { oa:W1 } -> ?w dcterms:title ?t"] --> FAST["Touches 1 indexed node"]
```

> [!model]
> **Card-Catalog Index Model:** Triple stores maintain sorted `SPO`, `POS`, and `OSP` indexes. `VALUES ?w { oa:W1 }` jumps straight to shelf `W1` in $O(\log N)$ time, whereas `FILTER(STR(?w) = "...")` pulls every book off every shelf and reads its string aloud in $O(N)$ time.

> [!pitfall]
> **The `FILTER(STR(?w) IN (...))` Index Bypass:** Casting IRIs to strings with `STR(?w)` inside `FILTER` blinds the triple store's IRI dictionary index, turning an 8 ms GraphRAG metadata lookup into a 14-second full-class scan. Always bind candidate IRIs with `VALUES ?w { ... }`.

---

## Step-by-Step Runnable Walkthrough: Benchmark `VALUES` vs. `FILTER(STR(...))` in Python (`rdflib 7.6.0`)

Create `src/m5_perf_benchmark.py`. It generates 1,000 synthetic OpenAlex works in memory and compares `FILTER(STR(?w) = ...)` against `VALUES ?w { ... }`:

```python
import time
from rdflib import Graph, Literal, Namespace, RDF

OA = Namespace("https://kg.example.org/openalex/")
SCHEMA = Namespace("https://schema.org/")
DCTERMS = Namespace("http://purl.org/dc/terms/")


def build_synthetic_graph(n: int = 1000) -> Graph:
    g = Graph()
    g.bind("oa", OA)
    g.bind("schema", SCHEMA)
    g.bind("dcterms", DCTERMS)
    for i in range(n):
        w = OA[f"W{i}"]
        g.add((w, RDF.type, SCHEMA.ScholarlyArticle))
        g.add((w, SCHEMA.datePublished, Literal(2020 + (i % 6))))
        g.add((w, DCTERMS.title, Literal(f"Paper {i} on Knowledge Graphs", lang="en")))
    return g


def main() -> None:
    g = build_synthetic_graph(1000)

    q_slow = """
    PREFIX schema: <https://schema.org/>
    PREFIX dcterms: <http://purl.org/dc/terms/>
    SELECT ?w ?title WHERE {
      ?w a schema:ScholarlyArticle ;
         dcterms:title ?title .
      FILTER(STR(?w) IN (
        "https://kg.example.org/openalex/W42",
        "https://kg.example.org/openalex/W777"
      ))
    }
    """

    q_fast = """
    PREFIX oa: <https://kg.example.org/openalex/>
    PREFIX dcterms: <http://purl.org/dc/terms/>
    SELECT ?w ?title WHERE {
      VALUES ?w { oa:W42 oa:W777 }
      ?w dcterms:title ?title .
    }
    """

    t0 = time.perf_counter()
    slow_rows = list(g.query(q_slow))
    t_slow = (time.perf_counter() - t0) * 1000

    t1 = time.perf_counter()
    fast_rows = list(g.query(q_fast))
    t_fast = (time.perf_counter() - t1) * 1000

    print(f"Slow FILTER(STR): {len(slow_rows)} rows in {t_slow:.2f} ms")
    print(f"Fast VALUES:      {len(fast_rows)} rows in {t_fast:.2f} ms")


if __name__ == "__main__":
    main()
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Disconnected triple groups in `WHERE`** | Result count explodes ($N \times M$ Cartesian product) | Ensure all triple patterns share a connecting variable |
| **Casting IRIs with `STR(?s)` in `FILTER`** | Triple-store B+Tree IRI indexes are bypassed; full scan | Bind IRIs directly using `VALUES ?s { oa:W1 }` |
| **Running `OPTIONAL` label joins before `LIMIT`** | Engine fetches labels for 500k rows only to keep 10 | Push `ORDER BY` + `LIMIT` into an inner `SELECT` subquery |
| **Leading `WHERE` with `?s ?p ?o` or `?s rdf:type ?t`** | Broadest possible scan runs first when optimizer is naive | Lead with the most selective constant IRI or narrow literal |

---

## Graded Practice Exercises

### 1. Easy: Replace `FILTER` with `VALUES`
Rewrite `FILTER(?yr = 2024 || ?yr = 2025)` using `VALUES ?yr { 2024 2025 }`.

<details>
<summary>Show Solution</summary>

```sparql
VALUES ?yr { 2024 2025 }
?w schema:datePublished ?yr .
```

</details>

### 2. Medium: Eliminate `STR()` String Casting
Why is `VALUES ?w { oa:W1 }` faster than `FILTER(STR(?w) = "https://kg.example.org/openalex/W1")`?

<details>
<summary>Show Solution</summary>

`STR(?w)` casts every candidate node IRI to a string literal and forces a linear scan, bypassing the triple store's B+Tree IRI dictionary index.

</details>

### 3. Hard: Safe Bounded `SELECT` Architecture
Combine a nested `SELECT` (`ORDER BY DESC(?yr) LIMIT 10`) with `OPTIONAL` author labels so labels are only fetched for the top 10 works.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?w ?yr ?title ?author WHERE {
  {
    SELECT ?w ?yr WHERE {
      ?w a schema:ScholarlyArticle ;
         schema:datePublished ?yr .
    }
    ORDER BY DESC(?yr)
    LIMIT 10
  }
  ?w dcterms:title ?title .
  OPTIONAL { ?w dcterms:creator/foaf:name ?author . }
}
```

</details>

### 4. Architecture (2-Minute Interview Answer): Debugging a Slow SPARQL Query in Production
*"A production SPARQL query on your 50M-triple Fuseki instance suddenly takes 30+ seconds. Walk me through your systematic debugging and optimization checklist."*

<details>
<summary>Show Solution</summary>

1. **Check for Cartesian Products:** Inspect `WHERE` for disconnected variable components or accidental `UNION`/`OPTIONAL` fan-out.
2. **Check Selectivity & `VALUES`:** Ensure the query anchors on the most selective constant/IRI first, and replace `FILTER(STR(?s) IN (...))` with `VALUES ?s { ... }` so IRI indexes are used.
3. **Inspect `REGEX` & `OPTIONAL` Placement:** Move `OPTIONAL` label lookups *outside* an inner `SELECT ... ORDER BY ... LIMIT` subquery, and offload substring searches from `REGEX` to a full-text index (`jena:text`).
4. **Bound Property Paths:** Confirm `*` / `+` paths have at least one bound endpoint and don't traverse cyclic graphs without limits.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Replace `FILTER(STR(?w) IN (...))` with Indexed `VALUES`**
>
> Given this input Turtle graph:
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix schema: <https://schema.org/> .
> @prefix dcterms: <http://purl.org/dc/terms/> .
>
> oa:W1 a schema:ScholarlyArticle ; dcterms:title "GraphRAG"@en .
> oa:W2 a schema:ScholarlyArticle ; dcterms:title "SPARQL Tuning"@en .
> oa:W3 a schema:ScholarlyArticle ; dcterms:title "SHACL Gates"@en .
> ```
> Rewrite the slow `FILTER(STR(?w) IN ("https://kg.example.org/openalex/W1", "https://kg.example.org/openalex/W3"))` lookup using `VALUES` so the triple store uses its IRI dictionary index.
>
> **Expected Output:**
> ```text
> oa:W1 | GraphRAG
> oa:W3 | SHACL Gates
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX oa: <https://kg.example.org/openalex/>
> PREFIX dcterms: <http://purl.org/dc/terms/>
>
> SELECT ?w ?title
> WHERE {
>   VALUES ?w { oa:W1 oa:W3 }
>   ?w dcterms:title ?title .
> }
> ORDER BY ?w
> ```
>
> **Why it works:** `VALUES ?w { oa:W1 oa:W3 }` binds native IRIs directly, allowing `SPO`/`OSP` B+Tree index seeks instead of scanning every work and casting IRIs with `STR(?w)`.
>
> </details>

> [!exercise]
> **Lab 2: Eliminate a Disconnected Cartesian Product**
>
> Given `oa:W1` and `oa:W2` as `schema:ScholarlyArticle` and `oa:A1` as `foaf:Person`, you want the total count of works and total count of authors in one row without multiplying $2 \times 1$ rows. Write a query using independent scalar subqueries.
>
> **Expected Output:**
> ```text
> totalWorks=2 | totalAuthors=1
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX schema: <https://schema.org/>
> PREFIX foaf: <http://xmlns.com/foaf/0.1/>
>
> SELECT ?totalWorks ?totalAuthors
> WHERE {
>   { SELECT (COUNT(DISTINCT ?w) AS ?totalWorks) WHERE { ?w a schema:ScholarlyArticle . } }
>   { SELECT (COUNT(DISTINCT ?a) AS ?totalAuthors) WHERE { ?a a foaf:Person . } }
> }
> ```
>
> **Why it works:** Each inner subquery collapses to **1 row** before the outer query joins them ($1 \times 1 = 1$ row), completely avoiding an $N \times M$ Cartesian product between works and authors.
>
> </details>

### Spot the Bug Challenge

A dashboard query for counting works and authors together timed out on 10M triples and returned wrong counts:

```sparql
PREFIX schema: <https://schema.org/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>

SELECT (COUNT(?w) AS ?works) (COUNT(?a) AS ?authors)
WHERE {
  ?w a schema:ScholarlyArticle ;
     dcterms:title ?t .
  ?a a foaf:Person ;
     foaf:name ?n .
  FILTER(STR(?w) = "https://kg.example.org/openalex/W1")
}
```

<details>
<summary>Fix &amp; Root Cause</summary>

```sparql
PREFIX oa: <https://kg.example.org/openalex/>
PREFIX schema: <https://schema.org/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>

SELECT ?works ?authors
WHERE {
  {
    SELECT (COUNT(DISTINCT ?w) AS ?works)
    WHERE { VALUES ?w { oa:W1 } ?w a schema:ScholarlyArticle . }
  }
  {
    SELECT (COUNT(DISTINCT ?a) AS ?authors)
    WHERE { ?a a foaf:Person . }
  }
}
```

**Root cause (2 bugs):**
1. **Cartesian product:** `?w` and `?a` share no connecting variable, multiplying every matching work by every `foaf:Person` ($N \times M$).
2. **Index bypass:** `FILTER(STR(?w) = ...)` forces a full scan instead of an indexed `VALUES ?w { oa:W1 }` lookup.

</details>

### What Breaks at 10x Scale? & Trace

At 10x scale, disconnected triple patterns (`?w a schema:ScholarlyArticle . ?a a foaf:Person .`) or `FILTER(STR(?w) IN (...))` turn sub-10ms queries into **multi-second OOM/CPU spikes** because $N \times M$ intermediate bindings explode quadratically.

```mermaid
flowchart LR
  W["100k Works"] --> CART["Disconnected Join<br/>100k x 50k = 5B Rows"]
  A["50k Authors"] --> CART
  CART --> TIMEOUT["CPU / Memory Exhaustion"]
  SUB1["Subquery 1: 1 row"] --> SAFE["1 x 1 = 1 Row (ms)"]
  SUB2["Subquery 2: 1 row"] --> SAFE
```

**Execution Trace:**
1. Engine binds 100k works, then joins 50k unrelated authors with no shared variable.
2. Intermediate join cardinality hits $5 \times 10^9$ rows before `COUNT` runs.
3. **Fix:** Connect triple patterns with a shared predicate, or isolate independent counts into separate 1-row `SELECT` subqueries.

### When to Use vs. When NOT to Use

| Technique | When to Use | When NOT to Use | Anti-Pattern |
| :--- | :--- | :--- | :--- |
| **`VALUES ?x { ... }`** | Binding a known list of IRIs or literals | Range checks (`?yr >= 2024`) | `FILTER(STR(?x) IN (...))` bypassing IRI indexes |
| **Selectivity-first `WHERE`** | Ordering concrete IRIs before `rdf:type` scans | When relying blindly on naive query planners | Starting `WHERE` with `?s ?p ?o` or `?s rdf:type ?c` |
| **Scalar Subqueries** | Combining two independent global counts | Patterns that actually share a join variable | Leaving disconnected patterns in the same `WHERE` block (Cartesian product) |
| **Full-text index (`jena:text`)** | Substring/keyword search over millions of literals | Exact IRI or integer equality | Running `FILTER(REGEX(?t, "graph", "i"))` across all literals |

### Explain Out Loud in 60s (Active Recall)

1. **Why is `VALUES ?w { oa:W1 oa:W2 }` orders of magnitude faster than `FILTER(STR(?w) IN (...))`?**
   <details>
   <summary>Model Answer</summary>
   Triple stores index IRIs in a dictionary and B+Tree (`SPO`/`POS`/`OSP`). `VALUES` binds native IRIs so the engine performs $O(\log N)$ index seeks. `STR(?w)` casts IRIs to strings per row, blinding the IRI index and forcing an $O(N)$ full scan.
   </details>

2. **How do Cartesian products happen in SPARQL, and how do you spot them?**
   <details>
   <summary>Model Answer</summary>
   A Cartesian product happens when two triple-pattern groups inside `WHERE` share no connecting variable (e.g., `?w a :Work` and `?a a :Person` with no link between `?w` and `?a`). You spot them by checking the variable-connectivity graph of `WHERE`.
   </details>

3. **Why should `OPTIONAL` label joins be placed outside an inner `LIMIT` subquery?**
   <details>
   <summary>Model Answer</summary>
   If `OPTIONAL` joins run before `LIMIT 10`, the engine fetches optional labels for hundreds of thousands of rows that will be thrown away. Running `ORDER BY` + `LIMIT 10` in an inner subquery restricts the `OPTIONAL` joins to just 10 rows.
   </details>

---

## Interview questions

> [!interview]
> **Why is `VALUES ?w { oa:W1 oa:W2 }` orders of magnitude faster than `FILTER(STR(?w) IN (...))`?**  
> `STR(?w)` casts every candidate IRI to a plain string and forces a linear scan, bypassing the triple store's B+Tree IRI dictionary index (`SPO`/`POS`/`OSP`). `VALUES` binds native IRIs directly so the engine performs instant indexed lookups.

> [!interview]
> **How do you debug a slow 50M-triple SPARQL query in production?**  
> Check four things in order: (1) disconnected patterns causing Cartesian products, (2) selectivity-first ordering and replacing `FILTER(STR(...))` with `VALUES`, (3) pushing `ORDER BY` + `LIMIT` into an inner `SELECT` subquery before `OPTIONAL` label joins, and (4) anchoring `*`/`+` property paths and offloading `REGEX` to `jena:text`.

> [!interview]
> **What causes a Cartesian product in SPARQL, and how do you fix it when computing multiple independent counts?**  
> Two triple patterns in `WHERE` that share no variables multiply $N \times M$ rows. To compute independent counts (like total works and total authors) in one query, wrap each count in its own nested `SELECT` subquery so each returns 1 row.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question SPARQL Patterns & Performance Quiz](/practice/quizzes/kg-sparql-patterns-and-performance/).

<details>
<summary><strong>1. Which SPARQL pattern creates a Cartesian product?</strong></summary>

Two **disconnected triple patterns** in the same `WHERE` block sharing no connecting variables (multiplying $N \times M$ rows).
</details>

<details>
<summary><strong>2. Why is <code>VALUES ?w { oa:W1 oa:W2 }</code> faster than <code>FILTER(STR(?w) IN (...))</code>?</strong></summary>

`VALUES` binds native IRIs directly so the triple store uses its **B+Tree IRI dictionary indexes**, whereas `STR(?w)` forces a linear string scan.
</details>

<details>
<summary><strong>3. Where should the most selective triple pattern sit in a SPARQL <code>WHERE</code> block?</strong></summary>

**First** (anchored on a specific IRI, `VALUES` list, or narrow literal/type) so every subsequent join operates on the smallest possible candidate set.
</details>

---

> [!cheatsheet] SPARQL Patterns & Performance — Master Cheat Sheet
> ### 1. Selectivity & Indexing
> - **Use `VALUES ?w { ... }`** instead of `FILTER(STR(?w) IN (...))` or `FILTER(?yr = 2024 || ?yr = 2025)`.
> - **Order `WHERE` selectively:** concrete IRI / `VALUES` → narrow literal → broad `rdf:type`.
> - **Full-text search:** Use `jena:text` instead of `FILTER(REGEX(...))` over all literals.
>
> ### 2. Join & Subquery Hygiene
> - **No disconnected patterns** (prevents $N \times M$ Cartesian products).
> - **Defer `OPTIONAL` labels** outside `{ SELECT ?w WHERE { ... } ORDER BY ... LIMIT 10 }`.
> - **Anchor `*`/`+` paths** on at least one endpoint.
>
> ### 3. Verification Checklist
> - [ ] Candidate IRI lists use `VALUES`, never `FILTER(STR(?id) IN (...))`
> - [ ] Every triple pattern in `WHERE` is connected (or isolated in a 1-row subquery)
> - [ ] `OPTIONAL` label joins run *after* inner `LIMIT` slicing
> - [ ] Transitive property paths (`*`, `+`) have at least one bound endpoint

---

## Guided Project Update
- **Added:** `src/m5_perf_benchmark.py` benchmarking `VALUES`-first and selectivity-ordered SPARQL patterns on synthetic OpenAlex data.

---

## Summary
1. Put **selective patterns first** and prefer **`VALUES`** over `FILTER(STR(...) = ...)`.
2. Avoid disconnected triple patterns (Cartesian products).
3. Defer `OPTIONAL` label lookups until after `LIMIT` via nested subqueries.

---

## Glossary
- **Selectivity:** How small a subset of the graph a triple pattern matches; high-selectivity patterns should run first.
- **Cartesian Product:** An unintended $N \times M$ row explosion caused by two disconnected graph patterns in the same `WHERE` block.

---

## Next Lesson
In [Lesson 5.7: Module 5 Review & SPARQL Querying Quiz](../07-module-5-review-and-quiz/README.md), you will consolidate all SPARQL patterns and verify your Fuseki + Wikidata query suite.

---

## Further Reading
- [SPARQL 1.1 Query Language](https://www.w3.org/TR/sparql11-query/) — W3C Recommendation
- [Apache Jena ARQ Query Optimization](https://jena.apache.org/documentation/query/) — Apache Software Foundation
