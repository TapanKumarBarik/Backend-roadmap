# Lesson 7.6: ShEx (Shape Expressions) Overview `[Niche/Interoperability]`

<!-- hero: hld -->
**Track 07: Reasoning and Validation · Lesson 6 of 7** · Prerequisites: [Lesson 7.3](../03-shacl-fundamentals-shapes-and-constraints/README.md)–[Lesson 7.5](../05-shacl-sparql-constraints-and-advanced-rules/README.md) · ~25 minutes · Intermediate

> [!sixty]
> 1. **SHACL is the W3C Recommendation and enterprise default; ShEx is for Wikidata & FHIR interoperability.** Standardize internal KG gates on SHACL (`pyshacl`), and learn ShEx to read `EntitySchema`s in Wikidata or HL7 FHIR RDF.
> 2. **ShEx uses a compact, TypeScript-like grammar DSL (`ShExC`).** Instead of Turtle triples, ShExC writes `:WorkShape { :title xsd:string + ; :publicationYear xsd:integer ? }`.
> 3. **ShExC cardinality operators map directly to SHACL.** `+` (1 or more) = `sh:minCount 1`, `?` (0 or 1) = `sh:maxCount 1`, `*` (0 or more) = unbounded, and `1` = `minCount 1, maxCount 1`.
> 4. **Use `@:ShapeRef` for recursive/nested shapes.** In ShExC, `:fundedBy @:GrantShape *` maps to SHACL `sh:node :GrantShape`.
> 5. **Never mix ShExC and Turtle in the same `.ttl` file.** Keep `.shex` files separate from `.ttl` ontologies/shapes, or translate ShExC specs into SHACL in Python (`rdflib` + `pyshacl`).

## Roadmap

When your Knowledge Graph ingests external data from Wikidata or HL7 FHIR, you will encounter schemas written in **ShExC** rather than Turtle.

After this lesson you will be able to:
- Contrast **ShEx** (grammar-based, ShExC DSL) with **SHACL** (constraint-based, RDF/Turtle).
- Read and write basic **ShExC** shapes using `+`, `?`, `*`, regex facets, and `@ShapeRef` recursion.
- Translate cardinality and datatype rules between ShExC and SHACL in Python (`rdflib 7.6.0` / `pyshacl 0.40.2`).
- Decide when to adopt SHACL vs. when to interoperate with ShEx ecosystems.

> [!key]
> Use **SHACL (`pyshacl`)** as your default enterprise validation standard (native RDF, W3C Recommendation, `sh:sparql`), and use **ShEx (`ShExC`)** literacy to read and map external schemas from **Wikidata** and **HL7 FHIR**.

---

*(Track Note: **Niche / Interoperability** — **SHACL** is the W3C Recommendation and our course standard via `pyshacl`, while **ShEx** is important for interoperability with **Wikidata EntitySchemas** and **HL7 FHIR** healthcare graphs.)*

If you have ever looked at a Wikidata EntitySchema (like `E10` for *Human*) and seen a compact, TypeScript-like syntax instead of Turtle triples, you were looking at **ShEx (Shape Expressions)**.

---

## 1. Why the Old Way Failed vs. Why the New Way Wins

### The Production Failure Story: Fighting Wikidata & FHIR Schemas in Raw Turtle
A biomedical Knowledge Graph team needed to ingest patient-observation graphs from **HL7 FHIR RDF** and align disease entities with **Wikidata EntitySchemas**. Their engineers initially tried to reverse-engineer 400+ FHIR and Wikidata validation rules from raw prose documentation into custom Python scripts—missing nested recursive shapes and regex facets, which caused silent schema drift every time Wikidata updated an `EntitySchema`.

Once the team learned to read **ShExC** directly and map its grammar rules (`+`, `?`, `*`, `@ShapeRef`) into their internal **SHACL** pipeline, onboarding new external schemas dropped from **two weeks of manual debugging to under an hour**.

