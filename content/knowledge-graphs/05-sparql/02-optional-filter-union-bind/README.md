# 5.2 · `OPTIONAL`, `FILTER`, `UNION`, and `BIND` in SPARQL

<!-- hero: hld -->
**Track 05: SPARQL · Lesson 2 of 7** · Prerequisites: [Lesson 5.1: SPARQL Query Fundamentals](../01-sparql-fundamentals-select-construct-ask-describe/README.md)

> [!sixty]
> 1. **`OPTIONAL` is a SQL `LEFT OUTER JOIN`.** It preserves outer rows even when optional triples are missing, leaving the unmatched variables `unbound`.
> 2. **Scope `FILTER`s on optional variables inside `OPTIONAL { ... }`.** Placing `FILTER(?yr >= 2020)` outside `OPTIONAL` evaluates `unbound >= 2020` as an error/false and silently drops every row missing `?yr`.
> 3. **Use `UNION` for heterogeneous schemas.** Combine `{ ?w dcterms:title ?t } UNION { ?w schema:name ?t }` instead of chaining `OPTIONAL`s with `||` filters.
> 4. **Compute safe defaults with `BIND` and `COALESCE`.** `BIND(COALESCE(STR(?yr), "Unknown") AS ?displayYear)` always targets a fresh variable name—never rebind an existing variable.
> 5. **Filter language tags and negation cleanly.** Use `LANGMATCHES(LANG(?t), "en")` for language tags and `FILTER NOT EXISTS { ... }` for missing relationships.

Just like Cypher's `OPTIONAL MATCH`, RDF graphs frequently have missing properties—a paper might lack a `schema:datePublished` year or a `dcterms:subject` topic. In SPARQL, **`OPTIONAL`** keeps unmatched rows, **`FILTER`** applies expressions (`>=`, `REGEX`, `LANG`, `BOUND`), **`UNION`** combines alternative graph patterns, and **`BIND`** computes new variables cleanly.

---

## Roadmap

After this lesson, you will be able to:
- Handle missing triples using `OPTIONAL` without accidentally dropping rows via outer `FILTER`s.
- Combine heterogeneous graph patterns with `UNION` and compute derived variables with `BIND` + `COALESCE`.
- Filter strings, language tags, and missing relationships using `FILTER`, `LANGMATCHES`, and `FILTER NOT EXISTS`.

> [!key]
> Treat `OPTIONAL` as a `LEFT OUTER JOIN`: keep `FILTER`s on optional variables inside the `OPTIONAL` block (or guard with `!BOUND(?var)`), normalize mixed predicates with `UNION`, and derive safe defaults with `BIND(COALESCE(...))`.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Silent `OPTIONAL` + `FILTER` Row Wipeout

An academic search dashboard ran a SPARQL query to list all OpenAlex papers alongside their publication year (`OPTIONAL { ?w schema:datePublished ?yr }`) and added `FILTER(?yr >= 2020)` at the bottom of the `WHERE` block. Over 30% of preprints—which lacked a `schema:datePublished` triple—vanished from search results! Why? In SPARQL's algebra, an `OPTIONAL` block acts as a **left join** leaving `?yr` **unbound** when missing. When `FILTER(?yr >= 2020)` runs *outside* the `OPTIONAL` block, evaluating `unbound >= 2020` produces a type error, which SPARQL treats as `false`, silently dropping the row. Moving the `FILTER` *inside* `OPTIONAL { ... }` (or guarding with `!BOUND(?yr)`) restored all preprints immediately.

### Side-by-Side Comparison

| Pattern | Behavior on Missing `?yr` | Behavior on `?yr = 2018` | Verdict |
| :--- | :--- | :--- | :--- |
| `OPTIONAL { ?w :yr ?yr } FILTER(?yr >= 2020)` | **Drops row** (`unbound >= 2020` = error/false) | Drops row | **Buggy Trap** |
| `OPTIONAL { ?w :yr ?yr . FILTER(?yr >= 2020) }` | **Keeps row** with `?yr` unbound | Keeps row with `?yr` unbound | **Safe Left Join** |
| `OPTIONAL { ?w :yr ?yr } FILTER(!BOUND(?yr) \|\| ?yr >= 2020)` | **Keeps row** with `?yr` unbound | Drops row (`2018 < 2020`) | **Safe Filter** |

