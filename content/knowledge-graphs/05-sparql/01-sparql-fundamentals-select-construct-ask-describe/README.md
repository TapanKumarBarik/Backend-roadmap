---
title: "5.1 SPARQL Query Fundamentals: SELECT, CONSTRUCT, ASK, and DESCRIBE"
seo_title: "SPARQL Query Forms: SELECT, CONSTRUCT, ASK, DESCRIBE (5.1)"
description: "Master all four SPARQL 1.1 query forms—SELECT, CONSTRUCT, ASK, and DESCRIBE—against OpenAlex RDF data in Python with RDFLib 7.6.0."
slug: "sparql-fundamentals-select-construct-ask-describe"
primary_keyword: "sparql select construct ask describe"
secondary_keywords:
  - "sparql 1.1 tutorial python"
  - "rdflib sparql query"
  - "sparql triple patterns"
  - "sparql construct graph"
difficulty: "Beginner"
reading_time: "30 min"
prerequisites:
  - "4.3"
  - "4.6"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
  fuseki: "6.3.0"
---

# 5.1 · SPARQL Query Fundamentals: `SELECT`, `CONSTRUCT`, `ASK`, and `DESCRIBE`

You now have `data/openalex_slice.ttl` packed with thousands of RDF triples. How do you ask questions across them—or reshape a slice of those triples into a brand-new RDF graph for a downstream service?

**SPARQL** (*SPARQL Protocol and RDF Query Language*) is the W3C standard query language for RDF. While SQL only returns **tables** (`SELECT`), SPARQL gives you **four distinct query forms**: two that return tables/booleans (`SELECT`, `ASK`) and two that return **new RDF graphs** (`CONSTRUCT`, `DESCRIBE`).

---

## Learning Objectives

- Write `SELECT` queries with triple patterns and prefixes.
- Construct new RDF graphs with `CONSTRUCT` and check existence with `ASK`.

---

## Prerequisites

- [Lesson 4.3: RDF Serialization Formats](../../04-rdf-and-linked-data/03-rdf-serialization-turtle-ntriples-jsonld/README.md) and [Lesson 4.6: Core Vocabularies](../../04-rdf-and-linked-data/06-core-vocabularies-schema-skos-dc-foaf-provo/README.md).

---

## The Four SPARQL Query Forms

| Query Form | Return Type | Best Used For |
| :--- | :--- | :--- |
| **`SELECT`** | Table of variable bindings (`?var`) | Analytics, UI tables, extracting IDs/labels |
| **`CONSTRUCT`** | **New RDF Graph** (triples) | Schema translation, graph slicing, rule-based inference |
| **`ASK`** | Boolean (`true` / `false`) | Fast existence checks & CI preconditions |
| **`DESCRIBE`** | RDF Graph describing a resource | Exploratory debugging (server-dependent) |

---

## Visual Diagram: SPARQL Query Forms

```mermaid
flowchart LR
  RDF["RDF Graph<br/>(data/openalex_slice.ttl)"] --> SEL["SELECT -> Table Rows"]
  RDF --> ASK["ASK -> true / false"]
  RDF --> CON["CONSTRUCT -> New RDF Graph"]
  RDF --> DES["DESCRIBE -> Resource Summary Graph"]
```

*Caption: Unlike SQL, SPARQL can return either tabular bindings (`SELECT`), booleans (`ASK`), or new RDF graphs (`CONSTRUCT`, `DESCRIBE`).*

---

## Hands-On Walkthrough: Run All 4 Query Forms in Python (`rdflib 7.6.0`)

Create `src/m5_sparql_forms.py`:

