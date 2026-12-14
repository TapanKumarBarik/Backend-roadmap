# 5.3 · SPARQL Property Paths (`+`, `*`, `/`, `^`) for Hierarchy and Citation Traversal

<!-- hero: hld -->
**Track 05: SPARQL · Lesson 3 of 7** · Prerequisites: [Lesson 3.4: Cypher Variable-Length Paths](../../03-cypher-and-graph-querying/04-variable-length-paths-and-shortest-path/README.md) and [Lesson 5.1: SPARQL Query Fundamentals](../01-sparql-fundamentals-select-construct-ask-describe/README.md)

> [!sixty]
> 1. **Property paths are regexes over edge labels.** Use `/` for sequences, `|` for alternatives, `^` for inverse direction, and `+`, `*`, `?` for 1+, 0+, and 0–1 hop quantifiers.
> 2. **Use `skos:broader*` for inclusive taxonomy rollups.** Zero-or-more (`*`) includes the direct topic itself at 0 hops, whereas `+` starts at 1 hop.
> 3. **Reverse edges in one character with `^`.** `?w ^schema:citation ?citer` walks incoming citations backwards without needing a separate inverse predicate.
> 4. **Reachability, not path objects.** SPARQL 1.1 property paths return `(start, end)` endpoint reachability—they cannot bind a path variable `p` or compute `length(p)` like Cypher.
> 5. **Never run unanchored `*` or `+` paths.** Always bind at least one endpoint (`VALUES` or a concrete IRI) before transitive traversal to avoid $O(V \cdot E)$ timeouts.

In Lesson 3.4, you used Cypher's `[:BROADER_THAN*0..4]` to walk up a topic hierarchy. SPARQL 1.1 gives you an equally expressive—and regex-like—tool called **Property Paths**:

- `skos:broader+` — **one or more** `skos:broader` hops.
- `skos:broader*` — **zero or more** hops (includes the node itself!).
- `dcterms:subject/skos:broader*` — **sequence path** (`/`): follow `dcterms:subject`, then 0+ `skos:broader` hops!
- `^schema:citation` — **inverse path** (`^`): traverse an edge *backwards* (find works that cite `?w`)!

---

## Roadmap

After this lesson, you will be able to:
- Traverse `skos:broader*` topic trees, sequence paths (`/`), alternative paths (`|`), and inverse paths (`^schema:citation`).
- Compare SPARQL 1.1 property paths with Cypher variable-length paths (reachability vs. path objects).
- Avoid unbounded fan-out and operator-precedence traps when using `*`, `+`, and `|` on large graphs.

> [!key]
> Property paths replace brittle fixed-depth `OPTIONAL` chains with concise regex-like edge traversals (`/`, `|`, `^`, `+`, `*`, `?`), provided you anchor at least one endpoint and remember they compute reachability rather than path objects.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The 5-Level `OPTIONAL` Hierarchy Hack

Before using SPARQL 1.1 Property Paths, an analytics team tried to roll up OpenAlex paper counts to top-level SKOS domains (e.g., *Computer Science*) by writing 5 nested `OPTIONAL { ?t1 skos:broader ?t2 . OPTIONAL { ?t2 skos:broader ?t3 ... } }` blocks. Not only was the query 60 lines of unreadable boilerplate, it **silently missed** concepts at depth 6 and **double-counted** papers whose concepts sat at depth 2! Replacing those 60 lines with a single `dcterms:subject/skos:broader*` property path fixed both depth limits and zero-hop self-matching in one line.

### Property Path Operators vs. Cypher

| Operator | Meaning | SPARQL Example | Cypher Equivalent |
| :--- | :--- | :--- | :--- |
| `/` | Sequence | `dcterms:subject/skos:broader` | `-[:HAS_TOPIC]->()-[:BROADER_THAN]->` |
| `^` | Inverse direction | `?cited ^schema:citation ?citer` | `(cited)<-[:CITES]-(citer)` |
| `+` | 1 or more hops | `skos:broader+` | `[:BROADER_THAN*1..]` |
| `*` | 0 or more hops | `skos:broader*` | `[:BROADER_THAN*0..]` |
| `?` | 0 or 1 hop | `skos:broader?` | `[:BROADER_THAN*0..1]` |
| `\|` | Alternative | `dcterms:title\|schema:name` | `[:TITLE\|NAME]` |