---

## Real-World Analogy & First-Principles Mental Model

Think of SPARQL graph patterns as **SQL joins + spreadsheet formulas**:

- **`OPTIONAL { ... }`** is a **SQL `LEFT OUTER JOIN`**: every match from the left side survives, even if the right-hand pattern finds nothing (leaving its variables `unbound`).
- **`FILTER(...)`** is a **row-level gatekeeper** scoped to the `{ ... }` block it sits inside. Put it *inside* `OPTIONAL` if it should only filter the optional match; put it *outside* if it should filter the entire result row.
- **`UNION`** is a **SQL `UNION ALL`** between two `{ ... }` graph shapes (e.g., matching either `dcterms:title` OR `schema:name`).
- **`BIND(expr AS ?var)`** is a **computed column** (`COALESCE`, `STR`, `CONCAT`) evaluated inline as solutions flow through the `WHERE` block.

---

## Visual Diagram: The `OPTIONAL` + `FILTER` Scoping Trap

```mermaid
flowchart TD
  W["?w (Article)"] --> OPT["OPTIONAL {<br/>?w schema:datePublished ?yr .<br/>FILTER(?yr >= 2024)<br/>}"]
  OPT -->|"2025"| K1["Kept: ?yr = 2025"]
  OPT -->|"No date"| K2["Kept: ?yr = unbound"]
  W -.->|"TRAP: FILTER outside OPTIONAL"| DROP["Unbound ?yr fails -> Dropped!"]
```

*Caption: Put `FILTER`s on optional variables **inside** the `OPTIONAL { ... }` block (or guard with `!BOUND(?yr)`) so rows missing the optional triple aren't dropped.*

> [!model]
> **Block-Scoped Gatekeeper:** Think of `{ ... }` in SPARQL as a lexical scope. A `FILTER` only gates solutions inside its enclosing `{ ... }` block. Inside `OPTIONAL { ... }`, a failed `FILTER` only discards the optional right-hand match; outside `OPTIONAL`, it discards the entire row.

> [!pitfall]
> **Rebinding a Variable with `BIND`:** Writing `BIND(COALESCE(?title, "Untitled") AS ?title)` when `?title` is already bound in `WHERE` triggers a SPARQL syntax/scope error. Always assign `BIND` to a **new** variable name such as `?displayTitle`.

---

## Step-by-Step Runnable Walkthrough: Sparse Filtering, `UNION` & `BIND` in Python (`rdflib 7.6.0`)

Create `src/m5_optional_filter.py`. This self-contained example builds a small heterogeneous OpenAlex graph (some works use `dcterms:title`, others `schema:name`, and one preprint has no `datePublished`) and queries it cleanly:

```python
from rdflib import Graph

SAMPLE_TTL = """
@prefix oa: <https://kg.example.org/openalex/> .
@prefix schema: <https://schema.org/> .
@prefix dcterms: <http://purl.org/dc/terms/> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .

oa:W1 a schema:ScholarlyArticle ;
    dcterms:title "GraphRAG in Production"@en ;
    schema:datePublished 2025 ;
    dcterms:subject oa:T1 .

oa:W2 a schema:ScholarlyArticle ;
    schema:name "Graph Preprint (Undated)"@en .

oa:W3 a schema:ScholarlyArticle ;
    dcterms:title "Legacy Graph Paper"@en ;
    schema:datePublished 2019 .

oa:T1 skos:prefLabel "Knowledge Graphs"@en .
"""

QUERY = """
PREFIX schema: <https://schema.org/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>

SELECT ?w ?title ?displayYear ?topicLabel
WHERE {
  ?w a schema:ScholarlyArticle .
  # UNION handles mixed title predicates cleanly
  { ?w dcterms:title ?title . } UNION { ?w schema:name ?title . }

  # Safe OPTIONAL: FILTER is scoped INSIDE OPTIONAL
  OPTIONAL {
    ?w schema:datePublished ?yr .
    FILTER(?yr >= 2023)
  }
  OPTIONAL {
    ?w dcterms:subject/skos:prefLabel ?topicLabel .
  }

  BIND(COALESCE(STR(?yr), "Pre-2023 or Unknown") AS ?displayYear)
  FILTER(REGEX(?title, "graph", "i"))
}
ORDER BY ?w
"""


def main() -> None:
    g = Graph().parse(data=SAMPLE_TTL, format="turtle")
    for row in g.query(QUERY):
        print(f"{row.w.split('/')[-1]} | {row.title} | {row.displayYear} | {row.topicLabel}")


if __name__ == "__main__":
    main()
```

