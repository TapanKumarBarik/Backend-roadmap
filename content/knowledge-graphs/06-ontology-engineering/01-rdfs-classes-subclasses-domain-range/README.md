# 6.1 · RDFS Fundamentals: Classes, Subclasses, `rdfs:domain`, and `rdfs:range`

<!-- hero: hld -->
**Track 06: Ontology Engineering · Lesson 1 of 8** · Prerequisites: [Lesson 4.6: Core Vocabularies](../../04-rdf-and-linked-data/06-core-vocabularies-schema-skos-dc-foaf-provo/README.md)

> [!sixty]
> 1. **RDFS is an inference vocabulary, not a validation gate.** `rdfs:domain` and `rdfs:range` *infer* `rdf:type` triples on subjects and objects—they never reject untyped or mistyped data.
> 2. **Multiple `rdfs:domain`s mean `AND`, not `OR`.** Declaring `onto:name rdfs:domain :Author, :Work` forces every named entity into `:Author ∩ :Work`, polluting the graph.
> 3. **Hierarchies propagate transitively.** `rdfs:subClassOf` and `rdfs:subPropertyOf` let queries for `:Work` or `:authored` automatically include `:JournalArticle` and `:leadAuthored`.
> 4. **Multi-hop closure requires a fixed-point loop.** Because `subPropertyOf` → `domain` → `subClassOf` chain together, compute closure iteratively until no new triples appear.
> 5. **Separate inference from validation.** Use RDFS/OWL for semantic entailment and **SHACL** (`pyshacl`) as the closed-world bouncer at ingestion time.

Every SQL developer who learns **RDFS (RDF Schema)** makes the exact same mistake at least once: they write `:authored rdfs:domain :Author` expecting the database to *reject* a triple if the subject isn't already typed as `:Author`. Instead, RDFS **infers** that the subject *must be* an `:Author`!

Understanding that **RDFS is an inference vocabulary, not a validation gate** is the #1 mental shift in Semantic Web engineering.

---

## Roadmap

After this lesson, you will be able to:
- Define class and property hierarchies in RDF Schema (`rdfs:subClassOf`, `rdfs:subPropertyOf`).
- Explain why `rdfs:domain` and `rdfs:range` infer types rather than reject data.
- Explain from set theory why multiple `rdfs:domain` or `rdfs:range` statements mean intersection (`AND`), not union (`OR`).
- Implement a fixed-point RDFS closure engine in Python (`rdflib 7.6.0`) and spot domain-pollution bugs before they hit production.

> [!key]
> Use RDFS (`rdfs:subClassOf`, `rdfs:subPropertyOf`, `rdfs:domain`, `rdfs:range`) for transitive hierarchy and type **inference**, never as a write-time validation gate—leave shared predicates domain-free and enforce data quality with SHACL.

---

## 1. Why the Old Way Failed vs. Why the New Way Wins

### The Production Failure Story: The "Type-Polluted" OpenAlex Graph
A backend team migrating from PostgreSQL to an RDF triple store wanted to ensure that only `:Author` entities could use `:hasName`, and only `:Work` entities could use `:hasTitle`. Thinking in SQL `CHECK` constraints, they wrote:

```turtle
onto:name rdfs:domain onto:Author .
onto:name rdfs:domain onto:Institution .
onto:name rdfs:domain onto:Work .
```

Two weeks later, their GraphRAG dashboard broke: querying `SELECT ?x WHERE { ?x a onto:Author }` returned **every single paper, university, and journal** in the 5-million-triple graph! Because RDFS treated the three `rdfs:domain` triples as a logical **AND** ($\text{Author} \cap \text{Institution} \cap \text{Work}$) and **inferred** `rdf:type` instead of rejecting untyped nodes, every entity with `onto:name` was silently stamped as an `:Author`, `:Institution`, and `:Work` simultaneously.

### Old Way (SQL Mindset in RDFS) vs. New Way (Inference + SHACL Separation)

| Dimension | **Old Way (Misusing RDFS as Validation)** | **New Way (RDFS for Inference + SHACL for Validation)** |
| :--- | :--- | :--- |
| **Role of `rdfs:domain`** | Assumed to block invalid subjects at write time | Used to **infer** missing `rdf:type` in clean, single-domain hierarchies |
| **Shared Properties (`:name`)** | Given multiple `rdfs:domain`s expecting `OR` | Kept domain-free (`dcterms:title`, `rdfs:label`) or scoped via **SHACL** shapes |
| **Bad Data Handling** | Silently pollutes graph with wrong `rdf:type`s | Rejected at ingestion gate by `pyshacl` before entering the store |
| **Hierarchy Queries** | Application code queries 12 subclasses manually | `rdfs:subClassOf` / `rdfs:subPropertyOf` entailment handles inheritance |

