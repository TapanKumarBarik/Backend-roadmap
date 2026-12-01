# Lesson 8.5: Production KG Operations (Versioning, Provenance & CI/CD)

> **Time:** ~35 minutes | **Level:** Intermediate–Advanced | **Prerequisites:** Lessons 8.1–8.4

A Knowledge Graph is not a one-time script—it is a living production system. Six months after launch:
- Someone asks: *"Which ETL run or LLM version added this wrong grant link?"* (**Provenance / `PROV-O`**).
- You need to rename or deprecate a class without breaking 12 downstream dashboards (**Ontology Versioning**).
- A teammate edits `ontologies/openalex-ontology.ttl` in a Pull Request—how do you guarantee they didn't break Turtle syntax, `rdfs:label`s, or `pyshacl`? (**CI/CD Gates**).

---

## 1. The Production KG Governance Stack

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

## 2. Python CI Gate + `PROV-O` Named Graph Stamping

```python
from datetime import datetime, timezone
from rdflib import ConjunctiveGraph, Literal, Namespace, RDF, OWL, RDFS, XSD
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

if __name__ == "__main__":
    cg = stamp_batch_provenance("2026_12_01", "openalex_slice.jsonl")
    print(cg.serialize(format="trig"))
```

> [!TIP]
> **Zero-Downtime Rollbacks with Named Graphs:** Load each new ETL batch into a versioned named graph (`oa:graph/v2026_12_01`) or swap a staging graph atomically in Fuseki. If a bad batch slips through, you can `DROP GRAPH <...>` in 1 second without touching the rest of the Knowledge Graph!

---

## 3. Common Mistakes & How to Avoid Them

1. **Deleting an ontology term in place without `owl:deprecated true`:** Breaks existing SPARQL queries and historical RDF dumps silently. Deprecate first, remove later.
2. **Dumping all triples into the Default Graph:** Without Named Graphs + `PROV-O` metadata, you cannot tell which ETL run produced a bad triple or roll back a single source cleanly.

---

## 4. Exercises

### Exercise 1: Safe Class Deprecation
Write the Turtle snippet to deprecate `:OldGrant` in favor of `:Grant` without deleting `:OldGrant` immediately.

<details>
<summary>Show Solution</summary>

```turtle
:OldGrant a owl:Class ;
    owl:deprecated true ;
    rdfs:comment "Deprecated in 1.1.0; use :Grant instead."@en .
```

</details>

### Exercise 2: Named-Graph Rollback
If batch `oa:graph/2026_12_01` was loaded with corrupt DOIs, what single SPARQL Update statement removes only that batch?

<details>
<summary>Show Solution</summary>

```sparql
DROP GRAPH <https://kg.example.org/openalex/graph/2026_12_01>
```

</details>

### Exercise 3: CI/CD Gate Design
List the 3 automated checks that should run on every Pull Request touching `ontologies/` or `shapes/`.

<details>
<summary>Show Solution</summary>

1. Valid Turtle syntax parse (`rdflib.Graph().parse(...)`),
2. Label & Competency Question audit (`audit_ontology()` from Lesson 6.5), and
3. Sample-data validation against `shapes/openalex-shapes.ttl` via `pyshacl`.

</details>

---

## Summary
- Use **`owl:versionInfo`**, **`owl:versionIRI`**, and **`owl:deprecated true`** to evolve ontologies safely.
- Track batch lineage with **PROV-O** (`prov:wasGeneratedBy`, `prov:generatedAtTime`, `prov:wasDerivedFrom`) on **Named Graphs** for instant rollback.
- Gate every ontology/shape PR with automated `rdflib` + `pyshacl` checks in CI.

## Glossary
- **PROV-O:** The W3C Provenance Ontology (`prov:Entity`, `prov:Activity`, `prov:wasGeneratedBy`) used to record data lineage.
- **`owl:deprecated`:** Standard OWL annotation property marking a retired class or property for graceful migration.

## Next Lesson
In [Lesson 8.6: Module 8 Review, Final Quiz & Course Capstone](../06-module-8-review-and-course-capstone/README.md), we review the entire 8-module Knowledge Graph engineering stack and complete your final course capstone!

## Further Reading
- [W3C PROV-O Overview](https://www.w3.org/TR/prov-o/)
- [W3C OWL 2 Primer (Versioning)](https://www.w3.org/TR/owl2-primer/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
