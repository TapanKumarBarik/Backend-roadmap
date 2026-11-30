---
title: "0.1 Course Roadmap, Learning Tracks, and Guided Project Overview"
seo_title: "Knowledge Graphs Course Roadmap & Guided Project (0.1)"
description: "Start building Ontologies and Knowledge Graphs from scratch: choose your learning track, pick a public dataset, and set up your Python workspace."
slug: "course-roadmap-and-guided-project"
primary_keyword: "knowledge graphs course roadmap"
secondary_keywords:
  - "ontologies and knowledge graphs"
  - "neo4j vs rdf learning path"
  - "guided knowledge graph project"
  - "graphrag curriculum"
difficulty: "Beginner"
reading_time: "20 min"
prerequisites: []
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
  rdflib: "7.6.0"
  pyshacl: "0.40.2"
  protege: "5.6.9"
  fuseki: "6.3.0"
---

# 0.1 · Course Roadmap, Learning Tracks, and Guided Project Overview

Imagine asking a traditional SQL database or a keyword search engine: *"Which researchers at European universities co-authored open-access papers on GraphRAG with industry labs in 2025, and what datasets did their papers cite?"* A keyword search returns thousands of PDFs containing the words "European" and "GraphRAG." A relational database forces you to write seven nested `JOIN`s across junction tables—and still misses synonyms like *"Knowledge Graph Retrieval"* unless you hard-code them.

In 2012, Google publicly introduced the **Google Knowledge Graph** with the slogan *"Things, not strings."* Instead of matching disconnected text fragments, a Knowledge Graph models real-world entities (people, papers, organizations, concepts), their typed relationships, and their formal meaning. Over the past decade, Knowledge Graphs have moved from academic Semantic Web labs into everyday production infrastructure—powering **recommendation engines**, **financial fraud rings**, **biomedical drug discovery**, and **modern AI GraphRAG systems** that ground Large Language Models in verified facts.

This 62-lesson course takes you from zero graph background to building, reasoning over, validating, analyzing, and deploying production Knowledge Graphs in **Python**, **Neo4j (Cypher)**, and **W3C Semantic Web standards (RDF, SPARQL, OWL 2, SKOS, SHACL)**.

---

## Learning Objectives

- Explain the dual-track (**Neo4j Property Graph** + **W3C RDF/OWL**) architecture of the course.
- Identify which modules map to your career goals (Graph Databases, Ontology Engineering, or GraphRAG).

---

## Prerequisites

- **None** for this opening lesson. You only need basic familiarity with Python syntax (variables, functions, dictionaries/lists) and elementary SQL tables.

---

## Core Concepts

### 1. Knowledge Graph (`KG`)
- **Formal Definition (grounded in Hogan et al., *Knowledge Graphs*, ACM Computing Surveys, 2021):** A graph of data intended to accumulate and convey knowledge of the real world, whose nodes represent entities of interest and whose edges represent relations between those entities.
- **Plain-English Explanation:** A Knowledge Graph is a connected network of real-world *things* (nodes) and *how they relate* (labeled edges), enriched with clear rules about what those labels mean so both humans and software can reason over them.
- **Analogy:** If a relational database is a stack of spreadsheets cross-referenced by row IDs, a Knowledge Graph is an interactive detective's evidence board where every person, place, and document is pinned once and connected directly by labeled strings.
- **Real-World Use:** Enterprise data catalogs, e-commerce product graphs, fraud-detection networks, and grounding LLMs so they cite real entities instead of hallucinating.
- **Maturity:** **Widely used in industry.**

### 2. The Two Graph Worlds: Property Graphs vs. RDF / OWL
- **Plain-English Explanation:** In practice, two major graph ecosystems dominate engineering:
  1. **Labeled Property Graphs (LPGs)** like **Neo4j** store nodes and directed relationships that each carry arbitrary key-value properties (for example, `(:Author)-[:AUTHORED {year: 2025, position: "first"}]->(:Work)`). They excel at fast multi-hop traversals, analytics, and operational APIs.
  2. **RDF & Semantic Web Graphs** (W3C standards: **RDF**, **SPARQL**, **RDFS**, **OWL 2**, **SKOS**, **SHACL**) store atomic `(Subject, Predicate, Object)` **triples** identified by global **IRIs** (web-style identifiers). They excel at cross-organization data integration, formal logical reasoning, and strict schema validation.