---

## 2. Real-World Analogy & First-Principles Mental Model

### The Club Bouncer vs. The Detective
- **SQL / JSON Schema / SHACL is a Club Bouncer:** If your ID doesn't say `"Author"`, the bouncer blocks you at the door (`400 Bad Request`).
- **RDFS is a Detective:** The detective sees a clue (`oa:ada onto:authored oa:paper_1`) and knows the rule (*"Only `:Author`s `:authored` things"*). Instead of rejecting the clue, the detective deduces a **new fact**: *"Aha! `oa:ada` must be an `:Author`!"*

### Set-Theoretic Intuition (Why Multiple Domains Mean `AND`)
In set theory, `C1 rdfs:subClassOf C2` means $C_1 \subseteq C_2$ (every member of $C_1$ is also in $C_2$). When you write:
- `onto:hasTitle rdfs:domain onto:Work` $\implies \text{Subjects}(\text{hasTitle}) \subseteq \text{Work}$
- `onto:hasTitle rdfs:domain onto:Source` $\implies \text{Subjects}(\text{hasTitle}) \subseteq \text{Source}$

Both rules hold simultaneously, so any subject with `onto:hasTitle` is forced into the **intersection**:

$$\text{Subjects}(\text{hasTitle}) \subseteq \text{Work} \cap \text{Source}$$

That is why multiple `rdfs:domain` (or `rdfs:range`) declarations mean **`AND`**, never `OR`.

---

## 3. Core Concepts & Visual Entailment Flow

### Class & Property Hierarchies
- **`rdfs:Class` & `rdfs:subClassOf`:** Transitive inheritance. If `JournalArticle rdfs:subClassOf Work` and `Work rdfs:subClassOf CreativeArtifact`, then `oa:W1 a JournalArticle` entails both `oa:W1 a Work` and `oa:W1 a CreativeArtifact`.
- **`rdfs:subPropertyOf`:** Transitive property specialization. If `onto:leadAuthored rdfs:subPropertyOf onto:authored` and `oa:ada onto:leadAuthored oa:W1`, then `oa:ada onto:authored oa:W1` is entailed.

### `rdfs:domain` and `rdfs:range` (Inference, NOT Validation!)
- **`rdfs:domain`:** Declares the inferred class of the **Subject** of a property.
- **`rdfs:range`:** Declares the inferred class (or `xsd:` datatype) of the **Object** of a property.

> [!WARNING]
> **RDFS Is Not a Validation Gate:** Adding `rdfs:domain` or `rdfs:range` will **never** reject an untyped or mistyped triple. Instead, a reasoner adds *new* `rdf:type` triples. If you want to reject bad data, use **SHACL** (Module 7).

```mermaid
flowchart TD
  FACT["Explicit Fact:<br/>oa:X :leadAuthored oa:W1"] -->|"rdfs:subPropertyOf"| SUBP["Inferred:<br/>oa:X :authored oa:W1"]
  SUBP -->|"rdfs:domain :Author"| DOM["Inferred:<br/>oa:X a :Author"]
  SUBP -->|"rdfs:range :Work"| RNG["Inferred:<br/>oa:W1 a :Work"]
```

*Caption: One explicit triple triggers property-hierarchy, domain, and range entailments in RDFS.*

> [!model]
> **Detective vs. Bouncer Model:** SHACL/SQL is a **club bouncer** that blocks bad IDs at the door (`400 Bad Request`). RDFS is a **detective** that sees `:leadAuthored` and deduces new `rdf:type` facts—which is why attaching multiple `rdfs:domain`s to `:name` causes the detective to stamp every paper as an `:Author`.

> [!pitfall]
> **Polluting Third-Party Predicates with `rdfs:domain`:** Never add local `rdfs:domain` or `rdfs:range` triples to reused vocabularies like `dcterms:title`, `foaf:name`, or `schema:name`. Doing so forces every external dataset that uses those predicates onto your local classes.

---

## 4. Step-by-Step Runnable Walkthrough: Fixed-Point RDFS Closure (`rdflib 7.6.0`)

