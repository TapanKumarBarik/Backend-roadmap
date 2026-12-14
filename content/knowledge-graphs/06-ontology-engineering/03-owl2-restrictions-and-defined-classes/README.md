# 6.3 · OWL 2 Restrictions, Defined Classes, and Logical Axioms

<!-- hero: hld -->
**Track 06: Ontology Engineering · Lesson 3 of 8** · Prerequisites: [Lesson 6.2: OWL 2 Core](../02-owl2-core-classes-properties-axioms/README.md)

> [!sixty]
> 1. **Defined classes (`owl:equivalentClass`) enable automatic classification.** Unlike `rdfs:subClassOf` (necessary only), `owl:equivalentClass` states necessary *and sufficient* conditions so reasoners classify qualifying individuals automatically.
> 2. **Use `owl:someValuesFrom` ($\exists$) for existence.** `:Work ⊓ ∃:fundedBy.:Grant` means a `:Work` with *at least one* `:Grant` link.
> 3. **Beware the `owl:allValuesFrom` ($\forall$) vacuous-truth trap.** Under OWA, an individual with *zero* `:fundedBy` edges vacuously satisfies `allValuesFrom :Grant`—always pair `allValuesFrom` with `someValuesFrom` or `minQualifiedCardinality 1`.
> 4. **Close open-world classes with a Closure Axiom.** Pair `someValuesFrom` restrictions with `allValuesFrom (AllowedA or AllowedB)` when no other property targets should be allowed.
> 5. **Add `owl:AllDisjointClasses` between distinct entity types.** Making `:Work`, `:Author`, and `:Institution` disjoint turns accidental multi-typing ETL bugs into immediate reasoner inconsistencies.

In Lesson 6.2, you declared classes manually (`oa:W1 a :JournalArticle`). What if you want the ontology reasoner to **automatically classify** any `:Work` that has at least one `:fundedBy` link to a `:Grant` as a **`:FundedWork`**—without anyone manually tagging it?

---

## Roadmap

After this lesson, you will be able to:
- Author existential (`owl:someValuesFrom`), universal (`owl:allValuesFrom`), and qualified cardinality restrictions.
- Build defined classes (`owl:equivalentClass`) and closure axioms without falling into the vacuous-truth trap.
- Catch cross-entity typing bugs using `owl:AllDisjointClasses`.

> [!key]
> Express automatic classification rules once in the ontology using `owl:equivalentClass` + `owl:someValuesFrom`, guard against vacuous `allValuesFrom` matches, and enforce `owl:AllDisjointClasses` across core domain types.

### Why Hard-Coded `if/else` Classification Fails (Old Way vs. New Way)
- **Old Way (Hard-coded Python/SQL tags):** A developer writes `if work.get("grants"): work["type"] = "FundedWork"` inside one ETL script. Six months later, a second team loads grants from Crossref without running that script—now half your funded papers are missing the `:FundedWork` tag, and every downstream dashboard undercounts!
- **New Way (OWL 2 Defined Class):** You state the **meaning** of `:FundedWork` *once* inside the ontology (`:Work and (:fundedBy some :Grant)`). Now it doesn't matter *which* pipeline or agent added `:fundedBy`—the reasoner **automatically classifies** the paper as `:FundedWork` everywhere!

### Real-World Analogy: The Menu Definition (The Classic Protégé Pizza Example)
In Stanford's famous **Pizza Ontology**, how does a kitchen know what makes a `VegetarianPizza`?
- **Primitive Class (`rdfs:subClassOf`):** *"If it's a `MargheritaPizza`, it has `Mozzarella` and `Tomato`."* That only works one way: if someone hands you a mystery pizza with Mozzarella and Tomato, you can't be 100% sure it's a Margherita (maybe it also has anchovies!).
- **Defined Class (`owl:equivalentClass`):** *"A `VegetarianPizza` **is by definition** a `Pizza` whose toppings are **only** `VegetarianTopping`."* Because the rule is **Necessary AND Sufficient ($\equiv$)**, any pizza meeting the criteria is **automatically classified** as `VegetarianPizza`!

### Description Logic ($\mathcal{DL}$) Symbols You Will See
Ontology papers and Protégé use compact mathematical notation for restrictions:
- $\sqcap$ (**Intersection / `AND`**): `:Work` $\sqcap$ `...`
- $\sqcup$ (**Union / `OR`**): `:Article` $\sqcup$ `:Book`
- $\exists$ (**Existential / `owl:someValuesFrom`**): *"At least one link"* ($\exists :fundedBy.:Grant$)
- $\forall$ (**Universal / `owl:allValuesFrom`**): *"All links, if any exist"* ($\forall :hasTopping.:VegTopping$)

