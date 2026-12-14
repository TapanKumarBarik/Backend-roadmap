# 7.3 · SHACL Fundamentals: NodeShapes, PropertyShapes & Constraints

<!-- hero: hld -->
**Track 07: Reasoning and Validation · Lesson 3 of 7** · Prerequisites: [Lesson 7.1](../01-open-world-vs-closed-world-assumption/README.md), [Lesson 7.2](../02-owl-reasoning-hermit-consistency-and-classification/README.md) · ~50 minutes · Intermediate

> [!sixty]
> 1. **SHACL validates the RDF graph directly under CWA.** Unlike Pydantic or JSON Schema (which only guard one API endpoint), SHACL shapes in `shapes/openalex-shapes.ttl` validate triples from any importer, SPARQL `INSERT`, or LLM extractor.
> 2. **Target nodes with `sh:targetClass`, then constrain with `sh:property`.** Each `sh:NodeShape` selects focus nodes (e.g., `:Work`) and checks cardinality (`sh:minCount`, `sh:maxCount`), literals (`sh:datatype`, `sh:pattern`), and links (`sh:class`, `sh:nodeKind`).
> 3. **Never confuse `sh:datatype` with `sh:class`.** `sh:datatype` validates RDF literals (`xsd:string`, `xsd:integer`), while `sh:class` + `sh:nodeKind sh:IRI` validates linked resources (`:Grant`, `:Researcher`).
> 4. **Use `sh:severity` to separate hard blocks from warnings.** Only `sh:Violation` (default) sets `conforms = False`; `sh:Warning` logs curation gaps (like missing optional DOIs on preprints) without blocking ingestion.
> 5. **Double-escape regexes in Turtle (`\\`) and pass `ont_graph` for subclasses.** Without `rdfs:subClassOf` (or `ont_graph` + `inference="rdfs"`), `:WorkShape` will skip `:JournalArticle` instances.

## Roadmap

Once you know OWL will never reject missing fields, you need a declarative, graph-native contract to gate data quality across all ingestion paths.

After this lesson you will be able to:
- Explain why JSON Schema and OWL alone cannot protect multi-source RDF graphs.
- Author `sh:NodeShape` and `sh:PropertyShape` constraints (`sh:minCount`, `sh:maxCount`, `sh:datatype`, `sh:class`, `sh:nodeKind`, `sh:pattern`, `sh:severity`).
- Assemble `shapes/openalex-shapes.ttl` for `:Work`, `:Authorship`, and `:Researcher`.
- Validate good and corrupt RDF data in Python (`rdflib 7.6.0` + `pyshacl 0.40.2`).

> [!key]
> SHACL (`shapes/openalex-shapes.ttl`) enforces closed-world structural, datatype, regex, and linked-class contracts directly on RDF graphs—turning every importer, form, and LLM extractor into a verified pipeline.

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
flowchart TD
    DATA["RDF Data Graph"] -->|"sh:targetClass :Work"| FOCUS["Focus Node: oa:paper_1"]
    FOCUS -->|"Shape 1"| P1[":title<br/>(minCount 1,<br/>xsd:string,<br/>minLength 3)"]
    FOCUS -->|"Shape 2"| P2[":hasDOI<br/>(maxCount 1,<br/>regex '^10\\\\.')"]
    FOCUS -->|"Shape 3"| P3[":fundedBy<br/>(sh:IRI,<br/>class :Grant)"]
    P1 & P2 & P3 -->|"Pass"| OK["conforms: True"]
    P1 & P2 & P3 -->|"Fail"| RPT["sh:ValidationResult<br/>(Violation / Warning)"]