In real graphs, one inference triggers another (e.g., `subPropertyOf` -> `domain` -> `subClassOf` -> superclass). A single pass misses multi-hop deductions, so we run a **fixed-point loop** until no new triples are produced:

```python
from rdflib import Graph, Namespace
from rdflib.namespace import RDF, RDFS

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

g = Graph()
# Step 1: Define TBox (class & property hierarchies + domain/range)
g.add((ONTO.JournalArticle, RDFS.subClassOf, ONTO.Work))
g.add((ONTO.Work, RDFS.subClassOf, ONTO.CreativeArtifact))
g.add((ONTO.Author, RDFS.subClassOf, ONTO.Agent))
g.add((ONTO.leadAuthored, RDFS.subPropertyOf, ONTO.authored))
g.add((ONTO.authored, RDFS.domain, ONTO.Author))
g.add((ONTO.authored, RDFS.range, ONTO.Work))

# Step 2: Add minimal ABox facts (notice oa:ada has NO explicit rdf:type!)
g.add((OA.ada, ONTO.leadAuthored, OA.paper_1))
g.add((OA.paper_1, RDF.type, ONTO.JournalArticle))

# Step 3: Fixed-point RDFS closure loop
inferred = Graph()
changed = True
while changed:
    new_triples = set()
    all_triples = g + inferred
    for s, p, o in all_triples:
        # Rule rdfs7: subPropertyOf
        for sup_p in all_triples.objects(p, RDFS.subPropertyOf):
            if (s, sup_p, o) not in all_triples:
                new_triples.add((s, sup_p, o))
        # Rule rdfs2: domain
        for dom in all_triples.objects(p, RDFS.domain):
            if (s, RDF.type, dom) not in all_triples:
                new_triples.add((s, RDF.type, dom))
        # Rule rdfs3: range
        for rng in all_triples.objects(p, RDFS.range):
            if (o, RDF.type, rng) not in all_triples:
                new_triples.add((o, RDF.type, rng))
        # Rule rdfs9: subClassOf
        if p == RDF.type:
            for sup_c in all_triples.objects(o, RDFS.subClassOf):
                if (s, RDF.type, sup_c) not in all_triples:
                    new_triples.add((s, RDF.type, sup_c))
    for t in new_triples:
        inferred.add(t)
    changed = bool(new_triples)

print(f"Inferred {len(inferred)} new triples:")
print(inferred.serialize(format="turtle"))
```

Notice how `oa:ada onto:leadAuthored oa:paper_1` chains through 3 hops:
1. `onto:leadAuthored` $\implies$ `oa:ada onto:authored oa:paper_1`
2. `rdfs:domain` $\implies$ `oa:ada a onto:Author`
3. `rdfs:subClassOf` $\implies$ `oa:ada a onto:Agent` (and `oa:paper_1 a onto:CreativeArtifact`)!

---

## 5. Production Anti-Patterns

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Multiple `rdfs:domain`s for `OR`** | Entities get stamped with *all* listed classes simultaneously (intersection) | Leave `rdfs:domain` off shared properties (`rdfs:label`), or use `owl:unionOf` / SHACL `sh:or` |
| **Using `rdfs:range xsd:integer` as validation** | String literal `"2026"` is accepted without error; queries fail silently | Add a SHACL `sh:datatype xsd:integer` shape at the ingestion gate |
| **Single-pass closure script** | Multi-hop `subPropertyOf` $\to$ `domain` $\to$ `subClassOf` triples are missing | Run a `while changed:` fixed-point loop or use a proper OWL/RDFS reasoner |
| **Over-broad `rdfs:domain` on reused predicates** | Reusing `schema:name` with a custom `rdfs:domain` pollutes external datasets | Never attach local `rdfs:domain` axioms to third-party vocabularies (`dcterms:`, `foaf:`, `schema:`) |

---

## 6. Practice Exercises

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

RDFS interprets multiple `rdfs:domain` triples conjunctively (`AND`), inferring that every entity with `:hasTitle` is simultaneously a `:Work` **and** a `:Source`.

</details>

### Hard: Multi-Hop Property + Class Closure
Given `:fundedLeadAuthored rdfs:subPropertyOf :authored`, `:authored rdfs:domain :Author`, and `:Author rdfs:subClassOf :Person`, trace all triples inferred from `oa:ada :fundedLeadAuthored oa:w1`.

<details>
<summary>Show Solution</summary>

1. `oa:ada :authored oa:w1` (via `rdfs:subPropertyOf`)
2. `oa:ada a :Author` (via `rdfs:domain`)
3. `oa:ada a :Person` (via `rdfs:subClassOf`)

