# Lesson 6.8: Module 6 Review & Quiz

<!-- hero: hld -->
**Track 06: Ontology Engineering · Lesson 8 of 8** · Prerequisites: [Lesson 6.1](../01-rdfs-classes-subclasses-domain-range/README.md)–[Lesson 6.7](../07-skos-taxonomies-and-concept-schemes/README.md) · ~30 minutes · Intermediate

> [!sixty]
> 1. **RDFS infers types; it does not validate.** `rdfs:domain` and `rdfs:range` infer `rdf:type` triples, and multiple declarations mean **intersection (`AND`)**, never union (`OR`).
> 2. **OWL 2 Core + Defined Classes automate classification.** Combine `owl:AllDisjointClasses`, `owl:inverseOf`, `owl:SymmetricProperty`, and `owl:equivalentClass` (`Work and (fundedBy some Grant)`) so reasoners classify `:FundedWork` automatically.
> 3. **Pick the right OWL 2 Profile at scale.** Use **EL** for massive taxonomies (SNOMED CT), **QL** for SQL query rewriting, and **RL** for scalable triple-store rule materialization.
> 4. **Use ODPs for N-ary facts and SKOS for topic trees.** Reify multi-attribute relations into `:Authorship` (with `owl:FunctionalProperty` links) and keep thousands of topics in `skos:ConceptScheme` with one `skos:prefLabel` per language.
> 5. **Verify both Module 6 artifacts before Module 7.** Run `verify_module_6()` in Python (`rdflib 7.6.0`) to audit `ontologies/openalex-ontology.ttl` and `ontologies/openalex-topics-skos.ttl`.

## Roadmap

This capstone review ties together RDFS, OWL 2 axioms, defined classes, profiles, Protégé, Ontology Design Patterns, and SKOS before you move into reasoning and SHACL validation.

After this lesson you will be able to:
- Select the right modeling construct (`skos:Concept`, N-ary ODP, `owl:equivalentClass`, or `rdfs:subClassOf` + `AllDisjoint`) using the Ontology Modeling Decision Flow.
- Spot and fix the four most common Module 6 ontology and SKOS pitfalls.
- Run the `verify_module_6()` Python audit against `ontologies/openalex-ontology.ttl` and `ontologies/openalex-topics-skos.ttl`.
- Confirm all Module 6 Guided Project deliverables are ready for Module 7.

> [!key]
> A production-ready ontology separates structural OWL 2 classes (`ontologies/openalex-ontology.ttl`) from controlled SKOS taxonomies (`ontologies/openalex-topics-skos.ttl`), uses N-ary ODPs for multi-attribute relationships, and verifies every axiom against Competency Questions.

---

Congratulations on completing **Module 6: Ontology Engineering**! You moved beyond raw RDF triples and learned how to give a Knowledge Graph **formal meaning**, **automated classification**, **reusable design patterns**, and **controlled taxonomies**.

---

## 1. Module 6 Synthesis: How Every Layer Fits Together

```mermaid
flowchart TD
    CQ["Competency Questions (6.5)"] --> RDFS["RDFS (6.1): subClassOf, domain, range"]
    RDFS --> OWL["OWL 2 (6.2): disjoint, inverse,<br/>Symmetric, Functional"]
    OWL --> DEF["Defined Classes (6.3)<br/>& Profiles (6.4): EL/QL/RL"]
    OWL --> ODP["ODPs (6.6)<br/>N-ary :Authorship"]
    CQ --> SKOS["SKOS (6.7)<br/>ConceptScheme,<br/>broader"]
```

