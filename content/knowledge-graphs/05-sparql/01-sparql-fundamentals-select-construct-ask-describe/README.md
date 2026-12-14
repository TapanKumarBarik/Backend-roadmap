# 5.1 · SPARQL Query Fundamentals: `SELECT`, `CONSTRUCT`, `ASK`, and `DESCRIBE`

<!-- hero: hld -->
**Track 05: SPARQL · Lesson 1 of 7** · Prerequisites: [Lesson 4.3: RDF Serialization Formats](../../04-rdf-and-linked-data/03-rdf-serialization-turtle-ntriples-jsonld/README.md) and [Lesson 4.6: Core Vocabularies](../../04-rdf-and-linked-data/06-core-vocabularies-schema-skos-dc-foaf-provo/README.md)

> [!sixty]
> 1. **SPARQL has four distinct query forms.** Unlike SQL's table-only `SELECT`, SPARQL offers `SELECT` (tables), `ASK` (booleans), `CONSTRUCT` (deterministic new RDF graphs), and `DESCRIBE` (exploratory resource summaries).
> 2. **`WHERE` clauses speak Turtle.** Use `.` to end a triple pattern, `;` to share a subject across predicates, `,` to share subject and predicate across objects, and `a` as shorthand for `rdf:type`.
> 3. **`CONSTRUCT` is your RDF ETL workhorse.** Use it to translate vocabularies, slice subgraphs for GraphRAG, or materialize derived relationships without mutating the source graph.
> 4. **`ASK` short-circuits existence checks.** It returns `true` or `false` as soon as one match is found, making it ideal for CI preconditions and data-presence gates.
> 5. **Avoid `DESCRIBE` in strict API contracts.** The W3C spec leaves `DESCRIBE` graph boundaries up to each triple store; always use `CONSTRUCT` when downstream consumers expect deterministic triples.

You now have `data/openalex_slice.ttl` packed with thousands of RDF triples. How do you ask questions across them—or reshape a slice of those triples into a brand-new RDF graph for a downstream service?

**SPARQL** (*SPARQL Protocol and RDF Query Language*) is the W3C standard query language for RDF. While SQL only returns **tables** (`SELECT`), SPARQL gives you **four distinct query forms**: two that return tables/booleans (`SELECT`, `ASK`) and two that return **new RDF graphs** (`CONSTRUCT`, `DESCRIBE`).

---

## Roadmap

After this lesson, you will be able to:
- Write `SELECT` queries with triple patterns, `PREFIX` declarations, `DISTINCT`, `ORDER BY`, and `LIMIT`.
- Construct new deterministic RDF graphs with `CONSTRUCT` for schema translation and subgraph extraction.
- Run fast boolean existence checks with `ASK` and understand when to avoid `DESCRIBE`.

> [!key]
> Master all four SPARQL query forms—especially `SELECT` for tabular bindings, `ASK` for fast boolean preconditions, and `CONSTRUCT` for deterministic RDF graph projection.

---

## The Four SPARQL Query Forms

| Query Form | Return Type | Best Used For |
| :--- | :--- | :--- |
| **`SELECT`** | Table of variable bindings (`?var`) | Analytics, UI tables, extracting IDs/labels |
| **`CONSTRUCT`** | **New RDF Graph** (triples) | Schema translation, graph slicing, rule-based inference |
| **`ASK`** | Boolean (`true` / `false`) | Fast existence checks & CI preconditions |
| **`DESCRIBE`** | RDF Graph describing a resource | Exploratory debugging (server-dependent) |

---

## Visual Diagram: SPARQL Query Forms

```mermaid
flowchart LR
  RDF["RDF Graph<br/>(data/openalex_slice.ttl)"] --> SEL["SELECT -> Table Rows"]
  RDF --> ASK["ASK -> true / false"]
  RDF --> CON["CONSTRUCT -> New RDF Graph"]
  RDF --> DES["DESCRIBE -> Resource Summary Graph"]
```

*Caption: Unlike SQL, SPARQL can return either tabular bindings (`SELECT`), booleans (`ASK`), or new RDF graphs (`CONSTRUCT`, `DESCRIBE`).*

> [!model]
> **Graph-In, Graph-Out Mental Model:** SQL always flattens data into rows (`SELECT`). SPARQL lets you stay inside the RDF data model when you want to (`CONSTRUCT` takes a graph and emits a new graph) or project out to rows (`SELECT`) and booleans (`ASK`) at application boundaries.

