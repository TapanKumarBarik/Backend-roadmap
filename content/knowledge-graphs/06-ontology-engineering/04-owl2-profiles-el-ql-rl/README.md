# 6.4 · OWL 2 Profiles (`EL`, `QL`, `RL`) and Expressivity vs. Scalability

<!-- hero: hld -->
**Track 06: Ontology Engineering · Lesson 4 of 8** · Prerequisites: [Lesson 6.3: OWL 2 Restrictions & Defined Classes](../03-owl2-restrictions-and-defined-classes/README.md)

> [!sixty]
> 1. **Full OWL 2 DL is N2EXPTIME-complete.** Unrestricted `owl:unionOf` (`OR`) and `owl:complementOf` (`NOT`) force tableaux reasoners to branch exponentially as schemas grow.
> 2. **OWL 2 Profiles trade expressivity for polynomial-time speed.** W3C standardized `EL`, `QL`, and `RL` so large-scale ontologies and triple stores run in predictable `PTIME` or `AC0`.
> 3. **Use `EL` for massive class hierarchies.** Existential Logic keeps `someValuesFrom` and `intersectionOf`, classifying 350,000+ SNOMED CT classes in seconds with ELK.
> 4. **Use `QL` for virtual SQL graphs (OBDA).** Query Language bans transitivity so tools like Ontop can rewrite SPARQL directly into flat SQL `JOIN`s over Postgres or Oracle.
> 5. **Use `RL` for triple stores and Python ETL.** Rule Language compiles axioms into `IF -> THEN` Horn rules (`subClassOf`, `inverseOf`, `Symmetric`, `Transitive`) for fast forward-chaining materialization.

*(Track Note: **Mostly academic or niche** outside large-scale healthcare/enterprise semantic platforms—important for architectural literacy.)*

Full **OWL 2 DL** is wonderfully expressive, **but** its worst-case reasoning complexity is **N2EXPTIME-complete**! On 100 classes it finishes in milliseconds; on 500,000 biomedical classes or 100 million triples, full OWL 2 DL reasoners can choke. To make reasoning predictable at scale, the W3C defined three **OWL 2 Profiles**—syntactic subsets that run in **polynomial time**: **`EL`**, **`QL`**, and **`RL`**.

---

## Roadmap

After this lesson, you will be able to:
- Explain why full OWL 2 DL reasoning hits exponential worst-case complexity.
- Compare OWL 2 DL with the **`EL`**, **`QL`**, and **`RL`** profiles.
- Select the right profile for massive taxonomies (`EL`), SQL-backed virtual graphs (`QL`), or triple-store rule pipelines (`RL`).
- Implement a polynomial-time OWL 2 RL forward-chaining materializer in Python (`rdflib 7.6.0`).

> [!key]
> Match the OWL 2 Profile to your bottleneck: **`EL`** for huge taxonomies, **`QL`** for virtual SPARQL-to-SQL rewriting, and **`RL`** for fast rule-based ABox materialization in triple stores and Python ETL.

---

## 1. Why the Old Way Failed vs. Why the New Way Wins

### The Production Failure Story: The 45-Minute CI Timeout
An enterprise research platform modeled its OpenAlex + internal grant ontology using full **OWL 2 DL**, sprinkling `owl:unionOf`, `owl:complementOf`, and `owl:allValuesFrom` restrictions across 40,000 classes and 12 million triples. When they added a nightly HermiT classification step to their CI/CD pipeline, memory usage spiked past 64 GB and the job timed out after 45 minutes.

When the team audited their axioms, they realized 98% of their production queries only needed `rdfs:subClassOf`, `owl:inverseOf`, `owl:SymmetricProperty`, and `owl:TransitiveProperty`. By refactoring the ontology into **OWL 2 RL** and materializing inferences in a linear forward-chaining pass, nightly build time dropped from **45+ minutes (timeout) to 18 seconds**.

### Full OWL 2 DL vs. OWL 2 Profiles

