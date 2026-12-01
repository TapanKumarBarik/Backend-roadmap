# Lesson 7.5: Advanced SHACL (`sh:sparql`, Closed Shapes & Property Paths)

> **Time:** ~40 minutes | **Level:** Intermediate–Advanced | **Prerequisites:** Lessons 7.3–7.4

Standard SHACL property constraints (`sh:minCount`, `sh:datatype`, `sh:pattern`) validate **one property at a time**. What about real-world cross-field rules?
- *"A Grant's `:endYear` must be greater than or equal to its `:startYear`."*
- *"A `:Work` must not have arbitrary typo predicates like `:titl` or `:yeer`!"*
- *"An `:Agent` must have either an `:orcid` OR a `:rorId` (`sh:or`)."*

In this lesson, you will master **SHACL-SPARQL (`sh:sparql`)**, **Closed Shapes (`sh:closed true`)**, **Logical Constraint Components (`sh:or`, `sh:xone`)**, and **SHACL Property Paths**.

---

## 1. Cross-Field Validation with `sh:sparql`

`sh:sparql` embeds a SPARQL `SELECT` query inside a `sh:NodeShape`. Any row returned by the query (`$this`) is flagged as a **violation**:

```mermaid
flowchart LR
    NODE["Focus Node ($this: :Grant)"] --> SQ["sh:sparql SELECT $this WHERE { ... FILTER(?end < ?start) }"]
    SQ -->|"0 rows returned"| OK["Valid!"]
    SQ -->|"1+ rows returned"| ERR["sh:Violation!"]
```

### Example: Enforcing `:endYear >= :startYear` in Python (`pyshacl 0.40.2`)

```python
from rdflib import Graph
from pyshacl import validate

data_ttl = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix oa: <https://kg.example.org/openalex/> .

oa:grant_bad a :Grant ;
    :startYear 2025 ;
    :endYear 2022 .
"""

shapes_ttl = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix sh: <http://www.w3.org/ns/shacl#> .

:GrantShape a sh:NodeShape ;
    sh:targetClass :Grant ;
    sh:sparql [
        a sh:SPARQLConstraint ;
        sh:message "Grant endYear ({?end}) cannot be earlier than startYear ({?start})." ;
        sh:prefixes [
            sh:declare [
                sh:prefix "" ;
                sh:namespace "https://kg.example.org/openalex/ontology#" ;
            ]
        ] ;
        sh:select \"\"\"
            SELECT $this ?start ?end WHERE {
                $this :startYear ?start ;
                      :endYear ?end .
                FILTER(?end < ?start)
            }
        \"\"\" ;
    ] .
"""

conforms, _, report = validate(
    Graph().parse(data=data_ttl, format="turtle"),
    shacl_graph=Graph().parse(data=shapes_ttl, format="turtle"),
)
print("Conforms?", conforms)
print(report)
```

> [!TIP]
> **Remember `sh:prefixes`:** Inside `sh:sparql`, prefixes from the outer Turtle file are **not** automatically inherited! Always declare `sh:prefixes` (or use full `<IRI>`s) inside `sh:select`.

---

## 2. Closed Shapes (`sh:closed true`) — Catching Predicate Typos

By default, SHACL shapes are **open**: extra predicates like `oa:w1 :titl "Typo"` are silently ignored.

Setting **`sh:closed true`** rejects *any* predicate on a target node that isn't explicitly listed in `sh:property` or `sh:ignoredProperties`:

```turtle
:StrictWorkShape a sh:NodeShape ;
    sh:targetClass :Work ;
    sh:closed true ;
    sh:ignoredProperties ( rdf:type rdfs:label ) ;
    sh:property [ sh:path :title ; sh:minCount 1 ] ;
    sh:property [ sh:path :hasDOI ] .
```

> [!WARNING]
> **Always Include `rdf:type` in `sh:ignoredProperties`:** If you set `sh:closed true` and forget `rdf:type` in `sh:ignoredProperties`, SHACL will flag the node's own `a :Work` triple as an unexpected property!

