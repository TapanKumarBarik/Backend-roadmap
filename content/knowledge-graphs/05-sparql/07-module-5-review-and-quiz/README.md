# 5.7 · Module 5 Review & SPARQL Querying Quiz

> **Time:** ~30 minutes | **Level:** Intermediate | **Prerequisites:** Lessons 5.1–5.6

You can now query, transform (`CONSTRUCT`), traverse (`+`, `*`, `/`, `^`), aggregate (`GROUP BY`, `HAVING`, `GROUP_CONCAT`), federate (`SERVICE` to Wikidata), and optimize RDF graphs in **SPARQL 1.1**.

---

## 1. Module 5 Synthesis: The SPARQL 1.1 Query Pipeline

```mermaid
flowchart TD
  F["Forms (5.1): SELECT, CONSTRUCT, ASK"] --> OP["Shaping (5.2): OPTIONAL, FILTER, UNION, BIND"]
  OP --> PP["Paths (5.3): +, *, /, ^"]
  PP --> AG["Analytics (5.4): GROUP BY, HAVING, Subqueries"]
  AG --> FED["Federation (5.5-5.6): SERVICE & Tuning"]
```

### Quick Reference Cheat Sheet
- **Query Forms (`5.1`):** `SELECT` returns tabular variable bindings; `CONSTRUCT` materializes a **new RDF graph** (ideal for ETL & GraphRAG subgraphs); `ASK` returns a fast boolean; `DESCRIBE` returns server-defined neighborhood triples.
- **Graph Pattern Shaping (`5.2`):** Put `FILTER`s on optional variables *inside* `OPTIONAL { ... }` to preserve unmatched rows; use `BIND` for computed literals/IRIs and `VALUES` for inline join tables.
- **Property Paths (`5.3`):** Sequence (`/`), alternative (`|`), inverse (`^`), zero-or-more (`*`), one-or-more (`+`), and zero-or-one (`?`). Inverse traversal `?w ^oa:cites ?citer` reads "`?citer` cites `?w`".
- **Aggregations & Subqueries (`5.4`):** `GROUP BY` + `COUNT`/`SUM`/`GROUP_CONCAT` collapse rows; `HAVING` filters *after* aggregation; subqueries `{ SELECT ... LIMIT 10 }` cap intermediate result sets before outer joins.
- **Federation & Tuning (`5.5–5.6`):** Wrap remote endpoints in `SERVICE SILENT <endpoint>` so network timeouts do not abort local queries; push `VALUES` and selective triple patterns *before* `OPTIONAL` or `REGEX`.

---

## 2. SPARQL Troubleshooting & Decision Flow

When a SPARQL query returns `0` rows, drops expected rows, or times out in `rdflib` / Apache Jena Fuseki, follow this diagnostic tree:

#### Diagnostic Flow: Missing or Dropped Rows

```mermaid
flowchart TD
  START["0 rows or missing rows"] --> Q1["PREFIX IRIs exact?"]
  Q1 -->|"No (/ or #)"| F1["Fix PREFIX<br/>declarations"]
  Q1 -->|"Yes"| Q2["Missing rows<br/>with OPTIONAL?"]
  Q2 -->|"Yes"| F2["Move FILTER inside<br/>OPTIONAL or BOUND()"]
  Q2 -->|"No"| NEXT["Check timeouts &amp;<br/>federation below"]
```

#### Diagnostic Flow: Timeouts & Federation Errors

```mermaid
flowchart TD
  Q3["Timeout on + or *?"] -->|"Yes"| F3["Anchor start, add LIMIT,<br/>or bound depth"]
  Q3 -->|"No"| Q4["Remote SERVICE<br/>failing?"]
  Q4 -->|"Yes"| F4["Use SERVICE SILENT &amp;<br/>bind VALUES first"]
  Q4 -->|"No"| F5["Run EXPLAIN; put<br/>selective triples first"]
```

---

