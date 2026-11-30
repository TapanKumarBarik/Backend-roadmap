---
title: "5.5 Federated SPARQL Queries (SERVICE) and Querying Wikidata"
seo_title: "Federated SPARQL SERVICE & Querying Wikidata (Lesson 5.5)"
description: "Query live Wikidata over SPARQL and combine remote facts with your local RDF graph using SPARQL 1.1 Federated Query (SERVICE)."
slug: "federated-sparql-and-wikidata"
primary_keyword: "federated sparql service wikidata"
secondary_keywords:
  - "wikidata sparql python"
  - "sparql service silent"
  - "linked data enrichment"
difficulty: "Intermediate"
reading_time: "35 min"
prerequisites:
  - "5.1"
  - "5.2"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  httpx: "0.27+"
  fuseki: "6.3.0"
---

# 5.5 · Federated SPARQL Queries (`SERVICE`) and Querying Wikidata

Remember **5-Star Linked Data** from Lesson 4.5? The real payoff of global HTTP IRIs arrives when you can write **one query** that reads your local OpenAlex graph and reaches across the internet to **Wikidata's live SPARQL endpoint** (`https://query.wikidata.org/sparql`) to pull down country coordinates, founding years, or Wikipedia links—without copying all of Wikipedia onto your laptop!

SPARQL 1.1's **`SERVICE <endpoint>`** keyword turns the public web of RDF endpoints into one queryable distributed graph.

---

## Learning Objectives

- Execute federated `SERVICE <https://query.wikidata.org/sparql>` queries.
- Enrich OpenAlex institutions/authors with live Wikidata identifiers.

---

## Prerequisites

- [Lesson 5.1](../01-sparql-fundamentals-select-construct-ask-describe/README.md) and [Lesson 5.2](../02-optional-filter-union-bind/README.md).

---

## Core Concepts

### 1. Direct Wikidata SPARQL Queries
- Wikidata models facts using `wd:` entities (`wd:Q49108` = MIT) and `wdt:` truthy properties (`wdt:P17` = country, `wdt:P571` = inception, `wdt:P6782` = ROR ID).
- **Important Politeness Rule:** Always send a descriptive `User-Agent` header (`kg-course/1.0`) when querying `https://query.wikidata.org/sparql` and keep `LIMIT` small!

### 2. Federated `SERVICE` & `SERVICE SILENT`
- `SERVICE <url> { ... }` delegates a sub-pattern to a remote SPARQL endpoint and joins its bindings locally.
- `SERVICE SILENT <url> { ... }` prevents the whole query from crashing if the remote endpoint times out or is temporarily unreachable.

---

## Visual Diagram: Federated SPARQL Execution

```mermaid
flowchart LR
  LOC["Local Graph / Fuseki<br/>(oa:I1 owl:sameAs wd:Q49108)"] -->|"SERVICE <wikidata/sparql>"| WD["Live Wikidata Endpoint<br/>(wdt:P17 Country, wdt:P571 Founded)"]
  WD -->|"Joined Bindings"| RES["Enriched Local Result"]
```

*Caption: `SERVICE` sends a constrained sub-query to Wikidata and joins the returned bindings with local OpenAlex triples.*

---

## Hands-On Walkthrough: Query Live Wikidata from Python

Create `src/m5_wikidata_enrich.py`:

```python
import httpx

WIKIDATA_SPARQL = "https://query.wikidata.org/sparql"

# Look up MIT (Q49108) and Oxford (Q34433) country & ROR ID
QUERY = """
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

SELECT ?inst ?label ?countryLabel ?ror
WHERE {
  VALUES ?inst { wd:Q49108 wd:Q34433 }
  ?inst rdfs:label ?label ;
        wdt:P17 ?country .
  ?country rdfs:label ?countryLabel .
  OPTIONAL { ?inst wdt:P6782 ?ror . }
  FILTER(LANG(?label) = "en" && LANG(?countryLabel) = "en")
}
"""


def main() -> None:
    resp = httpx.get(
        WIKIDATA_SPARQL,
        params={"query": QUERY},
        headers={
            "Accept": "application/sparql-results+json",
            "User-Agent": "kg-course-edu/1.0 (https://github.com/)",
        },
        timeout=20.0,
    )
    resp.raise_for_status()
    for row in resp.json()["results"]["bindings"]:
        print(row["label"]["value"], "|", row["countryLabel"]["value"], "| ROR:", row.get("ror", {}).get("value"))


if __name__ == "__main__":
    main()
```

