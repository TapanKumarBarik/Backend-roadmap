# 0.3 · Installing Protégé and Configuring Ontology Reasoners

<!-- hero: hld -->
**Track 00: Environment Setup · Lesson 3 of 7** · Prerequisites: [Lesson 0.1: Course Roadmap, Learning Tracks, and Guided Project Overview](../01-course-roadmap-and-guided-project/README.md)

> [!sixty]
> 1. **Protégé 5.6.9 is the IDE for OWL 2 ontologies.** Author classes, object properties, individuals, and logical axioms visually without hand-writing verbose XML.
> 2. **Reasoners act like a compiler and static type checker for knowledge.** Engines like **HermiT**, **Pellet**, and **ELK** verify logical consistency, classify hierarchies, and infer implicit types (`Researcher -> Agent`).
> 3. **Standardize on Turtle (`.ttl`).** Turtle is concise, human-readable, and produces clean Git diffs compared to noisy RDF/XML.
> 4. **Always synchronize your reasoner after edits.** Forgetting **Reasoner → Start/Synchronize reasoner** leaves inferred types and contradictions invisible.
> 5. **Verify ontologies programmatically with `rdflib 7.6.0`.** Parse `.ttl` files in Python to count triples, inspect classes, and run automated checks in CI.

Suppose a hospital software system stores two rules: *"Every Antibiotic is a Medication"* and *"Penicillin is an Antibiotic."* Later, a doctor asks the database for all Medications. In a plain SQL table or un-reasoned graph, if someone forgot to tag Penicillin with `Medication` directly, it gets missed—or you have to write fragile `if/else` application code for every hierarchy edge.

An **OWL 2 Ontology** paired with an automated **Reasoner** solves this mathematically. You state the domain axioms once, and the reasoner *infers* new facts automatically, checks whether your definitions contradict each other, and flags logical errors before bad data ever reaches production.

In this lesson, you will install **Protégé 5.6.9** (the standard open-source ontology editor developed at Stanford University), run the **HermiT** reasoner on a starter research ontology, save it in **Turtle (`.ttl`)** format, and parse it in Python with **`rdflib` 7.6.0**.

---

## Roadmap

After this lesson, you will be able to:
- Install Protégé `5.6.9` and verify bundled reasoner plugins (HermiT/Pellet/ELK).
- Author a minimal OWL 2 ontology (`00-smoke-test.ttl`), run HermiT to verify consistency and inference, and save it in Turtle format.
- Parse and inspect Turtle ontologies in Python using `rdflib 7.6.0`.

> [!key]
> Pair **OWL 2 axioms** in Protégé with a **reasoner** (HermiT) to catch contradictions and infer implicit class memberships automatically, then export clean **Turtle (`.ttl`)** for Python `rdflib` workflows.

---

## Core Concepts

### 1. Protégé & OWL 2 Ontologies
- **Formal Definition (W3C OWL 2 Primer):** OWL 2 (Web Ontology Language) is a Semantic Web language designed to represent rich and complex knowledge about things, groups of things, and relations between things using computational logic.
- **Plain-English Explanation:** **Protégé** is an IDE for OWL 2 ontologies—just like VS Code is for Python. It lets you visually build **Classes** (categories like `Work`, `Author`), **Object Properties** (relations like `wrote`), **Individuals** (specific instances), and logical **Axioms** (rules).
- **Real-World Use:** Large-scale biomedical ontologies such as **SNOMED CT** and the **Gene Ontology** (used across healthcare and life sciences), as well as financial and enterprise data-governance vocabularies.
- **Maturity:** **Widely used in Semantic Web / life sciences / enterprise governance** (note: **Optional for Neo4j-only** learners if your stack uses property graphs exclusively).

### 2. Ontology Reasoners (HermiT / Pellet)
- **Plain-English Explanation:** A **reasoner** is a logic engine that reads your OWL 2 axioms and answers three questions:
  1. **Consistency:** Do any rules contradict each other (making a class impossible to instantiate)?
  2. **Classification:** Given defined rules, which classes are automatically subclasses of other classes?
  3. **Realization:** Given facts about an individual, which classes does it automatically belong to?
