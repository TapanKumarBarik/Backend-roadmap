# Lesson 6.8: Module 6 Review & Quiz

> **Time:** ~30 minutes | **Level:** Intermediate | **Prerequisites:** Lessons 6.1–6.7

Congratulations on completing **Module 6: Ontology Engineering**! You moved beyond raw RDF triples and learned how to give a Knowledge Graph **formal meaning**, **automated classification**, **reusable design patterns**, and **controlled taxonomies**.

---

## 1. Module 6 Synthesis: How Every Layer Fits Together

```mermaid
flowchart TD
    CQ["Competency Questions (6.5)"] --> RDFS["RDFS Backbone: subClassOf, domain, range (6.1)"]
    RDFS --> OWL["OWL 2 Axioms: disjointWith, inverseOf, Symmetric, Functional (6.2)"]
    OWL --> DEF["Defined Classes: equivalentClass + someValuesFrom / allValuesFrom (6.3)"]
    DEF --> PROF["OWL 2 Profiles: EL / QL / RL Trade-offs (6.4)"]
    OWL --> ODP["Design Patterns: N-ary :Authorship & Vocabulary Reuse (6.6)"]
    CQ --> SKOS["SKOS Topic Taxonomy: ConceptScheme, broader, prefLabel (6.7)"]
```

### Quick Reference Cheat Sheet
- **RDFS (`6.1`)** is **inferential, not validating**: `rdfs:domain` and `rdfs:range` infer *new* `rdf:type` triples rather than rejecting bad data. Multiple domains/ranges mean **AND** (intersection).
- **OWL 2 Core (`6.2`)** adds **disjointness** (`owl:disjointWith` / `owl:AllDisjointClasses`) and **property characteristics** (`owl:inverseOf`, `owl:SymmetricProperty`, `owl:TransitiveProperty`, `owl:FunctionalProperty`).
- **Defined Classes (`6.3`)** use `owl:equivalentClass` (`iff`) + existential (`owl:someValuesFrom`) or universal (`owl:allValuesFrom`) restrictions so a reasoner automatically classifies instances (e.g., `:FundedWork`).
- **OWL 2 Profiles (`6.4`)** `[Academic/Niche]` trade expressivity for speed: **EL** (large taxonomies), **QL** (SQL query rewriting), **RL** (scalable rule materialization).
- **Protégé & CQs (`6.5`)** keep schemas disciplined: every class and property answers a Competency Question and lives in `ontologies/openalex-ontology.ttl`.
- **ODPs (`6.6`)** solve N-ary facts (`:Authorship` with position + affiliation); **Schema.org / PROV-O / SKOS** beat heavy upper ontologies (`BFO` / `DOLCE`) for most industry KGs.
- **SKOS (`6.7`)** keeps thousands of subject tags out of `owl:Class` via `skos:ConceptScheme`, `skos:Concept`, `skos:broader`, `skos:prefLabel`, and `skos:altLabel`.

---

## 2. Module 6 Quiz (5 Questions)

Test your understanding before checking the answers!

### Question 1
You declare `:hasAuthor rdfs:domain :Work` and `:hasAuthor rdfs:domain :Dataset`. Then you insert `oa:x :hasAuthor oa:alice .`. What happens in RDFS/OWL?
- A) The database throws a validation error because `oa:x` has no `rdf:type`.
- B) A reasoner infers `oa:x a :Work` **and** `oa:x a :Dataset`.
- C) A reasoner infers `oa:x a :Work` **or** `oa:x a :Dataset` (union).
- D) Nothing is inferred without SHACL.

<details>
<summary>Show Answer</summary>

**B.** Multiple `rdfs:domain` declarations are combined with **intersection (`AND`)**, and RDFS/OWL treats `rdfs:domain` as an inference rule, not a validation constraint.

</details>

### Question 2
Which property characteristic lets a reasoner infer `oa:bob :coauthoredWith oa:alice` from `oa:alice :coauthoredWith oa:bob`?
- A) `owl:TransitiveProperty`
- B) `owl:FunctionalProperty`
- C) `owl:SymmetricProperty`
- D) `owl:InverseFunctionalProperty`

<details>
<summary>Show Answer</summary>

**C (`owl:SymmetricProperty`).** A symmetric property holds in both directions between the same two resources.

</details>

