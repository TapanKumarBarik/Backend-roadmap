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

## 2. Module 7 Quiz (5 Questions)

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

## 3. Guided Project Milestone Check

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

---

## BIBLE UPDATE
- **Module 7 Complete:** Lessons `7.1`–`7.7` finalized, covering OWA vs. CWA, HermiT reasoning, SHACL core & `pyshacl 0.40.2` validation gates, `sh:sparql` & closed shapes, and ShEx overview.
- **Milestone Ready:** `shapes/openalex-shapes.ttl` + `validate_kg()` ready for Module 8 end-to-end KG construction & GraphRAG.
