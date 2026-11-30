---
title: "5.3 SPARQL Property Paths (+, *, /, ^) for Hierarchy and Citation Traversal"
seo_title: "SPARQL Property Paths (+, *, /, ^) Tutorial (Lesson 5.3)"
description: "Traverse arbitrary-depth SKOS hierarchies, chained predicates (/), and inverse edges (^) in SPARQL 1.1—and compare them to Cypher paths."
slug: "sparql-property-paths"
primary_keyword: "sparql property paths"
secondary_keywords:
  - "sparql skos broader+"
  - "sparql inverse path"
  - "sparql vs cypher paths"
difficulty: "Intermediate"
reading_time: "30 min"
prerequisites:
  - "5.1"
  - "3.4"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
---

# 5.3 · SPARQL Property Paths (`+`, `*`, `/`, `^`) for Hierarchy and Citation Traversal

In Lesson 3.4, you used Cypher's `[:BROADER_THAN*0..4]` to walk up a topic hierarchy. SPARQL 1.1 gives you an equally expressive—and regex-like—tool called **Property Paths**:

- `skos:broader+` — **one or more** `skos:broader` hops.
- `skos:broader*` — **zero or more** hops (includes the node itself!).
- `dcterms:subject/skos:broader*` — **sequence path** (`/`): follow `dcterms:subject`, then 0+ `skos:broader` hops!
- `^schema:citation` — **inverse path** (`^`): traverse an edge *backwards* (find works that cite `?w`)!

---

## Learning Objectives

- Traverse `skos:broader+` topic trees and inverse paths (`^schema:citation`).
- Compare SPARQL property paths with Cypher variable-length paths.

---

## Prerequisites

- [Lesson 3.4: Cypher Variable-Length Paths](../../03-cypher-and-graph-querying/04-variable-length-paths-and-shortest-path/README.md) and [Lesson 5.1](../01-sparql-fundamentals-select-construct-ask-describe/README.md).

---

## Property Path Operators vs. Cypher

| Operator | Meaning | SPARQL Example | Cypher Equivalent |
| :--- | :--- | :--- | :--- |
| `/` | Sequence | `dcterms:subject/skos:broader` | `-[:HAS_TOPIC]->()-[:BROADER_THAN]->` |
| `^` | Inverse direction | `?cited ^schema:citation ?citer` | `(cited)<-[:CITES]-(citer)` |
| `+` | 1 or more hops | `skos:broader+` | `[:BROADER_THAN*1..]` |
| `*` | 0 or more hops | `skos:broader*` | `[:BROADER_THAN*0..]` |
| `?` | 0 or 1 hop | `skos:broader?` | `[:BROADER_THAN*0..1]` |
| `\|` | Alternative | `dcterms:title\|schema:name` | `[:TITLE\|NAME]` |

---

## Visual Diagram: Sequence + Inverse Property Paths

```mermaid
flowchart LR
  W1["Work 1"] -->|"dcterms:subject / skos:broader*"| ANC["Ancestor Concept"]
  W2["Citing Work"] -->|"schema:citation"| W1
  W1 -.->|"^schema:citation (Inverse)"| W2
```

*Caption: `/` chains predicates without intermediate variables, while `^` traverses incoming edges in reverse.*

---

## Hands-On Walkthrough: SKOS Rollup & Inverse Citations in Python

Create `src/m5_property_paths.py`:

```python
from pathlib import Path
from rdflib import Graph

g = Graph().parse(Path("data/openalex_slice.ttl"), format="turtle")

QUERY = """
PREFIX schema: <https://schema.org/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>

SELECT ?title ?ancestorLabel (COUNT(DISTINCT ?citer) AS ?inCitations)
WHERE {
  ?w a schema:ScholarlyArticle ;
     dcterms:title ?title ;
     dcterms:subject/skos:broader* ?ancestor .
  ?ancestor skos:prefLabel ?ancestorLabel .
  OPTIONAL { ?w ^schema:citation ?citer . }
}
GROUP BY ?w ?title ?ancestorLabel
LIMIT 15
"""

if __name__ == "__main__":
    for row in g.query(QUERY):
        print(row.title, "->", row.ancestorLabel, "| in-citations:", row.inCitations)
```

