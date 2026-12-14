# Lesson 7.2: OWL Reasoning in Practice (HermiT, Consistency & Classification)

<!-- hero: hld -->
**Track 07: Reasoning and Validation · Lesson 2 of 7** · Prerequisites: [Lessons 6.1–6.5](../../06-ontology-engineering/05-ontology-engineering-in-protege/README.md), [Lesson 7.1](../01-open-world-vs-closed-world-assumption/README.md) · ~40 minutes · Intermediate

> [!sixty]
> 1. **OWL reasoners perform three jobs:** **Consistency Checking** (ABox vs. TBox clashes), **Classification** (computing the inferred class hierarchy and finding unsatisfiable classes), and **Realization** (assigning individuals to defined classes like `:FundedWork`).
> 2. **Red classes (`owl:Nothing`) are dormant time bombs.** An unsatisfiable class won't break an empty ontology, but the first instance typed with it makes the *entire* graph inconsistent.
> 3. **HermiT proves unsatisfiability by contradiction.** As a hypertableau reasoner, it assumes a hypothetical individual $x \in C$; if every branch hits a clash (e.g., $\text{Work} \cap \text{Agent} = \emptyset$), $C \equiv \bot$ (`owl:Nothing`).
> 4. **Use Protégé's `?` Justification button to debug red classes.** It pinpoints the exact 2–3 conflicting axioms (e.g., two `rdfs:subClassOf` triples + `owl:disjointWith`).
> 5. **Materialize inferences during ETL, not at query time.** Run HermiT on the TBox in CI, then materialize OWL 2 RL rules (`inverseOf`, `SymmetricProperty`, `:FundedWork`) into a dedicated Named Graph during ETL so SPARQL stays sub-10ms.

## Roadmap

Writing an ontology without running a reasoner leaves hidden contradictions and unmaterialized inferences. You need both design-time verification in Protégé/CI and fast ETL-time materialization in Python.

After this lesson you will be able to:
- Distinguish the three reasoning tasks: **Consistency Checking**, **Classification**, and **Realization**.
- Explain how a hypertableau reasoner (HermiT) detects unsatisfiable classes (`owl:Nothing`) by contradiction.
- Debug red unsatisfiable classes in Protégé `5.6.9` using minimal justifications.
- Materialize OWL 2 RL inferences and guard disjointness in Python (`rdflib 7.6.0`).

> [!key]
> Split OWL reasoning into design-time **TBox verification** (HermiT catching `owl:Nothing` unsatisfiable classes in Protégé/CI) and ETL-time **ABox materialization** (Python/OWL 2 RL writing inferred triples into a dedicated Named Graph for sub-10ms SPARQL queries).

---

You have written `ontologies/openalex-ontology.ttl` with subclasses, disjointness, property inverses, and defined classes. How do you *prove* your ontology has no hidden contradictions—and how do you extract all the new triples it entails?

You run an **OWL 2 Reasoner** such as **HermiT** (built into Protégé `5.6.9`) or a rule engine in Python.

In this lesson, you will learn the three core jobs of a reasoner—**Consistency Checking**, **Class Satisfiability**, and **Realization/Classification**—and how to debug an **unsatisfiable class** (when a class turns red in Protégé!).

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
flowchart TD
    ONT["TBox + ABox<br/>(openalex-ontology.ttl)"] --> R["OWL Reasoner (HermiT)"]
    R --> C1["1. Consistency<br/>(Axioms violated?)"]
    R --> C2["2. Classification<br/>(Unsatisfiable?)"]
    R --> C3["3. Realization<br/>(:FundedWork?)"]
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

> [!model]
> Think of **HermiT** as a **structural bridge stress-tester**: before a single car (ABox individual) drives onto the bridge, it tests whether the blueprint (TBox) could ever hold one hypothetical vehicle without collapsing into `owl:Nothing`.

