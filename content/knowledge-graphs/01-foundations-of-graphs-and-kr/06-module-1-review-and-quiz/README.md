---
title: "1.6 Module 1 Review & Knowledge Representation Quiz"
seo_title: "Module 1 Review: Graph Theory & KR Foundations (Lesson 1.6)"
description: "Consolidate relational vs graph models, graph theory, semantic spectrum, and TBox/ABox—and publish ADR-01 for your Guided Project."
slug: "module-1-review-and-quiz"
primary_keyword: "knowledge representation review"
secondary_keywords:
  - "knowledge graph adr"
  - "tbox abox review"
  - "semantic spectrum quiz"
difficulty: "Beginner"
reading_time: "15 min"
prerequisites:
  - "1.1"
  - "1.2"
  - "1.3"
  - "1.4"
  - "1.5"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
---

# 1.6 · Module 1 Review & Knowledge Representation Quiz

Before writing Cypher or OWL schemas in Modules 2–7, let's lock in the mental models from Module 1 and create **ADR-01 (Architecture Decision Record)** for your Guided Project.

---

## Learning Objectives

- Synthesize graph theory and KR distinctions through scenario questions.
- Map OpenAlex (or your chosen track) entities onto the semantic spectrum.

---

## Prerequisites

- Lessons `1.1` through `1.5`.

---

## Module 1 Synthesis Map

```mermaid
flowchart LR
  M1["Data Models (1.1)<br/>SQL vs Doc vs Graph"] --> M2["Graph Theory (1.2)<br/>Digraphs, Degree, Paths, DAGs"]
  M2 --> M3["Semantic Spectrum (1.3)<br/>Vocab -> Taxonomy -> SKOS -> OWL -> KG"]
  M3 --> M4["TBox vs ABox (1.4)<br/>Rules vs Instance Facts"]
  M4 --> M5["Boundaries (1.5)<br/>When to Use a KG"]
```

---

## Guided Project Milestone: Publish `schemas/ADR-01.md`

Create `schemas/ADR-01.md` in `kg-course/` documenting your domain mapping:

```markdown
# ADR-01: Domain & Semantic Layer Mapping (Track A: OpenAlex)

- **Dataset & License:** OpenAlex API Slice (`CC0 1.0 Universal`)
- **Base IRI:** `https://kg.example.org/openalex/` (`oa:`)
- **Ontology IRI:** `https://kg.example.org/openalex/ontology#`
- **Core Entities (ABox):** `Work`, `Author`, `Institution`, `Source`, `Topic`
- **Core Relations:** `AUTHORED`, `AFFILIATED_WITH`, `CITES`, `HAS_TOPIC`, `PUBLISHED_IN`
- **Taxonomy Layer (SKOS):** 4-level `Domain -> Field -> Subfield -> Topic`
- **TBox Rules (OWL 2):** `JournalArticle rdfs:subClassOf Work`, `Researcher rdfs:subClassOf Agent`
```

---

## Module 1 Mastery Quiz

1. Which graph metric equals a paper's total received citations in `(PaperA)-[:CITES]->(PaperB)`?
   - A) Out-degree
   - B) In-degree
   - C) Path diameter
   - D) Component count
2. Why does `Author rdfs:subClassOf Agent` belong in the TBox rather than the ABox?
   - A) It is a terminological rule about classes, not a fact about one individual
   - B) It is a temporary log line
   - C) It cannot be represented in Turtle
   - D) It is a SQL primary key
3. Which progression is ordered from **least** to **most** formal semantic expressivity?
   - A) Ontology → Taxonomy → Controlled Vocabulary
   - B) Controlled Vocabulary → Taxonomy → Thesaurus → Ontology
   - C) Knowledge Graph → Controlled Vocabulary → Taxonomy
   - D) Thesaurus → Controlled Vocabulary → Ontology
4. When is a Knowledge Graph **not** recommended?
   - A) Multi-hop fraud detection
   - B) Cross-team metadata lineage
   - C) Simple flat time-series sensor logging with no cross-entity hops
   - D) GraphRAG over connected documents
5. Both Neo4j LPGs and RDF graphs are mathematically:
   - A) Unweighted trees
   - B) Directed labeled multigraphs
   - C) Undirected planar graphs
   - D) Relational tables

<details>
<summary>Show Answer Key</summary>

1. **B** · 2. **A** · 3. **B** · 4. **C** · 5. **B**

</details>

---

## Summary
1. You can now justify **when** a graph model beats SQL or Document stores.
2. You can compute **degree, shortest paths, cycles, and components** in Python.
3. You can place artifacts accurately on the **Semantic Spectrum**.
4. You cleanly separate **TBox (rules)** from **ABox (instance facts)**.
5. Your Guided Project now has **ADR-01** ready for Module 2 schema design.

---

## Next Lesson
In [Lesson 2.1: Labeled Property Graph (LPG) Model](../../02-property-graphs-and-neo4j/01-lpg-model-nodes-relationships-properties/README.md), you will start **Module 2** by modeling nodes, labels, typed relationships, and edge properties in Neo4j.

---

## Further Reading
- [Neo4j Graph Modeling Guidelines](https://neo4j.com/docs/getting-started/data-modeling/guide-data-modeling/) — Neo4j Official Docs
- [NetworkX Documentation](https://networkx.org/documentation/stable/) — Python Graph Theory Library
- [W3C RDF 1.1 Primer](https://www.w3.org/TR/rdf11-primer/) — Knowledge Representation & Graph Standards

---

## BIBLE UPDATE
- **Lesson:** `1.6 — Module 1 Review & Knowledge Representation Quiz` — Synthesized Module 1 and published `schemas/ADR-01.md`.
- **New Glossary Entries:** None.
- **Project Schema & State:** `schemas/ADR-01.md` created defining core entities, relations, and TBox/ABox split.
- **Technical Decisions:** Confirmed `ADR-01` entity/relation vocabulary for Modules 2–8.
- **Verification Items:** None.