### Question 3
Why is `:FundedWork` modeled with `owl:equivalentClass` (`Work and (fundedBy some Grant)`) instead of only `rdfs:subClassOf`?
- A) `rdfs:subClassOf` only gives a **necessary** condition (cannot infer `:FundedWork` from `:fundedBy`); `owl:equivalentClass` gives **necessary & sufficient** conditions so the reasoner automatically classifies qualifying `:Work` instances.
- B) `owl:equivalentClass` is required by Turtle syntax.
- C) `rdfs:subClassOf` is deprecated in OWL 2.
- D) `owl:equivalentClass` prevents any `:Work` from having two grants.

<details>
<summary>Show Answer</summary>

**A.** `owl:equivalentClass` provides both necessary and sufficient conditions, enabling automatic classification.

</details>

### Question 4
You need to model: *"Alice authored Paper X as 2nd author while affiliated with Stanford."* Which approach is cleanest for querying and validation?
- A) Add `:secondAuthorAtStanford` as a boolean property on `oa:alice`.
- B) Attach `:withAffiliation oa:stanford` directly to `oa:alice`.
- C) Introduce an N-ary `:Authorship` node linking `:contributor`, `:forWork`, `:withAffiliation`, and `:authorPosition`.
- D) Create a new `owl:Class` for every paper-author pair.

<details>
<summary>Show Answer</summary>

**C.** The **N-ary Relation / Agent-Role ODP** (`:Authorship`) cleanly binds the researcher, work, affiliation, and position together without polluting `oa:alice` across different papers.

</details>

### Question 5
Which statement about **SKOS** is **TRUE**?
- A) Every `skos:Concept` must also be declared as an `owl:Class`.
- B) A `skos:Concept` may have multiple `skos:prefLabel` values in English (`@en`) as long as one is shorter.
- C) `skos:broader` is equivalent to `rdfs:subClassOf` for OWL class inference.
- D) A `skos:Concept` should have at most one `skos:prefLabel` per language tag, with synonyms placed in `skos:altLabel`.

<details>
<summary>Show Answer</summary>

**D.** `skos:prefLabel` must be unique per language tag; synonyms go in `skos:altLabel`.

</details>

---

## 3. Guided Project Milestone Check

Verify that you have both schema artifacts ready for **Module 7 (Reasoning, Inference & Validation)**:

| Artifact | Path | Purpose | Verified By |
| :--- | :--- | :--- | :--- |
| **Core Ontology** | `ontologies/openalex-ontology.ttl` | OWL 2 DL classes, disjointness, properties, `:FundedWork`, `:Authorship` | `audit_ontology()` in Lesson 6.5 / Protégé + HermiT |
| **Topic Taxonomy** | `ontologies/openalex-topics-skos.ttl` | `oa:OpenAlexTopicScheme` (`skos:Concept`, `broader`, `prefLabel`, `altLabel`) | `build_skos_from_topics()` in Lesson 6.7 |

> [!TIP]
> **Using a Domain Adapter (MusicBrainz, Open Food Facts, or BYOD)?** Make sure your `ontologies/<domain>-ontology.ttl` and `ontologies/<domain>-skos.ttl` files also define:
> 1. At least one `owl:AllDisjointClasses` axiom,
> 2. At least one `owl:inverseOf` or `owl:SymmetricProperty`,
> 3. At least one `owl:equivalentClass` defined class, and
> 4. At least one `skos:ConceptScheme` with `skos:broader` links.

---

## Summary
- You now know how to design, formalize, and audit an OWL 2 ontology (`ontologies/openalex-ontology.ttl`) and a SKOS taxonomy (`ontologies/openalex-topics-skos.ttl`) backed by Competency Questions and Ontology Design Patterns.

## Next Lesson
In **Module 7 — Reasoning, Inference & Validation** ([Lesson 7.1: Open World Assumption (OWA) vs. Closed World Assumption (CWA)](../../07-reasoning-and-validation/01-open-world-vs-closed-world-assumption/README.md)), we uncover why OWL reasoners sometimes *refuse* to raise an error on missing data—and how **SHACL (`pyshacl`)** closes the world to enforce strict data quality!

## Further Reading
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
- [W3C SKOS Primer](https://www.w3.org/TR/skos-primer/)
- [W3C RDFS 1.1](https://www.w3.org/TR/rdf-schema/)

---

## BIBLE UPDATE
- **Module 6 Complete:** Lessons `6.1`–`6.8` finalized, covering RDFS, OWL 2 core axioms, restrictions & defined classes, OWL 2 profiles (`[Academic/Niche]`), Protégé & Competency Questions, ODPs & Upper Ontologies, and SKOS taxonomies.
- **Milestone Ready:** `ontologies/openalex-ontology.ttl` and `ontologies/openalex-topics-skos.ttl` ready for Module 7 reasoning (`HermiT`) and SHACL validation (`pyshacl 0.40.2`).