> [!pitfall]
> **Materializing Inferences Directly into the Raw Source Graph:** Mixing inferred triples into the same Named Graph as raw ingested facts makes rollback and provenance auditing impossible. Always write materialized triples into a dedicated Named Graph (e.g., `oa:graph/inferred`).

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

## 5. Quiz

Test your understanding with these 5 quick questions, or take the full [16-question OWL Reasoning & HermiT Quiz](/practice/quizzes/kg-owl-reasoning-hermit/).

<details>
<summary><strong>1. What does it mean when a class turns red and moves under `owl:Nothing` in Protégé?</strong></summary>

It is **unsatisfiable**—its axioms contradict each other (e.g., subclassing two `owl:disjointWith` classes) so zero individuals can belong to it.
</details>

<details>
<summary><strong>2. Which reasoning task assigns `oa:w1` to the defined class `:FundedWork`?</strong></summary>

**Realization** (assigning ABox individuals to their most specific inferred classes).
</details>

<details>
<summary><strong>3. Why do production teams materialize inferences during ETL instead of running HermiT on every SPARQL query?</strong></summary>

Running a tableaux reasoner at query time adds seconds of latency; materializing inferences during ETL keeps live SPARQL `SELECT` queries sub-10ms.
</details>

<details>
<summary><strong>4. What happens if you add an instance `oa:t1 a :Thesis .` to an ontology where `:Thesis` is unsatisfiable?</strong></summary>

The **entire ontology becomes inconsistent**, because an empty (`owl:Nothing`) class now has a member.
</details>

<details>
<summary><strong>5. How does the Python disjointness guard catch inherited disjointness (e.g., `oa:w1 a :JournalArticle` and `oa:w1 a :Agent`)?</strong></summary>

By running `rdfs:subClassOf` closure first so `oa:w1` receives `rdf:type :Work` before checking `OWL.disjointWith` pairs.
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

## Interview questions

> [!interview]
> **What is the difference between an unsatisfiable class and an inconsistent ontology?**  
> An **unsatisfiable class** (`owl:Nothing`) is a TBox defect where a class's axioms contradict each other so it can have zero instances; the ontology itself remains consistent as long as that class has no individuals. An **inconsistent ontology** occurs when an ABox individual violates TBox axioms (for example, instantiating an unsatisfiable class or two disjoint classes), rendering the entire graph logically contradictory.

> [!interview]
> **How do you debug a red class in Protégé?**  
> Run **Reasoner -> HermiT -> Start reasoner**, locate the red class under `owl:Nothing`, and click the **`?` (Explanation)** button. HermiT computes a minimal **justification**—the exact 2–3 conflicting axioms (such as two `rdfs:subClassOf` parents plus an `owl:disjointWith` axiom) causing the contradiction.

> [!interview]
> **When should you run HermiT vs. ETL rule materialization?**  
> Run **HermiT** at design-time and in CI/CD PR checks on the TBox to prove zero unsatisfiable classes and verify defined-class hierarchies. In production, target **OWL 2 RL** and **materialize** inferred triples during ETL into a dedicated Named Graph (`oa:graph/inferred`) so user-facing SPARQL queries stay under 10 ms.

---

## One-Page Master Cheat Sheet

> [!cheatsheet] OWL Reasoning & HermiT — Master Cheat Sheet
> ### 1. Three Core Reasoner Tasks
> - **Consistency Checking:** Do ABox individuals violate TBox axioms (`owl:disjointWith`)?
> - **Classification (TBox):** Compute inferred `rdfs:subClassOf` hierarchy and flag `owl:Nothing` classes.
> - **Realization (ABox):** Assign individuals to most specific defined classes (e.g., `:FundedWork`).
>
> ### 2. Debugging & Production Pattern
> - **Protégé `?` Justification:** Isolates the minimal 2–3 clashing axioms for any red class.
> - **CI vs. ETL:** HermiT on TBox in CI; Python/OWL 2 RL materialization into `oa:graph/inferred` during ETL.
>
> ### 3. Reasoning Checklist
> - [ ] TBox passes HermiT with zero red (`owl:Nothing`) classes before loading ABox data
> - [ ] Top-level classes declare `owl:disjointWith` / `owl:AllDisjointClasses`
> - [ ] Inferred triples materialized into a separate Named Graph (`oa:graph/inferred`)