---

## Real-World Analogy & First-Principles Mental Model

Think of **SPARQL Property Paths** as **regular expressions over edge labels** instead of characters:

- `/` is **concatenation** (`ab`): walk edge `A`, then edge `B`, without naming the intermediate node.
- `|` is **alternation** (`a|b`): walk edge `A` OR edge `B`.
- `+`, `*`, `?` are **quantifiers** (`1+`, `0+`, `0..1` hops).
- `^` is a **one-way street reversal**: if triples are stored as `(CitingWork, schema:citation, CitedWork)`, `^schema:citation` lets you start at `CitedWork` and walk *backwards* to every `CitingWork`.
- **Crucial First-Principles Distinction:** SPARQL 1.1 property paths compute **endpoint reachability** (pairs `(start, end)`), *not* full path objects or hop counts like Cypher's `p = (a)-[*]->(b)`.

---

## Visual Diagram: Sequence + Inverse Property Paths

```mermaid
flowchart LR
  W1["Work 1"] -->|"dcterms:subject / skos:broader*"| ANC["Ancestor Concept"]
  W2["Citing Work"] -->|"schema:citation"| W1
  W1 -.->|"^schema:citation (Inverse)"| W2
```

*Caption: `/` chains predicates without intermediate variables, while `^` traverses incoming edges in reverse.*

> [!model]
> **Endpoint Reachability vs. Path Objects:** SPARQL 1.1 property paths behave like regular-expression reachability over edges—they tell you *whether* node B is reachable from node A, not *which* intermediate edges were taken or how many hops it took.

> [!pitfall]
> **Precedence & Unbound `*` Traps:** `/` binds tighter than `|`, so `a/b|c` means `(a/b)|c`—always parenthesize `a/(b|c)`. Likewise, never run `?x p* ?y` with both `?x` and `?y` unbound on a large graph; anchor one side with `VALUES` or a specific IRI.

---

## Step-by-Step Runnable Walkthrough: SKOS Rollup & Inverse Citations in Python (`rdflib 7.6.0`)

Create `src/m5_property_paths.py`. This runnable script builds a 3-level SKOS topic hierarchy (`GraphRAG` → `Knowledge Graphs` → `Computer Science`) plus incoming citations, and rolls up works to every ancestor topic:

```python
from rdflib import Graph

SAMPLE_TTL = """
@prefix oa: <https://kg.example.org/openalex/> .
@prefix schema: <https://schema.org/> .
@prefix dcterms: <http://purl.org/dc/terms/> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .

oa:W1 a schema:ScholarlyArticle ;
    dcterms:title "GraphRAG Survey"@en ;
    dcterms:subject oa:T_GraphRAG .

oa:W2 a schema:ScholarlyArticle ;
    dcterms:title "Follow-up Paper"@en ;
    schema:citation oa:W1 .

oa:W3 a schema:ScholarlyArticle ;
    dcterms:title "Benchmarks Paper"@en ;
    schema:citation oa:W1 .

oa:T_GraphRAG skos:prefLabel "GraphRAG"@en ;
    skos:broader oa:T_KG .
oa:T_KG skos:prefLabel "Knowledge Graphs"@en ;
    skos:broader oa:T_CS .
oa:T_CS skos:prefLabel "Computer Science"@en .
"""

QUERY = """
PREFIX schema: <https://schema.org/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>

SELECT ?title ?ancestorLabel (COUNT(DISTINCT ?citer) AS ?inCitations)
WHERE {
  ?w a schema:ScholarlyArticle ;
     dcterms:title ?title ;
     dcterms:subject/skos:broader* ?ancestor .
  ?ancestor skos:prefLabel ?ancestorLabel .
  OPTIONAL { ?w ^schema:citation ?citer . }
}
GROUP BY ?w ?title ?ancestorLabel
ORDER BY ?ancestorLabel
"""


def main() -> None:
    g = Graph().parse(data=SAMPLE_TTL, format="turtle")
    for row in g.query(QUERY):
        print(f"{row.title} -> {row.ancestorLabel} | in-citations: {row.inCitations}")


if __name__ == "__main__":
    main()
```

