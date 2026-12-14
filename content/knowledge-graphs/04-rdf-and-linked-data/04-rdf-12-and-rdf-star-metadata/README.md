# 4.4 · RDF 1.2 and RDF-star: Statement-Level Metadata and Standard Status

<!-- hero: hld -->
**Track 04: RDF and Linked Data · Lesson 4 of 7** · Prerequisites: [Lesson 4.1](../01-rdf-fundamentals-triples-iris-literals-blanks/README.md), [Lesson 4.2](../02-named-graphs-and-rdf-datasets/README.md) · Estimated Reading Time: 20 minutes · Target Audience: Knowledge graph engineers modeling per-edge confidence scores, temporal validity, and unasserted LLM claims in RDF.

> [!sixty]
> 1. **RDF 1.2 standardizes RDF-star.** Core RDF 1.2 specifications reached **W3C Candidate Recommendation (CR)** status in 2026, bringing first-class statement-level metadata to RDF.
> 2. **Triple terms (`<<( s p o )>>`) let statements talk about statements.** Instead of 4 verbose RDF 1.1 `rdf:Statement` reification triples, a reifier points directly to a quoted triple term via `rdf:reifies`.
> 3. **Distinguish asserted annotations (`{| ... |}`) from unasserted claims (`rdf:reifies`).** `rdf:reifies <<( s p o )>>` alone does *not* assert `s p o` as ground truth, preventing low-confidence LLM hallucinations from polluting normal queries.
> 4. **Use Named Graphs for batch metadata; use RDF 1.2 for per-edge metadata.** Named Graphs handle source/license/rollback at zero per-edge cost, while RDF 1.2 handles per-statement confidence or `validFrom`/`validTo`.
> 5. **Verify parser support before using Turtle 1.2 syntax.** Jena 5+, Oxigraph, and GraphDB support RDF 1.2; for older RDF 1.1 Python tooling, use explicit reifier IRIs as a portable fallback.

For years, Property Graph advocates had one killer argument against RDF: *"In Neo4j, I can attach `{confidence: 0.92, source: 'LLM'}` directly onto an edge—in RDF 1.1, I have to explode one edge into 4 ugly reification triples!"*

**RDF 1.2**—which officially standardizes **RDF-star**—fixes this directly. *(Standards Status Verified `2026-11-30`: Core RDF 1.2 specifications such as Concepts and Semantics reached **W3C Candidate Recommendation (CR)** status in April/November 2026; **Emerging / Active Standard** with growing support across Fuseki/Jena, Oxigraph, and GraphDB.)*

---

## Roadmap

RDF 1.2 closes the statement-metadata gap with Property Graphs while preserving strict semantic separation between ground truth and disputed claims.

After this lesson you will be able to:
- Model statement-level metadata (confidence, dates, provenance) using RDF 1.2 triple terms & `rdf:reifies`.
- Distinguish **asserted** annotations (`{| ... |}`) from **unasserted** claims (`rdf:reifies <<( ... )>>`).
- Compare RDF 1.2 with Property Graph edge properties and legacy RDF 1.1 reification.

> [!key]
> Use RDF 1.2 **triple terms** (`<<( s p o )>>`) with `rdf:reifies` to track unasserted or disputed claims safely, and Turtle 1.2 `{| ... |}` annotations for verified ground-truth edges—reserving Named Graphs for batch-level provenance.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Unasserted Hallucination Leak

An AI-assisted clinical literature team used legacy RDF 1.1 patterns to store LLM-extracted drug-gene interactions alongside confidence scores. Because engineers didn't separate *asserting a fact* from *recording metadata about a candidate claim*, a `0.23`-confidence hallucination (`DrugX treats DiseaseY`) was written directly as an asserted triple. Downstream SPARQL queries picked it up as ground truth and surfaced it in a clinician dashboard. **RDF 1.2** solves this cleanly: a reifier pointing to a **triple term** (`_:c rdf:reifies <<( s p o )>>`) lets you store and query low-confidence or disputed claims *without* asserting `s p o` as true in the graph!

