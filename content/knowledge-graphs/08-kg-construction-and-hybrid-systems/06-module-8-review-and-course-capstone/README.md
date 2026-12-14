# Lesson 8.6: Module 8 Review, Final Quiz & Course Capstone

<!-- hero: hld -->
**Track 08: KG Construction & Hybrid Systems · Lesson 6 of 6** · Prerequisites: Modules 0–8 (Lessons 0.1–8.5) · Estimated Reading Time: 35 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Deterministic ETL (`8.1`):** Derive stable IRIs from canonical IDs (`oa:W1001`, `oa:authorship_W1001_A5001`), never `uuid4()` or `BNode()`, so retries remain idempotent.
> 2. **Scalable Entity Resolution (`8.2`):** Use multi-pass blocking (ORCID + `surname + first_initial`) before scoring; prefer Canonical IRI Merging or `skos:exactMatch` over `owl:sameAs`.
> 3. **Neural-Symbolic Link Prediction (`8.3`):** Use KGEs (`RotatE`, `TransE`) for candidate ranking with Filtered MRR/Hits@K, and gate promotions with SHACL + candidate Named Graphs.
> 4. **GraphRAG & Agentic Guardrails (`8.4`):** Ground LLM reads in deterministic Cypher/SPARQL subgraphs and gate LLM writes with `ontologies/openalex-ontology.ttl` + `pyshacl` ("Pydantic at the door, Ontology at the ledger").
> 5. **Governed Operations (`8.5`):** Isolate every batch in a `PROV-O`-stamped Named Graph for 1-second `DROP GRAPH` rollbacks, and enforce `rdflib` + `pyshacl` CI gates on every PR.

Congratulations! You have reached the **Capstone** of the **Ontologies & Knowledge Graphs** course—spanning Property Graphs (`Neo4j` & `Cypher`), Semantic Web standards (`RDF`, `Turtle`, `JSON-LD`, `RDF-star`, `SPARQL`), Formal Ontologies (`RDFS`, `OWL 2`, `Protégé`, `ODPs`, `SKOS`), Reasoning & Validation (`HermiT`, `SHACL`, `pyshacl`), and Hybrid Production Systems (`ETL`, `Entity Resolution`, `KGEs`, `GraphRAG`, `PROV-O`).

---

## Roadmap

This capstone consolidates the entire 8-module Knowledge Graph engineering stack into one end-to-end verification gate and production readiness checklist.

After this lecture you will be able to:
- Connect Property Graphs (Neo4j/Cypher), Semantic Web standards (RDF/SPARQL/OWL/SHACL), and AI pipelines (KGEs/GraphRAG) into one unified architecture.
- Verify deterministic IRI generation, `pyshacl` quarantine routing, and `PROV-O` Named Graph lineage in a runnable Python capstone script.
- Audit your end-to-end Knowledge Graph repository deliverables from raw slice to CI/CD gates.

> [!key]
> A production Knowledge Graph combines deterministic IRIs, scalable Entity Resolution, neural-symbolic SHACL gates, GraphRAG grounding, and `PROV-O` Named Graph governance into one reproducible pipeline.

---

## 1. Full 8-Module Architecture Overview

```mermaid
flowchart TD
    M0["Modules 0-1: Setup & Spectrum"] --> M23["Modules 2-3: Neo4j & Cypher"]
    M0 --> M45["Modules 4-5: RDF & SPARQL"]
    M45 --> M6["Module 6: RDFS, OWL 2 & SKOS"]
    M6 --> M7["Module 7: OWA/CWA & pyshacl"]
    M23 --> M8["Module 8: ETL, ER, KGEs, GraphRAG & PROV-O"]
    M7 --> M8
```