---

---

## Practice Labs & Active Recall

### Guided Lab 1: Prove Unsatisfiability by Contradiction
> [!exercise]
> **Goal:** Trace why `:ConferencePaper` becomes `owl:Nothing` (red in Protégé) under HermiT, and write the minimal fix.
>
> **Input (Turtle):**
> ```turtle
> @prefix :    <https://kg.example.org/openalex/ontology#> .
> @prefix owl: <http://www.w3.org/2002/07/owl#> .
> @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
>
> [] a owl:AllDisjointClasses ; owl:members ( :Work :Event :Agent ) .
> :ConferencePaper rdfs:subClassOf :Work, :Event .
> ```
>
> **Expected Output:**
> - `:ConferencePaper` is unsatisfiable (`owl:Nothing`) with a 3-axiom justification.
> - Adding `oa:cp1 a :ConferencePaper .` makes the entire graph inconsistent.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> **HermiT's Proof:** Suppose $x \in \text{ConferencePaper}$. Then $x \in \text{Work}$ and $x \in \text{Event}$. Since $\text{Work} \cap \text{Event} = \emptyset$ (`owl:AllDisjointClasses`), every branch hits a clash, so $\text{ConferencePaper} \equiv \bot$ (`owl:Nothing`).
>
> **Fix:** A conference paper is a `:Work` presented *at* an `:Event`—remove `rdfs:subClassOf :Event` and link them via an object property `:presentedAt` (domain `:Work`, range `:Event`).
>
> </details>

### Guided Lab 2: Materialize Inferred Triples into a Separate Named Graph
> [!exercise]
> **Goal:** Extend the Python materializer from Section 4 so inferred `:FundedWork` and `:authoredBy` triples are written into a **separate** `inferred_g` (`rdflib.Graph`), leaving `raw_g` untouched.
>
> **Input:** `raw_g` containing `oa:alice :authored oa:w1` and `oa:w1 a :Work ; :fundedBy oa:g1` (`oa:g1 a :Grant`).
>
> **Expected Output:**
> - `raw_g` triple count stays unchanged.
> - `inferred_g` contains `(oa:w1, :authoredBy, oa:alice)` and `(oa:w1, rdf:type, :FundedWork)`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph, Namespace, RDF, OWL
>
> ONTO = Namespace("https://kg.example.org/openalex/ontology#")
> inferred_g = Graph()
>
> for inv_p, _, p in raw_g.triples((None, OWL.inverseOf, None)):
>     for s, _, o in raw_g.triples((None, p, None)):
>         inferred_g.add((o, inv_p, s))
>
> for w in raw_g.subjects(RDF.type, ONTO.Work):
>     if any((gr, RDF.type, ONTO.Grant) in raw_g for gr in raw_g.objects(w, ONTO.fundedBy)):
>         inferred_g.add((w, RDF.type, ONTO.FundedWork))
>
> print(f"Raw: {len(raw_g)} | Inferred: {len(inferred_g)}")
> ```
>
> **Why it works:** Writing inferences to `inferred_g` (mapped to `oa:graph/inferred` in Fuseki) lets you drop and recompute inferences cleanly whenever the TBox changes without corrupting raw provenance.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** The Python disjointness guard from Section 4 passes with 0 errors on the data below, even though `:JournalArticle` is a subclass of `:Work` and `:Work owl:disjointWith :Agent`:
> ```turtle
> :JournalArticle rdfs:subClassOf :Work .
> :Work owl:disjointWith :Agent .
> oa:w1 a :JournalArticle, :Agent .
> ```
> Why did `set(g.subjects(RDF.type, c1)) & set(g.subjects(RDF.type, c2))` miss the contradiction?
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> **Bug:** `oa:w1` is typed as `:JournalArticle`, not directly as `:Work`. Without running `rdfs:subClassOf` closure first, `g.subjects(RDF.type, ONTO.Work)` is empty!
>
> **Fix:** Materialize `rdfs:subClassOf*` transitive types first (or run `owlrl.DeductiveClosure(owlrl.RDFS_Semantics).expand(g)`) before checking `OWL.disjointWith` intersections.
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (50 classes, 1k triples):** HermiT classifies TBox + ABox in ~200 ms.
- **At 10x–100x (500+ classes with cyclic existential restrictions or 100k+ ABox individuals):**
  - **HermiT Tableau Blowup:** Heavy OWL 2 DL constructs (`owl:maxCardinality`, `owl:unionOf`, cyclic `someValuesFrom` chains) cause exponential branching in hypertableau expansion—turning a 200 ms check into **minutes or OOM**.
  - **Query-time reasoning:** Running HermiT on every SPARQL query adds >5 s latency per user request.
- **Trace:** `Complex DL TBox + 100k ABox` -> `Query-time HermiT` -> `Hypertableau branching explosion` -> `>5s latency / OOM`.
- **Fix:** Run HermiT **only on the TBox** in CI/Protégé (fast, deterministic), and materialize **OWL 2 RL** rules into `oa:graph/inferred` during ETL.

```mermaid
flowchart LR
    CI["CI / Protégé: HermiT on TBox Only"] -->|"0 owl:Nothing classes"| ETL["ETL: Materialize OWL 2 RL into oa:graph/inferred"]
    ETL --> SPARQL["Live SPARQL Queries (<10ms)"]
