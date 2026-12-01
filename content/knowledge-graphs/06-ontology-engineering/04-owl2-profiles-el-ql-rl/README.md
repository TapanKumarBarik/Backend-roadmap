# 6.4 · OWL 2 Profiles (`EL`, `QL`, `RL`) and Expressivity vs. Scalability

*(Track Note: **Mostly academic or niche** outside large-scale healthcare/enterprise semantic platforms—important for architectural literacy.)*

Full **OWL 2 DL** is wonderfully expressive, **but** worst-case reasoning complexity is **N2EXPTIME-complete**! On 100 classes it finishes in milliseconds; on 500,000 biomedical classes or 100 million triples, full OWL 2 DL reasoners can choke. W3C defined three **OWL 2 Profiles**—restricted subsets that run in **polynomial time**: **`EL`**, **`QL`**, and **`RL`**.

### Real-World Analogy: Why Do Reasoning Engines Slow Down? (The Branching Tree)
Why is full OWL 2 DL so expensive? Because of **disjunction (`OR` / `owl:unionOf`)** and **negation (`NOT`)**!
Imagine a detective trying to prove a suspect guilty when a witness says *"The thief wore a red hat **OR** a blue coat **OR** drove a green car."* The tableaux reasoner has to **fork the universe into 3 parallel timelines** and test every single one for contradictions. With 1,000 `OR` rules, that's $2^{1000}$ timelines!

Each **OWL 2 Profile** bans the exact features that cause exponential branching, tailored to a different real-world workload:
- **`EL` (Existential Logic):** Keeps `someValuesFrom` ($\exists$) and intersections ($\sqcap$), bans `OR` and `allValuesFrom` ($\forall$). Result: classifies **350,000+ SNOMED CT medical classes in seconds**.
- **`QL` (Query Language):** Restricts axioms so any SPARQL query can be **rewritten into a flat SQL `JOIN`** over an existing Postgres/Oracle database without moving the data!
- **`RL` (Rule Language):** Restricts axioms to **`IF -> THEN` Horn rules** so triple stores and Python pipelines can materialize inferences in linear/polynomial passes.

---

## Learning Objectives

- Compare OWL 2 DL with `EL`, `QL`, and `RL` profiles.
- Select the right profile for large-scale taxonomy vs. rule-based enterprise KGs.

---

## Prerequisites

- [Lesson 6.3: OWL 2 Restrictions & Defined Classes](../03-owl2-restrictions-and-defined-classes/README.md).

---

## The Three OWL 2 Profiles Compared

| Profile | Optimized For | Disallowed / Restricted Features | Real-World Sweet Spot |
| :--- | :--- | :--- | :--- |
| **OWL 2 EL** | Huge **TBox** taxonomies (100k+ classes) | No `allValuesFrom`, no negation/disjunction | **SNOMED CT** & biomedical ontologies (ELK reasoner) |
| **OWL 2 QL** | Huge **ABox** stored in SQL databases | No `TransitiveProperty`, no `someValuesFrom` on RHS | Virtual Knowledge Graphs (OBDA / Ontop rewriting SPARQL → SQL) |
| **OWL 2 RL** | Scalable **rule-based** ABox reasoning | Restricts existential quantifiers on RHS | Triple stores & Python/Datalog materialization engines |

---

## Visual Diagram: Expressivity vs. Scale Trade-Off

```mermaid
flowchart LR
  DL["OWL 2 DL<br/>Max Expressivity (Small-Medium KGs)"] --> EL["OWL 2 EL (Massive Taxonomies)"]
  DL --> QL["OWL 2 QL (SQL Query Rewriting)"]
  DL --> RL["OWL 2 RL (Rule Materialization)"]
```

> [!TIP]
> **Choosing a Profile in Practice:** If your graph lives in a triple store (Fuseki, GraphDB) or Python pipeline and you want fast rule materialization (`inverseOf`, `SymmetricProperty`, `subClassOf`), target **OWL 2 RL**.

---

## Hands-On Walkthrough: OWL 2 RL Rule Materialization in Python (`rdflib 7.6.0`)

Because **OWL 2 RL** boils down to `IF -> THEN` forward-chaining rules, you can materialize core RL inferences directly in Python without a heavy tableaux reasoner:

```python
from rdflib import Graph, Namespace
from rdflib.namespace import OWL, RDF, RDFS

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

g = Graph()
g.add((ONTO.JournalArticle, RDFS.subClassOf, ONTO.Work))
g.add((ONTO.authoredBy, OWL.inverseOf, ONTO.authored))
g.add((ONTO.coauthoredWith, RDF.type, OWL.SymmetricProperty))

g.add((OA.w1, RDF.type, ONTO.JournalArticle))
g.add((OA.ada, ONTO.authored, OA.w1))
g.add((OA.ada, ONTO.coauthoredWith, OA.charles))

# Lightweight OWL 2 RL forward-chaining loop
changed = True
while changed:
    new_triples = set()
    for s, _, cls in g.triples((None, RDF.type, None)):
        for sup in g.objects(cls, RDFS.subClassOf):
            if (s, RDF.type, sup) not in g:
                new_triples.add((s, RDF.type, sup))
    for p_inv, _, p in g.triples((None, OWL.inverseOf, None)):
        for s, _, o in g.triples((None, p, None)):
            if (o, p_inv, s) not in g:
                new_triples.add((o, p_inv, s))
    for sym_p in g.subjects(RDF.type, OWL.SymmetricProperty):
        for s, _, o in g.triples((None, sym_p, None)):
            if (o, sym_p, s) not in g:
                new_triples.add((o, sym_p, s))
    for t in new_triples:
        g.add(t)
    changed = bool(new_triples)

print("Inferred Work?", (OA.w1, RDF.type, ONTO.Work) in g)
print("Inferred authoredBy?", (OA.w1, ONTO.authoredBy, OA.ada) in g)
print("Inferred symmetric coauthor?", (OA.charles, ONTO.coauthoredWith, OA.ada) in g)
```

---

## Practice Exercises

### Easy: Pick the Profile
Which OWL 2 profile powers a 350,000-class clinical terminology like SNOMED CT?

<details>
<summary>Show Solution</summary>

**OWL 2 EL** (polynomial-time TBox classification via ELK).

</details>

### Medium: Why Does `QL` Ban Transitivity?
Explain why **OWL 2 QL** disallows `owl:TransitiveProperty`.

<details>
<summary>Show Solution</summary>

OWL 2 QL rewrites queries into flat first-order SQL `JOIN`s—arbitrary-depth transitivity requires recursion beyond standard `QL` query rewriting.

</details>

### Challenging: OpenAlex Profile Fit
Which profile fits OpenAlex best if we materialize inferences in Fuseki/Python?

<details>
<summary>Show Solution</summary>

**OWL 2 RL**—it runs cleanly as forward-chaining `IF -> THEN` rules inside triple stores and Python engines.

</details>

---

## Quiz

1. Why did W3C define `EL`, `QL`, and `RL` profiles?
   - A) To trade some logical expressivity for fast, predictable polynomial-time reasoning at scale
   - B) To replace Turtle
   - C) To disable IRIs
   - D) For CSS styling
2. Which profile is designed for **rule-based engines** and triple-store materialization?
   - A) OWL 2 RL
   - B) OWL 2 EL
   - C) OWL 2 QL
   - D) JSON-LD

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A**

</details>

---

## Guided Project Update
- **Added:** Profile selection note targeting **OWL 2 RL** compatibility for scalable OpenAlex rule materialization.

---

## Summary
1. **OWL 2 DL** = full expressivity; **EL / QL / RL** = polynomial-time scale.
2. **EL** = huge taxonomies; **QL** = SQL rewriting; **RL** = rule engines & triple stores.

---

## Glossary
- **OWL 2 Profiles (`EL`, `QL`, `RL`):** Standardized syntactic subsets of OWL 2 trading expressive features for tractable polynomial-time reasoning.

---

## Next Lesson
In [Lesson 6.5: Ontology Engineering in Protégé: Methodologies and Competency Questions](../05-ontology-engineering-in-protege/README.md), you will build our full `ontologies/openalex-ontology.ttl` in Protégé `5.6.9`.

---

## Further Reading
- [OWL 2 Profiles](https://www.w3.org/TR/owl2-profiles/) — W3C Recommendation
- [OWL 2 Web Ontology Language Primer](https://www.w3.org/TR/owl2-primer/) — W3C Recommendation
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — Python RDF graph & rule materialization API