| Dimension | **Full OWL 2 DL (Old Way at Scale)** | **OWL 2 Profiles (`EL` / `QL` / `RL`)** |
| :--- | :--- | :--- |
| **Worst-Case Complexity** | **N2EXPTIME-complete** (exponential branching) | **PTIME / AC0** (polynomial or logspace) |
| **Disjunction (`owl:unionOf`) & Negation** | Unrestricted across TBox and ABox | Restricted or banned where it causes branching |
| **Execution Engine** | Heavy Java tableaux reasoners (HermiT, Pellet) | Specialized fast engines (ELK, Ontop, Fuseki/Python rules) |
| **Production Predictability** | Small schema edits can cause 100x latency spikes | Predictable, linear-feel scaling on millions of triples |

---

## 2. Real-World Analogy & First-Principles Mental Model

### Why Do Reasoning Engines Slow Down? (The Branching Tree)
Why is full OWL 2 DL so expensive? Because of **disjunction (`OR` / `owl:unionOf`)** and **negation (`NOT`)**!

Imagine a detective trying to prove a suspect guilty when a witness says: *"The thief wore a red hat **OR** a blue coat **OR** drove a green car."* A tableaux reasoner must **fork the universe into 3 parallel timelines** and test every single one for contradictions. With 1,000 `OR` rules, that is $2^{1000}$ timelines!

Each **OWL 2 Profile** bans the exact features that cause exponential branching, tailored to a different real-world workload:
- **`EL` (Existential Logic):** Keeps `someValuesFrom` ($\exists$) and intersections ($\sqcap$), bans `OR` and `allValuesFrom` ($\forall$). Result: classifies **350,000+ SNOMED CT medical classes in seconds**.
- **`QL` (Query Language):** Restricts axioms so any SPARQL query can be **rewritten into a flat SQL `JOIN`** over an existing Postgres/Oracle database without moving the data!
- **`RL` (Rule Language):** Restricts axioms to **`IF -> THEN` Horn rules** so triple stores and Python pipelines can materialize inferences in deterministic passes.

---

## 3. The Three OWL 2 Profiles Compared

| Profile | Optimized For | Disallowed / Restricted Features | Real-World Sweet Spot |
| :--- | :--- | :--- | :--- |
| **OWL 2 EL** | Huge **TBox** taxonomies (100k+ classes) | No `allValuesFrom`, no negation/disjunction | **SNOMED CT** & biomedical ontologies (ELK reasoner) |
| **OWL 2 QL** | Huge **ABox** stored in SQL databases | No `TransitiveProperty`, no `someValuesFrom` on RHS | Virtual Knowledge Graphs (OBDA / Ontop rewriting SPARQL → SQL) |
| **OWL 2 RL** | Scalable **rule-based** ABox reasoning | Restricts existential quantifiers on RHS | Triple stores & Python/Datalog materialization engines |

```mermaid
flowchart LR
  DL["OWL 2 DL<br/>Max Expressivity (Small-Medium KGs)"] --> EL["OWL 2 EL (Massive Taxonomies)"]
  DL --> QL["OWL 2 QL (SQL Query Rewriting)"]
  DL --> RL["OWL 2 RL (Rule Materialization)"]
```

> [!TIP]
> **Choosing a Profile in Practice:** If your graph lives in a triple store (Fuseki, GraphDB) or Python pipeline and you want fast rule materialization (`inverseOf`, `SymmetricProperty`, `TransitiveProperty`, `subClassOf`), target **OWL 2 RL**.

> [!model]
> **Expressivity vs. Branching Model:** Tableaux reasoners slow down when `OR` (`owl:unionOf`) and `NOT` (`owl:complementOf`) force them to fork parallel timelines ($2^k$). Each OWL 2 profile prunes a different source of branching—`EL` keeps $\exists$ for TBox trees, `QL` keeps flat joins for SQL rewriting, and `RL` keeps Horn rules for linear-feel ABox materialization.

