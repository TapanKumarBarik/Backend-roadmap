# Lesson 8.5: Production KG Operations (Versioning, Provenance & CI/CD)

<!-- hero: hld -->
**Track 08: KG Construction & Hybrid Systems · Lesson 5 of 6** · Prerequisites: Lessons 8.1–8.4 · Estimated Reading Time: 35 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Never delete ontology terms in place.** Bump `owl:versionInfo` / `owl:versionIRI` and mark retired classes or properties with `owl:deprecated true` plus a migration `rdfs:comment` for at least one release cycle.
> 2. **Isolate every ETL or LLM batch in its own Named Graph.** Loading everything into the Default Graph forces 6-hour full-backup restores on bad batches; Named Graphs enable 1-second `DROP GRAPH` rollbacks.
> 3. **Stamp every Named Graph with W3C `PROV-O` lineage.** Record `prov:wasGeneratedBy`, `prov:generatedAtTime`, and `prov:wasDerivedFrom` so you can audit which script or LLM version wrote any triple.
> 4. **Gate every `.ttl` Pull Request with automated CI.** Run `rdflib` syntax parsing, `audit_ontology()` (`rdfs:label` + competency questions), and `pyshacl` regression tests before merging.
> 5. **Pair Named Graph isolation with staging swaps for zero-downtime releases.** Validate in staging, stamp provenance, and swap or drop cleanly without interrupting live reads.

A Knowledge Graph is not a one-time script—it is a living production system. Six months after launch:
- Someone asks: *"Which ETL run or LLM version added this wrong grant link?"* (**Provenance / `PROV-O`**).
- You need to rename or deprecate a class without breaking 12 downstream dashboards (**Ontology Versioning**).
- A teammate edits `ontologies/openalex-ontology.ttl` in a Pull Request—how do you guarantee they didn't break Turtle syntax, `rdfs:label`s, or `pyshacl`? (**CI/CD Gates**).

---

## Roadmap

Operating a living Knowledge Graph requires safe schema evolution, batch-level data lineage, instant rollbacks, and automated CI quality gates.

After this lecture you will be able to:
- Govern ontology evolution safely using **`owl:versionInfo`**, **`owl:versionIRI`**, and **`owl:deprecated true`**.
- Track batch data lineage using W3C **`PROV-O`** (`prov:Entity`, `prov:Activity`, `prov:wasGeneratedBy`) on **Named Graphs**.
- Build an automated Python CI/CD gate (`rdflib 7.6.0` + `pyshacl 0.40.2`) and `ConjunctiveGraph` TriG provenance stamper.
- Execute zero-downtime rollbacks using atomic Named-Graph swaps (`DROP GRAPH`).

> [!key]
> Treat ontologies like versioned APIs (`owl:versionIRI` + `owl:deprecated true` + CI gates) and treat data batches like immutable shipping containers (Named Graphs + `PROV-O` metadata for 1-second `DROP GRAPH` rollbacks).

---

## 1. Why the Old Way Failed vs. Why the New Way Wins

### The Production Failure Story: The Un-Rollbackable Default-Graph Corruption
A data team loaded all OpenAlex, Crossref, and LLM-extracted triples directly into Fuseki's **Default Graph** with no provenance metadata. One Friday afternoon, a buggy LLM extraction batch inserted 400,000 hallucinated `:fundedBy` links.

Because there were no **Named Graphs** and no **`PROV-O`** timestamps, engineers couldn't isolate the bad batch from 20 million good triples—forcing a **6-hour full database restore from backup**. Worse, the same week a developer deleted `:OldGrant` from the ontology instead of marking it `owl:deprecated true`, silently breaking 8 production BI queries that returned empty results with `HTTP 200`.

### Old Way (Ad-Hoc Default Graph) vs. New Way (Governed Named-Graph Ops)

| Dimension | **Old Way (Default Graph + Manual Edits)** | **New Way (Named Graphs + `PROV-O` + CI Gates)** |
| :--- | :--- | :--- |
| **Schema Changes** | Delete/rename IRIs in place (breaks queries silently) | **`owl:versionIRI`** + **`owl:deprecated true`** grace period |
| **Data Lineage** | Unknown which script or LLM wrote a triple | **`PROV-O`** metadata (`wasGeneratedBy`, `generatedAtTime`) |
| **Bad Batch Rollback** | 6-hour full backup restore | **1-second `DROP GRAPH <oa:graph/batch_id>`** |
| **PR Quality Gate** | Manual review of `.ttl` diffs | Automated **CI Gate** (`rdflib` parse + `pyshacl` validate) |

