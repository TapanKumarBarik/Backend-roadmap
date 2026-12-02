# 1.6 · Module 1 Review & Knowledge Representation Quiz

Before writing Cypher or OWL schemas in Modules 2–7, let's lock in the mental models from Module 1, verify your graph-theory & KR intuition in Python, and publish **ADR-01 (Architecture Decision Record)** for your Guided Project.

---

## Learning Objectives

- Synthesize graph theory (`in-degree`, `out-degree`, `DAGs`, `shortest paths`) and KR distinctions (`Semantic Spectrum`, `TBox` vs. `ABox`) through scenario questions.
- Map OpenAlex (or your chosen track) entities onto the semantic spectrum in `schemas/ADR-01.md`.
- Distinguish when a Knowledge Graph outperforms SQL/Document stores—and when it is overkill.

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

## Architecture Decision Flow: Should This Be a Knowledge Graph?

Before committing to a graph database or triple store, walk through this decision gate to avoid "graph-shaped" over-engineering:

```mermaid
flowchart TD
  Q1{"Frequent 3+ hop traversals<br/>or recursive paths?"} -->|"No"| Q2{"Heterogeneous entities<br/>& evolving schema?"}
  Q2 -->|"No"| SQL["Use PostgreSQL or<br/>Time-Series / Document Store"]
  Q2 -->|"Yes"| KG["Knowledge Graph Justified"]
  Q1 -->|"Yes"| KG
  KG --> Q3{"Need open-world OWL reasoning<br/>or global IRI federation?"}
  Q3 -->|"Yes"| RDF["RDF / Triple Store + OWL/SHACL"]
  Q3 -->|"No"| LPG["Labeled Property Graph (Neo4j)"]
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

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Confusing `in-degree` and `out-degree` on `(PaperA)-[:CITES]->(PaperB)` | Counting references *made* by a paper instead of citations *received* | Measure `in_degree` for citations received; `out_degree` for bibliography length |
| Mixing TBox axioms and ABox instances in the same ad-hoc JSON blob | Schema rules cannot be reasoned over or validated independently | Keep TBox (`rdfs:subClassOf`, `owl:Class`) in `ontologies/` and ABox in `data/` |
| Treating a simple flat time-series log as a Knowledge Graph | High operational overhead with zero multi-hop query benefit | Use a time-series or relational table unless 3+ hop links drive value |
| Labeling a flat tag list an "Ontology" | Stakeholders expect logical inference where only keywords exist | Place artifacts accurately on the Semantic Spectrum (`Vocab -> Taxonomy -> SKOS -> OWL`) |

---

## Module 1 Mastery Quiz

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