> [!pitfall]
> **Leaking Non-Profile Axioms:** Dropping a single `owl:unionOf` into an **OWL 2 RL** ontology or an `owl:TransitiveProperty` into an **OWL 2 QL** ontology silently breaks rule engines or causes OBDA startup errors. Run an automated `rdflib` profile audit in CI before deployment.

---

## 4. Step-by-Step Runnable Walkthrough: OWL 2 RL Materialization (`rdflib 7.6.0`)

Because **OWL 2 RL** boils down to `IF -> THEN` forward-chaining rules, you can materialize core RL inferences directly in Python without a heavy tableaux reasoner:

```python
from rdflib import Graph, Namespace
from rdflib.namespace import OWL, RDF, RDFS

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

g = Graph()
# TBox: OWL 2 RL compliant axioms
g.add((ONTO.JournalArticle, RDFS.subClassOf, ONTO.Work))
g.add((ONTO.Work, RDFS.subClassOf, ONTO.CreativeArtifact))
g.add((ONTO.authoredBy, OWL.inverseOf, ONTO.authored))
g.add((ONTO.coauthoredWith, RDF.type, OWL.SymmetricProperty))
g.add((ONTO.cites, RDF.type, OWL.TransitiveProperty))

# ABox: Instance data
g.add((OA.w1, RDF.type, ONTO.JournalArticle))
g.add((OA.ada, ONTO.authored, OA.w1))
g.add((OA.ada, ONTO.coauthoredWith, OA.charles))
g.add((OA.w3, ONTO.cites, OA.w2))
g.add((OA.w2, ONTO.cites, OA.w1))

initial_count = len(g)

# Lightweight OWL 2 RL forward-chaining loop
changed = True
passes = 0
while changed:
    passes += 1
    new_triples = set()
    # 1. cax-sco: Class hierarchy
    for s, _, cls in g.triples((None, RDF.type, None)):
        for sup in g.objects(cls, RDFS.subClassOf):
            if (s, RDF.type, sup) not in g:
                new_triples.add((s, RDF.type, sup))
    # 2. prp-inv1 / prp-inv2: Inverse properties
    for p_inv, _, p in g.triples((None, OWL.inverseOf, None)):
        for s, _, o in g.triples((None, p, None)):
            if (o, p_inv, s) not in g:
                new_triples.add((o, p_inv, s))
    # 3. prp-symp: Symmetric properties
    for sym_p in g.subjects(RDF.type, OWL.SymmetricProperty):
        for s, _, o in g.triples((None, sym_p, None)):
            if (o, sym_p, s) not in g:
                new_triples.add((o, sym_p, s))
    # 4. prp-trp: Transitive properties
    for tr_p in g.subjects(RDF.type, OWL.TransitiveProperty):
        for x, _, y in g.triples((None, tr_p, None)):
            for z in g.objects(y, tr_p):
                if (x, tr_p, z) not in g:
                    new_triples.add((x, tr_p, z))
    for t in new_triples:
        g.add(t)
    changed = bool(new_triples)

print(f"Converged in {passes} passes: {initial_count} -> {len(g)} triples")
print("Inferred CreativeArtifact?", (OA.w1, RDF.type, ONTO.CreativeArtifact) in g)
print("Inferred authoredBy?", (OA.w1, ONTO.authoredBy, OA.ada) in g)
print("Inferred symmetric coauthor?", (OA.charles, ONTO.coauthoredWith, OA.ada) in g)
print("Inferred transitive citation?", (OA.w3, ONTO.cites, OA.w1) in g)
```

**Expected Output:**
```text
Converged in 3 passes: 10 -> 15 triples
Inferred CreativeArtifact? True
Inferred authoredBy? True
Inferred symmetric coauthor? True
Inferred transitive citation? True
```

### Checking Profile Compliance Before Deployment
Before deploying an ontology to an **RL** or **EL** engine, verify that no accidental `owl:unionOf` or `owl:complementOf` slipped in via a quick `rdflib` audit:

```python
disallowed_in_rl = [OWL.unionOf, OWL.complementOf, OWL.disjointUnionOf]
for pred in disallowed_in_rl:
    hits = list(g.triples((None, pred, None)))
    assert not hits, f"Non-RL construct found: {pred} -> {hits}"
```

---

## 5. Production Anti-Patterns

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Using `owl:unionOf` in an RL ontology** | Rule engine ignores the union or falls back to slow DL tableaux | Rewrite as common superclass `A subClassOf C`, `B subClassOf C` |
| **Using `owl:TransitiveProperty` in OWL 2 QL** | Ontop / OBDA query rewriter rejects the ontology on startup | Materialize transitive closures in SQL/ETL or switch to OWL 2 RL |
| **Running OWL 2 DL tableaux on millions of ABox rows** | Out-of-memory errors and multi-minute query timeouts | Separate TBox classification (EL/DL) from ABox materialization (RL) |
| **Assuming RL catches all DL inconsistencies** | Subtle existential (`someValuesFrom`) clashes go unchecked | Run HermiT/ELK on the **TBox** in CI; run RL rules on the **ABox** in ETL |

---

## 6. Practice Exercises

### Easy: Pick the Profile
Which OWL 2 profile powers a 350,000-class clinical terminology like SNOMED CT?

<details>
<summary>Show Solution</summary>

**OWL 2 EL** (polynomial-time TBox classification via reasoners like ELK).

</details>

### Medium: Why Does `QL` Ban Transitivity?
Explain why **OWL 2 QL** disallows `owl:TransitiveProperty`.

<details>
<summary>Show Solution</summary>

OWL 2 QL rewrites SPARQL queries into flat first-order SQL `JOIN`s—arbitrary-depth transitivity requires recursion (`WITH RECURSIVE`), which goes beyond standard `QL` query rewriting.

</details>

### Hard: Refactoring `owl:unionOf` for OWL 2 RL
Your ontology has `:Contributor owl:equivalentClass [ owl:unionOf ( :Author :Editor ) ]`. How do you express the upward classification in **OWL 2 RL** without `owl:unionOf`?

<details>
<summary>Show Solution</summary>

Declare both classes as subclasses of `:Contributor`:
```turtle
:Author rdfs:subClassOf :Contributor .
:Editor rdfs:subClassOf :Contributor .
```
Every `:Author` and `:Editor` is now entailed to be a `:Contributor` using pure `cax-sco` RL rules.

</details>

### Architecture (2-Minute Interview Answer): Choosing Between `EL`, `QL`, and `RL`
*"How do you decide which OWL 2 profile to adopt when designing an enterprise Knowledge Graph?"*

<details>
<summary>Show Solution</summary>

