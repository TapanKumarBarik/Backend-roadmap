# 5.7 · Module 5 Review & SPARQL Querying Quiz

<!-- hero: hld -->
**Track 05: SPARQL · Lesson 7 of 7** · Prerequisites: [Lessons 5.1–5.6](../01-sparql-fundamentals-select-construct-ask-describe/README.md)

> [!sixty]
> 1. **Pick the right query form.** Use `SELECT` for tables, `ASK` for fast boolean preconditions, and `CONSTRUCT` for deterministic RDF graph outputs (avoid `DESCRIBE` in strict contracts).
> 2. **Keep `OPTIONAL` safe.** Place `FILTER`s on optional variables inside `OPTIONAL { ... }` (or guard with `!BOUND(?v)`), and derive defaults with `BIND(COALESCE(...))`.
> 3. **Traverse hierarchies in one line.** Use property paths (`dcterms:subject/skos:broader*`, `^schema:citation`) and anchor at least one side of `*` or `+`.
> 4. **Aggregate bottom-up.** Enforce `GROUP BY` on all non-aggregated `SELECT` variables, filter groups with `HAVING`, and push `ORDER BY` + `LIMIT` into inner `SELECT` subqueries.
> 5. **Optimize & federate defensively.** Use `VALUES` instead of `FILTER(STR(?s) IN (...))`, avoid Cartesian products, wrap remote calls in `SERVICE SILENT`, and cache Wikidata enrichments locally.

You can now query, transform (`CONSTRUCT`), traverse (`+`, `*`, `/`, `^`), aggregate (`GROUP BY`, `HAVING`, `GROUP_CONCAT`), federate (`SERVICE` to Wikidata), and optimize RDF graphs in **SPARQL 1.1**.

---

## Roadmap

After this review, you will be able to:
- Synthesize all SPARQL 1.1 query forms, shaping clauses, property paths, aggregations, and federation patterns into production-grade queries.
- Diagnose and fix `0`-row results, dropped `OPTIONAL` rows, `GROUP BY`/`HAVING` errors, and transitive path timeouts.
- Verify your entire Module 5 SPARQL pipeline end-to-end with `verify_module_5()`.

> [!key]
> Reliable SPARQL engineering combines `CONSTRUCT` for graph shaping, properly scoped `OPTIONAL`s, anchored property paths, bottom-up `SELECT` subqueries for top-N analytics, `VALUES` for indexed lookups, and `SERVICE SILENT` + local caching for federation.

---

## 1. Module 5 Synthesis: The SPARQL 1.1 Query Pipeline

```mermaid
flowchart TD
  F["Forms (5.1): SELECT, CONSTRUCT, ASK"] --> OP["Shaping (5.2): OPTIONAL, FILTER, UNION, BIND"]
  OP --> PP["Paths (5.3): +, *, /, ^"]
  PP --> AG["Analytics (5.4): GROUP BY, HAVING, Subqueries"]
  AG --> FED["Federation (5.5-5.6): SERVICE & Tuning"]
```

