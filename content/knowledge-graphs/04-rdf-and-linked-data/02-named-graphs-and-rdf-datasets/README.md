---
title: "4.2 Named Graphs and RDF Datasets (TriG & N-Quads)"
seo_title: "Named Graphs, TriG & N-Quads in RDF (Lesson 4.2)"
description: "Partition RDF triples into Named Graphs using TriG and N-Quads for provenance, multi-tenancy, and ontology vs instance separation."
slug: "named-graphs-and-rdf-datasets"
primary_keyword: "rdf named graphs trig n-quads"
secondary_keywords:
  - "rdf dataset vs rdf graph"
  - "rdflib conjunctivegraph dataset"
  - "named graphs provenance"
difficulty: "Beginner"
reading_time: "25 min"
prerequisites:
  - "4.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
---

# 4.2 · Named Graphs and RDF Datasets (TriG & N-Quads)

Imagine your Knowledge Graph ingests facts from three sources: curated OpenAlex metadata (`CC0`), an automated NLP extractor (which sometimes makes mistakes), and a temporary test batch. If you dump all triples into one flat bucket, how do you **delete or re-run just the NLP extractor's triples** without touching the curated OpenAlex facts?

**Named Graphs** add a fourth element—a **Graph IRI**—turning `(S, P, O)` triples into `(S, P, O, G)` **quads**. An **RDF Dataset** is simply a collection containing one unnamed **Default Graph** plus zero or more **Named Graphs**.

---

## Learning Objectives

- Partition triples into named graphs for provenance, versioning, and multi-tenancy.
- Distinguish an **RDF Graph** from an **RDF Dataset**.

---

## Prerequisites

- [Lesson 4.1: RDF Fundamentals](../01-rdf-fundamentals-triples-iris-literals-blanks/README.md).

---

## Core Concepts

### 1. RDF Graph vs. RDF Dataset
- **RDF Graph:** A single set of `(S, P, O)` triples (serialized as Turtle or N-Triples).
- **RDF Dataset:** One **Default Graph** + zero or more **(Graph IRI, RDF Graph)** pairs (serialized as **TriG** or **N-Quads**).

### 2. Why Named Graphs Matter in Production
1. **Batch Reloads:** Drop and replace `<https://kg.example.org/graph/nlp-v1>` cleanly in one SPARQL `DROP GRAPH` command.
2. **TBox / ABox Separation:** Keep `graph/ontology` separate from `graph/openalex-data`.
3. **Graph-Level Provenance & Access Control:** Attach license, timestamp, or tenant permissions directly to the Graph IRI!

---

## Visual Diagram: RDF Dataset Partitioning

```mermaid
flowchart TB
  DS["RDF Dataset"] --> DG["Default Graph<br/>(Merged View / Metadata)"]
  DS --> G1["Named Graph: graph/ontology<br/>(TBox Classes & Properties)"]
  DS --> G2["Named Graph: graph/openalex<br/>(Curated CC0 Facts)"]
  DS --> G3["Named Graph: graph/nlp-v1<br/>(Extracted Concepts)"]
```

*Caption: An RDF Dataset groups triples into isolated Named Graphs alongside an optional Default Graph.*

---

## Hands-On Walkthrough: Manage Named Graphs in Python (`rdflib 7.6.0`)

Create `src/m4_named_graphs.py`:

```python
from rdflib import Dataset, Literal, Namespace
from rdflib.namespace import RDF

OA = Namespace("https://kg.example.org/openalex/")
ONTO = Namespace("https://kg.example.org/openalex/ontology#")
GRAPH_ONTO = OA["graph/ontology"]
GRAPH_DATA = OA["graph/openalex"]


def main() -> None:
    ds = Dataset()
    ds.bind("oa", OA)
    ds.bind("onto", ONTO)

    # 1. TBox graph
    g_onto = ds.graph(GRAPH_ONTO)
    g_onto.add((ONTO.Work, RDF.type, ONTO.Class))

    # 2. ABox graph
    g_data = ds.graph(GRAPH_DATA)
    g_data.add((OA["W1"], RDF.type, ONTO.Work))
    g_data.add((OA["W1"], ONTO.title, Literal("Named Graphs in Practice", lang="en")))

    print(f"Total quads across dataset: {len(ds)}")
    print(ds.serialize(format="trig"))


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Trying to serialize a multi-graph `Dataset` as `"turtle"` instead of `"trig"` or `"nquads"`.
   - **Fix:** Turtle only supports a single graph; use `format="trig"` (human-readable) or `format="nquads"` (streaming line-by-line) for datasets.

---

## Practice Exercises

### Easy: Drop One Named Graph
Using `ds.remove_graph(GRAPH_DATA)` in Python, prove that `GRAPH_ONTO` remains intact while `GRAPH_DATA` is cleared.

<details>
<summary>Show Solution</summary>

```python
ds.remove_graph(GRAPH_DATA)
print("Remaining in ontology graph:", len(ds.graph(GRAPH_ONTO)))
```

</details>

### Medium: Serialize as N-Quads
Change `format="trig"` to `format="nquads"` and observe how every line ends with the 4th Graph IRI element.

<details>
<summary>Show Solution</summary>

Each line in N-Quads has `<S> <P> <O> <G> .`—ideal for line-by-line bulk streaming.

</details>

### Challenging: Graph-Level Provenance
Add triples in the Default Graph recording `(GRAPH_DATA, dcterms:license, URIRef("https://creativecommons.org/publicdomain/zero/1.0/"))`.

<details>
<summary>Show Solution</summary>

```python
from rdflib import URIRef
from rdflib.namespace import DCTERMS
ds.default_context.add((GRAPH_DATA, DCTERMS.license, URIRef("https://creativecommons.org/publicdomain/zero/1.0/")))
```

</details>

---

## Quiz

1. What is an **RDF Dataset**?
   - A) One Default Graph plus zero or more Named Graphs
   - B) A single Turtle file
   - C) A SQL database
   - D) A Neo4j Bolt session
2. Which format extends Turtle with `{ ... }` blocks for Named Graphs?
   - A) TriG
   - B) N-Triples
   - C) CSV
   - D) YAML
3. What is a major operational benefit of Named Graphs?
   - A) You can reload or delete one data source's triples cleanly without touching other sources
   - B) It removes IRIs
   - C) It disables SPARQL
   - D) It converts RDF into PNG

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m4_named_graphs.py` partitioning `graph/ontology` (TBox) and `graph/openalex` (ABox) in TriG.

---

## Summary
1. **Named Graphs** turn triples into `(S, P, O, G)` **quads**.
2. Use **TriG** (readable) or **N-Quads** (streaming) to serialize RDF Datasets.
3. Partitioning by source/TBox makes reloads, provenance, and access control clean.

---

## Glossary
- **Named Graph:** An RDF graph identified by a Graph IRI inside an RDF Dataset.
- **RDF Dataset:** A collection of one Default Graph and zero or more Named Graphs.
- **TriG / N-Quads:** Standard W3C formats for serializing multi-graph RDF Datasets.

---

## Next Lesson
In [Lesson 4.3: RDF Serialization Formats: Turtle, N-Triples, and JSON-LD](../03-rdf-serialization-turtle-ntriples-jsonld/README.md), you will compare all major RDF syntaxes and expose Linked Data via **JSON-LD** APIs.

---

## Further Reading
- [RDF 1.1 TriG Specification](https://www.w3.org/TR/trig/) — W3C Recommendation
- [RDF 1.1 N-Quads Specification](https://www.w3.org/TR/n-quads/) — W3C Recommendation

---

## BIBLE UPDATE
- **Lesson:** `4.2 — Named Graphs & RDF Datasets` — Covered TriG, N-Quads, and `rdflib.Dataset` partitioning (`src/m4_named_graphs.py`).
- **New Glossary Entries:** `Named Graph`, `RDF Dataset`, `TriG / N-Quads`.
- **Project Schema & State:** `src/m4_named_graphs.py` added.
- **Technical Decisions:** Separate `graph/ontology` and `graph/openalex` named graphs in Fuseki/TriG.
- **Verification Items:** None.
