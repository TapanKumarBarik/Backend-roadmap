# Lesson 7.6: ShEx (Shape Expressions) Overview `[Niche/Interoperability]`

> **Time:** ~25 minutes | **Level:** Intermediate | **Prerequisites:** Lessons 7.3–7.5

*(Track Note: **Niche / Interoperability** — **SHACL** is the W3C Recommendation and our course standard via `pyshacl`, while **ShEx** is important for interoperability with **Wikidata EntitySchemas** and **HL7 FHIR** healthcare graphs.)*

If you have ever looked at a Wikidata EntitySchema (like `E10` for *Human*) and seen a compact, TypeScript-like syntax instead of Turtle triples, you were looking at **ShEx (Shape Expressions)**.

---

## 1. SHACL vs. ShEx at a Glance

| Dimension | **SHACL** (Course Standard) | **ShEx** `[Niche/Interoperability]` |
| :--- | :--- | :--- |
| **Status** | **W3C Recommendation** | W3C Community Group Specification |
| **Syntax** | Written in **RDF** (Turtle / JSON-LD) | Compact DSL (**ShExC**) or JSON (**ShExJ**) |
| **Mental Model** | **Constraint-based** (*"Does target node X satisfy these rules?"*) | **Grammar-based** (*"Does this subgraph match this type grammar?"*) |
| **Primary Ecosystem** | Enterprise KGs, Apache Jena, GraphDB, **`pyshacl`** | **Wikidata** (`EntitySchema`), **HL7 FHIR** RDF, bioinformatics |
| **Custom Rules** | `sh:sparql` built in | Semantic actions (language-dependent) |

```mermaid
flowchart LR
    RDF["RDF Data Graph"] --> SHACL["SHACL (RDF Shapes + pyshacl) — Enterprise & Course Standard"]
    RDF --> SHEX["ShEx (Compact Grammar DSL) — Wikidata & FHIR"]
```

---

## 2. Reading ShExC Side by Side with SHACL

Here is our `:WorkShape` written in **ShExC** (Shape Expressions Compact Syntax):

```shex
PREFIX :    <https://kg.example.org/openalex/ontology#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>

:WorkShape {
  a [ :Work :JournalArticle ] ;
  :title xsd:string + ;          # 1 or more strings
  :publicationYear xsd:integer ? ; # 0 or 1 integer
  :hasDOI /^10\.[0-9]{4,9}\// ? ;  # optional regex-checked DOI
  :fundedBy @:GrantShape *         # 0 or more links matching :GrantShape
}

:GrantShape {
  a [ :Grant ]
}
```

Notice the TypeScript/regex-inspired cardinality markers:
- `+` = 1 or more (`sh:minCount 1`)
- `?` = 0 or 1 (`sh:maxCount 1`)
- `*` = 0 or more
- `@:GrantShape` = recursive shape reference (`sh:node :GrantShape`)

> [!NOTE]
> **When to Choose Which:** Use **SHACL (`pyshacl`)** for all new enterprise and backend Knowledge Graphs—it is a full W3C Recommendation, lives natively in Turtle alongside your ontology, and supports `sh:sparql`. Learn to *read* **ShEx** when consuming or contributing schemas to **Wikidata** or **FHIR**.

---

## 3. Quick Python Comparison: Inspecting Cardinality Markers

```python
# Mapping ShExC cardinality symbols to SHACL sh:minCount / sh:maxCount
SHEX_TO_SHACL = {
    "+": {"sh:minCount": 1, "sh:maxCount": None},
    "?": {"sh:minCount": 0, "sh:maxCount": 1},
    "*": {"sh:minCount": 0, "sh:maxCount": None},
    "1": {"sh:minCount": 1, "sh:maxCount": 1},
}

for sym, bounds in SHEX_TO_SHACL.items():
    print(f"ShEx '{sym}' -> {bounds}")
```

---

## 4. Exercises

### Exercise 1: Translate ShExC to SHACL
What are `sh:minCount` and `sh:maxCount` for `:title xsd:string +` in ShExC?

<details>
<summary>Show Solution</summary>

`sh:minCount 1` and no `sh:maxCount` (1 or more).

</details>

### Exercise 2: Choose Between SHACL and ShEx
You are building a new OpenAlex + internal enterprise Knowledge Graph in Python (`rdflib`) and Apache Jena Fuseki. Should you write your validation contracts in SHACL or ShEx?

<details>
<summary>Show Solution</summary>

**SHACL.** It is the W3C Recommendation, integrates directly with `pyshacl` and Fuseki, and supports `sh:sparql` for cross-field rules.

</details>

### Exercise 3: Where Does ShEx Shine?
Name two major real-world ecosystems that use ShEx for RDF schema validation.

<details>
<summary>Show Solution</summary>

**Wikidata** (`EntitySchema`) and **HL7 FHIR** (healthcare RDF interoperability).

</details>

---

## Summary
- **ShEx** is a compact, grammar-style RDF schema language popular in **Wikidata** and **FHIR**.
- **SHACL** remains the W3C Recommendation and our course standard for enterprise Knowledge Graphs.

## Glossary
- **ShEx (Shape Expressions):** A concise, grammar-oriented schema language for validating and describing RDF graphs, widely used in Wikidata and FHIR.
- **ShExC:** Shape Expressions Compact Syntax, a human-readable DSL using `+`, `?`, and `*` cardinality operators.

## Next Lesson
In [Lesson 7.7: Module 7 Review & Quiz](../07-module-7-review-and-quiz/README.md), we synthesize OWA vs. CWA, HermiT reasoning, and SHACL validation, and verify your Module 7 Guided Project milestone!

## Further Reading
- [ShEx Specification](https://shexspec.github.io/spec/) — Shape Expressions Community Group
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/) — W3C Recommendation
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)

---

## BIBLE UPDATE
- **Documented:** ShEx vs. SHACL comparison (`[Niche/Interoperability]`), confirming **SHACL (`pyshacl 0.40.2`)** as the primary validation standard for OpenAlex.