> [!cheatsheet] Module 8 & Course Capstone — Master Cheat Sheet
> ### 1. Hybrid KG Engineering Pillars
> - **Deterministic ETL (`8.1`):** Derive stable IRIs from canonical IDs (`oa:W1001`), never `uuid4()`, so pipeline retries remain idempotent.
> - **Entity Resolution (`8.2`):** Use **Blocking** (ORCID or surname + initial) before pairwise similarity; prefer canonical IRI merging or `skos:exactMatch` over `owl:sameAs`.
> - **Knowledge Graph Embeddings (`8.3`):** `TransE`, `ComplEx`, and `RotatE` score missing links in continuous vector space for link prediction and candidate ranking.
> - **GraphRAG (`8.4`):** Ground LLM retrieval in deterministic subgraph traversals (Cypher / SPARQL `CONSTRUCT`) and constrain LLM-to-KG extraction with `ontologies/openalex-ontology.ttl` + `pyshacl`.
> - **Governance & Lineage (`8.5`):** Load each ETL batch into a dedicated **Named Graph** stamped with **PROV-O** (`prov:wasGeneratedBy`, `prov:generatedAtTime`) for 1-command `DROP GRAPH` rollback.
>
> ### 2. End-to-End Verification Checklist
> - [ ] Deterministic IRIs and `UNIQUE` constraints keep ETL and Neo4j `MERGE` idempotent
> - [ ] Multi-pass blocking + canonical IRI merging prevent $O(N^2)$ hangs and `owl:sameAs` explosions
> - [ ] `pyshacl` + `ont_graph` gates both ETL batches and LLM extraction loops (`dead_letter.ttl` quarantine)
> - [ ] Every batch writes to a `PROV-O`-stamped Named Graph for 1-second `DROP GRAPH` rollback

> [!model]
> Think of the full 8-module stack as a **two-hemisphere brain**: the **Symbolic Hemisphere** (OWL 2, SHACL, SPARQL, `PROV-O`) enforces hard contracts, provenance, and exact logic, while the **Neural/Scale Hemisphere** (Neo4j, KGEs, GraphRAG) handles fast traversals, fuzzy discovery, and natural-language interfaces.

> [!pitfall]
> **Treating the capstone as separate disconnected scripts.** If Neo4j, Fuseki, KGEs, and LLM agents each read raw JSONL independently without sharing the `pyshacl` + canonical-IRI gate, your stores will drift immediately. Route every writer through the same validated gate.

---

## 2. Production ETL, Validation & Rollback Sequence

```mermaid
sequenceDiagram
    autonumber
    participant ETL as "Source & ETL + ER"
    participant GATE as "pyshacl Gate"
    participant STORE as "Fuseki / DLQ"

    ETL->>ETL: Extract JSONL & mint IRIs (oa:W1001)
    ETL->>GATE: Validate batch (openalex-shapes.ttl)
    alt conforms == True
        GATE->>STORE: Load Named Graph + PROV-O
    else conforms == False
        GATE->>STORE: Route to dead_letter.ttl + report
    end
    Note over STORE: Rollback: DROP GRAPH <batch-iri>
```

---

## 3. Common Module 8 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Minting `uuid4()` IRIs inside ETL loops | Re-running a failed batch creates duplicate `:Work` and `:Author` nodes | Derive deterministic IRIs from source IDs (`oa:W1001`) or canonical hashes |
| Running all-pairs Entity Resolution without Blocking | $O(N^2)$ comparisons stall pipelines at 100k+ authors | Group by blocking keys (ORCID, normalized surname + initial) first |
| Using `owl:sameAs` across noisy external datasets | Minor attribute conflicts cascade into global OWL inconsistencies | Merge to a canonical IRI during ETL or link with `skos:exactMatch` / `skos:closeMatch` |
| Loading unvalidated LLM triples into the Default Graph | Hallucinated predicates pollute production and cannot be rolled back cleanly | Gate with `pyshacl` against `shapes/openalex-shapes.ttl` and isolate batches in `PROV-O` Named Graphs |

---

## 4. Runnable Python Verification Script (`rdflib 7.6.0` + `pyshacl 0.40.2`)

Run this **Python 3.12+** Capstone verification script to confirm deterministic IRI generation, `pyshacl` batch gating, `dead_letter` quarantine routing, and `PROV-O` Named Graph lineage in a single `Dataset`:

```python
# /// script
# requires-python = ">=3.12"
# dependencies = ["rdflib==7.6.0", "pyshacl==0.40.2"]
# ///
from datetime import datetime, timezone
from pathlib import Path
from rdflib import Dataset, Graph, Literal, Namespace, RDF, XSD
import pyshacl

OA = Namespace("https://openalex.org/")
ONTO = Namespace("https://example.org/openalex/onto#")
PROV = Namespace("http://www.w3.org/ns/prov#")

SAMPLE_SHAPES = """
@prefix sh:   <http://www.w3.org/ns/shacl#> .
@prefix onto: <https://example.org/openalex/onto#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

onto:WorkShape a sh:NodeShape ;
    sh:targetClass onto:Work ;
    sh:property [ sh:path onto:title ; sh:minCount 1 ; sh:datatype xsd:string ] .
"""


def run_capstone_gate(
    shapes_path: Path = Path("shapes/openalex-shapes.ttl"),
) -> None:
    shapes = Graph().parse(shapes_path, format="turtle") if shapes_path.exists() else Graph().parse(data=SAMPLE_SHAPES, format="turtle")
    ds = Dataset()
    batch_iri = OA["batch/2026_12_02"]
    batch_graph = ds.graph(batch_iri)
    dead_letter = Graph()

    records = [
        {"id": "W1001", "title": "GraphRAG with SHACL"},
        {"id": "W_BAD", "title": None},
    ]

    for rec in records:
        cand = Graph()
        subj = OA[rec["id"]]  # Deterministic IRI (idempotent on retries)
        cand.add((subj, RDF.type, ONTO.Work))
        if rec["title"]:
            cand.add((subj, ONTO.title, Literal(rec["title"], datatype=XSD.string)))

        conforms, _, _ = pyshacl.validate(cand, shacl_graph=shapes)
        target = batch_graph if conforms else dead_letter
        for triple in cand:
            target.add(triple)

    # Stamp PROV-O lineage on the Named Graph
    ds.default_context.add((batch_iri, RDF.type, PROV.Entity))
    ds.default_context.add((batch_iri, PROV.generatedAtTime, Literal(datetime.now(timezone.utc).isoformat(), datatype=XSD.dateTime)))

    assert len(batch_graph) == 2, f"Expected 2 valid triples in Named Graph, got {len(batch_graph)}"
    assert len(dead_letter) == 1, f"Expected 1 quarantined triple, got {len(dead_letter)}"
    assert (batch_iri, PROV.generatedAtTime, None) in ds.default_context
    print(f"[PASS] Capstone gate verified (named_graph={len(batch_graph)}, dead_letter={len(dead_letter)}).")


if __name__ == "__main__":
    run_capstone_gate()
```

---

## 5. Quiz (5 Questions)

### Question 1
Why should an RDF ETL pipeline derive deterministic IRIs (e.g., `oa:W1001`) instead of `uuid4()`?
- A) Deterministic IRIs make pipeline retries **idempotent** without creating duplicate nodes.
- B) `rdflib` does not support UUIDs.
- C) `uuid4()` breaks Turtle comments.
- D) Deterministic IRIs disable SHACL.

<details>
<summary>Show Answer</summary>

**A.** Deterministic IRIs ensure re-running failed batches updates or merges cleanly instead of duplicating entities.

</details>

### Question 2
Why is **Blocking** essential before running pairwise similarity in Entity Resolution?
- A) It reduces $O(N^2)$ comparisons by grouping records into small candidate buckets (e.g., ORCID or surname + initial).
- B) It deletes duplicate triples automatically.
- C) It replaces `pyshacl`.
- D) It converts Neo4j to Fuseki.

<details>
<summary>Show Answer</summary>

**A.** Blocking makes Entity Resolution tractable on millions of entities.

</details>

