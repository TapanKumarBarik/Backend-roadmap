# Lesson 7.1: Open World Assumption (OWA) vs. Closed World Assumption (CWA)

<!-- hero: hld -->
**Track 07: Reasoning and Validation · Lesson 1 of 7** · Prerequisites: [Module 6 (Lessons 6.1–6.8)](../../06-ontology-engineering/08-module-6-review-and-quiz/README.md) · ~35 minutes · Intermediate

> [!sixty]
> 1. **OWL uses the Open World Assumption (OWA).** A missing triple (`:title`) means *unknown*, not *false*—so `owl:minCardinality 1` will never reject an untitled paper.
> 2. **SQL, Pydantic, and SHACL use the Closed World Assumption (CWA).** Anything missing from the dataset is treated as invalid, so `sh:minCount 1` immediately flags a `sh:Violation`.
> 3. **OWL also uses the Non-Unique Name Assumption (Non-UNA).** Two different IRIs (`oa:grant_A`, `oa:grant_B`) on an `owl:FunctionalProperty` silently merge via `owl:sameAs` unless `owl:differentFrom` or `owl:AllDifferent` is declared.
> 4. **Pair OWL for inference with SHACL for validation.** Run `pyshacl` at the ingestion gate to block bad data, and run OWL/RL rules to materialize inferred types and inverse links.
> 5. **Never ignore `pyshacl` violation reports in ETL.** Assert `conforms` (or quarantine failing `focusNode`s) before loading triples into Fuseki or Neo4j.

## Roadmap

Understanding why OWL reasoners refuse to complain about missing data—and why they silently merge IRIs—is the foundation for designing reliable Knowledge Graph pipelines.

After this lesson you will be able to:
- Contrast the **Open World Assumption (OWA)** in RDFS/OWL with the **Closed World Assumption (CWA)** in SQL/SHACL.
- Explain the **Non-Unique Name Assumption (Non-UNA)** and how functional properties trigger silent `owl:sameAs` merges.
- Demonstrate in Python (`rdflib 7.6.0` + `pyshacl 0.40.2`) how incomplete data passes OWL untouched while failing SHACL.

> [!key]
> OWL assumes an open, incomplete web (missing facts are *unknown*, distinct IRIs may refer to the same entity), whereas SHACL assumes a closed local dataset—so production KGs use SHACL to gate data quality and OWL to infer new facts.

---

Imagine you insert a brand-new `:JournalArticle` into your OWL ontology, leave out its `:title` and `:hasDOI`, and hit **Run Reasoner** in Protégé expecting a big red error: *"Missing required title!"*

Instead, Protégé smiles and says: **Consistent. 0 errors.**

Why? Because SQL databases and JSON schemas live in a **Closed World** (*"If it's not in the table, it's false or missing—reject it!"*), whereas OWL ontologies live in an **Open World** (*"If it's not in the file yet, maybe someone else on the Web knows it!"*).

Understanding **OWA vs. CWA**—and **Unique Name Assumption (UNA) vs. Non-UNA**—is the single most important mental model in Knowledge Graph engineering. It explains why you need **OWL** for *inference* and **SHACL** for *validation*.

---

## 1. Why the Old Way Failed vs. Why the New Way Wins

### The Production Failure Story: The Silent Grant Merger & Missing Titles
An academic analytics startup built their ingestion pipeline around an OWL ontology with two rules:
1. `:JournalArticle rdfs:subClassOf [ a owl:Restriction ; owl:onProperty :title ; owl:minCardinality 1 ]`
2. `:primaryGrant a owl:FunctionalProperty`

They assumed the OWL reasoner would reject untitled papers and reject papers linked to two grants. Instead, **both bugs slipped straight into production**:
- 14,000 scraped preprints had **no `:title`**, yet the OWL reasoner marked them `Consistent` because under OWA, a title *might exist somewhere else on the Web*.
- 300 papers had two different grant IRIs (`oa:grant_NSF` and `oa:grant_NIH`), and instead of raising an error, the OWL reasoner **silently merged NSF and NIH into the same entity** (`oa:grant_NSF owl:sameAs oa:grant_NIH`) because of **Non-UNA**!

### Old Way (OWL Alone for Everything) vs. New Way (OWL for Inference + SHACL for Validation)

