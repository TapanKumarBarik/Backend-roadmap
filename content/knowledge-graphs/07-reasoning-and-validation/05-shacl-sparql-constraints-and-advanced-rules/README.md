# Lesson 7.5: Advanced SHACL (`sh:sparql`, Closed Shapes & Property Paths)

<!-- hero: hld -->
**Track 07: Reasoning and Validation · Lesson 5 of 7** · Prerequisites: [Lesson 7.3](../03-shacl-fundamentals-shapes-and-constraints/README.md)–[Lesson 7.4](../04-shacl-validation-in-python-with-pyshacl/README.md) · ~40 minutes · Intermediate–Advanced

> [!sixty]
> 1. **`sh:sparql` enforces cross-field and graph-pattern rules.** Embed a `SELECT $this ...` query inside a `sh:NodeShape`; any returned row flags a `sh:Violation` (or use built-in `sh:lessThanOrEquals` for simple comparisons).
> 2. **Always declare `sh:prefixes` inside `sh:sparql`.** Prefix declarations at the top of your Turtle file are *not* inherited inside `sh:select` strings.
> 3. **Use `sh:closed true` to catch predicate typos and LLM hallucinations.** Closed shapes reject any predicate not listed in `sh:property` or `sh:ignoredProperties`.
> 4. **Always include `rdf:type` in `sh:ignoredProperties`.** Setting `sh:closed true` without `sh:ignoredProperties ( rdf:type )` causes every valid node's own `a :Grant` triple to fail!
> 5. **Combine `sh:or`, `sh:xone`, and Property Paths (`sh:inversePath`).** Express mutually exclusive types (`sh:xone`), at-least-one rules (`sh:or`), and reverse edge checks (`[ sh:inversePath :authored ]`).

## Roadmap

Single-property constraints cannot catch inverted grant date ranges (`endYear < startYear`) or hallucinated typo predicates (`:titel`). Advanced SHACL closes those gaps declaratively.

After this lesson you will be able to:
- Write cross-field and graph-pattern validation rules using **`sh:sparql`** and `sh:prefixes`.
- Lock down allowed predicates on a class using **`sh:closed true`** and **`sh:ignoredProperties`**.
- Express conditional and mutually exclusive constraints using **`sh:or`**, **`sh:xone`**, and **SHACL Property Paths** (`sh:inversePath`).
- Run combined `sh:sparql` + closed-shape + inverse-path validation in Python (`pyshacl 0.40.2`).

> [!key]
> Advanced SHACL pairs `sh:sparql` (cross-field rules where `SELECT $this` rows mean violations) with `sh:closed true` (predicate allow-lists that catch typos and LLM hallucinations) and `sh:xone`/`sh:inversePath` for complex graph patterns.

---

Standard SHACL property constraints (`sh:minCount`, `sh:datatype`, `sh:pattern`) validate **one property at a time**. What about real-world cross-field rules?
- *"A Grant's `:endYear` must be greater than or equal to its `:startYear`."*
- *"A `:Work` must not have arbitrary typo predicates like `:titl` or `:yeer`!"*
- *"An `:Agent` must have either an `:orcid` OR a `:rorId` (`sh:or`)."*

In this lesson, you will master **SHACL-SPARQL (`sh:sparql`)**, **Closed Shapes (`sh:closed true`)**, **Logical Constraint Components (`sh:or`, `sh:xone`)**, and **SHACL Property Paths**.

---

## 1. Why the Old Way Failed vs. Why the New Way Wins

### The Production Failure Story: Silent Typo Predicates & Impossible Grant Dates
A research-funding Knowledge Graph validated every `:Grant` with basic SHACL (`sh:minCount 1` and `sh:datatype xsd:integer` on `:startYear` and `:endYear`). Two silent bugs still slipped into production:
1. A vendor feed contained `:startYear 2025 ; :endYear 2021` (corrupt scraped dates)—both were valid integers, so single-property SHACL passed them!
2. A developer's ETL script had a typo (`:titel` instead of `:title`) on optional metadata fields—because SHACL shapes are **open by default**, the typo predicate was silently ignored and 80,000 triples were written with a dead predicate.

