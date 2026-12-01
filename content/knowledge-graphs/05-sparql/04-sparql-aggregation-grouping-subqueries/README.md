# 5.4 · Aggregation, `GROUP BY`, `HAVING`, and Subqueries in SPARQL

Unlike Cypher's implicit grouping, SPARQL uses explicit SQL-like **`GROUP BY`** and **`HAVING`** clauses—plus **`GROUP_CONCAT`** (SPARQL's equivalent of Cypher's `collect()`, joining strings with a delimiter) and **nested `SELECT` subqueries** for top-N filtering before joining extra labels.

---

## Learning Objectives

- Compute `COUNT`, `SUM`, `AVG`, and `GROUP_CONCAT` over RDF datasets.
- Enforce SPARQL's strict `GROUP BY` projection rules and filter groups with `HAVING`.
- Optimize analytical query shapes using bottom-up nested `SELECT` subqueries.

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

## Quiz

1. What happens in SPARQL if you write `SELECT ?a ?name (COUNT(?w) AS ?c)` with `GROUP BY ?a` (omitting `?name`)?
   - A) Invalid query—every non-aggregated projected variable must be in `GROUP BY`
   - B) It groups by `?name` automatically
   - C) `?name` becomes `null`
   - D) Returns 1 row
2. Which SPARQL aggregate joins multiple string values into one delimited string?
   - A) `GROUP_CONCAT`
   - B) `collect()`
   - C) `STRING_JOIN`
   - D) `MERGE`
3. In what order does SPARQL evaluate a nested `SELECT` subquery?
   - A) Bottom-up (inner subquery first, then joined with outer patterns)
   - B) Top-down
   - C) Random
   - D) Only after `LIMIT`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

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
