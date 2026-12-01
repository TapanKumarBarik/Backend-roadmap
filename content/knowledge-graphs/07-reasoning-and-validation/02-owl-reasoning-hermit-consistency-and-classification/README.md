# Lesson 7.2: OWL Reasoning in Practice (HermiT, Consistency & Classification)

> **Time:** ~40 minutes | **Level:** Intermediate | **Prerequisites:** Lessons 6.1–6.5, 7.1

You have written `ontologies/openalex-ontology.ttl` with subclasses, disjointness, property inverses, and defined classes. How do you *prove* your ontology has no hidden contradictions—and how do you extract all the new triples it entails?

You run an **OWL 2 Reasoner** such as **HermiT** (built into Protégé `5.6.9`) or a rule engine in Python.

In this lesson, you will learn the three core jobs of a reasoner—**Consistency Checking**, **Class Satisfiability**, and **Realization/Classification**—and how to debug an **unsatisfiable class** (when a class turns red in Protégé!).

---

## Learning Objectives

- Distinguish the three reasoning tasks: **Consistency Checking**, **Classification**, and **Realization**.
- Explain how a hypertableau reasoner (HermiT) detects unsatisfiable classes (`owl:Nothing`) by contradiction.
- Debug red unsatisfiable classes in Protégé `5.6.9` using minimal justifications.
- Materialize OWL 2 RL inferences and guard disjointness in Python (`rdflib 7.6.0`).

---

## 1. Why the Old Way Failed vs. Why the New Way Wins

### The Production Failure Story: The Dormant Time-Bomb Class
An engineering team added a new class `:GrantReport` to their ontology as a subclass of both `:Work` and `:Grant`, forgetting that `:Work owl:disjointWith :Grant` had been declared six months earlier. Because they never ran **HermiT** on their TBox in CI, `:GrantReport` sat silently as an **unsatisfiable class** (`owl:Nothing`) for three months.

The moment an ETL pipeline ingested the very first `:GrantReport` instance, the **entire Knowledge Graph became logically inconsistent**: reasoner-backed SPARQL endpoints threw exceptions (`InconsistentOntologyException`), and downstream inference jobs halted until an emergency hotfix removed the conflicting `rdfs:subClassOf` triple.

### Old Way (Manual Schema Inspection) vs. New Way (Automated Reasoner + Materialization)

| Dimension | **Old Way (Manual Review / Query-Time DL)** | **New Way (CI TBox Check + ETL Materialization)** |
| :--- | :--- | :--- |
| **Contradiction Detection** | Discovered months later when production data crashes | Caught immediately in **Protégé / CI** as a red `owl:Nothing` class |
| **Query-Time Performance** | Running HermiT on every SPARQL query (>5s latency) | **Materialized** during ETL; SPARQL `SELECT` stays <10ms |
| **Debugging Root Cause** | Reading 2,000 lines of Turtle by hand | Reasoner **Justification** pinpoints the exact 2–3 clashing axioms |
| **Defined Classes (`:FundedWork`)** | Hardcoded `if/else` tags in Python ETL | Automatically realized via OWL axioms / RL rules |

---

## 2. Real-World Analogy & First-Principles Mental Model

### How HermiT Actually Thinks: Proof by Contradiction (The Stress-Test Engineer)
Think of **HermiT** as a structural engineer testing bridges before any cars drive over them. Even if zero cars are on the bridge today (empty ABox), the engineer calculates whether the design *could ever* hold a single car without collapsing.

Under the hood, **HermiT** is a **hypertableau reasoner**. To test if a class $C$ is satisfiable, it performs a **proof by contradiction**:
1. Assume: *"Suppose at least one hypothetical individual $x$ belongs to $C$."*
2. Expand every axiom on $C$ (e.g., $C \sqsubseteq \text{Work}$ and $C \sqsubseteq \text{Agent}$).
3. If every possible branch hits a **clash** ($\text{Work} \cap \text{Agent} = \emptyset$), then *no* such $x$ can ever exist $\implies$ **$C$ is unsatisfiable (`owl:Nothing`)**!

