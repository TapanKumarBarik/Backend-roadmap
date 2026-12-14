# 0.1 · Course Roadmap, Learning Tracks, and Guided Project Overview

<!-- hero: hld -->
**Track 00: Environment Setup · Lesson 1 of 7** · Prerequisites: None (basic Python syntax & elementary SQL tables)

> [!sixty]
> 1. **Knowledge Graphs model things, not strings.** Entities (nodes) and typed relationships (edges) carry explicit meaning so queries and LLMs can traverse and reason without brittle keyword matching.
> 2. **Master both major graph paradigms.** Labeled Property Graphs (Neo4j/Cypher) excel at fast operational traversals and analytics; W3C Semantic Web (RDF/SPARQL/OWL/SHACL) excels at shared semantics, logical inference, and cross-org integration.
> 3. **One Guided Project across four domain tracks.** Every module extends a real project—OpenAlex (Track A, `CC0 1.0`), MusicBrainz (Track B), Open Food Facts (Track C), or your own dataset (Track D).
> 4. **Dual tracks converge in Module 8.** Modules 0–7 build LPG and RDF/OWL skills in parallel before unifying them with `n10s`, `PROV-O`, Graph Data Science, and Hybrid GraphRAG.
> 5. **Isolate dependencies from day one.** Use Python `3.12+` inside a dedicated `.venv` and a clean `kg-course/` directory layout (`data/`, `schemas/`, `ontologies/`, `queries/`, `src/`, `tests/`).

Imagine asking a traditional SQL database or a keyword search engine: *"Which researchers at European universities co-authored open-access papers on GraphRAG with industry labs in 2025, and what datasets did their papers cite?"* A keyword search returns thousands of PDFs containing the words "European" and "GraphRAG." A relational database forces you to write seven nested `JOIN`s across junction tables—and still misses synonyms like *"Knowledge Graph Retrieval"* unless you hard-code them.

In 2012, Google publicly introduced the **Google Knowledge Graph** with the slogan *"Things, not strings."* Instead of matching disconnected text fragments, a Knowledge Graph models real-world entities (people, papers, organizations, concepts), their typed relationships, and their formal meaning. Over the past decade, Knowledge Graphs have moved from academic Semantic Web labs into everyday production infrastructure—powering **recommendation engines**, **financial fraud rings**, **biomedical drug discovery**, and **modern AI GraphRAG systems** that ground Large Language Models in verified facts.

This 62-lesson course takes you from zero graph background to building, reasoning over, validating, analyzing, and deploying production Knowledge Graphs in **Python**, **Neo4j (Cypher)**, and **W3C Semantic Web standards (RDF, SPARQL, OWL 2, SKOS, SHACL)**.

---

## Roadmap

After this lesson, you will be able to:
- Explain the dual-track (**Neo4j Property Graph** + **W3C RDF/OWL**) architecture of the course.
- Identify which modules and Guided Project track map to your career goals (Graph Databases, Ontology Engineering, or GraphRAG).
- Initialize a reproducible `kg-course/` workspace with Python `3.12+` and a `.venv`.

> [!key]
> Learn both **Labeled Property Graphs (Neo4j)** for fast multi-hop traversal and **W3C RDF/OWL/SHACL** for formal semantics and validation—they converge in Module 8 to power Graph Data Science and Hybrid GraphRAG.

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

> [!model]
> **LPG vs. RDF Mental Model:** Think of a **Labeled Property Graph (Neo4j)** as an application-friendly network optimized for fast hops and edge attributes, and **RDF/OWL** as a web-scale, logic-backed assertion ledger where every term has a global IRI and formal meaning.

> [!pitfall]
> **Premature GraphRAG:** Jumping straight to LLM GraphRAG before entity resolution and schema constraints produces duplicate nodes (`"MIT"` vs `"Mass. Inst. of Tech."`) and hallucinated traversals. Retrieval quality is bounded by graph quality.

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

#### Dual-Track Foundations (Modules 0–8)

