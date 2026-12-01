---
title: "6.2 OWL 2 Core: Classes, Individuals, Object/Datatype Properties, and Characteristics"
seo_title: "OWL 2 Core: Properties & Axioms Tutorial (Lesson 6.2)"
description: "Model OWL 2 classes, individuals, ObjectProperty vs DatatypeProperty, and Symmetric, Transitive, Functional, and InverseOf axioms."
slug: "owl2-core-classes-properties-axioms"
primary_keyword: "owl 2 objectproperty datatypeproperty"
secondary_keywords:
  - "owl symmetric transitive functional"
  - "owl inverseof"
  - "owl 2 primer tutorial"
difficulty: "Intermediate"
reading_time: "35 min"
prerequisites:
  - "6.1"
last_updated: "2026-12-01"
pinned_versions:
  protege: "5.6.9"
  rdflib: "7.6.0"
---

# 6.2 · OWL 2 Core: Classes, Individuals, Object/Datatype Properties, and Characteristics

RDFS lets you say *"A `JournalArticle` is a `Work`."* **OWL 2 (Web Ontology Language)** goes much further—it lets you teach the graph *algebraic laws* about relationships:
- If Paper A `cites` Paper B and Paper B `cites` Paper C, is `cites` **Transitive** (`dependsOnTopic` / `broader` ancestry)?
- If Alice `coauthoredWith` Bob, does Bob automatically `coauthoredWith` Alice (**Symmetric**)?
- Can a `Work` have at most **one** `doi` (**Functional**)?

---

## Learning Objectives

- Model `owl:Class`, `owl:ObjectProperty`, `owl:DatatypeProperty`, and `owl:NamedIndividual`.
- Apply `Symmetric`, `Transitive`, `Functional`, and `InverseOf` property axioms.

---

## Prerequisites

- [Lesson 6.1: RDFS Fundamentals](../01-rdfs-classes-subclasses-domain-range/README.md).

---

## OWL 2 Property Types & Characteristics

| Characteristic | Meaning | OpenAlex Example |
| :--- | :--- | :--- |
| **`owl:ObjectProperty`** | Links an Individual → Individual | `:authored`, `:cites`, `:affiliatedWith` |
| **`owl:DatatypeProperty`** | Links an Individual → Literal (`xsd:integer`, `xsd:string`) | `:publicationYear`, `:citationCount` |
| **`owl:SymmetricProperty`** | If `A p B`, then `B p A` | `:coauthoredWith` |
| **`owl:TransitiveProperty`** | If `A p B` and `B p C`, then `A p C` | `:ancestorTopic` (on `Topic`) |
| **`owl:FunctionalProperty`** | At most **one** target value per Subject | `:hasDOI` (each paper has $\le 1$ DOI) |
| **`owl:inverseOf`** | Reverses direction (`A :authored W` $\iff$ `W :authoredBy A`) | `:authored` $\leftrightarrow$ `:authoredBy` |

---

## Visual Diagram: OWL 2 Property Characteristics

```mermaid
flowchart LR
  A["oa:ada"] -->|":coauthoredWith (Symmetric)"| B["oa:charles"]
  B -.->|"Inferred"| A
  W["oa:W1"] -->|":hasDOI (Functional)"| D["'10.1000/xyz'"]
```

*Caption: Declaring `:coauthoredWith` as `owl:SymmetricProperty` entails the reverse link automatically; `:hasDOI` as `owl:FunctionalProperty` enforces at most one DOI per work.*

---

## Hands-On Walkthrough: Author Core OWL 2 Axioms in Turtle + Python

```python
from rdflib import Graph, Namespace
from rdflib.namespace import OWL, RDF, RDFS, XSD

ONTO = Namespace("https://kg.example.org/openalex/ontology#")

g = Graph()
g.bind("onto", ONTO)
g.bind("owl", OWL)

for cls in (ONTO.Agent, ONTO.Work, ONTO.Institution, ONTO.Topic):
    g.add((cls, RDF.type, OWL.Class))

# ObjectProperties
g.add((ONTO.authored, RDF.type, OWL.ObjectProperty))
g.add((ONTO.authoredBy, RDF.type, OWL.ObjectProperty))
g.add((ONTO.authoredBy, OWL.inverseOf, ONTO.authored))

g.add((ONTO.coauthoredWith, RDF.type, OWL.ObjectProperty))
g.add((ONTO.coauthoredWith, RDF.type, OWL.SymmetricProperty))

# DatatypeProperty (Functional)
g.add((ONTO.hasDOI, RDF.type, OWL.DatatypeProperty))
g.add((ONTO.hasDOI, RDF.type, OWL.FunctionalProperty))
g.add((ONTO.hasDOI, RDFS.range, XSD.string))

print(g.serialize(format="turtle"))
```

---

## Common Mistakes