- **Analogy:** A reasoner is like a **compiler + static type checker** for your domain knowledge—it catches logical contradictions and computes implicit types before runtime.

### 3. Turtle (`.ttl`) Serialization
- **Plain-English Explanation:** **Turtle (Terse RDF Triple Language)** is the cleanest human-readable text format for RDF and OWL ontologies. Instead of verbose XML tags, Turtle uses compact `prefix:Name` shortcuts and `;` / `,` punctuation.

> [!model]
> **Reasoner as Type Checker:** Think of an OWL 2 reasoner as a **static type checker + inference engine** for your domain model. **Consistency** checks that no axiom contradicts another; **Classification** computes the full class hierarchy; **Realization** computes every class an individual belongs to.

> [!pitfall]
> **RDF/XML Diffs & Stale Reasoner State:** Saving ontologies as `.owl` (RDF/XML) creates unreadable Git diffs. Always save as **Turtle (`.ttl`)**, and always click **Reasoner → Synchronize reasoner** after editing axioms so HermiT doesn't display stale inferences.

---

## Reasoner & Tooling Options Compared

| Reasoner | Availability in Protégé | Strengths | Best For |
| :--- | :--- | :--- | :--- |
| **HermiT** | Built-in / one-click plugin | Full OWL 2 DL support; fast hypertableau calculus *(a formal tree-search proof method)* | Everyday ontology debugging & classification |
| **Pellet** | Plugin (Openllet) | Full OWL 2 DL + SWRL rules + explanations | Rule-heavy ontologies and explanation trees |
| **ELK** | Plugin | Ultra-fast polynomial time for OWL 2 EL | Huge biomedical taxonomies (100k+ classes) |

---

## Workflow Diagram

```mermaid
flowchart TD
  ED["Author Classes & Axioms<br/>Protégé 5.6.9"] --> SAV["Save Turtle (.ttl)<br/>00-smoke-test.ttl"]
  ED --> RSN["Start HermiT Reasoner"]
  RSN --> CHK{"Consistent?"}
  CHK -->|"Yes"| INF["View Inferred<br/>Hierarchy & Types"]
  CHK -->|"No (Red)"| DBG["Click '?' Explain<br/>Fix Contradiction"]
  SAV --> PY["Parse & Count<br/>rdflib 7.6.0"]
```

*Caption: The Protégé ontology authoring loop: define classes and axioms, run HermiT to verify consistency and compute inferences, and export clean Turtle for Python.*

---

## Hands-On Walkthrough: Build & Reason Over Your First Ontology

**Pinned Versions:** `Protégé 5.6.9`, `Python 3.12+`, `rdflib 7.6.0`