**Expected Output:**
```text
W1 | GraphRAG in Production | 2025 | Knowledge Graphs
W2 | Graph Preprint (Undated) | Pre-2023 or Unknown | None
W3 | Legacy Graph Paper | Pre-2023 or Unknown | None
```

<!-- play: kg-sparql-optional -->

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **`FILTER(?x > 5)` outside `OPTIONAL { ... ?x }`** | Rows missing `?x` are silently dropped instead of kept as unbound | Move `FILTER` inside `OPTIONAL` or guard with `FILTER(!BOUND(?x) \|\| ?x > 5)` |
| **Using `\|\|` in `FILTER` instead of `UNION` for different predicates** | Forces full scan + `OPTIONAL` bloat across unrelated triples | Use `{ ?w dcterms:title ?t } UNION { ?w schema:name ?t }` |
| **Chaining 5 `OPTIONAL`s for dense required fields** | Query planner cannot reorder joins; latency spikes 10x | Only use `OPTIONAL` for genuinely sparse/nullable properties |
| **Using `BIND` on a variable already bound in `WHERE`** | SPARQL throws a syntax/scope error (`Variable already bound`) | Always bind expressions to a **new** variable name (e.g., `?displayYear`) |

---

## Graded Practice Exercises

### 1. Easy: Filter by Language Tag
Filter `?title` to English-only literals using `FILTER(LANGMATCHES(LANG(?title), "en"))`.

<details>
<summary>Show Solution</summary>

```sparql
FILTER(LANGMATCHES(LANG(?title), "en"))
```
`LANGMATCHES` handles `"en"`, `"en-US"`, and `"EN"` case-insensitively.

</details>

### 2. Medium: `UNION` Title Fallback
Match either `dcterms:title` OR `schema:name` into `?label` using `UNION`.

<details>
<summary>Show Solution</summary>

```sparql
{ ?w dcterms:title ?label } UNION { ?w schema:name ?label }
```

</details>