---

## 3. Logical Constraints (`sh:or`, `sh:xone`) & Property Paths

- **`sh:or`**: At least one of the listed shapes must hold (e.g., an `:Agent` has `:orcid` OR `:rorId`).
- **`sh:xone`**: **Exactly one** of the listed shapes must hold (e.g., an entity is *either* a `:Researcher` OR an `:Institution`, never both).
- **Property Paths in `sh:path`**: Just like SPARQL, SHACL supports sequence paths `( :authored :fundedBy )`, inverse paths `[ sh:inversePath :authored ]`, and alternative paths `[ sh:alternativePath ( :title rdfs:label ) ]`.

---

## 4. Common Mistakes & How to Avoid Them

1. **Forgetting `sh:ignoredProperties ( rdf:type )` with `sh:closed true`:** Causes every single node to fail validation.
2. **Omitting `sh:prefixes` in `sh:sparql`:** Causes a SPARQL parse error inside `pyshacl` even though the prefixes are at the top of the `.ttl` file.
3. **Writing `sh:sparql` for simple checks:** Prefer native `sh:minCount`, `sh:maxInclusive`, or `sh:lessThan` (built-in pair comparison!) before reaching for `sh:sparql`.

---

## 5. Exercises

### Exercise 1: Built-in `sh:lessThan` vs. `sh:sparql`
Could `:startYear` and `:endYear` also be checked using `sh:lessThan`? How?

<details>
<summary>Show Solution</summary>

Yes! On `:startYear`, add `sh:lessThan :endYear` (if strictly less) or `sh:lessThanOrEquals :endYear` (to allow same-year grants), avoiding custom SPARQL altogether.

</details>

### Exercise 2: Fix the Closed Shape Bug
Why does this shape fail every valid `:Grant` node?
```turtle
:GrantShape a sh:NodeShape ;
    sh:targetClass :Grant ;
    sh:closed true ;
    sh:property [ sh:path :startYear ] .
```

<details>
<summary>Show Solution</summary>

It is missing `sh:ignoredProperties ( rdf:type )`, so the node's `rdf:type :Grant` triple violates `sh:closed true`.

</details>

### Exercise 3: Inverse Path Cardinality
Write a `sh:property` block on `:WorkShape` requiring every `:Work` to have at least one incoming `:authored` edge from a `:Researcher` using `sh:inversePath`.

<details>
<summary>Show Solution</summary>

```turtle
sh:property [
    sh:path [ sh:inversePath :authored ] ;
    sh:minCount 1 ;
    sh:class :Researcher ;
]
```

</details>

---

## Summary
- **`sh:sparql`** unlocks arbitrary cross-field validation rules using `SELECT $this`.
- **`sh:closed true`** + **`sh:ignoredProperties ( rdf:type ... )`** catches predicate typos.
- **SHACL Property Paths** (`sh:inversePath`, `sh:alternativePath`) and **logical operators** (`sh:or`, `sh:xone`) handle complex graph patterns cleanly.

## Glossary
- **`sh:sparql`:** A SHACL-SPARQL constraint executing a `SELECT $this` query where returned rows represent violations.
- **Closed Shape (`sh:closed true`):** A SHACL shape rejecting any predicate on the focus node not listed in `sh:property` or `sh:ignoredProperties`.
- **`sh:inversePath`:** A SHACL property path traversing a predicate in reverse (object to subject).

## Next Lesson
In [Lesson 7.6: ShEx (Shape Expressions) Overview](../06-shex-shape-expressions-overview/README.md) `[Niche/Interoperability]`, we compare **SHACL** against **ShEx**, the grammar-style validation language used by Wikidata and FHIR.

## Further Reading
- [W3C SHACL Specification (SHACL-SPARQL & Logical Constraints)](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)

---

## BIBLE UPDATE
- **Established:** Advanced SHACL patterns (`sh:sparql` with `sh:prefixes`, `sh:closed true` + `sh:ignoredProperties ( rdf:type )`, and `sh:inversePath`) for OpenAlex quality gates.
