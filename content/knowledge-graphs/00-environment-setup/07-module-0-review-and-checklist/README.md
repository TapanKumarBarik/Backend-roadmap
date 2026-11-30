---
title: "0.7 Module 0 Review & Environment Verification Checklist"
seo_title: "Module 0 Review & Environment Checklist (Lesson 0.7)"
description: "Verify Python 3.12+, Neo4j Bolt, Protégé 5.6.9, Apache Jena Fuseki 6.3.0, and your OpenAlex JSONL slice before starting Module 1."
slug: "module-0-review-and-checklist"
primary_keyword: "knowledge graph environment checklist"
secondary_keywords:
  - "neo4j protege fuseki verification"
  - "kg course setup check"
difficulty: "Beginner"
reading_time: "15 min"
prerequisites:
  - "0.1"
  - "0.2"
  - "0.3"
  - "0.4"
  - "0.5"
  - "0.6"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
  rdflib: "7.6.0"
  pyshacl: "0.40.2"
  protege: "5.6.9"
  fuseki: "6.3.0"
---

# 0.7 · Module 0 Review & Environment Verification Checklist

Before diving into graph theory and Neo4j/RDF modeling, run through this quick checklist to make sure every piece of your `kg-course/` environment is healthy.

---

## Learning Objectives

- Validate end-to-end tool health across Neo4j, Protégé, SPARQL, and Python.
- Complete the orientation readiness quiz.

---

## Prerequisites

- Lessons `0.1` through `0.6`.

---

## Environment Readiness Checklist

- [ ] `python src/check_env.py` confirms Python `3.12+` and all 6 directories (`data`, `schemas`, `ontologies`, `queries`, `src`, `tests`).
- [ ] `python src/health_check.py` confirms `neo4j 6.x`, `rdflib 7.6.0`, `pyshacl 0.40.2`, `httpx`, and `networkx`.
- [ ] Neo4j (Docker/Desktop or Aura Free) responds to Bolt `driver.verify_connectivity()`.
- [ ] Protégé `5.6.9` opens `ontologies/00-smoke-test.ttl` and HermiT reports 0 inconsistencies.
- [ ] Apache Jena Fuseki `6.3.0` answers `http://localhost:3030/kg/sparql`.
- [ ] `data/openalex_slice.jsonl` (or your Track B/C/D dataset) is saved locally.

---

## Module 0 Readiness Quiz

1. Which Python driver package should be in `requirements.txt`?
   - A) `neo4j>=6.0,<7.0`
   - B) `py2neo`
   - C) `neo4j-driver`
   - D) `mysql-connector`
2. Which format do we standardize on for saving ontologies from Protégé?
   - A) Turtle (`.ttl`)
   - B) RDF/XML
   - C) Binary pickle
   - D) DOCX
3. Where should `NEO4J_PASSWORD` live?
   - A) In `.env` (listed in `.gitignore`)
   - B) Hard-coded in `src/health_check.py`
   - C) In `README.md`
   - D) In Turtle comments
4. Which command verifies both Python imports and live Neo4j/Fuseki endpoints?
   - A) `python src/health_check.py`
   - B) `pip freeze`
   - C) `ls data/`
   - D) `git init`
5. Which license covers OpenAlex dataset records?
   - A) CC0 1.0 Universal
   - B) Proprietary
   - C) AGPL
   - D) CC BY-NC-ND

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Next Lesson
Proceed to **Module 1**, [Lesson 1.1: Comparing Relational, Document, and Graph Data Models](../../01-foundations-of-graphs-and-kr/01-relational-document-and-graph-models/README.md).

---

## Further Reading
- [Neo4j Python Driver Manual](https://neo4j.com/docs/python-manual/current/) — Neo4j
- [Apache Jena Fuseki Documentation](https://jena.apache.org/documentation/fuseki2/) — Apache Software Foundation
- [OpenAlex Documentation](https://docs.openalex.org/) — OpenAlex

---

## BIBLE UPDATE
- **Lesson:** `0.7 — Module 0 Review & Checklist` — Verified complete Module 0 environment (`Python 3.12+`, `neo4j 6.x`, `rdflib 7.6.0`, `pyshacl 0.40.2`, `Protégé 5.6.9`, `Fuseki 6.3.0`, `data/openalex_slice.jsonl`).
- **New Glossary Entries:** None.
- **Project Schema & State:** **Module 0 Complete.**
- **Technical Decisions:** None.
- **Verification Items:** None.