```mermaid
flowchart TD
  M0["Mod 0-1: Setup & Foundations"] --> LPG["Mod 2-3: Neo4j & Cypher"]
  M0 --> RDF["Mod 4-7: RDF, SPARQL, OWL 2 & SHACL"]
  LPG --> M8["Mod 8: KG Construction, ETL, n10s & PROV-O"]
  RDF --> M8
```

#### Advanced Graph Engineering & Capstone (Modules 8–12)

```mermaid
flowchart TD
  M8["Mod 8: Unified KG & Provenance"] --> M9["Mod 9: Graph Data Science"]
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

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Workspace Layout & Python Version Guardrail
> **Goal:** Verify that `verify_workspace()` catches both missing directories and an unsupported Python runtime before any downstream package installation.
>
> **Input:** Run `verify_workspace()` on a temporary directory missing `ontologies/` and `tests/`, then create the missing folders and re-run.
>
> **Expected Output:**
> ```text
> FileNotFoundError: Missing directories: ['ontologies', 'tests']
> # After creating the directories:
> Python version: 3.12.x
> Workspace layout OK: data, schemas, ontologies, queries, src, tests
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Test the failure path in Python:
>    ```python
>    from pathlib import Path
>    import tempfile
>    from src.check_env import verify_workspace
>
>    with tempfile.TemporaryDirectory() as tmp:
>        root = Path(tmp)
>        for d in ["data", "schemas", "queries", "src"]:
>            (root / d).mkdir()
>        try:
>            verify_workspace(root)
>        except FileNotFoundError as exc:
>            print(exc)
>
>        (root / "ontologies").mkdir()
>        (root / "tests").mkdir()
>        verify_workspace(root)
>    ```
> 2. **Why it works:** Checking `sys.version_info < (3, 12)` and `REQUIRED_DIRS` at startup turns silent path bugs (like writing `.ttl` files into a nonexistent `ontologies/` folder) into immediate, deterministic failures.
>
> </details>

> [!exercise] Lab 2: Dual-Track Entity & IRI Mapping Drill
> **Goal:** Translate a single OpenAlex scholarly collaboration fact into both **LPG (Neo4j)** and **RDF (Triple)** representations so you see how the two tracks model the same domain.
>
> **Input:** *"Dr. Ada Lovelace (`A5001`) authored the 2025 paper 'GraphRAG Survey' (`W9001`) as `first` author."*
>
> **Expected Output:**
> - **LPG:** `(:Author {id: "A5001", name: "Ada Lovelace"})-[:AUTHORED {year: 2025, position: "first"}]->(:Work {id: "W9001", title: "GraphRAG Survey"})`
> - **RDF:** Cannot attach `year` and `position` directly to a binary triple—requires an intermediate node (reification / n-ary Authorship node) with global IRIs.
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. **LPG (Neo4j):**
>    ```cypher
>    MERGE (a:Author {openalex_id: "A5001"}) SET a.name = "Ada Lovelace"
>    MERGE (w:Work {openalex_id: "W9001"}) SET w.title = "GraphRAG Survey"
>    MERGE (a)-[:AUTHORED {year: 2025, position: "first"}]->(w)
>    ```
> 2. **RDF (Turtle):**
>    ```turtle
>    @prefix ex: <https://kg.example.org/openalex/> .
>    ex:A5001 a ex:Author ; ex:name "Ada Lovelace" .
>    ex:W9001 a ex:Work ; ex:title "GraphRAG Survey" .
>    ex:auth_A5001_W9001 a ex:Authorship ;
>        ex:author ex:A5001 ;
>        ex:work ex:W9001 ;
>        ex:year 2025 ;
>        ex:position "first" .
>    ```
> 3. **Why it works:** LPGs support edge properties natively, whereas RDF triples are strictly `(Subject, Predicate, Object)`—so qualified relations become first-class reified resources in RDF.
>
> </details>

### Spot the Bug Challenge

Diagnose what is wrong with this workspace initialization script before running it in production:

