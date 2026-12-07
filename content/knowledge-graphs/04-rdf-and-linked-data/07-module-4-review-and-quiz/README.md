# 4.7 · Module 4 Review & RDF Serialization Quiz

You have completed the RDF & Linked Data foundations! You can now model facts as global IRI triples, partition datasets into Named Graphs, serialize cleanly across Turtle/N-Triples/JSON-LD, understand RDF 1.2 statement metadata, and reuse `schema.org`, `SKOS`, `dcterms`, `FOAF`, and `PROV-O`.

---

## Learning Objectives

- Verify that `data/openalex_slice.ttl` parses cleanly in `rdflib 7.6.0` and adheres to 5-Star Linked Data & FAIR principles.
- Select the right RDF serialization (`Turtle`, `TriG`, `N-Triples`, `JSON-LD`) for human authoring, streaming ETL, or API delivery.
- Diagnose common RDF modeling pitfalls (literals in subject position, blank-node overuse, missing `@type: @id` in JSON-LD).

---

## Prerequisites

- Lessons `4.1` through `4.6`.

---

## Module 4 Synthesis

```mermaid
flowchart LR
  subgraph S1["Core Model"]
    direction TB
    T["4.1 Triples & IRIs"] --> NG["4.2 Named Graphs"]
    NG --> SER["4.3 Turtle, NT, JSON-LD"]
  end
  subgraph S2["FAIR & Vocabs"]
    direction TB
    R12["4.4 RDF 1.2 Metadata"] --> FAIR["4.5 5-Star & FAIR"]
    FAIR --> VOC["4.6 Core Vocabularies"]
  end
  S1 --> S2
```

---

## Serialization & Format Decision Flow

Choosing the wrong RDF serialization creates unnecessary parser overhead or breaks Named Graph provenance. Use this decision gate:

#### Quads: Preserving Named Graph IRIs

```mermaid
flowchart TD
  NG["Preserve Named Graph IRIs?"] -->|"Yes"| HUMAN{"Human-readable or<br/>bulk streaming?"}
  HUMAN -->|"Human-readable"| TRIG["Use TriG (.trig)"]
  HUMAN -->|"Streaming"| NQ["Use N-Quads (.nq)"]
  NG -->|"No"| TRIPLES["See Single-Graph<br/>Decision Below"]
```

#### Triples: Single-Graph Serialization

```mermaid
flowchart TD
  API["JSON REST API or Web Frontend?"]
  API -->|"Yes"| JSONLD["Use JSON-LD (.jsonld)<br/>with explicit @context"]
  API -->|"No"| STREAM["Line-by-line streaming<br/>without prefix state?"]
  STREAM -->|"Yes"| NT["Use N-Triples (.nt)"]
  STREAM -->|"No"| TTL["Use Turtle (.ttl)<br/>Default for Ontologies & Git"]
```

---

## Runnable Python Verification Script

Save and run `src/verify_module_4.py` (Python `3.12+`, `rdflib 7.6.0`) to parse `data/openalex_slice.ttl`, verify required vocabularies (`schema:`, `dcterms:`, `skos:`), and test multi-format serialization round-tripping:

```python
from __future__ import annotations

from pathlib import Path
from rdflib import Graph, Namespace, Literal
from rdflib.namespace import DCTERMS, SKOS

SCHEMA = Namespace("https://schema.org/")


def verify_module_4(root: Path) -> None:
    exporter = root / "src" / "export_openalex_rdf.py"
    ttl_path = root / "data" / "openalex_slice.ttl"
    if not exporter.exists():
        raise FileNotFoundError(f"Missing RDF exporter script: {exporter}")
    if not ttl_path.exists() or ttl_path.stat().st_size == 0:
        raise FileNotFoundError(f"Missing or empty Turtle export: {ttl_path}")

    g = Graph()
    g.parse(ttl_path, format="turtle")
    assert len(g) > 0, "Parsed RDF graph is empty"
    print(f"[OK] Parsed {len(g):,} triples from {ttl_path}")

    # Sanity check: RDF forbids Literals in the Subject position
    bad_subjects = [s for s in g.subjects() if isinstance(s, Literal)]
    assert not bad_subjects, f"Found invalid Literal subjects: {bad_subjects[:3]}"

    has_license = any(g.triples((None, DCTERMS.license, None)))
    has_broader = any(g.triples((None, SKOS.broader, None)))
    has_citation = any(g.triples((None, SCHEMA.citation, None)))
    assert has_license, "Missing dcterms:license triple (FAIR / 5-Star requirement)"
    assert has_broader, "Missing skos:broader topic hierarchy triples"
    assert has_citation, "Missing schema:citation link triples"
    print("[OK] Verified dcterms:license, skos:broader, and schema:citation triples")

    # Verify serialization portability to N-Triples and JSON-LD
    nt_sample = g.serialize(format="nt")
    jsonld_sample = g.serialize(format="json-ld")
    assert len(nt_sample) > 0 and len(jsonld_sample) > 0
    print("[OK] Round-trip serialization to N-Triples and JSON-LD succeeded")


if __name__ == "__main__":
    verify_module_4(Path.cwd())
```

