# Lesson 7.3: SHACL Fundamentals (Shapes, Targets & Constraints)

> **Time:** ~45 minutes | **Level:** Intermediate | **Prerequisites:** Lessons 7.1–7.2

When an API receives bad JSON, you validate it with **Pydantic** or **JSON Schema** before saving it. When a Knowledge Graph receives RDF triples, what is your Pydantic?

### Why JSON Schema & SQL Constraints Fail on Graphs (Old Way vs. New Way)
- **Old Way (JSON Schema / Pydantic per endpoint):** Validates a single flat tree payload (`{"title": "...", "doi": "..."}`). The moment two different APIs or an LLM agent write triples into a shared graph, JSON Schema cannot enforce graph-wide rules (*"Every `:Authorship` node must point to an existing `:Researcher` IRI, and a `:JournalArticle` must have a `:title` even if it came from a SPARQL `INSERT`"*).
- **New Way (SHACL — Shapes Constraint Language):** Validation lives **next to the data in RDF itself**, checking arbitrary graph paths, cardinalities, datatypes, and cross-node links regardless of which pipeline wrote the triples!

**SHACL (Shapes Constraint Language)** is the W3C standard for **closed-world validation** of RDF graphs.

In this lesson, you will learn how to write **NodeShapes** and **PropertyShapes** to enforce required fields (`sh:minCount`), maximum counts (`sh:maxCount`), datatypes (`sh:datatype`), regex patterns (`sh:pattern`), and class membership (`sh:class`)—and build **`shapes/openalex-shapes.ttl`** for our Guided Project.

---

## 1. Anatomy of a SHACL Shape

### Real-World Analogy: The Customs Inspector
If an OWL reasoner is a *detective* deducing new clues, **SHACL is a Customs Inspector at the border**:
1. **Target Selection (`sh:targetClass :Work`):** *"Pull aside every shipment labeled `:Work`."*
2. **Focus Node:** Each individual `:Work` (like `oa:paper_1`) being inspected.
3. **Property Shapes (`sh:property`):** The customs checklist—*"Must have at least 1 `:title` (`sh:minCount 1`), at most 1 `:hasDOI` (`sh:maxCount 1`), and `:hasDOI` must match `^10\\.` (`sh:pattern`)."*
4. **Validation Report (`sh:ValidationResult`):** Either a green stamp (`conforms: True`) or an exact ticket naming the **Focus Node**, **Path**, and **Message**.

SHACL separates **what nodes to check** (*Targets*) from **what rules they must obey** (*Constraints*):

```mermaid
flowchart LR
    NS["sh:NodeShape (:WorkShape)"] -->|"sh:targetClass"| TGT["All :Work / :JournalArticle nodes"]
    NS -->|"sh:property"| P1["PropertyShape 1: :title (minCount 1, datatype xsd:string)"]
    NS -->|"sh:property"| P2["PropertyShape 2: :hasDOI (maxCount 1, pattern '^10\\.')"]
    NS -->|"sh:property"| P3["PropertyShape 3: :authoredBy (minCount 1, class :Researcher)"]
```

### Core SHACL Vocabulary

| Term | Role | Example |
| :--- | :--- | :--- |
| **`sh:NodeShape`** | Groups constraints for a focus node | `:WorkShape a sh:NodeShape` |
| **`sh:targetClass`** | Selects all instances of a class (including subclasses!) | `sh:targetClass :Work` |
| **`sh:property`** | Attaches a PropertyShape to a path | `sh:property [ sh:path :title ; ... ]` |
| **`sh:minCount` / `sh:maxCount`** | Cardinality bounds (CWA!) | `sh:minCount 1 ; sh:maxCount 1` |
| **`sh:datatype` / `sh:class`** | Enforces literal datatype or linked node class | `sh:datatype xsd:integer` / `sh:class :Grant` |
| **`sh:nodeKind`** | Requires `sh:IRI`, `sh:Literal`, or `sh:BlankNode` | `sh:nodeKind sh:IRI` |
| **`sh:pattern`** | Regex check on string literals | `sh:pattern "^10\\.[0-9]{4,}/"` |
| **`sh:severity`** | `sh:Violation` (fail), `sh:Warning`, or `sh:Info` | `sh:severity sh:Warning` |

> [!TIP]
> **Use `sh:Warning` for Nice-to-Have Fields:** Not every preprint has a DOI yet! Make `:title` `sh:Violation` (hard fail) and `:hasDOI` `sh:Warning` (log for curation) when `sh:minCount` is used, while keeping `sh:pattern` as `sh:Violation` whenever a DOI *is* present.

---

## 2. Building `shapes/openalex-shapes.ttl`

Here is our Guided Project SHACL contract for OpenAlex works and authorships:

```turtle
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix sh:   <http://www.w3.org/ns/shacl#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

:WorkShape a sh:NodeShape ;
    sh:targetClass :Work ;
    sh:property [
        sh:path :title ;
        sh:minCount 1 ;
        sh:datatype xsd:string ;
        sh:minLength 3 ;
        sh:message "Every Work must have a string :title of at least 3 characters." ;
    ] ;
    sh:property [
        sh:path :publicationYear ;
        sh:maxCount 1 ;
        sh:datatype xsd:integer ;
        sh:minInclusive 1900 ;
        sh:maxInclusive 2030 ;
        sh:message "publicationYear must be an integer between 1900 and 2030." ;
    ] ;
    sh:property [
        sh:path :hasDOI ;
        sh:maxCount 1 ;
        sh:datatype xsd:string ;
        sh:pattern "^10\\.[0-9]{4,9}/[-._;()/:A-Za-z0-9]+$" ;
        sh:message "hasDOI must be unique and match standard DOI format (10.xxxx/...)." ;
    ] ;
    sh:property [
        sh:path :fundedBy ;
        sh:class :Grant ;
        sh:nodeKind sh:IRI ;
        sh:message "fundedBy targets must be IRI instances of :Grant." ;
    ] .

:AuthorshipShape a sh:NodeShape ;
    sh:targetClass :Authorship ;
    sh:property [
        sh:path :contributor ;
        sh:minCount 1 ;
        sh:maxCount 1 ;
        sh:class :Researcher ;
    ] ;
    sh:property [
        sh:path :forWork ;
        sh:minCount 1 ;
        sh:maxCount 1 ;
        sh:class :Work ;
    ] ;
    sh:property [
        sh:path :authorPosition ;
        sh:minCount 1 ;
        sh:maxCount 1 ;
        sh:datatype xsd:integer ;
        sh:minInclusive 1 ;
    ] .
```

---

## 3. Quick Test in Python (`rdflib 7.6.0` + `pyshacl 0.40.2`)

```python
from rdflib import Graph
from pyshacl import validate

bad_data = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix oa: <https://kg.example.org/openalex/> .

oa:w_bad a :Work ;
    :title "AI" ;                      # Too short (< 3 chars)
    :publicationYear 1850 ;            # Out of range (< 1900)
    :hasDOI "not-a-doi" .              # Regex mismatch
"""

shapes_ttl = """
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix sh:   <http://www.w3.org/ns/shacl#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

:WorkShape a sh:NodeShape ;
    sh:targetClass :Work ;
    sh:property [ sh:path :title ; sh:minCount 1 ; sh:datatype xsd:string ; sh:minLength 3 ] ;
    sh:property [ sh:path :publicationYear ; sh:datatype xsd:integer ; sh:minInclusive 1900 ] ;
    sh:property [ sh:path :hasDOI ; sh:datatype xsd:string ; sh:pattern "^10\\\\.[0-9]{4,9}/" ] .
"""

conforms, _, report_text = validate(
    Graph().parse(data=bad_data, format="turtle"),
    shacl_graph=Graph().parse(data=shapes_ttl, format="turtle"),
)
print("Conforms?", conforms)
print(report_text)
```

---

## 4. Common Mistakes & How to Avoid Them

1. **Using `sh:datatype` for an IRI link (or `sh:class` for a string literal):** `sh:datatype` is for *Literals* (`xsd:string`, `xsd:integer`); `sh:class` is for *Resources/IRIs* (`:Grant`, `:Researcher`).
2. **Forgetting `\\` escaping in Turtle regexes:** Inside a Turtle string, `\d` or `\.` must be escaped as `\\d` or `\\.`.
3. **Expecting `sh:targetClass :Work` to check `:JournalArticle` without `rdfs:subClassOf`:** SHACL only knows `:JournalArticle` is a `:Work` if `rdfs:subClassOf` is in the graph (or `inference="rdfs"` is enabled in `pyshacl`).

---

## 5. Exercises

### Exercise 1: Enforce a Required ORCID Pattern
Write a SHACL PropertyShape on `:ResearcherShape` requiring `:hasORCID` (`sh:maxCount 1`, `sh:datatype xsd:string`, pattern `^0000-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X]$`).

<details>
<summary>Show Solution</summary>

```turtle
:ResearcherShape a sh:NodeShape ;
    sh:targetClass :Researcher ;
    sh:property [
        sh:path :hasORCID ;
        sh:maxCount 1 ;
        sh:datatype xsd:string ;
        sh:pattern "^0000-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X]$" ;
    ] .
```

</details>

### Exercise 2: `sh:Warning` vs. `sh:Violation`
When `pyshacl` finds a `sh:Warning` (and zero `sh:Violation`s), what is `conforms`?

<details>
<summary>Show Solution</summary>

`conforms` is still `True`! Only `sh:Violation` results cause `conforms == False` (unless you inspect `results_graph` for warnings).

</details>

### Exercise 3: Why Did `:JournalArticle` Slip Past `:WorkShape`?
You validate `oa:a1 a :JournalArticle .` (with no `:title`) against `:WorkShape` (`sh:targetClass :Work`), and `conforms` returns `True`! Why?

<details>
<summary>Show Solution</summary>

The data graph did not include `:JournalArticle rdfs:subClassOf :Work` (or `ont_graph` / `inference="rdfs"` wasn't passed to `pyshacl`), so SHACL didn't know `oa:a1` is also a `:Work`.

</details>

---

## Summary
- **SHACL** brings Pydantic-like closed-world validation to RDF graphs via `sh:NodeShape` and `sh:property`.
- Use `sh:minCount` / `sh:maxCount` for cardinality, `sh:datatype` / `sh:pattern` for literals, and `sh:class` / `sh:nodeKind` for linked resources.
- Created **`shapes/openalex-shapes.ttl`** for `:Work` and `:Authorship`.

## Glossary
- **SHACL (Shapes Constraint Language):** W3C standard for validating RDF graphs against closed-world structural and value constraints.
- **`sh:NodeShape` / `sh:PropertyShape`:** SHACL constructs defining constraints on target focus nodes and their outgoing property paths.
- **`sh:targetClass`:** SHACL selector targeting all instances of a given RDF/OWL class.

## Next Lesson
In [Lesson 7.4: Production SHACL Validation in Python with `pyshacl`](../04-shacl-validation-in-python-with-pyshacl/README.md), we build a full Python validation gate that combines `ont_graph`, `inference="owlrl"`, and structured error reporting.

## Further Reading
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