### Old Way (Single-Field Open Shapes) vs. New Way (Advanced SHACL)

| Dimension | **Old Way (Basic Open Shapes)** | **New Way (`sh:sparql` + `sh:closed` + Paths)** |
| :--- | :--- | :--- |
| **Cross-Field Rules** | Custom Python post-processing scripts outside SHACL | Declarative **`sh:sparql`** / `sh:lessThanOrEquals` inside shapes |
| **Predicate Typos (`:titel`)** | Silently ignored in open shapes | Immediately rejected by **`sh:closed true`** |
| **Multi-Hop Checks** | Requires flattening properties into temp fields | Native **SHACL Property Paths** (`sh:inversePath`, sequence paths) |
| **Mutually Exclusive Types** | Hardcoded `if/elif` checks in application code | Declarative **`sh:xone`** / **`sh:or`** |

---

## 2. Real-World Analogy & First-Principles Mental Model

### The Border Customs Inspector
- **Basic SHACL (`sh:minCount`, `sh:datatype`):** Checks each item in your suitcase individually (*"Is your passport a valid string? Do you have at least 1 boarding pass?"*).
- **`sh:sparql`:** Checks **relationships between items** (*"Does the return-ticket date occur on or after the departure date?"*).
- **`sh:closed true`:** A strict **allow-list manifest** (*"Nothing is allowed in this suitcase except items explicitly listed on this form—no mystery undeclared predicates!"*).

### How `sh:sparql` Works: Returning Violations
`sh:sparql` embeds a SPARQL `SELECT` query inside a `sh:NodeShape`. For each focus node (`$this`), any row returned by the query is flagged as a **violation**:

```mermaid
flowchart TD
    NODE["Focus Node ($this: :Grant)"] --> SQ["sh:sparql SELECT $this WHERE {<br/>... FILTER(?end < ?start) }"]
    SQ -->|"0 rows returned"| OK["Valid!"]
    SQ -->|"1+ rows returned"| ERR["sh:Violation!"]
```

---

## 3. Closed Shapes, Logical Constraints & Property Paths

### Closed Shapes (`sh:closed true`) — Catching Predicate Typos
By default, SHACL shapes are **open**: extra predicates like `oa:w1 :titl "Typo"` are silently ignored. Setting **`sh:closed true`** rejects *any* predicate on a target node that isn't explicitly listed in `sh:property` or `sh:ignoredProperties`:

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

> [!model]
> Think of **`sh:closed true`** as a **strict customs allow-list**: by default, SHACL only inspects the items you declared and ignores everything else in the suitcase. `sh:closed true` bans *every* undeclared predicate (`:funderTypo`, `:titel`) unless it is explicitly whitelisted in `sh:property` or `sh:ignoredProperties`.

> [!pitfall]
> **Using `sh:closed true` on Shared Multi-Source Graphs:** If external enrichment pipelines legitimately add `prov:` or `skos:` triples to the same nodes, `sh:closed true` will reject them. Apply `sh:closed true` on strict staging/ingestion shapes (such as LLM extraction outputs) rather than shared enrichment graphs.

### Logical Constraints (`sh:or`, `sh:xone`) & Property Paths
- **`sh:or`**: At least one of the listed shapes must hold (e.g., an `:Agent` has `:orcid` OR `:rorId`).
- **`sh:xone`**: **Exactly one** of the listed shapes must hold (e.g., an entity is *either* a `:Researcher` OR an `:Institution`, never both).
- **Property Paths in `sh:path`**: Just like SPARQL, SHACL supports sequence paths `( :authored :fundedBy )`, inverse paths `[ sh:inversePath :authored ]`, and alternative paths `[ sh:alternativePath ( :title rdfs:label ) ]`.

---

## 4. Step-by-Step Runnable Walkthrough (`rdflib 7.6.0` + `pyshacl 0.40.2`)

Let's combine **`sh:sparql`** (cross-field date check) and **`sh:closed true`** (typo predicate check) in one runnable Python script:

```python
from rdflib import Graph
from pyshacl import validate

data_ttl = """
@prefix :   <https://kg.example.org/openalex/ontology#> .
@prefix oa: <https://kg.example.org/openalex/> .

oa:grant_bad a :Grant ;
    :startYear 2025 ;
    :endYear 2022 ;
    :funderTypo "NSF" .
"""

shapes_ttl = """
@prefix :    <https://kg.example.org/openalex/ontology#> .
@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix sh:  <http://www.w3.org/ns/shacl#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

:GrantShape a sh:NodeShape ;
    sh:targetClass :Grant ;
    sh:closed true ;
    sh:ignoredProperties ( rdf:type ) ;
    sh:property [ sh:path :startYear ; sh:datatype xsd:integer ; sh:minCount 1 ] ;
    sh:property [ sh:path :endYear   ; sh:datatype xsd:integer ; sh:minCount 1 ] ;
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

**Expected Output:**
```text
Conforms? False
Validation Report
Conforms: False
Results (2):
Constraint Violation in ClosedConstraintComponent:
  Focus Node: oa:grant_bad
  Result Path: :funderTypo
Constraint Violation in SPARQLConstraintComponent:
  Focus Node: oa:grant_bad
  Message: Grant endYear (2022) cannot be earlier than startYear (2025).
```

> [!TIP]
> **Remember `sh:prefixes`:** Inside `sh:sparql`, prefixes from the outer Turtle file are **not** automatically inherited! Always declare `sh:prefixes` (or use full `<IRI>`s) inside `sh:select`.

---

## 5. Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Advanced SHACL Quiz](/practice/quizzes/kg-shacl-sparql-rules/).

<details>
<summary><strong>1. What happens if you set `sh:closed true` on a `NodeShape` and forget `sh:ignoredProperties ( rdf:type )`?</strong></summary>

Every valid node fails validation because its own `rdf:type` triple is flagged as an unallowed predicate.
</details>

<details>
<summary><strong>2. Inside `sh:sparql`, what does a returned row from `SELECT $this ...` signify?</strong></summary>

A **constraint violation** on the focus node `$this`; returning 0 rows means the node passed.
</details>

<details>
<summary><strong>3. Why must you declare `sh:prefixes` inside a `sh:sparql` constraint?</strong></summary>

Because `@prefix` declarations at the top of the `.ttl` file are not automatically inherited inside the `sh:select` string literal.
</details>

<details>
<summary><strong>4. What is the difference between `sh:or` and `sh:xone`?</strong></summary>

`sh:or` requires *at least one* of the listed shapes to hold, whereas `sh:xone` requires *exactly one* (mutually exclusive) to hold.
</details>

<details>
<summary><strong>5. How do you require every `:Work` to have at least one incoming `:authored` edge from a `:Researcher`?</strong></summary>

Use an inverse property path: `sh:property [ sh:path [ sh:inversePath :authored ] ; sh:minCount 1 ; sh:class :Researcher ]`.
</details>

---

## 6. Production Anti-Patterns

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Forgetting `sh:ignoredProperties ( rdf:type )` with `sh:closed true`** | Every single valid node fails validation on `rdf:type` | Always include `rdf:type` (and `rdfs:label` if used) in `sh:ignoredProperties` |
| **Omitting `sh:prefixes` in `sh:sparql`** | `pyshacl` throws a SPARQL parse error despite prefixes at top of `.ttl` | Declare `sh:prefixes [ sh:declare [ ... ] ]` inside the shape |
| **Writing `sh:sparql` for simple comparisons** | Slower validation and verbose boilerplate | Use built-in `sh:lessThan` / `sh:lessThanOrEquals` / `sh:equals` first |
| **Putting `sh:closed true` on shared multi-source graphs** | External enrichment triples (`prov:`, `skos:`) get rejected | Use `sh:closed true` only on strict internal staging/ingestion shapes |

---

## 6. Practice Exercises

### Easy: Built-in `sh:lessThan` vs. `sh:sparql`
Could `:startYear` and `:endYear` also be checked using `sh:lessThan`? How?

<details>
<summary>Show Solution</summary>

Yes! On `:startYear`, add `sh:lessThan :endYear` (if strictly less) or `sh:lessThanOrEquals :endYear` (to allow same-year grants), avoiding custom SPARQL altogether.

</details>

### Medium: Fix the Closed Shape Bug
Why does this shape fail every valid `:Grant` node?
```turtle
:GrantShape a sh:NodeShape ;
    sh:targetClass :Grant ;
    sh:closed true ;
    sh:property [ sh:path :startYear ] .