**Expected Output:**
```text
GraphRAG Survey -> Computer Science | in-citations: 2
GraphRAG Survey -> GraphRAG | in-citations: 2
GraphRAG Survey -> Knowledge Graphs | in-citations: 2
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Expecting `skos:broader*` to bind a path object or hop count** | Cannot compute `length(p)` or inspect intermediate nodes in SPARQL 1.1 | Use fixed-hop patterns (`?a :p/:p ?b`) or Cypher when you need exact hop counts |
| **Running `?x schema:citation* ?y` with both ends unbound** | Traverses the entire citation graph ($O(V \cdot E)$), causing OOM or timeout | Always **anchor** at least one side (`VALUES ?x { oa:W1 }`) before `+` or `*` |
| **Using `skos:broader+` when you also want the direct topic** | Direct topic (`0` hops) is excluded from rollups | Use `skos:broader*` (0 or more hops) for inclusive hierarchy rollups |
| **Forgetting parentheses around `\|` alternatives** | `a/b\|c` parses as `(a/b)\|c` instead of `a/(b\|c)` | Always group alternatives: `a/(b\|c)` |

---

## Graded Practice Exercises

### 1. Easy: Inverse Creator Query
Find all works for an author using `^dcterms:creator` starting from `?author`.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?authorName ?title WHERE {
  ?a foaf:name ?authorName ;
     ^dcterms:creator/dcterms:title ?title .
} LIMIT 10
```

</details>

### 2. Medium: Alternative Title Predicates
Use `dcterms:title|schema:name` to fetch labels uniformly across mixed schemas.

<details>
<summary>Show Solution</summary>

```sparql
SELECT ?w ?title WHERE {
  ?w (dcterms:title|schema:name) ?title .
} LIMIT 10
```

</details>

### 3. Hard: 2-Hop Citation Reachability
Find works reachable in 1 or 2 `schema:citation` hops (`schema:citation/schema:citation?`) from a seed work without self-loops.

<details>
<summary>Show Solution</summary>

```sparql
SELECT DISTINCT ?targetTitle WHERE {
  VALUES ?seed { oa:W2 }
  ?seed schema:citation/schema:citation? ?target .
  ?target dcterms:title ?targetTitle .
  FILTER(?seed != ?target)
} LIMIT 20
```

</details>

### 4. Architecture (2-Minute Interview Answer): Property Paths in SPARQL vs. Cypher
*"When designing a GraphRAG retrieval layer, when would you run multi-hop traversals in SPARQL Property Paths versus Neo4j Cypher?"*

<details>
<summary>Show Solution</summary>

- **SPARQL Property Paths (`+`, `*`, `/`, `^`)** excel at **taxonomy/ontology reachability** (e.g., rolling up `dcterms:subject/skos:broader*` or `rdfs:subClassOf*` in a semantic layer) and **predicates with mixed schemas** (`dcterms:title|schema:name`).
- **Neo4j Cypher** excels when you need **the path itself** (`p = shortestPath(...)`), **exact hop-bounded weights** (`*1..3`), or **edge-property filtering per hop** (e.g., `WHERE all(r IN relationships(p) WHERE r.confidence > 0.8)`), which SPARQL 1.1 property paths cannot express.
- In a hybrid stack, use SPARQL for ontological rollups and Cypher for weighted shortest-path / neighborhood expansion.

</details>

---

## Interview questions

> [!interview]
> **How do SPARQL 1.1 property paths differ from Cypher variable-length paths (`p = (a)-[*1..4]->(b)`)?**  
> SPARQL 1.1 property paths compute endpoint reachability `(start, end)` only—you cannot bind a path variable `p`, inspect intermediate nodes, or filter per-hop edge properties. Cypher returns full path objects supporting `length(p)`, `shortestPath()`, and `all(r IN relationships(p) ...)`.