- **Industry Relevance:** **Both are widely used in industry**, often together (which is why Module 8 bridges Neo4j and RDF with `n10s`).

### 3. Guided Project & Multi-Dataset Graduation Architecture
To make sure you never build toy "foo/bar" graphs, every module extends a real **Guided Project** from ingestion through GraphRAG deployment. You can choose **any of four tracks**:

| Track | Domain | Dataset & License | Best If You Want... |
| :--- | :--- | :--- | :--- |
| **Track A (Primary Walkthroughs)** | **Scholarly Research & Citations** | **OpenAlex** (`CC0 1.0` Public Domain) | Zero license friction, citation networks, 4-level topic hierarchies, and real paper abstracts for GraphRAG |
| **Track B (Guided Alt)** | **Music Catalog & Collaborations** | **MusicBrainz Core** (`CC0` Core Data) | Artist/Band memberships, Works vs. Recordings modeling, and genre taxonomies |
| **Track C (Guided Alt)** | **Food Products & Allergens** | **Open Food Facts** (`ODbL 1.0` / `DbCL`) | Textbook OWL reasoning (`Vegan` / `NutFree`), SHACL nutrition checks, and ingredient graphs |
| **Track D (BYOD)** | **Bring Your Own Dataset** | Any CSV, JSON, or SQL dataset | To build a portfolio Knowledge Graph for your own company or domain |

> [!TIP]
> **How Graduation Works:** At the end of Module 12, you will have a single reproducible Git repository containing: (1) competency questions & ADR, (2) a constrained Neo4j schema + idempotent loader, (3) a consistent OWL 2 + SKOS ontology, (4) a passing `pyshacl` validation suite, (5) `PROV-O` provenance, (6) graph centrality & community scores, and (7) a grounded Hybrid GraphRAG Q&A service.

---

## Course Architecture & Track Map

```mermaid
flowchart LR
  M0["Mod 0-1: Setup & Foundations"] --> LPG["Mod 2-3: Neo4j & Cypher"]
  M0 --> RDF["Mod 4-7: RDF, SPARQL, OWL 2 & SHACL"]
  LPG --> M8["Mod 8: KG Construction, ETL, n10s & PROV-O"]
  RDF --> M8
  M8 --> M9["Mod 9: Graph Data Science"]
  M9 --> M10["Mod 10: LLMs & GraphRAG"]
  M10 --> M11["Mod 11: Production Engineering"]
  M11 --> M12["Mod 12: Capstone & Graduation"]
```

*Caption: The 12-module curriculum converges from dual tracks (Neo4j LPG and W3C RDF/OWL) into unified KG construction, Graph Data Science, GraphRAG, and the Capstone.*

---

## Hands-On Walkthrough: Initialize Your Course Workspace

**Pinned Versions:** `Python 3.12+`

1. **Create the project directory** that you will evolve across all 12 modules:

```bash
mkdir kg-course
cd kg-course
mkdir -p data schemas ontologies queries src tests
```

2. **Create and activate a virtual environment**, and verify your Python version:

```bash
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
# .\.venv\Scripts\Activate.ps1

python --version
```

3. **Create a workspace verification script** `src/check_env.py` to confirm your Python runtime and project layout:

```python
from pathlib import Path
import sys

REQUIRED_DIRS = ["data", "schemas", "ontologies", "queries", "src", "tests"]


def verify_workspace(root: Path = Path(".")) -> None:
    print(f"Python version: {sys.version.split()[0]}")
    if sys.version_info < (3, 12):
        raise RuntimeError("Python 3.12+ is required for this course.")

    missing = [d for d in REQUIRED_DIRS if not (root / d).is_dir()]
    if missing:
        raise FileNotFoundError(f"Missing directories: {missing}")

    print("Workspace layout OK:", ", ".join(REQUIRED_DIRS))


if __name__ == "__main__":
    verify_workspace()
```

4. **Run it:**

```bash
python src/check_env.py
```

**Expected Output:**
```text
Python version: 3.12.x
Workspace layout OK: data, schemas, ontologies, queries, src, tests
```

---

## Common Mistakes