### The Three Jobs of an OWL Reasoner

```mermaid
flowchart LR
    ONT["TBox + ABox (openalex-ontology.ttl)"] --> R["OWL Reasoner (HermiT)"]
    R --> C1["1. Consistency Check (Are any axioms violated?)"]
    R --> C2["2. Classification (Which classes are unsatisfiable / subclasses?)"]
    R --> C3["3. Realization (Which individuals belong to :FundedWork?)"]
```

1. **Consistency Checking:** Ensures the ABox (individuals) does not violate any TBox (schema) axioms—for example, an individual typed as both `:Work` and `:Agent` when those classes are `owl:disjointWith`.
2. **Classification (TBox):** Computes the complete inferred class hierarchy and flags **unsatisfiable classes** (classes equivalent to `owl:Nothing`).
3. **Realization (ABox):** Assigns individuals to their most specific inferred classes (e.g., classifying `oa:paper_1` as `:FundedWork`).

---

## 3. Debugging an Unsatisfiable Class (The #1 Reasoner Skill)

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

## 4. Step-by-Step Runnable Walkthrough: Materializing Inferences (`rdflib 7.6.0`)

In production pipelines, running a full Java tableaux reasoner (HermiT) on every user query is too slow. Instead, teams **materialize** (pre-compute) inferred triples and run disjointness guards during ETL or CI:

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

# Step 1: Check disjointness violations (Consistency guard)
for c1, _, c2 in g.triples((None, OWL.disjointWith, None)):
    clash = set(g.subjects(RDF.type, c1)) & set(g.subjects(RDF.type, c2))
    assert not clash, f"Inconsistency! {clash} typed as both {c1} and {c2}"

# Step 2: Materialize inverseOf and SymmetricProperty
for inv_p, _, p in list(g.triples((None, OWL.inverseOf, None))):
    for s, _, o in list(g.triples((None, p, None))):
        g.add((o, inv_p, s))
        g.add((s, p, o))

for sym_p in list(g.subjects(RDF.type, OWL.SymmetricProperty)):
    for s, _, o in list(g.triples((None, sym_p, None))):
        g.add((o, sym_p, s))

# Step 3: Realization rule for defined class :FundedWork
for w in list(g.subjects(RDF.type, ONTO.Work)):
    if any((gr, RDF.type, ONTO.Grant) in g for gr in g.objects(w, ONTO.fundedBy)):
        g.add((w, RDF.type, ONTO.FundedWork))

