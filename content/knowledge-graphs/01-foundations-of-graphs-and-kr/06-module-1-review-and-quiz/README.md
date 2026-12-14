# 1.6 · Module 1 Review & Knowledge Representation Quiz

<!-- hero: hld -->
**Track 01: Foundations of Graphs & Knowledge Representation · Lesson 6 of 6** · Prerequisites: [Lesson 1.1](../01-relational-document-and-graph-models/README.md) through [Lesson 1.5](../05-industry-applications-and-boundaries/README.md)

> [!sixty]
> 1. **Match the store to the query shape.** Use SQL/TimescaleDB for ACID transactions and flat time-series; use a Knowledge Graph when 3+ hop traversals, cross-silo integration, or formal rules dominate.
> 2. **Know your graph metrics.** Both Neo4j LPGs and RDF graphs are directed labeled multigraphs—check `in-degree` vs. `out-degree`, DAGs vs. cycles, and guard traversals with `visited`.
> 3. **Place artifacts accurately on the Semantic Spectrum.** Controlled Vocabulary → Taxonomy → SKOS Thesaurus → OWL 2 Ontology → Knowledge Graph.
> 4. **Separate TBox from ABox.** Keep class/property rules (`ontologies/`) distinct from instance assertions (`data/`).
> 5. **Publish `schemas/ADR-01.md` and verify in Python.** `src/verify_module_1.py` validates ADR-01, citation digraph DAG checks (`networkx`), and TBox/ABox separation (`rdflib`).

Before writing Cypher or OWL schemas in Modules 2–7, let's lock in the mental models from Module 1, verify your graph-theory & KR intuition in Python, and publish **ADR-01 (Architecture Decision Record)** for your Guided Project.

---

## Roadmap

After this lesson, you will be able to:
- Synthesize graph theory (`in-degree`, `out-degree`, `DAGs`, `shortest paths`) and KR distinctions (`Semantic Spectrum`, `TBox` vs. `ABox`) through scenario questions.
- Map OpenAlex (or your chosen track) entities onto the semantic spectrum in `schemas/ADR-01.md`.
- Distinguish when a Knowledge Graph outperforms SQL/Document stores—and when it is overkill.

> [!key]
> Module 1 locks in your **architectural gate** (SQL vs. LPG vs. RDF), **graph-theory invariants**, and **TBox/ABox separation** in `schemas/ADR-01.md` before you build Neo4j and OWL schemas in Modules 2–7.

---

## Module 1 Synthesis Map

```mermaid
flowchart TD
  M1["1.1 SQL vs Doc vs Graph"] --> M2["1.2 Digraphs & DAGs"]
  M2 --> M3["1.3 SKOS → OWL → KG"]
  M3 --> M4["1.4 TBox vs ABox"]
  M4 --> M5["1.5 When to Use a KG"]
```

---

## Architecture Decision Flow: Should This Be a Knowledge Graph?

Before committing to a graph database or triple store, walk through this decision gate to avoid "graph-shaped" over-engineering:

```mermaid
flowchart TD
  Q1(["3+ hops or recursion?"]) -->|"No"| Q2(["Mixed / evolving schema?"])
  Q2 -->|"No"| SQL["PostgreSQL / Doc Store"]
  Q2 -->|"Yes"| KG["Knowledge Graph"]
  Q1 -->|"Yes"| KG
  KG --> Q3(["OWL or global IRIs?"])
  Q3 -->|"Yes"| RDF["RDF + OWL / SHACL"]
  Q3 -->|"No"| LPG["Property Graph (Neo4j)"]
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

## Runnable Python Verification Script

Run `src/verify_module_1.py` (Python `3.12+`) to verify that `schemas/ADR-01.md` is published and validate both **directed citation metrics** (`networkx`) and **TBox vs. ABox separation** (`rdflib 7.6.0`):

```python
from __future__ import annotations

from pathlib import Path
import networkx as nx
from rdflib import Graph, Namespace, RDF, RDFS, OWL


def verify_adr(root: Path) -> None:
    adr = root / "schemas" / "ADR-01.md"
    if not adr.exists():
        raise FileNotFoundError(f"Missing required milestone file: {adr}")
    text = adr.read_text(encoding="utf-8")
    for required in ("Base IRI", "ABox", "TBox"):
        if required not in text:
            raise ValueError(f"ADR-01.md missing required section/term: {required}")
    print(f"[OK] Verified {adr}")