> [!cheatsheet] Module 5: SPARQL 1.1 — Master Cheat Sheet
> ### 1. Query Forms & Shaping (`5.1–5.2`)
> - **`SELECT` / `ASK` / `CONSTRUCT` / `DESCRIBE`:** Tables, booleans, deterministic graphs, and vendor-defined summaries.
> - **`OPTIONAL` & `FILTER`:** Put `FILTER`s on optional variables *inside* `OPTIONAL { ... }` to preserve unmatched rows; use `BIND(COALESCE(...))` for defaults and `VALUES` for inline join tables.
>
> ### 2. Property Paths, Aggregation & Federation (`5.3–5.6`)
> - **Property Paths:** Sequence (`/`), alternative (`|`), inverse (`^`), zero-or-more (`*`), one-or-more (`+`), zero-or-one (`?`). `?w ^oa:cites ?citer` reads "`?citer` cites `?w`".
> - **Aggregations & Subqueries:** `GROUP BY` + `COUNT(DISTINCT ...)`/`GROUP_CONCAT(DISTINCT ...)`; `HAVING` filters *after* aggregation; `{ SELECT ... LIMIT 10 }` caps intermediate sets before outer joins.
> - **Federation & Tuning:** Wrap remote endpoints in `SERVICE SILENT <endpoint>`, bind local IRIs with `VALUES` first, and put selective triple patterns *before* `OPTIONAL` or `REGEX`.
>
> ### 3. Module 5 Verification Checklist
> - [ ] `PREFIX` IRIs match the dataset character-for-character (including trailing `/` vs `#`)
> - [ ] `OPTIONAL` filters are scoped inside `OPTIONAL` or guarded with `!BOUND(...)`
> - [ ] Transitive `*`/`+` paths are anchored and `VALUES` replaces `FILTER(STR(...) IN (...))`
> - [ ] Remote `SERVICE` calls use `SERVICE SILENT` with bounded local bindings

---

## 2. SPARQL Troubleshooting & Decision Flow

When a SPARQL query returns `0` rows, drops expected rows, or times out in `rdflib` / Apache Jena Fuseki, follow this diagnostic tree:

#### Diagnostic Flow: Missing or Dropped Rows

```mermaid
flowchart TD
  START["0 rows or missing rows"] --> Q1["PREFIX IRIs exact?"]
  Q1 -->|"No (/ or #)"| F1["Fix PREFIX<br/>declarations"]
  Q1 -->|"Yes"| Q2["Missing rows<br/>with OPTIONAL?"]
  Q2 -->|"Yes"| F2["Move FILTER inside<br/>OPTIONAL or BOUND()"]
  Q2 -->|"No"| NEXT["Check timeouts &amp;<br/>federation below"]
```

#### Diagnostic Flow: Timeouts & Federation Errors

```mermaid
flowchart TD
  Q3["Timeout on + or *?"] -->|"Yes"| F3["Anchor start, add LIMIT,<br/>or bound depth"]
  Q3 -->|"No"| Q4["Remote SERVICE<br/>failing?"]
  Q4 -->|"Yes"| F4["Use SERVICE SILENT &amp;<br/>bind VALUES first"]
  Q4 -->|"No"| F5["Run EXPLAIN; put<br/>selective triples first"]
```

---

> [!model]
> **SPARQL Diagnostic Funnel:** When a query misbehaves, debug from the outside in: (1) verify `PREFIX` IRIs (`/` vs `#`), (2) check `OPTIONAL` + `FILTER` scoping for missing rows, (3) check `GROUP BY` / `HAVING` placement for syntax errors, and (4) check `VALUES` anchoring and `SERVICE SILENT` for timeouts.

> [!pitfall]
> **Mixing SQL Habits into SPARQL:** Putting `COUNT(?x) > 5` in `WHERE` instead of `HAVING`, omitting `DISTINCT` in `GROUP_CONCAT`, or running `FILTER(STR(?w) IN (...))` instead of `VALUES` are the top causes of broken or slow SPARQL pipelines.

## 3. Common Module 5 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Placing `FILTER(?year >= 2022)` outside `OPTIONAL { ?w oa:year ?year }` | Works without a year are silently dropped, turning `OPTIONAL` into an inner join | Move the `FILTER` *inside* the `OPTIONAL { ... }` block or use `FILTER(!BOUND(?year) \|\| ?year >= 2022)` |
| Filtering `COUNT(?citer) > 5` inside `WHERE` | `SyntaxError` or `Aggregate expression not allowed in WHERE` | Move aggregate conditions into `HAVING (COUNT(?citer) > 5)` after `GROUP BY` |
| Running `?w oa:cites+ ?ancestor` with both `?w` and `?ancestor` unbound | Exponential blowup / query timeout on cyclic or dense citation graphs | Anchor at least one endpoint (`VALUES ?w { oa:W1001 }`) or use a bounded subquery |
| Calling `SERVICE <https://query.wikidata.org/sparql>` without `SILENT` | Entire pipeline crashes with HTTP 504/429 if Wikidata rate-limits or drops a connection | Use `SERVICE SILENT <...>` and batch local IRIs with `VALUES` to minimize remote calls |

