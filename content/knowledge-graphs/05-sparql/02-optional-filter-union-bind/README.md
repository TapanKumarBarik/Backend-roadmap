---
title: "5.2 OPTIONAL, FILTER, UNION, and BIND in SPARQL"
seo_title: "SPARQL OPTIONAL, FILTER, UNION & BIND (Lesson 5.2)"
description: "Handle sparse RDF graphs with OPTIONAL, filter strings/dates with FILTER, merge alternative patterns with UNION, and compute values with BIND."
slug: "optional-filter-union-bind"
primary_keyword: "sparql optional filter union bind"
secondary_keywords:
  - "sparql optional filter trap"
  - "sparql regex langmatches"
  - "sparql bind coalesce"
difficulty: "Beginner"
reading_time: "30 min"
prerequisites:
  - "5.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
---

# 5.2 · `OPTIONAL`, `FILTER`, `UNION`, and `BIND` in SPARQL

Just like Cypher's `OPTIONAL MATCH`, RDF graphs frequently have missing properties—a paper might lack a `schema:datePublished` year or a `dcterms:subject` topic. In SPARQL, **`OPTIONAL`** keeps unmatched rows, **`FILTER`** applies expressions (`>=`, `REGEX`, `LANG`, `BOUND`), **`UNION`** combines alternative graph patterns, and **`BIND`** computes new variables cleanly.

---

## Learning Objectives

- Handle missing triples using `OPTIONAL` and filter values with `FILTER` / `REGEX`.
- Combine heterogeneous graph patterns with `UNION` and derive variables with `BIND`.

---

## Prerequisites

- [Lesson 5.1: SPARQL Query Fundamentals](../01-sparql-fundamentals-select-construct-ask-describe/README.md).

---

## Visual Diagram: The `OPTIONAL` + `FILTER` Scoping Trap

```mermaid
flowchart LR
  W["?w (Article)"] --> OPT["OPTIONAL { ?w schema:datePublished ?yr .<br/>FILTER(?yr >= 2024) }"]
  OPT -->|"2025"| K1["Kept with ?yr = 2025"]
  OPT -->|"No date"| K2["Kept with ?yr = unbound"]
  W -.->|"TRAP: FILTER(?yr >= 2024) OUTSIDE OPTIONAL"| DROP["Unbound ?yr FAILS filter -> Row Dropped!"]
```

*Caption: Put `FILTER`s on optional variables **inside** the `OPTIONAL { ... }` block (or guard with `!BOUND(?yr)`) so rows missing the optional triple aren't dropped.*

---

## Hands-On Walkthrough: Sparse Filtering & `BIND` in Python

Create `src/m5_optional_filter.py`:

```python
from pathlib import Path
from rdflib import Graph

g = Graph().parse(Path("data/openalex_slice.ttl"), format="turtle")

QUERY = """
PREFIX schema: <https://schema.org/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>

SELECT ?title ?displayYear ?topicLabel
WHERE {
  ?w a schema:ScholarlyArticle ;
     dcterms:title ?title .
  OPTIONAL {
    ?w schema:datePublished ?yr .
    FILTER(?yr >= 2023)
  }
  OPTIONAL {
    ?w dcterms:subject/skos:prefLabel ?topicLabel .
  }
  BIND(COALESCE(STR(?yr), "Pre-2023 or Unknown") AS ?displayYear)
  FILTER(REGEX(?title, "graph", "i"))
}
LIMIT 10
"""

if __name__ == "__main__":
    for row in g.query(QUERY):
        print(row.title, "|", row.displayYear, "|", row.topicLabel)
```

---

## Common Mistakes

1. **Mistake:** Putting `FILTER(?yr >= 2023)` *outside* `OPTIONAL { ... }` when `?yr` might be unbound.
   - **Fix:** Place `FILTER` inside `OPTIONAL { ... }` or check `FILTER(!BOUND(?yr) || ?yr >= 2023)`.
2. **Mistake:** Using `||` in `WHERE` instead of `UNION` for two completely different triple patterns (`{ ?w dcterms:title ?t } UNION { ?w schema:name ?t }`).

---

## Practice Exercises

### Easy: Filter by Language Tag
Filter `?title` to English-only literals using `FILTER(LANGMATCHES(LANG(?title), "en"))`.

<details>
<summary>Show Solution</summary>

`FILTER(LANGMATCHES(LANG(?title), "en"))` handles `"en"`, `"en-US"`, `"EN"` cleanly.

</details>

### Medium: `UNION` Title Fallback
Match either `dcterms:title` OR `schema:name` into `?label` using `UNION`.

<details>
<summary>Show Solution</summary>

```sparql
{ ?w dcterms:title ?label } UNION { ?w schema:name ?label }
```

</details>

### Challenging: `FILTER NOT EXISTS` Anti-Pattern
Find all articles in `data/openalex_slice.ttl` that have **no** `schema:citation` links.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?title WHERE {
  ?w a schema:ScholarlyArticle ; dcterms:title ?title .
  FILTER NOT EXISTS { ?w schema:citation ?other }
}
```

</details>

---

## Quiz

1. What happens if `FILTER(?x > 5)` runs *outside* `OPTIONAL { ... ?x }` when `?x` is unbound?
   - A) The filter evaluates to error/false and drops the row
   - B) `?x` defaults to `6`
   - C) The row is kept with `null`
   - D) Syntax error
2. Which keyword computes a new variable from an expression in SPARQL?
   - A) `BIND(expr AS ?var)`
   - B) `SET ?var = expr`
   - C) `LET ?var := expr`
   - D) `AS` alone
3. How do you test whether a variable is unbound in SPARQL?
   - A) `!BOUND(?var)`
   - B) `?var == None`
   - C) `?var IS NULL`
   - D) `EMPTY(?var)`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m5_optional_filter.py` handling sparse publication dates, regex title filtering, and `COALESCE` labels.

---

## Summary
1. Use `OPTIONAL` for missing triples and keep its `FILTER`s inside the `OPTIONAL` block.
2. Use `UNION` to combine alternative graph shapes.
3. Use `BIND` + `COALESCE` for derived display values.

---

## Glossary
- **`OPTIONAL`:** A SPARQL left-join block preserving outer matches even when inner triples are absent.
- **`BIND`:** A SPARQL clause assigning the result of an expression to a new variable (`BIND(expr AS ?v)`).
- **`BOUND(?v)`:** A SPARQL boolean function returning `true` if `?v` is bound to a value.

---

## Next Lesson
In [Lesson 5.3: SPARQL Property Paths (`+`, `*`, `/`, `^`)](../03-sparql-property-paths/README.md), you will traverse multi-hop SKOS hierarchies and inverse citation edges in one line.

---

## Further Reading
- [SPARQL 1.1: Optional, Union, Filter, Bind](https://www.w3.org/TR/sparql11-query/) — W3C Recommendation

---

## BIBLE UPDATE
- **Lesson:** `5.2 — OPTIONAL, FILTER, UNION, BIND` — Covered sparse RDF querying and `OPTIONAL`+`FILTER` scoping in `src/m5_optional_filter.py`.
- **New Glossary Entries:** `OPTIONAL`, `BIND`, `BOUND(?v)`.
- **Project Schema & State:** `src/m5_optional_filter.py` added.
- **Technical Decisions:** Keep `FILTER`s on optional variables inside `OPTIONAL { ... }`.
- **Verification Items:** None.