def verify_citation_digraph() -> None:
    g = nx.DiGraph()
    g.add_edges_from([
        ("W2", "W1"),  # W2 cites W1
        ("W3", "W1"),  # W3 cites W1
        ("W3", "W2"),  # W3 cites W2
    ])
    assert g.in_degree("W1") == 2, "W1 should have 2 incoming citations"
    assert g.out_degree("W3") == 2, "W3 should have 2 outgoing citations"
    assert nx.is_directed_acyclic_graph(g), "Clean citation graph should be a DAG"
    print("[OK] Citation digraph metrics & DAG check passed")


def verify_tbox_abox_separation() -> None:
    onto = Namespace("https://kg.example.org/openalex/ontology#")
    oa = Namespace("https://kg.example.org/openalex/")
    g = Graph()
    # TBox rule (terminological)
    g.add((onto.JournalArticle, RDFS.subClassOf, onto.Work))
    g.add((onto.Work, RDF.type, OWL.Class))
    # ABox fact (assertional)
    g.add((oa.W2741809807, RDF.type, onto.JournalArticle))

    tbox_triples = list(g.triples((None, RDFS.subClassOf, None)))
    abox_triples = list(g.triples((oa.W2741809807, RDF.type, None)))
    assert len(tbox_triples) == 1 and len(abox_triples) == 1
    print("[OK] TBox (subClassOf) and ABox (instance rdf:type) verified")


if __name__ == "__main__":
    verify_adr(Path.cwd())
    verify_citation_digraph()
    verify_tbox_abox_separation()
```

---

## Common Module 1 Pitfalls

> [!model]
> **Two-Gate Architecture Check:** Gate 1 asks *"Do 3+ hop queries or evolving cross-silo semantics justify a KG over SQL/TimescaleDB?"* Gate 2 asks *"Do we need OWL reasoning or global IRIs (RDF/OWL/SHACL), or fast operational traversal (Neo4j LPG)?"*

> [!pitfall]
> **Conflating Direction, Layers, or Spectrum:** Confusing `in_degree` (citations received) with `out_degree` (bibliography length), mixing TBox rules with ABox data in ad-hoc JSON, or calling a flat tag list an "ontology" will derail Modules 2–7. Keep `ADR-01.md` explicit and verified.

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Confusing `in-degree` and `out-degree` on `(PaperA)-[:CITES]->(PaperB)` | Counting references *made* by a paper instead of citations *received* | Measure `in_degree` for citations received; `out_degree` for bibliography length |
| Mixing TBox axioms and ABox instances in the same ad-hoc JSON blob | Schema rules cannot be reasoned over or validated independently | Keep TBox (`rdfs:subClassOf`, `owl:Class`) in `ontologies/` and ABox in `data/` |
| Treating a simple flat time-series log as a Knowledge Graph | High operational overhead with zero multi-hop query benefit | Use a time-series or relational table unless 3+ hop links drive value |
| Labeling a flat tag list an "Ontology" | Stakeholders expect logical inference where only keywords exist | Place artifacts accurately on the Semantic Spectrum (`Vocab -> Taxonomy -> SKOS -> OWL`) |

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Run `verify_module_1.py` & Catch a Dirty Citation Cycle
> **Goal:** Run `src/verify_module_1.py` against your `schemas/ADR-01.md`, then test how `verify_citation_digraph()` reacts when a dirty preprint cycle `("W1", "W3")` is added.
>
> **Input:** `schemas/ADR-01.md` present, plus adding `("W1", "W3")` to the test `nx.DiGraph`.
>
> **Expected Output:**
> ```text
> [OK] Verified schemas/ADR-01.md
> [OK] Citation digraph metrics & DAG check passed
> [OK] TBox (subClassOf) and ABox (instance rdf:type) verified
> # After adding ("W1", "W3"):
> AssertionError: Clean citation graph should be a DAG
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Publish `schemas/ADR-01.md` with `Base IRI`, `ABox`, and `TBox` sections, then run `python src/verify_module_1.py`.
> 2. Temporarily add `("W1", "W3")` to `g.add_edges_from([...])` -> `nx.is_directed_acyclic_graph(g)` flips to `False` because `W3 -> W1 -> W3` is a cycle.
> 3. **Why it works:** Checking `nx.is_directed_acyclic_graph(g)` in CI catches cyclic metadata early before downstream topological sorts or infinite traversals break.
>
> </details>

> [!exercise] Lab 2: Verify `in_degree` vs. `out_degree` Semantics on OpenAlex
> **Goal:** Query the `nx.DiGraph` in `verify_module_1.py` to confirm which paper is most *cited* (`in_degree`) vs. which paper *cites* the most references (`out_degree`).
>
> **Input:** `("W2", "W1"), ("W3", "W1"), ("W3", "W2")` where `(citing)-[:CITES]->(cited)`.
>
> **Expected Output:**
> ```text
> Most cited (max in_degree):  W1 (2)
> Longest ref list (max out_degree): W3 (2)
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Print `max(g.in_degree, key=lambda x: x[1])` and `max(g.out_degree, key=lambda x: x[1])`.
> 2. **Why it works:** Arrow direction determines metric meaning: in `(Paper)-[:CITES]->(Target)`, incoming edges count citations *received* (`in_degree`), while outgoing edges count references *made* (`out_degree`).
>
> </details>

### Spot the Bug Challenge

Diagnose the **two** bugs in this `verify_module_1` check:

```python
import networkx as nx