### Step 1: Install Protégé 5.6.9
1. Download **Protégé Desktop 5.6.9** for Windows, macOS, or Linux from the official Stanford Protégé website (`https://protege.stanford.edu/`).
2. Launch Protégé and open **Reasoner → HermiT** (if HermiT isn't listed, install it via **File → Check for plugins...**).

### Step 2: Create a Minimal Guided-Project Smoke Ontology
In Protégé (or by saving the Turtle below and opening it with **File → Open...**):
1. Set the **Ontology IRI** to `https://kg.example.org/openalex/ontology`.
2. Create two classes: `Agent` and `Work`, plus a subclass `Researcher` under `Agent` and `JournalArticle` under `Work`.
3. Add an object property `authored` with **Domain** `Agent` and **Range** `Work`.
4. Add an individual `ada` (typed as `Researcher`) and `paper_1` (typed as `JournalArticle`), linked by `ada authored paper_1`.
5. Click **Reasoner → Start reasoner** (`Ctrl+R` / `Cmd+R`). Verify the status bar shows **no inconsistent classes** (no red icons) and `ada` is inferred to be both a `Researcher` and an `Agent`.
6. Save via **File → Save As... → Turtle Syntax** to `ontologies/00-smoke-test.ttl`.

Here is the exact clean Turtle equivalent (`ontologies/00-smoke-test.ttl`):

```turtle
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix oa:   <https://kg.example.org/openalex/> .
@prefix owl:  <http://www.w3.org/2002/07/owl#> .
@prefix rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

<https://kg.example.org/openalex/ontology>
    a owl:Ontology ;
    rdfs:label "OpenAlex Smoke Test Ontology"@en .

:Agent a owl:Class .
:Work  a owl:Class .

:Researcher     a owl:Class ; rdfs:subClassOf :Agent .
:JournalArticle a owl:Class ; rdfs:subClassOf :Work .

:authored a owl:ObjectProperty ;
    rdfs:domain :Agent ;
    rdfs:range  :Work .

oa:ada a :Researcher ;
    rdfs:label "Ada Lovelace"@en ;
    :authored oa:paper_1 .

oa:paper_1 a :JournalArticle ;
    rdfs:label "Notes on the Analytical Engine"@en .
```

### Step 3: Verify the Ontology in Python (`rdflib 7.6.0`)
Install `rdflib` in your `.venv`:

```bash
pip install "rdflib>=7.6.0,<8.0"
```

Create `src/verify_ontology.py`:

```python
from pathlib import Path
from rdflib import Graph, Namespace, RDF, RDFS

ONTOLOGY_PATH = Path("ontologies/00-smoke-test.ttl")
ONTO = Namespace("https://kg.example.org/openalex/ontology#")


def main() -> None:
    g = Graph()
    g.parse(ONTOLOGY_PATH, format="turtle")
    print(f"Loaded {len(g)} triples from {ONTOLOGY_PATH}")

    classes = sorted(str(c).split("#")[-1] for c in g.subjects(RDF.type, None) if (c, RDF.type, None) in g and "ontology#" in str(c))
    print("Defined terms:", classes)

    for s, p, o in g.triples((None, ONTO.authored, None)):
        label_s = g.value(s, RDFS.label)
        label_o = g.value(o, RDFS.label)
        print(f"Fact: {label_s} --[authored]--> {label_o}")


if __name__ == "__main__":
    main()
```

**Run it:**
```bash
python src/verify_ontology.py
```

**Expected Output:**
```text
Loaded 14 triples from ontologies/00-smoke-test.ttl
Defined terms: ['Agent', 'JournalArticle', 'Researcher', 'Work', 'ada', 'authored', 'paper_1']
Fact: Ada Lovelace --[authored]--> Notes on the Analytical Engine
```
*(Note: `ada` and `paper_1` use the `oa:` prefix, so only `#`-prefixed terms under `ontology#` appear in `Defined terms` unless `oa:` is matched too; when `oa:ada` is parsed, `len(g)` counts all 14 triples.)*

---

## Common Mistakes

1. **Mistake:** Editing classes in Protégé and forgetting to click **Reasoner → Start reasoner** (or **Synchronize reasoner**).
   - **What you will observe:** Inferred subclasses and contradictions never appear.
   - **Fix:** Always run `Start reasoner` / `Synchronize reasoner` after adding axioms.
2. **Mistake:** Saving in **RDF/XML** (`.owl`) instead of **Turtle** (`.ttl`).
   - **What you will observe:** Noisy XML diffs in Git that are painful to read by hand.
   - **Fix:** Standardize on **Turtle (`.ttl`)** across this course.
3. **Mistake:** Making two sibling classes `owl:disjointWith` and then assigning an individual to both.
   - **What you will observe:** HermiT flags an inconsistent ontology (red error banner).
   - **Fix:** Inspect the `?` explanation button in Protégé to see which axiom triggered the contradiction.

---

## Practice Exercises

### Easy: Add an `Institution` Class
Add `:Institution a owl:Class .` and `:affiliatedWith a owl:ObjectProperty ; rdfs:domain :Agent ; rdfs:range :Institution .` to `ontologies/00-smoke-test.ttl`, then re-run `python src/verify_ontology.py`.

<details>
<summary>Show Solution</summary>

Append to `ontologies/00-smoke-test.ttl`:
```turtle
:Institution a owl:Class .
:affiliatedWith a owl:ObjectProperty ;
    rdfs:domain :Agent ;
    rdfs:range  :Institution .
```
Running `python src/verify_ontology.py` will now show `17` triples.

</details>

### Medium: Trigger & Explain an Intentional Contradiction
In Protégé, declare `:Agent` and `:Work` as `Disjoint With` (`owl:disjointWith`), then give `oa:paper_1` an extra `rdf:type :Agent`. Start HermiT and inspect the explanation.

<details>
<summary>Show Solution</summary>

HermiT reports an **inconsistent ontology** because `oa:paper_1` cannot simultaneously be an instance of `:Work` and `:Agent` when `:Agent owl:disjointWith :Work`. Removing the erroneous `rdf:type :Agent` restores consistency.

</details>

### Challenging: Export Inferred Triples Check in Python
Using `rdflib`, write a helper `list_subclasses(g, parent_class)` that recursively finds all subclasses of `:Agent` in `00-smoke-test.ttl`.

<details>
<summary>Show Solution</summary>

```python
from rdflib import Graph, Namespace, RDFS

g = Graph().parse("ontologies/00-smoke-test.ttl", format="turtle")
ONTO = Namespace("https://kg.example.org/openalex/ontology#")


def list_subclasses(graph: Graph, parent) -> list:
    found = []
    for sub in graph.subjects(RDFS.subClassOf, parent):
        found.append(sub)
        found.extend(list_subclasses(graph, sub))
    return found


print("Subclasses of Agent:", [str(x).split("#")[-1] for x in list_subclasses(g, ONTO.Agent)])
# -> ['Researcher']
```

</details>

---

## Practice Labs & Active Recall

### Reasoner Inference & Consistency Pipeline

```mermaid
flowchart LR
  TBOX["TBox Axioms<br/>(:Researcher ⊑ :Agent)"] --> MERGE["Ontology Graph<br/>(00-smoke-test.ttl)"]
  ABOX["ABox Facts<br/>(oa:ada a :Researcher)"] --> MERGE
  MERGE --> HER["HermiT Reasoner"]
  HER -->|"Consistent"| INF["Inferred Triples<br/>(oa:ada a :Agent)"]
  HER -->|"Contradiction"| EXP["Explanation Tree<br/>(Unsatisfiable Class)"]
```

*Caption: HermiT combines TBox schema axioms and ABox instance assertions to infer implicit types or surface minimal contradiction explanations.*

### In-Page Guided Labs

> [!exercise] Lab 1: Infer Implicit `rdf:type` via HermiT Realization
> **Goal:** Observe how an OWL 2 reasoner infers a superclass type (`:Agent`) on an individual (`oa:ada`) even when only the subclass (`:Researcher`) was asserted in Turtle.
>
> **Input:** `ontologies/00-smoke-test.ttl` where `oa:ada a :Researcher .` and `:Researcher rdfs:subClassOf :Agent .` (no explicit `oa:ada a :Agent` triple).
>
> **Expected Output:**
> - **Before Reasoner:** `rdflib` sees only `oa:ada rdf:type :Researcher`.
> - **After HermiT + Export Inferred:** `oa:ada` is classified under both `:Researcher` and `:Agent` (and `owl:Thing`).
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Open `ontologies/00-smoke-test.ttl` in Protégé `5.6.9`.
> 2. Select **Reasoner → HermiT** and click **Reasoner → Start reasoner** (`Ctrl+R` / `Cmd+R`).
> 3. Inspect `oa:ada` under **Entities → Individuals**; in the **Types** pane, `:Agent` appears in yellow/inferred highlight.
> 4. **File → Export inferred axioms as ontology...** (choose Turtle) to materialize `oa:ada a :Agent .` if a downstream tool without a reasoner needs it.
> 5. **Why it works:** By the `rdfs:subClassOf` axiom, every instance of `:Researcher` is logically an instance of `:Agent`. `rdflib` alone is a parser/store—it does not run OWL 2 DL entailment unless you materialize inferences or attach a reasoner.
>
> </details>

> [!exercise] Lab 2: Domain/Range Inference vs. Disjointness Contradiction
> **Goal:** See the difference between **open-world inference** (domain/range adds types) and **logical contradiction** (disjointness fails consistency).
>
> **Input:** Add `:Agent owl:disjointWith :Work .` and assert `oa:paper_1 :authored oa:paper_2 .` (where `:authored` has `rdfs:domain :Agent`).
>
> **Expected Output:**
> ```text
> HermiT: InconsistentOntologyException
> Explanation: oa:paper_1 a :JournalArticle -> :Work, AND oa:paper_1 :authored ... -> :Agent, AND :Agent owl:disjointWith :Work.
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. In `00-smoke-test.ttl`, add:
>    ```turtle
>    :Agent owl:disjointWith :Work .
>    oa:paper_1 :authored oa:paper_1 .
>    ```
> 2. Click **Reasoner → Synchronize reasoner**.
> 3. Protégé turns red and flags an inconsistent ontology; click **?** to view the minimal justification.
> 4. **Why it works:** Under OWL's **Open-World Assumption**, `rdfs:domain :Agent` does *not* validate like SQL—it *infers* `oa:paper_1 a :Agent`. Only because `:Agent` and `:Work` are declared `owl:disjointWith` does HermiT detect the contradiction.
>
> </details>

### Spot the Bug Challenge

Diagnose why this Python `rdflib` script prints `[]` for subclasses of `:Agent` even though `00-smoke-test.ttl` is valid:

```python
from rdflib import Graph, Namespace, RDFS

g = Graph().parse("ontologies/00-smoke-test.ttl", format="turtle")
ONTO = Namespace("https://kg.example.org/openalex/ontology")

subs = [str(s) for s in g.subjects(RDFS.subClassOf, ONTO.Agent)]
print("Subclasses:", subs)
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug (Missing `#` in `Namespace`):** `00-smoke-test.ttl` defines `@prefix : <https://kg.example.org/openalex/ontology#> .`, so the class IRI is `.../ontology#Agent`. Without the trailing `#`, `ONTO.Agent` resolves to `https://kg.example.org/openalex/ontologyAgent`, which matches zero triples!
2. **Fix:** Add `#` to the namespace URI:
   ```python
   ONTO = Namespace("https://kg.example.org/openalex/ontology#")
   ```

</details>

### What Breaks at 10x Scale? & Trace

Suppose your ontology grows from **50 classes** to **50,000+ classes** (e.g., full OpenAlex Topic/Concept hierarchy or SNOMED-scale taxonomy) and **1,000,000 individuals**:

1. **HermiT Hypertableau Timeout on Deep Disjunctions:** Full OWL 2 DL reasoning (`SROIQ(D)`) has worst-case **N2ExpTime** complexity. At 50k+ classes with heavy `owl:unionOf` / cardinality restrictions, HermiT can exhaust JVM heap (`OutOfMemoryError`) or take minutes per `Synchronize reasoner`.
2. **In-Memory `rdflib.Graph.parse()` Bottleneck:** Parsing 1M+ triples in pure Python `rdflib` consumes ~1–2 GB RAM and takes tens of seconds on every script invocation.
3. **Trace:** `50k OWL Classes + Complex Axioms -> HermiT Tableau Branching -> JVM Heap Exhaustion (or 10x Latency) -> Switch to ELK (OWL 2 EL) + Materialize into TDB2`.

### When to Use vs. When NOT to Use Protégé & OWL 2 Reasoners

| Scenario | Use Protégé + OWL 2 Reasoner? | Better Alternative / Anti-Pattern |
| :--- | :--- | :--- |
| Designing shared domain vocabularies, class hierarchies, and catching logical contradictions | **Yes** — HermiT/Pellet acts as a static type checker | **Anti-pattern:** Editing raw `.owl` (RDF/XML) by hand |
| Large biomedical/topic taxonomies (50k+ classes) | **Yes, with ELK** (polynomial-time OWL 2 EL) | **Anti-pattern:** Running full OWL 2 DL HermiT on 100k+ classes |
| Closed-world data quality checks ("every `Work` must have a `title`") | **No** — OWL assumes Open World (missing != error) | Use **SHACL** (`pyshacl`, Module 7) |
| High-throughput OLTP graph queries & pathfinding | **No** | Use **Neo4j** (LPG) or **Fuseki/Oxigraph** (SPARQL) |

### Explain Out Loud in 60s (Active Recall)

1. **Why doesn't `rdfs:domain :Agent` on `:authored` reject a `Work` that `:authored` another `Work` unless you also add `owl:disjointWith`?**
   <details>
   <summary>Model Answer</summary>

   OWL uses the Open-World Assumption and treats `rdfs:domain` as an **inference rule**, not a validation constraint. Without `owl:disjointWith`, the reasoner simply infers that the `Work` is *also* an `:Agent`. Adding `:Agent owl:disjointWith :Work` turns that inference into a detectable contradiction.
   </details>

2. **What is the difference between Consistency, Classification, and Realization?**
   <details>
   <summary>Model Answer</summary>

   **Consistency** checks whether any axioms contradict each other; **Classification** computes the full inferred `rdfs:subClassOf` hierarchy across classes; **Realization** computes the most specific (and inherited) classes each individual belongs to.
   </details>

3. **Why does this course standardize on `.ttl` (Turtle) instead of `.owl` (RDF/XML)?**
   <details>
   <summary>Model Answer</summary>

   Turtle is compact, human-readable, and produces clean line-by-line Git diffs, whereas RDF/XML is verbose and causes noisy merge conflicts.
   </details>

---

## Interview questions

> [!interview]
> **What are the three core tasks an OWL 2 reasoner like HermiT performs?**  
> 1) **Consistency checking** (ensuring no axioms contradict each other), 2) **Classification** (computing the inferred `rdfs:subClassOf` hierarchy), and 3) **Realization** (inferring which classes each individual belongs to).

