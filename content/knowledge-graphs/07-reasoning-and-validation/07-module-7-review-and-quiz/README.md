# Lesson 7.7: Module 7 Review & Quiz

> **Time:** ~30 minutes | **Level:** Intermediate | **Prerequisites:** Lessons 7.1–7.6

Congratulations on completing **Module 7: Reasoning, Inference & Validation**! You now understand the two complementary halves of Knowledge Graph governance: **OWL reasoning** (open-world inference) and **SHACL validation** (closed-world quality gates).

---

## 1. Module 7 Synthesis

```mermaid
flowchart LR
    KG["RDF Graph (TBox + ABox)"] --> OWL["OWL Reasoner / Materializer (OWA, Non-UNA)"]
    OWL -->|"Infers :FundedWork, :authoredBy, :coauthoredWith"| ENR["Enriched Knowledge Graph"]
    ENR --> SHACL["pyshacl Validator (CWA, UNA)"]
    SHACL -->|"conforms == True"| PROD["Production Fuseki / GraphRAG"]
    SHACL -->|"conforms == False"| QUAR["Quarantine / CI Failure"]
```

### Quick Reference Cheat Sheet
- **OWA vs. CWA (`7.1`):** OWL assumes missing triples are *unknown* (no error on missing `:title`); SHACL assumes missing triples are *invalid* (`sh:minCount 1`).
- **OWL Reasoning (`7.2`):** HermiT checks **Consistency**, **Class Satisfiability** (catching `owl:Nothing` red classes), and **Realization** (`:FundedWork`).
- **SHACL Core (`7.3`):** `sh:NodeShape`, `sh:targetClass`, `sh:minCount`/`sh:maxCount`, `sh:datatype`, `sh:pattern`, `sh:class`, `sh:severity`.
- **`pyshacl` (`7.4`):** Pass `ont_graph` + `inference="rdfs"` so subclass targets (`:JournalArticle -> :Work`) are checked, and parse `SH.ValidationResult` for structured errors.
- **Advanced SHACL (`7.5`):** `sh:sparql` (`SELECT $this` + `sh:prefixes`), `sh:closed true` (+ `sh:ignoredProperties ( rdf:type )`), and `sh:inversePath`.
- **ShEx (`7.6`):** `[Niche/Interoperability]` Grammar-style validation (`+`, `?`, `*`) used by Wikidata and FHIR.

---

## 2. Reasoning & Validation Troubleshooting Flow

```mermaid
flowchart TD
    ISSUE["Unexpected Reasoning or Validation Result"] --> Q1{"HermiT turns a class red under owl:Nothing?"}
    Q1 -->|"Yes"| F1["Remove conflicting owl:disjointWith or bad rdfs:domain"]
    Q1 -->|"No"| Q2{"Missing required field passes OWL without error?"}
    Q2 -->|"Yes"| F2["Expected under OWA: enforce sh:minCount 1 in SHACL"]
    Q2 -->|"No"| Q3{"pyshacl ignores subclass instances like :JournalArticle?"}
    Q3 -->|"Yes"| F3["Pass ont_graph=onto and inference='rdfs' to validate()"]
    Q3 -->|"No"| Q4{"sh:closed true rejects rdf:type triples?"}
    Q4 -->|"Yes"| F4["Add sh:ignoredProperties ( rdf:type ) to NodeShape"]
    Q4 -->|"No"| F5["Inspect SH.ValidationResult focusNode and resultMessage"]
```

---