</details>

### Architecture (2-Minute Interview Answer): RDFS vs. SHACL
*"Our data team added `rdfs:domain` and `rdfs:range` to our ontology, but bad records are still entering the Knowledge Graph. Why, and how do you fix the architecture?"*

<details>
<summary>Show Solution</summary>

**2-Minute Answer:** RDFS is an **inference vocabulary operating under the Open World Assumption**, not a validation gate. When a triple arrives whose subject lacks `rdf:type :Author`, RDFS does not reject it—it infers `rdf:type :Author` as a new fact, which can even mask data bugs or pollute classes if multiple domains are used. To enforce data quality, we separate concerns: keep RDFS/OWL for **semantic inference and hierarchy traversal**, and add a **Closed-World SHACL validation gate** (`pyshacl`) in the ETL pipeline before writing triples to the triple store so malformed or mistyped records are rejected immediately with actionable violation reports.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Multi-Hop RDFS Closure (`subPropertyOf` → `domain`/`range` → `subClassOf`)**
>
> Given this input Turtle graph:
> ```turtle
> @prefix onto: <https://kg.example.org/openalex/ontology#> .
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
>
> onto:JournalArticle rdfs:subClassOf onto:Work .
> onto:Author rdfs:subClassOf onto:Agent .
> onto:leadAuthored rdfs:subPropertyOf onto:authored .
> onto:authored rdfs:domain onto:Author ; rdfs:range onto:Work .
>
> oa:ada onto:leadAuthored oa:W1 .
> oa:W1 a onto:JournalArticle .
> ```
> List all new `rdf:type` and `onto:authored` triples inferred after running fixed-point RDFS closure.
>
> **Expected Output (Inferred Triples):**
> ```turtle
> oa:ada onto:authored oa:W1 .
> oa:ada a onto:Author, onto:Agent .
> oa:W1 a onto:Work .
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> **Pass 1:**
> - Rule `rdfs7` (`subPropertyOf`): `oa:ada onto:leadAuthored oa:W1` entails `oa:ada onto:authored oa:W1`.
> - Rule `rdfs9` (`subClassOf`): `oa:W1 a onto:JournalArticle` entails `oa:W1 a onto:Work`.
>
> **Pass 2:**
> - Rule `rdfs2` (`domain`): `oa:ada onto:authored oa:W1` entails `oa:ada a onto:Author`.
>
> **Pass 3:**
> - Rule `rdfs9` (`subClassOf`): `oa:ada a onto:Author` entails `oa:ada a onto:Agent`.
>
> **Why it works:** RDFS rules chain across passes—a single pass would miss `oa:ada a onto:Agent` because `oa:ada a onto:Author` wasn't known until Pass 2.
>
> </details>

> [!exercise]
> **Lab 2: Safe Shared Predicate Modeling Without Domain Pollution**
>
> You want both `onto:Author` and `onto:Work` to carry `onto:displayLabel` without forcing every entity into `onto:Author ∩ onto:Work`. Write the corrected Turtle TBox + instance triples.
>
> **Expected Output (Consistent Types):**
> ```text
> oa:ada a onto:Author (NOT onto:Work)
> oa:W1  a onto:Work   (NOT onto:Author)
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```turtle
> @prefix onto: <https://kg.example.org/openalex/ontology#> .
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
> @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
>
> onto:displayLabel a rdf:Property ;
>     rdfs:range rdfs:Literal .
>
> oa:ada a onto:Author ; onto:displayLabel "Ada Lovelace" .
> oa:W1  a onto:Work   ; onto:displayLabel "GraphRAG Survey" .
> ```
>
> **Why it works:** Leaving `rdfs:domain` off shared properties like `onto:displayLabel` (or using `rdfs:label` / `dcterms:title`) avoids intersecting `onto:Author` and `onto:Work`. Use SHACL shapes when you need write-time validation.
>
> </details>

### Spot the Bug Challenge

A team added `rdfs:domain` rules hoping to restrict `onto:name` to Authors OR Institutions, and to reject string years on `onto:pubYear`. Instead, every query for `?x a onto:Author` returned Universities, and `"twenty-twenty-five"` was accepted silently:

```turtle
onto:name rdfs:domain onto:Author .
onto:name rdfs:domain onto:Institution .
onto:pubYear rdfs:range xsd:integer .

oa:MIT onto:name "MIT" .
oa:W1 onto:pubYear "twenty-twenty-five" .
```

