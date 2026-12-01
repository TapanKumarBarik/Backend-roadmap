---
title: "6.3 OWL 2 Restrictions, Defined Classes, and Logical Axioms"
seo_title: "OWL 2 Restrictions & Defined Classes (Lesson 6.3)"
description: "Author existential (someValuesFrom), universal (allValuesFrom), cardinality restrictions, owl:equivalentClass defined classes, and disjointness axioms."
slug: "owl2-restrictions-and-defined-classes"
primary_keyword: "owl 2 restrictions equivalentclass"
secondary_keywords:
  - "owl somevaluesfrom allvaluesfrom"
  - "defined class vs primitive class"
  - "owl disjointwith"
difficulty: "Intermediate"
reading_time: "40 min"
prerequisites:
  - "6.2"
last_updated: "2026-12-01"
pinned_versions:
  protege: "5.6.9"
---

# 6.3 · OWL 2 Restrictions, Defined Classes, and Logical Axioms

In Lesson 6.2, you declared classes manually (`oa:W1 a :JournalArticle`). What if you want the ontology reasoner to **automatically classify** any `:Work` that has at least one `:fundedBy` link to a `:Grant` as a **`:FundedWork`**—without anyone manually tagging it?

That is the superpower of **OWL 2 Defined Classes (`owl:equivalentClass`)** and **Property Restrictions** (`someValuesFrom`, `allValuesFrom`, `minQualifiedCardinality`).

---

## Learning Objectives

- Author existential (`someValuesFrom`), universal (`allValuesFrom`), and cardinality restrictions.
- Build defined classes (`owl:equivalentClass`) and disjointness axioms.

---

## Prerequisites

- [Lesson 6.2: OWL 2 Core](../02-owl2-core-classes-properties-axioms/README.md).

---

## Primitive vs. Defined Classes

| Type | OWL Axiom | Reasoning Direction | Example |
| :--- | :--- | :--- | :--- |
| **Primitive Class** | `rdfs:subClassOf` (Necessary only) | If `x` is a `JournalArticle`, then `x` has a `Source` | `:JournalArticle ⊑ :Work` |
| **Defined Class** | `owl:equivalentClass` (Necessary **& Sufficient**) | If `x` is a `Work` AND has `>= 1 :fundedBy :Grant`, reasoner infers `x a :FundedWork`! | `:FundedWork ≡ :Work ⊓ ∃:fundedBy.:Grant` |

---

## Visual Diagram: Automatic Classification via `owl:equivalentClass`

```mermaid
flowchart LR
  W["oa:W1 a :Work<br/>oa:W1 :fundedBy oa:Grant99"] -->|"HermiT checks Defined Class"| DEF[":FundedWork ≡ :Work ⊓ (:fundedBy some :Grant)"]
  DEF -->|"Inferred!"| INF["oa:W1 a :FundedWork"]
```

*Caption: A defined class (`owl:equivalentClass`) provides necessary-and-sufficient conditions so a reasoner classifies qualifying individuals automatically.*

---

## Hands-On Walkthrough: Authoring Defined Classes in Turtle

Save as `ontologies/06-restrictions-demo.ttl` and open in **Protégé 5.6.9** (`Reasoner → Start reasoner`):

```turtle
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix oa:   <https://kg.example.org/openalex/> .
@prefix owl:  <http://www.w3.org/2002/07/owl#> .
@prefix rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

:Work  a owl:Class .
:Grant a owl:Class .
[ a owl:AllDisjointClasses ; owl:members ( :Work :Grant ) ] .

:fundedBy a owl:ObjectProperty .

# Defined Class: FundedWork = Work AND (fundedBy SOME Grant)
:FundedWork a owl:Class ;
    owl:equivalentClass [
        a owl:Class ;
        owl:intersectionOf (
            :Work
            [ a owl:Restriction ;
              owl:onProperty :fundedBy ;
              owl:someValuesFrom :Grant ]
        )
    ] .

oa:g1 a :Grant .
oa:w1 a :Work ; :fundedBy oa:g1 .
```

When HermiT runs, `oa:w1` is **automatically classified** as `:FundedWork`!

### Verifying & Inspecting Defined Classes in Python (`rdflib 7.6.0`)

```python
from rdflib import Graph, Namespace
from rdflib.namespace import OWL, RDF

ONTO = Namespace("https://kg.example.org/openalex/ontology#")

ttl = """
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix oa:   <https://kg.example.org/openalex/> .
@prefix owl:  <http://www.w3.org/2002/07/owl#> .

:Work  a owl:Class .
:Grant a owl:Class .
:fundedBy a owl:ObjectProperty .

:FundedWork a owl:Class ;
    owl:equivalentClass [
        a owl:Class ;
        owl:intersectionOf (
            :Work
            [ a owl:Restriction ;
              owl:onProperty :fundedBy ;
              owl:someValuesFrom :Grant ]
        )
    ] .

oa:g1 a :Grant .
oa:w1 a :Work ; :fundedBy oa:g1 .
"""

g = Graph().parse(data=ttl, format="turtle")

# Simulate existential classification for :FundedWork in Python
for work in g.subjects(RDF.type, ONTO.Work):
    if any((g_id, RDF.type, ONTO.Grant) in g for g_id in g.objects(work, ONTO.fundedBy)):
        g.add((work, RDF.type, ONTO.FundedWork))

print("Inferred FundedWorks:", list(g.subjects(RDF.type, ONTO.FundedWork)))
```

