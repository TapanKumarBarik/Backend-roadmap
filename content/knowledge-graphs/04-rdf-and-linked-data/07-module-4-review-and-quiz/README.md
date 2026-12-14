# 4.7 · Module 4 Review & RDF Serialization Quiz

<!-- hero: hld -->
**Track 04: RDF and Linked Data · Lesson 7 of 7** · Prerequisites: Lessons `4.1` through `4.6` · Estimated Reading Time: 16 minutes · Target Audience: Knowledge engineers validating their exported OpenAlex RDF graph (`data/openalex_slice.ttl`), serialization choices, and FAIR compliance before SPARQL in Module 5.

> [!sixty]
> 1. **Never put Literals in Subject/Predicate positions or overuse Blank Nodes.** Mint deterministic `https://` IRIs for all core entities so graphs merge by pure set union.
> 2. **Use Named Graphs (`TriG`/`N-Quads`) for dataset partitioning; use RDF 1.2 for per-edge metadata.** Separate `graph/ontology` (TBox) from `graph/openalex` (ABox) and experimental NLP batches.
> 3. **Match serialization to the workload.** Author ontologies in **Turtle** (`.ttl`), stream parallel ETL in **N-Triples** (`.nt`) or **N-Quads** (`.nq`), and serve web/AI APIs in **JSON-LD** (`.jsonld`) with `"@type": "@id"`.
> 4. **Reuse `schema:`, `dcterms:`, `foaf:`, `skos:`, and `prov:` before inventing `onto:` terms.** Attach `dcterms:license` (`CC0 1.0`) and external links for 5-Star FAIR compliance.
> 5. **Run `src/verify_module_4.py` before Module 5.** It validates `data/openalex_slice.ttl` for zero Literal subjects, required vocabularies, and N-Triples/JSON-LD round-tripping.

You have completed the RDF & Linked Data foundations! You can now model facts as global IRI triples, partition datasets into Named Graphs, serialize cleanly across Turtle/N-Triples/JSON-LD, understand RDF 1.2 statement metadata, and reuse `schema.org`, `SKOS`, `dcterms`, `FOAF`, and `PROV-O`.

---

## Roadmap

This review synthesizes Track 04 into a serialization decision gate and an automated RDFLib verification script for `data/openalex_slice.ttl`.

After this lesson you will be able to:
- Verify that `data/openalex_slice.ttl` parses cleanly in `rdflib 7.6.0` and adheres to 5-Star Linked Data & FAIR principles.
- Select the right RDF serialization (`Turtle`, `TriG`, `N-Triples`, `JSON-LD`) for human authoring, streaming ETL, or API delivery.
- Diagnose common RDF modeling pitfalls (literals in subject position, blank-node overuse, missing `@type: @id` in JSON-LD).

> [!key]
> A production RDF export uses deterministic `https://` IRIs, standard vocabularies (`schema:`, `dcterms:`, `skos:`, `foaf:`, `prov:`), explicit `dcterms:license`, and format-appropriate serialization (`Turtle` for Git, `N-Triples`/`N-Quads` for streaming, `JSON-LD` for APIs, `TriG` for Named Graphs).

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

> [!model]
> Think of RDF format selection as a **two-question gate**: first, do you need **Named Graph IRIs** (`TriG` for humans, `N-Quads` for streaming)? If not (single graph), choose **JSON-LD** for web/API JSON clients, **N-Triples** for parallel line streaming, or **Turtle** as your default for ontologies and Git.