| Dimension | **Old Way (OWL Alone)** | **New Way (OWL + SHACL Dual-Layer)** |
| :--- | :--- | :--- |
| **Missing Required Field (`:title`)** | Treated as *Unknown* $\to$ **0 errors** | Caught by SHACL `sh:minCount 1` $\to$ **400 / Violation** |
| **2 Values on Functional Property** | Silently infers `A owl:sameAs B` (Non-UNA) | Caught by SHACL `sh:maxCount 1` $\to$ **Violation** |
| **Inferring New Facts** | Strong (`subClassOf`, `inverseOf`, `Transitive`) | SHACL validates; OWL/RL infers |
| **Production Reliability** | Silent data corruption & missing fields | Strict ETL contract + clean semantic inference |

---

## 2. Real-World Analogy & First-Principles Mental Model

### The Airline Manifest vs. The World Census
- **Closed World (Airline Boarding Manifest):** If your name is not on the flight manifest, the gate agent treats `"On the flight?"` as **False** and denies boarding. SQL, JSON Schema, Pydantic, and **SHACL** work like this.
- **Open World (World Census / Wikipedia):** If a researcher's biography page doesn't list a `birthPlace`, nobody concludes *"This person was born nowhere!"* You conclude **`birthPlace` is simply unknown so far**—another dataset on the Web might supply it tomorrow!

### OWA vs. CWA Side by Side

| Question | **Closed World Assumption (CWA)** | **Open World Assumption (OWA)** |
| :--- | :--- | :--- |
| **Used By** | SQL, Pydantic, JSON Schema, **SHACL** | **RDFS**, **OWL 2**, Description Logics |
| **Missing Triple Means...** | **False / Invalid** (data is missing!) | **Unknown** (may exist elsewhere on the Web) |
| **Effect of `minCardinality 1` on `:title`** | Rejects any `:Work` without a `:title` | Infers a `:title` *must exist somewhere*—no error! |
| **Best Used For** | ETL quality gates, API contracts, CI/CD checks | Integrating incomplete data, inferring new facts |

```mermaid
flowchart TD
    DATA["oa:paper_1 a :JournalArticle<br/>(no :title triple)"] --> OWA["OWL Reasoner (OWA)"]
    DATA --> CWA["SHACL Validator (CWA)"]
    OWA -->|"Missing = Unknown"| OK["Consistent<br/>(No Error!)"]
    CWA -->|"Missing = Violation"| ERR["sh:Violation:<br/>minCount 1 failed!"]
```

<!-- play: kg-owa-cwa -->

> [!model]
> Think of **CWA vs. OWA** as a **Boarding Manifest vs. World Census**: an airline gate agent denies boarding if your name isn't on the manifest (CWA), whereas a census researcher seeing a blank `birthPlace` assumes it's simply unrecorded so far (OWA).

---

## 3. The Second Surprise: Non-Unique Name Assumption (Non-UNA)

In SQL or Python, two different primary keys (`"grant_A"` and `"grant_B"`) always refer to two different rows.

In **OWL 2**, the **Non-Unique Name Assumption (Non-UNA)** applies: **two different IRIs might actually refer to the same real-world entity** unless you explicitly say they are `owl:differentFrom`!

Suppose `:primaryGrant` is an `owl:FunctionalProperty` (at most 1 value), and you accidentally link `oa:paper_1` to two *different* grant IRIs:
- Under **UNA** (SQL/SHACL `sh:maxCount 1`): Error! A functional property cannot have two distinct values.
- Under **Non-UNA** (OWL): The reasoner **merges** them and infers `oa:grant_A owl:sameAs oa:grant_B`! It only throws an inconsistency if `oa:grant_A owl:differentFrom oa:grant_B` (or `owl:AllDifferent`) was also asserted.

> [!WARNING]
> **Never Use OWL Axioms as Data-Quality Validators:** An OWL reasoner will silently accept missing fields (OWA) and silently merge distinct IRIs on functional object properties (Non-UNA). Always pair your OWL ontology with **SHACL** (`pyshacl`) for closed-world data validation!

> [!pitfall]
> **The Functional-Property Silent Merge:** Declaring `:primaryGrant a owl:FunctionalProperty` without `owl:AllDifferent` does *not* reject a paper linked to `oa:grant_A` and `oa:grant_B`—it silently infers `oa:grant_A owl:sameAs oa:grant_B`! Use SHACL `sh:maxCount 1` to reject it at ingest.

---

## 4. Step-by-Step Runnable Walkthrough (`rdflib 7.6.0` + `pyshacl 0.40.2`)