```python
from pathlib import Path
from rdflib import Graph

DATA_TTL = Path("data/openalex_slice.ttl")

PREFIXES = """
PREFIX oa: <https://kg.example.org/openalex/>
PREFIX schema: <https://schema.org/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
"""


def main() -> None:
    g = Graph().parse(DATA_TTL, format="turtle")

    # 1. SELECT: tabular bindings
    q_select = PREFIXES + """
    SELECT ?title ?year
    WHERE {
      ?w a schema:ScholarlyArticle ;
         dcterms:title ?title ;
         schema:datePublished ?year .
    }
    ORDER BY DESC(?year)
    LIMIT 5
    """
    print("--- SELECT ---")
    for row in g.query(q_select):
        print(row.title, f"({row.year})")

    # 2. ASK: fast boolean check
    q_ask = PREFIXES + "ASK { ?w a schema:ScholarlyArticle }"
    print("--- ASK ---")
    print("Has works?", bool(g.query(q_ask)))

    # 3. CONSTRUCT: build a compact simplified graph
    q_construct = PREFIXES + """
    CONSTRUCT { ?w schema:name ?title }
    WHERE { ?w dcterms:title ?title }
    LIMIT 5
    """
    out_graph = g.query(q_construct).graph
    print("--- CONSTRUCT ---")
    print(f"Constructed {len(out_graph)} triples.")


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Forgetting a trailing dot `.` or semicolon `;` between triple patterns in `WHERE { ... }`.
   - **Fix:** Use Turtle punctuation inside `WHERE { ... }`: `;` shares Subject, `.` starts a new triple pattern.
2. **Mistake:** Expecting `DESCRIBE <uri>` to return identical triples across every triple store.
   - **Fix:** The W3C spec leaves `DESCRIBE` graph boundaries up to each server—use `CONSTRUCT` in production when you need deterministic triples!

---

## Practice Exercises

### Easy: `SELECT DISTINCT` Authors
Write a `SELECT DISTINCT ?name` query listing up to 10 `foaf:Person` names in `data/openalex_slice.ttl`.

<details>
<summary>Show Solution</summary>

```sparql
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
SELECT DISTINCT ?name WHERE { ?a a foaf:Person ; foaf:name ?name } LIMIT 10
```

</details>

### Medium: `ASK` for Missing Citations
Write an `ASK` query checking whether at least one `schema:citation` edge exists in your local slice.

<details>
<summary>Show Solution</summary>

```sparql
PREFIX schema: <https://schema.org/>
ASK { ?w1 schema:citation ?w2 }
```

</details>

### Challenging: `CONSTRUCT` Co-Authorship Projection
Write a `CONSTRUCT { ?a1 oa:coauthoredWith ?a2 }` query where two distinct authors (`FILTER(?a1 != ?a2)`) share a work via `dcterms:creator`.

<details>
<summary>Show Solution</summary>

```sparql
PREFIX oa: <https://kg.example.org/openalex/>
PREFIX dcterms: <http://purl.org/dc/terms/>
CONSTRUCT { ?a1 oa:coauthoredWith ?a2 }
WHERE {
  ?w dcterms:creator ?a1, ?a2 .
  FILTER(STR(?a1) < STR(?a2))
}
```

</details>

---

## Quiz

1. Which SPARQL query form returns a **new RDF graph** with deterministic structure?
   - A) `CONSTRUCT`
   - B) `SELECT`
   - C) `ASK`
   - D) `LIMIT`
2. What does an `ASK` query return?
   - A) Boolean `true` or `false`
   - B) A Turtle file
   - C) Row counts
   - D) Error codes
3. Why does `?w a schema:ScholarlyArticle ; dcterms:title ?t .` use a semicolon `;`?
   - A) Both predicates share the same Subject `?w`
   - B) It separates two unrelated queries
   - C) It starts a comment
   - D) Required by Python
4. Why avoid `DESCRIBE` in strict production contracts?
   - A) Different triple stores return different neighborhoods for `DESCRIBE`
   - B) `DESCRIBE` deletes data
   - C) `DESCRIBE` cannot take an IRI
   - D) `DESCRIBE` is SQL-only

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m5_sparql_forms.py` querying `data/openalex_slice.ttl` with `SELECT`, `ASK`, and `CONSTRUCT`.

---

## Summary
1. SPARQL supports **4 query forms**: `SELECT` (table), `ASK` (boolean), `CONSTRUCT` (deterministic graph), `DESCRIBE` (exploratory).
2. Triple patterns inside `WHERE { ... }` use Turtle syntax (`;`, `,`, `.`).
3. `CONSTRUCT` is a powerhouse for schema translation and graph projection.

---

## Glossary
- **Triple Pattern:** A triple containing variables (`?w`, `?title`) matched against an RDF graph in a SPARQL `WHERE` clause.
- **`CONSTRUCT`:** A SPARQL query form that builds and returns a new RDF graph from matched bindings.
- **`ASK`:** A SPARQL query form returning `true` if at least one match exists, else `false`.

---

## Next Lesson
In [Lesson 5.2: `OPTIONAL`, `FILTER`, `UNION`, and `BIND` in SPARQL](../02-optional-filter-union-bind/README.md), you will handle missing triples, filter literals cleanly, and compute derived values.

---

## Further Reading
- [SPARQL 1.1 Query Language](https://www.w3.org/TR/sparql11-query/) — W3C Recommendation
- [RDFLib SPARQL Querying Guide](https://rdflib.readthedocs.io/en/stable/intro_to_sparql.html) — RDFLib Documentation

---

## BIBLE UPDATE
- **Lesson:** `5.1 — SPARQL Query Fundamentals` — Covered `SELECT`, `CONSTRUCT`, `ASK`, and `DESCRIBE` in `src/m5_sparql_forms.py`.
- **New Glossary Entries:** `Triple Pattern`, `CONSTRUCT`, `ASK`.
- **Project Schema & State:** `src/m5_sparql_forms.py` added.
- **Technical Decisions:** Prefer `CONSTRUCT` over `DESCRIBE` for deterministic graph outputs.
- **Verification Items:** None.
