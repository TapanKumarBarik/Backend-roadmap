# Lesson 7.2: OWL Reasoning in Practice (HermiT, Consistency & Classification)

> **Time:** ~40 minutes | **Level:** Intermediate | **Prerequisites:** Lessons 6.1–6.5, 7.1

You have written `ontologies/openalex-ontology.ttl` with subclasses, disjointness, property inverses, and defined classes. How do you *prove* your ontology has no hidden contradictions—and how do you extract all the new triples it entails?

You run an **OWL 2 Reasoner** such as **HermiT** (built into Protégé `5.6.9`) or a rule engine in Python.

In this lesson, you will learn the three core jobs of a reasoner—**Consistency Checking**, **Class Satisfiability**, and **Realization/Classification**—and how to debug an **unsatisfiable class** (when a class turns red in Protégé!).

---

## 1. The Three Jobs of an OWL Reasoner

```mermaid
flowchart LR
    ONT["TBox + ABox (openalex-ontology.ttl)"] --> R["OWL Reasoner (HermiT)"]
    R --> C1["1. Consistency Check (Are any axioms violated?)"]
    R --> C2["2. Classification (Which classes are unsatisfiable / subclasses?)"]
    R --> C3["3. Realization (Which individuals belong to :FundedWork?)"]
```

1. **Consistency Checking:** Ensures the ABox (individuals) does not violate any TBox (schema) axioms—for example, an individual typed as both `:Work` and `:Agent` when those classes are `owl:disjointWith`.
2. **Classification (TBox):** Computes the complete inferred class hierarchy and flags **unsatisfiable classes** (classes equivalent to `owl:Nothing`, meaning *zero* individuals could ever belong to them!).
3. **Realization (ABox):** Assigns individuals to their most specific inferred classes (e.g., classifying `oa:paper_1` as `:FundedWork`).

### How HermiT Actually Thinks: Proof by Contradiction (Tableaux)
Under the hood, **HermiT** is a **hypertableau reasoner**. To test if a class $C$ is satisfiable, it doesn't scan every individual—it acts like a mathematician doing a **proof by contradiction**:
1. Assume *"Suppose at least one hypothetical individual $x$ belongs to $C$."*
2. Expand every axiom on $C$ (e.g., $C \sqsubseteq \text{Work}$ and $C \sqsubseteq \text{Agent}$).
3. If every possible branch hits a **clash** ($\text{Work} \cap \text{Agent} = \emptyset$), then *no* such $x$ can ever exist $\implies$ **$C$ is unsatisfiable (`owl:Nothing`)**!

---

## 2. Debugging an Unsatisfiable Class (The #1 Reasoner Skill)

Imagine someone creates `:PersonPaper` as a subclass of both `:Agent` and `:Work`, while `:Agent owl:disjointWith :Work`.

When you click **Reasoner -> Start reasoner** in Protégé `5.6.9`:
- `:PersonPaper` turns **red** and moves under **`owl:Nothing`**.
- **Explanation button (`?` icon next to the red class):** Protégé prints the minimal **justification**—the exact 2 or 3 axioms causing the clash:
  1. `:PersonPaper rdfs:subClassOf :Agent`
  2. `:PersonPaper rdfs:subClassOf :Work`
  3. `:Agent owl:disjointWith :Work`

> [!TIP]
> **Always Check Satisfiability Before Loading Data:** An unsatisfiable class won't break an empty ontology until an individual is typed with it—at which point the *entire* ontology becomes **inconsistent**! Run HermiT on your TBox alone first.

---

## 3. Materializing Inferences in Python (`rdflib 7.6.0`)

In production pipelines, running a full Java tableaux reasoner (HermiT) on every user query is too slow. Instead, teams **materialize** (pre-compute) inferred triples during ETL or CI:

```python
from rdflib import Graph, Namespace
from rdflib.namespace import OWL, RDF, RDFS

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

ttl = """
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix oa:   <https://kg.example.org/openalex/> .
@prefix owl:  <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

:Agent a owl:Class .
:Work  a owl:Class .
:Grant a owl:Class .
:Agent owl:disjointWith :Work .

:authored a owl:ObjectProperty .
:authoredBy a owl:ObjectProperty ; owl:inverseOf :authored .
:coauthoredWith a owl:ObjectProperty, owl:SymmetricProperty .
:fundedBy a owl:ObjectProperty .

:FundedWork a owl:Class .

oa:alice a :Agent ; :authored oa:w1 ; :coauthoredWith oa:bob .
oa:w1 a :Work ; :fundedBy oa:g1 .
oa:g1 a :Grant .
"""

g = Graph().parse(data=ttl, format="turtle")

# 1. Check disjointness violations (Consistency guard)
for c1, _, c2 in g.triples((None, OWL.disjointWith, None)):
    clash = set(g.subjects(RDF.type, c1)) & set(g.subjects(RDF.type, c2))
    assert not clash, f"Inconsistency! {clash} typed as both {c1} and {c2}"

# 2. Materialize inverseOf, SymmetricProperty, and :FundedWork
for inv_p, _, p in list(g.triples((None, OWL.inverseOf, None))):
    for s, _, o in list(g.triples((None, p, None))):
        g.add((o, inv_p, s))

for sym_p in list(g.subjects(RDF.type, OWL.SymmetricProperty)):
    for s, _, o in list(g.triples((None, sym_p, None))):
        g.add((o, sym_p, s))

for w in list(g.subjects(RDF.type, ONTO.Work)):
    if any((gr, RDF.type, ONTO.Grant) in g for gr in g.objects(w, ONTO.fundedBy)):
        g.add((w, RDF.type, ONTO.FundedWork))

print("Inferred authoredBy:", (OA.w1, ONTO.authoredBy, OA.alice) in g)
print("Inferred coauthor:", (OA.bob, ONTO.coauthoredWith, OA.alice) in g)
print("Inferred FundedWork:", (OA.w1, RDF.type, ONTO.FundedWork) in g)
```

> [!NOTE]
> **`pyshacl` Built-in Inference:** In Lesson 7.4, you'll see that `pyshacl.validate(..., inference="rdfs" | "owlrl")` can automatically run RDFS or OWL 2 RL closure *before* checking your SHACL constraints!

---

## 4. Common Mistakes & How to Avoid Them

1. **Ignoring red classes in Protégé:** Never ship an ontology with an unsatisfiable class. Even if your current data doesn't use it, future data will crash consistency.
2. **Running full OWL DL reasoning at query time:** Materialize inferences at ingest/build time (or use OWL 2 RL rules in Fuseki/Python) so SPARQL `SELECT` queries stay sub-10ms.

---

## 5. Exercises

### Exercise 1: Spot the Unsatisfiable Class
Given `:Thesis rdfs:subClassOf :Work`, `:Thesis rdfs:subClassOf :Person`, and `:Work owl:disjointWith :Person`, what does HermiT conclude about `:Thesis`?

<details>
<summary>Show Solution</summary>

`:Thesis` is **unsatisfiable** (equivalent to `owl:Nothing`), because no individual can be both a `:Work` and a `:Person`.

</details>

### Exercise 2: Trigger an Inconsistency
What happens when you add `oa:t1 a :Thesis .` to the ontology in Exercise 1?

<details>
<summary>Show Solution</summary>

The **entire ontology becomes inconsistent**, because an unsatisfiable class now has an instance (`oa:t1`), creating a logical contradiction.

</details>

### Exercise 3: Consistency Check in Python
Add a triple `oa:w1 a :Agent .` to the Python snippet in Section 3. What happens when the script runs?

<details>
<summary>Show Solution</summary>

The `assert not clash` statement raises an `AssertionError` reporting `oa:w1` is typed as both `:Agent` and `:Work`, catching the disjointness violation immediately.

</details>

---

## Summary
- An OWL reasoner performs **Consistency Checking**, **Classification** (spotting unsatisfiable classes), and **Realization** (assigning individuals to defined classes).
- Use **Protégé + HermiT** during ontology authoring to debug red (`owl:Nothing`) classes via justifications.
- **Materialize** inferences in ETL/Python so production queries stay fast.

## Glossary
- **Unsatisfiable Class:** A class whose axioms contradict each other, forcing it to be equivalent to `owl:Nothing` (empty set).
- **Materialization:** Pre-computing and storing inferred triples in the graph during ingestion/build rather than at query time.
- **Realization:** The reasoning task of determining the most specific classes each individual belongs to.

## Next Lesson
In [Lesson 7.3: SHACL Fundamentals (Shapes, Targets & Constraints)](../03-shacl-fundamentals-shapes-and-constraints/README.md), we switch from Open-World reasoning to **Closed-World validation** with W3C SHACL.

## Further Reading
- [Protégé Official Site](https://protege.stanford.edu/)
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
