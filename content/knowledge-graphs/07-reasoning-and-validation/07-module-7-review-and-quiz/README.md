# Lesson 7.7: Module 7 Review & Quiz

<!-- hero: hld -->
**Track 07: Reasoning and Validation · Lesson 7 of 7** · Prerequisites: [Lesson 7.1](../01-open-world-vs-closed-world-assumption/README.md)–[Lesson 7.6](../06-shex-shape-expressions-overview/README.md) · ~30 minutes · Intermediate

> [!sixty]
> 1. **OWL infers under OWA/Non-UNA; SHACL validates under CWA/UNA.** Missing triples are *unknown* to OWL (`Consistent`) and *invalid* to SHACL (`sh:minCount 1` violation).
> 2. **Debug TBox contradictions with HermiT before loading data.** Red `owl:Nothing` classes are unsatisfiable; use Protégé's `?` justification to fix conflicting `owl:disjointWith` or `rdfs:domain` axioms.
> 3. **Always pass `ont_graph` + `inference="rdfs"` to `pyshacl.validate()`.** Without it, `sh:targetClass :Work` silently skips `:JournalArticle` instances.
> 4. **Use `sh:sparql`, `sh:closed true`, and `sh:inversePath` for complex contracts.** Always include `sh:ignoredProperties ( rdf:type )` on closed shapes and `sh:prefixes` inside `sh:sparql`.
> 5. **Verify your Module 7 pipeline with `verify_module_7()`.** Confirm that valid `:JournalArticle`s pass and untitled `:JournalArticle`s fail under CWA + RDFS inference before moving to Module 8.

## Roadmap

This capstone review synthesizes OWA vs. CWA, HermiT reasoning, SHACL core and advanced rules, `pyshacl` production gates, and ShEx interoperability.

After this lesson you will be able to:
- Troubleshoot OWL reasoning and SHACL/`pyshacl` failures using the Module 7 troubleshooting flowcharts.
- Spot and fix the four most common Module 7 reasoning and validation pitfalls.
- Run `verify_module_7()` in Python (`rdflib 7.6.0` + `pyshacl 0.40.2`) to verify `shapes/openalex-shapes.ttl` against `ontologies/openalex-ontology.ttl`.
- Confirm all Module 7 Guided Project deliverables are ready for Module 8.

> [!key]
> Trustworthy Knowledge Graphs pair **OWL 2 inference** (materialized cleanly during ETL after TBox HermiT checks) with **SHACL (`pyshacl`) closed-world validation** (passing `ont_graph` + `inference="rdfs"` and quarantining bad `focusNode`s).

---

Congratulations on completing **Module 7: Reasoning, Inference & Validation**! You now understand the two complementary halves of Knowledge Graph governance: **OWL reasoning** (open-world inference) and **SHACL validation** (closed-world quality gates).

---

## 1. Module 7 Synthesis

```mermaid
flowchart TD
    OWL["RDF Graph (TBox + ABox)<br/>-> OWL Reasoner (OWA, Non-UNA)"] --> ENR["Enriched KG (:FundedWork, :authoredBy)"]
    ENR --> SHACL["pyshacl Validator (CWA, UNA)"]
    SHACL -->|"Pass"| PROD["Production Fuseki / GraphRAG"]
    SHACL -->|"Fail"| QUAR["Quarantine / CI Failure"]
```