---

## 2. Real-World Analogy & First-Principles Mental Model

### Immutable Shipping Containers vs. Dumping Cargo in One Warehouse Pile
- **Default Graph = Dumping every delivery onto one giant warehouse floor:** If one shipment of tomatoes is rotten, you can't tell which truck brought them or sweep them out without shutting down the whole warehouse.
- **Named Graphs + `PROV-O` = Labeled Shipping Containers with Bills of Lading:** Every ETL batch arrives in its own sealed container (`oa:graph/batch_2026_12_01`) with a manifest (`PROV-O` metadata: which truck/activity delivered it, exact timestamp, and source file). If a container is bad, you forklift that single container out in seconds!

> [!model]
> Think of **Named Graphs + `PROV-O`** as immutable shipping containers with bills of lading, and **`owl:deprecated true`** as an API deprecation header: clients get a grace period to migrate, and any spoiled shipment can be forklifted out with `DROP GRAPH` without emptying the warehouse.

> [!pitfall]
> **Mutating `owl:versionIRI` in place or deleting a class IRI directly.** Downstream BI queries and SPARQL clients will silently return empty results with `HTTP 200` instead of failing loudly. Always bump `owl:versionInfo` / `owl:versionIRI` and keep deprecated terms marked `owl:deprecated true` for at least one release cycle.

---

## 3. The Production KG Governance Stack

```mermaid
flowchart TD
    PR["Git PR (Ontology / Shapes / ETL)"] --> CI1["1. Syntax & Label Audit (rdflib)"]
    CI1 --> CI2["2. SHACL Contract Test (pyshacl)"]
    CI2 -->|"Pass"| SWAP["3. Atomic Named-Graph Swap<br/>(Fuseki + PROV-O)"]
    CI2 -->|"Fail"| BLK["Block Merge"]
```

### A. Ontology Governance: Roles, RFCs & Semantic Versioning
An enterprise ontology fails when three teams edit the same vocabulary with no ownership. Borrow proven **Ontology Governance** practices:
- **Ontology Steward & Domain Owners:** One steward owns core upper/shared classes (`:Agent`, `:Work`, `:Grant`), while domain teams propose extensions via Pull Requests (RFCs) backed by new **Competency Questions**.
- **Semantic Versioning (`owl:versionInfo` & `owl:versionIRI`):** Never silently delete a class IRI from `ontologies/openalex-ontology.ttl`!
  1. Bump `owl:versionInfo "1.1.0"` and `owl:versionIRI <https://kg.example.org/openalex/ontology/1.1.0>`.
  2. Mark retired terms with **`owl:deprecated true`** and `rdfs:comment "Use :newProperty instead."@en` for at least one release cycle.
- **Compliance & Auditability:** Every schema change must pass `audit_ontology()` (`rdfs:label` + CQ coverage) and `pyshacl` regression tests before merging.

### B. Data Lineage with `PROV-O`
Attach provenance to every ingested named graph (`oa:graph/batch_2026_12_01`) using W3C **PROV-O**:
- `prov:wasGeneratedBy` -> the ETL job or LLM pipeline run
- `prov:generatedAtTime` -> exact UTC timestamp (`xsd:dateTime`)
- `prov:wasDerivedFrom` -> source dataset (`oa:source/openalex_2026_12`)

---

## 4. Step-by-Step Runnable Walkthrough: CI Gate + `PROV-O` Stamping (`rdflib 7.6.0`)

Here is a runnable Python script that (1) stamps a Named Graph batch with `PROV-O` lineage in TriG format, and (2) runs a CI ontology/shape syntax & label check:

```python
from datetime import datetime, timezone
from rdflib import ConjunctiveGraph, Graph, Literal, Namespace, OWL, RDF, RDFS, XSD
from rdflib.namespace import PROV

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

def stamp_batch_provenance(batch_id: str, source_name: str) -> ConjunctiveGraph:
    ds = ConjunctiveGraph()
    meta_graph = ds.get_context(OA[f"graph/{batch_id}_meta"])
    batch_uri = OA[f"graph/{batch_id}"]
    activity_uri = OA[f"etl_run/{batch_id}"]

    meta_graph.add((activity_uri, RDF.type, PROV.Activity))
    meta_graph.add((batch_uri, RDF.type, PROV.Entity))
    meta_graph.add((batch_uri, PROV.wasGeneratedBy, activity_uri))
    meta_graph.add((batch_uri, PROV.wasDerivedFrom, Literal(source_name)))
    meta_graph.add((
        batch_uri,
        PROV.generatedAtTime,
        Literal(datetime.now(timezone.utc).isoformat(), datatype=XSD.dateTime),
    ))
    return ds

def ci_audit_ontology(ttl_text: str) -> list[str]:
    g = Graph().parse(data=ttl_text, format="turtle")
    errors = []
    for cls in g.subjects(RDF.type, OWL.Class):
        if not list(g.objects(cls, RDFS.label)):
            errors.append(f"Missing rdfs:label on {cls}")
    return errors

if __name__ == "__main__":
    cg = stamp_batch_provenance("2026_12_01", "openalex_slice.jsonl")
    print(cg.serialize(format="trig"))

    sample_ont = """
    @prefix : <https://kg.example.org/openalex/ontology#> .
    @prefix owl: <http://www.w3.org/2002/07/owl#> .
    @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
    :Work a owl:Class ; rdfs:label "Work"@en .
    """
    issues = ci_audit_ontology(sample_ont)
    assert not issues, f"CI Gate Failed: {issues}"
    print("CI Ontology Audit: PASSED")
```

**Expected Output (TriG + CI Audit):**
```text
@prefix oa: <https://kg.example.org/openalex/> .
@prefix prov: <http://www.w3.org/ns/prov#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

oa:graph\/2026_12_01_meta {
    oa:graph\/2026_12_01 a prov:Entity ;
        prov:generatedAtTime "2026-12-01T10:15:00+00:00"^^xsd:dateTime ;
        prov:wasDerivedFrom "openalex_slice.jsonl" ;
        prov:wasGeneratedBy oa:etl_run\/2026_12_01 .
}
CI Ontology Audit: PASSED
```

> [!TIP]
> **Zero-Downtime Rollbacks with Named Graphs:** Load each new ETL batch into a versioned named graph (`oa:graph/v2026_12_01`) or swap a staging graph atomically in Fuseki. If a bad batch slips through, you can `DROP GRAPH <...>` in 1 second without touching the rest of the Knowledge Graph!

---

## 5. Quiz

1. Why should you mark a retired class with `owl:deprecated true` instead of deleting it immediately?
   - A) Deleting it silently breaks downstream SPARQL queries and historical RDF dumps
   - B) `owl:deprecated` speeds up Fuseki indexing
   - C) Turtle syntax forbids deleting lines
2. Which W3C vocabulary records `wasGeneratedBy`, `generatedAtTime`, and `wasDerivedFrom`?
   - A) **PROV-O**
   - B) SKOS
   - C) ShEx

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A**

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-production-ops-governance/)

---

## 6. Production Anti-Patterns

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Deleting an ontology term without `owl:deprecated true`** | Downstream SPARQL queries silently return 0 rows | Mark `owl:deprecated true` + migration comment for 1+ release cycle |
| **Dumping all triples into the Default Graph** | Cannot isolate or roll back a corrupted ETL/LLM batch | Load each batch into a versioned **Named Graph** with `PROV-O` metadata |
| **Merging `.ttl` PRs without CI validation** | Broken Turtle syntax or missing `rdfs:label`s break production | Gate every PR with `rdflib` parse + `audit_ontology()` + `pyshacl` |
| **Mutating `owl:versionIRI` in place without bumping** | Cached clients and downstream pipelines see mismatched schemas | Bump `owl:versionInfo` and `owl:versionIRI` on every release |

---

## 6. Practice Exercises

### Exercise 1 (Easy): Safe Class Deprecation
Write the Turtle snippet to deprecate `:OldGrant` in favor of `:Grant` without deleting `:OldGrant` immediately.

<details>
<summary>Show Solution</summary>

```turtle
:OldGrant a owl:Class ;
    owl:deprecated true ;
    rdfs:comment "Deprecated in 1.1.0; use :Grant instead."@en .
```

</details>

### Exercise 2 (Medium): Named-Graph Rollback
If batch `oa:graph/2026_12_01` was loaded with corrupt DOIs, what single SPARQL Update statement removes only that batch?

<details>
<summary>Show Solution</summary>

```sparql
DROP GRAPH <https://kg.example.org/openalex/graph/2026_12_01>
```

</details>