**2-Minute Answer:** I match the profile to where the complexity and data live. If the bottleneck is a **massive class taxonomy** (100k+ biomedical or product categories with existential restrictions), I use **OWL 2 EL** with ELK. If the data **must stay in relational SQL databases** and be queried virtually without ETL duplication, I use **OWL 2 QL** with an OBDA rewriter like Ontop. If the graph lives in a **triple store or Python/Spark pipeline** and we need fast, predictable `IF -> THEN` rule materialization (`inverseOf`, `SymmetricProperty`, `TransitiveProperty`), I target **OWL 2 RL**—and keep **SHACL** for closed-world data validation.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Choosing the Right OWL 2 Profile (`EL`, `QL`, or `RL`)**
>
> Match each production scenario to the exact OWL 2 Profile (`EL`, `QL`, or `RL`) and state why:
> 1. Classifying a 350,000-class biomedical taxonomy using `owl:someValuesFrom` and `owl:intersectionOf`.
> 2. Querying a 500M-row PostgreSQL database with SPARQL via virtual query rewriting (`Ontop`), without copying data into a triple store.
> 3. Materializing `rdfs:subClassOf`, `owl:inverseOf`, `owl:SymmetricProperty`, and `owl:TransitiveProperty` in a Python/`rdflib` or Fuseki ETL pipeline.
>
> **Expected Output:**
> ```text
> 1. OWL 2 EL (PTIME TBox classification with ELK)
> 2. OWL 2 QL (AC0 SPARQL-to-SQL rewriting)
> 3. OWL 2 RL (PTIME Horn-rule ABox materialization)
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> 1. **OWL 2 EL** keeps existential restrictions (`someValuesFrom`) and intersections (`intersectionOf`) while banning `unionOf`/`allValuesFrom`, enabling polynomial-time TBox classification (ELK).
> 2. **OWL 2 QL** bans `TransitiveProperty` and RHS existentials so SPARQL queries can be unfolded into flat SQL `JOIN`s (`AC0` data complexity) over relational tables.
> 3. **OWL 2 RL** restricts axioms to `IF -> THEN` Horn rules, making forward-chaining materialization fast and deterministic in triple stores and Python.
>
> </details>

> [!exercise]
> **Lab 2: Auditing an Ontology for OWL 2 RL Compliance**
>
> Inspect this Turtle snippet and identify which single axiom breaks **OWL 2 RL** compliance:
> ```turtle
> :JournalArticle rdfs:subClassOf :Work .
> :authoredBy owl:inverseOf :authored .
> :cites a owl:TransitiveProperty .
> :Creator owl:equivalentClass [ owl:unionOf ( :Author :Organization ) ] .
> ```
>
> **Expected Output:**
> ```text
> Violating axiom: :Creator owl:equivalentClass [ owl:unionOf ( :Author :Organization ) ]
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> `owl:unionOf` in an `owl:equivalentClass` (or on the right-hand side of `rdfs:subClassOf`) is **disallowed in OWL 2 RL** because `OR` cannot be expressed as a deterministic `IF -> THEN` Horn rule without branching. Replace it with two subclass axioms (`:Author rdfs:subClassOf :Creator . :Organization rdfs:subClassOf :Creator .`).
>
> </details>

### Spot the Bug Challenge

A team built a virtual Knowledge Graph (OBDA with Ontop) over PostgreSQL using **OWL 2 QL**, but Ontop refused to start with an unsupported-axiom error:

```turtle
:Author rdfs:subClassOf :Agent .
:locatedIn a owl:ObjectProperty, owl:TransitiveProperty .
:PaperWithGrant owl:equivalentClass [
  a owl:Restriction ;
  owl:onProperty :fundedBy ;
  owl:someValuesFrom :Grant
] .
```

<details>
<summary>Fix &amp; Root Cause</summary>

```turtle
# OWL 2 QL allows subClassOf and someValuesFrom on the LEFT-hand side,
# but BANS TransitiveProperty (cannot be rewritten to flat SQL)
# and BANS someValuesFrom on the RIGHT-hand side of equivalence/subclass.
:Author rdfs:subClassOf :Agent .
:GrantPaper rdfs:subClassOf :Work .
```

**Root cause:** **OWL 2 QL** forbids `owl:TransitiveProperty` (flat SQL without recursive CTEs cannot express arbitrary transitivity) and restricts `owl:someValuesFrom` with a filler class on the right-hand side. If you need transitivity, either materialize it in **OWL 2 RL** or model fixed-depth joins in SQL.

</details>

### What Breaks at 10x Scale? & Trace

At 10x scale, running a full **OWL 2 DL** tableaux reasoner (N2EXPTIME-complete) on an ontology containing `owl:unionOf` and `owl:complementOf` causes **exponential branching**, whereas **OWL 2 RL** runs in polynomial time via deterministic Horn rules.

```mermaid
flowchart LR
  DL["OWL 2 DL (1,000 unionOf rules)"] -->|"Tableaux 2^1000 branches"| CRASH["64GB OOM / 45m CI Timeout"]
  RL["OWL 2 RL (Horn Rules)"] -->|"Fixed-point passes"| FAST["18s Linear-Feel Materialization"]
```