### Question 3
Why is `owl:sameAs` dangerous when linking noisy external datasets?
- A) `owl:sameAs` is transitive and symmetric, merging *all* properties and often causing global ontology inconsistencies on minor mismatches.
- B) `owl:sameAs` is only valid in Cypher.
- C) `owl:sameAs` deletes `rdfs:label`.
- D) `owl:sameAs` turns CWA into OWA.

<details>
<summary>Show Answer</summary>

**A.** Prefer canonical IRI merging in ETL or `skos:exactMatch` / `skos:closeMatch` for external concept links.

</details>

### Question 4
How do you prevent an LLM-to-KG extraction pipeline from inventing non-standard predicates?
- A) Constrain the prompt to `ontologies/openalex-ontology.ttl` and validate every extracted batch with `pyshacl` (`shapes/openalex-shapes.ttl`) before loading.
- B) Turn off `sh:datatype`.
- C) Let the LLM run `DROP GRAPH` directly.
- D) Use `TransE` instead of `rdflib`.

<details>
<summary>Show Answer</summary>

**A.** Ontology-guided prompting + `pyshacl` validation gates stop schema drift before it reaches production.

</details>

### Question 5
What is the cleanest way to support instant rollback of a bad ETL batch in an RDF triple store?
- A) Load each batch into a dedicated **Named Graph** stamped with **PROV-O** metadata so you can `DROP GRAPH` cleanly.
- B) Put everything into the Default Graph.
- C) Delete the entire server disk.
- D) Remove `rdfs:label` from the ontology.

<details>
<summary>Show Answer</summary>

**A.** Named Graphs + `PROV-O` lineage isolate every batch for auditing and 1-command rollback.

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-module-8-capstone/)

---

## Practice Labs & Active Recall

### Lab 1: End-to-End Capstone Verification Gate
> [!exercise]
> **Goal:** Run a 3-record OpenAlex slice through the complete Module 8 pipeline (Deterministic IRI -> `pyshacl` + `ont_graph` quarantine -> `PROV-O` Named Graph load) and verify idempotency across 2 consecutive runs.
>
> **Concrete Input:**
> - 2 valid works (`W1001`, `W1002`) + 1 invalid work (`W9999`, missing `:title`)
>
> **Expected Output:**
> - Run 1: `oa:graph/batch_1` has 2 valid works, `dead_letter.ttl` has `W9999`, `prov:wasGeneratedBy` is stamped.
> - Run 2 (retry): Triple count in `oa:graph/batch_1` is **identical** to Run 1 (0 duplicates).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> # Verify idempotency by running the pipeline twice into the same Named Graph:
> count_run1 = len(cg.get_context(batch_uri))
> run_pipeline(slice_records, cg, batch_uri)
> count_run2 = len(cg.get_context(batch_uri))
> assert count_run1 == count_run2, "Pipeline is not idempotent!"
> ```
> **Why it works:** Deterministic IRIs ensure `Graph.add()` is a set-union no-op on retries, while per-record `pyshacl` + `ont_graph` isolates `W9999` without blocking `W1001` and `W1002`.
>
> </details>

### Lab 2: Cross-Layer Incident Triage Drill
> [!exercise]
> **Goal:** Given a production alert (*"GraphRAG suddenly returns 2x citations for `oa:W1001` and cites an `:Author` as a `:Work`"*), trace which two Module 8 guardrails were bypassed and write the remediation steps.
>
> **Concrete Input:**
> - Symptom 1: Every paper's citation count doubled after a 2:00 AM Airflow retry.
> - Symptom 2: `oa:W1001 :cites oa:A5001` appeared in `default` graph after a KGE batch.
>
> **Expected Output:**
> 1. Symptom 1 -> `uuid4()`/`BNode()` or missing Neo4j `UNIQUE` constraint (8.1).
> 2. Symptom 2 -> Raw KGE predictions injected without SHACL `sh:class :Work` gate or `kge_candidates` Named Graph isolation (8.3/8.5).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> - **Immediate rollback:** `DROP GRAPH <oa:graph/kge_batch_...>` (1-second recovery).
> - **Permanent fix:** Switch to deterministic IRIs + `UNIQUE` constraints (`8.1`), gate KGE outputs with `pyshacl` `sh:class :Work` (`8.3`), and isolate predictions in `oa:graph/kge_candidates` (`8.5`).
>
> </details>

### Spot the Bug: The Un-Gated Capstone Pipeline
> [!exercise]
> **Find the 2 architectural bugs** in this capstone architecture:
> ```text
> OpenAlex JSON -> LLM Extractor (Pydantic only) -> Fuseki Default Graph -> GraphRAG (read-write Cypher)
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (Pydantic-only writes to Default Graph):** LLM predicate drift (`:wrote_paper`) and raw strings (`"NSF"`) bypass Pydantic and pollute the Default Graph with no `DROP GRAPH` rollback. **Fix:** Add a `pyshacl` + `ont_graph` ledger gate with self-correction (`8.4`) and write to `PROV-O`-stamped Named Graphs (`8.5`).
> 2. **Bug 2 (Read-write GraphRAG endpoint):** Exposes the graph to prompt-injected `DETACH DELETE`. **Fix:** Switch GraphRAG to a read-only endpoint with ontology allowlists, `LIMIT`, and timeouts.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale (10M works, 100M+ triples, concurrent ER + KGE + GraphRAG):
- **All-pairs ER + unchunked SHACL:** $O(N^2)$ ER hangs for days, and whole-graph `pyshacl` OOMs at >32 GB RAM.
- **Unbounded GraphRAG + Default Graph locks:** Multi-hop queries without `LIMIT` stall reads while un-isolated batch loads block rollbacks.
- **End-to-end 10x trace:** Compound blocking ER (~14s for 2M authors) -> 500-record chunked `pyshacl` (~180 ms/chunk) -> `PROV-O` Named Graph + Neo4j `UNWIND` (`UNIQUE` index) -> RotatE + type-filtered ANN (<5 ms) -> GraphRAG top-10 vector + 2-hop read-only Cypher (<40 ms p95).

