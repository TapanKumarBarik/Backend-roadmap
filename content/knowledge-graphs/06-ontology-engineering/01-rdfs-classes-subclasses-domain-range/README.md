---
title: "6.1 RDFS Fundamentals: Classes, Subclasses, rdfs:domain, and rdfs:range"
seo_title: "RDFS Fundamentals: Subclasses, Domain & Range (Lesson 6.1)"
description: "Learn RDF Schema (RDFS): rdfs:Class, rdfs:subClassOf, rdfs:subPropertyOf, and why rdfs:domain and rdfs:range infer types instead of rejecting data."
slug: "rdfs-classes-subclasses-domain-range"
primary_keyword: "rdfs domain range inference"
secondary_keywords:
  - "rdfs subclassof vs rdf type"
  - "rdf schema tutorial python"
  - "rdfs entailment"
difficulty: "Beginner"
reading_time: "30 min"
prerequisites:
  - "4.6"
last_updated: "2026-12-01"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
---

# 6.1 · RDFS Fundamentals: Classes, Subclasses, `rdfs:domain`, and `rdfs:range`

Every SQL developer who learns **RDFS (RDF Schema)** makes the exact same mistake at least once: they write `:authored rdfs:domain :Author` expecting the database to *reject* a triple if the subject isn't already typed as `:Author`. Instead, RDFS **infers** that the subject *must be* an `:Author`!

Understanding that **RDFS is an inference vocabulary, not a validation gate** is the #1 mental shift in Semantic Web engineering.

---

## Learning Objectives

- Define class and property hierarchies in RDF Schema (`rdfs:subClassOf`, `rdfs:subPropertyOf`).
- Explain why `rdfs:domain` and `rdfs:range` infer types rather than reject data.

---

## Prerequisites

- [Lesson 4.6: Core Vocabularies](../../04-rdf-and-linked-data/06-core-vocabularies-schema-skos-dc-foaf-provo/README.md).

---

## Core Concepts

### 1. Class & Property Hierarchies
- **`rdfs:Class`** & **`rdfs:subClassOf`:** If `JournalArticle rdfs:subClassOf Work` and `oa:W1 a JournalArticle`, then `oa:W1 a Work` is automatically entailed!
- **`rdfs:subPropertyOf`:** If `:leadAuthored rdfs:subPropertyOf :authored` and `oa:A1 :leadAuthored oa:W1`, then `oa:A1 :authored oa:W1` is automatically entailed!

### 2. `rdfs:domain` and `rdfs:range` (Inference, NOT Validation!)
- **`rdfs:domain`:** Declares the expected class of the **Subject** of a property. If `oa:X :authored oa:W1` and `:authored rdfs:domain :Author`, RDFS **infers** `oa:X a :Author`!
- **`rdfs:range`:** Declares the expected class (or datatype) of the **Object**. If `:authored rdfs:range :Work`, RDFS **infers** `oa:W1 a :Work`!

> [!WARNING]
> **RDFS Is Not a Validation Gate:** Adding `rdfs:domain` or `rdfs:range` will **never** reject an untyped or mistyped triple. Instead, a reasoner adds *new* `rdf:type` triples. If you want to reject bad data, use **SHACL** (Module 7).

---

## Visual Diagram: RDFS Entailment Rules

```mermaid
flowchart LR
  FACT["Explicit Fact:<br/>oa:X :leadAuthored oa:W1"] --> SUBP["rdfs:subPropertyOf -> oa:X :authored oa:W1"]
  SUBP --> DOM["rdfs:domain :Author -> oa:X a :Author"]
  SUBP --> RNG["rdfs:range :Work -> oa:W1 a :Work"]
```

*Caption: One explicit triple triggers property-hierarchy, domain, and range entailments in RDFS.*

---

## Hands-On Walkthrough: RDFS Closure in Python (`rdflib 7.6.0`)

```python
from rdflib import Graph, Namespace
from rdflib.namespace import RDF, RDFS

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

g = Graph()
g.add((ONTO.JournalArticle, RDFS.subClassOf, ONTO.Work))
g.add((ONTO.authored, RDFS.domain, ONTO.Author))
g.add((ONTO.authored, RDFS.range, ONTO.Work))

# Notice oa:ada has NO explicit rdf:type!
g.add((OA.ada, ONTO.authored, OA.paper_1))
g.add((OA.paper_1, RDF.type, ONTO.JournalArticle))

# Simulate basic RDFS domain/range/subclass closure
inferred = Graph()
for s, p, o in g:
    for dom in g.objects(p, RDFS.domain):
        inferred.add((s, RDF.type, dom))
    for rng in g.objects(p, RDFS.range):
        inferred.add((o, RDF.type, rng))
    if p == RDF.type:
        for sup in g.objects(o, RDFS.subClassOf):
            inferred.add((s, RDF.type, sup))

print("Inferred triples:")
print(inferred.serialize(format="turtle"))
```