```python
from pathlib import Path

REQUIRED_DIRS = ["data", "schemas", "ontologies", "queries", "src", "tests"]

def init_and_check(root: Path = Path(".")) -> None:
    missing = [d for d in REQUIRED_DIRS if not (root / d).exists()]
    if missing:
        print("Warning: missing", missing)
    cfg_path = root / "schemas" / "config.py"
    cfg_path.write_text("BASE_IRI = 'http://kg.example.org/'\n")
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug 1 (Silent failure + crash):** It only prints a warning when `schemas/` is missing, then immediately calls `cfg_path.write_text(...)`, which raises `FileNotFoundError`.
2. **Bug 2 (`.exists()` vs `.is_dir()`):** If a regular file named `schemas` exists, `.exists()` returns `True`, causing `NotADirectoryError` on write.
3. **Bug 3 (Weak IRI & CRLF risk):** Uses `http://` instead of `https://` and relies on platform-default line endings without `newline="\n"`.
4. **Fix:** Create missing directories explicitly (`mkdir(parents=True, exist_ok=True)`), check `.is_dir()`, enforce `https://`, and write with `encoding="utf-8", newline="\n"`.

</details>

### What Breaks at 10x Scale? & Trace

Suppose you skip `.venv` isolation and install `neo4j`, `rdflib`, `pyshacl`, and `langchain` globally, and you skip entity resolution before loading **10x** more papers (**1M `Work` nodes** instead of **100k**):

1. **Unresolved Institution Strings (10x Fan-Out):** `"MIT"`, `"M.I.T."`, and `"Massachusetts Institute of Technology"` become **3+ separate nodes** per university. Across 1M papers (~3M authorships), co-institution queries fragment across ~3x as many candidate paths, and GraphRAG retrieval returns incomplete collaborator lists because `"MIT"` never links to `"Massachusetts Institute of Technology"`.
2. **Global Python Environment Drift:** When a teammate or CI runner has `rdflib 6.x` while your script uses `rdflib 7.x` APIs, `pyshacl` validation silently behaves differently or crashes on import.
3. **Trace:** `Raw CSV (1M rows) -> Unnormalized String Match -> 3x Duplicate Org Nodes -> Split Centrality Scores -> Incomplete GraphRAG Context`.

### When to Use vs. When NOT to Use This Dual-Track Architecture

| Scenario | Use Dual-Track KG (`Neo4j` + `RDF/OWL`)? | Better Alternative / Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Multi-hop research/fraud/supply-chain discovery + formal compliance rules | **Yes** — LPG for fast hops, RDF/SHACL for contracts & semantics | N/A |
| Grounding an LLM on verified entity relationships (GraphRAG) | **Yes** — reduces hallucination via explicit entity/edge grounding | **Anti-pattern:** Jumping to GraphRAG before entity resolution & schema constraints |
| Simple CRUD app or append-only event log / time-series metrics | **No** | Use PostgreSQL, ClickHouse, or TimescaleDB |
| Pure keyword document search with no entity relationships | **No** | Use full-text search (OpenSearch / Postgres `tsvector`) |

### Explain Out Loud in 60s (Active Recall)

1. **Why does this course teach both Neo4j (LPG) and W3C RDF/OWL instead of picking just one?**
   <details>
   <summary>Model Answer</summary>

   LPGs (Neo4j) optimize for fast, index-free multi-hop traversals and edge properties in operational APIs and Graph Data Science, while RDF/OWL/SHACL optimize for global IRI identity, cross-organization data merging, logical entailment, and strict contract validation. Real enterprise KGs often combine both (e.g., via `n10s` in Module 8).
   </details>

2. **Why is "Premature GraphRAG" a trap?**
   <details>
   <summary>Model Answer</summary>

   An LLM querying a dirty graph with duplicate entities (`"MIT"` vs `"Mass. Inst. of Tech."`) and unconstrained schemas will generate brittle Cypher and miss real connections. GraphRAG retrieval quality is strictly bounded by entity resolution and schema discipline.
   </details>

3. **What are the 5 Domain Adapter roles in the Guided Project, and why do they matter?**
   <details>
   <summary>Model Answer</summary>

   Primary Entity, Agent/Creator, Many-to-Many Relation, Taxonomy, and Unstructured Text. Mapping any domain (OpenAlex, MusicBrainz, Open Food Facts, or BYOD) onto these five roles lets the same modeling, SHACL validation, GDS, and GraphRAG patterns transfer cleanly.
   </details>