### When to Use vs. When NOT to Use the Full Hybrid Stack
| Scenario | Use Full Hybrid Stack (RDF + Neo4j + KGE + GraphRAG)? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Enterprise/scientific KG needing formal validation, lineage, and AI Q&A** | **Yes** | Combines OWL/SHACL/`PROV-O` rigor with Neo4j speed and GraphRAG/KGE intelligence. |
| **Small single-team app with simple relational tables** | **No (anti-pattern)** | Operating dual stores, SHACL CI, and KGE pipelines for 10k rows is massive over-engineering. |
| **Read-only static dashboard with no LLM writes or entity merging** | **No** | Skip the LLM self-correction loop and ER pipeline; use a single store with clean ETL. |

### Explain Out Loud in 60s (Active Recall)
1. **How do the "Symbolic Hemisphere" and "Neural/Scale Hemisphere" complement each other in Module 8?**
   <details><summary>Model Answer</summary>The Symbolic Hemisphere (OWL 2, SHACL, SPARQL, `PROV-O`) enforces hard data contracts, provenance, and exact logic, while the Neural/Scale Hemisphere (Neo4j, KGEs, GraphRAG) delivers fast traversals, latent link discovery, and natural-language interfaces.</details>
2. **Walk through what happens when a single malformed record enters the capstone ETL pipeline.**
   <details><summary>Model Answer</summary>Per-record/chunk `pyshacl` validation with `ont_graph` catches the violation, logs the `SH.ValidationResult`, routes the record to `dead_letter.ttl`, and lets all valid records load cleanly into the `PROV-O`-stamped Named Graph and Neo4j.</details>
3. **Why must Entity Resolution happen *before* KGE training and GraphRAG serving?**
   <details><summary>Model Answer</summary>Duplicate nodes fragment citation counts, split co-authorship paths for GraphRAG, and dilute structural neighborhoods for KGE embeddings—canonicalizing first ensures every metric and vector reflects the true entity.</details>

---

## Interview questions