```

<!-- play: kg-shacl-validator -->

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

> [!model]
> Think of **SHACL** as a **Customs Inspector at the Graph Border**: `sh:targetClass` pulls aside every `:Work` shipment, and `sh:property` blocks inspect each field on the manifest—issuing either a green stamp (`conforms = True`) or a detailed `sh:ValidationResult` ticket.

> [!pitfall]
> **Mixing Up `sh:datatype` and `sh:class`:** Using `sh:datatype :Grant` on `:fundedBy` fails because `:Grant` is an OWL class of IRI nodes, not an `xsd:` literal datatype. Always use `sh:class :Grant ; sh:nodeKind sh:IRI` for object links and `sh:datatype xsd:...` for literals.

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

---

## Interview questions

> [!interview]
> **Why isn't Pydantic or JSON Schema enough to validate a Knowledge Graph?**  
> Pydantic and JSON Schema only validate flat JSON payloads at a single API endpoint. A Knowledge Graph receives triples from batch importers, SPARQL `INSERT`s, Turtle files, and LLM extractors—**SHACL** validates the RDF graph itself across arbitrary graph paths, datatypes, and linked `sh:class` targets.

> [!interview]
> **How do you use `sh:severity` to avoid blocking valid preprints that don't have a DOI yet?**  
> Put `sh:minCount 1` on `:hasDOI` with `sh:severity sh:Warning` (so missing DOIs are logged to a curation queue while `conforms` remains `True`), and keep `sh:pattern "^10\\.[0-9]{4,9}/..."` at default `sh:Violation` (so any malformed DOI is still rejected).

> [!interview]
> **Why did `:JournalArticle` instances without `:title` pass `:WorkShape` (`sh:targetClass :Work`) in a naive `pyshacl` call?**  
> Because `sh:targetClass :Work` only matches nodes known to have `rdf:type :Work`. Without `:JournalArticle rdfs:subClassOf :Work` in the data graph—or passing `ont_graph` with `inference="rdfs"`—SHACL does not know `:JournalArticle` is a `:Work`.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question SHACL Fundamentals Quiz](/practice/quizzes/kg-shacl-fundamentals/).

<details>
<summary><strong>1. Which constraint rejects `:fundedBy "NSF"` (a plain string instead of an IRI pointing to a `:Grant`)?</strong></summary>

`sh:nodeKind sh:IRI` combined with `sh:class :Grant`.
</details>

<details>
<summary><strong>2. What is `conforms` when `pyshacl` reports one `sh:Warning` and zero `sh:Violation`s?</strong></summary>

`True`—only `sh:Violation` results cause `conforms` to become `False`.
</details>

<details>
<summary><strong>3. Which SHACL constraint checks that `:publicationYear` is an integer between 1900 and 2030?</strong></summary>

`sh:datatype xsd:integer ; sh:minInclusive 1900 ; sh:maxInclusive 2030`.
</details>

<details>
<summary><strong>4. Why must regex backslashes be doubled (`\\.`) in Turtle `sh:pattern` strings?</strong></summary>

Because Turtle string literals interpret single backslashes as escape sequences, so `\\.` in Turtle represents `\.` in the regex.
</details>

<details>
<summary><strong>5. What is the difference between `sh:NodeShape` and `sh:PropertyShape`?</strong></summary>

`sh:NodeShape` targets focus nodes (e.g., via `sh:targetClass :Work`), while `sh:PropertyShape` (attached via `sh:property`) constrains values along a `sh:path` from those focus nodes.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] SHACL Fundamentals — Master Cheat Sheet
> ### 1. Core Shape Anatomy
> - **`sh:NodeShape` + `sh:targetClass :Work`:** Selects focus nodes to validate.
> - **`sh:property [ sh:path ... ]`:** Constrains values along a property path.
> - **Severities:** `sh:Violation` (default, fails `conforms`), `sh:Warning`, `sh:Info`.
>
> ### 2. Essential Constraint Components
> - **Cardinality:** `sh:minCount 1`, `sh:maxCount 1`
> - **Literals:** `sh:datatype xsd:string`, `sh:minLength`, `sh:minInclusive`, `sh:pattern "^10\\."`, `sh:in ( ... )`
> - **Resources:** `sh:class :Grant`, `sh:nodeKind sh:IRI`
>
> ### 3. Authoring Checklist
> - [ ] `sh:datatype` used only for literals; `sh:class` + `sh:nodeKind sh:IRI` for links
> - [ ] Regexes double-escaped (`\\.`) in Turtle
> - [ ] `sh:Warning` used for soft curation checks; `sh:Violation` for hard contract breaks

---

---

## Practice Labs & Active Recall

### Guided Lab 1: Author a SHACL Shape for `:Grant`
> [!exercise]
> **Goal:** Write a `:GrantShape` (`sh:NodeShape`, `sh:targetClass :Grant`) requiring `:grantId` (`sh:minCount 1`, `sh:maxCount 1`, `sh:datatype xsd:string`, `sh:pattern "^[A-Z]{2,5}-[0-9]{4,8}$"`) and an optional `:funder` (`sh:nodeKind sh:IRI`, `sh:class :Organization`, `sh:severity sh:Warning` if missing).
>
> **Input (Failing Data):**
> ```turtle
> oa:g_bad a :Grant ; :grantId "bad-id" ; :funder "NSF" .
> ```
>
> **Expected Output:**
> - `conforms = False` with 2 violations (`:grantId` pattern mismatch, `:funder` literal instead of `:Organization` IRI).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```turtle
> :GrantShape a sh:NodeShape ;
>     sh:targetClass :Grant ;
>     sh:property [
>         sh:path :grantId ;
>         sh:minCount 1 ;
>         sh:maxCount 1 ;
>         sh:datatype xsd:string ;
>         sh:pattern "^[A-Z]{2,5}-[0-9]{4,8}$" ;
>     ] ;
>     sh:property [
>         sh:path :funder ;
>         sh:nodeKind sh:IRI ;
>         sh:class :Organization ;
>     ] ;
>     sh:property [
>         sh:path :funder ;
>         sh:minCount 1 ;
>         sh:severity sh:Warning ;
>     ] .
> ```
>
> **Why it works:** Separating `sh:minCount 1` (`sh:Warning`) from `sh:nodeKind sh:IRI ; sh:class :Organization` (default `sh:Violation`) lets missing funders log a warning while still blocking malformed literal funders.
>
> </details>

### Guided Lab 2: Validate with `pyshacl` and Inspect `sh:severity`
> [!exercise]
> **Goal:** Run `pyshacl.validate()` on a preprint missing `:hasDOI` where `:hasDOI` has `sh:minCount 1 ; sh:severity sh:Warning`, and verify that `conforms` is `True` even though a warning result exists in `results_graph`.
>
> **Input:** `oa:preprint_1 a :Work ; :title "Fast SHACL Gates" .`
>
> **Expected Output:**
> ```text
> Conforms: True | Warnings in report: 1
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph
> from rdflib.namespace import SH
> from pyshacl import validate
>
> conforms, results_g, _ = validate(
>     Graph().parse(data=preprint_ttl, format="turtle"),
>     shacl_graph=Graph().parse(data=shapes_ttl, format="turtle"),
> )
> warnings = list(results_g.subjects(SH.resultSeverity, SH.Warning))
> print(f"Conforms: {conforms} | Warnings in report: {len(warnings)}")
> ```
>
> **Why it works:** Per W3C SHACL, only `sh:Violation` sets `conforms` to `False`. `sh:Warning` and `sh:Info` still appear in `results_graph` for curation queues without blocking ingestion.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** A developer writes `:WorkShape` to validate `:fundedBy` links and `:hasDOI` strings, but `pyshacl` rejects valid `:Grant` IRIs and fails to match valid DOIs `"10.1000/abc"`:
> ```turtle
> :WorkShape a sh:NodeShape ;
>     sh:targetClass :Work ;
>     sh:property [ sh:path :fundedBy ; sh:datatype :Grant ] ;
>     sh:property [ sh:path :hasDOI ; sh:pattern "^10\.[0-9]{4,9}/" ] .
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **`sh:datatype :Grant` -> `sh:class :Grant ; sh:nodeKind sh:IRI`:** `:Grant` is an OWL class of IRI nodes, not a literal `xsd:` datatype. `sh:datatype` always fails on IRIs.
> 2. **`\.` -> `\\.`:** In Turtle strings, a single backslash `\.` is an invalid/consumed escape sequence; regex dots must be double-escaped as `"^10\\.[0-9]{4,9}/"`.
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (1,000 triples):** `pyshacl` validates `:WorkShape` (regex + `sh:class` + `sh:minCount`) in ~30 ms.
- **At 10x–100x (100,000+ triples in a single `rdflib` graph):**
  - Python `rdflib` + `pyshacl` evaluates shapes in-memory per focus node, taking **several seconds to 30+ seconds** on 100k triples—especially if `sh:pattern` regexes are complex or `sh:class` checks scan unindexed graphs.
  - Putting `sh:targetClass :Work` without `ont_graph` silently skips `:JournalArticle` subclasses, giving false-positive `conforms = True`.