> [!cheatsheet] Reasoning & Validation (Module 7) — Master Cheat Sheet
> ### 1. OWL Reasoning & OWA (7.1–7.2)
> - **OWA vs. CWA (`7.1`):** OWL assumes missing triples are *unknown* (no error on missing `:title`); SHACL assumes missing triples are *invalid* (`sh:minCount 1`).
> - **Non-UNA (`7.1`):** Functional properties with 2 IRIs infer `owl:sameAs` unless `owl:differentFrom` / `owl:AllDifferent` is asserted.
> - **OWL Reasoning (`7.2`):** HermiT checks **Consistency**, **Class Satisfiability** (`owl:Nothing` red classes), and **Realization** (`:FundedWork`).
>
> ### 2. SHACL, `pyshacl` & ShEx (7.3–7.6)
> - **SHACL Core (`7.3`):** `sh:NodeShape`, `sh:targetClass`, `sh:minCount`/`sh:maxCount`, `sh:datatype`, `sh:pattern`, `sh:class`, `sh:severity`.
> - **`pyshacl` (`7.4`):** Pass `ont_graph` + `inference="rdfs"` so subclass targets (`:JournalArticle -> :Work`) are checked; parse `SH.ValidationResult` for quarantine.
> - **Advanced SHACL (`7.5`):** `sh:sparql` (`SELECT $this` + `sh:prefixes`), `sh:closed true` (+ `sh:ignoredProperties ( rdf:type )`), and `sh:inversePath`.
> - **ShEx (`7.6`):** `[Niche/Interoperability]` Grammar-style validation (`+`, `?`, `*`, `@ShapeRef`) used by Wikidata and FHIR.
>
> ### 3. Module 7 Verification Checklist
> - [ ] TBox passes HermiT with zero red (`owl:Nothing`) classes
> - [ ] `pyshacl.validate()` receives `ont_graph` and `inference="rdfs"`
> - [ ] Closed shapes include `sh:ignoredProperties ( rdf:type )`
> - [ ] `verify_module_7()` passes valid `:JournalArticle` and rejects missing `:title`

> [!model]
> Think of Module 7's pipeline as a **two-stage quality and enrichment gate**: **OWL/RL** enriches the graph with inferred types and inverse links (`:FundedWork`, `:authoredBy`), and **SHACL (`pyshacl`)** acts as the closed-world border inspector that quarantines incomplete or malformed `focusNode`s before production load.

---

## 2. Reasoning & Validation Troubleshooting Flow

#### OWL Reasoning & OWA Issues
```mermaid
flowchart TD
    ISSUE["Unexpected OWL Result"] --> Q1(["Class red under<br/>owl:Nothing?"])
    Q1 -->|"Yes"| F1["Remove conflicting<br/>owl:disjointWith or<br/>bad rdfs:domain"]
    Q1 -->|"No"| Q2(["Missing field passes OWL?"])
    Q2 -->|"Yes"| F2["Expected under OWA:<br/>use sh:minCount 1"]
    Q2 -->|"No"| NEXT["Check SHACL flow"]
```

#### SHACL & pyshacl Validation Issues
```mermaid
flowchart TD
    ISSUE2["Unexpected SHACL Result"] --> Q3(["pyshacl ignores subclass?"])
    Q3 -->|"Yes"| F3["Pass ont_graph=onto<br/>& inference='rdfs'"]
    Q3 -->|"No"| Q4(["sh:closed rejects<br/>rdf:type?"])
    Q4 -->|"Yes"| F4["Add sh:ignoredProperties<br/>( rdf:type )"]
    Q4 -->|"No"| F5["Inspect<br/>SH.ValidationResult"]
```

---

> [!pitfall]
> **Calling `pyshacl` Without `ont_graph`:** If `shapes/openalex-shapes.ttl` targets `:Work` and your ETL batch types records as `:JournalArticle`, omitting `ont_graph` + `inference="rdfs"` causes `pyshacl` to silently skip validation and report `conforms = True` on corrupt data.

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

## Interview questions

> [!interview]
> **How do you explain the division of labor between OWL and SHACL in one minute?**  
> **OWL** operates under the Open World Assumption (OWA) and Non-Unique Name Assumption (Non-UNA), making it ideal for *inferring* new facts (`subClassOf`, `inverseOf`, defined classes like `:FundedWork`) and checking logical consistency. **SHACL** operates under the Closed World Assumption (CWA), acting as the strict data-quality gate (`sh:minCount`, `sh:datatype`, `sh:closed`, `sh:sparql`) that rejects or quarantines incomplete/malformed records before they enter production.