> [!cheatsheet] Ontology Engineering (Module 6) — Master Cheat Sheet
> ### 1. RDFS & OWL 2 Core (6.1–6.4)
> - **RDFS (`6.1`):** `rdfs:domain` and `rdfs:range` are **inferential, not validating**; multiple domains/ranges mean **AND** (intersection).
> - **OWL 2 Core (`6.2`):** `owl:disjointWith` / `owl:AllDisjointClasses`, `owl:inverseOf`, `owl:SymmetricProperty`, `owl:TransitiveProperty`, `owl:FunctionalProperty`.
> - **Defined Classes (`6.3`):** `owl:equivalentClass` (`iff`) + `owl:someValuesFrom` / `owl:allValuesFrom` for automatic classification (`:FundedWork`).
> - **OWL 2 Profiles (`6.4`) `[Academic/Niche]`:** **EL** (large taxonomies), **QL** (SQL query rewriting), **RL** (scalable rule materialization).
>
> ### 2. Authoring, ODPs & SKOS (6.5–6.7)
> - **Protégé & CQs (`6.5`):** Every class/property answers a Competency Question and lives in `ontologies/openalex-ontology.ttl` (TBox separate from ABox).
> - **ODPs (`6.6`):** N-ary `:Authorship` node for position + affiliation; prefer `Schema.org` / `PROV-O` / `SKOS` over `BFO` / `DOLCE`.
> - **SKOS (`6.7`):** `skos:ConceptScheme`, `skos:Concept`, `skos:broader+`, max one `skos:prefLabel` per language + `skos:altLabel`.
>
> ### 3. Module 6 Verification Checklist
> - [ ] `owl:AllDisjointClasses` declared across top-level classes (`:Agent`, `:Work`, `:Grant`)
> - [ ] At least one `owl:inverseOf` or `owl:SymmetricProperty` present
> - [ ] `:FundedWork` uses `owl:equivalentClass` (not only `rdfs:subClassOf`)
> - [ ] `skos:ConceptScheme` has `skos:broader` links and unique `skos:prefLabel` per language

> [!model]
> Think of Module 6 as a **three-layer blueprint**: **CQs** define the requirements, **OWL 2** (`openalex-ontology.ttl`) defines the structural entities, disjointness, and N-ary ODPs, and **SKOS** (`openalex-topics-skos.ttl`) supplies the evolving tag vocabulary.

---

## 2. Ontology Modeling Decision Flow

Use this decision tree whenever you introduce a new concept, class, or relationship into `ontologies/openalex-ontology.ttl` or `ontologies/openalex-topics-skos.ttl`:

```mermaid
flowchart TD
    Q1(["1. Subject tag / vocab?"]) -->|"Yes"| A1["skos:Concept in<br/>ConceptScheme"]
    Q1 -->|"No"| Q2(["2. Carries role or date?"])
    Q2 -->|"Yes"| A2["N-ary ODP<br/>(:Authorship)"]
    Q2 -->|"No"| Q3(["3. Auto-classify?"])
    Q3 -->|"Yes"| A3["owl:equivalentClass<br/>+ someValuesFrom"]
    Q3 -->|"No"| A4["rdfs:subClassOf +<br/>AllDisjoint"]
```

---

> [!pitfall]
> **Mixing Up `rdfs:subClassOf` and `owl:equivalentClass` on Defined Classes:** Declaring `:FundedWork rdfs:subClassOf [ ... ]` only states a *necessary* condition—a reasoner will never infer `oa:W1001 a :FundedWork` from `:fundedBy`. Always use `owl:equivalentClass` for automatic classification.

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

## Interview questions

> [!interview]
> **Walk through how you decide whether a new concept belongs in OWL (`owl:Class`), an N-ary ODP, or SKOS (`skos:Concept`).**  
> If it is a subject tag or evolving taxonomy term (e.g., 4,500 research topics), model it as a `skos:Concept` inside a `skos:ConceptScheme`. If it is a relationship carrying extra attributes like role, rank, or time (`:Authorship`), model it as an N-ary ODP class. If it is a structural entity type that should be auto-classified by axioms, use `owl:equivalentClass`; otherwise use `rdfs:subClassOf` with `owl:AllDisjointClasses`.

> [!interview]
> **Why did `:FundedWork` fail to classify `oa:W1001` when modeled with `rdfs:subClassOf` instead of `owl:equivalentClass`?**  
> `rdfs:subClassOf` only asserts a one-way *necessary* condition (`FundedWork => Work and fundedBy some Grant`). `owl:equivalentClass` asserts *necessary and sufficient* (`iff`) conditions, allowing an OWL reasoner to infer `:FundedWork` whenever a `:Work` has `:fundedBy` to a `:Grant`.