> [!pitfall]
> **Using `DESCRIBE` in Production Contracts:** Because the W3C spec does not standardize how many hops or blank nodes `DESCRIBE <uri>` returns, switching from Fuseki to GraphDB or Neptune can silently change your payload. Use `CONSTRUCT` for deterministic graph responses.

---

## Hands-On Walkthrough: Run All 4 Query Forms in Python (`rdflib 7.6.0`)

Create `src/m5_sparql_forms.py`:

```python
from pathlib import Path
from rdflib import Graph

DATA_TTL = Path("data/openalex_slice.ttl")

PREFIXES = """
PREFIX oa: <https://kg.example.org/openalex/>
PREFIX schema: <https://schema.org/>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
"""


def main() -> None:
    g = Graph().parse(DATA_TTL, format="turtle")

    # 1. SELECT: tabular bindings
    q_select = PREFIXES + """
    SELECT ?title ?year
    WHERE {
      ?w a schema:ScholarlyArticle ;
         dcterms:title ?title ;
         schema:datePublished ?year .
    }
    ORDER BY DESC(?year)
    LIMIT 5
    """
    print("--- SELECT ---")
    for row in g.query(q_select):
        print(row.title, f"({row.year})")

    # 2. ASK: fast boolean check
    q_ask = PREFIXES + "ASK { ?w a schema:ScholarlyArticle }"
    print("--- ASK ---")
    print("Has works?", bool(g.query(q_ask)))

    # 3. CONSTRUCT: build a compact simplified graph
    q_construct = PREFIXES + """
    CONSTRUCT { ?w schema:name ?title }
    WHERE { ?w dcterms:title ?title }
    LIMIT 5
    """
    out_graph = g.query(q_construct).graph
    print("--- CONSTRUCT ---")
    print(f"Constructed {len(out_graph)} triples.")


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Forgetting a trailing dot `.` or semicolon `;` between triple patterns in `WHERE { ... }`.
   - **Fix:** Use Turtle punctuation inside `WHERE { ... }`: `;` shares Subject, `.` starts a new triple pattern.
2. **Mistake:** Expecting `DESCRIBE <uri>` to return identical triples across every triple store.
   - **Fix:** The W3C spec leaves `DESCRIBE` graph boundaries up to each server—use `CONSTRUCT` in production when you need deterministic triples!

---

## Practice Exercises

### Easy: `SELECT DISTINCT` Authors
Write a `SELECT DISTINCT ?name` query listing up to 10 `foaf:Person` names in `data/openalex_slice.ttl`.

<details>
<summary>Show Solution</summary>

```sparql
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
SELECT DISTINCT ?name WHERE { ?a a foaf:Person ; foaf:name ?name } LIMIT 10
```

</details>

### Medium: `ASK` for Missing Citations
Write an `ASK` query checking whether at least one `schema:citation` edge exists in your local slice.

<details>
<summary>Show Solution</summary>

```sparql
PREFIX schema: <https://schema.org/>
ASK { ?w1 schema:citation ?w2 }
```

</details>

### Challenging: `CONSTRUCT` Co-Authorship Projection
Write a `CONSTRUCT { ?a1 oa:coauthoredWith ?a2 }` query where two distinct authors (`FILTER(?a1 != ?a2)`) share a work via `dcterms:creator`.

<details>
<summary>Show Solution</summary>

```sparql
PREFIX oa: <https://kg.example.org/openalex/>
PREFIX dcterms: <http://purl.org/dc/terms/>
CONSTRUCT { ?a1 oa:coauthoredWith ?a2 }
WHERE {
  ?w dcterms:creator ?a1, ?a2 .
  FILTER(STR(?a1) < STR(?a2))
}
```

</details>

---

## Interview questions

> [!interview]
> **How do SPARQL's four query forms differ from SQL, and when do you use `CONSTRUCT` over `SELECT`?**  
> SQL `SELECT` always returns tabular rows. SPARQL offers `SELECT` (tables), `ASK` (boolean existence), `CONSTRUCT` (a new RDF graph from a template), and `DESCRIBE` (server-defined resource summary). Use `CONSTRUCT` when you need vocabulary translation, subgraph extraction for GraphRAG, or derived triples that stay in RDF; use `SELECT` for UI tables, IDs, and aggregations.

> [!interview]
> **Why is `DESCRIBE` discouraged in production APIs?**  
> The W3C SPARQL 1.1 specification leaves the boundary of a `DESCRIBE` result (e.g., outgoing triples only vs. Concise Bounded Description) up to each triple store vendor. `CONSTRUCT` gives you an explicit, deterministic triple template across every engine.

> [!interview]
> **How do you prevent duplicate reversed edges when projecting a symmetric relationship like co-authorship in `CONSTRUCT`?**  
> When matching `?w dcterms:creator ?a1, ?a2 .`, add `FILTER(STR(?a1) < STR(?a2))`. That eliminates self-loops (`?a1 = ?a2`) and ensures each co-author pair is emitted only once.

---

## Quiz

Test your understanding with these 4 quick questions, or take the full [16-question SPARQL Query Fundamentals Quiz](/practice/quizzes/kg-sparql-fundamentals-select-construct-ask-describe/).

<details>
<summary><strong>1. Which SPARQL query form returns a new RDF graph with deterministic structure?</strong></summary>

**`CONSTRUCT`** — it materializes triples matching your exact template, unlike `DESCRIBE` (vendor-dependent), `SELECT` (tables), or `ASK` (boolean).
</details>

<details>
<summary><strong>2. What does an <code>ASK</code> query return?</strong></summary>

Boolean **`true` or `false`**, short-circuiting as soon as at least one matching solution is found.
</details>

<details>
<summary><strong>3. Why does <code>?w a schema:ScholarlyArticle ; dcterms:title ?t .</code> use a semicolon <code>;</code>?</strong></summary>

Both predicate-object pairs share the same Subject **`?w`** (standard Turtle punctuation inside `WHERE { ... }`).
</details>

<details>
<summary><strong>4. Why avoid <code>DESCRIBE</code> in strict production contracts?</strong></summary>

Different triple stores return different neighborhood boundaries for `DESCRIBE`; use `CONSTRUCT` when deterministic triples are required.
</details>

---

> [!cheatsheet] SPARQL Query Fundamentals — Master Cheat Sheet
> ### 1. The 4 Query Forms
> - **`SELECT ?x ?y WHERE { ... }`** — Returns tabular variable bindings (`DISTINCT`, `ORDER BY`, `LIMIT`).
> - **`CONSTRUCT { ?s ?p ?o } WHERE { ... }`** — Returns a **new RDF graph** (ideal for ETL & GraphRAG subgraphs).
> - **`ASK WHERE { ... }`** — Returns `true` / `false` (fast existence precondition).
> - **`DESCRIBE <iri>`** — Returns server-defined neighborhood graph (exploratory only).
>
> ### 2. Turtle Shorthand in `WHERE`
> - **`.`** ends a triple pattern; **`;`** reuses Subject; **`,`** reuses Subject + Predicate; **`a`** = `rdf:type`.
>
> ### 3. Verification Checklist
> - [ ] Declare all `PREFIX` namespaces cleanly at the top of the query
> - [ ] Use `CONSTRUCT` instead of `DESCRIBE` for deterministic graph outputs
> - [ ] Guard symmetric `CONSTRUCT` projections with `FILTER(STR(?a1) < STR(?a2))`
> - [ ] Use `ASK` for fast CI/pipeline preconditions instead of `SELECT (COUNT(*) ...)`

---

## Guided Project Update
- **Added:** `src/m5_sparql_forms.py` querying `data/openalex_slice.ttl` with `SELECT`, `ASK`, and `CONSTRUCT`.

---

## Summary
1. SPARQL supports **4 query forms**: `SELECT` (table), `ASK` (boolean), `CONSTRUCT` (deterministic graph), `DESCRIBE` (exploratory).
2. Triple patterns inside `WHERE { ... }` use Turtle syntax (`;`, `,`, `.`).
3. `CONSTRUCT` is a powerhouse for schema translation and graph projection.

---

## Glossary
- **Triple Pattern:** A triple containing variables (`?w`, `?title`) matched against an RDF graph in a SPARQL `WHERE` clause.
- **`CONSTRUCT`:** A SPARQL query form that builds and returns a new RDF graph from matched bindings.
- **`ASK`:** A SPARQL query form returning `true` if at least one match exists, else `false`.

---

## Next Lesson
In [Lesson 5.2: `OPTIONAL`, `FILTER`, `UNION`, and `BIND` in SPARQL](../02-optional-filter-union-bind/README.md), you will handle missing triples, filter literals cleanly, and compute derived values.

---

## Further Reading
- [SPARQL 1.1 Query Language](https://www.w3.org/TR/sparql11-query/) — W3C Recommendation
- [RDFLib SPARQL Querying Guide](https://rdflib.readthedocs.io/en/stable/intro_to_sparql.html) — RDFLib Documentation