### SHACL vs. ShEx at a Glance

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

## 2. Real-World Analogy & First-Principles Mental Model

### Regex / TypeScript Interfaces vs. Database Checklists
- **ShEx is like a TypeScript `interface` or Regex Grammar:** It describes the *exact shape of a node's neighborhood* as a closed-feel grammar (`title: string+`, `year?: integer`). A node *matches* a ShEx shape if its outgoing edges can be partitioned to satisfy every production rule in the grammar.
- **SHACL is like a Building Inspector's Checklist:** Each constraint (`sh:minCount 1`, `sh:sparql`) independently tests the target node and emits a structured `sh:ValidationResult` for every rule that fails.

---

## 3. Reading ShExC Side by Side with SHACL

Here is our `:WorkShape` written in **ShExC** (Shape Expressions Compact Syntax):

```shex
PREFIX :    <https://kg.example.org/openalex/ontology#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>

:WorkShape {
  a [ :Work :JournalArticle ] ;
  :title xsd:string + ;            # 1 or more strings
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

> [!model]
> Think of **ShEx vs. SHACL** as **TypeScript `interface` vs. Building Inspector's Checklist**: ShEx checks whether a node's outgoing edges match a compact structural grammar (`+`, `?`, `*`, `@ShapeRef`), while SHACL runs independent RDF constraint rules (`sh:minCount`, `sh:sparql`) and emits `sh:ValidationResult` tickets.

> [!pitfall]
> **Mixing ShExC into `.ttl` Files:** Because ShExC looks superficially like Turtle (`PREFIX`, braces `{ }`), teams sometimes paste ShExC blocks into `.ttl` files—causing `rdflib.Graph().parse()` to crash with a Turtle syntax error. Always keep `.shex` files separate or translate them to SHACL.

---

## 4. Step-by-Step Runnable Walkthrough: ShExC-to-SHACL Translator (`rdflib 7.6.0` + `pyshacl 0.40.2`)

You can programmatically map ShExC-style cardinality specs (`+`, `?`, `*`, `1`) into an executable **SHACL** graph and validate OpenAlex data with `pyshacl`:

```python
from rdflib import BNode, Graph, Literal, Namespace
from rdflib.namespace import RDF, XSD
from pyshacl import validate

SH = Namespace("http://www.w3.org/ns/shacl#")
ONTO = Namespace("https://kg.example.org/openalex/ontology#")

SHEX_TO_SHACL = {
    "+": (1, None),
    "?": (0, 1),
    "*": (0, None),
    "1": (1, 1),
}

# Build a SHACL NodeShape from a ShEx-style compact spec
shex_fields = [
    (ONTO.title, XSD.string, "+"),
    (ONTO.publicationYear, XSD.integer, "?"),
]

shapes = Graph()
shape_uri = ONTO.WorkShape
shapes.add((shape_uri, RDF.type, SH.NodeShape))
shapes.add((shape_uri, SH.targetClass, ONTO.Work))

for prop, dtype, card in shex_fields:
    min_c, max_c = SHEX_TO_SHACL[card]
    b = BNode()
    shapes.add((shape_uri, SH.property, b))
    shapes.add((b, SH.path, prop))
    shapes.add((b, SH.datatype, dtype))
    if min_c:
        shapes.add((b, SH.minCount, Literal(min_c)))
    if max_c is not None:
        shapes.add((b, SH.maxCount, Literal(max_c)))