### Exercise 3 (Hard): CI/CD Gate Design
List the 3 automated checks that should run on every Pull Request touching `ontologies/` or `shapes/`, and explain what each catches.

<details>
<summary>Show Solution</summary>

1. **Valid Turtle syntax parse** (`rdflib.Graph().parse(...)`) — catches syntax typos before deployment.
2. **Label & Competency Question audit** (`audit_ontology()` from Lesson 6.5) — ensures every class/property has human-readable `rdfs:label`s and domain coverage.
3. **Sample-data SHACL regression validation** (`pyshacl.validate(...)` against `shapes/openalex-shapes.ttl`) — ensures shape/ontology changes do not break known-good records or pass known-bad records.

</details>

### Exercise 4 (Architecture — 2-Minute Interview Answer): Operating a Living Knowledge Graph
*"How do you version, audit, and roll back a production Knowledge Graph fed by multiple ETL and LLM pipelines?"*

<details>
<summary>Show Solution</summary>

**2-Minute Answer:** We treat the Knowledge Graph like versioned software and immutable data containers. First, **Schema Governance**: the ontology uses `owl:versionInfo` and `owl:versionIRI`, retired terms are marked `owl:deprecated true` for a grace period instead of deleted, and every PR to `ontologies/` or `shapes/` must pass a CI gate (`rdflib` syntax/label audit + `pyshacl` regression tests). Second, **Batch Provenance & Isolation**: every ETL or LLM run writes into a dedicated **Named Graph** (`oa:graph/batch_id`) stamped with **`PROV-O`** lineage (`prov:wasGeneratedBy`, `prov:generatedAtTime`, `prov:wasDerivedFrom`). If a bad batch slips into production, we execute a 1-second `DROP GRAPH` rollback with zero downtime to the rest of the graph.

</details>

---

## Practice Labs & Active Recall

### Lab 1: `PROV-O` Named Graph Stamping & 1-Second Rollback
> [!exercise]
> **Goal:** Load a batch of triples into a dedicated `ConjunctiveGraph` Named Graph (`oa:graph/batch_2026_12_01`), stamp it with `PROV-O` metadata, and execute a targeted `DROP GRAPH` rollback without touching `oa:graph/batch_2026_11_30`.
>
> **Concrete Input:**
> - Good batch: `oa:graph/batch_2026_11_30` (2 triples)
> - Bad LLM batch: `oa:graph/batch_2026_12_01` (400k hallucinated triples)
>
> **Expected Output:**
> - `DROP GRAPH <https://kg.example.org/openalex/graph/batch_2026_12_01>` removes 100% of the bad batch in ~1 second while `batch_2026_11_30` remains intact.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import ConjunctiveGraph, URIRef, Literal
> from rdflib.namespace import PROV, XSD
>
> cg = ConjunctiveGraph()
> batch_uri = URIRef("https://kg.example.org/openalex/graph/batch_2026_12_01")
> cg.get_context(batch_uri).add((OA.W1, ONTO.fundedBy, OA.BadGrant))
> # Stamp provenance in the metadata/default graph
> cg.add((batch_uri, PROV.wasGeneratedBy, URIRef("https://kg.example.org/run/llm_v3")))
> cg.add((batch_uri, PROV.generatedAtTime, Literal("2026-12-01T02:00:00Z", datatype=XSD.dateTime)))
>
> # 1-second rollback:
> cg.remove_context(cg.get_context(batch_uri))
> ```
> **Why it works:** Named Graph isolation turns every batch into an addressable container; `PROV-O` tells you *which* script/LLM run produced it, and `DROP GRAPH` / `remove_context` rolls it back without restoring a full database backup.
>
> </details>

### Lab 2: Automated `.ttl` PR CI Gate
> [!exercise]
> **Goal:** Write a CI check function that fails a Pull Request if (a) Turtle syntax is invalid, (b) any `:Class` or `:Property` lacks `rdfs:label`, or (c) `pyshacl` fails on the golden regression fixture.
>
> **Concrete Input:**
> - PR adds `:Preprint a owl:Class .` (missing `rdfs:label`!)
>
> **Expected Output:**
> - CI exits non-zero with: `Missing rdfs:label on :Preprint`
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> def ci_gate(ont_path: str, shapes_path: str, golden_path: str):
>     ont = Graph().parse(ont_path, format="turtle")
>     for s in ont.subjects(RDF.type, OWL.Class):
>         assert ont.value(s, RDFS.label) is not None, f"Missing rdfs:label on {s}"
>     conforms, _, text = validate(Graph().parse(golden_path, format="turtle"),
>                                  shacl_graph=Graph().parse(shapes_path, format="turtle"),
>                                  ont_graph=ont, inference="rdfs")
>     assert conforms, f"Golden SHACL regression failed:\n{text}"
> ```
> **Why it works:** Catching syntax, missing labels, and SHACL regressions in CI prevents broken `.ttl` edits from silently degrading GraphRAG or breaking downstream SPARQL queries.
>
> </details>

