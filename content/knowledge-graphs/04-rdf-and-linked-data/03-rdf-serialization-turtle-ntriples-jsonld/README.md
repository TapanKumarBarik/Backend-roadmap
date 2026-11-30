---
title: "4.3 RDF Serialization Formats: Turtle, N-Triples, and JSON-LD"
seo_title: "RDF Formats: Turtle vs N-Triples vs JSON-LD (Lesson 4.3)"
description: "Author and convert Turtle, N-Triples, and JSON-LD (@context, @id, @type) in Python with RDFLib 7.6.0, and know when to use each format."
slug: "rdf-serialization-turtle-ntriples-jsonld"
primary_keyword: "turtle vs json-ld vs n-triples"
secondary_keywords:
  - "json-ld @context @id @type"
  - "rdflib serialize json-ld"
  - "rdf serialization formats"
difficulty: "Beginner"
reading_time: "35 min"
prerequisites:
  - "4.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
---

# 4.3 · RDF Serialization Formats: Turtle, N-Triples, and JSON-LD

All RDF serialization formats express **the exact same underlying graph of triples**—just like Python `dict`s can be saved as JSON, YAML, or TOML. Choosing the right format matters in engineering: **Turtle** is best for humans and Git; **N-Triples** is best for streaming 100 million lines; and **JSON-LD** lets REST APIs and websites serve valid JSON that is *simultaneously* a valid RDF Knowledge Graph!

---

## Learning Objectives

- Author and validate Turtle (`.ttl`) and JSON-LD (`@context`, `@id`, `@type`) documents.
- Choose between Turtle, N-Triples, and JSON-LD for APIs vs. bulk loads.

---

## Prerequisites

- [Lesson 4.1: RDF Fundamentals](../01-rdf-fundamentals-triples-iris-literals-blanks/README.md).

---

## Formats Compared

| Format | Extension | Readability | Streaming / `split()` Safe? | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Turtle** | `.ttl` | High (`;`, `,`, `@prefix`) | No | Ontologies, Git diffs, human authoring |
| **N-Triples** | `.nt` | Low (full IRIs per line) | **Yes** (1 triple/line) | Big-data Spark/ETL bulk loads |
| **JSON-LD** | `.jsonld` | High (standard JSON + `@context`) | No | REST APIs, web SEO (`schema.org`), JS/Python apps |
| **RDF/XML** | `.rdf` | Low (verbose XML) | No | Legacy tooling only |

---

## Visual Diagram: One Graph, Multiple Serializations

```mermaid
flowchart LR
  TTL["Turtle (.ttl)<br/>Human & Git Friendly"] <-->|"Parse / Serialize"| MEM["RDFLib Graph<br/>{(S, P, O)} Set"]
  MEM <-->|"Line-by-Line Streaming"| NT["N-Triples (.nt)"]
  MEM <-->|"Web APIs & schema.org"| JLD["JSON-LD (.jsonld)<br/>@context + @id + @type"]
```

*Caption: Every RDF serialization encodes the exact same underlying set of triples, allowing lossless round-trips via RDFLib.*

---

## Hands-On Walkthrough: Convert Between Turtle, N-Triples & JSON-LD in Python

Create `src/m4_formats.py`:

```python
import json
from rdflib import Graph

TURTLE_SAMPLE = """
@prefix oa: <https://kg.example.org/openalex/> .
@prefix schema: <https://schema.org/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

oa:W1 a schema:ScholarlyArticle ;
    schema:name "GraphRAG Survey"@en ;
    schema:datePublished "2025"^^xsd:integer ;
    schema:author oa:A1 .

oa:A1 a schema:Person ;
    schema:name "Ada Lovelace"@en .
"""

CONTEXT = {
    "oa": "https://kg.example.org/openalex/",
    "schema": "https://schema.org/",
    "name": "schema:name",
    "datePublished": "schema:datePublished",
    "author": {"@id": "schema:author", "@type": "@id"},
}


def main() -> None:
    g = Graph().parse(data=TURTLE_SAMPLE, format="turtle")
    print("--- N-Triples (1 triple per line) ---")
    print(g.serialize(format="nt"))

    print("--- JSON-LD (API-ready) ---")
    jsonld_str = g.serialize(format="json-ld", context=CONTEXT, indent=2)
    print(jsonld_str)

    # Round-trip back to RDFLib
    g_back = Graph().parse(data=jsonld_str, format="json-ld")
    assert len(g_back) == len(g)
    print(f"Round-trip verified: {len(g_back)} triples preserved.")


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Omitting `"@type": "@id"` in a JSON-LD `@context` for object links like `"author"`.
   - **What you will observe:** `"author": "https://..."` gets parsed as a plain string Literal instead of an IRI link!
   - **Fix:** Declare `"author": {"@id": "schema:author", "@type": "@id"}` in `@context`.
2. **Mistake:** Using `;` (same subject) vs. `,` (same subject + predicate) incorrectly in Turtle.
   - **Fix:** Remember: `;` repeats the **Subject**; `,` repeats **Subject + Predicate**; `.` ends the statement.

---

## Practice Exercises

### Easy: Turtle Punctuation
Rewrite these 2 triples using Turtle's `,` shortcut: `oa:W1 schema:keywords "AI" . oa:W1 schema:keywords "KG" .`

<details>
<summary>Show Solution</summary>

```turtle
oa:W1 schema:keywords "AI", "KG" .
```

</details>

### Medium: JSON-LD `@id` vs. `@type`
In JSON-LD, what is the difference between `@id` and `@type`?

<details>
<summary>Show Solution</summary>

`@id` is the entity's unique IRI (`oa:W1`), while `@type` is its class (`schema:ScholarlyArticle`, equivalent to `rdf:type`).

</details>

### Challenging: Streaming N-Triples Line Filter
Filter serialized N-Triples in Python to keep only lines containing `datePublished`, then parse those filtered lines back into a new `Graph`.

<details>
<summary>Show Solution</summary>

```python
nt_lines = [ln for ln in g.serialize(format="nt").splitlines() if "datePublished" in ln]
g_dates = Graph().parse(data="\n".join(nt_lines), format="nt")
```

</details>

---

## Quiz

1. Which RDF format is safe to split line-by-line across parallel workers?
   - A) N-Triples (`.nt`)
   - B) Turtle (`.ttl`)
   - C) JSON-LD
   - D) RDF/XML
2. What does `@context` do in JSON-LD?
   - A) Maps short JSON keys (`name`, `author`) to global IRIs (`schema:name`, `schema:author`)
   - B) Encrypts JSON
   - C) Replaces Bolt
   - D) Runs HermiT
3. In Turtle, what does a semicolon `;` do?
   - A) Continues with the **same Subject** and a new Predicate
   - B) Ends the file
   - C) Starts a comment
   - D) Repeats the Predicate

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m4_formats.py` converting OpenAlex triples cleanly across Turtle, N-Triples, and JSON-LD with round-trip verification.

---

## Summary
1. All RDF formats serialize the same triple model.
2. **Turtle** = human/Git; **N-Triples** = big-data streaming; **JSON-LD** = web APIs & `schema.org`.
3. Always verify round-trips when authoring JSON-LD `@context` mappings.

---

## Glossary
- **N-Triples:** A line-based RDF syntax writing one full triple per line with no prefixes—ideal for streaming.
- **JSON-LD:** *JSON for Linking Data* — a W3C standard embedding RDF semantics into standard JSON via `@context`, `@id`, and `@type`.

---

## Next Lesson
In [Lesson 4.4: RDF 1.2 and RDF-star: Statement-Level Metadata and Standard Status](../04-rdf-12-and-rdf-star-metadata/README.md), you will see how W3C's latest RDF 1.2 specification closes the gap with Neo4j edge properties!

---

## Further Reading
- [RDF 1.1 Turtle Specification](https://www.w3.org/TR/turtle/) — W3C Recommendation
- [JSON-LD 1.1 Specification](https://www.w3.org/TR/json-ld11/) — W3C Recommendation
- [RDF 1.1 N-Triples](https://www.w3.org/TR/n-triples/) — W3C Recommendation

---

## BIBLE UPDATE
- **Lesson:** `4.3 — RDF Serialization Formats` — Covered Turtle, N-Triples, and JSON-LD round-tripping in `src/m4_formats.py`.
- **New Glossary Entries:** `N-Triples`, `JSON-LD`.
- **Project Schema & State:** `src/m4_formats.py` added.
- **Technical Decisions:** Use Turtle for ontologies/Git, JSON-LD for APIs, and N-Triples/N-Quads for bulk streaming.
- **Verification Items:** None.