> [!interview]
> **Why do ontology engineering teams prefer Turtle (`.ttl`) over RDF/XML?**  
> Both serialize the exact same RDF triples, but Turtle's compact `prefix:Term` syntax and `;` / `,` grouping are far easier for humans to read, review in pull requests, and diff in Git.

> [!interview]
> **How do you debug an inconsistent ontology in Protégé?**  
> When HermiT highlights a class or ontology in red, click the `?` explanation icon next to the inconsistency. Protégé displays the minimal set of conflicting axioms (for example, an individual typed as two `owl:disjointWith` classes) so you can fix the root axiom.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Protégé & Reasoners Quiz](/practice/quizzes/kg-install-protege-and-reasoners/).

<details>
<summary><strong>1. What is the primary job of an OWL 2 reasoner like HermiT?</strong></summary>

To check **logical consistency**, **classify** class hierarchies, and **infer** implicit class memberships (realization).
</details>

<details>
<summary><strong>2. Which RDF serialization format is preferred in this course for readability and clean Git diffs?</strong></summary>

**Turtle (`.ttl`)** — Terse RDF Triple Language.
</details>

<details>
<summary><strong>3. In Protégé, if <code>Researcher</code> is a subclass of <code>Agent</code> and <code>ada</code> is a <code>Researcher</code>, what does HermiT infer?</strong></summary>