### Spot the Bug: Breaking Ontology Deletion & Default-Graph Dump
> [!exercise]
> **Find the 2 operational bugs** in this release plan:
> 1. Developer deletes `:LegacyGrant` from `openalex-ontology.ttl` and renames it to `:ResearchGrant`.
> 2. ETL loads all nightly OpenAlex + LLM batches directly into Fuseki's Default Graph (`INSERT DATA { ... }`).
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (In-place deletion):** Downstream BI dashboards querying `:LegacyGrant` silently return 0 rows (`HTTP 200`) with no error. **Fix:** Keep `:LegacyGrant`, mark it `owl:deprecated true` with `rdfs:comment "Use :ResearchGrant; retiring in v3.0"`, and bump `owl:versionIRI`.
> 2. **Bug 2 (Default-Graph mixing):** If one LLM batch is corrupt, you cannot isolate or delete its triples without a 6-hour full backup restore. **Fix:** Load each batch into its own `PROV-O`-stamped Named Graph (`oa:graph/batch_<id>`) for 1-second `DROP GRAPH` rollback.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale (3,650 daily batches over 10 years, 100M+ quads):
- **Unbounded Named Graph sprawl:** Creating 10,000+ tiny Named Graphs slows down `GRAPH ?g` cross-graph SPARQL scans and Fuseki TDB2 quad-index lookups.
- **Full-graph CI validation timeout:** Running `pyshacl` over a 10M-triple dump in GitHub Actions times out (>30 min) and OOMs 7 GB runners.
- **Production trace:** Compact daily Named Graphs into monthly archive Named Graphs (`oa:graph/2026_12`) after a 30-day rollback window (<500 active graphs -> <10 ms `GRAPH` overhead), and run CI gates against a curated 500-triple golden regression fixture (~1.2 seconds).

```mermaid
flowchart LR
    PR["Ontology PR"] --> CI["CI Gate: Parse + Label Audit + Golden pyshacl (~1.2 s)"]
    CI -->|"Pass"| STG["Stage Named Graph + PROV-O"]
    STG -->|"Verify"| PROD["Live Swap"]
    PROD -->|"Bad Batch?"| DROP["DROP GRAPH (1 s Rollback)"]
```

### When to Use vs. When NOT to Use This Pattern
| Scenario | Use Named Graphs + `PROV-O` + Deprecation? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Multi-source / LLM-augmented production KG** | **Yes** | Enables 1-second batch rollback and full auditability per model/script version. |
| **Shared ontology consumed by 5+ downstream teams** | **Yes** | `owl:deprecated true` + `owl:versionIRI` prevents silent `HTTP 200` empty-query breakages. |
| **Creating a separate Named Graph for every single triple/row** | **No (anti-pattern)** | Millions of 1-triple Named Graphs bloat quad indexes; group at batch/source granularity. |
| **Throwaway local hackathon script** | **No** | Default graph is fine when no rollback or lineage is needed. |

### Explain Out Loud in 60s (Active Recall)
1. **Why should you never delete an ontology class or property in place?**
   <details><summary>Model Answer</summary>Downstream SPARQL/Cypher queries referencing the old IRI don't throw syntax errors—they silently return empty results with HTTP 200. Marking it `owl:deprecated true` with a migration comment gives consumers a safe grace period.</details>
2. **How do Named Graphs + `PROV-O` turn a 6-hour restore into a 1-second rollback?**
   <details><summary>Model Answer</summary>Each ETL or LLM batch is isolated in its own Named Graph (`oa:graph/batch_id`) with `prov:wasGeneratedBy` and `prov:generatedAtTime` metadata, so a faulty batch can be removed cleanly via a single `DROP GRAPH` command.</details>
3. **What three checks belong in an ontology Pull Request CI gate?**
   <details><summary>Model Answer</summary>Strict `rdflib` Turtle syntax parsing, metadata/competency-question audits (e.g., every class/property has `rdfs:label`), and `pyshacl` regression validation against a golden test graph.</details>