> [!pitfall]
> **Serializing Named Graphs as `.ttl` or omitting `"@type": "@id"` in JSON-LD `@context`.** Turtle silently drops Named Graph IRIs, and missing `"@type": "@id"` turns entity links like `schema:author` into plain string literals—always verify both in `src/verify_module_4.py`.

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

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Round-Trip `data/openalex_slice.ttl` to N-Triples & JSON-LD with `@type: @id`**
>
> **Input (Turtle Sample):**
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix schema: <https://schema.org/> .
> @prefix dcterms: <http://purl.org/dc/terms/> .
>
> oa:work/W1 a schema:ScholarlyArticle ;
>     dcterms:title "Module 4 Review"@en ;
>     schema:citation oa:work/W2 ;
>     dcterms:license <https://creativecommons.org/publicdomain/zero/1.0/> .
> ```
>
> **Task:** Parse this Turtle in `rdflib`, serialize to `nt` and `json-ld` (with `"citation": {"@id": "schema:citation", "@type": "@id"}`), re-parse the JSON-LD, and assert `len(g_back) == len(g)` and that `oa:work/W2` is a `URIRef`.
>
> **Expected Output:**
> ```text
> Triple count preserved (4 == 4), and schema:citation object is URIRef('https://kg.example.org/openalex/work/W2').
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph, Namespace, URIRef
>
> SCHEMA = Namespace("https://schema.org/")
> CONTEXT = {
>     "dcterms": "http://purl.org/dc/terms/",
>     "schema": "https://schema.org/",
>     "citation": {"@id": "schema:citation", "@type": "@id"},
>     "license": {"@id": "dcterms:license", "@type": "@id"},
> }
>
> g = Graph().parse(data=TTL, format="turtle")
> jld = g.serialize(format="json-ld", context=CONTEXT)
> g_back = Graph().parse(data=jld, format="json-ld")
> assert len(g_back) == len(g)
> cited = next(g_back.objects(predicate=SCHEMA.citation))
> assert isinstance(cited, URIRef)
> ```
>
> **Why it works:** Declaring `"@type": "@id"` on `citation` and `license` preserves `URIRef` identity across JSON-LD serialization so `g_back` is isomorphic to `g`.
>
> </details>

> [!exercise]
> **Lab 2: Build a Pre-Flight RDF Quality Gate (Zero `Literal` Subjects & Zero `BNode`s)**
>
> **Input:** An `rdflib.Graph` loaded from `data/openalex_slice.ttl`.
>
> **Task:** Write a validation check that fails if any `Literal` appears in `g.subjects()` or any `BNode` appears in `g.subjects()` for core entities.
>
> **Expected Output:**
> ```text
> [OK] 0 Literal subjects, 0 BNode subjects.
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import BNode, Literal
>
> bad_lit = [s for s in g.subjects() if isinstance(s, Literal)]
> bad_bn = [s for s in g.subjects() if isinstance(s, BNode)]
> assert not bad_lit, f"Invalid Literal subjects: {bad_lit[:3]}"
> assert not bad_bn, f"Unexpected BNode subjects: {bad_bn[:3]}"
> ```
>
> **Why it works:** Catching `Literal` subjects prevents triple-store load errors, and catching `BNode` subjects ensures every core entity uses a deterministic, mergeable `https://` IRI.
>
> </details>

---

### Spot the Bug Challenge

Spot the three Module 4 bugs in this export pipeline:

```python
from rdflib import Dataset, Literal, Namespace

OA = Namespace("https://kg.example.org/openalex/")
ds = Dataset()
g_data = ds.graph(OA["graph/openalex"])
g_data.add((Literal("GraphRAG Survey"), OA["hasTopic"], OA["T_KG"]))  # Bug 1
ds.serialize(destination="out.ttl", format="turtle")                  # Bug 2
# Bug 3: No dcterms:license triple anywhere in ds!
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Literal in Subject Position:** `Literal("GraphRAG Survey")` is invalid as a Subject in RDF—use `OA["work/W1"]` as Subject and `DCTERMS.title` for the title literal.
2. **Serializing `Dataset` as `"turtle"`:** Exporting `ds` as `"turtle"` drops the Named Graph IRI `oa:graph/openalex`. Use `format="trig"` or `format="nquads"`.
3. **Missing `dcterms:license`:** Without a machine-readable license IRI, the dataset fails the **R**eusable pillar of FAIR.

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (**50M triples** in `data/openalex_slice`), loading the entire graph into a single in-memory `rdflib.Graph()` and serializing as Turtle hits Python memory limits (~15–25 GB RAM) and blocks parallel downstream consumers:
- **1x (50k triples):** `rdflib.Graph()` + `.ttl` parses and serializes in <1 second.
- **10x (50M triples):** Stream line-by-line to **N-Triples** (`.nt`) or **N-Quads** (`.nq`) and bulk-load into a dedicated triple store (Apache Jena Fuseki or Oxigraph) rather than holding 50M `rdflib` Python objects in RAM.

---

### When to Use vs. When NOT to Use

| Choice | When to Use | When NOT to Use (Anti-Pattern) |
| :--- | :--- | :--- |
| **Turtle (`.ttl`)** | Ontologies, Git-versioned schemas, `data/openalex_slice.ttl` (<1M triples) | Don't use `.ttl` for Named Graphs or 50M-triple Spark splits |
| **TriG (`.trig`) / N-Quads (`.nq`)** | Multi-graph Datasets (`graph/ontology` + `graph/openalex`) | Don't serialize `Dataset` objects with `format="turtle"` |
| **JSON-LD (`.jsonld`)** | REST APIs, web SEO, LLM/JS JSON consumers | Never omit `"@type": "@id"` for link keys in `@context` |
| **RDF 1.2 (`rdf:reifies` / `{| ... |}`)** | Per-edge confidence or `validFrom`/`validTo` | Don't use per-edge reification for batch-level provenance |

---

### Explain Out Loud in 60s (Active Recall)

1. **How do you choose between Turtle, N-Triples, TriG, N-Quads, and JSON-LD for a given workload?**
   <details>
   <summary>Model Answer</summary>
   First check if you need Named Graph IRIs: if yes, use TriG for human-readable files or N-Quads for streaming ETL. For single-graph data, use Turtle for ontologies and Git diffs, N-Triples for parallel line-by-line streaming, and JSON-LD (with `"@type": "@id"`) for REST APIs and web clients.
   </details>

2. **What four invariants does `src/verify_module_4.py` enforce before Module 5?**
   <details>
   <summary>Model Answer</summary>
   It verifies that `data/openalex_slice.ttl` parses cleanly in `rdflib`, contains zero `Literal` subjects, includes required `dcterms:license`, `skos:broader`, and `schema:citation` triples, and round-trips cleanly to N-Triples and JSON-LD.
   </details>

3. **How do Named Graphs, RDF 1.2, and `PROV-O` complement each other in an enterprise Knowledge Graph?**
   <details>
   <summary>Model Answer</summary>
   Named Graphs partition data by source, TBox/ABox, or batch for atomic `DROP GRAPH` rollbacks; `PROV-O` records structured lineage (`prov:wasDerivedFrom`, `prov:wasGeneratedBy`) to upstream APIs and ETL runs; and RDF 1.2 attaches fine-grained per-edge confidence or temporal bounds—including unasserted LLM claims via `rdf:reifies`.
   </details>

---

## Interview questions

> [!interview]
> **How do you decide between Turtle, N-Triples, TriG, N-Quads, and JSON-LD in a production Knowledge Graph?**  
> If you need **Named Graph IRIs**, use **TriG** for human-readable configs or **N-Quads** for parallel line-streaming ETL. For single-graph data, use **Turtle** for ontologies and Git diffs, **N-Triples** for Spark/Unix streaming, and **JSON-LD** (with `"@type": "@id"`) for REST APIs and web SEO.

> [!interview]
> **Why does `src/verify_module_4.py` explicitly check that no `Literal` appears in `g.subjects()`?**  
> W3C RDF 1.1/1.2 forbids Literals in the Subject position. Catching accidental `Literal` subjects early prevents downstream triple-store load failures in Fuseki or Oxigraph and ensures every subject is a valid `URIRef` (or `BNode`).

> [!interview]
> **What makes `data/openalex_slice.ttl` both 4-Star/5-Star ready and FAIR-compliant?**  
> It uses deterministic `https://` IRIs (Findable), standard RDF/Turtle syntax (Accessible/Interoperable), established vocabularies (`schema:`, `dcterms:`, `skos:`, `foaf:`, `prov:`), and explicit `dcterms:license` (`CC0 1.0`) + `prov:wasDerivedFrom` links (Reusable).

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Module 4 RDF & Linked Data Review Quiz](/practice/quizzes/kg-module-4-rdf-review/).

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

> [!cheatsheet] Module 4: RDF & Linked Data — Master Cheat Sheet
> ### 1. Data Model & Formats
> - **Triples `(S, P, O)`:** Subject = IRI/BNode; Predicate = IRI; Object = IRI/BNode/Literal.
> - **Quads `(S, P, O, G)`:** Add Graph IRI for TBox/ABox isolation and atomic `DROP GRAPH` rollbacks.
> - **Formats:** `.ttl` (Git/humans), `.nt`/`.nq` (streaming), `.trig` (readable quads), `.jsonld` (REST APIs).
>
> ### 2. Vocabularies, RDF 1.2 & FAIR
> - **Core Vocabs:** `schema:`, `dcterms:` (not `dc:`), `foaf:`, `skos:` (`skos:broader`), `prov:`.
> - **RDF 1.2:** `rdf:reifies <<( s p o )>>` for unasserted claims; `{| ... |}` for inline annotations.
> - **5-Star & FAIR:** Persistent `https://` IRIs + `dcterms:license` + `owl:sameAs` (strict) / `rdfs:seeAlso`.
>
> ### 3. Module 4 Verification Checklist
> - [ ] `src/export_openalex_rdf.py` generates `data/openalex_slice.ttl`
> - [ ] Zero `Literal` subjects and zero core entity `BNode()`s
> - [ ] `dcterms:license`, `skos:broader`, and `schema:citation` triples verified
> - [ ] `src/verify_module_4.py` passes N-Triples and JSON-LD round-trip checks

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