> [!interview]
> **Why would an untitled `:JournalArticle` pass `pyshacl.validate(data_g, shacl_graph=shapes_g)` even when `:WorkShape` has `sh:minCount 1` on `:title`?**  
> Because `:WorkShape` targets `:Work`, and without passing `ont_graph=onto_g` and `inference="rdfs"`, `pyshacl` does not know that `:JournalArticle rdfs:subClassOf :Work`.

> [!interview]
> **What are the two most common gotchas when enabling `sh:closed true` and `sh:sparql` in SHACL?**  
> First, forgetting `sh:ignoredProperties ( rdf:type )` on a `sh:closed true` shape causes every valid node's own `rdf:type` triple to fail. Second, forgetting `sh:prefixes` inside a `sh:sparql` constraint causes a SPARQL parse error because top-level Turtle `@prefix` declarations are not inherited inside `sh:select`.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Module 7 Review Quiz](/practice/quizzes/kg-reasoning-validation-review/).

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

---

## Practice Labs & Active Recall

### Guided Lab 1: End-to-End Dual-Layer Gate (OWL Inference + SHACL Validation)
> [!exercise]
> **Goal:** Combine `verify_module_7()`'s `ont_graph` + `inference="rdfs"` gate with a `sh:closed true` check so that both an untitled `:JournalArticle` *and* a `:JournalArticle` with a typo predicate (`:titel`) are rejected.
>
> **Input (Failing Data):**
> ```turtle
> @prefix oa:   <https://openalex.org/> .
> @prefix onto: <https://example.org/openalex/onto#> .
>
> oa:W_TYPO a onto:JournalArticle ; onto:title "Valid Title" ; onto:titel "Typo" .
> ```
>
> **Expected Output:**
> - `conforms = False` (`ClosedConstraintComponent` on `onto:titel`).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```turtle
> onto:WorkShape a sh:NodeShape ;
>     sh:targetClass onto:Work ;
>     sh:closed true ;
>     sh:ignoredProperties ( rdf:type ) ;
>     sh:property [ sh:path onto:title ; sh:minCount 1 ; sh:datatype xsd:string ] .
> ```
>
> **Why it works:** `ont_graph` + `inference="rdfs"` lets `:WorkShape` target `oa:W_TYPO` (`:JournalArticle -> :Work`), and `sh:closed true` with `sh:ignoredProperties ( rdf:type )` catches `onto:titel` while allowing `rdf:type`.
>
> </details>

### Guided Lab 2: Debug & Fix a Failing `verify_module_7()` Pipeline
> [!exercise]
> **Goal:** Given a `verify_module_7()` run where `INVALID_DATA` (`oa:W_BAD a onto:JournalArticle .`) unexpectedly returns `conforms_bad == True`, diagnose the two possible root causes and verify the fix.
>
> **Expected Output:** `conforms_bad == False` and `AssertionError` no longer triggers.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> **Two Root Causes:**
> 1. `ont_graph=onto` or `inference="rdfs"` was omitted from `pyshacl.validate(...)`, so `oa:W_BAD` was never inferred as `onto:Work`.
> 2. `onto:WorkShape` used `sh:severity sh:Warning` on `sh:minCount 1` instead of `sh:Violation`, leaving `conforms_bad == True`.
>
> **Fix:** Pass `ont_graph=onto, inference="rdfs"` and ensure required fields use default `sh:Violation`.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** A production pipeline has **three** silent failures at once:
> 1. HermiT reports `Consistent` on `oa:W_EMPTY a onto:JournalArticle .` (missing `:title`).
> 2. Adding `sh:closed true` to `onto:WorkShape` rejects every valid `:Work`.
> 3. `pyshacl.validate(data_g, shacl_graph=shapes_g)` passes `oa:W_EMPTY` anyway.
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **OWA:** HermiT never rejects missing fields under OWA—use SHACL `sh:minCount 1`.
> 2. **Closed shape:** Add `sh:ignoredProperties ( rdf:type )` to `onto:WorkShape` so `rdf:type` is allowed.
> 3. **Missing `ont_graph`:** Pass `ont_graph=onto, inference="rdfs"` to `pyshacl.validate()` so `:JournalArticle` subclasses are targeted by `:WorkShape`.
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (1,000 triples):** Running HermiT + `pyshacl(..., inference="owlrl")` in one script finishes in <1 s.
- **At 10x–100x (100,000+ triples):**
  - Running `pyshacl` with `inference="owlrl"` on 100k triples takes **tens of seconds** and high RAM.
  - Running HermiT at SPARQL query time causes **>5 s user latency**.
  - Failing an entire 100k-triple batch on `conforms == False` drops 99,900 valid records because of 100 bad ones.