> [!NOTE]
> **The Closure Axiom Pattern (Practitioner Best Practice):** In OWL, saying a `Margherita` has `someValuesFrom Mozzarella` and `someValuesFrom Tomato` does *not* forbid pepperoni under OWA! To close a class, add a **Closure Axiom**: `allValuesFrom (Mozzarella or Tomato)`.

That is the superpower of **OWL 2 Defined Classes (`owl:equivalentClass`)** and **Property Restrictions** (`someValuesFrom`, `allValuesFrom`, `minQualifiedCardinality`).

---

## Primitive vs. Defined Classes

| Type | OWL Axiom | Reasoning Direction | Example |
| :--- | :--- | :--- | :--- |
| **Primitive Class** | `rdfs:subClassOf` (Necessary only) | If `x` is a `JournalArticle`, then `x` has a `Source` | `:JournalArticle ⊑ :Work` |
| **Defined Class** | `owl:equivalentClass` (Necessary **& Sufficient**) | If `x` is a `Work` AND has `>= 1 :fundedBy :Grant`, reasoner infers `x a :FundedWork`! | `:FundedWork ≡ :Work ⊓ ∃:fundedBy.:Grant` |

---

## Visual Diagram: Automatic Classification via `owl:equivalentClass`

```mermaid
flowchart TD
  W["oa:W1 a :Work<br/>oa:W1 :fundedBy oa:Grant99"] -->|"HermiT checks Defined Class"| DEF[":FundedWork ≡ :Work ⊓<br/>(:fundedBy some :Grant)"]
  DEF -->|"Inferred!"| INF["oa:W1 a :FundedWork"]
```

*Caption: A defined class (`owl:equivalentClass`) provides necessary-and-sufficient conditions so a reasoner classifies qualifying individuals automatically.*

> [!model]
> **Primitive vs. Defined Class Model:** A **primitive class** (`rdfs:subClassOf`, $\sqsubseteq$) is a one-way implication (*"If it's a Margherita, it has tomato"*). A **defined class** (`owl:equivalentClass`, $\equiv$) is a two-way definition (*"Any pizza whose toppings are only vegetarian IS a VegetarianPizza"*), letting the reasoner classify individuals automatically.

> [!pitfall]
> **The `allValuesFrom` Vacuous-Truth Trap:** Under OWL's Open-World Assumption, an unfunded paper with **zero** `:fundedBy` edges has no counterexamples and therefore vacuously satisfies `owl:allValuesFrom :Grant`! Always require existence with `owl:someValuesFrom` or `owl:minQualifiedCardinality 1`.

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

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Authoring an `owl:equivalentClass` Defined Class**
>
> Given `:Work`, `:Grant`, and `:fundedBy` (`ObjectProperty`), write an OWL 2 defined class `:FundedWork` in Turtle that automatically classifies any `:Work` with at least one `:fundedBy` link to a `:Grant`. Test it mentally against `oa:w1 a :Work ; :fundedBy oa:g1` and `oa:w2 a :Work` (no grant).
>
> **Expected Classification:**
> ```text
> oa:w1 -> :FundedWork (Inferred!)
> oa:w2 -> NOT classified as :FundedWork
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```turtle
> :FundedWork a owl:Class ;
>     owl:equivalentClass [
>         a owl:Class ;
>         owl:intersectionOf (
>             :Work
>             [ a owl:Restriction ;
>               owl:onProperty :fundedBy ;
>               owl:someValuesFrom :Grant ]
>         )
>     ] .
> ```
>
> **Why it works:** `owl:equivalentClass` provides necessary *and sufficient* conditions ($\equiv$), and `owl:someValuesFrom` ($\exists$) requires at least one `:fundedBy` edge to a `:Grant`. `oa:w2` has none, so it is not classified as `:FundedWork`.
>
> </details>

> [!exercise]
> **Lab 2: Catching Cross-Type ETL Bugs with `owl:AllDisjointClasses`**
>
> Given:
> ```turtle
> [ a owl:AllDisjointClasses ; owl:members ( :Work :Author :Grant ) ] .
> oa:x1 a :Work, :Grant .
> ```
> What does an OWL 2 DL reasoner (e.g., HermiT) report when classifying this graph, and why?
>
> **Expected Output:**
> ```text
> Ontology INCONSISTENT (oa:x1 cannot be both :Work and :Grant)
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> `owl:AllDisjointClasses` asserts that `:Work ⊓ :Grant ≡ ⊥` (their intersection is empty). Because `oa:x1` is typed as both `:Work` and `:Grant`, the reasoner immediately flags an inconsistency—catching ETL multi-typing bugs before they corrupt downstream queries.
>
> </details>

