---
title: "5.4 Aggregation, GROUP BY, HAVING, and Subqueries in SPARQL"
seo_title: "SPARQL GROUP BY, HAVING & Subqueries (Lesson 5.4)"
description: "Compute COUNT, SUM, AVG, GROUP_CONCAT, HAVING filters, and nested SELECT subqueries in SPARQL 1.1 with Python RDFLib."
slug: "sparql-aggregation-grouping-subqueries"
primary_keyword: "sparql group by having subqueries"
secondary_keywords:
  - "sparql count distinct"
  - "sparql group_concat"
  - "sparql nested select"
difficulty: "Intermediate"
reading_time: "30 min"
prerequisites:
  - "5.2"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
---

# 5.4 · Aggregation, `GROUP BY`, `HAVING`, and Subqueries in SPARQL

Unlike Cypher's implicit grouping, SPARQL uses explicit SQL-like **`GROUP BY`** and **`HAVING`** clauses—plus **`GROUP_CONCAT`** (SPARQL's equivalent of Cypher's `collect()`, joining strings with a delimiter) and **nested `SELECT` subqueries** for top-N filtering before joining extra labels.

---

## Learning Objectives

- Compute `COUNT`, `SUM`, `AVG`, and `GROUP_CONCAT` over RDF datasets.
- Optimize query shapes using nested `SELECT` subqueries.

---

## Prerequisites

- [Lesson 5.2: `OPTIONAL`, `FILTER`, `UNION`, `BIND`](../02-optional-filter-union-bind/README.md).

---

## Visual Diagram: Nested Subquery Evaluation Order

```mermaid
flowchart LR
  SUB["Inner Subquery (Bottom-Up):<br/>GROUP BY ?author -> Top 5 by ?works"] --> OUT["Outer Query:<br/>Join ?author foaf:name & titles"]
```

*Caption: SPARQL evaluates nested `SELECT` subqueries bottom-up first, shrinking intermediate rows before fetching extra labels.*

---

## Hands-On Walkthrough: Top Authors via Nested Subquery in Python

Create `src/m5_aggregates.py`:

```python
from pathlib import Path
from rdflib import Graph

g = Graph().parse(Path("data/openalex_slice.ttl"), format="turtle")

QUERY = """
PREFIX schema: <https://schema.org/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>

SELECT ?authorName ?works (GROUP_CONCAT(DISTINCT ?yr; separator=", ") AS ?years)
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

if __name__ == "__main__":
    for row in g.query(QUERY):
        print(row.authorName, "| works:", row.works, "| years:", row.years)
```

---

## Common Mistakes

1. **Mistake:** Selecting a non-aggregated variable in `SELECT` without listing it in `GROUP BY` (SPARQL throws a syntax/semantics error!).
   - **Fix:** Every non-aggregated `SELECT` variable must appear in `GROUP BY`.
2. **Mistake:** Using `GROUP_CONCAT(?x)` without `DISTINCT` when multiple triples produce duplicates.

---

## Practice Exercises

### Easy: Works per Year
Count `DISTINCT ?w` grouped by `?yr` (`schema:datePublished`), ordered descending by year.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?yr (COUNT(DISTINCT ?w) AS ?works)
WHERE { ?w schema:datePublished ?yr }
GROUP BY ?yr ORDER BY DESC(?yr)
```

</details>

### Medium: `HAVING` Filter
Filter the works-per-year query to only years with `>= 5` works.

<details>
<summary>Show Solution</summary>

Add `HAVING (COUNT(DISTINCT ?w) >= 5)` after `GROUP BY ?yr`.

</details>

### Challenging: Top 5 Cited Works + Co-Author List
Use a nested subquery to pick the 5 works with most incoming `^schema:citation` links, then `GROUP_CONCAT` their authors' `foaf:name`s in the outer query.

<details>
<summary>Show Solution</summary>

Inner `SELECT ?w (COUNT(DISTINCT ?c) AS ?cites) ... GROUP BY ?w ORDER BY DESC(?cites) LIMIT 5`, outer joins `?w dcterms:creator/foaf:name ?name` with `GROUP_CONCAT(DISTINCT ?name; separator="; ")`.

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

---

## BIBLE UPDATE
- **Lesson:** `5.4 — Aggregation, GROUP BY, HAVING, Subqueries` — Covered `COUNT(DISTINCT)`, `GROUP_CONCAT`, `HAVING`, and nested `SELECT` in `src/m5_aggregates.py`.
- **New Glossary Entries:** `GROUP_CONCAT`, `HAVING`.
- **Project Schema & State:** `src/m5_aggregates.py` added.
- **Technical Decisions:** Use bottom-up subqueries to shrink candidate sets before fetching labels.
- **Verification Items:** None.