> [!interview]
> Walk through how Modules 2–8 fit together when building a production scientific Knowledge Graph like the OpenAlex capstone.

<details><summary>What a strong answer covers</summary>

- **Modeling & Storage:** Neo4j LPG + unique constraints (`UNWIND`/`MERGE`) for fast graph traversals alongside Fuseki RDF Named Graphs for semantic standards and reasoning.
- **Semantics & Contracts:** OWL 2 ontology + SKOS topic hierarchy + `pyshacl` shapes (`ont_graph` + `inference="rdfs"`) to enforce data quality.
- **Production Pipeline:** Deterministic ETL + multi-pass Entity Resolution + `pyshacl` quarantine (`dead_letter.ttl`) + `PROV-O` Named Graph lineage.
- **AI Layer:** GraphRAG for grounded multi-hop Q&A, `pyshacl`-gated LLM extraction, and KGEs for candidate link prediction.

</details>

> [!interview]
> You have both a `pyshacl` ETL gate and an LLM extraction agent writing to your Knowledge Graph. How do you ensure a bad LLM run never corrupts Fuseki or Neo4j?

<details><summary>What a strong answer covers</summary>

- Enforce `sh:closed true`, `sh:nodeKind sh:IRI`, and `ont_graph` via `pyshacl` on every LLM-extracted record, feeding violations back to the agent to self-correct.
- Route uncorrectable records to `dead_letter.ttl` and valid batches to a `PROV-O`-stamped Named Graph.
- Emit Neo4j `UNWIND`/`MERGE` rows only from the validated gate, and use `DROP GRAPH` in Fuseki if a post-load audit still flags a bad batch.

</details>

> [!interview]
> What are the top three production anti-patterns in hybrid KG + AI systems, and how do you prevent each?

<details><summary>What a strong answer covers</summary>

1. **Non-deterministic IRIs (`uuid4()`, `BNode()`)** → Mint deterministic IRIs from stable source IDs.
2. **`owl:sameAs` on noisy fuzzy matches** → Use multi-pass blocking + Canonical IRI Merging internally and `skos:exactMatch` externally.
3. **Unvalidated ML/LLM writes** → Gate all KGE and LLM outputs with `pyshacl` and isolate unverified candidates in dedicated Named Graphs.

</details>

---

## 6. Course Capstone Checklist (OpenAlex or Your Domain Adapter)

Verify your complete end-to-end Knowledge Graph repository:

| Deliverable | Path | Verified By |
| :--- | :--- | :--- |
| **Raw Slice** | `data/openalex_slice.jsonl` | Lesson `0.6` fetcher |
| **Neo4j LPG** | `src/load_neo4j_openalex.py` + Constraints | `EXPLAIN`/`PROFILE` (`NodeUniqueIndexSeek`) |
| **OWL 2 Ontology** | `ontologies/openalex-ontology.ttl` | `audit_ontology()` + HermiT (0 red classes) |
| **SKOS Taxonomy** | `ontologies/openalex-topics-skos.ttl` | `build_skos_from_topics()` |
| **SHACL Contract** | `shapes/openalex-shapes.ttl` | `pyshacl 0.40.2` (`validate_kg()`) |
| **ETL + PROV-O Gate** | `run_etl_batch()` + `stamp_batch_provenance()` | Clean valid graph + `dead_letter.ttl` quarantine |

> [!TIP]
> **Portfolio Next Step:** Package your OpenAlex (or MusicBrainz / Open Food Facts / BYOD) repository with a `README.md` architecture diagram, `docker-compose.yml` (Neo4j + Fuseki), and a GitHub Actions workflow running `audit_ontology()` + `pyshacl` on every push!

---

## Summary
- You have mastered the complete **Ontologies & Knowledge Graphs** engineering lifecycle—from graph theory and Cypher/SPARQL to OWL 2, SHACL, Entity Resolution, KGEs, GraphRAG, and `PROV-O` governance.

## Further Reading
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [W3C PROV-O Overview](https://www.w3.org/TR/prov-o/)