---

## Interview questions

> [!interview]
> A buggy LLM extraction batch inserted 400,000 bad triples into your Fuseki Default Graph. How do you prevent this from ever requiring a 6-hour backup restore again?

<details><summary>What a strong answer covers</summary>

- Load every ETL or LLM batch into its own versioned **Named Graph** (`oa:graph/batch_2026_12_01`) rather than the Default Graph.
- Stamp each Named Graph in a metadata graph with **`PROV-O`** (`prov:wasGeneratedBy`, `prov:generatedAtTime`, `prov:wasDerivedFrom`).
- Roll back any bad batch in 1 second with `DROP GRAPH <https://kg.example.org/openalex/graph/batch_2026_12_01>`.

</details>

> [!interview]
> How do you safely evolve an enterprise OWL ontology when downstream teams depend on it?

<details><summary>What a strong answer covers</summary>

- Assign an Ontology Steward and review extensions via PRs backed by Competency Questions.
- Use Semantic Versioning (`owl:versionInfo` and `owl:versionIRI`) on every release rather than mutating IRIs in place.
- Mark retired classes/properties with `owl:deprecated true` and a migration `rdfs:comment` for at least one release cycle.

</details>

> [!interview]
> What automated checks belong in a CI/CD gate for Pull Requests touching `ontologies/` or `shapes/`?

<details><summary>What a strong answer covers</summary>

- **Syntax check:** `rdflib.Graph().parse(..., format="turtle")` to catch syntax errors.
- **Label & CQ audit:** `audit_ontology()` to verify every `owl:Class` and property has `rdfs:label`s and CQ coverage.
- **SHACL regression suite:** `pyshacl.validate()` against known-good and known-bad sample fixtures to prevent accidental contract regressions.

</details>

---

> [!cheatsheet] Production KG Operations & Governance — Master Cheat Sheet
> ### 1. Versioning & Provenance
> - **Ontology Evolution:** Bump `owl:versionInfo` + `owl:versionIRI`; mark retired terms `owl:deprecated true` + `rdfs:comment`.
> - **Batch Lineage (`PROV-O`):** Stamp each Named Graph with `prov:wasGeneratedBy`, `prov:generatedAtTime`, and `prov:wasDerivedFrom`.
> - **Instant Rollback:** `DROP GRAPH <oa:graph/batch_id>` removes a corrupt batch in seconds.
>
> ### 2. CI/CD Gate
> - **Step 1:** `rdflib` Turtle syntax parse.
> - **Step 2:** `ci_audit_ontology()` (`rdfs:label` + CQ coverage).
> - **Step 3:** `pyshacl` regression validation on good & bad fixtures.
>
> ### 3. Production Checklist
> - [ ] Every batch loads into a versioned Named Graph with `PROV-O` metadata
> - [ ] Retired ontology terms use `owl:deprecated true` instead of immediate deletion
> - [ ] `owl:versionInfo` and `owl:versionIRI` are bumped on every schema release
> - [ ] CI blocks `.ttl` PRs that fail `rdflib` parse, label audit, or `pyshacl` regression tests

---

## Summary
- Use **`owl:versionInfo`**, **`owl:versionIRI`**, and **`owl:deprecated true`** to evolve ontologies safely.
- Track batch lineage with **PROV-O** (`prov:wasGeneratedBy`, `prov:generatedAtTime`, `prov:wasDerivedFrom`) on **Named Graphs** for instant rollback.
- Gate every ontology/shape PR with automated `rdflib` + `pyshacl` checks in CI.

---

## Glossary
- **PROV-O:** The W3C Provenance Ontology (`prov:Entity`, `prov:Activity`, `prov:wasGeneratedBy`) used to record data lineage.
- **`owl:deprecated`:** Standard OWL annotation property marking a retired class or property for graceful migration.
- **Named Graph:** An isolated RDF graph identified by an IRI inside a dataset (TriG/N-Quads), enabling per-batch provenance and `DROP GRAPH` rollbacks.

---

## Next Lesson
In [Lesson 8.6: Module 8 Review, Final Quiz & Course Capstone](../06-module-8-review-and-course-capstone/README.md), we review the entire 8-module Knowledge Graph engineering stack and complete your final course capstone!

---

## Further Reading
- [W3C PROV-O Overview](https://www.w3.org/TR/prov-o/)
- [W3C OWL 2 Primer (Versioning)](https://www.w3.org/TR/owl2-primer/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
