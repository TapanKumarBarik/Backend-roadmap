# 5.4 · Aggregation, `GROUP BY`, `HAVING`, and Subqueries in SPARQL

<!-- hero: hld -->
**Track 05: SPARQL · Lesson 4 of 7** · Prerequisites: [Lesson 5.2: `OPTIONAL`, `FILTER`, `UNION`, and `BIND`](../02-optional-filter-union-bind/README.md)

> [!sixty]
> 1. **SPARQL grouping is explicit, unlike Cypher.** Every non-aggregated variable in `SELECT` must appear in `GROUP BY` (or be wrapped in `SAMPLE(?v)`).
> 2. **Filter groups with `HAVING`, never `WHERE`.** `WHERE` filters individual triples before grouping; `HAVING (COUNT(DISTINCT ?w) >= 2)` filters aggregated groups afterward.
> 3. **Always use `DISTINCT` inside `COUNT` and `GROUP_CONCAT`.** Multi-valued joins fan out rows—`COUNT(DISTINCT ?w)` and `GROUP_CONCAT(DISTINCT STR(?yr); separator=", ")` prevent inflated counts and repeated values.
> 4. **Push `LIMIT` into a bottom-up `SELECT` subquery.** Aggregate and slice the top 10 IRIs *first* inside `{ SELECT ... LIMIT 10 }`, then join heavy labels and names in the outer query.
> 5. **Parenthesize aliased projections.** SPARQL requires `(COUNT(DISTINCT ?w) AS ?works)` in `SELECT`—omitting the outer parentheses is a syntax error.

Unlike Cypher's implicit grouping, SPARQL uses explicit SQL-like **`GROUP BY`** and **`HAVING`** clauses—plus **`GROUP_CONCAT`** (SPARQL's equivalent of Cypher's `collect()`, joining strings with a delimiter) and **nested `SELECT` subqueries** for top-N filtering before joining extra labels.

---

## Roadmap

After this lesson, you will be able to:
- Compute `COUNT`, `SUM`, `AVG`, and `GROUP_CONCAT` over RDF datasets.
- Enforce SPARQL's strict `GROUP BY` projection rules and filter groups with `HAVING`.
- Optimize analytical query shapes using bottom-up nested `SELECT` subqueries.

> [!key]
> Evaluate top-N aggregations in a tight inner `SELECT` subquery first—using `COUNT(DISTINCT ...)`, `GROUP BY`, `HAVING`, and `LIMIT`—and join display labels only in the outer query.

---

## Prerequisites