Let's run a Python script showing how an incomplete `:JournalArticle` (missing `:title`) and a multi-grant conflict pass basic RDFS/OWL untouched, while `pyshacl` immediately catches both violations under CWA:

```python
from rdflib import Graph
from pyshacl import validate

data_ttl = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix oa: <https://kg.example.org/openalex/> .

# Missing :title AND two :primaryGrant values!
oa:paper_1 a :JournalArticle ;
    :primaryGrant oa:grant_A, oa:grant_B .
"""

shapes_ttl = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix sh: <http://www.w3.org/ns/shacl#> .

:WorkShape a sh:NodeShape ;
    sh:targetClass :JournalArticle ;
    sh:property [
        sh:path :title ;
        sh:minCount 1 ;
        sh:message "Every JournalArticle must have at least one :title." ;
    ] ;
    sh:property [
        sh:path :primaryGrant ;
        sh:maxCount 1 ;
        sh:message "A JournalArticle can have at most one :primaryGrant." ;
    ] .
"""

data_graph = Graph().parse(data=data_ttl, format="turtle")
shapes_graph = Graph().parse(data=shapes_ttl, format="turtle")

conforms, results_graph, results_text = validate(data_graph, shacl_graph=shapes_graph)
print("SHACL Conforms?", conforms)
print(results_text)
```

**Output:**
```text
SHACL Conforms? False
Validation Report
Conforms: False
Results (2):
Constraint Violation in MinCountConstraintComponent:
  Focus Node: oa:paper_1
  Result Path: :title
  Message: Every JournalArticle must have at least one :title.
Constraint Violation in MaxCountConstraintComponent:
  Focus Node: oa:paper_1
  Result Path: :primaryGrant
  Message: A JournalArticle can have at most one :primaryGrant.
```

---

## 5. Quiz

Test your understanding with these 5 quick questions, or take the full [16-question OWA vs. CWA Quiz](/practice/quizzes/kg-owa-cwa/).

<details>
<summary><strong>1. Under the Open World Assumption (OWA), what does a missing `:title` triple on `oa:paper_1` mean?</strong></summary>

The title is currently unknown—it might exist in another dataset on the Web—so OWL does not treat it as a validation error.
</details>

<details>
<summary><strong>2. Under Non-UNA in OWL, what happens when `:primaryGrant` (`owl:FunctionalProperty`) has two distinct IRIs `oa:g1` and `oa:g2`?</strong></summary>

Unless `owl:differentFrom` (or `owl:AllDifferent`) is asserted, the OWL reasoner infers `oa:g1 owl:sameAs oa:g2` rather than throwing an error.
</details>

<details>
<summary><strong>3. Which W3C standard enforces Closed-World data quality gates on RDF graphs?</strong></summary>

**SHACL** (Shapes Constraint Language), executed in Python with `pyshacl`.
</details>

<details>
<summary><strong>4. Why does `owl:minCardinality 1` on `:title` fail to catch untitled papers in an ETL pipeline?</strong></summary>

Because OWL interprets `owl:minCardinality 1` under OWA: it assumes a `:title` triple exists somewhere even if it is absent from the current file.
</details>

<details>
<summary><strong>5. How do you enforce both `minCount 1` on `:title` and `maxCount 1` on `:primaryGrant` under CWA?</strong></summary>

Define a SHACL `sh:NodeShape` targeting `:JournalArticle` with `sh:property [ sh:path :title ; sh:minCount 1 ]` and `sh:property [ sh:path :primaryGrant ; sh:maxCount 1 ]`.
</details>

---

## 6. Production Anti-Patterns

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Using `owl:minCardinality 1` to require fields** | Records with missing titles/DOIs pass CI with 0 errors | Enforce required fields with SHACL `sh:minCount 1` |
| **Omitting `owl:AllDifferent` on controlled IRIs** | Functional property bugs trigger silent `owl:sameAs` merges | Add `owl:AllDifferent` on curated entities + SHACL `sh:maxCount 1` |
| **Conflating validation with inference** | Teams disable OWL reasoning to stop "weird" merges, losing hierarchy traversal | Keep OWL/RDFS for inference, run `pyshacl` as a separate CWA gate |
| **Ignoring `sh:Violation` reports in ETL** | Broken triples still enter Fuseki/Neo4j | Fail the ETL batch (`assert conforms`) whenever `pyshacl` returns `False` |

---

## 6. Practice Exercises