---

## 4. Runnable Python Verification Script (`rdflib 7.6.0`)

Run this **Python 3.12+** script to verify all Module 5 SPARQL competencies (`ASK`, `OPTIONAL` + inner `FILTER`, inverse property path `^`, `GROUP BY` + `HAVING`, and `CONSTRUCT`) against `data/openalex_slice.ttl` (with an inline fallback graph if run standalone):

```python
# /// script
# requires-python = ">=3.12"
# dependencies = ["rdflib==7.6.0"]
# ///
from pathlib import Path
from rdflib import Graph

SAMPLE_TTL = """
@prefix oa:     <https://openalex.org/> .
@prefix onto:   <https://example.org/openalex/onto#> .
@prefix schema: <https://schema.org/> .
@prefix xsd:    <http://www.w3.org/2001/XMLSchema#> .

oa:W1001 a onto:Work ; schema:name "GraphRAG Survey" ; onto:year 2024 ; schema:citation oa:W0900 .
oa:W1002 a onto:Work ; schema:name "SHACL in Prod" ; onto:year 2023 ; schema:citation oa:W1001 .
oa:W1003 a onto:Work ; schema:name "Legacy RDF Note" ; schema:citation oa:W1001 .
oa:W0900 a onto:Work ; schema:name "Foundations of RDF" ; onto:year 2019 .
"""


def verify_module_5(ttl_path: Path = Path("data/openalex_slice.ttl")) -> None:
    g = Graph()
    if ttl_path.exists():
        g.parse(ttl_path, format="turtle")
    else:
        g.parse(data=SAMPLE_TTL, format="turtle")

    prefixes = """
    PREFIX oa:     <https://openalex.org/>
    PREFIX onto:   <https://example.org/openalex/onto#>
    PREFIX schema: <https://schema.org/>
    """

    # 1. ASK: verify Works exist
    has_works = bool(g.query(prefixes + "ASK { ?w a onto:Work . }").askAnswer)
    assert has_works, "Expected at least one onto:Work in graph"

    # 2. OPTIONAL + inner FILTER: preserve oa:W1003 even though it has no onto:year
    opt_rows = list(g.query(prefixes + """
        SELECT ?w ?year WHERE {
            ?w a onto:Work .
            OPTIONAL { ?w onto:year ?year . FILTER(?year >= 2020) }
        }
    """))
    assert len(opt_rows) >= 3, f"OPTIONAL dropped rows unexpectedly: {len(opt_rows)}"

    # 3. Inverse property path (^) + GROUP BY / HAVING
    cited_rows = list(g.query(prefixes + """
        SELECT ?w (COUNT(?citer) AS ?citers) WHERE {
            ?w ^schema:citation ?citer .
        }
        GROUP BY ?w
        HAVING (COUNT(?citer) >= 2)
    """))
    assert len(cited_rows) >= 1, "Expected at least one work with >= 2 inverse citations"

    # 4. CONSTRUCT: materialize a lightweight citation subgraph
    sub = g.query(prefixes + """
        CONSTRUCT { ?citer schema:citation ?w . }
        WHERE     { ?w ^schema:citation ?citer . }
    """).graph
    assert len(sub) >= 2, "CONSTRUCT graph should contain citation triples"

    print(f"[PASS] Module 5 SPARQL checks passed (graph={len(g)} triples, construct={len(sub)} triples).")


if __name__ == "__main__":
    verify_module_5()
```

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: End-to-End `CONSTRUCT` Subgraph Extraction for GraphRAG**
>
> Given:
> ```turtle
> @prefix oa: <https://openalex.org/> .
> @prefix onto: <https://example.org/openalex/onto#> .
> @prefix schema: <https://schema.org/> .
>
> oa:W1 a onto:Work ; schema:name "GraphRAG Survey" ; onto:year 2024 .
> oa:W2 a onto:Work ; schema:name "SHACL in Prod" ; onto:year 2023 ; schema:citation oa:W1 .
> ```
> Write a `CONSTRUCT` query anchored on `VALUES ?w { oa:W1 }` that materializes `oa:W1`'s name plus any incoming `^schema:citation` citing work IRIs using `onto:citedBy`.
>
> **Expected Output (Turtle):**
> ```turtle
> oa:W1 schema:name "GraphRAG Survey" ;
>     onto:citedBy oa:W2 .
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX oa: <https://openalex.org/>
> PREFIX onto: <https://example.org/openalex/onto#>
> PREFIX schema: <https://schema.org/>
>
> CONSTRUCT {
>   ?w schema:name ?name ;
>      onto:citedBy ?citer .
> }
> WHERE {
>   VALUES ?w { oa:W1 }
>   ?w schema:name ?name .
>   OPTIONAL { ?w ^schema:citation ?citer . }
> }
> ```
>
> **Why it works:** `VALUES` anchors the lookup, `OPTIONAL` preserves `?w` even if it has zero citations, and `^schema:citation` reverses the citation edge cleanly inside `CONSTRUCT`.
>
> </details>