- **Trace:** `100k-triple graph` -> `pyshacl in-memory Python loop` -> `Regex + sh:class scans per node` -> `10–30s batch latency`.
- **Fix:** Chunk ETL validation into 1,000–5,000-triple micro-batches, or run fast SPARQL pre-checks in Fuseki for bulk audits while keeping `pyshacl` on ingestion batches.

```mermaid
flowchart LR
    BATCH["100k Triples"] -->|"Bad: 1 giant pyshacl call"| SLOW["10-30s+ In-Memory Scan"]
    BATCH -->|"Good: 2k-triple micro-batches"| FAST["Parallel / Bounded Latency"]
```

### When to Use vs. When NOT to Use

| Scenario | Use SHACL Core Shapes? | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Enforcing required fields, datatypes, regexes, and `sh:class` across all KG writers | **Yes** | Relying only on FastAPI/Pydantic at one REST endpoint |
| Separating hard ETL blocks from soft curation alerts | **Yes (`sh:Violation` vs. `sh:Warning`)** | Making optional fields (`:hasDOI` on preprints) `sh:Violation` |
| Cross-field comparisons (`endYear >= startYear`) | **No (use `sh:lessThanOrEquals` / `sh:sparql`, Lesson 7.5)** | Trying to express multi-property comparisons in basic `sh:minInclusive` |
| Inferring new `rdf:type` facts (`:FundedWork`) | **No (use OWL / RL rules)** | Treating SHACL validation as an inference engine |