```

### When to Use vs. When NOT to Use

| Scenario | Use HermiT vs. ETL Materialization? | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Verifying TBox has zero `owl:Nothing` classes on PRs | **HermiT (design-time / CI)** | Skipping reasoner checks until production data arrives |
| Computing `:FundedWork` and `:authoredBy` for 1M triples | **ETL Materialization (OWL 2 RL)** | Running HermiT on every live SPARQL `SELECT` |
| Catching missing `:title` or bad DOI regexes | **Neither — use SHACL (Lesson 7.3)** | Expecting HermiT to validate closed-world completeness |
| Storing inferred triples in a triple store | **Dedicated Named Graph (`oa:graph/inferred`)** | Mixing inferred triples into the raw source Named Graph |

### Explain Out Loud in 60s (Active Recall)
1. **What is the difference between an unsatisfiable class and an inconsistent ontology?**
   <details>
   <summary>Model Answer</summary>
   An unsatisfiable class (`owl:Nothing`) is a TBox defect where a class's axioms contradict each other so it can have zero members; the ontology stays consistent until an instance is added to it. An inconsistent ontology occurs when an ABox individual violates TBox axioms, making the entire graph logically contradictory.
   </details>
2. **How does HermiT prove a class is unsatisfiable, and how do you debug it in Protégé?**
   <details>
   <summary>Model Answer</summary>
   HermiT uses hypertableau proof by contradiction: it assumes a hypothetical individual $x \in C$ and expands axioms until every branch hits a clash (like $\text{Work} \cap \text{Agent} = \emptyset$). In Protégé, click the `?` Explanation button next to the red class to view the minimal 2–3 conflicting axioms.
   </details>
3. **Why do production KGs split reasoning into CI-time HermiT and ETL-time materialization?**
   <details>
   <summary>Model Answer</summary>
   HermiT on the small TBox in CI proves there are zero `owl:Nothing` defects in milliseconds, while materializing OWL 2 RL rules into a dedicated Named Graph during ETL keeps live SPARQL queries sub-10 ms.
   </details>

---

## Next Lesson
In [Lesson 7.3: SHACL Fundamentals (Shapes, Targets & Constraints)](../03-shacl-fundamentals-shapes-and-constraints/README.md), we switch from Open-World reasoning to **Closed-World validation** with W3C SHACL.

---

## Further Reading
- [Protégé Official Site](https://protege.stanford.edu/)
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