> [!interview]
> **What are the two biggest schema-level bugs caught by `verify_module_6()`?**  
> First, missing `owl:AllDisjointClasses`, `owl:equivalentClass`, or inverse/symmetric axioms in the OWL TBox. Second, duplicate `skos:prefLabel` values with the same language tag on a single `skos:Concept`, which violates SKOS integrity constraints.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Module 6 Review Quiz](/practice/quizzes/kg-ontology-engineering-review/).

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

---

## Practice Labs & Active Recall

### Guided Lab 1: Choose the Construct & Write the Turtle
> [!exercise]
> **Goal:** Apply the Ontology Modeling Decision Flow (Section 2) to model these three requirements in one coherent Turtle snippet:
> 1. A `:ReviewArticle` is a `:Work` (disjoint from `:Agent`).
> 2. A `:HighImpactWork` is any `:Work` with `:citationCount` $\ge 100$ (or for OWL 2 RL, any `:Work` with `:hasEditorialReview some :Review`).
> 3. `"Knowledge Representation"` (`KR`) is a research topic under `"Artificial Intelligence"`.
>
> **Expected Output:** Valid Turtle separating OWL TBox (`:ReviewArticle`, `:HighImpactWork`) from SKOS (`skos:Concept`).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```turtle
> @prefix onto: <https://example.org/openalex/onto#> .
> @prefix oa:   <https://openalex.org/> .
> @prefix owl:  <http://www.w3.org/2002/07/owl#> .
> @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
> @prefix skos: <http://www.w3.org/2004/02/skos/core#> .
>
> # 1. Structural subclass (OWL TBox)
> onto:ReviewArticle a owl:Class ; rdfs:subClassOf onto:Work .
>
> # 2. Defined class for auto-classification (OWL TBox)
> onto:HighImpactWork a owl:Class ;
>     owl:equivalentClass [
>         a owl:Class ;
>         owl:intersectionOf (
>             onto:Work
>             [ a owl:Restriction ; owl:onProperty onto:hasEditorialReview ; owl:someValuesFrom onto:Review ]
>         )
>     ] .
>
> # 3. Evolving topic tag (SKOS ABox)
> oa:T_KR a skos:Concept ;
>     skos:inScheme oa:OpenAlexTopicScheme ;
>     skos:broader oa:T_AI ;
>     skos:prefLabel "Knowledge Representation"@en ;
>     skos:altLabel "KR"@en .
> ```
>
> **Why it works:** Structural types use `rdfs:subClassOf`, auto-classified types use `owl:equivalentClass`, and subject tags use `skos:Concept`.
>
> </details>

