# Lesson 7.1: Open World Assumption (OWA) vs. Closed World Assumption (CWA)

> **Time:** ~35 minutes | **Level:** Intermediate | **Prerequisites:** Module 6 (Lessons 6.1–6.8)

Imagine you insert a brand-new `:JournalArticle` into your OWL ontology, leave out its `:title` and `:hasDOI`, and hit **Run Reasoner** in Protégé expecting a big red error: *"Missing required title!"*

Instead, Protégé smiles and says: **Consistent. 0 errors.**

Why? Because SQL databases and JSON schemas live in a **Closed World** (*"If it's not in the table, it's false or missing—reject it!"*), whereas OWL ontologies live in an **Open World** (*"If it's not in the file yet, maybe someone else on the Web knows it!"*).

Understanding **OWA vs. CWA**—and **Unique Name Assumption (UNA) vs. Non-UNA**—is the single most important mental model in Knowledge Graph engineering. It explains why you need **OWL** for *inference* and **SHACL** for *validation*.

---

## Learning Objectives

- Contrast the **Open World Assumption (OWA)** in RDFS/OWL with the **Closed World Assumption (CWA)** in SQL/SHACL.
- Explain the **Non-Unique Name Assumption (Non-UNA)** and how functional properties trigger silent `owl:sameAs` merges.
- Demonstrate in Python (`rdflib 7.6.0` + `pyshacl 0.40.2`) how incomplete data passes OWL untouched while failing SHACL.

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

---

## 3. The Second Surprise: Non-Unique Name Assumption (Non-UNA)

In SQL or Python, two different primary keys (`"grant_A"` and `"grant_B"`) always refer to two different rows.

In **OWL 2**, the **Non-Unique Name Assumption (Non-UNA)** applies: **two different IRIs might actually refer to the same real-world entity** unless you explicitly say they are `owl:differentFrom`!

Suppose `:primaryGrant` is an `owl:FunctionalProperty` (at most 1 value), and you accidentally link `oa:paper_1` to two *different* grant IRIs:
- Under **UNA** (SQL/SHACL `sh:maxCount 1`): Error! A functional property cannot have two distinct values.
- Under **Non-UNA** (OWL): The reasoner **merges** them and infers `oa:grant_A owl:sameAs oa:grant_B`! It only throws an inconsistency if `oa:grant_A owl:differentFrom oa:grant_B` (or `owl:AllDifferent`) was also asserted.

> [!WARNING]
> **Never Use OWL Axioms as Data-Quality Validators:** An OWL reasoner will silently accept missing fields (OWA) and silently merge distinct IRIs on functional object properties (Non-UNA). Always pair your OWL ontology with **SHACL** (`pyshacl`) for closed-world data validation!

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

## 5. Quick Self-Check Quiz

1. Under the **Open World Assumption (OWA)**, what does a missing `:title` triple on `oa:paper_1` mean?
   - A) `oa:paper_1` has no title—reject it
   - B) The title is currently unknown; it may exist in another dataset
   - C) `oa:paper_1` is deleted
2. Under **Non-UNA** in OWL, what happens when `:primaryGrant` (`owl:FunctionalProperty`) has two distinct IRIs `oa:g1` and `oa:g2`?
   - A) The reasoner infers `oa:g1 owl:sameAs oa:g2` (unless `owl:differentFrom` is asserted)
   - B) Immediate 400 Bad Request
   - C) Both triples are dropped
3. Which W3C standard enforces **Closed-World** data quality gates?
   - A) SHACL
   - B) RDFS `rdfs:domain`
   - C) `owl:Thing`

<details>
<summary>Show Answer Key</summary>

1. **B** · 2. **A** · 3. **A**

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

## Next Lesson
In [Lesson 7.2: OWL Reasoning in Practice (HermiT, Consistency & Classification)](../02-owl-reasoning-hermit-consistency-and-classification/README.md), we run **HermiT** to catch unsatisfiable classes, debug logical contradictions, and materialize inferred triples.

---

## Further Reading
- [W3C OWL 2 Primer (OWA & UNA)](https://www.w3.org/TR/owl2-primer/)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