### Federated `SERVICE` Example (Run on Fuseki `/kg/sparql`)
```sparql
PREFIX owl: <http://www.w3.org/2002/07/owl#>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>

SELECT ?localInst ?founded
WHERE {
  ?localInst owl:sameAs ?wdEntity .
  SERVICE SILENT <https://query.wikidata.org/sparql> {
    ?wdEntity wdt:P571 ?founded .
  }
}
LIMIT 10
```

---

## Common Mistakes

1. **Mistake:** Sending an unconstrained `SERVICE` block (`?s ?p ?o` with no bound variable or `VALUES`) to Wikidata.
   - **What you will observe:** HTTP 429 / 504 timeout because Wikidata tries to stream millions of triples!
   - **Fix:** Always constrain the `SERVICE` pattern with `VALUES` or a small pre-filtered local set (`LIMIT 20`).
2. **Mistake:** Omitting `User-Agent` when calling Wikidata from Python (`httpx`/`requests`)—Wikidata blocks generic botless requests.

---

## Practice Exercises

### Easy: Query Wikidata by ROR ID
Modify `VALUES ?inst` to look up `wd:Q21578` (University of Cambridge) or filter by `wdt:P6782`.

<details>
<summary>Show Solution</summary>

Add `wd:Q35794` (Cambridge) to `VALUES ?inst { wd:Q49108 wd:Q34433 wd:Q35794 }`.

</details>

### Medium: `SERVICE SILENT` Resilience
Explain why `SERVICE SILENT` is critical in production pipelines calling external endpoints.

<details>
<summary>Show Solution</summary>

If the remote endpoint is down or rate-limiting, `SERVICE SILENT` treats that sub-block as empty instead of failing the entire local query.

</details>

### Challenging: Cache Enriched Triples Locally
Extend `src/m5_wikidata_enrich.py` to write fetched `(oa:inst, owl:sameAs, wd:entity)` and `(wd:entity, schema:foundingDate, ...)` triples into `data/wikidata_cache.ttl` so future runs work offline!

<details>
<summary>Show Solution</summary>

Build an `rdflib.Graph()`, add `(URIRef(row["inst"]["value"]), RDFS.label, Literal(row["label"]["value"], lang="en"))`, and call `g.serialize("data/wikidata_cache.ttl", format="turtle")`.

</details>

---

## Quiz

1. What does `SERVICE <url> { ... }` do in SPARQL 1.1?
   - A) Executes the inner graph pattern against a remote SPARQL endpoint and joins results locally
   - B) Starts a Docker container
   - C) Deletes remote triples
   - D) Converts Turtle to CSV
2. Why should you include `User-Agent` when querying Wikidata from Python?
   - A) Wikidata's API policy requires an identifying `User-Agent` and blocks generic clients
   - B) Required by `rdflib` syntax
   - C) Enables Bolt
   - D) Disables JSON
3. Why use `SERVICE SILENT`?
   - A) Prevents remote endpoint outages from crashing the entire query
   - B) Mutes console logs
   - C) Skips `SELECT`
   - D) Deletes `FILTER`s

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m5_wikidata_enrich.py` querying live Wikidata for institution country & ROR metadata.

---

## Summary
1. `SERVICE <endpoint> { ... }` federates SPARQL queries across multiple graphs on the web.
2. Always constrain `SERVICE` blocks (`VALUES` / small `LIMIT`) and use `SERVICE SILENT` for resilience.
3. Cache remote enrichments locally in `.ttl` for fast, offline-reproducible builds.

---

## Glossary
- **Federated Query (`SERVICE`):** A SPARQL 1.1 feature executing part of a query against a remote SPARQL endpoint and joining the bindings locally.
- **`VALUES`:** A SPARQL inline data block binding a small fixed list of IRIs or literals to variables.

---

## Next Lesson
In [Lesson 5.6: Practical SPARQL Patterns and Performance Considerations](../06-sparql-patterns-and-performance/README.md), you will learn how join order, `VALUES`, and `FILTER` placement keep triple-store queries fast at scale.

---

## Further Reading
- [SPARQL 1.1 Federated Query](https://www.w3.org/TR/sparql11-federated-query/) — W3C Recommendation
- [Wikidata SPARQL Query Service Guide](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service) — Wikimedia Foundation

---

## BIBLE UPDATE
- **Lesson:** `5.5 — Federated SPARQL & Wikidata` — Covered `SERVICE`, `SERVICE SILENT`, `VALUES`, and live Wikidata queries in `src/m5_wikidata_enrich.py`.
- **New Glossary Entries:** `Federated Query (SERVICE)`, `VALUES`.
- **Project Schema & State:** `src/m5_wikidata_enrich.py` added.
- **Technical Decisions:** Always include `User-Agent` and constrain `SERVICE` blocks with `VALUES` or small `LIMIT`.
- **Verification Items:** None.