data_ttl = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix oa: <https://kg.example.org/openalex/> .
oa:w1 a :Work ; :publicationYear 2024 .
"""
conforms, _, report = validate(Graph().parse(data=data_ttl, format="turtle"), shacl_graph=shapes)
print("Conforms?", conforms)
print(report)
```

**Expected Output:**
```text
Conforms? False
Validation Report
Conforms: False
Results (1):
Constraint Violation in MinCountConstraintComponent:
  Focus Node: oa:w1
  Result Path: :title
  Message: Less than 1 values on oa:w1->:title
```

---

## 5. Quiz

Test your understanding with these 5 quick questions, or take the full [16-question ShEx Overview Quiz](/practice/quizzes/kg-shex-overview/).

<details>
<summary><strong>1. Which ShExC operator means 1 or more (`sh:minCount 1`)?</strong></summary>

`+` (whereas `?` means 0 or 1, and `*` means 0 or more).
</details>

<details>
<summary><strong>2. Which two major ecosystems rely heavily on ShEx?</strong></summary>

**Wikidata** (`EntitySchema`) and **HL7 FHIR** RDF (plus bioinformatics).
</details>

<details>
<summary><strong>3. For a new enterprise Knowledge Graph in Python (`rdflib` + `pyshacl`), which standard should be your default?</strong></summary>

**SHACL**—it is the W3C Recommendation, lives natively in RDF/Turtle, and supports `sh:sparql` cross-field rules.
</details>

<details>
<summary><strong>4. How does ShExC's `@:GrantShape` translate into SHACL?</strong></summary>

`sh:node :GrantShape` on the `sh:PropertyShape` (nested/recursive shape validation).
</details>

<details>
<summary><strong>5. What happens if you paste ShExC syntax into a `.ttl` file parsed by `rdflib`?</strong></summary>

`rdflib.Graph().parse(..., format="turtle")` raises a syntax error because ShExC is a separate DSL, not Turtle RDF.
</details>

---

## 6. Production Anti-Patterns

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Mixing ShExC and Turtle in the same `.ttl` file** | `rdflib.Graph().parse()` throws a Turtle syntax error | Keep `.shex` files separate from `.ttl` SHACL/ontology files |
| **Using ShEx when you need cross-field SPARQL rules** | Forced to write custom host-language semantic actions | Use **SHACL (`sh:sparql`)** for cross-field arithmetic/date checks |
| **Ignoring `@ShapeRef` recursion in Wikidata/FHIR** | Flat validators miss nested entity validation errors | Map `@ShapeRef` to SHACL `sh:node` for nested shape validation |
| **Rewriting FHIR/Wikidata ShEx schemas from scratch** | Manual translation drifts from upstream standards | Parse/translate ShExC/ShExJ systematically or run a ShEx validator on ingest |

---

## 6. Practice Exercises

### Exercise 1 (Easy): Translate ShExC to SHACL
What are `sh:minCount` and `sh:maxCount` for `:title xsd:string +` in ShExC?

<details>
<summary>Show Solution</summary>

`sh:minCount 1` and no `sh:maxCount` (1 or more).

</details>

### Exercise 2 (Medium): Choose Between SHACL and ShEx
You are building a new OpenAlex + internal enterprise Knowledge Graph in Python (`rdflib`) and Apache Jena Fuseki. Should you write your validation contracts in SHACL or ShEx?

<details>
<summary>Show Solution</summary>

**SHACL.** It is the W3C Recommendation, integrates directly with `pyshacl` and Fuseki, and supports `sh:sparql` for cross-field rules.

</details>

### Exercise 3 (Hard): Convert a ShExC Shape to SHACL Turtle
Translate `:fundedBy @:GrantShape *` and `:hasDOI /^10\.[0-9]{4,9}\// ?` into SHACL `sh:property` blocks.

<details>
<summary>Show Solution</summary>

```turtle
sh:property [
    sh:path :fundedBy ;
    sh:node :GrantShape ;
] ;
sh:property [
    sh:path :hasDOI ;
    sh:maxCount 1 ;
    sh:pattern "^10\\.[0-9]{4,9}/" ;
] .
```

</details>

### Exercise 4 (Architecture — 2-Minute Interview Answer): SHACL vs. ShEx in Practice
*"When should an engineering team use SHACL vs. ShEx, and how do they coexist?"*

<details>
<summary>Show Solution</summary>

**2-Minute Answer:** **SHACL** is the W3C Recommendation and our default choice for enterprise Knowledge Graphs because shapes are native RDF triples (stored and versioned right alongside the ontology), `pyshacl` / Jena / GraphDB support it out of the box, and `sh:sparql` handles cross-field rules. **ShEx** is a compact, grammar-style DSL (`+`, `?`, `*`) that excels for human readability and dominates in **Wikidata (`EntitySchema`)** and **HL7 FHIR**. In practice, we standardize internal ETL validation on **SHACL**, while keeping **ShEx** literacy to consume or map external schemas from Wikidata and healthcare standards.

</details>

---

## Summary
- **ShEx** is a compact, grammar-style RDF schema language popular in **Wikidata** and **FHIR**.
- **SHACL** remains the W3C Recommendation and our course standard for enterprise Knowledge Graphs.
- ShExC cardinality operators (`+`, `?`, `*`, `@ShapeRef`) map cleanly to SHACL (`sh:minCount`, `sh:maxCount`, `sh:node`).

---

## Glossary
- **ShEx (Shape Expressions):** A concise, grammar-oriented schema language for validating and describing RDF graphs, widely used in Wikidata and FHIR.
- **ShExC:** Shape Expressions Compact Syntax, a human-readable DSL using `+`, `?`, and `*` cardinality operators.

---

## Interview questions

> [!interview]
> **How do SHACL and ShEx differ in mental model and syntax?**  
> **SHACL** is a W3C Recommendation using a **constraint-based** mental model written directly in **RDF** (Turtle/JSON-LD), with built-in `sh:sparql` for cross-field rules. **ShEx** is a **grammar-based** schema language using a compact TypeScript/regex-like DSL (**ShExC**) or JSON (**ShExJ**) that describes the shape of a node's neighborhood.

> [!interview]
> **When would you choose ShEx vs. SHACL in production?**  
> Choose **SHACL (`pyshacl`)** as the default for enterprise/backend Knowledge Graphs—it versions cleanly in Turtle alongside your OWL ontology and supports `sh:sparql`. Use **ShEx** literacy (or a ShEx validator) when interoperating with **Wikidata `EntitySchema`s** or **HL7 FHIR RDF** healthcare graphs.

> [!interview]
> **How do ShExC cardinality operators and shape references map to SHACL?**  
> `+` maps to `sh:minCount 1`, `?` maps to `sh:maxCount 1`, `*` maps to unbounded (no min/max), `1` maps to `sh:minCount 1 ; sh:maxCount 1`, regex facets like `/^10\./` map to `sh:pattern`, and `@:GrantShape` maps to `sh:node :GrantShape`.

---

## One-Page Master Cheat Sheet

> [!cheatsheet] ShEx (Shape Expressions) Overview — Master Cheat Sheet
> ### 1. ShEx vs. SHACL
> - **SHACL (Enterprise Default):** W3C Recommendation, native RDF/Turtle, `pyshacl`, `sh:sparql`.
> - **ShEx (Interoperability):** Compact grammar DSL (`ShExC`) used by **Wikidata** & **HL7 FHIR**.
>
> ### 2. ShExC → SHACL Mapping
> - **`+` (1+):** `sh:minCount 1` | **`?` (0–1):** `sh:maxCount 1` | **`*` (0+):** unbounded | **`1`:** `minCount 1, maxCount 1`
> - **`/^10\./`:** `sh:pattern "^10\\."` | **`@:GrantShape`:** `sh:node :GrantShape`
>
> ### 3. Interoperability Checklist
> - [ ] Standardize internal ETL validation on **SHACL (`pyshacl`)**
> - [ ] Keep `.shex` files separate from `.ttl` files
> - [ ] Map `@ShapeRef` to `sh:node` when translating Wikidata/FHIR schemas to SHACL

---

---

## Practice Labs & Active Recall

### Guided Lab 1: Translate a Wikidata-Style ShExC Shape to SHACL
> [!exercise]
> **Goal:** Translate the ShExC `:AuthorShape` below into an equivalent SHACL `sh:NodeShape` in Turtle.
>
> **Input (ShExC):**
> ```shex
> PREFIX :    <https://kg.example.org/openalex/ontology#>
> PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
>
> :AuthorShape {
>   a [ :Researcher ] ;
>   :fullName xsd:string 1 ;
>   :orcid /^0000-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X]$/ ? ;
>   :affiliatedWith @:InstShape +
> }
> ```
>
> **Expected Output:** Equivalent SHACL `:AuthorShape` with `sh:minCount`/`sh:maxCount`, `sh:pattern`, and `sh:node :InstShape`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```turtle
> :AuthorShape a sh:NodeShape ;
>     sh:targetClass :Researcher ;
>     sh:property [ sh:path :fullName ; sh:datatype xsd:string ; sh:minCount 1 ; sh:maxCount 1 ] ;
>     sh:property [ sh:path :orcid ; sh:maxCount 1 ; sh:pattern "^0000-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X]$" ] ;
>     sh:property [ sh:path :affiliatedWith ; sh:minCount 1 ; sh:node :InstShape ] .
> ```
>
> **Why it works:** `1` maps to `minCount 1 ; maxCount 1`, `?` maps to `maxCount 1`, `+` maps to `minCount 1`, regex literals map to `sh:pattern` (with `^...$` anchors), and `@:InstShape` maps to `sh:node :InstShape`.
>
> </details>

### Guided Lab 2: Extend the Python ShEx-to-SHACL Translator for `@ShapeRef`
> [!exercise]
> **Goal:** Extend the Python translator in Section 4 so a field tuple `(prop, None, "+", ONTO.GrantShape)` emits `sh:node ONTO.GrantShape` instead of `sh:datatype`.
>
> **Input:** `shex_fields = [(ONTO.title, XSD.string, "+", None), (ONTO.fundedBy, None, "*", ONTO.GrantShape)]`
>
> **Expected Output:** `shapes` graph contains `(b, SH.node, ONTO.GrantShape)` for `:fundedBy`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> for prop, dtype, card, shape_ref in shex_fields:
>     min_c, max_c = SHEX_TO_SHACL[card]
>     b = BNode()
>     shapes.add((shape_uri, SH.property, b))
>     shapes.add((b, SH.path, prop))
>     if dtype is not None:
>         shapes.add((b, SH.datatype, dtype))
>     if shape_ref is not None:
>         shapes.add((b, SH.node, shape_ref))
>     if min_c:
>         shapes.add((b, SH.minCount, Literal(min_c)))
>     if max_c is not None:
>         shapes.add((b, SH.maxCount, Literal(max_c)))
> ```
>
> **Why it works:** Handling literal `dtype` and object `shape_ref` (`SH.node`) uniformly in one loop keeps the ShEx-to-SHACL mapper clean without duplicating property-shape creation.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** A developer pastes a ShExC snippet directly into `shapes/openalex-shapes.ttl` and adds a cyclic reference between `:WorkShape` and `:AuthorShape`:
> ```shex
> # Inside shapes/openalex-shapes.ttl:
> :WorkShape { :authoredBy @:AuthorShape + }
> :AuthorShape { :authored @:WorkShape * }
> ```
> What are the **two** issues here (one syntax, one validation semantics)?
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **File format / syntax crash:** ShExC is *not* Turtle—`rdflib.Graph().parse(..., format="turtle")` will immediately raise a syntax error. Keep `.shex` files separate from `.ttl` files.
> 2. **Cyclic shape recursion (`:WorkShape <-> :AuthorShape`):** Mutual recursion in ShEx (or `sh:node` in SHACL) requires a cycle-aware / stratified validator (like `pyshex` or `pyshacl` with recursion tracking) and can cause infinite loops or ambiguity in naive custom translators. Keep translated shapes acyclic where possible or guard recursion depth.
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (10 shapes, 1k triples):** Manual or scripted ShEx-to-SHACL translation takes <50 ms.
- **At 10x–100x (400+ HL7 FHIR or Wikidata EntitySchemas, 100k+ triples):**
  - **Naive `@ShapeRef` recursion:** Deeply nested or cyclic shapes (`Patient -> Observation -> Practitioner -> Organization -> ...`) cause exponential backtracking in unmemoized ShEx partition matchers and slow `sh:node` traversals in `pyshacl`.
  - **Manual translation drift:** Hand-maintaining SHACL copies of 400 upstream FHIR ShEx schemas breaks every time FHIR updates a version.
- **Trace:** `400+ Cyclic ShEx Schemas` -> `Unmemoized partition matching / manual drift` -> `Backtracking blowup or silent schema mismatch`.
- **Fix:** Automate ShExJ/ShExC-to-SHACL translation in CI, flatten deep `@ShapeRef` chains into independent `sh:targetClass` `NodeShape`s where possible, and validate per-entity micro-batches.

```mermaid
flowchart LR
    EXT["Upstream Wikidata / FHIR (.shex)"] -->|"Automated CI Mapper"| SHACL["Internal SHACL (.ttl)"]
    SHACL -->|"Flat sh:targetClass Shapes"| PY["pyshacl Micro-Batch Gate"]
```

### When to Use vs. When NOT to Use

| Scenario | Use **ShEx** or **SHACL**? | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Internal enterprise KG in Python (`rdflib` + `pyshacl`) / Fuseki | **SHACL** (W3C Rec, native RDF, `sh:sparql`) | Adopting ShEx internally when your stack is already `rdflib`/`pyshacl` |
| Consuming or aligning with **Wikidata `EntitySchema`** or **HL7 FHIR RDF** | **ShEx** (read/map ShExC) | Reverse-engineering 400 FHIR rules from prose instead of reading `.shex` |
| Cross-field arithmetic or date comparisons (`endYear >= startYear`) | **SHACL (`sh:sparql` / `sh:lessThanOrEquals`)** | Writing custom host-language ShEx semantic actions |
| Storing shapes in the same `.ttl` file as your OWL ontology | **SHACL** (valid Turtle) | Pasting ShExC `{ ... }` syntax into `.ttl` files |

### Explain Out Loud in 60s (Active Recall)
1. **How do SHACL and ShEx differ in mental model and syntax?**
   <details>
   <summary>Model Answer</summary>
   SHACL is a W3C Recommendation using a constraint-based model written in RDF/Turtle with built-in `sh:sparql`. ShEx is a grammar-based schema language using a compact TypeScript/regex-like DSL (`ShExC`) that describes the shape of a node's neighborhood.
   </details>
2. **How do the ShExC operators `+`, `?`, `*`, `1`, and `@:GrantShape` map to SHACL?**
   <details>
   <summary>Model Answer</summary>
   `+` maps to `sh:minCount 1`, `?` to `sh:maxCount 1`, `*` to unbounded, `1` to `minCount 1 ; maxCount 1`, and `@:GrantShape` maps to `sh:node :GrantShape`.
   </details>
3. **When should you use SHACL vs. ShEx in production?**
   <details>
   <summary>Model Answer</summary>
   Standardize internal enterprise KGs on SHACL (`pyshacl`) for W3C support, native Turtle storage, and `sh:sparql`, while using ShEx literacy (or automated ShEx-to-SHACL mapping) to interoperate with Wikidata and HL7 FHIR.
   </details>

---

## Next Lesson
In [Lesson 7.7: Module 7 Review & Quiz](../07-module-7-review-and-quiz/README.md), we synthesize OWA vs. CWA, HermiT reasoning, and SHACL validation, and verify your Module 7 Guided Project milestone!

---

## Further Reading
- [ShEx Specification](https://shexspec.github.io/spec/) — Shape Expressions Community Group
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/) — W3C Recommendation
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