### 3. Hard: `FILTER NOT EXISTS` Negation
Find all articles in `SAMPLE_TTL` that have **no** `schema:citation` links and **no** `dcterms:subject` topic.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?w ?title WHERE {
  ?w a schema:ScholarlyArticle .
  { ?w dcterms:title ?title } UNION { ?w schema:name ?title }
  FILTER NOT EXISTS { ?w schema:citation ?other }
  FILTER NOT EXISTS { ?w dcterms:subject ?topic }
}
```

</details>

### 4. Architecture (2-Minute Interview Answer): Handling Schema Drift Across Multi-Source RDF
*"Your Knowledge Graph ingests papers from OpenAlex (`dcterms:title`), Crossref (`schema:name`), and arXiv preprints (often missing `datePublished`). How do you write resilient SPARQL queries without losing records or exploding latency?"*

<details>
<summary>Show Solution</summary>

1. **Normalize mixed predicates with `UNION`** (or property path `dcterms:title|schema:name`) so heterogeneous sources map into a single projected variable (`?title`).
2. **Isolate nullable fields in `OPTIONAL` blocks**, keeping any `FILTER`s on optional variables **inside** the `OPTIONAL { ... }` scope (or guarding with `!BOUND(?var)`) so preprints without dates are never silently dropped.
3. **Provide clean defaults with `BIND(COALESCE(...))`** at the outer level so downstream APIs and RAG prompts receive deterministic display values instead of `None`.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Preserve Missing Years with Scoped `OPTIONAL` + `BIND(COALESCE(...))`**
>
> Given this input Turtle graph:
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix schema: <https://schema.org/> .
> @prefix dcterms: <http://purl.org/dc/terms/> .
>
> oa:W1 dcterms:title "GraphRAG"@en ; schema:datePublished 2025 .
> oa:W2 dcterms:title "Undated Preprint"@en .
> oa:W3 dcterms:title "Old Paper"@en ; schema:datePublished 2018 .
> ```
> Write a `SELECT` query that returns all three works, keeps `?yr` only when `?yr >= 2023`, and binds `?status` to `STR(?yr)` if present or `"Archive/Unknown"` otherwise.
>
> **Expected Output:**
> ```text
> W1 | 2025
> W2 | Archive/Unknown
> W3 | Archive/Unknown
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX dcterms: <http://purl.org/dc/terms/>
> PREFIX schema: <https://schema.org/>
>
> SELECT ?w ?status
> WHERE {
>   ?w dcterms:title ?t .
>   OPTIONAL {
>     ?w schema:datePublished ?yr .
>     FILTER(?yr >= 2023)
>   }
>   BIND(COALESCE(STR(?yr), "Archive/Unknown") AS ?status)
> }
> ORDER BY ?w
> ```
>
> **Why it works:** Putting `FILTER(?yr >= 2023)` *inside* `OPTIONAL { ... }` filters only the optional right-hand match. Both `oa:W2` (no date) and `oa:W3` (2018) survive with `?yr` unbound, so `COALESCE` falls back to `"Archive/Unknown"`.
>
> </details>

> [!exercise]
> **Lab 2: Normalize Heterogeneous Predicates with `UNION` + `LANGMATCHES`**
>
> Given:
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix schema: <https://schema.org/> .
> @prefix dcterms: <http://purl.org/dc/terms/> .
>
> oa:W1 dcterms:title "Knowledge Graphs"@en, "Graphes de connaissances"@fr .
> oa:W2 schema:name "SPARQL Guide"@en .
> ```
> Write a `SELECT` query using `UNION` that extracts only the English title/name for each work.
>
> **Expected Output:**
> ```text
> W1 | Knowledge Graphs
> W2 | SPARQL Guide
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX dcterms: <http://purl.org/dc/terms/>
> PREFIX schema: <https://schema.org/>
>
> SELECT ?w ?title
> WHERE {
>   { ?w dcterms:title ?title . }
>   UNION
>   { ?w schema:name ?title . }
>   FILTER(LANGMATCHES(LANG(?title), "en"))
> }
> ORDER BY ?w
> ```
>
> **Why it works:** `UNION` merges bindings from both predicates into a single `?title` variable, and `LANGMATCHES(LANG(?title), "en")` cleanly filters out `"Graphes de connaissances"@fr` (and handles regional tags like `en-US` too).
>
> </details>

### Spot the Bug Challenge

A developer wrote this query to list every paper along with its optional 2024+ publication year and a fallback label, but it crashes with a parse error and drops undated papers:

```sparql
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX schema: <https://schema.org/>

SELECT ?w ?yr
WHERE {
  ?w dcterms:title ?t .
  OPTIONAL { ?w schema:datePublished ?yr . }
  FILTER(?yr >= 2024)
  BIND(COALESCE(STR(?yr), "Unknown") AS ?yr)
}
```

<details>
<summary>Fix &amp; Root Cause</summary>

```sparql
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX schema: <https://schema.org/>