### Guided Lab 2: Extend `verify_module_6()` with a Defined-Class Check
> [!exercise]
> **Goal:** Add a check to `verify_module_6()` ensuring `:FundedWork` is not merely a `rdfs:subClassOf` restriction, but actually carries `owl:equivalentClass`.
>
> **Input:** `onto` graph from `ontologies/openalex-ontology.ttl`.
>
> **Expected Output:** Passes when `owl:equivalentClass` is present on `onto:FundedWork`; raises `AssertionError` if only `rdfs:subClassOf` is used.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Namespace, OWL
>
> ONTO = Namespace("https://example.org/openalex/onto#")
> assert (ONTO.FundedWork, OWL.equivalentClass, None) in onto, (
>     "FundedWork must use owl:equivalentClass (iff) for automatic classification"
> )
> ```
>
> **Why it works:** `rdfs:subClassOf` alone only states a necessary condition; checking `OWL.equivalentClass` guarantees the reasoner can infer `:FundedWork` from `:fundedBy`.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** `verify_module_6()` fails with `AssertionError: Duplicate skos:prefLabel language on https://openalex.org/T_ML: ['en', 'en']`, AND HermiT reports `:Agent` and `:Work` can overlap on `oa:x` when `:createdBy` is used:
> ```turtle
> onto:createdBy rdfs:domain onto:Work ; rdfs:domain onto:Agent .
> oa:T_ML a skos:Concept ; skos:prefLabel "Machine Learning"@en, "ML"@en .
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Domain intersection bug:** Multiple `rdfs:domain` triples mean `AND` (`:Work` AND `:Agent`), causing a disjointness clash. Replace with a single `rdfs:domain [ owl:unionOf ( onto:Work onto:Agent ) ]` or omit `rdfs:domain`.
> 2. **SKOS `prefLabel` bug:** Move `"ML"@en` to `skos:altLabel "ML"@en` so `oa:T_ML` has only one `skos:prefLabel` per language tag.
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (~15 OWL classes, ~50 SKOS concepts):** `verify_module_6()` and HermiT finish in <200 ms.
- **At 10x–100x (50,000 SKOS concepts + 500k ABox triples):**
  - If someone accidentally merges `openalex-topics-skos.ttl` (50k concepts) as `owl:Class`es into `openalex-ontology.ttl`, HermiT TBox classification blows up exponentially.
  - Loading 500k ABox triples into `rdflib.Graph()` in memory for `verify_module_6()` consumes >1 GB RAM and several seconds just to parse Turtle.
- **Trace:** `Mix ABox/SKOS into TBox` -> `HermiT classifies 50k classes` -> `CI timeout / OOM`.
- **Fix:** Keep `verify_module_6()` scoped strictly to the TBox (`openalex-ontology.ttl`) and SKOS (`openalex-topics-skos.ttl`), separate from ABox instance dumps (`data/*.ttl`), and choose **OWL 2 EL/RL** profiles when scaling beyond a few hundred classes.

### When to Use vs. When NOT to Use

| Modeling Choice | Use When... | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| **`owl:equivalentClass`** | You want HermiT/RL to auto-classify instances (`:FundedWork`) | Using `rdfs:subClassOf` and wondering why instances aren't classified |
| **N-ary ODP (`:Authorship`)** | A link carries role, position, date, or 3+ entities | Attaching paper-specific attributes directly to `:Researcher` |
| **`skos:Concept`** | Evolving taxonomies, tags, and synonyms (`prefLabel`/`altLabel`) | Modeling 4,500+ topics as `owl:Class` subclasses |
| **RDFS/OWL alone** | Inferring types, inverses, and checking TBox consistency | Expecting OWL to reject missing `:title` fields (use SHACL in Module 7) |

### Explain Out Loud in 60s (Active Recall)
1. **How do you decide in 10 seconds whether a new concept is `owl:Class`, an N-ary ODP, or `skos:Concept`?**
   <details>
   <summary>Model Answer</summary>
   Subject tags or evolving taxonomy terms go in `skos:Concept`; relationships carrying role, rank, or time attributes go in an N-ary ODP (`:Authorship`); structural entity types go in `owl:Class` (with `owl:equivalentClass` if auto-classified, or `rdfs:subClassOf` + `owl:AllDisjointClasses`).
   </details>
2. **Why did `:FundedWork` fail to classify `oa:W1001` when written with `rdfs:subClassOf` instead of `owl:equivalentClass`?**
   <details>
   <summary>Model Answer</summary>
   `rdfs:subClassOf` only states a one-way necessary condition (`FundedWork => Work and fundedBy some Grant`). `owl:equivalentClass` states necessary and sufficient (`iff`) conditions, letting the reasoner infer `:FundedWork` from `:fundedBy`.
   </details>
3. **What two structural checks does `verify_module_6()` enforce before you move to Module 7?**
   <details>
   <summary>Model Answer</summary>
   It verifies the OWL TBox has `owl:AllDisjointClasses`, an `owl:SymmetricProperty` or `owl:inverseOf`, and an `owl:equivalentClass` defined class, and verifies the SKOS file has a `skos:ConceptScheme`, `skos:broader` links, and at most one `skos:prefLabel` per language per concept.
   </details>

---

## Next Lesson
In **Module 7 — Reasoning, Inference & Validation** ([Lesson 7.1: Open World Assumption (OWA) vs. Closed World Assumption (CWA)](../../07-reasoning-and-validation/01-open-world-vs-closed-world-assumption/README.md)), we uncover why OWL reasoners sometimes *refuse* to raise an error on missing data—and how **SHACL (`pyshacl`)** closes the world to enforce strict data quality!

## Further Reading
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
- [W3C SKOS Primer](https://www.w3.org/TR/skos-primer/)
- [W3C RDFS 1.1](https://www.w3.org/TR/rdf-schema/)