> [!exercise]
> **Lab 2: Top Cited Works with Inner Subquery + `HAVING`**
>
> Using the same input graph, write a `SELECT` query that counts distinct incoming citations (`^schema:citation`) per work, keeps only works with `>= 1` citation via `HAVING`, and orders descending.
>
> **Expected Output:**
> ```text
> GraphRAG Survey | 1
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX onto: <https://example.org/openalex/onto#>
> PREFIX schema: <https://schema.org/>
>
> SELECT ?name ?inCitations
> WHERE {
>   {
>     SELECT ?w (COUNT(DISTINCT ?citer) AS ?inCitations)
>     WHERE {
>       ?w a onto:Work ;
>          ^schema:citation ?citer .
>     }
>     GROUP BY ?w
>     HAVING (COUNT(DISTINCT ?citer) >= 1)
>     ORDER BY DESC(?inCitations)
>     LIMIT 10
>   }
>   ?w schema:name ?name .
> }
> ```
>
> **Why it works:** The inner subquery aggregates and filters with `HAVING` before joining `schema:name` in the outer query.
>
> </details>

### Spot the Bug Challenge

This review query combines `OPTIONAL`, property paths, and `GROUP BY`, yet silently drops uncited works and fails to parse:

```sparql
PREFIX onto: <https://example.org/openalex/onto#>
PREFIX schema: <https://schema.org/>

SELECT ?name (COUNT(?citer) AS ?cites)
WHERE {
  ?w a onto:Work ; schema:name ?name .
  OPTIONAL { ?w ^schema:citation ?citer . }
  FILTER(?year >= 2023)
  OPTIONAL { ?w onto:year ?year . }
}
GROUP BY ?w
```

<details>
<summary>Fix &amp; Root Cause</summary>

```sparql
PREFIX onto: <https://example.org/openalex/onto#>
PREFIX schema: <https://schema.org/>

SELECT ?name (COUNT(DISTINCT ?citer) AS ?cites)
WHERE {
  ?w a onto:Work ; schema:name ?name .
  OPTIONAL { ?w ^schema:citation ?citer . }
  OPTIONAL {
    ?w onto:year ?year .
    FILTER(?year >= 2023)
  }
}
GROUP BY ?w ?name
```