### Easy: OWA or CWA?
A hospital database checks whether every admitted patient has a recorded blood type before surgery. Should that check use **OWA** or **CWA**? Why?

<details>
<summary>Show Solution</summary>

**CWA (SHACL / application validation).** A missing blood type must be flagged as an immediate validation error, not treated as *"maybe it exists somewhere else on the Web."*

</details>

### Medium: Non-UNA Merge Trap
`:publishedIn` is declared `owl:FunctionalProperty`. Data says `oa:w1 :publishedIn oa:nature` and `oa:w1 :publishedIn oa:science`. Without `owl:differentFrom`, what does an OWL reasoner infer?

<details>
<summary>Show Solution</summary>

Because of the **Non-Unique Name Assumption**, the reasoner infers `oa:nature owl:sameAs oa:science` instead of raising an error!

</details>

### Hard: Fix the Silent Merge & Add CWA Gate
Write (1) the OWL Turtle axiom that turns Exercise 2 into a logical inconsistency, and (2) the SHACL property constraint that rejects `oa:w1` under CWA.

<details>
<summary>Show Solution</summary>

1. **OWL (`owl:differentFrom`):**
```turtle
oa:nature owl:differentFrom oa:science .
```
2. **SHACL (`sh:maxCount 1`):**
```turtle
:WorkShape a sh:NodeShape ;
    sh:targetClass :Work ;
    sh:property [ sh:path :publishedIn ; sh:maxCount 1 ] .
```

</details>

### Architecture (2-Minute Interview Answer): Why OWL + SHACL Together?
*"Why do Knowledge Graph architectures need both OWL and SHACL instead of just picking one?"*

<details>
<summary>Show Solution</summary>

**2-Minute Answer:** OWL and SHACL solve opposite problems because they make opposite logical assumptions. **OWL** operates under the **Open World Assumption (OWA)** and **Non-Unique Name Assumption (Non-UNA)**—it excels at integrating incomplete datasets and inferring new facts (`subClassOf`, `inverseOf`, defined classes), but it will never complain about missing fields. **SHACL** operates under the **Closed World Assumption (CWA)** and **Unique Name Assumption**—it excels at enforcing strict ETL data-quality contracts (`sh:minCount`, `sh:maxCount`, `sh:datatype`, `sh:sparql`). In production, we run **SHACL** as the ingestion gatekeeper to reject bad data, and **OWL/RDFS** to materialize semantic inferences.

</details>

---

## Summary
- **OWA (OWL/RDFS)** treats missing facts as *unknown* and uses **Non-UNA** (`owl:sameAs` merging).
- **CWA (SQL/SHACL)** treats missing facts as *invalid* and enforces **UNA** by default.
- Production Knowledge Graphs use **OWL for inference** and **SHACL for validation** together.

---

## Glossary
- **Open World Assumption (OWA):** The logical assumption that an unstated fact is *unknown*, not false.
- **Closed World Assumption (CWA):** The assumption that any fact not present in the dataset is false or missing.
- **Non-Unique Name Assumption (Non-UNA):** The OWL principle that two distinct IRIs may refer to the same real-world entity unless declared `owl:differentFrom`.

---

## Interview questions

> [!interview]
> **Why doesn't `owl:minCardinality 1` reject records with missing fields?**  
> OWL operates under the **Open World Assumption (OWA)**: if `:title` is missing from your graph, the reasoner assumes a `:title` *exists somewhere else* and reports the graph as consistent. Use SHACL `sh:minCount 1` (CWA) to reject missing fields.

> [!interview]
> **What is the Non-Unique Name Assumption (Non-UNA), and how can it cause silent data corruption?**  
> Under Non-UNA, OWL does not assume two different IRIs (`oa:grant_A` and `oa:grant_B`) are distinct entities. If a paper has two values on an `owl:FunctionalProperty` like `:primaryGrant`, an OWL reasoner silently infers `oa:grant_A owl:sameAs oa:grant_B` instead of raising an error, unless `owl:differentFrom` or `owl:AllDifferent` is asserted.

> [!interview]
> **How do OWL and SHACL work together in a production Knowledge Graph pipeline?**  
> **SHACL** (`pyshacl`) acts as the closed-world ingestion gatekeeper—blocking missing fields, bad datatypes, and excess cardinalities before data enters the store. **OWL/RDFS** runs as the open-world inference layer to materialize class hierarchies, inverses, and defined classes like `:FundedWork`.

---

## One-Page Master Cheat Sheet