### Spot the Bug Challenge

An engineer wrote this defined class for `:FundedWork` using `owl:allValuesFrom`, expecting only works with grants to be classified—but every unfunded paper in the graph was classified as `:FundedWork`!

```turtle
:FundedWork a owl:Class ;
    owl:equivalentClass [
        a owl:Class ;
        owl:intersectionOf (
            :Work
            [ a owl:Restriction ;
              owl:onProperty :fundedBy ;
              owl:allValuesFrom :Grant ]
        )
    ] .
```

<details>
<summary>Fix &amp; Root Cause</summary>

```turtle
:FundedWork a owl:Class ;
    owl:equivalentClass [
        a owl:Class ;
        owl:intersectionOf (
            :Work
            [ a owl:Restriction ;
              owl:onProperty :fundedBy ;
              owl:someValuesFrom :Grant ]
            # Optional closure axiom if all funders must be Grants:
            [ a owl:Restriction ;
              owl:onProperty :fundedBy ;
              owl:allValuesFrom :Grant ]
        )
    ] .
```

**Root cause:** Under OWA, `owl:allValuesFrom :Grant` ($\forall$) means *"if any `:fundedBy` edge exists, its target must be a `:Grant`."* A paper with **zero** `:fundedBy` edges has no counterexamples and satisfies `allValuesFrom` **vacuously**. Always pair `allValuesFrom` with `someValuesFrom` (or `minQualifiedCardinality 1`) when existence is required.

</details>

### What Breaks at 10x Scale? & Trace

At 10x scale, sprinkling complex `owl:equivalentClass` definitions with `owl:unionOf` (`OR`) and nested `allValuesFrom` restrictions across thousands of classes forces OWL 2 DL tableaux reasoners into **exponential $2^k$ case-splitting**.

```mermaid
flowchart LR
  DEF["Defined Class with<br/>unionOf (A or B or C)"] -->|"HermiT Tableaux"| FORK["Forks 3 Parallel Worlds<br/>per Individual"]
  FORK -->|"10k classes x 1M works"| OOM["Exponential Branching -> Timeout"]
```

**Execution Trace:**
1. Reasoner checks whether each `:Work` satisfies `owl:unionOf` in a defined class.
2. Each disjunction forks a new branch in the tableaux completion graph.
3. With 1,000+ disjunctive axioms, memory and runtime explode exponentially.
4. **Fix:** Keep defined classes in `owl:intersectionOf` + `owl:someValuesFrom` (OWL 2 EL-friendly) or materialize simple rules in OWL 2 RL.

### When to Use vs. When NOT to Use

| Construct | When to Use | When NOT to Use | Anti-Pattern |
| :--- | :--- | :--- | :--- |
| **`owl:equivalentClass`** | Necessary-and-sufficient automatic classification | One-way taxonomy inheritance (`rdfs:subClassOf`) | Using `rdfs:subClassOf` when you wanted the reasoner to classify instances |
| **`owl:someValuesFrom`** | Requiring at least 1 relationship (`∃`) | Restricting *all* targets without allowing other types | Confusing `someValuesFrom` with `allValuesFrom` |
| **`owl:allValuesFrom`** | Closure axioms paired with `someValuesFrom` | Standalone existence checks | Using `allValuesFrom` alone (vacuous truth classifies 0-edge nodes!) |
| **`owl:AllDisjointClasses`** | Enforcing mutual exclusion (`:Work`, `:Author`, `:Grant`) | Overlapping roles (`:Author` vs `:Reviewer`) | Leaving core entity types non-disjoint |

### Explain Out Loud in 60s (Active Recall)

1. **What is the difference between a primitive class (`rdfs:subClassOf`) and a defined class (`owl:equivalentClass`)?**
   <details>
   <summary>Model Answer</summary>
   A primitive class (`rdfs:subClassOf`, $\sqsubseteq$) states only *necessary* conditions (one-way: if `x` is a `JournalArticle`, it is a `Work`). A defined class (`owl:equivalentClass`, $\equiv$) states *necessary and sufficient* conditions (two-way), allowing a reasoner to automatically classify any individual meeting the criteria.
   </details>