> [!interview]
> **When rolling up OpenAlex papers to ancestor SKOS topics, why use `dcterms:subject/skos:broader*` instead of `skos:broader+`?**  
> `skos:broader*` matches **zero or more** hops, so a paper tagged directly with `Knowledge Graphs` is also counted under `Knowledge Graphs` itself (0 hops) as well as `Computer Science` (1+ hops). `skos:broader+` skips the direct 0-hop topic.

> [!interview]
> **Why is `?x schema:citation* ?y` dangerous when both endpoints are unbound, and how do you fix it?**  
> With both sides unbound, the engine computes transitive reachability across all pairs in the citation graph, causing exponential blowup or OOM. Fix it by anchoring at least one side with a concrete IRI or `VALUES ?x { ... }`, or bounding hops explicitly (e.g., `schema:citation/schema:citation?`).

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question SPARQL Property Paths Quiz](/practice/quizzes/kg-sparql-property-paths/).

<details>
<summary><strong>1. What does <code>skos:broader*</code> match?</strong></summary>

**Zero or more** `skos:broader` hops, including the starting concept itself at 0 hops.
</details>

<details>
<summary><strong>2. What does <code>^schema:citation</code> do?</strong></summary>

It traverses `schema:citation` in the **reverse direction** (object → subject), matching `?citer schema:citation ?w`.
</details>

<details>
<summary><strong>3. What is the key difference between SPARQL 1.1 property paths and Cypher <code>p = (a)-[*1..4]->(b)</code>?</strong></summary>

SPARQL 1.1 property paths test **endpoint reachability** only and cannot bind a path variable `p` or return hop counts.
</details>

---

> [!cheatsheet] SPARQL Property Paths — Master Cheat Sheet
> ### 1. Core Operators
> - **`p1/p2`** — Sequence (follow `p1`, then `p2`)
> - **`p1|p2`** — Alternative (follow `p1` OR `p2`; parenthesize `a/(b|c)`)
> - **`^p`** — Inverse direction (object → subject)
> - **`p+` / `p*` / `p?`** — 1+ hops / 0+ hops (includes self) / 0–1 hop
>
> ### 2. Common Patterns
> - **Taxonomy rollup:** `?w dcterms:subject/skos:broader* ?ancestor .`
> - **Inverse citation:** `?w ^schema:citation ?citer .`
> - **Bounded 1–2 hops:** `?seed schema:citation/schema:citation? ?target .`
>
> ### 3. Verification Checklist
> - [ ] At least one endpoint is anchored before `*` or `+`
> - [ ] Inclusive hierarchy rollups use `*` (not `+`)
> - [ ] Mixed `|` alternatives after `/` are grouped with parentheses `a/(b|c)`
> - [ ] Exact hop counts or path objects are delegated to fixed patterns or Cypher

---

## Guided Project Update
- **Added:** `src/m5_property_paths.py` rolling up OpenAlex topics (`dcterms:subject/skos:broader*`) and counting inverse citations (`^schema:citation`).

---

## Summary
1. `/` chains predicates; `^` reverses direction; `+`, `*`, `?` match 1+, 0+, 0–1 hops; `|` matches alternatives.
2. SPARQL 1.1 property paths match endpoint reachability (unlike Cypher path objects).
3. Always anchor at least one endpoint before using `*` or `+` on large graphs.

---

## Glossary
- **Property Path:** A regular-expression-like path pattern in SPARQL 1.1 (`+`, `*`, `?`, `/`, `^`, `|`) matching multi-hop or inverse connections.

---

## Next Lesson
In [Lesson 5.4: Aggregation, `GROUP BY`, `HAVING`, and Subqueries in SPARQL](../04-sparql-aggregation-grouping-subqueries/README.md), you will compute analytical summaries and nested `SELECT` subqueries in SPARQL.

---

## Further Reading
- [SPARQL 1.1: Property Paths](https://www.w3.org/TR/sparql11-query/#propertypaths) — W3C Recommendation