## 3. Common Module 5 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Placing `FILTER(?year >= 2022)` outside `OPTIONAL { ?w oa:year ?year }` | Works without a year are silently dropped, turning `OPTIONAL` into an inner join | Move the `FILTER` *inside* the `OPTIONAL { ... }` block or use `FILTER(!BOUND(?year) \|\| ?year >= 2022)` |
| Filtering `COUNT(?citer) > 5` inside `WHERE` | `SyntaxError` or `Aggregate expression not allowed in WHERE` | Move aggregate conditions into `HAVING (COUNT(?citer) > 5)` after `GROUP BY` |
| Running `?w oa:cites+ ?ancestor` with both `?w` and `?ancestor` unbound | Exponential blowup / query timeout on cyclic or dense citation graphs | Anchor at least one endpoint (`VALUES ?w { oa:W1001 }`) or use a bounded subquery |
| Calling `SERVICE <https://query.wikidata.org/sparql>` without `SILENT` | Entire pipeline crashes with HTTP 504/429 if Wikidata rate-limits or drops a connection | Use `SERVICE SILENT <...>` and batch local IRIs with `VALUES` to minimize remote calls |

---

## 4. Runnable Python Verification Script (`rdflib 7.6.0`)

Run this **Python 3.12+** script to verify all Module 5 SPARQL competencies (`ASK`, `OPTIONAL` + inner `FILTER`, inverse property path `^`, `GROUP BY` + `HAVING`, and `CONSTRUCT`) against `data/openalex_slice.ttl` (with an inline fallback graph if run standalone):

```python
# /// script
# requires-python = ">=3.12"
# dependencies = ["rdflib==7.6.0"]
# ///
from pathlib import Path
from rdflib import Graph

SAMPLE_TTL = """
@prefix oa:     <https://openalex.org/> .
@prefix onto:   <https://example.org/openalex/onto#> .
@prefix schema: <https://schema.org/> .
@prefix xsd:    <http://www.w3.org/2001/XMLSchema#> .

oa:W1001 a onto:Work ; schema:name "GraphRAG Survey" ; onto:year 2024 ; schema:citation oa:W0900 .
oa:W1002 a onto:Work ; schema:name "SHACL in Prod" ; onto:year 2023 ; schema:citation oa:W1001 .
oa:W1003 a onto:Work ; schema:name "Legacy RDF Note" ; schema:citation oa:W1001 .
oa:W0900 a onto:Work ; schema:name "Foundations of RDF" ; onto:year 2019 .
"""


def verify_module_5(ttl_path: Path = Path("data/openalex_slice.ttl")) -> None:
    g = Graph()
    if ttl_path.exists():
        g.parse(ttl_path, format="turtle")
    else:
        g.parse(data=SAMPLE_TTL, format="turtle")

    prefixes = """
    PREFIX oa:     <https://openalex.org/>
    PREFIX onto:   <https://example.org/openalex/onto#>
    PREFIX schema: <https://schema.org/>
    """

    # 1. ASK: verify Works exist
    has_works = bool(g.query(prefixes + "ASK { ?w a onto:Work . }").askAnswer)
    assert has_works, "Expected at least one onto:Work in graph"

    # 2. OPTIONAL + inner FILTER: preserve oa:W1003 even though it has no onto:year
    opt_rows = list(g.query(prefixes + """
        SELECT ?w ?year WHERE {
            ?w a onto:Work .
            OPTIONAL { ?w onto:year ?year . FILTER(?year >= 2020) }
        }
    """))
    assert len(opt_rows) >= 3, f"OPTIONAL dropped rows unexpectedly: {len(opt_rows)}"

    # 3. Inverse property path (^) + GROUP BY / HAVING
    cited_rows = list(g.query(prefixes + """
        SELECT ?w (COUNT(?citer) AS ?citers) WHERE {
            ?w ^schema:citation ?citer .
        }
        GROUP BY ?w
        HAVING (COUNT(?citer) >= 2)
    """))
    assert len(cited_rows) >= 1, "Expected at least one work with >= 2 inverse citations"

    # 4. CONSTRUCT: materialize a lightweight citation subgraph
    sub = g.query(prefixes + """
        CONSTRUCT { ?citer schema:citation ?w . }
        WHERE     { ?w ^schema:citation ?citer . }
    """).graph
    assert len(sub) >= 2, "CONSTRUCT graph should contain citation triples"

    print(f"[PASS] Module 5 SPARQL checks passed (graph={len(g)} triples, construct={len(sub)} triples).")


if __name__ == "__main__":
    verify_module_5()
```