---

## Common Mistakes

1. **Mistake:** Expecting SPARQL `*` / `+` to return the full path object (node list) like Cypher `p = (a)-[*]->(b)`.
   - **Fix:** SPARQL 1.1 property paths only match reachability (`?start` to `?end`), not path length or intermediate nodes. Use Cypher or fixed-hop patterns when you need exact hop counts.

---

## Practice Exercises

### Easy: Inverse Creator Query
Find all works for an author using `^dcterms:creator` starting from `?author`.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?authorName ?title WHERE {
  ?a foaf:name ?authorName ; ^dcterms:creator/dcterms:title ?title .
} LIMIT 10
```

</details>

### Medium: Alternative Title Predicates
Use `dcterms:title|schema:name` to fetch labels uniformly across mixed schemas.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?title WHERE { ?w (dcterms:title|schema:name) ?title } LIMIT 10
```

</details>

### Challenging: 2-Hop Citation Reachability
Find works reachable in 1 or 2 `schema:citation` hops (`schema:citation/schema:citation?`) from a seed work without self-loops.

<details>
<summary>Show Solution</summary>

```sparql
SELECT DISTINCT ?targetTitle WHERE {
  ?seed a schema:ScholarlyArticle ;
        schema:citation/schema:citation? ?target .
  ?target dcterms:title ?targetTitle .
  FILTER(?seed != ?target)
} LIMIT 20
```

</details>

---

## Quiz

1. What does `skos:broader*` match?
   - A) Zero or more `skos:broader` hops (including the starting concept itself)
   - B) Exactly one hop
   - C) Inverse hops
   - D) Alternative predicates
2. What does `^schema:citation` do?
   - A) Traverses `schema:citation` in the reverse direction (object → subject)
   - B) Deletes citations
   - C) Squares a number
   - D) Raises an error
3. Key difference between SPARQL 1.1 property paths and Cypher `p = (a)-[*1..4]->(b)`?
   - A) SPARQL 1.1 property paths test endpoint reachability and do not bind a path variable `p`
   - B) Cypher has no variable-length paths
   - C) SPARQL paths only support 1 hop
   - D) They are identical

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m5_property_paths.py` rolling up OpenAlex topics (`dcterms:subject/skos:broader*`) and counting inverse citations (`^schema:citation`).

---

## Summary
1. `/` chains predicates; `^` reverses direction; `+`, `*`, `?` match 1+, 0+, 0–1 hops; `|` matches alternatives.
2. SPARQL 1.1 property paths match endpoint reachability (unlike Cypher path objects).

---

## Glossary
- **Property Path:** A regular-expression-like path pattern in SPARQL 1.1 (`+`, `*`, `?`, `/`, `^`, `|`) matching multi-hop or inverse connections.

---

## Next Lesson
In [Lesson 5.4: Aggregation, `GROUP BY`, `HAVING`, and Subqueries in SPARQL](../04-sparql-aggregation-grouping-subqueries/README.md), you will compute analytical summaries and nested `SELECT` subqueries in SPARQL.

---

## Further Reading
- [SPARQL 1.1: Property Paths](https://www.w3.org/TR/sparql11-query/#propertypaths) — W3C Recommendation

---

## BIBLE UPDATE
- **Lesson:** `5.3 — SPARQL Property Paths` — Covered `+`, `*`, `/`, `^`, `|` in `src/m5_property_paths.py` and compared with Cypher paths.
- **New Glossary Entries:** `Property Path`.
- **Project Schema & State:** `src/m5_property_paths.py` added.
- **Technical Decisions:** None.
- **Verification Items:** None.