```

<details>
<summary>Show Solution</summary>

It is missing `sh:ignoredProperties ( rdf:type )`, so the node's own `rdf:type :Grant` triple violates `sh:closed true`.

</details>

### Hard: Inverse Path Cardinality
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

### Architecture (2-Minute Interview Answer): Preventing Bad LLM Extractions with Advanced SHACL
*"How do you use Advanced SHACL (`sh:closed`, `sh:sparql`, `sh:xone`) to harden an LLM-to-KG extraction pipeline?"*

<details>
<summary>Show Solution</summary>

**2-Minute Answer:** LLMs frequently hallucinate new predicate names (e.g., `:published_year` instead of `:publicationYear`), invert date ranges, or assign mutually exclusive types. We place a **`pyshacl` validation gate** between the LLM extractor and the production triple store: (1) **`sh:closed true`** with `sh:ignoredProperties ( rdf:type )` immediately rejects any hallucinated predicate not in our ontology; (2) **`sh:xone`** ensures an extracted entity isn't simultaneously typed as `:Person` and `:Organization`; and (3) **`sh:sparql`** (or `sh:lessThanOrEquals`) catches cross-field semantic errors like `endYear < startYear`. Failed batches are routed to a dead-letter queue or fed back to the LLM for self-correction.

</details>

---

## Summary
- **`sh:sparql`** unlocks arbitrary cross-field validation rules using `SELECT $this`.
- **`sh:closed true`** + **`sh:ignoredProperties ( rdf:type ... )`** catches predicate typos and LLM hallucinations.
- **SHACL Property Paths** (`sh:inversePath`, `sh:alternativePath`) and **logical operators** (`sh:or`, `sh:xone`) handle complex graph patterns cleanly.

---

## Glossary
- **`sh:sparql`:** A SHACL-SPARQL constraint executing a `SELECT $this` query where returned rows represent violations.
- **Closed Shape (`sh:closed true`):** A SHACL shape rejecting any predicate on the focus node not listed in `sh:property` or `sh:ignoredProperties`.
- **`sh:inversePath`:** A SHACL property path traversing a predicate in reverse (object to subject).

---

## Interview questions

> [!interview]
> **How do you use Advanced SHACL to harden an LLM-to-KG extraction pipeline?**  
> Place a `pyshacl` gate between the LLM extractor and the triple store: use **`sh:closed true`** (with `sh:ignoredProperties ( rdf:type )`) to reject hallucinated predicates like `:published_year`, **`sh:xone`** to prevent mutually exclusive types (`:Person` and `:Organization`), and **`sh:sparql`** / `sh:lessThanOrEquals` to catch cross-field contradictions like `endYear < startYear`.

> [!interview]
> **When should you use `sh:lessThanOrEquals` vs. `sh:sparql`?**  
> Prefer built-in SHACL Core components like `sh:lessThan` or `sh:lessThanOrEquals` whenever comparing two direct properties on the same node—they are faster and have zero boilerplate. Reserve `sh:sparql` for multi-hop graph patterns, arithmetic, or conditional cross-field rules that Core SHACL cannot express.

> [!interview]
> **Why do all nodes fail immediately when someone adds `sh:closed true` to an existing shape?**  
> By default, `sh:closed true` checks *every* outgoing predicate on the focus node, including `rdf:type` (and `rdfs:label` if present). You must whitelist them with `sh:ignoredProperties ( rdf:type rdfs:label )`.

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Advanced SHACL (`sh:sparql`, Closed Shapes & Paths) — Master Cheat Sheet
> ### 1. Cross-Field & Logical Rules
> - **`sh:sparql`:** `SELECT $this ...` where **1+ rows = violation**, **0 rows = valid**; always declare `sh:prefixes`.
> - **Built-in Comparisons:** `sh:lessThan`, `sh:lessThanOrEquals`, `sh:equals` (prefer over `sh:sparql` when simple).
> - **Logical Operators:** `sh:or` (at least 1), `sh:xone` (exactly 1).
>
> ### 2. Closed Shapes & Property Paths
> - **`sh:closed true`:** Rejects undeclared predicates; always add `sh:ignoredProperties ( rdf:type ... )`.
> - **Property Paths:** Sequence `( :a :b )`, inverse `[ sh:inversePath :authored ]`, alternative `[ sh:alternativePath ( :title rdfs:label ) ]`.
>
> ### 3. Advanced SHACL Checklist
> - [ ] `sh:ignoredProperties ( rdf:type )` included on every `sh:closed true` shape
> - [ ] `sh:prefixes` declared inside every `sh:sparql` constraint
> - [ ] `sh:closed true` scoped to strict ingestion/staging shapes, not shared enrichment graphs

---

---

## Practice Labs & Active Recall

### Guided Lab 1: Enforce Mutually Exclusive Agent Types with `sh:xone`
> [!exercise]
> **Goal:** Write a SHACL shape targeting `:Agent` that requires every `:Agent` to be **either** a `:Researcher` **or** an `:Institution` (never both, never neither) using `sh:xone`.
>
> **Input (Failing Data):**
> ```turtle
> @prefix :   <https://kg.example.org/openalex/ontology#> .
> @prefix oa: <https://kg.example.org/openalex/> .
>
> oa:hybrid_bad a :Agent, :Researcher, :Institution .
> oa:empty_bad  a :Agent .
> oa:good_res   a :Agent, :Researcher .
> ```
>
> **Expected Output:**
> - `oa:hybrid_bad` and `oa:empty_bad` fail (`XoneConstraintComponent`); `oa:good_res` passes.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```turtle
> :AgentRoleShape a sh:NodeShape ;
>     sh:targetClass :Agent ;
>     sh:xone (
>         [ sh:class :Researcher ]
>         [ sh:class :Institution ]
>     ) .
> ```
>
> **Why it works:** `sh:xone` succeeds if and only if **exactly one** shape in the RDF list matches the focus node—catching both dual-typed entities and untyped `:Agent` records.
>
> </details>

### Guided Lab 2: Write a `sh:sparql` Rule Checking Co-Author Self-Loops
> [!exercise]
> **Goal:** Add a `sh:sparql` constraint on `:ResearcherShape` that flags a `sh:Violation` whenever a researcher has `:coauthoredWith` pointing to themselves (`oa:alice :coauthoredWith oa:alice`).
>
> **Input (Failing Data):**
> ```turtle
> oa:alice a :Researcher ; :coauthoredWith oa:alice .
> ```
>
> **Expected Output:**
> - `Conforms: False` with `SPARQLConstraintComponent` violation on `oa:alice`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```turtle
> :ResearcherShape a sh:NodeShape ;
>     sh:targetClass :Researcher ;
>     sh:sparql [
>         a sh:SPARQLConstraint ;
>         sh:message "A researcher cannot co-author with themselves." ;
>         sh:prefixes [
>             sh:declare [ sh:prefix "" ; sh:namespace "https://kg.example.org/openalex/ontology#" ]
>         ] ;
>         sh:select """
>             SELECT $this WHERE {
>                 $this :coauthoredWith $this .
>             }
>         """ ;
>     ] .
> ```
>
> **Why it works:** Any row returned by `SELECT $this` triggers a violation. Declaring `sh:prefixes` inside `sh:sparql` ensures `:coauthoredWith` resolves cleanly inside `sh:select`.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** A team enables `sh:closed true` on `:GrantShape` and adds a `sh:sparql` date check, but (1) every valid `:Grant` fails on `rdf:type`, and (2) `pyshacl` throws a SPARQL parse error on `:startYear`:
> ```turtle
> :GrantShape a sh:NodeShape ;
>     sh:targetClass :Grant ;
>     sh:closed true ;
>     sh:property [ sh:path :startYear ] ;
>     sh:property [ sh:path :endYear ] ;
>     sh:sparql [
>         sh:select "SELECT $this WHERE { $this :startYear ?s ; :endYear ?e . FILTER(?e < ?s) }"
>     ] .
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Missing `sh:ignoredProperties ( rdf:type )`:** `sh:closed true` rejects `rdf:type :Grant` unless `rdf:type` is explicitly whitelisted in `sh:ignoredProperties`.
> 2. **Missing `sh:prefixes`:** Top-level `@prefix` declarations in the `.ttl` file are not inherited inside `sh:select`. Add `sh:prefixes [ sh:declare [ sh:prefix "" ; sh:namespace "https://kg.example.org/openalex/ontology#" ] ]`.
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (1,000 triples):** `sh:sparql` executes in ~40 ms.
- **At 10x–100x (100,000+ triples):**
  - **Per-focus-node `sh:sparql` cost:** `pyshacl` executes the embedded SPARQL `SELECT` against each focus node in Python (`rdflib`), turning simple comparisons (`?end < ?start`) into **10–40 s** scans when 50,000 `:Grant` nodes are validated.
  - **`sh:closed true` on shared production graphs:** Rejects valid enrichment predicates (`prov:wasDerivedFrom`, `skos:exactMatch`) added by downstream jobs.
