# Lesson 7.1: Open World Assumption (OWA) vs. Closed World Assumption (CWA)

> **Time:** ~35 minutes | **Level:** Intermediate | **Prerequisites:** Module 6 (Lessons 6.1–6.8)

Imagine you insert a brand-new `:JournalArticle` into your OWL ontology, leave out its `:title` and `:hasDOI`, and hit **Run Reasoner** in Protégé expecting a big red error: *"Missing required title!"*

Instead, Protégé smiles and says: **Consistent. 0 errors.**

### Real-World Analogy: The Airline Manifest vs. The Census
- **Closed World (Airline Boarding Manifest):** If your name is not on the flight manifest, the gate agent treats `"On the flight?"` as **False** and denies boarding. SQL, JSON Schema, and **SHACL** work like this.
- **Open World (World Census / Wikipedia):** If a researcher's biography page doesn't list a `birthPlace`, nobody concludes *"This person was born nowhere!"* You conclude **`birthPlace` is simply unknown so far**—another dataset on the Web might supply it tomorrow!

Why? Because SQL databases and JSON schemas live in a **Closed World** (*"If it's not in the table, it's false or missing—reject it!"*), whereas OWL ontologies live in an **Open World** (*"If it's not in the file yet, maybe someone else on the Web knows it!"*).

Understanding **OWA vs. CWA**—and **Unique Name Assumption (UNA) vs. Non-UNA**—is the single most important mental model in Knowledge Graph engineering. It explains why you need **OWL** for *inference* and **SHACL** for *validation*.

---

## 1. OWA vs. CWA Side by Side

| Question | **Closed World Assumption (CWA)** | **Open World Assumption (OWA)** |
| :--- | :--- | :--- |
| **Used By** | SQL, Pydantic, JSON Schema, **SHACL** | **RDFS**, **OWL 2**, Description Logics |
| **Missing Triple Means...** | **False / Invalid** (data is missing!) | **Unknown** (may exist elsewhere on the Web) |
| **Effect of `minCardinality 1` on `:title`** | Rejects any `:Work` without a `:title` | Infers a `:title` *must exist somewhere*—no error! |
| **Best Used For** | ETL quality gates, API contracts, CI/CD checks | Integrating incomplete data, inferring new facts |

```mermaid
flowchart LR
    DATA["oa:paper_1 a :JournalArticle (no :title triple)"] --> OWA["OWL Reasoner (OWA)"]
    DATA --> CWA["SHACL Validator (CWA)"]
    OWA -->|"Missing = Unknown"| OK["Consistent (No Error!)"]
    CWA -->|"Missing = Violation"| ERR["sh:Violation: minCount 1 failed!"]
```

---

## 2. The Second Surprise: Non-Unique Name Assumption (Non-UNA)

In SQL or Python, two different primary keys (`"alice_1"` and `"alice_2"`) always refer to two different rows.

In **OWL 2**, the **Non-Unique Name Assumption (Non-UNA)** applies: **two different IRIs might actually refer to the same real-world entity** unless you explicitly say they are `owl:differentFrom`!

Suppose `:hasDOI` is an `owl:FunctionalProperty` (at most 1 value), and you accidentally link `oa:paper_1` to two *different* grant IRIs via a functional property `:primaryGrant`:
- Under **UNA** (SQL/SHACL): Error! A functional column cannot have two values.
- Under **Non-UNA** (OWL): The reasoner **merges** them and infers `oa:grant_A owl:sameAs oa:grant_B`! (It only throws an inconsistency if `oa:grant_A owl:differentFrom oa:grant_B` was also asserted.)

> [!WARNING]
> **Never Use OWL Axioms as Data-Quality Validators:** An OWL reasoner will silently accept missing fields (OWA) and silently merge distinct IRIs on functional object properties (Non-UNA). Always pair your OWL ontology with **SHACL** (`pyshacl`) for closed-world data validation!

---

## 3. Seeing OWA vs. CWA in Python (`rdflib 7.6.0` + `pyshacl 0.40.2`)

Let's run a small Python script showing how an incomplete `:JournalArticle` passes RDFS/OWL untouched, while `pyshacl` immediately catches the missing `:title`:

```python
from rdflib import Graph
from pyshacl import validate

data_ttl = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix oa: <https://kg.example.org/openalex/> .

oa:paper_1 a :JournalArticle .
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
Results (1):
Constraint Violation in MinCountConstraintComponent:
  Focus Node: oa:paper_1
  Result Path: :title
  Message: Every JournalArticle must have at least one :title.
```

---

## 4. Common Mistakes & How to Avoid Them

1. **Expecting `owl:minCardinality 1` to fail on missing triples:** Under OWA, `minCardinality 1` only fails if you *explicitly* close the world with `maxCardinality 0`—which nobody writes for normal data. Use SHACL `sh:minCount 1`.
2. **Forgetting `owl:AllDifferent` on small controlled lists:** If two individuals represent distinct entities (e.g., `oa:grant_A` and `oa:grant_B`), assert `owl:differentFrom` or `owl:AllDifferent` so a functional-property bug surfaces as an inconsistency instead of a silent `owl:sameAs` merge.

---

## 5. Exercises

### Exercise 1: OWA or CWA?
A hospital database checks whether every admitted patient has a recorded blood type before surgery. Should that check use **OWA** or **CWA**? Why?

<details>
<summary>Show Solution</summary>

**CWA (SHACL / application validation).** A missing blood type must be flagged as an immediate validation error, not treated as "maybe it exists somewhere else on the Web."

</details>

### Exercise 2: Non-UNA Merge Trap
`:publishedIn` is declared `owl:FunctionalProperty`. Data says `oa:w1 :publishedIn oa:nature` and `oa:w1 :publishedIn oa:science`. Without `owl:differentFrom`, what does an OWL reasoner infer?

<details>
<summary>Show Solution</summary>

Because of the **Non-Unique Name Assumption**, the reasoner infers `oa:nature owl:sameAs oa:science` instead of raising an error!

</details>

### Exercise 3: Fix the Silent Merge
What single Turtle axiom prevents `oa:nature` and `oa:science` from being silently merged in Exercise 2, turning the conflict into an inconsistency?

<details>
<summary>Show Solution</summary>

```turtle
oa:nature owl:differentFrom oa:science .
```

</details>

---

## Summary
- **OWA (OWL/RDFS)** treats missing facts as *unknown* and uses **Non-UNA** (`owl:sameAs` merging).
- **CWA (SQL/SHACL)** treats missing facts as *invalid* and enforces **UNA** by default.
- Production Knowledge Graphs use **OWL for inference** and **SHACL for validation** together.

## Glossary
- **Open World Assumption (OWA):** The logical assumption that an unstated fact is *unknown*, not false.
- **Closed World Assumption (CWA):** The assumption that any fact not present in the dataset is false or missing.
- **Non-Unique Name Assumption (Non-UNA):** The OWL principle that two distinct IRIs may refer to the same real-world entity unless declared `owl:differentFrom`.

## Next Lesson
In [Lesson 7.2: OWL Reasoning in Practice (HermiT, Consistency & Classification)](../02-owl-reasoning-hermit-consistency-and-classification/README.md), we run **HermiT** to catch unsatisfiable classes, debug logical contradictions, and materialize inferred triples.

## Further Reading
- [W3C OWL 2 Primer (OWA & UNA)](https://www.w3.org/TR/owl2-primer/)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