---

## Common Mistakes

> [!WARNING]
> **The `owl:allValuesFrom` Vacuous-Truth Trap:** Under OWL's Open-World Assumption, an individual with **zero** `:fundedBy` edges vacuously satisfies `owl:allValuesFrom :Grant`! Always use `owl:someValuesFrom` (or `minQualifiedCardinality 1`) when at least one link is required.

1. **Mistake:** Using `owl:allValuesFrom` (`only`) instead of `owl:someValuesFrom` (`some`) for a defined class.
   - **What you will observe:** Under Open-World Assumption, an entity with **zero** `:fundedBy` edges vacuously satisfies `allValuesFrom`, classifying un-funded papers as `:FundedWork`!
   - **Fix:** Always pair `allValuesFrom` with `someValuesFrom` or `minCardinality 1` when existence is required.

---

## Practice Exercises

### Easy: Disjoint Siblings
Explain why `[ a owl:AllDisjointClasses ; owl:members ( :Work :Author :Institution ) ]` catches accidental bad typing.

<details>
<summary>Show Solution</summary>

If an ETL bug types one IRI as both `:Work` and `:Author`, HermiT immediately flags an inconsistency.

</details>

### Medium: `CollaborativeWork` Defined Class
Write a Turtle restriction for `:CollaborativeWork` = `:Work` with `owl:minQualifiedCardinality 2` on `^:authored` (`owl:onClass :Author`).

<details>
<summary>Show Solution</summary>

Use `owl:minQualifiedCardinality "2"^^xsd:nonNegativeInteger ; owl:onProperty :hasAuthor ; owl:onClass :Author`.

</details>

### Challenging: `allValuesFrom` Open-World Trap
Why can't HermiT prove `oa:w2` is `:UnfundedWork` just because no `:fundedBy` triple is present in the file?

<details>
<summary>Show Solution</summary>

Under the Open-World Assumption (Module 7.1), a missing triple means *"unknown,"* not *"false"*—unless you explicitly state `maxCardinality 0`!

</details>

---

## Quiz

1. What does `owl:equivalentClass` give you that `rdfs:subClassOf` does not?
   - A) Necessary **and sufficient** conditions enabling automatic classification by a reasoner
   - B) Faster CSV exports
   - C) Closed-world validation
   - D) Bolt connections
2. Which restriction means *"at least one value from class C"*?
   - A) `owl:someValuesFrom`
   - B) `owl:allValuesFrom`
   - C) `owl:disjointWith`
   - D) `owl:inverseOf`
3. Why is `owl:allValuesFrom` tricky in OWL 2?
   - A) It is vacuously satisfied by individuals with 0 values for that property
   - B) It deletes triples
   - C) It only works on integers
   - D) It disables HermiT

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** `owl:AllDisjointClasses` and `:FundedWork` defined-class restriction pattern in `ontologies/06-restrictions-demo.ttl`.

---

## Summary
1. **Defined classes (`owl:equivalentClass`)** let reasoners classify individuals automatically.
2. Prefer **`owl:someValuesFrom`** when at least one link must exist.
3. Add **`owl:AllDisjointClasses`** between distinct entity types to catch modeling bugs early.

---

## Glossary
- **Defined Class:** An OWL class defined via `owl:equivalentClass` with necessary-and-sufficient conditions for automatic classification.
- **Existential Restriction (`owl:someValuesFrom`):** An OWL constraint requiring at least one relationship value belonging to a specified class.
- **Disjointness (`owl:disjointWith`):** An axiom stating two classes can share zero common individuals.

---

## Next Lesson
In [Lesson 6.4: OWL 2 Profiles (`EL`, `QL`, `RL`) and Expressivity vs. Scalability](../04-owl2-profiles-el-ql-rl/README.md), you will learn how W3C trades off logical expressivity for polynomial-time speed at scale.

---

## Further Reading
- [OWL 2 Web Ontology Language Primer](https://www.w3.org/TR/owl2-primer/) — W3C Recommendation
- [Protégé Official Site](https://protege.stanford.edu/) — Visual OWL 2 ontology editor & HermiT integration
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — Python RDF graph manipulation

---

## BIBLE UPDATE
- **Lesson:** `6.3 — OWL 2 Restrictions & Defined Classes` — Covered `someValuesFrom`, `allValuesFrom`, `equivalentClass`, and `AllDisjointClasses`.
- **New Glossary Entries:** `Defined Class`, `Existential Restriction (someValuesFrom)`, `Disjointness`.
- **Project Schema & State:** `ontologies/06-restrictions-demo.ttl` added.
- **Technical Decisions:** Enforce `AllDisjointClasses` across core top-level OpenAlex entity classes.
- **Verification Items:** None.