**Execution Trace:**
1. Nightly CI runs HermiT on 40,000 classes + 12M triples with scattered `owl:unionOf` axioms.
2. Tableaux reasoner forks parallel worlds for disjunctions; JVM heap hits 64 GB and times out at 45 minutes.
3. **Fix:** Refactor `owl:unionOf` into `subClassOf` hierarchies (`Author ⊑ Creator`, `Org ⊑ Creator`) and run OWL 2 RL forward-chaining in 18 seconds.

### When to Use vs. When NOT to Use

| Profile | When to Use | When NOT to Use | Anti-Pattern |
| :--- | :--- | :--- | :--- |
| **OWL 2 EL** | 100k+ class TBox taxonomies (SNOMED CT, ChEBI) | When you need `owl:allValuesFrom` or `owl:unionOf` | Running HermiT instead of ELK on a pure EL ontology |
| **OWL 2 QL** | Virtual SPARQL-to-SQL over existing Postgres/Oracle | Graphs requiring `TransitiveProperty` chains | Dropping `TransitiveProperty` into an Ontop QL mapping |
| **OWL 2 RL** | Triple stores (Fuseki/GraphDB) & Python ETL materialization | Complex existential-on-RHS class definitions | Leaking `owl:unionOf` into an RL ontology without CI checks |
| **Full OWL 2 DL** | Small, high-expressivity domain models (<1k classes) | 100k+ class hierarchies or 100M+ triple pipelines | Using `unionOf`/`complementOf` everywhere in production ETL |

### Explain Out Loud in 60s (Active Recall)

1. **Why is full OWL 2 DL N2EXPTIME-complete, and what causes the exponential slowdown?**
   <details>
   <summary>Model Answer</summary>
   Disjunction (`owl:unionOf`, `OR`) and negation (`owl:complementOf`, `NOT`) force tableaux reasoners to fork parallel worlds and test each branch for consistency. With $k$ disjunctions, the search space can grow as $2^k$.
   </details>

2. **How do you choose between `EL`, `QL`, and `RL`?**
   <details>
   <summary>Model Answer</summary>
   Choose `EL` for massive class hierarchies using `someValuesFrom` and `intersectionOf`; choose `QL` for virtual SPARQL-to-SQL query rewriting over relational databases; choose `RL` for rule-based `IF -> THEN` materialization in triple stores and Python pipelines.
   </details>

3. **Why does OWL 2 QL ban `owl:TransitiveProperty`?**
   <details>
   <summary>Model Answer</summary>
   OWL 2 QL is designed so any SPARQL query can be rewritten into a flat union of conjunctive SQL queries (`AC0` data complexity). Arbitrary transitive closure cannot be expressed as a flat, bounded-depth SQL `JOIN`.
   </details>

---

## Interview questions

> [!interview]
> **Why can full OWL 2 DL reasoning time out on large ontologies, and how do the `EL`, `QL`, and `RL` profiles solve this?**  
> Full OWL 2 DL is `N2EXPTIME-complete` because unrestricted disjunction (`owl:unionOf`) and negation (`owl:complementOf`) cause exponential branching in tableaux reasoners. `EL`, `QL`, and `RL` restrict those constructs to achieve polynomial (`PTIME`) or `AC0` complexity for specific workloads.

> [!interview]
> **How do you choose between OWL 2 `EL`, `QL`, and `RL` in an enterprise Knowledge Graph?**  
> Choose **`EL`** for massive class taxonomies (100k+ classes like SNOMED CT) classified with ELK; choose **`QL`** when data must stay in relational SQL databases and be queried virtually via SPARQL-to-SQL rewriting (OBDA/Ontop); choose **`RL`** for triple stores and Python/Spark pipelines materializing Horn rules (`subClassOf`, `inverseOf`, `Symmetric`, `Transitive`).