> [!cheatsheet] OWA vs. CWA & Non-UNA — Master Cheat Sheet
> ### 1. OWA vs. CWA
> - **OWA (RDFS, OWL 2):** Missing triple = *Unknown*. `owl:minCardinality 1` infers existence, never rejects.
> - **CWA (SQL, Pydantic, SHACL):** Missing triple = *Invalid*. `sh:minCount 1` emits `sh:Violation`.
>
> ### 2. UNA vs. Non-UNA
> - **Non-UNA (OWL):** Distinct IRIs can denote the same entity; `owl:FunctionalProperty` with 2 values infers `owl:sameAs` unless `owl:differentFrom` / `owl:AllDifferent` is present.
> - **UNA (SHACL):** Distinct IRIs count as distinct values; `sh:maxCount 1` flags a violation.
>
> ### 3. Dual-Layer Architecture Checklist
> - [ ] Use **SHACL (`pyshacl`)** for ETL quality gates (`sh:minCount`, `sh:maxCount`)
> - [ ] Use **OWL/RDFS** for semantic inference (`subClassOf`, `inverseOf`, defined classes)
> - [ ] Assert `owl:AllDifferent` on curated controlled-vocabulary IRIs if using functional object properties

---

---

## Practice Labs & Active Recall

### Guided Lab 1: Observe OWA vs. CWA on the Same `:JournalArticle`
> [!exercise]
> **Goal:** Run `pyshacl` on an untitled `:JournalArticle` and verify why OWL accepts it while SHACL flags a `MinCountConstraintComponent` violation.
>
> **Input (Turtle):**
> ```turtle
> @prefix :   <https://kg.example.org/openalex/ontology#> .
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix sh: <http://www.w3.org/ns/shacl#> .
>
> oa:paper_42 a :JournalArticle .
>
> :ArticleShape a sh:NodeShape ;
>     sh:targetClass :JournalArticle ;
>     sh:property [ sh:path :title ; sh:minCount 1 ; sh:message "Missing :title" ] .
> ```
>
> **Expected Output:**
> ```text
> Conforms: False | Violation: Missing :title on oa:paper_42
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph
> from pyshacl import validate
>
> conforms, _, report = validate(
>     Graph().parse(data=data_ttl, format="turtle"),
>     shacl_graph=Graph().parse(data=shapes_ttl, format="turtle"),
> )
> assert not conforms
> print(report)
> ```
>
> **Why it works:** OWL treats a missing `:title` as *unknown* (OWA), whereas SHACL evaluates `sh:minCount 1` against the closed graph in hand (CWA) and immediately emits `sh:Violation`.
>
> </details>