- [Lesson 5.2: `OPTIONAL`, `FILTER`, `UNION`, `BIND`](../02-optional-filter-union-bind/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The 45-Second Label-Join Explosion

An OpenAlex leaderboard endpoint needed the "Top 10 Most Productive Authors" with their full names, institutions, and concatenated publication years. Engineers wrote a flat query joining every author's works, names, institutions, and years *first*, then running `GROUP BY` and `LIMIT 10` at the very end. On 50 million triples, the triple store materialized 12 million intermediate label-joined rows before sorting and throwing away 99.999% of them—taking 45 seconds per request! Wrapping the `COUNT(DISTINCT ?w)` + `ORDER BY DESC(?works) LIMIT 10` inside a **nested `SELECT` subquery** shrank the intermediate set to just **10 author IRIs** before joining `foaf:name` and years, dropping latency to 35 milliseconds.

### Side-by-Side Comparison

| Pattern | Evaluation Order | Intermediate Rows (50M Triples) | Latency |
| :--- | :--- | :--- | :--- |
| **Flat `GROUP BY` + `LIMIT 10`** | Joins all labels & years for *every* author, then groups & slices | Millions of rows | ~45 s |
| **Nested `SELECT` Subquery (`LIMIT 10`)** | Bottom-up: aggregates & picks Top 10 IRIs *first*, then joins labels | **10 rows** | ~35 ms |

---

## Real-World Analogy & First-Principles Mental Model

Think of **SPARQL Aggregation & Subqueries** like **assembling a Top-10 awards ceremony**:

- **Flat Aggregation (Slow):** Printing full biographies, framing photos, and engraving trophies for all 1,000,000 nominees *before* counting the votes and picking the Top 10 winners.
- **Nested `SELECT` Subquery (Fast):** Count the votes first (`SELECT ?a (COUNT(?w) AS ?works) ... GROUP BY ?a ORDER BY DESC(?works) LIMIT 10`), then fetch biographies (`foaf:name`) and years *only* for those 10 winners!
- **First-Principles Rule (`GROUP BY`):** SPARQL evaluates `WHERE` -> `GROUP BY` -> `HAVING` -> `SELECT` projections -> `ORDER BY` -> `LIMIT`. Because `SELECT` runs *after* `GROUP BY`, any non-aggregated variable in `SELECT` **must** appear in `GROUP BY` (otherwise its value within a group is undefined).

---

## Visual Diagram: Nested Subquery Evaluation Order

```mermaid
flowchart LR
  SUB["Inner Subquery (Bottom-Up):<br/>GROUP BY ?author -> Top 5 by ?works"] --> OUT["Outer Query:<br/>Join ?author foaf:name & titles"]
```

*Caption: SPARQL evaluates nested `SELECT` subqueries bottom-up first, shrinking intermediate rows before fetching extra labels.*

> [!model]
> **Two-Stage Leaderboard Model:** Think of a nested `SELECT` subquery as a **two-stage funnel**: Stage 1 (inner subquery) counts structural edges and picks only the Top-$N$ winner IRIs; Stage 2 (outer query) fetches human-readable labels, ROR IDs, and `GROUP_CONCAT` lists for just those $N$ winners.

> [!pitfall]
> **Missing `GROUP BY` Variables & Un-deduplicated `GROUP_CONCAT`:** Projecting `?authorName` without listing it in `GROUP BY` is a hard syntax/semantics error in SPARQL, and omitting `DISTINCT` in `GROUP_CONCAT(STR(?yr))` turns `"2024, 2025"` into `"2024, 2025, 2025"` whenever joins fan out.

---

## Step-by-Step Runnable Walkthrough: Top Authors via Nested Subquery in Python (`rdflib 7.6.0`)

Create `src/m5_aggregates.py`. This self-contained script builds an OpenAlex slice with multiple authors and works, runs a bottom-up nested `SELECT` subquery with `HAVING`, and formats years with `GROUP_CONCAT(DISTINCT ...)`:

```python
from rdflib import Graph

SAMPLE_TTL = """
@prefix oa: <https://kg.example.org/openalex/> .
@prefix schema: <https://schema.org/> .
@prefix dcterms: <http://purl.org/dc/terms/> .
@prefix foaf: <http://xmlns.com/foaf/0.1/> .

oa:A1 a foaf:Person ; foaf:name "Ada Lovelace"@en .
oa:A2 a foaf:Person ; foaf:name "Alan Turing"@en .
oa:A3 a foaf:Person ; foaf:name "Grace Hopper"@en .

oa:W1 a schema:ScholarlyArticle ; dcterms:creator oa:A1 ; schema:datePublished 2024 .
oa:W2 a schema:ScholarlyArticle ; dcterms:creator oa:A1 ; schema:datePublished 2025 .
oa:W3 a schema:ScholarlyArticle ; dcterms:creator oa:A1 ; schema:datePublished 2025 .
oa:W4 a schema:ScholarlyArticle ; dcterms:creator oa:A2 ; schema:datePublished 2023 .
oa:W5 a schema:ScholarlyArticle ; dcterms:creator oa:A2 ; schema:datePublished 2025 .
oa:W6 a schema:ScholarlyArticle ; dcterms:creator oa:A3 ; schema:datePublished 2025 .
"""

QUERY = """
PREFIX schema: <https://schema.org/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>

SELECT ?authorName ?works (GROUP_CONCAT(DISTINCT STR(?yr); separator=", ") AS ?years)
WHERE {
  {
    SELECT ?a (COUNT(DISTINCT ?w) AS ?works)
    WHERE { ?w a schema:ScholarlyArticle ; dcterms:creator ?a . }
    GROUP BY ?a
    HAVING (COUNT(DISTINCT ?w) >= 2)
    ORDER BY DESC(?works)
    LIMIT 10
  }
  ?a foaf:name ?authorName .
  ?w dcterms:creator ?a ; schema:datePublished ?yr .
}
GROUP BY ?a ?authorName ?works
ORDER BY DESC(?works)
"""


def main() -> None:
    g = Graph().parse(data=SAMPLE_TTL, format="turtle")
    for row in g.query(QUERY):
        print(f"{row.authorName} | works: {row.works} | years: {row.years}")


if __name__ == "__main__":
    main()
```

**Expected Output:**
```text
Ada Lovelace | works: 3 | years: 2024, 2025
Alan Turing | works: 2 | years: 2023, 2025
```
*(Notice Grace Hopper has only 1 work, so `HAVING (COUNT(DISTINCT ?w) >= 2)` filters her out, and `DISTINCT STR(?yr)` prevents `"2025, 2025"` for Ada Lovelace!)*

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Selecting a non-aggregated variable missing from `GROUP BY`** | Triple store throws a parse/semantics error | List every non-aggregated `SELECT` variable in `GROUP BY` (or wrap it in `SAMPLE(?v)`) |
| **Using `GROUP_CONCAT(?x)` without `DISTINCT`** | Repeated values appear (`"2025, 2025, 2025"`) when joins fan out | Always write `GROUP_CONCAT(DISTINCT STR(?x); separator=", ")` |
| **Using `COUNT(?w)` instead of `COUNT(DISTINCT ?w)`** | Multi-author or multi-topic joins inflate work counts | Use `COUNT(DISTINCT ?w)` whenever optional/multi-valued triples are joined |
| **Joining heavy labels/descriptions *before* `LIMIT`** | Slow sort & wasted memory on discarded rows | Push `GROUP BY` + `ORDER BY` + `LIMIT` into an inner `SELECT` subquery |

---

## Graded Practice Exercises

### 1. Easy: Works per Year
Count `DISTINCT ?w` grouped by `?yr` (`schema:datePublished`), ordered descending by year.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?yr (COUNT(DISTINCT ?w) AS ?works)
WHERE { ?w schema:datePublished ?yr }
GROUP BY ?yr
ORDER BY DESC(?yr)
```

</details>

### 2. Medium: `HAVING` Filter
Filter the works-per-year query to only years with `>= 2` works.

<details>
<summary>Show Solution</summary>

Add `HAVING (COUNT(DISTINCT ?w) >= 2)` immediately after `GROUP BY ?yr`.

</details>

### 3. Hard: Top 5 Cited Works + Co-Author List
Use a nested subquery to pick the 5 works with most incoming `^schema:citation` links, then `GROUP_CONCAT` their authors' `foaf:name`s in the outer query.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?w ?cites (GROUP_CONCAT(DISTINCT ?name; separator="; ") AS ?authors)
WHERE {
  {
    SELECT ?w (COUNT(DISTINCT ?c) AS ?cites)
    WHERE { ?w ^schema:citation ?c . }
    GROUP BY ?w
    ORDER BY DESC(?cites)
    LIMIT 5
  }
  ?w dcterms:creator/foaf:name ?name .
}
GROUP BY ?w ?cites
ORDER BY DESC(?cites)
```

</details>

### 4. Architecture (2-Minute Interview Answer): Scaling SPARQL Analytics Dashboards
*"A product team wants a live SPARQL dashboard showing Top-20 Institutions by citation count, with country labels, ROR IDs, and top 3 topics. How do you structure the SPARQL query so it stays under 100 ms?"*

<details>
<summary>Show Solution</summary>

1. **Two-stage bottom-up subquery:** Run the expensive `COUNT(DISTINCT ?c)` + `GROUP BY ?inst` + `ORDER BY DESC(?cites) LIMIT 20` inside a tight inner `SELECT` subquery touching *only* the structural citation/affiliation triples.
2. **Outer enrichment:** Join `rdfs:label`, ROR IDs, and `GROUP_CONCAT(DISTINCT ?topic)` *outside* the subquery so string formatting and `OPTIONAL` lookups run on at most **20 IRIs**.
3. **Materialize if needed:** If the graph grows beyond 100M+ triples and real-time aggregation still lags, pre-compute the summary via a scheduled `CONSTRUCT`/`INSERT` job into a dedicated `graph/metrics` Named Graph.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Author Work Count with `HAVING` and `GROUP_CONCAT(DISTINCT ...)`**
>
> Given this input Turtle graph:
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix schema: <https://schema.org/> .
> @prefix dcterms: <http://purl.org/dc/terms/> .
> @prefix foaf: <http://xmlns.com/foaf/0.1/> .
>
> oa:A1 foaf:name "Ada Lovelace"@en .
> oa:A2 foaf:name "Grace Hopper"@en .
> oa:W1 dcterms:creator oa:A1 ; schema:datePublished 2024 .
> oa:W2 dcterms:creator oa:A1 ; schema:datePublished 2024 .
> oa:W3 dcterms:creator oa:A1 ; schema:datePublished 2025 .
> oa:W4 dcterms:creator oa:A2 ; schema:datePublished 2025 .
> ```
> Write a `SELECT` query that returns each author with `>= 2` works, their distinct work count, and a deduplicated comma-separated list of publication years.
>
> **Expected Output:**
> ```text
> Ada Lovelace | 3 | 2024, 2025
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX schema: <https://schema.org/>
> PREFIX dcterms: <http://purl.org/dc/terms/>
> PREFIX foaf: <http://xmlns.com/foaf/0.1/>
>
> SELECT ?name (COUNT(DISTINCT ?w) AS ?works) (GROUP_CONCAT(DISTINCT STR(?yr); separator=", ") AS ?years)
> WHERE {
>   ?w dcterms:creator ?a ;
>      schema:datePublished ?yr .
>   ?a foaf:name ?name .
> }
> GROUP BY ?a ?name
> HAVING (COUNT(DISTINCT ?w) >= 2)
> ORDER BY DESC(?works)
> ```
>
> **Why it works:** `GROUP BY ?a ?name` satisfies SPARQL's strict projection rule, `HAVING` filters groups *after* aggregation (excluding Grace Hopper with 1 work), and `DISTINCT STR(?yr)` prevents `"2024, 2024, 2025"`.
>
> </details>

> [!exercise]
> **Lab 2: Bottom-Up Top-1 Subquery Before Label Joins**
>
> Using the same input graph, write a nested `SELECT` subquery that finds the single top author IRI (`LIMIT 1`) *first*, and only joins `foaf:name` in the outer query.
>
> **Expected Output:**
> ```text
> Ada Lovelace | 3
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX dcterms: <http://purl.org/dc/terms/>
> PREFIX foaf: <http://xmlns.com/foaf/0.1/>
>
> SELECT ?name ?works
> WHERE {
>   {
>     SELECT ?a (COUNT(DISTINCT ?w) AS ?works)
>     WHERE { ?w dcterms:creator ?a . }
>     GROUP BY ?a
>     ORDER BY DESC(?works)
>     LIMIT 1
>   }
>   ?a foaf:name ?name .
> }
> ```
>
> **Why it works:** SPARQL evaluates the inner `SELECT` bottom-up first, reducing the candidate set to 1 author IRI (`oa:A1`) before the outer query touches `foaf:name`.
>
> </details>

### Spot the Bug Challenge

An engineer wrote this leaderboard query, but it fails with a syntax error and would also inflate counts if a paper had multiple topics:

```sparql
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>

SELECT ?name (COUNT(?w) AS ?works)
WHERE {
  ?w dcterms:creator ?a ;
     dcterms:subject ?topic .
  ?a foaf:name ?name .
  FILTER(COUNT(?w) >= 5)
}
GROUP BY ?a
```

<details>
<summary>Fix &amp; Root Cause</summary>

```sparql
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>

SELECT ?name (COUNT(DISTINCT ?w) AS ?works)
WHERE {
  ?w dcterms:creator ?a ;
     dcterms:subject ?topic .
  ?a foaf:name ?name .
}
GROUP BY ?a ?name
HAVING (COUNT(DISTINCT ?w) >= 5)
```

**Root cause (3 bugs):**
1. `?name` is projected in `SELECT` without appearing in `GROUP BY ?a ?name`.
2. `COUNT(?w) >= 5` cannot sit inside `WHERE` (which filters pre-aggregation triples); it must move to `HAVING`.
3. `COUNT(?w)` without `DISTINCT` double-counts every work that has multiple `dcterms:subject` triples.

</details>

### What Breaks at 10x Scale? & Trace

At 10x scale (50M+ triples), joining heavy display literals (`foaf:name`, `schema:abstract`, `skos:prefLabel`) *before* `GROUP BY` and `LIMIT 10` forces the engine to materialize and sort millions of wide intermediate rows only to discard 99.99% of them.

```mermaid
flowchart LR
  FLAT["Flat Query: Join 500k Authors + Labels + Topics"] --> SORT["Sort 12M Wide Rows"]
  SORT --> SLICE["LIMIT 10 (Discards 99.999%)"]
  SUB["Inner Subquery: GROUP BY ?a -> LIMIT 10"] --> TEN["Only 10 Author IRIs"]
  TEN --> JOIN["Outer Query: Join foaf:name for 10 rows"]
```

**Execution Trace:**
1. Flat query expands `(author, work, topic, label)` across 500k authors into 12M rows.
2. Hash-aggregation and `ORDER BY` spill to disk (~45s latency).
3. **Fix:** Push `COUNT(DISTINCT ?w)`, `GROUP BY ?a`, `ORDER BY DESC(?works)`, and `LIMIT 10` into an inner `SELECT` subquery so the outer label join only runs on 10 IRIs.

### When to Use vs. When NOT to Use

| Construct | When to Use | When NOT to Use | Anti-Pattern |
| :--- | :--- | :--- | :--- |
| **`GROUP BY`** | Explicit aggregation over keys | Expecting implicit grouping like Cypher | Projecting `?name` in `SELECT` without listing it in `GROUP BY` |
| **`HAVING`** | Filtering aggregated groups (`COUNT`, `SUM`, `AVG`) | Filtering individual triples before grouping | Putting `COUNT(?x) >= 2` inside `WHERE` |
| **`GROUP_CONCAT`** | Compact comma-separated display lists | Passing structured lists to downstream code without parsing | Omitting `DISTINCT` when multi-valued joins fan out |
| **Nested `SELECT`** | Top-$N$ leaderboards before joining heavy labels | Simple 1-table counts with no extra joins | Joining all labels/descriptions *outside* `LIMIT` in a flat query |

### Explain Out Loud in 60s (Active Recall)

1. **Why does SPARQL require every non-aggregated `SELECT` variable to appear in `GROUP BY`?**
   <details>
   <summary>Model Answer</summary>
   SPARQL evaluates `GROUP BY` before `SELECT` projections. Once rows are collapsed into one group per key, any variable not in `GROUP BY` has no single defined value per group unless aggregated with `COUNT`, `SAMPLE`, or `GROUP_CONCAT`.
   </details>

2. **What is the difference between `WHERE` and `HAVING`?**
   <details>
   <summary>Model Answer</summary>
   `WHERE` filters individual triple-pattern solutions *before* grouping, whereas `HAVING` filters whole groups *after* `GROUP BY` and aggregate functions have been computed.
   </details>

3. **Why do nested `SELECT` subqueries speed up Top-$N$ queries?**
   <details>
   <summary>Model Answer</summary>
   SPARQL evaluates subqueries bottom-up first. Computing `GROUP BY`, `ORDER BY`, and `LIMIT N` inside the inner `SELECT` shrinks the intermediate result to $N$ IRIs before the outer query joins expensive labels or optional metadata.
   </details>

---

## Interview questions

> [!interview]
> **Why does wrapping `GROUP BY` + `ORDER BY` + `LIMIT 10` inside a nested `SELECT` subquery make top-N SPARQL queries orders of magnitude faster?**  
> SPARQL evaluates subqueries bottom-up. A flat query joins labels, names, and optional attributes for millions of entities before grouping and slicing `LIMIT 10`. A nested `SELECT` subquery aggregates only the structural IDs and reduces the intermediate set to 10 IRIs *before* the outer query joins display labels.

> [!interview]
> **What happens if you select `?authorName` alongside `COUNT(DISTINCT ?w)` while only grouping by `?a`, and how do you fix it?**  
> SPARQL rejects the query because every non-aggregated variable in `SELECT` must be in `GROUP BY` (evaluation order is `WHERE -> GROUP BY -> HAVING -> SELECT`). Fix it by adding `?authorName` to `GROUP BY ?a ?authorName` or wrapping it in `SAMPLE(?authorName)`.

> [!interview]
> **How do `WHERE` and `HAVING` differ in SPARQL aggregation queries?**  
> `WHERE` filters individual graph-pattern solutions *before* `GROUP BY` forms groups, and cannot contain aggregate functions. `HAVING` runs *after* `GROUP BY` to filter entire groups using aggregate expressions like `HAVING (COUNT(DISTINCT ?w) >= 2)`.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question Aggregation, GROUP BY, HAVING & Subqueries Quiz](/practice/quizzes/kg-sparql-aggregation-grouping-subqueries/).

<details>
<summary><strong>1. What happens in SPARQL if you write <code>SELECT ?a ?name (COUNT(?w) AS ?c)</code> with <code>GROUP BY ?a</code> (omitting <code>?name</code>)?</strong></summary>

**Invalid query** — every non-aggregated projected variable in `SELECT` must appear in `GROUP BY` (or be wrapped in an aggregate like `SAMPLE(?name)`).
</details>

<details>
<summary><strong>2. Which SPARQL aggregate joins multiple string values into one delimited string?</strong></summary>

**`GROUP_CONCAT`** — e.g., `(GROUP_CONCAT(DISTINCT STR(?yr); separator=", ") AS ?years)`.
</details>

<details>
<summary><strong>3. In what order does SPARQL evaluate a nested <code>SELECT</code> subquery?</strong></summary>

**Bottom-up** — the inner subquery is evaluated first, and its projected bindings are joined with the outer `WHERE` patterns.
</details>

---

> [!cheatsheet] Aggregation, GROUP BY & Subqueries — Master Cheat Sheet
> ### 1. Evaluation Pipeline
> `WHERE` → `GROUP BY` → `HAVING` → `SELECT (expr AS ?alias)` → `ORDER BY` → `LIMIT`
>
> ### 2. Essential Aggregates
> - **`COUNT(DISTINCT ?w)`** — Deduplicated count across fan-out joins
> - **`GROUP_CONCAT(DISTINCT STR(?x); separator=", ")`** — Delimited string list
> - **`SAMPLE(?label)`** — Pick one representative value per group
>
> ### 3. Verification Checklist
> - [ ] Every non-aggregated `SELECT` variable is listed in `GROUP BY` (or wrapped in `SAMPLE`)
> - [ ] Aggregate filters use `HAVING (...)`, not `WHERE`
> - [ ] Top-N queries push `GROUP BY` + `ORDER BY` + `LIMIT` into an inner `SELECT` subquery
> - [ ] `COUNT` and `GROUP_CONCAT` include `DISTINCT` when joins can fan out

---

## Guided Project Update
- **Added:** `src/m5_aggregates.py` computing top productive OpenAlex authors via bottom-up nested `SELECT` + `HAVING` + `GROUP_CONCAT`.

---

## Summary
1. Every non-aggregated `SELECT` variable must be listed in `GROUP BY`.
2. Use `HAVING` to filter grouped aggregates and `GROUP_CONCAT(DISTINCT ...)` for delimited lists.
3. Use nested `SELECT` subqueries to `LIMIT` top entities before joining extra labels.

---

## Glossary
- **`GROUP_CONCAT`:** A SPARQL aggregate function concatenating grouped string values with an optional `separator`.
- **`HAVING`:** A SPARQL clause filtering groups *after* `GROUP BY` and aggregation.

---

## Next Lesson
In [Lesson 5.5: Federated SPARQL Queries (`SERVICE`) and Querying Wikidata](../05-federated-sparql-and-wikidata/README.md), you will join your local OpenAlex graph with **live Wikidata** in a single query!

---

## Further Reading
- [SPARQL 1.1: Aggregates & Subqueries](https://www.w3.org/TR/sparql11-query/#aggregates) — W3C Recommendation
