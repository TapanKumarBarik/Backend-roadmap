---
title: "4.7 Module 4 Review & RDF Serialization Quiz"
seo_title: "Module 4 Review: RDF, Turtle, JSON-LD & Vocabularies (4.7)"
description: "Consolidate RDF triples, Named Graphs, Turtle, JSON-LD, RDF 1.2, FAIR Linked Data, and Core Vocabularies with an OpenAlex RDF export milestone."
slug: "module-4-review-and-quiz"
primary_keyword: "rdf linked data quiz"
secondary_keywords:
  - "turtle json-ld review"
  - "openalex rdf export"
  - "skos prov-o review"
difficulty: "Beginner"
reading_time: "15 min"
prerequisites:
  - "4.1"
  - "4.2"
  - "4.3"
  - "4.4"
  - "4.5"
  - "4.6"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
---

# 4.7 · Module 4 Review & RDF Serialization Quiz

You have completed the RDF & Linked Data foundations! You can now model facts as global IRI triples, partition datasets into Named Graphs, serialize cleanly across Turtle/N-Triples/JSON-LD, understand RDF 1.2 statement metadata, and reuse `schema.org`, `SKOS`, `dcterms`, `FOAF`, and `PROV-O`.

---

## Module 4 Synthesis

```mermaid
flowchart LR
  T["Triples & IRIs (4.1)"] --> NG["Named Graphs / TriG (4.2)"]
  NG --> SER["Turtle / N-Triples / JSON-LD (4.3)"]
  SER --> R12["RDF 1.2 Triple Terms (4.4)"]
  R12 --> FAIR["5-Star Linked Data & FAIR (4.5)"]
  FAIR --> VOC["schema, dcterms, foaf, skos, prov (4.6)"]
```

---

## Module 4 Mastery Quiz

1. Which RDF term type is forbidden in the **Subject** position?
   - A) Literal
   - B) IRI
   - C) Blank node
   - D) `URIRef`
2. Which format serializes **Named Graphs** in a human-readable Turtle-like syntax?
   - A) TriG
   - B) N-Triples
   - C) CSV
   - D) YAML
3. In JSON-LD, what does `"author": {"@id": "schema:author", "@type": "@id"}` prevent?
   - A) Treating an author IRI string as a plain text Literal instead of an object link
   - B) Syntax highlighting
   - C) Compression
   - D) Turtle parsing
4. Which vocabulary models `skos:broader` and `skos:altLabel`?
   - A) SKOS
   - B) PROV-O
   - C) FOAF
   - D) XSD
5. What makes an open RDF dataset **5-Star** Linked Data?
   - A) Linking its entities to external datasets such as Wikidata, ORCID, or ROR
   - B) Exporting it as PDF
   - C) Removing licenses
   - D) Using blank nodes everywhere

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Milestone Check
- [x] `src/export_openalex_rdf.py` exports `data/openalex_slice.jsonl` → `data/openalex_slice.ttl` using `schema:`, `dcterms:`, `foaf:`, `skos:`, and `prov:` with minted IRIs, `skos:broader` topic hierarchies, `schema:citation` links, and `CC0 1.0` `dcterms:license`.

---

## Next Lesson
Proceed to **Module 5: SPARQL** (`5.1`: *SPARQL Query Fundamentals: `SELECT`, `CONSTRUCT`, `ASK`, and `DESCRIBE`*) to query and transform your RDF Knowledge Graph—including live federated queries to **Wikidata**!

---

## Further Reading
- [W3C RDF 1.1 Primer](https://www.w3.org/TR/rdf11-primer/) — W3C Working Group Note
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — RDFLib Project

---

## BIBLE UPDATE
- **Lesson:** `4.7 — Module 4 Review & RDF Serialization Quiz` — **Module 4 Complete.**
- **New Glossary Entries:** None.
- **Project Schema & State:** OpenAlex RDF vocabulary mapping & serialization verified.
- **Technical Decisions:** None.
- **Verification Items:** None.