**Root cause (3 bugs):**
1. `?name` is missing from `GROUP BY ?w ?name`.
2. `FILTER(?year >= 2023)` ran *outside* `OPTIONAL { ?w onto:year ?year }`, dropping works without a year.
3. `COUNT(?citer)` without `DISTINCT` inflates counts if another multi-valued `OPTIONAL` fans out rows.

</details>

### What Breaks at 10x Scale? & Trace

At 10x scale, combining **unanchored `*` property paths**, **outer `OPTIONAL` label joins before `LIMIT`**, and **unbounded `SERVICE` calls** compounds into catastrophic latency:
1. Unanchored `?w schema:citation* ?anc` scans $O(V \cdot E)$ pairs.
2. Unsliced `OPTIONAL` joins multiply intermediate rows before `LIMIT 10`.
3. Unbounded `SERVICE` without `VALUES` or `SILENT` triggers Wikidata `429/504` and crashes the entire pipeline.
4. **Fix:** Anchor paths with `VALUES`, push `GROUP BY`/`LIMIT` into inner subqueries, and cache remote `SERVICE` enrichments locally.

### When to Use vs. When NOT to Use

| Module 5 Tool | When to Use | When NOT to Use | Anti-Pattern |
| :--- | :--- | :--- | :--- |
| **`CONSTRUCT`** | Deterministic RDF ETL & GraphRAG slicing | Tabular leaderboards or boolean checks | Using `DESCRIBE` in strict API contracts |
| **`OPTIONAL` + `BIND`** | Sparse attributes with `COALESCE` defaults | Normalizing two predicates (`UNION`) | Putting `FILTER` outside `OPTIONAL` |
| **Property Paths (`*`, `^`)** | Anchored hierarchy rollups & reverse edges | Shortest-path length or unanchored all-pairs | Running `?a p* ?b` with both ends unbound |
| **Inner `SELECT` + `VALUES`** | Top-$N$ analytics & indexed IRI batches | Tiny 10-triple unit fixtures | `FILTER(STR(?x) IN (...))` or flat `GROUP BY` before `LIMIT` |

### Explain Out Loud in 60s (Active Recall)

1. **Walk through the 4-step SPARQL debugging funnel when a query returns 0 rows or times out.**
   <details>
   <summary>Model Answer</summary>
   (1) Verify `PREFIX` IRIs (`/` vs `#`), (2) check `OPTIONAL` + `FILTER` scoping so missing optional triples aren't dropped, (3) check `GROUP BY` / `HAVING` placement for syntax/logic errors, and (4) anchor `*`/`+` paths with `VALUES` and wrap remote calls in `SERVICE SILENT`.
   </details>

2. **How do `VALUES`, inner `SELECT` subqueries, and `CONSTRUCT` work together in a GraphRAG retrieval pipeline?**
   <details>
   <summary>Model Answer</summary>
   `VALUES` injects the vector-search candidate IRIs using the IRI index; an inner `SELECT` ranks or caps top-$N$ neighbors; and `CONSTRUCT` emits a clean, deterministic RDF subgraph for prompt context.
   </details>

3. **Why is `COUNT(DISTINCT ?x)` almost always safer than `COUNT(?x)` in SPARQL?**
   <details>
   <summary>Model Answer</summary>
   Multi-valued RDF properties (multiple authors, topics, or `OPTIONAL` joins) multiply intermediate solution rows. `COUNT(DISTINCT ?x)` ensures each entity is counted once rather than once per join combination.
   </details>

---

## Interview questions

> [!interview]
> **A SPARQL query returns 0 rows or silently drops 30% of records when you add a year filter. How do you diagnose and fix it?**  
> First verify exact `PREFIX` IRIs (especially trailing `/` vs `#`). If rows are missing around an `OPTIONAL { ?w :year ?y }` block, check for an outer `FILTER(?y >= 2020)`—unbound `?y` evaluates to error/false and drops the row. Move the `FILTER` inside `OPTIONAL` or guard with `FILTER(!BOUND(?y) || ?y >= 2020)`.