### Explain Out Loud in 60s (Active Recall)
1. **Why aren't Pydantic or JSON Schema sufficient to protect a Knowledge Graph?**
   <details>
   <summary>Model Answer</summary>
   Pydantic and JSON Schema only guard one JSON API endpoint. A Knowledge Graph ingests triples from batch Turtle loaders, SPARQL `INSERT`s, and LLM extractors—SHACL validates the RDF graph itself across paths, datatypes, and linked `sh:class` targets.
   </details>
2. **What is the difference between `sh:datatype` and `sh:class`?**
   <details>
   <summary>Model Answer</summary>
   `sh:datatype` checks RDF literal datatypes like `xsd:string` or `xsd:integer`, whereas `sh:class` (paired with `sh:nodeKind sh:IRI`) checks that a linked resource has `rdf:type` of the target class like `:Grant`.
   </details>
3. **Why can `conforms` still be `True` when `pyshacl` reports a `sh:Warning`?**
   <details>
   <summary>Model Answer</summary>
   In W3C SHACL, only `sh:Violation` (the default severity) sets `conforms = False`. `sh:Warning` and `sh:Info` are recorded in `results_graph` for curation monitoring without blocking the load.
   </details>

---

## Next Lesson
In [Lesson 7.4: Production SHACL Validation in Python with `pyshacl`](../04-shacl-validation-in-python-with-pyshacl/README.md), we build a full Python validation gate that combines `ont_graph`, `inference="rdfs"`, and structured error reporting.

## Further Reading
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