### Property Graph Edge Props vs. RDF 1.1 Reification vs. RDF 1.2

| Approach | Conciseness | Can Point to Another Edge / Unasserted Claim? | Standard Status |
| :--- | :--- | :--- | :--- |
| **Neo4j LPG Edge Props** | Very high (`[:HAS_TOPIC {score: 0.92}]`) | Only via intermediate node; edges must be asserted | Widely used |
| **RDF 1.1 Standard Reification** | Verbose (`rdf:Statement`, 4 triples per edge) | Yes, but slow & awkward to query | Legacy W3C Rec |
| **RDF 1.2 / RDF-star** | High (`{\| :score 0.92 \|}` & `rdf:reifies`) | **Yes** (first-class triple terms, asserted or unasserted) | W3C Candidate Recommendation (2026) |

---

## Real-World Analogy & First-Principles Mental Model

Think of an **RDF 1.2 Triple Term** `<<( oa:W1 onto:hasTopic oa:T_KG )>>` as a **quoted sentence inside quotation marks**:

- Writing `oa:W1 onto:hasTopic oa:T_KG .` is like **signing a sworn affidavit**: you assert the fact is true.
- Writing `_:claim1 rdf:reifies <<( oa:W1 onto:hasTopic oa:T_KG )>> ; onto:confidence 0.41 .` is like **a journalist quoting a rumor**: *"Extractor v1 claims 'W1 hasTopic T_KG' with 0.41 confidence."* You can query, filter, and audit the claim without polluting ground-truth queries!
- Writing `oa:W1 onto:hasTopic oa:T_KG {| onto:score 0.92 |} .` in Turtle 1.2 is syntactic sugar that **both** asserts the triple *and* attaches the annotation to an implicit reifier.

> [!model]
> Think of an **RDF 1.2 Triple Term** `<<( s p o )>>` as a **quoted sentence inside quotation marks**: `rdf:reifies <<( s p o )>>` is a journalist reporting *"Extractor v1 claims X with 0.41 confidence"* without endorsing X as true, whereas `{| ... |}` both signs the affidavit *and* attaches metadata to it.

> [!pitfall]
> **Assuming `_:r rdf:reifies <<( s p o )>>` asserts `s p o`, or using RDF 1.2 syntax on an RDF 1.1-only parser.** Using `rdf:reifies` alone leaves `s p o` unasserted (queries for `?w onto:hasTopic ?t` return 0 rows), and older RDF 1.1 parsers will reject `<<(` or `{| ... |}`—check store support or use explicit reifier IRIs where needed.

---

## Core Concepts

### 1. RDF 1.2 Triple Terms & `rdf:reifies`
- **Triple Term:** A quoted triple `<<( oa:W1 :hasTopic oa:T_KG )>>` that can sit in the Object position of `rdf:reifies` so you can make statements *about* a statement.
- **Annotation Syntax in Turtle 1.2:** Allows compact inline annotations (`{| :score 0.92 |}`) right on an asserted triple without manually writing blank-node reification boilerplate.
- **Asserted vs. Unasserted Semantics:** Using `rdf:reifies` alone does **not** assert the inner triple; only explicit assertion (or `{| ... |}`) puts `(S, P, O)` into the active graph.

---

## Visual Diagram

```mermaid
flowchart LR
  R["Reifier Node (_:r1)"] -->|"rdf:reifies"| TT["Triple Term: <<( oa:W1 :hasTopic oa:T_KG )>>"]
  R -->|":score"| SC["0.92"]
  R -->|":extractedBy"| LLM["oa:Extractor_v2"]
```

*Caption: RDF 1.2 attaches confidence scores and provenance cleanly to a statement via triple terms and `rdf:reifies`.*

---

## Step-by-Step Runnable Walkthrough: Authoring Statement Metadata

