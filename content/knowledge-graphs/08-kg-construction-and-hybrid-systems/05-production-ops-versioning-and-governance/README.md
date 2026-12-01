# Lesson 8.5: Production KG Operations (Versioning, Provenance & CI/CD)

> **Time:** ~35 minutes | **Level:** Intermediate–Advanced | **Prerequisites:** Lessons 8.1–8.4

A Knowledge Graph is not a one-time script—it is a living production system. Six months after launch:
- Someone asks: *"Which ETL run or LLM version added this wrong grant link?"* (**Provenance / `PROV-O`**).
- You need to rename or deprecate a class without breaking 12 downstream dashboards (**Ontology Versioning**).
- A teammate edits `ontologies/openalex-ontology.ttl` in a Pull Request—how do you guarantee they didn't break Turtle syntax, `rdfs:label`s, or `pyshacl`? (**CI/CD Gates**).

---

## Learning Objectives

- Govern ontology evolution safely using **`owl:versionInfo`**, **`owl:versionIRI`**, and **`owl:deprecated true`**.
- Track batch data lineage using W3C **`PROV-O`** (`prov:Entity`, `prov:Activity`, `prov:wasGeneratedBy`) on **Named Graphs**.
- Build an automated Python CI/CD gate (`rdflib 7.6.0` + `pyshacl 0.40.2`) and `ConjunctiveGraph` TriG provenance stamper.
- Execute zero-downtime rollbacks using atomic Named-Graph swaps (`DROP GRAPH`).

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

---

## 3. The Production KG Governance Stack

```mermaid
flowchart LR
    PR["Git Pull Request (Ontology / Shapes / ETL)"] --> CI1["1. Syntax & Label Audit (rdflib)"]
    CI1 --> CI2["2. SHACL Contract Test (pyshacl)"]
    CI2 -->|"Pass"| SWAP["3. Atomic Named-Graph Swap in Fuseki + PROV-O Metadata"]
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

## 5. Quick Self-Check Quiz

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