print("Inferred authoredBy:", (OA.w1, ONTO.authoredBy, OA.alice) in g)
print("Inferred coauthor:", (OA.bob, ONTO.coauthoredWith, OA.alice) in g)
print("Inferred FundedWork:", (OA.w1, RDF.type, ONTO.FundedWork) in g)
```

**Expected Output:**
```text
Inferred authoredBy: True
Inferred coauthor: True
Inferred FundedWork: True
```

> [!NOTE]
> **`pyshacl` Built-in Inference:** In Lesson 7.4, you'll see that `pyshacl.validate(..., inference="rdfs" | "owlrl")` can automatically run RDFS or OWL 2 RL closure *before* checking your SHACL constraints!

---

## 5. Quick Self-Check Quiz

1. What does it mean when a class turns **red** and moves under `owl:Nothing` in Protégé?
   - A) It has too many instances
   - B) It is **unsatisfiable**—its axioms contradict each other so zero individuals can belong to it
   - C) It is missing an `rdfs:label`
2. Which reasoning task assigns `oa:w1` to the defined class `:FundedWork`?
   - A) Realization
   - B) Syntax parsing
   - C) Blocking
3. Why do production teams **materialize** inferences during ETL instead of running HermiT on every SPARQL query?
   - A) Tableaux reasoning at query time adds seconds of latency; materialization keeps SPARQL `SELECT` sub-10ms
   - B) HermiT cannot read Turtle
   - C) Materialization deletes all blank nodes

<details>
<summary>Show Answer Key</summary>

1. **B** · 2. **A** · 3. **A**

</details>

---

## 6. Production Anti-Patterns

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Ignoring red classes in Protégé** | Empty ontology loads fine, then crashes when the first instance arrives | Fix all `owl:Nothing` classes using HermiT's `?` justification before merging |
| **Running HermiT at query time** | User-facing SPARQL queries take seconds instead of milliseconds | Materialize inferred triples at ETL time; query materialized graph |
| **Never declaring `owl:disjointWith`** | Reasoner never catches absurd dual-typing (`oa:w1 a :Work, :Person`) | Declare `owl:disjointWith` across top-level classes (`:Agent`, `:Work`, `:Grant`) |
| **Materializing into the raw source graph** | Impossible to tell asserted facts from inferred facts on rollback | Store inferred triples in a dedicated Named Graph (`oa:graph/inferred`) |

---

## 6. Practice Exercises

### Easy: Spot the Unsatisfiable Class
Given `:Thesis rdfs:subClassOf :Work`, `:Thesis rdfs:subClassOf :Person`, and `:Work owl:disjointWith :Person`, what does HermiT conclude about `:Thesis`?

<details>
<summary>Show Solution</summary>

`:Thesis` is **unsatisfiable** (equivalent to `owl:Nothing`), because no individual can be both a `:Work` and a `:Person`.

</details>

### Medium: Trigger an Inconsistency
What happens when you add `oa:t1 a :Thesis .` to the ontology in Exercise 1?

<details>
<summary>Show Solution</summary>

The **entire ontology becomes inconsistent**, because an unsatisfiable class now has an instance (`oa:t1`), creating a logical contradiction.

</details>

### Hard: Consistency Check in Python
Add `oa:w1 a :Agent .` to the Python snippet in Section 4. What happens when the script runs, and how would you extend the guard to catch *inherited* disjointness (e.g., `oa:w1 a :JournalArticle` where `JournalArticle subClassOf Work`)?

<details>
<summary>Show Solution</summary>

Adding `oa:w1 a :Agent .` causes `assert not clash` to raise an `AssertionError` reporting `oa:w1` is typed as both `:Agent` and `:Work`. To catch inherited disjointness, run `rdfs:subClassOf` closure *before* checking `OWL.disjointWith` pairs so `oa:w1` first receives `rdf:type :Work`.

</details>

### Architecture (2-Minute Interview Answer): Reasoning at Production Scale
*"When should you run a tableaux reasoner like HermiT vs. rule materialization in a Knowledge Graph platform?"*

<details>
<summary>Show Solution</summary>

**2-Minute Answer:** We split reasoning into **design-time (TBox)** and **ETL-time (ABox)**. During ontology authoring and CI/CD Pull Requests, we run a tableaux reasoner like **HermiT** on the TBox alone to prove there are zero unsatisfiable classes (`owl:Nothing`) and verify our inferred class hierarchy. During production data ingestion (millions of triples), running full OWL 2 DL tableaux on every query is too slow, so we target **OWL 2 RL** and **materialize** inferred triples during ETL into a dedicated Named Graph—keeping live SPARQL queries sub-10ms.

</details>

---

## Summary
- An OWL reasoner performs **Consistency Checking**, **Classification** (spotting unsatisfiable classes), and **Realization** (assigning individuals to defined classes).
- Use **Protégé + HermiT** during ontology authoring to debug red (`owl:Nothing`) classes via justifications.
- **Materialize** inferences in ETL/Python so production queries stay fast.

---

## Glossary
- **Unsatisfiable Class:** A class whose axioms contradict each other, forcing it to be equivalent to `owl:Nothing` (empty set).
- **Materialization:** Pre-computing and storing inferred triples in the graph during ingestion/build rather than at query time.
- **Realization:** The reasoning task of determining the most specific classes each individual belongs to.

---

## Next Lesson
In [Lesson 7.3: SHACL Fundamentals (Shapes, Targets & Constraints)](../03-shacl-fundamentals-shapes-and-constraints/README.md), we switch from Open-World reasoning to **Closed-World validation** with W3C SHACL.

---

## Further Reading
- [Protégé Official Site](https://protege.stanford.edu/)
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