## 3. Common Module 7 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Relying on `owl:minCardinality 1` to reject missing titles | HermiT reports **Consistent** even when `oa:W1001` has no `:title` | Enforce completeness with SHACL `sh:minCount 1` under CWA |
| Calling `pyshacl.validate(data_graph, shacl_graph=shapes)` without `ont_graph` | Subclasses (`:JournalArticle`) bypass `:WorkShape` (`sh:targetClass :Work`) | Pass `ont_graph=onto_graph` and `inference="rdfs"` |
| Setting `sh:closed true` without `sh:ignoredProperties ( rdf:type )` | Every valid node fails because `rdf:type` is flagged as an unallowed property | Always include `sh:ignoredProperties ( rdf:type )` on closed shapes |
| Using `owl:differentFrom` omissions in OWL expecting distinct entities | Reasoner merges two authors via `owl:FunctionalProperty` instead of erroring | Understand Non-UNA in OWL, or enforce distinctness via deterministic IRIs + SHACL |

---

## 4. Runnable Python Verification Script (`rdflib 7.6.0` + `pyshacl 0.40.2`)

Run this **Python 3.12+** script to verify your SHACL contract (`shapes/openalex-shapes.ttl`) against `ontologies/openalex-ontology.ttl` (with inline fallback shapes/ontology if run standalone), confirming both subclass inheritance (`inference="rdfs"`) and closed-world rejection of missing `:title`:

```python
# /// script
# requires-python = ">=3.12"
# dependencies = ["rdflib==7.6.0", "pyshacl==0.40.2"]
# ///
from pathlib import Path
from rdflib import Graph
import pyshacl

SAMPLE_ONTO = """
@prefix onto: <https://example.org/openalex/onto#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix owl:  <http://www.w3.org/2002/07/owl#> .

onto:Work a owl:Class .
onto:JournalArticle a owl:Class ; rdfs:subClassOf onto:Work .
"""

SAMPLE_SHAPES = """
@prefix sh:   <http://www.w3.org/ns/shacl#> .
@prefix onto: <https://example.org/openalex/onto#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

onto:WorkShape a sh:NodeShape ;
    sh:targetClass onto:Work ;
    sh:property [
        sh:path onto:title ;
        sh:minCount 1 ;
        sh:datatype xsd:string ;
    ] .
"""

VALID_DATA = """
@prefix oa:   <https://openalex.org/> .
@prefix onto: <https://example.org/openalex/onto#> .
oa:W1001 a onto:JournalArticle ; onto:title "GraphRAG in Production" .
"""

INVALID_DATA = """
@prefix oa:   <https://openalex.org/> .
@prefix onto: <https://example.org/openalex/onto#> .
oa:W_BAD a onto:JournalArticle .
"""


def verify_module_7(
    onto_path: Path = Path("ontologies/openalex-ontology.ttl"),
    shapes_path: Path = Path("shapes/openalex-shapes.ttl"),
) -> None:
    onto = Graph().parse(onto_path, format="turtle") if onto_path.exists() else Graph().parse(data=SAMPLE_ONTO, format="turtle")
    shapes = Graph().parse(shapes_path, format="turtle") if shapes_path.exists() else Graph().parse(data=SAMPLE_SHAPES, format="turtle")

    # 1. Valid subclass instance should conform
    conforms_ok, _, report_ok = pyshacl.validate(
        Graph().parse(data=VALID_DATA, format="turtle"),
        shacl_graph=shapes,
        ont_graph=onto,
        inference="rdfs",
    )
    if not shapes_path.exists():
        assert conforms_ok, f"Expected VALID_DATA to conform:\n{report_ok}"

    # 2. Invalid subclass instance (missing title) must fail under CWA + RDFS inference
    conforms_bad, _, _ = pyshacl.validate(
        Graph().parse(data=INVALID_DATA, format="turtle"),
        shacl_graph=shapes,
        ont_graph=onto,
        inference="rdfs",
    )
    assert not conforms_bad, "Expected INVALID_DATA (missing title) to fail SHACL validation"
    print("[PASS] Module 7 SHACL + RDFS inference gate verified.")


if __name__ == "__main__":
    verify_module_7()
```

---

## 5. Module 7 Quiz (5 Questions)