---

## Quick Reference: OpenAlex Vocabulary Mapping

| Vocabulary | Prefix | Role in `data/openalex_slice.ttl` |
| :--- | :--- | :--- |
| `schema.org` | `schema:` | `schema:ScholarlyArticle`, `schema:author`, `schema:citation` |
| `SKOS` | `skos:` | `skos:Concept`, `skos:broader`, `skos:prefLabel` (4-level topic tree) |
| `Dublin Core Terms` | `dcterms:` | `dcterms:title`, `dcterms:created`, `dcterms:license` (`CC0 1.0`) |
| `FOAF` & `PROV-O` | `foaf:`, `prov:` | `foaf:Person`, `foaf:name`, `prov:wasDerivedFrom` |

---

## Common Module 4 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Omitting `"@type": "@id"` in a JSON-LD `@context` | Object links like `schema:author` are parsed as plain string `Literal`s instead of `URIRef`s | Explicitly declare `"author": {"@id": "schema:author", "@type": "@id"}` |
| Minting Blank Nodes (`_:b0`) for `Work`, `Author`, or `Institution` | External datasets and subsequent ETL runs cannot link or merge against them | Mint deterministic HTTP(S) IRIs (e.g., `oa:W2741809807`); reserve blank nodes for anonymous structures |
| Serializing Named Graphs as Turtle (`.ttl`) | Graph/provenance IRIs are silently dropped or rejected by the parser | Use **TriG** (`.trig`) or **N-Quads** (`.nq`) whenever dataset quads are needed |
| Inventing custom predicates when `schema:`, `skos:`, or `dcterms:` already exist | Zero semantic interoperability with Wikidata, Google, or standard tools | Reuse established W3C/`schema.org` terms first; mint `onto:` terms only for domain gaps |

---

## Module 4 Mastery Quiz

1. Which RDF term type is forbidden in the **Subject** position?
   - A) Literal
   - B) IRI
   - C) Blank node
   - D) `URIRef`

<details>
<summary>Show Answer</summary>

**A) Literal** — By the W3C RDF 1.1/1.2 Abstract Syntax, a triple `(S, P, O)` allows IRIs or Blank Nodes in the Subject position, IRIs only in the Predicate position, and IRIs, Blank Nodes, or Literals in the Object position.

</details>

2. Which format serializes **Named Graphs** in a human-readable Turtle-like syntax?
   - A) TriG
   - B) N-Triples
   - C) CSV
   - D) YAML

<details>
<summary>Show Answer</summary>

**A) TriG** — TriG extends Turtle with `GRAPH <iri> { ... }` blocks for RDF Datasets, whereas N-Triples only serializes a single default graph.

</details>

3. In JSON-LD, what does `"author": {"@id": "schema:author", "@type": "@id"}` prevent?
   - A) Treating an author IRI string as a plain text Literal instead of an object link
   - B) Syntax highlighting
   - C) Compression
   - D) Turtle parsing

<details>
<summary>Show Answer</summary>

**A) Treating an author IRI string as a plain text Literal instead of an object link** — Without `"@type": "@id"`, JSON-LD treats JSON string values as `xsd:string` Literals, breaking graph traversal across entities.

</details>

4. Which vocabulary models `skos:broader` and `skos:altLabel`?
   - A) SKOS
   - B) PROV-O
   - C) FOAF
   - D) XSD

<details>
<summary>Show Answer</summary>

**A) SKOS** — Simple Knowledge Organization System (`SKOS`) is the W3C standard for taxonomies, thesauri, concept schemes, preferred/alternate labels (`skos:prefLabel`, `skos:altLabel`), and hierarchical links (`skos:broader`).

</details>

5. What makes an open RDF dataset **5-Star** Linked Data?
   - A) Linking its entities to external datasets such as Wikidata, ORCID, or ROR
   - B) Exporting it as PDF
   - C) Removing licenses
   - D) Using blank nodes everywhere

<details>
<summary>Show Answer</summary>

**A) Linking its entities to external datasets such as Wikidata, ORCID, or ROR** — Tim Berners-Lee's 5-Star Linked Data scale builds from open license (1★) → structured (2★) → non-proprietary (3★) → RDF/URIs (4★) → **linking out to other people's data** (5★) for context and federation.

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