def check_citations(edges: list[tuple[str, str]]) -> None:
    g = nx.Graph()
    g.add_edges_from(edges)
    print("W1 citations received:", g.degree("W1"))
    assert nx.is_directed_acyclic_graph(g)
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug 1 (`nx.Graph()` instead of `nx.DiGraph()`):** An undirected `nx.Graph()` erases arrow direction, so `g.degree("W1")` mixes citations *received* with references *made*.
2. **Bug 2 (`is_directed_acyclic_graph` raises `NetworkXNotImplemented`):** Calling a directed-only algorithm on an undirected `nx.Graph()` crashes at runtime!
3. **Fix:** Use `g = nx.DiGraph()` and `g.in_degree("W1")`.

</details>

### What Breaks at 10x Scale? & Trace

Suppose you move into Modules 2–7 and scale your OpenAlex graph **10x** (from **10k works** to **100k+ works / 1M+ edges**) without locking in `ADR-01.md` invariants first:

1. **Reversed Edge Direction in Production:** If half the ETL scripts write `(Citing)-[:CITES]->(Cited)` and half write `(Cited)-[:CITED_BY]->(Citing)`, `in_degree` citation rankings are corrupted across 1M+ edges and require a full graph rewrite.
2. **Blurred TBox/ABox Boundaries:** Without `ADR-01.md` separating `ontologies/` (TBox) from `data/` (ABox), 10x more entities produce unvalidated label sprawl and conflicting IRIs.
3. **Trace:** `Missing ADR-01 Contract -> Mixed Edge Directions + Blurred TBox/ABox -> Corrupted Centrality & Broken SHACL Gates`.

### When to Use vs. When NOT to Use `ADR-01` + `verify_module_1.py`

| Practice | Use When... | Anti-Pattern / When NOT to Use |
| :--- | :--- | :--- |
| **Publishing `ADR-01.md`** | Starting any multi-module or team KG project | **Anti-pattern:** Writing Cypher/OWL schemas before agreeing on Base IRI, entity roles, and edge direction |
| **DAG Check (`is_directed_acyclic_graph`)** | Validating strict hierarchies or clean citation timelines | **Anti-pattern:** Assuming real-world citation/taxonomy data is cycle-free without checking |
| **Polyglot Gate (SQL vs. LPG vs. RDF)** | Every new dataset or feature request | **Anti-pattern:** Forcing flat logs into a KG |

### Explain Out Loud in 60s (Active Recall)

1. **What are the two architectural gates you must pass before writing Neo4j or OWL code?**
   <details>
   <summary>Model Answer</summary>

   Gate 1 asks whether 2–6+ hop traversals, cross-silo integration, or formal semantics justify a KG over PostgreSQL/TimescaleDB. Gate 2 asks whether you need fast operational traversal (Neo4j LPG), formal reasoning/global IRIs (RDF/OWL/SHACL), or both.
   </details>

2. **Why does `schemas/ADR-01.md` matter before Module 2?**
   <details>
   <summary>Model Answer</summary>

   `ADR-01.md` locks in your dataset license, Base/Ontology IRIs, core ABox entities and edge directions, SKOS taxonomy layers, and TBox rules so your Neo4j schema and OWL ontology stay aligned.
   </details>

3. **How do you distinguish `in_degree` from `out_degree` in a citation graph?**
   <details>
   <summary>Model Answer</summary>

   In `(PaperA)-[:CITES]->(PaperB)`, `in_degree` measures citations *received* (popularity/impact), whereas `out_degree` measures references *made* (bibliography length).
   </details>

---

## Interview questions

> [!interview]
> **What does an Architecture Decision Record (`ADR-01`) capture at the start of a Knowledge Graph project?**  
> It documents the dataset and license (`OpenAlex CC0 1.0`), Base & Ontology IRIs, core ABox entities and relations, the taxonomy layer (SKOS 4-level topics), and foundational TBox rules (`JournalArticle rdfs:subClassOf Work`), creating an explicit contract before writing Cypher or OWL.