### Guided Lab 2: Trigger & Block a Non-UNA `owl:sameAs` Merge
> [!exercise]
> **Goal:** Given `:primaryGrant a owl:FunctionalProperty` and `oa:paper_1 :primaryGrant oa:grant_A, oa:grant_B`, add (1) the OWL axiom that exposes the conflict and (2) the SHACL constraint that rejects it at ingest.
>
> **Input (Turtle):**
> ```turtle
> @prefix :   <https://kg.example.org/openalex/ontology#> .
> @prefix oa: <https://kg.example.org/openalex/> .
>
> oa:paper_1 :primaryGrant oa:grant_A, oa:grant_B .
> ```
>
> **Expected Output:**
> - OWL with `owl:differentFrom`: **Inconsistent** (instead of silent `owl:sameAs`).
> - SHACL with `sh:maxCount 1`: **`conforms = False`** (`MaxCountConstraintComponent`).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```turtle
> # 1. OWL (exposes conflict instead of silent merge)
> oa:grant_A owl:differentFrom oa:grant_B .
>
> # 2. SHACL (CWA ingest gate)
> :PaperGrantShape a sh:NodeShape ;
>     sh:targetSubjectsOf :primaryGrant ;
>     sh:property [ sh:path :primaryGrant ; sh:maxCount 1 ] .
> ```
>
> **Why it works:** Under Non-UNA, OWL merges `oa:grant_A` and `oa:grant_B` via `owl:sameAs` unless `owl:differentFrom` forbids it. SHACL uses UNA by default, so two distinct IRIs immediately violate `sh:maxCount 1`.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** A team adds `owl:minCardinality 1` on `:title` in `openalex-ontology.ttl` and skips SHACL, expecting their CI pipeline to reject untitled papers. Why does `oa:paper_bad a :JournalArticle .` pass HermiT with **0 errors**?
> ```turtle
> :JournalArticle rdfs:subClassOf [
>     a owl:Restriction ;
>     owl:onProperty :title ;
>     owl:minCardinality 1
> ] .
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> **Bug:** Under OWA, `owl:minCardinality 1` means *"every `:JournalArticle` has a `:title` somewhere in the universe"*—not *"reject this file if `:title` is absent."*
>
> **Fix:** Keep OWL for inference and add a SHACL shape (`sh:minCount 1` on `:title`) executed via `pyshacl` at the ETL/CI gate.
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (1,000 triples):** Running `pyshacl` with `inference="owlrl"` on every batch hides OWA/CWA boundaries and finishes in ~200 ms.
- **At 10x–100x (100,000+ triples):**
  - **Non-UNA `owl:sameAs` explosion:** If a functional property bug triggers `owl:sameAs` merges across 10,000 entities, OWL 2 RL `sameAs` closure squares the number of inferred triples ($O(N^2)$ clique), blowing up memory and query latency.
  - **Calling `pyshacl(..., inference="owlrl")` per request:** Takes **multiple seconds to tens of seconds** on 100k triples.
- **Trace:** `FunctionalProperty bug` -> `Silent owl:sameAs clique` -> `OWL-RL materialization O(N^2)` -> `Memory spike & slow SHACL gate`.
- **Fix:** Gate incoming batches with SHACL (`sh:maxCount 1`, `inference="rdfs"` or `"none"`) *before* OWL materialization so bad multi-valued functional links never enter the inference engine.

```mermaid
flowchart LR
    ING["Raw Batch (100k triples)"] -->|"1. CWA Gate (UNA)"| SH["SHACL sh:minCount / sh:maxCount"]
    SH -->|"Fail"| DLQ["Quarantine (dead_letter.ttl)"]
    SH -->|"Pass"| OWL["2. OWL/RL Materialization (OWA)"]
```

### When to Use vs. When NOT to Use

| Use Case | Use **OWA (OWL)** or **CWA (SHACL)**? | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Rejecting missing required fields (`:title`, `:hasDOI`) | **CWA (SHACL `sh:minCount 1`)** | Using `owl:minCardinality 1` as a validator |
| Inferring `:FundedWork` or `owl:inverseOf` links | **OWA (OWL / RL rules)** | Hardcoding inference `if/else` trees in Python |
| Preventing silent `owl:sameAs` merges on functional properties | **CWA (SHACL `sh:maxCount 1`) + `owl:AllDifferent`** | Assuming distinct IRIs mean distinct entities in OWL |
| Integrating partial records from 3 external sources | **OWA (OWL)** | Failing queries just because an optional source field is absent |

### Explain Out Loud in 60s (Active Recall)
1. **Why does `owl:minCardinality 1` on `:title` never reject an untitled `:JournalArticle`?**
   <details>
   <summary>Model Answer</summary>
   OWL uses the Open World Assumption (OWA): a missing triple means *unknown*, not *false*. The reasoner assumes a `:title` exists somewhere else on the Web and reports the graph as consistent.
   </details>
2. **What is the Non-Unique Name Assumption (Non-UNA), and how can it corrupt data silently?**
   <details>
   <summary>Model Answer</summary>
   In OWL, two distinct IRIs (`oa:grant_A`, `oa:grant_B`) can refer to the same real-world entity unless `owl:differentFrom` is declared. On an `owl:FunctionalProperty`, two different IRIs cause OWL to silently infer `oa:grant_A owl:sameAs oa:grant_B` instead of raising an error.
   </details>
3. **How do OWL and SHACL divide responsibilities in a production Knowledge Graph?**
   <details>
   <summary>Model Answer</summary>
   SHACL runs at the closed-world ingestion gate to reject missing fields, bad datatypes, and excess cardinalities (`sh:minCount`, `sh:maxCount`), while OWL/RDFS runs on clean data to materialize inferred types and inverse links.
   </details>

---

## Next Lesson
In [Lesson 7.2: OWL Reasoning in Practice (HermiT, Consistency & Classification)](../02-owl-reasoning-hermit-consistency-and-classification/README.md), we run **HermiT** to catch unsatisfiable classes, debug logical contradictions, and materialize inferred triples.

---

## Further Reading
- [W3C OWL 2 Primer (OWA & UNA)](https://www.w3.org/TR/owl2-primer/)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