2. **Why does `owl:allValuesFrom` suffer from the "vacuous truth" trap?**
   <details>
   <summary>Model Answer</summary>
   Universal quantification ($\forall$) says *"for every `:fundedBy` edge `x` has, the target is a `:Grant`."* If `x` has zero `:fundedBy` edges, there are no counterexamples, so the condition is vacuously true and `x` gets classified unless you also require `owl:someValuesFrom` or `minQualifiedCardinality 1`.
   </details>

3. **What is a Closure Axiom and why do you need it under OWA?**
   <details>
   <summary>Model Answer</summary>
   Saying a `MargheritaPizza` has `someValuesFrom Mozzarella` and `someValuesFrom Tomato` does not forbid anchovies under the Open-World Assumption. Adding a Closure Axiom (`allValuesFrom (Mozzarella or Tomato)`) closes the property so no other topping types are permitted.
   </details>

---

## Interview questions

> [!interview]
> **What is the difference between a Primitive Class (`rdfs:subClassOf`) and a Defined Class (`owl:equivalentClass`) in OWL 2?**  
> `rdfs:subClassOf` provides necessary conditions only (one-way: if `x` is a `JournalArticle`, it's a `Work`, but being a `Work` never infers `JournalArticle`). `owl:equivalentClass` provides necessary **and sufficient** conditions, allowing a reasoner to automatically classify any individual meeting the criteria.

> [!interview]
> **Why does `owl:allValuesFrom :Grant` accidentally classify an unfunded paper with zero `:fundedBy` edges?**  
> Universal quantification ($\forall$) is vacuously true when the set of edges is empty. To require at least one `:Grant` link, use `owl:someValuesFrom :Grant` (or `owl:minQualifiedCardinality 1`), and only add `owl:allValuesFrom` as a closure axiom alongside it.

> [!interview]
> **How does `owl:AllDisjointClasses` improve data quality in an OWL 2 ontology?**  
> By declaring `:Work`, `:Author`, and `:Institution` mutually disjoint, any ETL bug or `rdfs:domain` mistake that types the same IRI as two incompatible classes causes an immediate logical inconsistency in HermiT/Pellet.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question OWL 2 Restrictions & Defined Classes Quiz](/practice/quizzes/kg-owl2-restrictions-and-defined-classes/).

<details>
<summary><strong>1. What does <code>owl:equivalentClass</code> give you that <code>rdfs:subClassOf</code> does not?</strong></summary>

**Necessary and sufficient conditions** ($\equiv$), enabling automatic classification of qualifying individuals by an OWL reasoner.
</details>

<details>
<summary><strong>2. Which restriction means <em>"at least one value from class C"</em>?</strong></summary>

**`owl:someValuesFrom`** (existential restriction $\exists$).
</details>

<details>
<summary><strong>3. Why is <code>owl:allValuesFrom</code> tricky in OWL 2?</strong></summary>

It is **vacuously satisfied** by individuals with `0` values for that property—pair it with `owl:someValuesFrom` or `minQualifiedCardinality 1` when existence is required.
</details>

---

> [!cheatsheet] OWL 2 Restrictions & Defined Classes — Master Cheat Sheet
> ### 1. Description Logic & OWL 2 Mapping
> - **`⊑` (`rdfs:subClassOf`):** Primitive class (necessary only)
> - **`≡` (`owl:equivalentClass`):** Defined class (necessary & sufficient)
> - **`⊓` / `⊔`:** `owl:intersectionOf` (`AND`) / `owl:unionOf` (`OR`)
> - **`∃` / `∀`:** `owl:someValuesFrom` (at least 1) / `owl:allValuesFrom` (only, vacuous on 0!)
>
> ### 2. Key Patterns
> - **Existential Defined Class:** `:FundedWork owl:equivalentClass [ owl:intersectionOf ( :Work [ owl:onProperty :fundedBy ; owl:someValuesFrom :Grant ] ) ]`
> - **Disjointness:** `[ a owl:AllDisjointClasses ; owl:members ( :Work :Author :Institution ) ]`
>
> ### 3. Verification Checklist
> - [ ] Defined classes use `owl:equivalentClass`, not just `rdfs:subClassOf`
> - [ ] Existence requirements use `owl:someValuesFrom` or `minQualifiedCardinality 1`
> - [ ] Core sibling classes are guarded by `owl:AllDisjointClasses`
> - [ ] Closure axioms pair `someValuesFrom` with `allValuesFrom (union)`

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