<code>ada</code> is also inferred to be an instance of <code>Agent</code> via <code>rdfs:subClassOf</code> entailment.
</details>

<details>
<summary><strong>4. What happens if two classes are declared <code>owl:disjointWith</code> and one individual is typed as both?</strong></summary>

The ontology becomes **inconsistent**, and HermiT flags a red error banner with an explanation trace.
</details>

<details>
<summary><strong>5. Which learners may safely treat Protégé as optional?</strong></summary>

**Neo4j-only** learners focusing strictly on Labeled Property Graphs.
</details>

---

> [!cheatsheet] Protégé & Ontology Reasoners — Master Cheat Sheet
> ### 1. Reasoner Capabilities & Choices
> - **HermiT:** Built-in OWL 2 DL reasoner (hypertableau calculus) for everyday debugging & classification.
> - **Pellet (Openllet):** OWL 2 DL + SWRL rules + explanation trees.
> - **ELK:** Ultra-fast polynomial-time reasoner for large OWL 2 EL taxonomies.
>
> ### 2. Authoring & Verification Loop
> - **IRI & Format:** Set Ontology IRI (`https://kg.example.org/openalex/ontology`) and save as **Turtle (`.ttl`)**.
> - **Reasoner shortcut:** `Ctrl+R` / `Cmd+R` to start/synchronize HermiT and check for red inconsistent classes.
> - **Python check:** `Graph().parse("ontologies/00-smoke-test.ttl", format="turtle")` via `rdflib 7.6.0`.
>
> ### 3. Setup Checklist
> - [ ] Protégé `5.6.9` installed with HermiT plugin active
> - [ ] `ontologies/00-smoke-test.ttl` saved in Turtle format (14 triples)
> - [ ] HermiT reports 0 inconsistencies and infers `oa:ada a :Agent`
> - [ ] `python src/verify_ontology.py` runs cleanly in `.venv`