- **Trace:** `100k triples` -> `owlrl in pyshacl / all-or-nothing gate` -> `Timeout + blocked clean data`.
- **Fix:** (1) Run HermiT only on the TBox in CI; (2) materialize OWL 2 RL into `oa:graph/inferred` during ETL; (3) run `pyshacl` in 1k–2k-triple micro-batches with `ont_graph` + `inference="rdfs"` (or `"none"` post-materialization) and `split_valid_and_quarantine()` to `dead_letter.ttl`.

### When to Use vs. When NOT to Use

| Tool / Pattern | Use When... | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| **HermiT (OWL 2 DL)** | CI / Protégé TBox checks (`owl:Nothing` unsatisfiable classes) | Running HermiT on live SPARQL queries or expecting it to catch missing `:title` |
| **OWL 2 RL Materialization** | Pre-computing `:FundedWork` and `:authoredBy` into `oa:graph/inferred` | Mixing inferred triples into the raw source Named Graph |
| **SHACL (`pyshacl` + `ont_graph`)** | Closed-world ETL/CI quality gates + `dead_letter.ttl` quarantine | Omitting `ont_graph` when shapes target superclasses (`:Work`) |
| **ShEx (`ShExC`)** | Reading/mapping Wikidata `EntitySchema` or HL7 FHIR RDF | Mixing ShExC syntax into `.ttl` files |

### Explain Out Loud in 60s (Active Recall)
1. **Summarize the division of labor between OWL and SHACL in one minute.**
   <details>
   <summary>Model Answer</summary>
   OWL operates under OWA and Non-UNA to check TBox consistency and infer new facts (`:FundedWork`, `:authoredBy`), whereas SHACL operates under CWA and UNA as the strict data-quality gate (`sh:minCount`, `sh:datatype`, `sh:closed`, `sh:sparql`) that quarantines bad `focusNode`s before production load.
   </details>
2. **Why can an untitled `:JournalArticle` pass `pyshacl.validate(data_g, shacl_graph=shapes_g)` even when `:WorkShape` has `sh:minCount 1` on `:title`?**
   <details>
   <summary>Model Answer</summary>
   `:WorkShape` targets `:Work`. Without passing `ont_graph=onto` and `inference="rdfs"`, `pyshacl` doesn't know `:JournalArticle rdfs:subClassOf :Work` and silently skips `:JournalArticle` instances.
   </details>
3. **What are the two biggest gotchas with `sh:closed true` and `sh:sparql`?**
   <details>
   <summary>Model Answer</summary>
   Forgetting `sh:ignoredProperties ( rdf:type )` on `sh:closed true` causes every valid node's `rdf:type` triple to fail, and forgetting `sh:prefixes` inside `sh:sparql` causes a SPARQL parse error because top-level Turtle prefixes aren't inherited.
   </details>

---

## Next Lesson
In **Module 8 — Knowledge Graph Construction & Hybrid Systems** ([Lesson 8.1: End-to-End ETL Pipelines (Unstructured Text & Structured APIs to KG)](../../08-kg-construction-and-hybrid-systems/01-end-to-end-etl-pipelines/README.md)), we connect Python, Neo4j, Fuseki, and LLM/GraphRAG extraction into a complete production architecture!

## Further Reading
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