1. **Mistake:** Jumping straight into GraphRAG (Module 10) without modeling schemas or entity resolution first.
   - **What you will observe:** Duplicate nodes (`"MIT"`, `"Mass. Inst. of Tech."`), hallucinated relationships, and brittle Cypher generation.
   - **Why it happens:** LLMs amplify messy graph schemas; retrieval quality is capped by graph quality.
   - **Fix:** Complete Modules 1–8 (or at least Modules 1–3 + 8) before wiring LLMs.
2. **Mistake:** Installing libraries globally instead of inside `.venv`.
   - **What you will observe:** Version conflicts between `neo4j`, `rdflib`, and `pyshacl` across projects.
   - **Fix:** Always activate `.venv` before running `pip install`.
3. **Mistake:** Treating Property Graphs and RDF as mutually exclusive religions.
   - **Fix:** Learn what each does best—LPGs for fast traversal/analytics, RDF/OWL/SHACL for shared semantics, reasoning, and contracts.

---

## Practice Exercises

### Easy: Map Your Chosen Domain
Write down the **5 Domain Adapter roles** (Primary Entity, Agent/Creator, Many-to-Many Relation, Taxonomy, Unstructured Text) for OpenAlex, MusicBrainz, or your own BYOD dataset.

<details>
<summary>Show Solution</summary>

For **Track A (OpenAlex)**:
1. **Primary Entity:** `Work` (paper/article)
2. **Agent/Creator:** `Author` and `Institution`
3. **Many-to-Many Relation:** `AUTHORED` (with `position` and `year`) and `CITES`
4. **Taxonomy:** 4-level `Domain -> Field -> Subfield -> Topic`
5. **Unstructured Text:** `abstract` + `title`

</details>

### Medium: Write 3 Competency Questions
Write 3 concrete questions your Knowledge Graph must answer that a simple keyword search struggles with.

<details>
<summary>Show Solution</summary>

1. *"Which researchers published at least 2 open-access papers on GraphRAG in 2025 while affiliated with two different institutions?"*
2. *"What is the shortest citation path between Paper A and Paper B?"*
3. *"Which subfields have the highest cross-institutional collaboration rate?"*

</details>

### Challenging: Design a Track-Switching Config
Write a small Python `@dataclass(frozen=True)` `CourseProjectConfig` in `src/config.py` that stores `track`, `base_iri`, and `dataset_license`, raising `ValueError` if `base_iri` does not start with `https://`.

<details>
<summary>Show Solution</summary>

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class CourseProjectConfig:
    track: str
    base_iri: str
    dataset_license: str

    def __post_init__(self) -> None:
        if not self.base_iri.startswith("https://"):
            raise ValueError("base_iri must start with https://")


cfg = CourseProjectConfig(
    track="openalex",
    base_iri="https://kg.example.org/openalex/",
    dataset_license="CC0-1.0",
)
print(cfg)
```

</details>

---

## Quiz

1. What did Google's 2012 slogan *"Things, not strings"* emphasize?
   - A) Storing only uppercase strings in indexes
   - B) Representing real-world entities and their relationships rather than matching raw text keywords
   - C) Replacing all SQL databases with CSV files
   - D) Encrypting database columns
2. Which ecosystem represents every fact as a `(Subject, Predicate, Object)` triple with global IRIs?
   - A) Labeled Property Graphs (LPG)
   - B) Document databases
   - C) RDF / Semantic Web
   - D) Key-value caches
3. Why is OpenAlex (`CC0 1.0`) recommended as Track A?
   - A) It requires commercial licensing fees
   - B) It has no share-alike/attribution restrictions and includes citations, topic hierarchies, and abstracts
   - C) It only works in Neo4j and not RDF
   - D) It contains no text fields
4. What is the main purpose of the Domain Adapter Contract?
   - A) To lock every learner into a single dataset
   - B) To let learners plug any dataset (MusicBrainz, Open Food Facts, or BYOD) into every module milestone
   - C) To convert Python code into Java
   - D) To disable schema validation
5. Which statement best describes Neo4j vs. RDF/OWL?
   - A) They solve identical problems with identical syntax
   - B) LPGs excel at fast operational traversals and analytics; RDF/OWL excels at shared semantics, formal reasoning, and interoperability
   - C) RDF cannot be queried
   - D) Neo4j requires OWL 2 reasoners to run Cypher

<details>
<summary>Show Answer Key</summary>

1. **B** — Knowledge Graphs model real-world entities (*things*) and their typed relationships rather than raw text strings.
2. **C** — RDF models knowledge as `(Subject, Predicate, Object)` triples using IRIs.
3. **B** — OpenAlex is `CC0 1.0` Public Domain and naturally supports both graph analytics and ontology/GraphRAG tasks.
4. **B** — Mapping any dataset to the 5 universal roles keeps all course milestones consistent across tracks.
5. **B** — Both ecosystems have complementary strengths and are bridged in Module 8.

</details>

---

## Guided Project Update
- **Added:** Initial `kg-course/` directory layout (`data/`, `schemas/`, `ontologies/`, `queries/`, `src/`, `tests/`) and `src/check_env.py` verifying Python `3.12+`.
- **Selected Track:** Track A (`OpenAlex`, `CC0 1.0`, Base IRI `https://kg.example.org/openalex/`), with Domain Adapter mapping ready for Tracks B/C/D.

