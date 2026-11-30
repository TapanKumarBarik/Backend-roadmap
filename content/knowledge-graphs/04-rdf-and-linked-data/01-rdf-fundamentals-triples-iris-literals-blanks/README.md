---
title: "4.1 RDF Fundamentals: Triples, IRIs, Literals, and Blank Nodes"
seo_title: "RDF Fundamentals: Triples, IRIs & Literals (Lesson 4.1)"
description: "Learn W3C RDF 1.1 from scratch: Subject-Predicate-Object triples, IRIs, typed/language-tagged literals, blank nodes, and RDFLib 7.6.0 in Python."
slug: "rdf-fundamentals-triples-iris-literals-blanks"
primary_keyword: "rdf triples iris literals blank nodes"
secondary_keywords:
  - "w3c rdf 1.1 tutorial"
  - "rdflib python triples"
  - "rdf blank node vs iri"
  - "rdf literal datatype"
difficulty: "Beginner"
reading_time: "30 min"
prerequisites:
  - "1.4"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
---

# 4.1 · RDF Fundamentals: Triples, IRIs, Literals, and Blank Nodes

Suppose two universities exchange research spreadsheets. University A calls a column `pub_yr`, and University B calls it `year_of_publication`. Even if both export JSON, a computer cannot automatically merge `"2025"` from both files without guessing.

**RDF (Resource Description Framework)** solves global data merging by replacing local table/JSON keys with **globally unique web-style identifiers (IRIs)** and breaking every fact down into atomic 3-part sentences called **triples**: `(Subject, Predicate, Object)`. Because two datasets using the same predicate IRI (`https://schema.org/datePublished`) mean the exact same thing, merging two RDF graphs is literally **taking the mathematical set union of their triples**!

---

## Learning Objectives

- Model facts as `(Subject, Predicate, Object)` triples with dereferenceable IRIs.
- Explain when to use blank nodes vs. minted IRIs.

---

## Prerequisites

- [Lesson 1.4: Knowledge Representation Fundamentals](../../01-foundations-of-graphs-and-kr/04-knowledge-representation-fundamentals/README.md) (`TBox` vs. `ABox`, `IRI`, `Triple`).

---

## Core Concepts

### 1. The RDF Triple `(Subject, Predicate, Object)`
- **Formal Definition (W3C RDF 1.1 Concepts):** An RDF graph is a set of RDF triples. Each triple consists of a **Subject** (IRI or blank node), a **Predicate** (IRI), and an **Object** (IRI, literal, or blank node).
- **Plain-English Explanation:** Every triple is a tiny 3-word sentence: *Subject* → *Relationship/Attribute* → *Value/Target*.
- **Maturity:** **Widely used W3C standard** (**Optional for Neo4j-only** learners).

### 2. IRIs (Internationalized Resource Identifiers)
- Look like URLs (`https://kg.example.org/openalex/W123`), **but** serve primarily as globally unambiguous names (even if no webpage sits there, though dereferenceable HTTP IRIs are best practice).
- **Prefixes** (`oa:`, `schema:`, `xsd:`) are pure syntactic shortcuts so you don't type `https://schema.org/` a thousand times.

### 3. Literals (Typed & Language-Tagged Values)
- **Literals** are data values—never Subjects and never Predicates!
- **Datatype Literal:** `"2025"^^xsd:integer`, `"true"^^xsd:boolean`.
- **Language-Tagged Literal:** `"Knowledge Graph"@en`, `"Graphe de connaissances"@fr`.

### 4. Blank Nodes (`_:b0`)
- **Plain-English Explanation:** An anonymous node with no global IRI, useful for temporary structural grouping (like an unnamed street address `{street, city}`), **but** dangerous if you ever need to reference or merge that node later from another file!
- **Rule of Thumb:** Prefer **minted deterministic IRIs** (e.g., `oa:authorship_W1_A1`) over blank nodes in production Knowledge Graphs.

---

## RDF Term Rules at a Glance

| Position in Triple | IRI Allowed? | Blank Node Allowed? | Literal Allowed? |
| :--- | :---: | :---: | :---: |
| **Subject** | Yes | Yes | **No** |
| **Predicate** | Yes | **No** | **No** |
| **Object** | Yes | Yes | Yes |

---

## Visual Diagram: Anatomy of RDF Triples

```mermaid
flowchart LR
  W["oa:W1<br/>(IRI Subject)"] -->|"schema:name<br/>(IRI Predicate)"| LIT1["'GraphRAG Survey'@en<br/>(Language Literal)"]
  W -->|"schema:datePublished<br/>(IRI Predicate)"| LIT2["'2025'^^xsd:integer<br/>(Typed Literal)"]
  W -->|"schema:author<br/>(IRI Predicate)"| A["oa:A1<br/>(IRI Object)"]
```

*Caption: Every RDF fact is a directed triple where Subjects/Predicates are IRIs (or Blank Nodes for Subjects) and Literals appear only in the Object position.*

---

## Hands-On Walkthrough: Build & Merge RDF Graphs in Python (`rdflib 7.6.0`)

Create `src/m4_rdf_triples.py`:

```python
from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import RDF, XSD

OA = Namespace("https://kg.example.org/openalex/")
SCHEMA = Namespace("https://schema.org/")


def main() -> None:
    g1 = Graph()
    g1.bind("oa", OA)
    g1.bind("schema", SCHEMA)

    work = OA["W1"]
    author = OA["A1"]

    g1.add((work, RDF.type, SCHEMA.ScholarlyArticle))
    g1.add((work, SCHEMA.name, Literal("GraphRAG Survey", lang="en")))
    g1.add((work, SCHEMA.datePublished, Literal(2025, datatype=XSD.integer)))
    g1.add((work, SCHEMA.author, author))

    # Second independent graph (e.g., from ORCID / institution feed)
    g2 = Graph()
    g2.add((author, SCHEMA.name, Literal("Ada Lovelace", lang="en")))
    g2.add((work, SCHEMA.isAccessibleForFree, Literal(True, datatype=XSD.boolean)))

    # Merging two RDF graphs is pure set union (+)
    merged = g1 + g2
    print(f"Merged triple count: {len(merged)}")
    print(merged.serialize(format="turtle"))


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Putting a `Literal` in the Subject position (`g.add((Literal("Ada"), ...))`).
   - **Fix:** Subjects must be `URIRef` (IRI) or `BNode`.
2. **Mistake:** Overusing `BNode()` for entities like `Authorship` or `Address`.
   - **What you will observe:** Re-importing the same file creates duplicate blank nodes because `_:b0` in File 1 $\neq$ `_:b0` in File 2!
   - **Fix:** Mint deterministic IRIs (`OA["authorship_W1_A1"]`).

---

## Practice Exercises

### Easy: Spot the Illegal Triple
Which triple is invalid in RDF 1.1: (A) `(oa:W1, schema:name, "Paper"@en)` or (B) `("Paper"@en, schema:author, oa:A1)`?

<details>
<summary>Show Solution</summary>

**(B)** — Literals cannot be Subjects in RDF 1.1.

</details>

### Medium: Deduplication via Set Union
Add the exact same `(work, SCHEMA.name, Literal("GraphRAG Survey", lang="en"))` triple to `g2` and verify `len(g1 + g2)` stays `6` (RDF graphs are *sets*, never bags!).

<details>
<summary>Show Solution</summary>

Because an RDF Graph is a mathematical set of triples, identical triples automatically deduplicate on `g1 + g2`.

</details>

### Challenging: Mint Deterministic IRIs
Write `mint_iri(kind: str, raw_id: str) -> URIRef` stripping URL prefixes from `https://openalex.org/W123` to produce `https://kg.example.org/openalex/work/W123`.

<details>
<summary>Show Solution</summary>

```python
def mint_iri(kind: str, raw_id: str) -> URIRef:
    short = raw_id.rstrip("/").split("/")[-1]
    return URIRef(f"https://kg.example.org/openalex/{kind}/{short}")
```

</details>

---

## Quiz

1. Which RDF term type is allowed **only** in the Object position?
   - A) IRI
   - B) Blank node
   - C) Literal
   - D) Prefix
2. What happens when you merge two RDF graphs (`g1 + g2`) that share the same IRIs?
   - A) Matching entities connect automatically and identical triples deduplicate
   - B) An error is thrown
   - C) Blank nodes merge by label
   - D) Literals become Subjects
3. Why should production KGs avoid Blank Nodes (`BNode`) for core domain entities?
   - A) Blank nodes have local scope only and cannot be referenced externally or merged cleanly across files
   - B) Blank nodes cannot have predicates
   - C) RDFLib forbids `BNode()`
   - D) Blank nodes slow down Python dicts
4. What does `"2025"^^xsd:integer` represent?
   - A) A typed literal (`2025` as an integer)
   - B) A language-tagged literal
   - C) A blank node
   - D) A Turtle comment
5. What is a prefix like `schema:` in Turtle?
   - A) A shorthand alias for a full namespace IRI (`https://schema.org/`)
   - B) A database table name
   - C) A Python decorator
   - D) A CSS selector

<details>
<summary>Show Answer Key</summary>

1. **C** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m4_rdf_triples.py` creating and merging OpenAlex RDF triples with `rdflib 7.6.0`.

---

## Summary
1. RDF graphs are **sets** of `(Subject, Predicate, Object)` triples.
2. **IRIs** provide global identity; **Literals** hold typed/language values in the Object position.
3. Prefer **deterministic minted IRIs** over **Blank Nodes** so graphs merge cleanly.

---

## Glossary
- **Literal:** A concrete data value (string, integer, boolean, date) appearing only in the Object position of an RDF triple, optionally with an XSD datatype or `@lang` tag.
- **Blank Node (`BNode`):** An anonymous, file-scoped RDF node without a global IRI.
- **Namespace / Prefix:** A short alias (e.g., `schema:`) mapped to a base IRI (`https://schema.org/`) for readable triples.

---

## Next Lesson
In [Lesson 4.2: Named Graphs and RDF Datasets (TriG & N-Quads)](../02-named-graphs-and-rdf-datasets/README.md), you will organize triples into separate **Named Graphs** for provenance, licensing, and versioning.

---

## Further Reading
- [RDF 1.1 Concepts and Abstract Syntax](https://www.w3.org/TR/rdf11-concepts/) — W3C Recommendation
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — RDFLib Project

---

## BIBLE UPDATE
- **Lesson:** `4.1 — RDF Fundamentals` — Covered triples, IRIs, typed/language literals, blank nodes, and `rdflib` graph merging (`src/m4_rdf_triples.py`).
- **New Glossary Entries:** `Literal`, `Blank Node (BNode)`, `Namespace / Prefix`.
- **Project Schema & State:** `src/m4_rdf_triples.py` added.
- **Technical Decisions:** Mint deterministic IRIs (`https://kg.example.org/openalex/<kind>/<id>`) instead of blank nodes.
- **Verification Items:** None.