---

## 5. Module 5 Mastery Quiz (5 Questions)

### Question 1
Which SPARQL form returns a **new RDF graph**?
- A) `CONSTRUCT`
- B) `SELECT`
- C) `ASK`
- D) `VALUES`

<details>
<summary>Show Answer</summary>

**A (`CONSTRUCT`).** Unlike `SELECT` (which returns variable-binding rows) and `ASK` (which returns a boolean), `CONSTRUCT` builds and returns an RDF `Graph` of triples matching the template.

</details>

### Question 2
Where should a `FILTER` on an optional variable live so unmatched rows are preserved?
- A) Inside the `OPTIONAL { ... }` block
- B) Outside `OPTIONAL` without `BOUND`
- C) Inside `PREFIX`
- D) Nowhere

<details>
<summary>Show Answer</summary>

**A.** Placing the `FILTER` inside `OPTIONAL { ... }` ensures that only the optional pattern fails when the filter is false, keeping the outer row with an unbound variable.

</details>

### Question 3
What does `?w ^schema:citation ?citer` mean?
- A) `?citer` cites `?w` (inverse edge traversal)
- B) `?w` cites `?citer`
- C) Deletes `?citer`
- D) Syntax error

<details>
<summary>Show Answer</summary>

**A.** The caret (`^`) reverses the direction of `schema:citation`, matching triples of the form `?citer schema:citation ?w`.

</details>

### Question 4
Which clause filters groups *after* `COUNT` / `SUM`?
- A) `HAVING`
- B) `WHERE`
- C) `BIND`
- D) `PREFIX`

<details>
<summary>Show Answer</summary>

**A (`HAVING`).** Just like SQL, `HAVING` evaluates aggregate expressions after `GROUP BY` has formed the groups.

</details>

### Question 5
Why use `SERVICE SILENT <endpoint>`?
- A) Keeps the query from failing completely if the remote SPARQL endpoint is unreachable
- B) Disables `SELECT`
- C) Encrypts Turtle
- D) Speeds up `REGEX`

<details>
<summary>Show Answer</summary>

**A.** `SERVICE SILENT` treats remote endpoint errors or timeouts as empty solution sets instead of aborting the entire federated query.

</details>

---

## 6. Guided Project Milestone Check

| Artifact | Path | Purpose | Verified By |
| :--- | :--- | :--- | :--- |
| **SPARQL Scripts** | `src/m5_sparql_forms.py`, `src/m5_optional_filter.py`, `src/m5_property_paths.py`, `src/m5_aggregates.py`, `src/m5_wikidata_enrich.py` | Querying, shaping, traversing, aggregating, and federating `data/openalex_slice.ttl` | `verify_module_5()` + live Wikidata `SERVICE SILENT` |

- [x] `src/m5_sparql_forms.py`, `src/m5_optional_filter.py`, `src/m5_property_paths.py`, `src/m5_aggregates.py`, and `src/m5_wikidata_enrich.py` run cleanly over `data/openalex_slice.ttl` and live Wikidata.

---

## Next Lesson
Proceed to **Module 6: Ontology Engineering** (`6.1`: *RDFS Fundamentals: Classes, Subclasses, `rdfs:domain`, and `rdfs:range`*) to build formal OWL 2 and SKOS ontologies!

---

## Further Reading
- [SPARQL 1.1 Query Language](https://www.w3.org/TR/sparql11-query/) — W3C Recommendation
- [Apache Jena Fuseki](https://jena.apache.org/documentation/fuseki2/) — Apache Software Foundation