---

## Common Mistakes

1. **Mistake:** Putting multiple `rdfs:domain` triples on one property (`:name rdfs:domain :Author, :Work`) expecting an `OR` union.
   - **What you will observe:** RDFS treats multiple `rdfs:domain`s as an **intersection (`AND`)**—every entity with `:name` is inferred to be *both* an `:Author` AND a `:Work`!
   - **Fix:** Use `owl:unionOf` in OWL, or leave `rdfs:domain` off shared properties like `rdfs:label` / `dcterms:title`.

---

## Practice Exercises

### Easy: Subclass Entailment
If `Preprint rdfs:subClassOf Work` and `oa:P1 a Preprint`, what new triple does RDFS entail?

<details>
<summary>Show Solution</summary>

`oa:P1 a :Work .`

</details>

### Medium: Spot the Multiple-Domain Bug
Why is `:hasTitle rdfs:domain :Work, :Source` dangerous in RDFS?

<details>
<summary>Show Solution</summary>

RDFS interprets multiple domains conjunctively (`AND`), inferring every titled entity is simultaneously a `:Work` AND a `:Source`.

</details>

### Challenging: Transitive Subclass Closure
Extend the Python RDFS closure loop to handle multi-hop `rdfs:subClassOf` chains (`Preprint -> Work -> CreativeArtifact`).

<details>
<summary>Show Solution</summary>

Loop `while changed:` adding `(s, RDF.type, sup)` until no new triples are added to `g + inferred`.

</details>

---

## Quiz

1. What does `:authored rdfs:domain :Author` do when `oa:X :authored oa:W1` is asserted?
   - A) Infers `oa:X a :Author`
   - B) Rejects the triple with a 400 error
   - C) Deletes `oa:X`
   - D) Creates a Neo4j index
2. How does RDFS interpret two `rdfs:domain` statements on the same property?
   - A) Intersection (`AND`) — the subject belongs to *both* classes
   - B) Union (`OR`)
   - C) Syntax error
   - D) Random choice
3. Which standard should you use when you want **closed-world validation** instead of type inference?
   - A) SHACL (Module 7)
   - B) RDFS `rdfs:domain`
   - C) `foaf:name`
   - D) `BNode`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** RDFS class/property hierarchy rules and multiple-domain guardrail for `ontologies/openalex-ontology.ttl`.

---

## Summary
1. `rdfs:subClassOf` and `rdfs:subPropertyOf` build hierarchies with automatic inheritance.
2. `rdfs:domain` and `rdfs:range` **infer** types—they do **not** validate or reject bad data.
3. Multiple `rdfs:domain` triples mean `AND` (intersection), not `OR`.

---

## Glossary
- **RDFS (RDF Schema):** W3C's foundational schema vocabulary (`rdfs:Class`, `rdfs:subClassOf`, `rdfs:domain`, `rdfs:range`) providing basic class/property hierarchy inference.
- **`rdfs:domain` / `rdfs:range`:** RDFS predicates specifying the inferred class of a property's Subject (`domain`) and Object (`range`).

---

## Next Lesson
In [Lesson 6.2: OWL 2 Core: Classes, Individuals, Object/Datatype Properties, and Characteristics](../02-owl2-core-classes-properties-axioms/README.md), you will add rich algebraic property axioms (`Symmetric`, `Transitive`, `Functional`, `InverseOf`).

---

## Further Reading
- [RDF Schema 1.1](https://www.w3.org/TR/rdf-schema/) — W3C Recommendation
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/) — How OWL 2 extends RDFS
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — Python RDF & RDFS graph API

---

## BIBLE UPDATE
- **Lesson:** `6.1 — RDFS Fundamentals` — Covered `rdfs:subClassOf`, `rdfs:subPropertyOf`, and `rdfs:domain`/`range` inference semantics.
- **New Glossary Entries:** `RDFS (RDF Schema)`, `rdfs:domain / rdfs:range`.
- **Project Schema & State:** No schema changes.
- **Technical Decisions:** Never attach multiple `rdfs:domain` classes to shared properties.
- **Verification Items:** None.