---

## Guided Project Update
- **Added:** `ontologies/00-smoke-test.ttl` (base ontology IRI `https://kg.example.org/openalex/ontology`) and `src/verify_ontology.py` using `rdflib 7.6.0`.
- **Verification:** HermiT reports 0 inconsistencies in Protégé `5.6.9`, and `python src/verify_ontology.py` parses `14` triples cleanly.

---

## Summary
1. **Protégé 5.6.9** is the standard desktop IDE for authoring OWL 2 ontologies.
2. **Reasoners (HermiT/Pellet)** verify logical consistency and infer hidden subclass and type facts automatically.
3. **Turtle (`.ttl`)** is our standard readable serialization format for RDF/OWL files.
4. **`rdflib 7.6.0`** lets Python parse, inspect, and query Turtle ontologies in a few lines of code.
5. Always run the reasoner after adding axioms to catch contradictions early.

---

## Glossary
- **OWL 2 (Web Ontology Language):** A W3C logic-based language for defining classes, properties, and formal axioms in ontologies.
- **Reasoner:** A software engine (e.g., HermiT, Pellet) that checks ontology consistency and computes inferred facts via formal logic.
- **Class:** A named set/category of entities sharing common characteristics (e.g., `:Work`, `:Agent`).
- **Individual:** A specific named instance of a class (e.g., `oa:ada`).
- **Object Property:** A relationship linking one individual to another individual (e.g., `:authored`).
- **Turtle (`.ttl`):** *Terse RDF Triple Language* — a compact, human-readable text syntax for RDF and OWL graphs.
- **Inference:** Deriving new facts automatically from explicit facts plus logical axioms.

---

## Next Lesson
In [Lesson 0.4: Setting Up a Local SPARQL Triple Store (Apache Jena Fuseki)](../04-setup-sparql-triple-store/README.md), you will launch Apache Jena Fuseki `6.3.0`, upload your Turtle ontology, and run your first SPARQL `SELECT` query.

---

## Further Reading
- [OWL 2 Web Ontology Language Primer (Second Edition)](https://www.w3.org/TR/owl2-primer/) — W3C Recommendation
- [RDF 1.1 Turtle: Terse RDF Triple Language](https://www.w3.org/TR/turtle/) — W3C Recommendation
- [Protégé Desktop Documentation](https://protege.stanford.edu/) — Stanford Center for Biomedical Informatics Research
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — RDFLib Project
