# 7.3 · SHACL Fundamentals: NodeShapes, PropertyShapes & Constraints

> **Time:** ~50 minutes | **Level:** Intermediate | **Prerequisites:** [Lesson 7.1](../01-open-world-vs-closed-world-assumption/README.md), [Lesson 7.2](../02-owl-reasoning-hermit-consistency-and-classification/README.md)

---

## 1. Why JSON Schema & SQL Constraints Fail on Graphs (Old Way vs. New Way)

Suppose your team builds a scholarly Knowledge Graph fed by **three** different producers:
1. A nightly OpenAlex Python importer,
2. An internal web form where curators edit grants, and
3. An LLM extraction agent parsing PDFs.

Your backend engineer says: *"No problem, we already have Pydantic and JSON Schema on the web form!"* Two weeks later, the production graph is full of corrupt data:
- The nightly importer forgot `:title` on 400 `:JournalArticle` nodes.
- The LLM agent wrote `:fundedBy "NSF"` (a plain string instead of an IRI pointing to a `:Grant`).
- A curator entered a malformed DOI `"doi:10.1000/bad"` that breaks every downstream URL builder.

**Why did the old way fail?**
1. **JSON Schema / Pydantic only guards one API door:** It validates a single flat JSON payload in one endpoint—it cannot inspect a graph loaded from Turtle, SPARQL `INSERT`, or an LLM batch.
2. **OWL / RDFS refuses to reject missing data:** Because OWL uses the **Open World Assumption (OWA)**, `owl:minCardinality 1` on `:title` assumes a missing title *might exist elsewhere* and reports **0 errors**.

**Why SHACL is better:** **SHACL (Shapes Constraint Language)** is the W3C standard for **Closed-World Validation directly on RDF graphs**. Your constraints live in Turtle (`shapes/openalex-shapes.ttl`) right alongside your ontology, checking arbitrary graph paths, datatypes, regexes, and linked resource types regardless of who wrote the triples.

---

## 2. Real-World Analogy: The Detective vs. The Customs Inspector

- **OWL Reasoner (The Detective):** Looks at `oa:paper_1 :fundedBy oa:grant_1` and deduces a new clue (`oa:paper_1 a :FundedWork`). If `:title` is missing, the detective shrugs: *"Maybe someone else has the title."*
- **SHACL Validator (The Customs Inspector at the Border):** Pulls aside every shipment labeled `:Work`, opens the manifest, and runs a strict checklist:
  1. **Target Selection (`sh:targetClass :Work`):** Which nodes must be inspected?
  2. **Focus Node:** Each individual `:Work` (e.g., `oa:paper_1`).
  3. **Property Shapes (`sh:property`):** Exact rules (*"Must have $\ge 1$ `:title` of type `xsd:string`, $\le 1$ `:hasDOI` matching `^10\\.`, and every `:fundedBy` link must be an IRI of class `:Grant`"*).
  4. **Validation Report (`sh:ValidationResult`):** Either a green stamp (`conforms = True`) or a detailed ticket naming the **Focus Node**, **Path**, **Severity**, and **Message**.

```mermaid
flowchart LR
    DATA["RDF Data Graph"] -->|"1. sh:targetClass :Work"| FOCUS["Focus Node: oa:paper_1"]
    FOCUS -->|"2. Check PropertyShape 1"| P1[":title (minCount 1, xsd:string, minLength 3)"]
    FOCUS -->|"3. Check PropertyShape 2"| P2[":hasDOI (maxCount 1, regex '^10\\\\.')"]
    FOCUS -->|"4. Check PropertyShape 3"| P3[":fundedBy (nodeKind sh:IRI, class :Grant)"]
    P1 & P2 & P3 -->|"Pass"| OK["conforms: True"]
    P1 & P2 & P3 -->|"Fail"| RPT["sh:ValidationResult (Violation / Warning)"]
```

---

## 3. Complete SHACL Constraint Reference

