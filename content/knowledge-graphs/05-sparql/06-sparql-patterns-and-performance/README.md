# 5.6 · Practical SPARQL Patterns and Performance Considerations

Just like Cypher's `NodeByLabelScan` and `CartesianProduct` traps (Lesson 3.9), a poorly ordered SPARQL query can turn a 10 ms lookup into a 60-second timeout—especially when you start with an unselective pattern like `?s rdf:type schema:ScholarlyArticle` across millions of triples before filtering by one specific ID.

---

## Learning Objectives

- Eliminate `OPTIONAL` + `FILTER` traps, `STR()` index-bypass casts, and Cartesian-product patterns.
- Tune triple-store queries using selectivity-first ordering, `VALUES`, and bottom-up subqueries.
- Benchmark `VALUES` vs. `FILTER(STR(...))` in Python (`rdflib 7.6.0`).

---

## Prerequisites

- [Lesson 5.3: Property Paths](../03-sparql-property-paths/README.md) and [Lesson 5.4: Aggregations & Subqueries](../04-sparql-aggregation-grouping-subqueries/README.md).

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

## Quiz

1. Which SPARQL pattern creates a **Cartesian product**?
   - A) Two disconnected triple patterns sharing no variables
   - B) `VALUES ?yr { 2025 }`
   - C) `skos:broader+`
   - D) `CONSTRUCT`
2. Why is `VALUES ?w { oa:W1 oa:W2 }` faster than `FILTER(STR(?w) IN (...))`?
   - A) `VALUES` binds IRIs directly so the engine uses native IRI indexes
   - B) `FILTER` is deprecated
   - C) `VALUES` skips `WHERE`
   - D) Required by Turtle
3. Where should the most selective triple pattern sit in a SPARQL `WHERE` block?
   - A) First (anchored on a specific IRI or narrow literal/type)
   - B) Last, after `REGEX`
   - C) Inside `DESCRIBE`
   - D) Nowhere

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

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