- **Trace:** `50k focus nodes` -> `50k Python rdflib SPARQL evaluations` -> `Linear/quadratic slowdown` -> `ETL pipeline bottleneck`.
- **Fix:** Replace simple `sh:sparql` comparisons with built-in **`sh:lessThanOrEquals`** (native Core SHACL, much faster), run bulk cross-field audits as a single set-based SPARQL query in Fuseki, and scope `sh:closed true` to strict staging/LLM ingestion shapes.

```mermaid
flowchart LR
    RULE["Cross-Field Rule"] -->|"Simple: ?start <= ?end"| CORE["sh:lessThanOrEquals (Fast Core SHACL)"]
    RULE -->|"Multi-hop / Complex"| SQ["sh:sparql or Fuseki Bulk SPARQL Audit"]
```

### When to Use vs. When NOT to Use

| Feature | Use When... | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| **`sh:closed true`** | Guarding strict LLM extraction or staging payloads against typo predicates | Enabling `sh:closed true` on shared multi-source graphs without `sh:ignoredProperties` |
| **`sh:lessThan` / `sh:lessThanOrEquals`** | Comparing two direct properties on the same node (`startYear <= endYear`) | Writing verbose `sh:sparql` for a 2-field comparison |
| **`sh:sparql`** | Multi-hop graph patterns, self-loop checks, or arithmetic rules | Forgetting `sh:prefixes` inside the `sh:sparql` block |
| **`sh:xone` / `sh:or`** | Mutually exclusive subtypes (`Researcher` vs. `Institution`) or alternative IDs | Hardcoding `if/elif` type checks in Python outside SHACL |

