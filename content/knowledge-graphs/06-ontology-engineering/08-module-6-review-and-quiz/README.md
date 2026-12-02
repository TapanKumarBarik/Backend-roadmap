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

## 2. Ontology Modeling Decision Flow

Use this decision tree whenever you introduce a new concept, class, or relationship into `ontologies/openalex-ontology.ttl` or `ontologies/openalex-topics-skos.ttl`:

```mermaid
flowchart TD
    NEW["New Domain Concept or Fact"] --> Q1{"Is it a subject tag or controlled vocabulary term?"}
    Q1 -->|"Yes (e.g., Machine Learning)"| A1["Model as skos:Concept in skos:ConceptScheme"]
    Q1 -->|"No (structural entity or relation)"| Q2{"Does the relation carry metadata like role, position, or date?"}
    Q2 -->|"Yes (e.g., 2nd author at Stanford)"| A2["Use N-ary ODP node (:Authorship)"]
    Q2 -->|"No"| Q3{"Should a reasoner auto-classify instances?"}
    Q3 -->|"Yes (necessary & sufficient)"| A3["Use owl:equivalentClass + owl:someValuesFrom"]
    Q3 -->|"No (primitive hierarchy)"| A4["Use rdfs:subClassOf + owl:AllDisjointClasses"]
```

---

## 3. Common Module 6 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Declaring multiple `rdfs:domain` triples expecting a union (`OR`) | Instance gets inferred as *both* `:Work` and `:Dataset`, triggering disjointness errors | Use `owl:unionOf` in a single `rdfs:domain` or define a shared superclass (e.g., `:ScholarlyArtifact`) |
| Modeling 5,000+ OpenAlex topics as `owl:Class` subclasses | Protégé & HermiT slow down; instance queries mix TBox and ABox semantics | Model topics as `skos:Concept` individuals linked via `skos:broader` inside `oa:OpenAlexTopicScheme` |
| Using `rdfs:subClassOf` instead of `owl:equivalentClass` on `:FundedWork` | Reasoner never classifies `oa:W1001` as `:FundedWork` even when `:fundedBy` is present | Switch to `owl:equivalentClass` with `owl:intersectionOf` (`:Work` and `:fundedBy some :Grant`) |
| Giving a `skos:Concept` two `skos:prefLabel` values with the same `@en` tag | SKOS integrity check fails; UI pickers render ambiguous labels | Keep exactly one `skos:prefLabel` per language tag and move synonyms to `skos:altLabel` |

---

## 4. Runnable Python Verification Script (`rdflib 7.6.0`)

Run this **Python 3.12+** script to audit your Module 6 ontology and SKOS artifacts (`ontologies/openalex-ontology.ttl` and `ontologies/openalex-topics-skos.ttl`, with inline fallback data if run standalone):

```python
# /// script
# requires-python = ">=3.12"
# dependencies = ["rdflib==7.6.0"]
# ///
from pathlib import Path
from rdflib import Graph, Namespace, RDF, OWL, SKOS

SAMPLE_ONTO_TTL = """
@prefix onto: <https://example.org/openalex/onto#> .
@prefix owl:  <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .

onto:Work a owl:Class .
onto:Author a owl:Class .
onto:Grant a owl:Class .
[] a owl:AllDisjointClasses ; owl:members ( onto:Work onto:Author onto:Grant ) .

onto:fundedBy a owl:ObjectProperty .
onto:coauthoredWith a owl:ObjectProperty , owl:SymmetricProperty .
onto:FundedWork a owl:Class ;
    owl:equivalentClass [
        a owl:Class ;
        owl:intersectionOf (
            onto:Work
            [ a owl:Restriction ; owl:onProperty onto:fundedBy ; owl:someValuesFrom onto:Grant ]
        )
    ] .
"""

SAMPLE_SKOS_TTL = """
@prefix oa:   <https://openalex.org/> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .

oa:OpenAlexTopicScheme a skos:ConceptScheme ; skos:prefLabel "OpenAlex Topics"@en .
oa:T_CS a skos:Concept ; skos:inScheme oa:OpenAlexTopicScheme ; skos:prefLabel "Computer Science"@en .
oa:T_KG a skos:Concept ; skos:inScheme oa:OpenAlexTopicScheme ;
    skos:broader oa:T_CS ; skos:prefLabel "Knowledge Graphs"@en ; skos:altLabel "KG"@en .
"""


def verify_module_6(
    onto_path: Path = Path("ontologies/openalex-ontology.ttl"),
    skos_path: Path = Path("ontologies/openalex-topics-skos.ttl"),
) -> None:
    onto = Graph().parse(onto_path, format="turtle") if onto_path.exists() else Graph().parse(data=SAMPLE_ONTO_TTL, format="turtle")
    skos = Graph().parse(skos_path, format="turtle") if skos_path.exists() else Graph().parse(data=SAMPLE_SKOS_TTL, format="turtle")

    assert (None, RDF.type, OWL.AllDisjointClasses) in onto, "Missing owl:AllDisjointClasses axiom"
    assert ((None, RDF.type, OWL.SymmetricProperty) in onto) or ((None, OWL.inverseOf, None) in onto), "Missing symmetric or inverseOf property"
    assert (None, OWL.equivalentClass, None) in onto, "Missing owl:equivalentClass defined class"
    assert (None, RDF.type, SKOS.ConceptScheme) in skos, "Missing skos:ConceptScheme"
    assert (None, SKOS.broader, None) in skos, "Missing skos:broader hierarchy link"

    # Verify at most one skos:prefLabel per language tag per Concept
    for concept in skos.subjects(RDF.type, SKOS.Concept):
        langs = [lbl.language for lbl in skos.objects(concept, SKOS.prefLabel)]
        assert len(langs) == len(set(langs)), f"Duplicate skos:prefLabel language on {concept}: {langs}"

    print(f"[PASS] Module 6 audit passed (ontology={len(onto)} triples, skos={len(skos)} triples).")


if __name__ == "__main__":
    verify_module_6()
```

---

## 5. Module 6 Quiz (5 Questions)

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

## 6. Guided Project Milestone Check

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