---

## Summary
1. Knowledge Graphs model real-world **things** and their **typed relationships**, enabling multi-hop queries, reasoning, and grounded AI.
2. Two major graph paradigms exist in practice: **Labeled Property Graphs (Neo4j)** and **W3C Semantic Web (RDF/OWL/SHACL)**.
3. You can complete this entire course using **OpenAlex**, **MusicBrainz**, **Open Food Facts**, or **your own dataset (BYOD)**.
4. Every module builds incrementally toward a **Graduation Capstone** combining schema design, validation, analytics, and Hybrid GraphRAG.
5. All code examples in this course use **Python 3.12+** inside an isolated `.venv`.

---

## Glossary
- **Knowledge Graph (KG):** A graph of entities and typed relationships that models real-world knowledge with explicit semantics.
- **Labeled Property Graph (LPG):** A graph model where nodes and directed edges carry labels/types and arbitrary key-value properties.
- **RDF (Resource Description Framework):** A W3C standard data model representing knowledge as `(Subject, Predicate, Object)` triples.
- **Triple:** The atomic unit of an RDF graph: `(Subject, Predicate, Object)`.
- **IRI (Internationalized Resource Identifier):** A globally unique, web-style identifier used in RDF to name entities and predicates unambiguously.
- **Base IRI:** The root URI prefix (e.g., `https://kg.example.org/openalex/`) used to mint consistent entity identifiers in a project.
- **Ontology:** A formal, explicit specification of shared concepts, relationships, and logical constraints in a domain.
- **GraphRAG:** Retrieval-Augmented Generation that combines knowledge graph traversal (and often vector search) to ground LLM answers in structured facts.

---

## Next Lesson
In [Lesson 0.2: Installing and Configuring Neo4j Desktop and Aura Free](../02-install-and-configure-neo4j/README.md), you will start your Neo4j database and write your first idempotent Python ingestion script using the official `neo4j` 6.x driver.

---

## Further Reading
- *Knowledge Graphs* — Aidan Hogan et al., ACM Computing Surveys (2021)
- [OpenAlex Documentation](https://docs.openalex.org/) — OpenAlex (`CC0 1.0`)
- [W3C RDF 1.1 Turtle](https://www.w3.org/TR/turtle/) — World Wide Web Consortium (W3C)
- [Neo4j Graph Data Modeling Guide](https://neo4j.com/docs/getting-started/current/data-modeling/) — Neo4j Official Docs

---

## BIBLE UPDATE
- **Lesson:** `0.1 — Course Roadmap, Learning Tracks, and Guided Project Overview` — Introduced the dual-track KG curriculum, 4 dataset tracks, Graduation Rubric, and initialized `kg-course/` Python workspace.
- **New Glossary Entries:** `Knowledge Graph (KG)`, `Labeled Property Graph (LPG)`, `RDF`, `Triple`, `IRI`, `Base IRI`, `Ontology`, `GraphRAG`.
- **Project Schema & State:** `kg-course/` directory skeleton created; `src/check_env.py` verified for Python `3.12+`. No graph database or ontology files created yet.
- **Technical Decisions:** Confirmed Python-only application code alongside Cypher/SPARQL/Turtle; confirmed 4-track Guided Project structure (`oa:` base IRI `https://kg.example.org/openalex/`).
- **Verification Items:** None.