| Constraint Component | What It Enforces | OpenAlex Example | Common Pitfall |
| :--- | :--- | :--- | :--- |
| **`sh:minCount` / `sh:maxCount`** | Closed-world cardinality bounds | `sh:minCount 1 ; sh:maxCount 1` on `:title` | Forgetting `sh:minCount 1` means optional! |
| **`sh:datatype`** | Exact RDF literal datatype | `sh:datatype xsd:integer` on `:publicationYear` | Using `sh:datatype` on an IRI link (use `sh:class`!) |
| **`sh:class`** | Target resource must have `rdf:type` $C$ | `sh:class :Grant` on `:fundedBy` | Needs `ont_graph` if subclassed |
| **`sh:nodeKind`** | `sh:IRI`, `sh:Literal`, or `sh:BlankNode` | `sh:nodeKind sh:IRI` (rejects string `"NSF"`) | Allowing blank nodes accidentally |
| **`sh:pattern`** | Regex match on string form | `sh:pattern "^10\\.[0-9]{4,9}/"` | Forgetting double `\\` escaping in Turtle |
| **`sh:minInclusive` / `sh:maxInclusive`** | Numeric range bounds | `1900 <= :publicationYear <= 2030` | Applying to strings instead of integers |
| **`sh:minLength` / `sh:maxLength`** | String length bounds | `sh:minLength 3` on `:title` | — |
| **`sh:in`** | Closed enumeration of allowed values | `sh:in ( "published" "preprint" "retracted" )` | Requires RDF list `( ... )` syntax |
| **`sh:severity`** | `sh:Violation` (fail), `sh:Warning`, `sh:Info` | `sh:severity sh:Warning` on optional DOI check | Only `sh:Violation` sets `conforms = False` |

> [!TIP]
> **Design Rule — `sh:Violation` vs. `sh:Warning`:** Not every preprint has a DOI yet! Make `:title` `sh:minCount 1` with default `sh:Violation` (hard fail), while putting `sh:minCount 1` on `:hasDOI` with `sh:severity sh:Warning` (log for curation). Keep `sh:pattern` as `sh:Violation` so *whenever* a DOI is present, it must be valid!

---

## 4. Building `shapes/openalex-shapes.ttl`

Here is our Guided Project SHACL contract for OpenAlex `:Work`, `:Authorship`, and `:Researcher` entities:

```turtle
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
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
        sh:nodeKind sh:IRI ;
    ] ;
    sh:property [
        sh:path :forWork ;
        sh:minCount 1 ;
        sh:maxCount 1 ;
        sh:class :Work ;
        sh:nodeKind sh:IRI ;
    ] ;
    sh:property [
        sh:path :authorPosition ;
        sh:minCount 1 ;
        sh:maxCount 1 ;
        sh:datatype xsd:integer ;
        sh:minInclusive 1 ;
    ] .

:ResearcherShape a sh:NodeShape ;
    sh:targetClass :Researcher ;
    sh:property [
        sh:path rdfs:label ;
        sh:minCount 1 ;
        sh:datatype xsd:string ;
        sh:message "Every Researcher must have a display name via rdfs:label." ;
    ] .
```

---

## 5. Step-by-Step Python Validation Test (`rdflib 7.6.0` + `pyshacl 0.40.2`)

Let's test both a **clean** `:Work` and a **corrupt** `:Work` (with 4 simultaneous errors!) so you can see exactly how `pyshacl` catches every single one:

```python
from rdflib import Graph
from pyshacl import validate

shapes_ttl = """
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix sh:   <http://www.w3.org/ns/shacl#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

:WorkShape a sh:NodeShape ;
    sh:targetClass :Work ;
    sh:property [ sh:path :title ; sh:minCount 1 ; sh:datatype xsd:string ; sh:minLength 3 ] ;
    sh:property [ sh:path :publicationYear ; sh:maxCount 1 ; sh:datatype xsd:integer ; sh:minInclusive 1900 ] ;
    sh:property [ sh:path :hasDOI ; sh:maxCount 1 ; sh:datatype xsd:string ; sh:pattern "^10\\\\.[0-9]{4,9}/" ] ;
    sh:property [ sh:path :fundedBy ; sh:class :Grant ; sh:nodeKind sh:IRI ] .
"""

good_data = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix oa: <https://kg.example.org/openalex/> .

oa:g1 a :Grant .
oa:w_ok a :Work ;
    :title "Knowledge Graphs at Scale" ;
    :publicationYear 2025 ;
    :hasDOI "10.1000/kg-2025" ;
    :fundedBy oa:g1 .
"""

bad_data = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix oa: <https://kg.example.org/openalex/> .

oa:w_bad a :Work ;
    :title "AI" ;                      # 1. Too short (< 3 chars)
    :publicationYear 1850 ;            # 2. Out of range (< 1900)
    :hasDOI "not-a-doi" ;              # 3. Regex mismatch
    :fundedBy "NSF" .                  # 4. Literal string instead of :Grant IRI!
"""

shapes_g = Graph().parse(data=shapes_ttl, format="turtle")

ok, _, _ = validate(Graph().parse(data=good_data, format="turtle"), shacl_graph=shapes_g)
print("Good data conforms?", ok)  # True

bad_ok, _, report_text = validate(Graph().parse(data=bad_data, format="turtle"), shacl_graph=shapes_g)
print("Bad data conforms?", bad_ok)  # False
print(report_text)
```