### 1. Turtle 1.2 Inline Annotation & Unasserted Claim (For Jena/Fuseki, Oxigraph, GraphDB)

```turtle
@prefix oa:   <https://kg.example.org/openalex/> .
@prefix onto: <https://kg.example.org/openalex/ontology#> .
@prefix rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .

# 1. Asserted triple + inline RDF 1.2 annotation block:
oa:W1 onto:hasTopic oa:T_KG {| onto:score 0.92 ; onto:method "OpenAlex" |} .

# 2. Unasserted low-confidence claim (NOT in ground truth):
oa:claim_42 rdf:reifies <<( oa:W1 onto:cites oa:W99 )>> ;
            onto:score 0.38 ;
            onto:method "LLM-v1" .
```

### 2. Cross-Tool Compatible Python Pattern (`rdflib 7.6.0`)

*(Note: Support in Python `rdflib 7.6.0` for full RDF 1.2 CR syntax is evolving—for maximum compatibility across all Python tools today, model statement metadata using an explicit reifier IRI as shown below, and `PROV-O` in Module 8.)*

```python
from rdflib import Graph, Literal, Namespace, RDF, XSD

OA = Namespace("https://kg.example.org/openalex/")
ONTO = Namespace("https://kg.example.org/openalex/ontology#")


def main() -> None:
    g = Graph()
    g.bind("oa", OA)
    g.bind("onto", ONTO)

    # Step 1: Assert the high-confidence ground-truth edge
    g.add((OA["W1"], ONTO.hasTopic, OA["T_KG"]))

    # Step 2: Attach statement metadata via an explicit reifier IRI
    reifier = OA["claim/W1_hasTopic_T_KG"]
    g.add((reifier, RDF.type, ONTO.StatementMetadata))
    g.add((reifier, ONTO.subject, OA["W1"]))
    g.add((reifier, ONTO.predicate, ONTO.hasTopic))
    g.add((reifier, ONTO.object, OA["T_KG"]))
    g.add((reifier, ONTO.score, Literal(0.92, datatype=XSD.decimal)))

    # Step 3: Query only ground-truth topics with score >= 0.80
    q = """
    PREFIX onto: <https://kg.example.org/openalex/ontology#>
    SELECT ?w ?topic ?score WHERE {
      ?w onto:hasTopic ?topic .
      ?c onto:subject ?w ; onto:predicate onto:hasTopic ; onto:object ?topic ; onto:score ?score .
      FILTER(?score >= 0.80)
    }
    """
    for row in g.query(q):
        print(f"Verified: {row.w} -> {row.topic} (score={row.score})")


if __name__ == "__main__":
    main()
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Assuming `rdf:reifies <<( s p o )>>` asserts `s p o`** | Queries for `?w onto:hasTopic ?t` return 0 rows | Assert `s p o` explicitly or use Turtle 1.2 `{| ... |}` syntax for ground truth |
| **Using RDF 1.2 syntax on an RDF 1.1-only parser** | Parser throws syntax error on `<<(` or `{| ... |}` | Check store version (Jena 5+, Oxigraph, GraphDB) or use explicit reifier IRIs |
| **Overusing reification for batch-level provenance** | Graph size quadruples unnecessarily | Use **Named Graphs** (Lesson 4.2) for batch/source metadata; reserve RDF 1.2 for per-edge metadata |
| **Attaching mutable properties directly to entities** | Can't tell which edge a confidence score belongs to | Always bind `confidence`, `validFrom`, `validTo` to the **statement** (reifier), not the node |

---

## Graded Practice Exercises

### 1. Easy: Spot the Use Case
Give two examples of metadata better suited to RDF 1.2 annotations than plain triples.

<details>
<summary>Show Solution</summary>

1. LLM extraction confidence score (`0.87`) on a `W1 :cites W2` edge.
2. Start/end dates (`2020`–`2024`) on an `Author :affiliatedWith Institution` edge.

</details>

### 2. Medium: Compare with Neo4j Reification
How does RDF 1.2 compare to Lesson 2.4's `:Authorship` intermediate node?

<details>
<summary>Show Solution</summary>

Neo4j uses edge properties for simple key-values and intermediate nodes for 3+ entity links; RDF 1.2 lets you annotate an edge cleanly *and* link it to other IRIs (like `Extractor_v2`) without inventing intermediate entity classes.

</details>

### 3. Hard: Unverified Claim Modeling
Model *"Extractor v1 claims Paper W1 cites Paper W2 with confidence 0.41"* **without** asserting `W1 cites W2` as ground truth in Turtle 1.2.

<details>
<summary>Show Solution</summary>

```turtle
_:claim1 rdf:reifies <<( oa:W1 onto:cites oa:W2 )>> ;
         onto:confidence 0.41 ;
         onto:claimedBy oa:Extractor_v1 .
```

</details>

### 4. Architecture (2-Minute Interview Answer): Handling Conflicting LLM Extractions in a KG
*"Your Knowledge Graph receives conflicting facts from two LLM extractors (e.g., Extractor A says Author X is at MIT with 0.91 confidence; Extractor B says Stanford with 0.45 confidence). How do you model this cleanly in RDF?"*

<details>
<summary>Show Solution</summary>

1. **Never overwrite or assert unverified claims directly** into the ground-truth graph.
2. **Store candidate claims as unasserted RDF 1.2 triple terms** (`_:c1 rdf:reifies <<( oa:AuthorX onto:affiliatedWith oa:MIT )>> ; onto:confidence 0.91`) alongside each extractor's **Named Graph** for batch rollback.
3. **Promote only validated claims** (e.g., `confidence >= 0.85` or human-approved) as asserted triples (`oa:AuthorX onto:affiliatedWith oa:MIT {| onto:confidence 0.91 |}`), keeping downstream RAG and SPARQL queries 100% clean while preserving full auditability of rejected claims.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Separate Asserted Ground Truth (`{| ... |}`) from Unasserted Claims (`rdf:reifies`)**
>
> **Input (Turtle 1.2):**
> ```turtle
> @prefix oa:   <https://kg.example.org/openalex/> .
> @prefix onto: <https://kg.example.org/openalex/ontology#> .
> @prefix rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
>
> # Verified fact
> oa:W1 onto:hasTopic oa:T_KG {| onto:score 0.95 |} .
>
> # Unverified LLM candidate
> oa:claim_1 rdf:reifies <<( oa:W1 onto:hasTopic oa:T_Quantum )>> ;
>            onto:score 0.31 .
> ```
>
> **Task:** Trace what a standard ground-truth SPARQL query `SELECT ?t WHERE { oa:W1 onto:hasTopic ?t }` returns vs. an audit query inspecting `rdf:reifies`.
>
> **Expected Output:**
> ```text
> Ground-truth query: ?t = oa:T_KG only (oa:T_Quantum is NOT returned!)
> Audit query:        ?claim = oa:claim_1, ?t = oa:T_Quantum, ?score = 0.31
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```sparql
> # Ground-truth query (clean!)
> SELECT ?t WHERE { oa:W1 onto:hasTopic ?t }
>
> # Audit query for unasserted LLM claims
> SELECT ?claim ?t ?score WHERE {
>   ?claim rdf:reifies <<( oa:W1 onto:hasTopic ?t )>> ;
>          onto:score ?score .
> }
> ```
>
> **Why it works:** Turtle 1.2 `{| ... |}` both asserts `oa:W1 onto:hasTopic oa:T_KG` and attaches an annotation, whereas `rdf:reifies <<( ... )>>` alone only quotes the triple term without asserting it into the active graph.
>
> </details>

> [!exercise]
> **Lab 2: Portable Reifier Pattern in `rdflib` for Temporal Validity**
>
> **Input:** An affiliation edge `oa:A1 onto:affiliatedWith oa:MIT` valid from `2020-01-01` to `2024-12-31`.
>
> **Task:** Model this edge and its temporal bounds in `rdflib` using an explicit reifier IRI (`oa:claim/A1_MIT_2020`) and query affiliations active in `2022`.
>
> **Expected Output:**
> ```text
> Active in 2022: oa:A1 -> oa:MIT (2020-01-01 to 2024-12-31)
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph, Literal, Namespace, RDF, XSD
>
> OA = Namespace("https://kg.example.org/openalex/")
> ONTO = Namespace("https://kg.example.org/openalex/ontology#")
>
> g = Graph()
> g.add((OA["A1"], ONTO.affiliatedWith, OA["MIT"]))
> r = OA["claim/A1_MIT_2020"]
> g.add((r, RDF.type, ONTO.StatementMetadata))
> g.add((r, ONTO.subject, OA["A1"]))
> g.add((r, ONTO.predicate, ONTO.affiliatedWith))
> g.add((r, ONTO.object, OA["MIT"]))
> g.add((r, ONTO.validFrom, Literal("2020-01-01", datatype=XSD.date)))
> g.add((r, ONTO.validTo, Literal("2024-12-31", datatype=XSD.date)))
>
> q = """
> PREFIX onto: <https://kg.example.org/openalex/ontology#>
> PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
> SELECT ?a ?inst WHERE {
>   ?a onto:affiliatedWith ?inst .
>   ?r onto:subject ?a ; onto:predicate onto:affiliatedWith ; onto:object ?inst ;
>      onto:validFrom ?from ; onto:validTo ?to .
>   FILTER(?from <= "2022-06-01"^^xsd:date && ?to >= "2022-06-01"^^xsd:date)
> }
> """
> print(list(g.query(q)))
> ```
>
> **Why it works:** Binding `validFrom`/`validTo` to the statement reifier (not the `Author` or `Institution` node) preserves exact per-affiliation dates even when an author has multiple affiliations across time.
>
> </details>

---

### Spot the Bug Challenge

What two bugs break this RDF 1.2 pipeline?

```turtle
@prefix oa:   <https://kg.example.org/openalex/> .
@prefix onto: <https://kg.example.org/openalex/ontology#> .
@prefix rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .

# Bug 1: Expecting this to appear in `SELECT ?t WHERE { oa:W1 onto:hasTopic ?t }`
oa:claim_9 rdf:reifies <<( oa:W1 onto:hasTopic oa:T_KG )>> ;
           onto:score 0.96 .

# Bug 2: Attaching edge confidence directly to the Work node
oa:W1 onto:edgeConfidence 0.96 .
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Unasserted `rdf:reifies` Trap:** `oa:claim_9 rdf:reifies <<( oa:W1 onto:hasTopic oa:T_KG )>>` does *not* assert `oa:W1 onto:hasTopic oa:T_KG`. Standard queries for `?w onto:hasTopic ?t` return 0 rows. Use `{| onto:score 0.96 |}` (or assert the base triple explicitly) for verified facts.
2. **Node-Level Property Ambiguity:** Putting `onto:edgeConfidence` on `oa:W1` makes it impossible to know *which* of `W1`'s 20 edges has `0.96` confidence. Always attach statement metadata to the reifier.

**Fixed Turtle 1.2:**
```turtle
oa:W1 onto:hasTopic oa:T_KG {| onto:score 0.96 |} .
```

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (**100M edges**), using legacy RDF 1.1 `rdf:Statement` reification for batch-level provenance (e.g., `"from OpenAlex 2026 dump"`) explodes graph size by **4x–5x** (400M–500M extra triples), whereas Named Graphs add **1 triple per batch**.

```mermaid
flowchart LR
  E["100M Edges Needing Metadata"] -->|"Batch-level (source/license)"| NG["Named Graph: 100M quads + 1 metadata triple"]
  E -->|"Legacy RDF 1.1 Reification"| R11["500M+ triples (4x index & RAM bloat)"]
  E -->|"RDF 1.2 Triple Terms (per-edge score)"| R12["Compact Triple Terms + Targeted Reifiers"]
```

- **1x (1M edges):** Legacy reification adds 4M triples—annoying but fits in RAM.
- **10x (100M edges):** Legacy reification adds 400M triples, blowing up triple-store indexes. Reserve RDF 1.2 for **per-edge** metadata (`confidence`, `validFrom`), and use **Named Graphs** for batch/source metadata.

---

### When to Use vs. When NOT to Use

| Metadata Granularity | Use RDF 1.2 (`rdf:reifies` / `{| ... |}`)? | Better Alternative / Anti-Pattern Warning |
| :--- | :--- | :--- |
| **Per-edge LLM confidence or `validFrom`/`validTo`** | **Yes** | Never attach edge confidence directly to a subject node |
| **Unverified / disputed LLM claims** | **Yes** (`rdf:reifies <<( ... )>>`) | Don't assert low-confidence claims directly into ground truth |
| **Batch/source license & atomic rollback** | **No** (Use **Named Graphs**) | Anti-pattern: reifying 50M triples just to record their source file |
| **RDF 1.1-only Python/store parser** | **No** (Use explicit reifier IRIs) | Don't send `<<(` or `{| ... |}` to parsers lacking RDF 1.2 CR support |

---

### Explain Out Loud in 60s (Active Recall)

1. **What is the semantic difference between `rdf:reifies <<( s p o )>>` and Turtle 1.2 `{| ... |}`?**
   <details>
   <summary>Model Answer</summary>
   `_:r rdf:reifies <<( s p o )>>` creates a reifier pointing to a quoted triple term *without* asserting `(s, p, o)` as true in the graph—ideal for unverified or low-confidence LLM claims. Turtle 1.2 `s p o {| ... |}` is syntactic sugar that *both* asserts `(s, p, o)` as ground truth *and* attaches the annotation to an implicit reifier.
   </details>

2. **How do you decide between Named Graphs and RDF 1.2 for provenance?**
   <details>
   <summary>Model Answer</summary>
   Use Named Graphs for coarse-grained metadata shared across an entire source, ingestion batch, or tenant (like `dcterms:license` or atomic `DROP GRAPH` rollbacks) at zero per-edge cost. Use RDF 1.2 for fine-grained metadata that varies per individual edge, such as confidence scores or temporal validity windows.
   </details>

3. **Why is RDF 1.2 superior to legacy RDF 1.1 `rdf:Statement` reification?**
   <details>
   <summary>Model Answer</summary>
   Legacy RDF 1.1 reification requires 4 verbose triples (`rdf:type rdf:Statement`, `rdf:subject`, `rdf:predicate`, `rdf:object`) for every annotated edge and is painful to query. RDF 1.2 introduces first-class triple terms (`<<( s p o )>>`) and concise `{| ... |}` annotations while cleanly separating asserted facts from unasserted claims.
   </details>

---

## Interview questions

> [!interview]
> **How does RDF 1.2 prevent low-confidence LLM extractions from polluting ground-truth SPARQL queries?**  
> In RDF 1.2, `_:claim rdf:reifies <<( s p o )>> ; onto:score 0.38 .` records metadata about a **quoted triple term** *without* asserting `(s, p, o)` into the active graph. Only facts promoted to asserted triples (or written with `{| ... |}`) appear in standard `?w onto:hasTopic ?t` queries.

> [!interview]
> **How does RDF 1.2 compare to Neo4j edge properties and legacy RDF 1.1 reification?**  
> Legacy RDF 1.1 reification requires 4 verbose triples (`rdf:Statement`, `rdf:subject`, `rdf:predicate`, `rdf:object`) per edge. Neo4j edge properties are concise but only attach flat key-values to *asserted* edges. RDF 1.2 matches Neo4j's conciseness with `{| ... |}` while also supporting **unasserted** claims and linking edges to full IRI entities.

> [!interview]
> **When should you store metadata in a Named Graph vs. an RDF 1.2 statement annotation?**  
> Use **Named Graphs** for metadata shared by an entire batch, source, or tenant (`dcterms:license`, `graph/llm-v2` rollback). Use **RDF 1.2** for metadata that varies per individual statement (`confidence`, `validFrom`, `validTo`).

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question RDF 1.2 & RDF-star Quiz](/practice/quizzes/kg-rdf-12-and-rdf-star/).

1. What is the W3C standards status of core RDF 1.2 specifications as of late 2026?
   - A) Candidate Recommendation (CR)
   - B) Deprecated since 2010
   - C) Proprietary to Neo4j
   - D) Draft SQL extension
2. What problem does RDF 1.2 / RDF-star solve?
   - A) Attaching statement-level metadata (confidence, provenance, dates) cleanly to triples
   - B) Replacing Python
   - C) Deleting IRIs
   - D) Running Docker
3. Does `_:r rdf:reifies <<( s p o )>>` automatically assert `s p o` as true?
   - A) No — it only creates a reifier for the triple term
   - B) Yes, always
   - C) It deletes `s`
   - D) Only in CSV

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

> [!cheatsheet] RDF 1.2 & RDF-star — Master Cheat Sheet
> ### 1. Core Syntax (Turtle 1.2)
> - **Triple Term:** `<<( s p o )>>` — quoted statement in Object position of `rdf:reifies`.
> - **Unasserted Claim:** `_:c rdf:reifies <<( s p o )>> ; onto:score 0.38 .` (does NOT assert `s p o`).
> - **Asserted Annotation:** `s p o {| onto:score 0.92 |} .` (asserts `s p o` AND annotates it).
>
> ### 2. Architectural Choice
> - **Named Graphs:** Batch/source/license/rollback granularity.
> - **RDF 1.2:** Per-edge confidence, temporal bounds, extractor lineage.
> - **RDF 1.1 Fallback:** Explicit reifier IRI (`oa:claim/...`) when targeting RDF 1.1-only parsers.
>
> ### 3. Modeling Checklist
> - [ ] Keep unverified or low-confidence LLM extractions unasserted via `rdf:reifies`
> - [ ] Promote validated facts to asserted triples (or `{| ... |}` annotations)
> - [ ] Attach `confidence`, `validFrom`, and `validTo` to the statement reifier, never the entity node
> - [ ] Verify target triple store RDF 1.2 CR support (Jena 5+, Oxigraph, GraphDB)

---

## Guided Project Update
- **Added:** Statement-level confidence modeling pattern for Module 8/10 NLP & LLM extraction.

---

## Summary
1. **RDF 1.2 (W3C Candidate Recommendation 2026)** standardizes **RDF-star** triple terms and `rdf:reifies`.
2. It bridges the gap with Property Graph edge properties while keeping W3C semantics.
3. Unasserted triple terms let you track low-confidence or disputed claims safely.

---

## Glossary
- **RDF 1.2 / RDF-star:** The W3C extension to RDF introducing quoted **triple terms** and `rdf:reifies` for statement-level metadata.
- **Triple Term:** An RDF triple embedded inside another triple (`<<( s p o )>>`) so metadata can be attached to it.

---

## Next Lesson
In [Lesson 4.5: Linked Data Principles, 5-Star Open Data, and FAIR Principles](../05-linked-data-and-fair-principles/README.md), you will learn how to publish Knowledge Graphs so anyone—and any AI—can discover and reuse them cleanly.

---

## Further Reading
- [W3C RDF & SPARQL Working Group](https://www.w3.org/groups/wg/rdf-star/) — W3C
- [RDF 1.2 Concepts and Abstract Data Model (CR)](https://www.w3.org/TR/rdf12-concepts/) — W3C