> [!WARNING]
> **Datatype Properties Cannot Be Symmetric, Transitive, or Inverse:** Literals (like `"2025"` or `"MIT"`) can never be the Subject of an RDF triple. Only `owl:ObjectProperty` can be declared `Symmetric`, `Transitive`, or `InverseOf`.

1. **Mistake:** Trying to declare a `DatatypeProperty` as `Symmetric` or `Transitive`.
   - **Fix:** Only `owl:ObjectProperty` can be `Symmetric`, `Transitive`, or `InverseOf`.
2. **Mistake:** Putting `owl:FunctionalProperty` on `:hasDOI` and then giving one paper two *different* DOI strings—under OWL's Non-Unique Name Assumption, two *individuals* on a functional ObjectProperty get merged (`owl:sameAs`), while two different *literals* cause an **inconsistency**!

---

## Practice Exercises

### Easy: Object vs. Datatype Property
Classify `:publicationYear`, `:cites`, and `:orcidString` as `ObjectProperty` or `DatatypeProperty`.

<details>
<summary>Show Solution</summary>

`:publicationYear` (`DatatypeProperty`), `:cites` (`ObjectProperty`), `:orcidString` (`DatatypeProperty`).

</details>

### Medium: Define `:partOf` Transitivity
Write Turtle declaring `:subTopicOf` as a `TransitiveProperty` between `:Topic` instances.

<details>
<summary>Show Solution</summary>

```turtle
:subTopicOf a owl:ObjectProperty, owl:TransitiveProperty ;
    rdfs:domain :Topic ; rdfs:range :Topic .
```

</details>

### Challenging: `InverseFunctionalProperty` for Identity
Why is `owl:InverseFunctionalProperty` on `:hasORCID` (if modeled as an ObjectProperty) useful for entity resolution?

<details>
<summary>Show Solution</summary>

If two author IRIs share the same inverse-functional ORCID identifier, an OWL reasoner infers they represent the **same** person (`owl:sameAs`).

</details>

---

## Quiz

1. Which OWL 2 property type links an Individual to a Literal (`2025`, `"MIT"`)?
   - A) `owl:DatatypeProperty`
   - B) `owl:ObjectProperty`
   - C) `owl:SymmetricProperty`
   - D) `owl:AnnotationProperty`
2. If `:coauthoredWith` is `owl:SymmetricProperty` and `A :coauthoredWith B`, what is inferred?
   - A) `B :coauthoredWith A`
   - B) `A owl:sameAs B`
   - C) `A` is deleted
   - D) Nothing
3. What does `owl:FunctionalProperty` guarantee?
   - A) A Subject can have at most one distinct value for that property
   - B) Every node must have at least 5 values
   - C) The property is symmetric
   - D) It is a Python function

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** Core OWL 2 `ObjectProperty` (`:authored`, `:authoredBy` inverse, `:coauthoredWith` symmetric) and `FunctionalProperty` (`:hasDOI`) axioms.

---

## Summary
1. Split properties cleanly into **`owl:ObjectProperty`** (entity→entity) and **`owl:DatatypeProperty`** (entity→literal).
2. Use `Symmetric`, `Transitive`, `Functional`, and `inverseOf` to express real domain laws.

---

## Glossary
- **`owl:ObjectProperty` / `owl:DatatypeProperty`:** OWL 2 property types linking Individuals to Individuals vs. Individuals to Literals.
- **`owl:SymmetricProperty` / `owl:TransitiveProperty` / `owl:FunctionalProperty`:** Algebraic OWL 2 axioms expressing bidirectional symmetry, multi-hop transitivity, and single-value uniqueness.

---

## Next Lesson
In [Lesson 6.3: OWL 2 Restrictions, Defined Classes, and Logical Axioms](../03-owl2-restrictions-and-defined-classes/README.md), you will build smart **defined classes** (`owl:equivalentClass`) that classify individuals automatically!

---

## Further Reading
- [OWL 2 Web Ontology Language Primer](https://www.w3.org/TR/owl2-primer/) — W3C Recommendation
- [Protégé Official Site](https://protege.stanford.edu/) — Visual OWL 2 ontology editor
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — Python OWL/RDF graph serialization

---

## BIBLE UPDATE
- **Lesson:** `6.2 — OWL 2 Core` — Covered `ObjectProperty`, `DatatypeProperty`, `Symmetric`, `Transitive`, `Functional`, and `inverseOf`.
- **New Glossary Entries:** `owl:ObjectProperty / DatatypeProperty`, `owl:SymmetricProperty / TransitiveProperty / FunctionalProperty`.
- **Project Schema & State:** Core OWL 2 property axioms drafted.
- **Technical Decisions:** Keep `FunctionalProperty` only on strictly single-valued attributes like `:hasDOI`.
- **Verification Items:** None.