> [!interview]
> **How do you design a SPARQL query that joins local OpenAlex data with Wikidata while remaining fast and resilient?**  
> Narrow and limit local IRIs first (via `VALUES` or an inner `SELECT ... LIMIT`), wrap the remote call in `SERVICE SILENT <https://query.wikidata.org/sparql>`, pass a descriptive `User-Agent` in Python batch jobs, and materialize enriched triples into a local `.ttl` cache or Named Graph for production traffic.

> [!interview]
> **What three optimizations turn a 30-second SPARQL analytics query into a sub-100 ms query?**  
> (1) Anchor `WHERE` on selective IRIs using `VALUES` instead of `FILTER(STR(?s) IN (...))`, (2) eliminate disconnected Cartesian-product patterns, and (3) push `GROUP BY` + `ORDER BY` + `LIMIT` into an inner `SELECT` subquery before joining `OPTIONAL` labels.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Module 5 SPARQL Review Quiz](/practice/quizzes/kg-module-5-review-and-quiz/).

<details>
<summary><strong>1. Which SPARQL form returns a new RDF graph?</strong></summary>

**`CONSTRUCT`**. Unlike `SELECT` (which returns variable-binding rows) and `ASK` (which returns a boolean), `CONSTRUCT` builds and returns an RDF `Graph` of triples matching the template.
</details>

<details>
<summary><strong>2. Where should a <code>FILTER</code> on an optional variable live so unmatched rows are preserved?</strong></summary>

**Inside the `OPTIONAL { ... }` block** (or guarded with `!BOUND(?var)` outside). Placing the `FILTER` inside `OPTIONAL` ensures that only the optional pattern fails when the filter is false, keeping the outer row with an unbound variable.
</details>

<details>
<summary><strong>3. What does <code>?w ^schema:citation ?citer</code> mean?</strong></summary>

**`?citer` cites `?w`** (inverse edge traversal). The caret (`^`) reverses the direction of `schema:citation`, matching triples of the form `?citer schema:citation ?w`.
</details>

<details>
<summary><strong>4. Which clause filters groups <em>after</em> <code>COUNT</code> / <code>SUM</code>?</strong></summary>

**`HAVING`**. Just like SQL, `HAVING` evaluates aggregate expressions after `GROUP BY` has formed the groups.
</details>

<details>
<summary><strong>5. Why use <code>SERVICE SILENT &lt;endpoint&gt;</code>?</strong></summary>

It **keeps the query from failing completely** if the remote SPARQL endpoint is unreachable, treating remote errors or timeouts as empty solution sets instead of aborting the entire federated query.
</details>

---

## 6. Guided Project Milestone Check

| Artifact | Path | Purpose | Verified By |
| :--- | :--- | :--- | :--- |
| **SPARQL Scripts** | `src/m5_sparql_forms.py`, `src/m5_optional_filter.py`, `src/m5_property_paths.py`, `src/m5_aggregates.py`, `src/m5_wikidata_enrich.py` | Querying, shaping, traversing, aggregating, and federating `data/openalex_slice.ttl` | `verify_module_5()` + live Wikidata `SERVICE SILENT` |

- [x] `src/m5_sparql_forms.py`, `src/m5_optional_filter.py`, `src/m5_property_paths.py`, `src/m5_aggregates.py`, and `src/m5_wikidata_enrich.py` run cleanly over `data/openalex_slice.ttl` and live Wikidata.

---

## Next Lesson
Proceed to **Module 6: Ontology Engineering** (`6.1`: *RDFS Fundamentals: Classes, Subclasses, `rdfs:domain`, and `rdfs:range`*) to build formal OWL 2 and SKOS ontologies!

---

## Further Reading
- [SPARQL 1.1 Query Language](https://www.w3.org/TR/sparql11-query/) — W3C Recommendation
- [Apache Jena Fuseki](https://jena.apache.org/documentation/fuseki2/) — Apache Software Foundation