---

## 6. Common Mistakes & How to Avoid Them

1. **Using `sh:datatype` for an IRI link (or `sh:class` for a string literal):** `sh:datatype` checks *Literals* (`xsd:string`, `xsd:integer`); `sh:class` checks *Resources/IRIs* (`:Grant`, `:Researcher`).
2. **Forgetting `\\` escaping in Turtle regexes:** Inside a Turtle string, `\.` or `\d` must be double-escaped (`\\.`, `\\d`), and inside a Python triple-quoted string without `r"""`, you escape again (`\\\\.`).
3. **Expecting `sh:targetClass :Work` to check `:JournalArticle` without `rdfs:subClassOf`:** SHACL only knows `:JournalArticle` is a `:Work` if `rdfs:subClassOf` is present (or `ont_graph` + `inference="rdfs"` is passed to `pyshacl`, covered in Lesson 7.4).

---

## 7. Practice Exercises

### Easy: Enforce a Required ORCID Pattern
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

### Medium: `sh:Warning` vs. `sh:Violation`
When `pyshacl` finds a `sh:Warning` (and zero `sh:Violation`s), what is `conforms`, and how should an ETL pipeline handle it?

<details>
<summary>Show Solution</summary>

`conforms` is still `True`! Only `sh:Violation` results set `conforms == False`. An ETL pipeline can still load the record while logging `sh:Warning` items from `results_graph` to a curation queue.

</details>

### Hard: Why Did `:JournalArticle` Slip Past `:WorkShape`?
You validate `oa:a1 a :JournalArticle .` (with no `:title`) against `:WorkShape` (`sh:targetClass :Work`), and `conforms` returns `True`! Why?

<details>
<summary>Show Solution</summary>

The data graph did not include `:JournalArticle rdfs:subClassOf :Work` (or `ont_graph` / `inference="rdfs"` wasn't passed to `pyshacl`), so SHACL didn't know `oa:a1` is also a `:Work`.

</details>

### Architecture: 2-Minute Interview Answer
*"If you already have an OWL 2 ontology, why do you also need SHACL?"*

<details>
<summary>Show Solution</summary>

OWL 2 operates under the Open World Assumption (OWA) and Non-UNA, making it ideal for *inferring* new facts (`:FundedWork`, `:authoredBy`) rather than rejecting missing data. SHACL operates under the Closed World Assumption (CWA), acting as the strict data-quality gate that catches missing fields, bad datatypes, and invalid IRI targets before data enters production.

</details>

---

## Summary
- **SHACL** brings closed-world validation directly to RDF graphs via `sh:NodeShape` and `sh:property`.
- Use `sh:minCount` / `sh:maxCount` for cardinality, `sh:datatype` / `sh:pattern` for literals, and `sh:class` / `sh:nodeKind` for linked resources.
- Created **`shapes/openalex-shapes.ttl`** for `:Work`, `:Authorship`, and `:Researcher`.

## Glossary
- **SHACL (Shapes Constraint Language):** W3C standard for validating RDF graphs against closed-world structural and value constraints.
- **`sh:NodeShape` / `sh:PropertyShape`:** SHACL constructs defining constraints on target focus nodes and their outgoing property paths.
- **`sh:targetClass`:** SHACL selector targeting all instances of a given RDF/OWL class.

## Next Lesson
In [Lesson 7.4: Production SHACL Validation in Python with `pyshacl`](../04-shacl-validation-in-python-with-pyshacl/README.md), we build a full Python validation gate that combines `ont_graph`, `inference="rdfs"`, and structured error reporting.

## Further Reading
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