SELECT ?w ?displayYr
WHERE {
  ?w dcterms:title ?t .
  OPTIONAL {
    ?w schema:datePublished ?yr .
    FILTER(?yr >= 2024)
  }
  BIND(COALESCE(STR(?yr), "Unknown") AS ?displayYr)
}
```

**Root cause (2 bugs):**
1. `FILTER(?yr >= 2024)` was placed *outside* `OPTIONAL`, evaluating `unbound >= 2024` as false and dropping undated papers.
2. `BIND(... AS ?yr)` attempted to rebind `?yr`, which is already in scope from `OPTIONAL`, causing a SPARQL syntax/scope error.

</details>

### What Breaks at 10x Scale? & Trace

At 10x scale, chaining 5+ `OPTIONAL` blocks on dense or multi-valued properties (e.g., authors, affiliations, topics, funders) creates **multiplicative left-join fan-out** and prevents the query planner from reordering joins freely.

```mermaid
flowchart LR
  W["100k Works"] --> O1["OPTIONAL Author (x3)"]
  O1 --> O2["OPTIONAL Topic (x4)"]
  O2 --> O3["OPTIONAL Funder (x2)"]
  O3 --> BLOW["2.4M Intermediate Rows<br/>Before LIMIT / FILTER"]
```

**Execution Trace:**
1. Each `OPTIONAL` acts as a left-outer join that must preserve unmatched left rows, restricting join-reordering optimizations.
2. A paper with 3 authors × 4 topics × 2 funders fans out into 24 intermediate rows *per paper*.
3. **Fix:** Keep `OPTIONAL` only for genuinely sparse fields, and push `ORDER BY` + `LIMIT` into an inner `SELECT` subquery before joining optional display fields.

### When to Use vs. When NOT to Use

| Construct | When to Use | When NOT to Use | Anti-Pattern |
| :--- | :--- | :--- | :--- |
| **`OPTIONAL`** | Genuinely sparse/nullable properties | Required properties or normalizing 2 predicates | Chaining 5+ `OPTIONAL`s for dense fields or placing `FILTER` outside `OPTIONAL` |
| **`UNION`** | Heterogeneous schemas (`dcterms:title` vs `schema:name`) | Combining optional attributes that belong on the same row | Replacing `UNION` with multiple `OPTIONAL`s + `FILTER(BOUND(?a) \|\| BOUND(?b))` |
| **`BIND`** | Computing derived columns (`COALESCE`, `STR`, `CONCAT`) | Rebinding an already-bound variable in the same scope | `BIND(COALESCE(?x, "N/A") AS ?x)` |
| **`FILTER NOT EXISTS`** | Checking absence of a relationship pattern | Simple value comparisons | Negating with `OPTIONAL` + `FILTER(!BOUND(?x))` when `FILTER NOT EXISTS` is clearer |

### Explain Out Loud in 60s (Active Recall)

1. **Why does `FILTER(?yr >= 2020)` outside `OPTIONAL` drop rows where `?yr` is missing?**
   <details>
   <summary>Model Answer</summary>
   `OPTIONAL` is a left outer join that leaves `?yr` unbound when no triple matches. Outside `OPTIONAL`, `FILTER(?yr >= 2020)` evaluates `unbound >= 2020`, which is a type error in SPARQL's 3-valued logic and is treated as `false`, silently discarding the row.
   </details>

2. **When should you choose `UNION` over `OPTIONAL`?**
   <details>
   <summary>Model Answer</summary>
   Use `UNION` when a single logical attribute can be stored under two different predicates (e.g., `dcterms:title` or `schema:name`) and you want both bound into the same `?title` variable. Use `OPTIONAL` when a property may simply be absent.
   </details>

3. **Why does SPARQL forbid `BIND(COALESCE(?x, "none") AS ?x)`?**
   <details>
   <summary>Model Answer</summary>
   SPARQL variables are immutable within a solution mapping—`BIND` cannot overwrite an existing variable that is already in scope in the same `{ ... }` group graph pattern. You must bind to a fresh variable name such as `?displayX`.
   </details>

---

## Interview questions

> [!interview]
> **Why does placing `FILTER(?yr >= 2020)` outside `OPTIONAL { ?w schema:datePublished ?yr }` drop papers that have no publication year?**  
> In SPARQL algebra, `OPTIONAL` is a left join that leaves `?yr` unbound when no `datePublished` triple exists. Evaluating `unbound >= 2020` produces a type error, which `FILTER` coerces to `false`, discarding the row. Moving the `FILTER` inside `OPTIONAL { ... }` or writing `FILTER(!BOUND(?yr) || ?yr >= 2020)` preserves those rows.

> [!interview]
> **When should you use `UNION` instead of `OPTIONAL` + `FILTER` with `||`?**  
> When entities can use different predicates or graph shapes (e.g., `dcterms:title` vs. `schema:name`), `UNION` (or a predicate alternative `dcterms:title|schema:name`) lets the engine use predicate indexes directly. Chaining multiple `OPTIONAL`s with `||` forces extra left joins and full scans.

> [!interview]
> **How do you safely provide default values for missing optional fields in SPARQL?**  
> Use `BIND(COALESCE(STR(?yr), "Unknown") AS ?displayYear)` after the `OPTIONAL` block. `COALESCE` skips unbound/error expressions and returns the first valid value, and binding to a fresh variable avoids SPARQL's rebinding error.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question OPTIONAL, FILTER, UNION & BIND Quiz](/practice/quizzes/kg-optional-filter-union-bind/).

<details>
<summary><strong>1. What happens if <code>FILTER(?x &gt; 5)</code> runs outside <code>OPTIONAL { ... ?x }</code> when <code>?x</code> is unbound?</strong></summary>

The filter evaluates to a type error (treated as `false`) and **silently drops the row**.
</details>

<details>
<summary><strong>2. Which keyword computes a new variable from an expression in SPARQL?</strong></summary>

**`BIND(expr AS ?var)`** — always targeting a fresh variable name not yet bound in that scope.
</details>

<details>
<summary><strong>3. How do you test whether a variable is unbound in SPARQL?</strong></summary>

**`!BOUND(?var)`** — `BOUND(?var)` returns `true` only when `?var` has a bound value.
</details>

---

> [!cheatsheet] OPTIONAL, FILTER, UNION & BIND — Master Cheat Sheet
> ### 1. Safe Left Joins (`OPTIONAL`)
> - **Inside `OPTIONAL`:** `OPTIONAL { ?w schema:datePublished ?yr . FILTER(?yr >= 2023) }` keeps unmatched rows.
> - **Guarded outside:** `FILTER(!BOUND(?yr) || ?yr >= 2023)`.
>
> ### 2. Combining & Computing
> - **`UNION`:** `{ ?w dcterms:title ?t } UNION { ?w schema:name ?t }`
> - **`BIND` + `COALESCE`:** `BIND(COALESCE(STR(?yr), "Unknown") AS ?displayYear)` (must use a new variable!)
> - **Language & Negation:** `FILTER(LANGMATCHES(LANG(?t), "en"))`, `FILTER NOT EXISTS { ?w schema:citation ?x }`
>
> ### 3. Verification Checklist
> - [ ] Every `FILTER` on an optional variable is inside `OPTIONAL` or guarded with `!BOUND(...)`
> - [ ] `BIND` assigns to a fresh variable name
> - [ ] Mixed predicates use `UNION` (or `p1|p2`) instead of multiple `OPTIONAL`s + `||`
> - [ ] `OPTIONAL` is reserved for genuinely sparse properties

---

## Guided Project Update
- **Added:** `src/m5_optional_filter.py` handling sparse publication dates, `UNION` title normalization, regex filtering, and `COALESCE` labels.

---

## Summary
1. Use `OPTIONAL` for missing triples and keep its `FILTER`s inside the `OPTIONAL` block.
2. Use `UNION` to combine alternative graph shapes.
3. Use `BIND` + `COALESCE` for derived display values, and `FILTER NOT EXISTS` for negation.

---

## Glossary
- **`OPTIONAL`:** A SPARQL left-join block preserving outer matches even when inner triples are absent.
- **`BIND`:** A SPARQL clause assigning the result of an expression to a new variable (`BIND(expr AS ?v)`).
- **`BOUND(?v)`:** A SPARQL boolean function returning `true` if `?v` is bound to a value.

---

## Next Lesson
In [Lesson 5.3: SPARQL Property Paths (`+`, `*`, `/`, `^`)](../03-sparql-property-paths/README.md), you will traverse multi-hop SKOS hierarchies and inverse citation edges in one line.

---

## Further Reading
- [SPARQL 1.1: Optional, Union, Filter, Bind](https://www.w3.org/TR/sparql11-query/) — W3C Recommendation