### Explain Out Loud in 60s (Active Recall)
1. **Why does adding `sh:closed true` without `sh:ignoredProperties ( rdf:type )` break every valid node?**
   <details>
   <summary>Model Answer</summary>
   `sh:closed true` rejects every predicate on the focus node not listed in `sh:property` or `sh:ignoredProperties`—including the node's own `rdf:type` triple. Always whitelist `rdf:type` (and `rdfs:label` if used).
   </details>
2. **How does `sh:sparql` signal a pass vs. a violation, and why is `sh:prefixes` required?**
   <details>
   <summary>Model Answer</summary>
   In `sh:sparql`, each row returned by `SELECT $this ...` represents a `sh:Violation`; returning 0 rows means the focus node passed. `sh:prefixes` is required because top-level Turtle `@prefix` declarations are not inherited inside the `sh:select` string.
   </details>
3. **When should you prefer `sh:lessThanOrEquals` over `sh:sparql`?**
   <details>
   <summary>Model Answer</summary>
   Prefer `sh:lessThan` or `sh:lessThanOrEquals` whenever comparing two direct properties on the same node (`:startYear` vs. `:endYear`)—it is faster, declarative Core SHACL without `sh:prefixes` boilerplate.
   </details>

---

## Next Lesson
In [Lesson 7.6: ShEx (Shape Expressions) Overview](../06-shex-shape-expressions-overview/README.md) `[Niche/Interoperability]`, we compare **SHACL** against **ShEx**, the grammar-style validation language used by Wikidata and FHIR.

---

## Further Reading
- [W3C SHACL Specification (SHACL-SPARQL & Logical Constraints)](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