> [!interview]
> **Why does OWL 2 `QL` forbid `owl:TransitiveProperty`, and how do you work around it?**  
> `QL` guarantees `AC0` query rewriting into flat first-order SQL `JOIN`s, whereas arbitrary-depth transitivity requires recursion (`WITH RECURSIVE`). Either materialize transitive closures in SQL/ETL or switch to **OWL 2 RL**.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question OWL 2 Profiles Quiz](/practice/quizzes/kg-owl2-profiles-el-ql-rl/).

<details>
<summary><strong>1. Why did W3C define <code>EL</code>, <code>QL</code>, and <code>RL</code> profiles?</strong></summary>

To trade some logical expressivity (like unrestricted disjunction and negation) for **fast, predictable polynomial-time reasoning** at scale.
</details>

<details>
<summary><strong>2. Which profile is designed for rule-based engines and triple-store materialization?</strong></summary>

**OWL 2 RL** (Rule Language), which compiles ontology axioms into forward-chaining `IF -> THEN` Horn rules.
</details>

<details>
<summary><strong>3. Which profile is specifically designed for rewriting SPARQL queries into SQL over relational databases?</strong></summary>

**OWL 2 QL** (Query Language), powering Ontology-Based Data Access (OBDA) engines like Ontop.
</details>

---

> [!cheatsheet] OWL 2 Profiles (EL, QL, RL) — Master Cheat Sheet
> ### 1. Profile Selection Matrix
> - **`OWL 2 EL`:** Huge **TBox** taxonomies (100k+ classes, SNOMED CT); keeps `someValuesFrom`, bans `allValuesFrom` & `unionOf`.
> - **`OWL 2 QL`:** Virtual **ABox** in SQL (OBDA/Ontop); rewrites SPARQL → flat SQL `JOIN`s; bans `TransitiveProperty`.
> - **`OWL 2 RL`:** Scalable **ABox** rule materialization (Fuseki/Python); `cax-sco`, `prp-inv`, `prp-symp`, `prp-trp`; bans `unionOf` & `complementOf`.
>
> ### 2. Hybrid Production Pattern
> - **TBox (CI):** Validate small ontology schema with HermiT / ELK.
> - **ABox (ETL):** Materialize inferences with **OWL 2 RL** + validate data quality with **SHACL**.
>
> ### 3. Verification Checklist
> - [ ] Chosen profile matches where scale lives (TBox → `EL`, SQL → `QL`, Triple Store → `RL`)
> - [ ] CI audit rejects `owl:unionOf` / `owl:complementOf` in `RL` ontologies
> - [ ] No `owl:TransitiveProperty` in `QL` ontologies
> - [ ] `RL` materialization is paired with SHACL for closed-world data validation

---

## Guided Project Update
- **Added:** Profile selection note targeting **OWL 2 RL** compatibility for scalable OpenAlex rule materialization.

---

## Summary
1. **OWL 2 DL** = full expressivity (N2EXPTIME-complete); **EL / QL / RL** = polynomial-time scale.
2. **EL** = huge taxonomies; **QL** = SQL rewriting; **RL** = rule engines & triple stores.
3. Combine **OWL 2 RL** materialization in ETL with **SHACL** for data quality gates.

---

## Glossary
- **OWL 2 Profiles (`EL`, `QL`, `RL`):** Standardized syntactic subsets of OWL 2 trading expressive features for tractable polynomial-time reasoning.
- **Materialization:** Pre-computing and storing inferred triples in the graph during ingestion rather than at query time.
- **OBDA (Ontology-Based Data Access):** Exposing relational databases as virtual Knowledge Graphs via query rewriting (OWL 2 QL).

---

## Next Lesson
In [Lesson 6.5: Ontology Engineering in Protégé: Methodologies and Competency Questions](../05-ontology-engineering-in-protege/README.md), you will build our full `ontologies/openalex-ontology.ttl` in Protégé `5.6.9`.

---

## Further Reading
- [OWL 2 Profiles](https://www.w3.org/TR/owl2-profiles/) — W3C Recommendation
- [OWL 2 Web Ontology Language Primer](https://www.w3.org/TR/owl2-primer/) — W3C Recommendation
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — Python RDF graph & rule materialization API