<details>
<summary>Fix &amp; Root Cause</summary>

```turtle
# 1. Remove multiple rdfs:domain declarations from shared predicates
onto:name a rdf:Property ; rdfs:range rdfs:Literal .

# 2. Validate datatypes and allowed classes at ingestion with SHACL (Module 7),
#    rather than expecting RDFS to reject bad triples.
```

**Root cause (2 bugs):**
1. Multiple `rdfs:domain` statements mean **intersection (`AND`)**, not `OR`—so `oa:MIT` was inferred as *both* `onto:Institution` and `onto:Author`.
2. `rdfs:range xsd:integer` is an inference hint, not a closed-world datatype validator; RDFS never rejects `"twenty-twenty-five"`.

</details>

### What Breaks at 10x Scale? & Trace

At 10x scale (5M+ triples), attaching a single accidental `rdfs:domain` to a high-frequency predicate like `dcterms:title` or `onto:name` causes **graph-wide type pollution** during materialization—turning 100k `Author` queries into 5M-row scans.

```mermaid
flowchart TD
  D["onto:name rdfs:domain onto:Author, onto:Work"] -->|"1M works + 500k authors"| INF["RDFS Closure Materializes<br/>1.5M triples of (?x a onto:Author)"]
  INF --> POLL["Every Work Pollutes Author Queries"]
```

**Execution Trace:**
1. ETL ingests 1M works with `onto:name`.
2. Reasoner applies `rdfs2` (`domain`) to every `onto:name` triple.
3. 1M new `(?work, rdf:type, onto:Author)` triples are materialized, corrupting author analytics and inflating index size.
4. **Fix:** Keep shared predicates domain-free and enforce type/datatype constraints with SHACL.

### When to Use vs. When NOT to Use

| RDFS Feature | When to Use | When NOT to Use | Anti-Pattern |
| :--- | :--- | :--- | :--- |
| **`rdfs:subClassOf`** | Clean, transitive `is-a` class taxonomies | Modeling part-whole (`hasPart`) relationships | Confusing `rdfs:subClassOf` with `rdf:type` |
| **`rdfs:subPropertyOf`** | Rolling up specialized edges (`leadAuthored` → `authored`) | Unrelated predicates with different semantics | Single-pass materialization that misses multi-hop chains |
| **`rdfs:domain` / `range`** | Inferring missing types on dedicated domain predicates | Write-time validation or `OR` union typing | Multiple `rdfs:domain` triples expecting `OR`, or polluting `schema:name` |

### Explain Out Loud in 60s (Active Recall)

1. **Why is RDFS described as a "detective" rather than a "club bouncer"?**
   <details>
   <summary>Model Answer</summary>
   A bouncer (like SQL `CHECK` or SHACL) rejects invalid data at write time. RDFS is a detective: when it sees `oa:ada onto:authored oa:W1` and `onto:authored rdfs:domain onto:Author`, it *infers* `oa:ada a onto:Author` instead of rejecting the triple.
   </details>

2. **Why do two `rdfs:domain` triples on the same property mean `AND` instead of `OR`?**
   <details>
   <summary>Model Answer</summary>
   Each `rdfs:domain` axiom asserts a subset rule ($\text{Subjects}(p) \subseteq C_1$ and $\text{Subjects}(p) \subseteq C_2$). Because both axioms hold simultaneously, any subject using $p$ must belong to their intersection $C_1 \cap C_2$.
   </details>

3. **Why does RDFS closure require a fixed-point (`while changed`) loop?**
   <details>
   <summary>Model Answer</summary>
   Inference rules chain together: `rdfs:subPropertyOf` can produce a new predicate triple, which triggers `rdfs:domain`, which produces an `rdf:type` triple, which then triggers `rdfs:subClassOf`. A single pass misses downstream deductions.
   </details>

---

## Interview questions

> [!interview]
> **Why did adding three `rdfs:domain` triples to `onto:name` (`Author`, `Institution`, `Work`) cause every paper to appear in `SELECT ?x WHERE { ?x a onto:Author }`?**  
> RDFS is an inference vocabulary, not a validation gate, and multiple `rdfs:domain` axioms are conjunctive (`AND`, intersection). Every entity with `onto:name` was inferred to belong to `Author ∩ Institution ∩ Work`. Keep shared properties domain-free (or use `owl:unionOf` / SHACL `sh:or`).