### Question 1
You add `oa:paper_1 a :JournalArticle .` with no `:title` into an OWL 2 ontology where `:Work` has `owl:minCardinality 1` on `:title`. Why does HermiT report **Consistent**?
- A) OWL operates under the **Open World Assumption (OWA)**—a missing triple means *unknown*, not *missing/false*.
- B) HermiT ignores `:JournalArticle`.
- C) `owl:minCardinality` only works on integers.
- D) Turtle files cannot validate strings.

<details>
<summary>Show Answer</summary>

**A.** Under OWA, OWL assumes a `:title` may exist elsewhere rather than raising a validation failure.

</details>

### Question 2
In Protégé + HermiT, a class turns **red** and moves under `owl:Nothing`. What does that mean?
- A) It is an **unsatisfiable class** whose axioms contradict each other (e.g., subclassing two disjoint classes).
- B) It has too many individuals.
- C) It is a SHACL warning.
- D) It is a SKOS concept.

<details>
<summary>Show Answer</summary>

**A.** An unsatisfiable class can never have any instances without making the entire ontology inconsistent.

</details>

### Question 3
Why should you pass `ont_graph` and `inference="rdfs"` to `pyshacl.validate()` when validating `:WorkShape` (`sh:targetClass :Work`)?
- A) So `pyshacl` knows `:JournalArticle` is a subclass of `:Work` and applies `:WorkShape` to `:JournalArticle` instances.
- B) To disable `sh:minCount`.
- C) To convert Turtle to SQL.
- D) To delete blank nodes.

<details>
<summary>Show Answer</summary>

**A.** Without `ont_graph` and RDFS inference, SHACL won't know `:JournalArticle` instances are also `:Work` instances.

</details>

### Question 4
What happens if you set `sh:closed true` on `:WorkShape` without adding `sh:ignoredProperties ( rdf:type )`?
- A) Every `:Work` node fails validation because its own `rdf:type :Work` triple is treated as an unallowed property.
- B) Nothing—`rdf:type` is always ignored automatically.
- C) `pyshacl` deletes `rdf:type`.
- D) It switches to OWA.

<details>
<summary>Show Answer</summary>

**A.** `sh:closed true` checks every predicate on the focus node, so `rdf:type` must be explicitly listed in `sh:ignoredProperties`.

</details>

### Question 5
When should you prefer **SHACL** over **ShEx**?
- A) For enterprise/backend Knowledge Graphs needing a W3C Recommendation, native RDF shapes, `pyshacl`, and `sh:sparql` cross-field rules.
- B) Only when editing Wikidata EntitySchemas.
- C) Only when writing Cypher queries.
- D) Never—ShEx is the only W3C Recommendation.

<details>
<summary>Show Answer</summary>

**A.** SHACL is the W3C Recommendation and integrates seamlessly with `rdflib`/`pyshacl` and triple stores.

</details>

---

## 6. Guided Project Milestone Check

| Artifact | Path | Purpose | Verified By |
| :--- | :--- | :--- | :--- |
| **SHACL Contract** | `shapes/openalex-shapes.ttl` | Closed-world constraints for `:Work` and `:Authorship` | `pyshacl 0.40.2` (`validate_kg()`) |
| **Ontology + Materializer** | `ontologies/openalex-ontology.ttl` | Consistent OWL 2 TBox + Python inference check | HermiT / Python disjointness guard |

---

## Summary
- You can now combine **OWL 2 inference** with **SHACL (`pyshacl`) closed-world validation** to build trustworthy, production-grade Knowledge Graphs.

## Next Lesson
In **Module 8 — Knowledge Graph Construction & Hybrid Systems** ([Lesson 8.1: End-to-End ETL Pipelines (Unstructured Text & Structured APIs to KG)](../../08-kg-construction-and-hybrid-systems/01-end-to-end-etl-pipelines/README.md)), we connect Python, Neo4j, Fuseki, and LLM/GraphRAG extraction into a complete production architecture!

## Further Reading
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