---

## Interview questions

> [!interview]
> **When would you choose a Labeled Property Graph (Neo4j) over an RDF Triple Store (or vice versa)?**  
> Choose an **LPG** when you need fast multi-hop traversals, edge properties (like `year` or `weight` directly on relationships), graph analytics, and developer-friendly Cypher queries. Choose **RDF/OWL/SHACL** when you need global IRI identifiers, cross-organization data integration, formal logical reasoning (entailment), and standardized W3C validation.

> [!interview]
> **Why does Google's "Things, not strings" matter for enterprise search and AI?**  
> Keyword search matches surface text fragments and fails on synonyms, homonyms, and multi-hop questions. Modeling canonical entities and typed relationships lets systems disambiguate entities, traverse connections deterministically, and ground LLM answers in verifiable facts.

> [!interview]
> **Why shouldn't you build GraphRAG on top of an unconstrained, un-resolved graph?**  
> Without uniqueness constraints, entity resolution, and clear relationship semantics, the same real-world entity splits into multiple nodes. Both vector+graph retrieval and text-to-Cypher/SPARQL generation will miss connections or return contradictory facts.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Course Roadmap & KG Architecture Quiz](/practice/quizzes/kg-course-roadmap-and-guided-project/).

<details>
<summary><strong>1. What did Google's 2012 slogan <em>"Things, not strings"</em> emphasize?</strong></summary>

Representing real-world entities and their typed relationships rather than matching raw text keywords.
</details>

<details>
<summary><strong>2. Which ecosystem represents every fact as a <code>(Subject, Predicate, Object)</code> triple with global IRIs?</strong></summary>

**RDF / Semantic Web** (W3C standards: RDF, SPARQL, RDFS, OWL 2, SKOS, SHACL).
</details>

<details>
<summary><strong>3. Why is OpenAlex (<code>CC0 1.0</code>) recommended as Track A?</strong></summary>

It is Public Domain (`CC0 1.0`) with zero licensing friction and includes rich citation networks, 4-level topic hierarchies, and paper abstracts for GraphRAG.
</details>

<details>
<summary><strong>4. What is the main purpose of the Domain Adapter Contract?</strong></summary>

To let learners plug any dataset (OpenAlex, MusicBrainz, Open Food Facts, or BYOD) into every module milestone by mapping 5 universal domain roles.
</details>

<details>
<summary><strong>5. Which statement best describes Neo4j vs. RDF/OWL?</strong></summary>

LPGs excel at fast operational traversals and analytics; RDF/OWL excels at shared semantics, formal reasoning, and interoperability—and both are bridged in Module 8.
</details>

---

> [!cheatsheet] Course Roadmap & Architecture — Master Cheat Sheet
> ### 1. Two Graph Paradigms
> - **Labeled Property Graph (Neo4j):** Nodes + directed typed relationships, both carrying key-value properties; queried with Cypher.
> - **RDF / Semantic Web:** Atomic `(Subject, Predicate, Object)` triples with global IRIs; queried with SPARQL; reasoned with OWL 2; validated with SHACL.
>
> ### 2. The 5 Domain Adapter Roles
> - **Primary Entity** (`Work`), **Agent/Creator** (`Author`, `Institution`), **Many-to-Many Relation** (`AUTHORED`, `CITES`), **Taxonomy** (`Domain -> Field -> Subfield -> Topic`), **Unstructured Text** (`title`, `abstract`).
>
> ### 3. Workspace Setup Checklist
> - [ ] Python `3.12+` installed and `.venv` activated inside `kg-course/`
> - [ ] Directories created: `data/`, `schemas/`, `ontologies/`, `queries/`, `src/`, `tests/`
> - [ ] Chosen Guided Project track (Track A OpenAlex or alternative) and base IRI (`https://...`)
> - [ ] `python src/check_env.py` passes cleanly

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