> [!interview]
> **How do RDFS `rdfs:domain`/`rdfs:range` differ from SHACL shapes?**  
> RDFS operates under the Open World Assumption to **infer** missing `rdf:type` triples. SHACL operates under a closed-world validation model to **reject** triples that lack required types, datatypes, or cardinalities at ingestion time.

> [!interview]
> **Why does an RDFS materializer need a `while changed:` fixed-point loop rather than a single pass?**  
> Entailment rules trigger each other in chains—for example, `rdfs:subPropertyOf` (rdfs7) produces `:authored`, which triggers `rdfs:domain` (rdfs2) to produce `a :Author`, which triggers `rdfs:subClassOf` (rdfs9) to produce `a :Agent`. You must iterate until a pass yields zero new triples.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question RDFS Fundamentals Quiz](/practice/quizzes/kg-rdfs-classes-subclasses-domain-range/).

<details>
<summary><strong>1. What does <code>:authored rdfs:domain :Author</code> do when <code>oa:X :authored oa:W1</code> is asserted?</strong></summary>

It **infers `oa:X a :Author`** — RDFS deduces the subject's type rather than rejecting untyped data.
</details>

<details>
<summary><strong>2. How does RDFS interpret two <code>rdfs:domain</code> statements on the same property?</strong></summary>

**Intersection (`AND`)** — the subject is inferred to belong to *both* classes simultaneously.
</details>

<details>
<summary><strong>3. Which standard should you use when you want closed-world validation instead of type inference?</strong></summary>

**SHACL** (covered in Module 7), which validates graphs at ingestion and returns violation reports.
</details>

---

> [!cheatsheet] RDFS Fundamentals — Master Cheat Sheet
> ### 1. Core RDFS Entailment Rules
> - **`rdfs:subClassOf` (`rdfs9`):** `(x a C1) ∧ (C1 subClassOf C2) ⇒ (x a C2)`
> - **`rdfs:subPropertyOf` (`rdfs7`):** `(x p1 y) ∧ (p1 subPropertyOf p2) ⇒ (x p2 y)`
> - **`rdfs:domain` (`rdfs2`):** `(x p y) ∧ (p domain D) ⇒ (x a D)`
> - **`rdfs:range` (`rdfs3`):** `(x p y) ∧ (p range R) ⇒ (y a R)`
>
> ### 2. Set-Theoretic Guardrails
> - Multiple `rdfs:domain`s = **Intersection (`AND`)**, never Union (`OR`).
> - RDFS = **Inference** (Open World); SHACL = **Validation** (Closed World).
>
> ### 3. Verification Checklist
> - [ ] Shared predicates (`name`, `title`, `label`) have no `rdfs:domain` pollution
> - [ ] Third-party vocabularies (`dcterms:`, `foaf:`, `schema:`) are never given local `rdfs:domain`s
> - [ ] Closure scripts iterate in a `while changed:` fixed-point loop
> - [ ] Ingestion pipelines pair RDFS/OWL with SHACL (`pyshacl`) for data quality gates

---

## Guided Project Update
- **Added:** RDFS class/property hierarchy rules and multiple-domain guardrail for `ontologies/openalex-ontology.ttl`.

---

## Summary
1. `rdfs:subClassOf` and `rdfs:subPropertyOf` build transitive hierarchies with automatic inheritance.
2. `rdfs:domain` and `rdfs:range` **infer** types—they do **not** validate or reject bad data.
3. Multiple `rdfs:domain` triples mean `AND` (intersection), not `OR`.

---

## Glossary
- **RDFS (RDF Schema):** W3C's foundational schema vocabulary (`rdfs:Class`, `rdfs:subClassOf`, `rdfs:domain`, `rdfs:range`) providing basic class/property hierarchy inference.
- **`rdfs:domain` / `rdfs:range`:** RDFS predicates specifying the inferred class of a property's Subject (`domain`) and Object (`range`).
- **Fixed-Point Closure:** Iteratively applying inference rules until no new triples can be derived.

---

## Next Lesson
In [Lesson 6.2: OWL 2 Core: Classes, Individuals, Object/Datatype Properties, and Characteristics](../02-owl2-core-classes-properties-axioms/README.md), you will add rich algebraic property axioms (`Symmetric`, `Transitive`, `Functional`, `InverseOf`).

---

## Further Reading
- [RDF Schema 1.1](https://www.w3.org/TR/rdf-schema/) — W3C Recommendation
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/) — How OWL 2 extends RDFS
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — Python RDF & RDFS graph API