> [!interview]
> **In `verify_module_1.py`, how do you verify both graph topology and TBox/ABox separation?**  
> Use `networkx.DiGraph` to assert expected `in_degree`, `out_degree`, and `is_directed_acyclic_graph(g)` on sample citations, and use `rdflib.Graph` to verify that TBox triples (`rdfs:subClassOf`, `owl:Class`) and ABox triples (`rdf:type` on individuals) are cleanly separated.

> [!interview]
> **When should a team choose Property Graphs (Neo4j) vs. RDF/OWL/SHACL at the Module 1 decision gate?**  
> Choose **Neo4j (LPG)** when fast multi-hop operational traversals and graph analytics dominate and you don't need global IRIs or OWL reasoning. Choose **RDF/OWL/SHACL** when global web identifiers, formal logical entailment, and W3C data contracts are required (or bridge both in Module 8).

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Module 1 Mastery Quiz](/practice/quizzes/kg-module-1-review-and-quiz/).

1. Which graph metric equals a paper's total received citations in `(PaperA)-[:CITES]->(PaperB)`?
   - A) Out-degree
   - B) In-degree
   - C) Path diameter
   - D) Component count

<details>
<summary>Show Answer</summary>

**B) In-degree** — Because the directed edge points *from* the citing paper (`PaperA`) *to* the cited paper (`PaperB`), every incoming `:CITES` edge into `PaperB` represents one received citation. Out-degree measures how many papers `PaperA` cites.

</details>

2. Why does `Author rdfs:subClassOf Agent` belong in the TBox rather than the ABox?
   - A) It is a terminological rule about classes, not a fact about one individual
   - B) It is a temporary log line
   - C) It cannot be represented in Turtle
   - D) It is a SQL primary key

<details>
<summary>Show Answer</summary>

**A) It is a terminological rule about classes, not a fact about one individual** — The TBox (Terminological Box) defines classes, hierarchies, and property constraints (`Author ⊑ Agent`), whereas the ABox (Assertional Box) stores facts about specific instances like `oa:A5023888391 rdf:type onto:Author`.

</details>

3. Which progression is ordered from **least** to **most** formal semantic expressivity?
   - A) Ontology → Taxonomy → Controlled Vocabulary
   - B) Controlled Vocabulary → Taxonomy → Thesaurus → Ontology
   - C) Knowledge Graph → Controlled Vocabulary → Taxonomy
   - D) Thesaurus → Controlled Vocabulary → Ontology

<details>
<summary>Show Answer</summary>

**B) Controlled Vocabulary → Taxonomy → Thesaurus → Ontology** — Controlled vocabularies standardize terms; taxonomies add `broader/narrower` hierarchies; thesauri add associative/synonym links (`SKOS`); ontologies add formal logic, classes, and inference rules (`OWL`).

</details>

4. When is a Knowledge Graph **not** recommended?
   - A) Multi-hop fraud detection
   - B) Cross-team metadata lineage
   - C) Simple flat time-series sensor logging with no cross-entity hops
   - D) GraphRAG over connected documents

<details>
<summary>Show Answer</summary>

**C) Simple flat time-series sensor logging with no cross-entity hops** — Append-only telemetry with no entity relationships or multi-hop traversals is far cheaper and faster in a time-series or columnar store.

</details>

5. Both Neo4j LPGs and RDF graphs are mathematically:
   - A) Unweighted trees
   - B) Directed labeled multigraphs
   - C) Undirected planar graphs
   - D) Relational tables

<details>
<summary>Show Answer</summary>

**B) Directed labeled multigraphs** — Both models support directed edges with labels (relationship types in LPG, predicate IRIs in RDF) and allow multiple distinct edges between the same pair of nodes.

</details>

---

## Summary

> [!cheatsheet] Module 1 Foundations — Master Cheat Sheet
> ### 1. Core Synthesis
> - **Data Models:** SQL (ACID/flat aggregates), Document (nested trees), Graph (3+ hop traversals).
> - **Graph Theory:** Directed labeled multigraphs; check `in_degree` vs. `out_degree`, `visited` sets, and DAGs.
> - **KR & Spectrum:** Vocab → Taxonomy → SKOS → OWL → KG; keep **TBox** (`ontologies/`) separate from **ABox** (`data/`).
>
> ### 2. ADR-01 Anchors (Track A)
> - **Base IRI:** `https://kg.example.org/openalex/` (`oa:`) · **Ontology IRI:** `.../ontology#`
> - **Entities:** `Work`, `Author`, `Institution`, `Source`, `Topic`
>
> ### 3. Module 1 Gate Checklist
> - [ ] `schemas/ADR-01.md` published with Base IRI, ABox, and TBox sections
> - [ ] `python src/verify_module_1.py` passes ADR, `networkx` DAG, and `rdflib` TBox/ABox checks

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
