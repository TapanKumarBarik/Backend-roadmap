---
title: "5.7 Module 5 Review & SPARQL Querying Quiz"
seo_title: "Module 5 Review: SPARQL & Wikidata Quiz (Lesson 5.7)"
description: "Consolidate SPARQL SELECT/CONSTRUCT/ASK, OPTIONAL, Property Paths, GROUP BY, federated Wikidata queries, and performance tuning."
slug: "module-5-review-and-quiz"
primary_keyword: "sparql mastery quiz"
secondary_keywords:
  - "sparql review"
  - "wikidata federation quiz"
  - "rdf querying milestone"
difficulty: "Intermediate"
reading_time: "20 min"
prerequisites:
  - "5.1"
  - "5.2"
  - "5.3"
  - "5.4"
  - "5.5"
  - "5.6"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
  fuseki: "6.3.0"
---

# 5.7 · Module 5 Review & SPARQL Querying Quiz

You can now query, transform (`CONSTRUCT`), traverse (`+`, `*`, `/`, `^`), aggregate (`GROUP BY`, `HAVING`, `GROUP_CONCAT`), federate (`SERVICE` to Wikidata), and optimize RDF graphs in SPARQL 1.1.

---

## Module 5 Synthesis

```mermaid
flowchart LR
  F["Forms (5.1)<br/>SELECT, CONSTRUCT, ASK"] --> OP["Shaping (5.2)<br/>OPTIONAL, FILTER, UNION, BIND"]
  OP --> PP["Paths (5.3)<br/>+, *, /, ^"]
  PP --> AG["Analytics (5.4)<br/>GROUP BY, HAVING, Subqueries"]
  AG --> FED["Federation (5.5-5.6)<br/>SERVICE Wikidata & Tuning"]
```

---

## Module 5 Mastery Quiz

1. Which SPARQL form returns a **new RDF graph**?
   - A) `CONSTRUCT`
   - B) `SELECT`
   - C) `ASK`
   - D) `VALUES`
2. Where should a `FILTER` on an optional variable live so unmatched rows are preserved?
   - A) Inside the `OPTIONAL { ... }` block
   - B) Outside `OPTIONAL` without `BOUND`
   - C) Inside `PREFIX`
   - D) Nowhere
3. What does `?w ^schema:citation ?citer` mean?
   - A) `?citer` cites `?w` (inverse edge traversal)
   - B) `?w` cites `?citer`
   - C) Deletes `?citer`
   - D) Syntax error
4. Which clause filters groups *after* `COUNT` / `SUM`?
   - A) `HAVING`
   - B) `WHERE`
   - C) `BIND`
   - D) `PREFIX`
5. Why use `SERVICE SILENT <endpoint>`?
   - A) Keeps the query from failing completely if the remote SPARQL endpoint is unreachable
   - B) Disables `SELECT`
   - C) Encrypts Turtle
   - D) Speeds up `REGEX`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Milestone Check
- [x] `src/m5_sparql_forms.py`, `src/m5_optional_filter.py`, `src/m5_property_paths.py`, `src/m5_aggregates.py`, and `src/m5_wikidata_enrich.py` run cleanly over `data/openalex_slice.ttl` and live Wikidata.

---

## Next Lesson
Proceed to **Module 6: Ontology Engineering** (`6.1`: *RDFS Fundamentals: Classes, Subclasses, `rdfs:domain`, and `rdfs:range`*) to build formal OWL 2 and SKOS ontologies!

---

## Further Reading
- [SPARQL 1.1 Query Language](https://www.w3.org/TR/sparql11-query/) — W3C Recommendation
- [Apache Jena Fuseki](https://jena.apache.org/documentation/fuseki2/) — Apache Software Foundation

---

## BIBLE UPDATE
- **Lesson:** `5.7 — Module 5 Review & SPARQL Querying Quiz` — **Module 5 Complete.**
- **New Glossary Entries:** None.
- **Project Schema & State:** Full SPARQL query suite (`5.1`–`5.6`) + live Wikidata enrichment verified.
- **Technical Decisions:** None.
- **Verification Items:** None.
