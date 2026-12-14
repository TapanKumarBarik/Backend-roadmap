# 5.5 · Federated SPARQL Queries (`SERVICE`) and Querying Wikidata

<!-- hero: hld -->
**Track 05: SPARQL · Lesson 5 of 7** · Prerequisites: [Lesson 5.1: SPARQL Query Fundamentals](../01-sparql-fundamentals-select-construct-ask-describe/README.md) and [Lesson 5.2: `OPTIONAL`, `FILTER`, `UNION`, and `BIND`](../02-optional-filter-union-bind/README.md)

> [!sixty]
> 1. **`SERVICE <url>` federates across SPARQL endpoints.** It delegates a sub-pattern to a remote endpoint (like Wikidata) and joins the returned bindings locally.
> 2. **Always bind IRIs locally before calling `SERVICE`.** Use `VALUES` or an inner `SELECT ... LIMIT 20` so you never ask Wikidata to stream millions of unconstrained triples.
> 3. **Wrap remote calls in `SERVICE SILENT`.** It acts as a circuit breaker—if Wikidata times out or returns 429/504, your local query degrades gracefully instead of crashing.
> 4. **Always send an identifying `User-Agent`.** Wikidata's endpoint blocks generic botless clients with HTTP 403/429.
> 5. **Cache enrichments locally for production.** Materialize remote triples into `data/wikidata_cache.ttl` or a local Named Graph for fast, offline-reproducible joins.

Remember **5-Star Linked Data** from Lesson 4.5? The real payoff of global HTTP IRIs arrives when you can write **one query** that reads your local OpenAlex graph and reaches across the internet to **Wikidata's live SPARQL endpoint** (`https://query.wikidata.org/sparql`) to pull down country coordinates, founding years, or Wikipedia links—without copying all of Wikipedia onto your laptop!

SPARQL 1.1's **`SERVICE <endpoint>`** keyword turns the public web of RDF endpoints into one queryable distributed graph.

---

## Roadmap

After this lesson, you will be able to:
- Execute direct and federated `SERVICE <https://query.wikidata.org/sparql>` queries.
- Enrich OpenAlex institutions and authors with live Wikidata identifiers (`wdt:P17`, `wdt:P571`, `wdt:P6782`).
- Build resilient, rate-limit-safe pipelines using `VALUES`, `SERVICE SILENT`, and local `.ttl` caching.

> [!key]
> Treat `SERVICE` like a remote microservice call inside a query: bind a small batch of IRIs locally first (`VALUES` or inner `LIMIT`), wrap the call in `SERVICE SILENT`, pass a polite `User-Agent`, and cache results locally for production workloads.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Unbounded `SERVICE` 504 Meltdown

A university research portal added a live `SERVICE <https://query.wikidata.org/sparql>` block to enrich institution pages, writing `SERVICE <...> { ?wdEntity wdt:P17 ?country }` *before* binding `?wdEntity` locally—and forgot `SILENT` and a `User-Agent` header. Within minutes, the query asked Wikidata to stream *every* entity with a country on Earth! Wikidata returned `HTTP 429 Too Many Requests` / `504 Gateway Timeout`, which crashed the entire local SPARQL query—taking down the institution page even for locally cached data. Constraining the `SERVICE` block with a small `VALUES` / local `LIMIT 20` set, switching to `SERVICE SILENT`, and caching enriched triples locally into `data/wikidata_cache.ttl` dropped failure rates to 0%.

### Side-by-Side Comparison

| Strategy | Network Payload | Resilience on Remote Outage | Offline Reproducibility |
| :--- | :--- | :--- | :--- |
| **Unconstrained `SERVICE` (no `VALUES`)** | Attempts to stream millions of remote triples (429/504) | **Entire local query crashes** | None |
| **Bounded `SERVICE SILENT` + `VALUES`** | Sends only 10–50 bound IRIs | **Degrades gracefully** (empty bindings) | Requires network |
| **Batch Enrich + Local `.ttl` Cache** | One-time batch fetch with `User-Agent` | **100% immune** to live outages | **Full offline reproducibility** |

---

## Real-World Analogy & First-Principles Mental Model

Think of **`SERVICE <endpoint>`** like an **API-backed microservice join** inside a database query:

- Your **local triple store** holds private or domain-specific facts (`oa:I1 owl:sameAs wd:Q49108`).
- **Wikidata** is a **remote public reference microservice** holding global facts (`wd:Q49108 wdt:P17 wd:Q30` = MIT is in the USA).
- Just as you would never call a remote REST API with `GET /users/*` (no filter) inside a request loop, you must **bind a small list of IRIs first** (`VALUES` or a local `LIMIT`) before calling `SERVICE`—and wrap it in `SERVICE SILENT` (a circuit breaker) so a remote hiccup never breaks your local response.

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
flowchart TD
  LOC["Local Graph / Fuseki<br/>(oa:I1 owl:sameAs wd:Q49108)"] -->|"SERVICE &lt;wikidata/sparql&gt;"| WD["Live Wikidata Endpoint<br/>(wdt:P17 Country, wdt:P571 Founded)"]
  WD -->|"Joined Bindings"| RES["Enriched Local Result"]
```

*Caption: `SERVICE` sends a constrained sub-query to Wikidata and joins the returned bindings with local OpenAlex triples.*

> [!model]
> **Remote Microservice Join Model:** Think of `SERVICE <endpoint>` as an HTTP API join inside your SPARQL engine. You would never call `GET /entities/*` inside a request loop; similarly, you pass a tight `VALUES` batch of 10–50 IRIs and guard the call with `SERVICE SILENT` as a circuit breaker.

> [!pitfall]
> **Unbounded `SERVICE` & Missing `User-Agent`:** Sending `SERVICE <...> { ?wdEntity wdt:P17 ?country }` before binding `?wdEntity` locally asks Wikidata to stream millions of triples, triggering `429 Too Many Requests` or `504 Gateway Timeout`—and omitting `SILENT` crashes your entire local query.

---

## Step-by-Step Runnable Walkthrough: Query Live Wikidata & Cache Locally

Create `src/m5_wikidata_enrich.py`. It queries Wikidata with a polite `User-Agent` using `VALUES` for MIT (`Q49108`) and Oxford (`Q34433`), then caches the enriched triples into an `rdflib.Graph` (Turtle) for fast offline reuse:

```python
import httpx
from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import RDFS

WIKIDATA_SPARQL = "https://query.wikidata.org/sparql"
SCHEMA = Namespace("https://schema.org/")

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
    # Step 1: Query Wikidata with a descriptive User-Agent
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

    # Step 2: Materialize results into a local RDF cache graph
    cache = Graph()
    cache.bind("schema", SCHEMA)
    for row in resp.json()["results"]["bindings"]:
        inst_iri = URIRef(row["inst"]["value"])
        label = row["label"]["value"]
        country = row["countryLabel"]["value"]
        ror = row.get("ror", {}).get("value")

        cache.add((inst_iri, RDFS.label, Literal(label, lang="en")))
        cache.add((inst_iri, SCHEMA.addressCountry, Literal(country, lang="en")))
        if ror:
            cache.add((inst_iri, SCHEMA.identifier, Literal(ror)))
        print(f"{label} | {country} | ROR: {ror}")

    print("\n--- Cached Turtle ---")
    print(cache.serialize(format="turtle"))


if __name__ == "__main__":
    main()
```

### Federated `SERVICE` Example (Run on Fuseki `/kg/sparql`)
```sparql
PREFIX owl: <http://www.w3.org/2002/07/owl#>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>

SELECT ?localInst ?founded
WHERE {
  {
    SELECT ?localInst ?wdEntity WHERE {
      ?localInst owl:sameAs ?wdEntity .
    } LIMIT 10
  }
  SERVICE SILENT <https://query.wikidata.org/sparql> {
    ?wdEntity wdt:P571 ?founded .
  }
}
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Sending an unconstrained `SERVICE` block** | HTTP 429 / 504 timeout because Wikidata tries to stream millions of triples | Bind `?wdEntity` locally first (`VALUES` or inner `SELECT ... LIMIT 20`) |
| **Omitting `User-Agent` in Python `httpx`/`requests`** | Wikidata blocks generic botless requests with HTTP 403/429 | Always pass a descriptive `User-Agent` header |
| **Using `SERVICE` without `SILENT` in user-facing APIs** | Remote endpoint maintenance breaks your entire local query | Use `SERVICE SILENT` so remote outages degrade gracefully |
| **Running live `SERVICE` joins on every page load** | High tail latency (300–2000 ms) and rate-limit bans | Batch-enrich via `CONSTRUCT` / Python and cache into a local Named Graph |

---

## Graded Practice Exercises

### 1. Easy: Query Wikidata by Entity IRI
Modify `VALUES ?inst` in `src/m5_wikidata_enrich.py` to also look up University of Cambridge (`wd:Q35794`).

<details>
<summary>Show Solution</summary>

```sparql
VALUES ?inst { wd:Q49108 wd:Q34433 wd:Q35794 }
```

</details>

### 2. Medium: `SERVICE SILENT` Resilience
Explain why `SERVICE SILENT` is critical in production pipelines calling external endpoints.

<details>
<summary>Show Solution</summary>

If the remote endpoint is down, slow, or rate-limiting, `SERVICE SILENT` treats that sub-block as returning an empty binding instead of failing the entire local query.

</details>

### 3. Hard: Cache Enriched Triples to Disk
Extend `src/m5_wikidata_enrich.py` to write `cache` to `data/wikidata_cache.ttl` so future runs work offline.

<details>
<summary>Show Solution</summary>

```python
from pathlib import Path
Path("data").mkdir(exist_ok=True)
cache.serialize(destination="data/wikidata_cache.ttl", format="turtle")
```

</details>

### 4. Architecture (2-Minute Interview Answer): Live Federation vs. Materialized Caching
*"When enriching an enterprise Knowledge Graph with external public graphs like Wikidata or DBpedia, how do you decide between live `SERVICE` federation and batch ETL caching?"*

<details>
<summary>Show Solution</summary>

- **Use Batch ETL Caching (into a dedicated Named Graph like `graph/wikidata-cache`)** for **95% of production workloads**: high-traffic UIs, GraphRAG retrieval, and analytical aggregations. You get single-digit millisecond local joins, zero rate-limit risk, and deterministic offline reproducibility.
- **Use Live `SERVICE SILENT` Federation** only for **low-volume, ad-hoc exploration** or **rapidly changing facts** (e.g., live stock/regulatory feeds) where staleness is unacceptable—and always constrain the remote sub-query with `VALUES` or a tight inner `LIMIT`.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Bounded `VALUES` + `SERVICE SILENT` Federation**
>
> Given this local Turtle graph:
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix owl: <http://www.w3.org/2002/07/owl#> .
> @prefix schema: <https://schema.org/> .
>
> oa:I1 schema:name "MIT"@en ; owl:sameAs <http://www.wikidata.org/entity/Q49108> .
> oa:I2 schema:name "Oxford"@en ; owl:sameAs <http://www.wikidata.org/entity/Q34433> .
> ```
> Write a federated SPARQL query that binds at most 2 local institutions first, then queries `https://query.wikidata.org/sparql` with `SERVICE SILENT` to fetch each institution's optional inception date (`wdt:P571`).
>
> **Expected Output (when Wikidata is reachable):**
> ```text
> oa:I1 | "MIT"@en | "1861-04-10T00:00:00Z"^^xsd:dateTime
> oa:I2 | "Oxford"@en | "1096-01-01T00:00:00Z"^^xsd:dateTime
> ```
> *(If Wikidata times out, `SERVICE SILENT` still returns `oa:I1` and `oa:I2` with `?founded` unbound.)*
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX owl: <http://www.w3.org/2002/07/owl#>
> PREFIX schema: <https://schema.org/>
> PREFIX wdt: <http://www.wikidata.org/prop/direct/>
>
> SELECT ?inst ?name ?founded
> WHERE {
>   {
>     SELECT ?inst ?name ?wd
>     WHERE {
>       ?inst schema:name ?name ;
>             owl:sameAs ?wd .
>     }
>     LIMIT 2
>   }
>   SERVICE SILENT <https://query.wikidata.org/sparql> {
>     OPTIONAL { ?wd wdt:P571 ?founded . }
>   }
> }
> ```
>
> **Why it works:** The inner `SELECT ... LIMIT 2` binds `?wd` locally before `SERVICE` executes, and `SERVICE SILENT` acts as a circuit breaker so local rows still return if Wikidata is unreachable.
>
> </details>

> [!exercise]
> **Lab 2: Polite Wikidata Batch Lookup with `VALUES`**
>
> Write a direct Wikidata SPARQL query using `VALUES` for `wd:Q49108` (MIT) and `wd:Q34433` (Oxford) that returns their English `rdfs:label` and ROR ID (`wdt:P6782`, optional).
>
> **Expected Output:**
> ```text
> Q49108 | Massachusetts Institute of Technology | 042nb2s44
> Q34433 | University of Oxford | 052gg0110
> ```
>
> <details>
> <summary>Solution &amp; Why It Works</summary>
>
> ```sparql
> PREFIX wd: <http://www.wikidata.org/entity/>
> PREFIX wdt: <http://www.wikidata.org/prop/direct/>
> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
>
> SELECT ?inst ?label ?ror
> WHERE {
>   VALUES ?inst { wd:Q49108 wd:Q34433 }
>   ?inst rdfs:label ?label .
>   FILTER(LANG(?label) = "en")
>   OPTIONAL { ?inst wdt:P6782 ?ror . }
> }
> ```
>
> **Why it works:** `VALUES` restricts Wikidata's query planner to just two exact entity IRIs instead of scanning all items with `rdfs:label`, keeping execution under 50 ms.
>
> </details>

### Spot the Bug Challenge

A production service ran this federated query to enrich local institutions, but it triggered `HTTP 429/504` from Wikidata and crashed the entire endpoint whenever Wikidata hiccuped:

```sparql
PREFIX owl: <http://www.w3.org/2002/07/owl#>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>

SELECT ?localInst ?country
WHERE {
  SERVICE <https://query.wikidata.org/sparql> {
    ?wdEntity wdt:P17 ?country .
  }
  ?localInst owl:sameAs ?wdEntity .
}
```

<details>
<summary>Fix &amp; Root Cause</summary>

```sparql
PREFIX owl: <http://www.w3.org/2002/07/owl#>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>

SELECT ?localInst ?country
WHERE {
  {
    SELECT ?localInst ?wdEntity
    WHERE { ?localInst owl:sameAs ?wdEntity . }
    LIMIT 20
  }
  SERVICE SILENT <https://query.wikidata.org/sparql> {
    ?wdEntity wdt:P17 ?country .
  }
}
```

**Root cause (2 bugs):**
1. `SERVICE` ran *before* `?wdEntity` was bound locally, asking Wikidata to stream every entity with a country (`wdt:P17`) on Earth.
2. Omitting `SILENT` meant any remote `429`/`504` error aborted the entire local query.

</details>

### What Breaks at 10x Scale? & Trace

At 10x scale (10,000+ institutions), issuing live `SERVICE` queries per user request—or passing 10,000 IRIs in a single `SERVICE` call—hits **HTTP URL length limits, Wikidata's 60-second query timeout, and `429 Too Many Requests` rate limits**.

```mermaid
flowchart LR
  REQ["10k Local Institutions"] -->|"Unbatched SERVICE"| WD["Wikidata Endpoint<br/>(60s timeout / HTTP 429)"]
  WD -->|"504 Crash"| FAIL["Local Query Fails"]
  REQ -->|"Offline Batch + User-Agent"| CACHE["data/wikidata_cache.ttl<br/>(Local Named Graph)"]
  CACHE -->|"0ms Local Join"| OK["100% Resilient Query"]
```

**Execution Trace:**
1. User traffic triggers 50 concurrent queries, each sending `SERVICE` with unbound or large `VALUES` lists.
2. Wikidata throttles the IP (`HTTP 429`) or drops connections (`504`).
3. **Fix:** Batch-enrich into a local Turtle cache (`data/wikidata_cache.ttl` or Named Graph) on a schedule with a descriptive `User-Agent`, and join locally in production.

### When to Use vs. When NOT to Use

| Pattern | When to Use | When NOT to Use | Anti-Pattern |
| :--- | :--- | :--- | :--- |
| **`SERVICE SILENT`** | Low-volume, bounded (`LIMIT 10–50`) live enrichments | High-QPS user-facing endpoints | Calling `SERVICE` without `SILENT` or before binding local IRIs |
| **`VALUES` + Batch HTTP** | Periodic enrichment jobs (`httpx` + `User-Agent`) | Unbounded full-table dumps | Omitting `User-Agent` (triggers HTTP 403/429 on Wikidata) |
| **Local `.ttl` Cache / Named Graph** | Production GraphRAG & offline-reproducible CI | Real-time second-by-second stock/weather data | Relying on live public endpoints during CI tests |

### Explain Out Loud in 60s (Active Recall)

1. **Why must you bind `?wdEntity` locally before entering a `SERVICE` block?**
   <details>
   <summary>Model Answer</summary>
   If `?wdEntity` is unbound when `SERVICE` is evaluated, the remote endpoint has to evaluate the remote pattern globally and stream potentially millions of bindings back over HTTP, causing timeouts and rate-limit bans.
   </details>

2. **What does `SERVICE SILENT` do, and why is it essential in production?**
   <details>
   <summary>Model Answer</summary>
   `SERVICE SILENT` acts as a circuit breaker: if the remote SPARQL endpoint returns an HTTP error or times out, the `SERVICE` block yields an empty/unbound solution instead of crashing the entire local query.
   </details>

3. **Why should production systems cache Wikidata enrichments locally instead of federating on every request?**
   <details>
   <summary>Model Answer</summary>
   Public endpoints enforce strict rate limits and 60s timeouts. Caching enriched triples in a local `.ttl` file or Named Graph gives sub-millisecond local joins, zero external downtime exposure, and deterministic offline tests.
   </details>

---

## Interview questions

> [!interview]
> **How do you prevent a federated `SERVICE` query against Wikidata from timing out or crashing your local endpoint?**  
> Bind and cap the target IRIs locally first using `VALUES` or an inner `SELECT ... LIMIT 20` subquery, wrap the remote block in `SERVICE SILENT` so remote outages return empty bindings instead of aborting the query, and pass an identifying `User-Agent` header.

> [!interview]
> **When should you use live `SERVICE` federation vs. batch ETL caching into a local Named Graph?**  
> Use batch ETL caching (e.g., `data/wikidata_cache.ttl` or `graph/wikidata-cache`) for 95% of production workloads—UIs, GraphRAG, and analytics—to get millisecond local joins and offline reproducibility. Reserve live `SERVICE SILENT` for low-volume exploration or rapidly changing remote facts.

> [!interview]
> **In Wikidata SPARQL, what is the difference between `wd:` and `wdt:`?**  
> `wd:` (`http://www.wikidata.org/entity/`) identifies items such as MIT (`wd:Q49108`), while `wdt:` (`http://www.wikidata.org/prop/direct/`) identifies direct truthy properties such as country (`wdt:P17`) or ROR ID (`wdt:P6782`).

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question Federated SPARQL & Wikidata Quiz](/practice/quizzes/kg-federated-sparql-and-wikidata/).

<details>
<summary><strong>1. What does <code>SERVICE &lt;url&gt; { ... }</code> do in SPARQL 1.1?</strong></summary>

It executes the inner graph pattern against a **remote SPARQL endpoint** and joins the returned variable bindings with your local graph.
</details>

<details>
<summary><strong>2. Why should you include <code>User-Agent</code> when querying Wikidata from Python?</strong></summary>

Wikidata's API policy requires an identifying **`User-Agent`** header and blocks generic botless clients with HTTP 403/429.
</details>

<details>
<summary><strong>3. Why use <code>SERVICE SILENT</code>?</strong></summary>

It prevents remote endpoint outages, timeouts, or rate limits from **crashing the entire local query**, degrading gracefully to empty bindings.
</details>

---

> [!cheatsheet] Federated SPARQL & Wikidata — Master Cheat Sheet
> ### 1. Wikidata Prefixes & Properties
> - **`wd:Q49108`** — Entity (`http://www.wikidata.org/entity/`)
> - **`wdt:P17` / `wdt:P571` / `wdt:P6782`** — Direct truthy properties (country / inception / ROR ID)
>
> ### 2. Resilient Federation Pattern
> - Bind locally first: `{ SELECT ?local ?wd WHERE { ?local owl:sameAs ?wd } LIMIT 10 }`
> - Call safely: `SERVICE SILENT <https://query.wikidata.org/sparql> { ?wd wdt:P571 ?founded . }`
>
> ### 3. Verification Checklist
> - [ ] Remote `SERVICE` block is bounded by `VALUES` or an inner `LIMIT`
> - [ ] `SERVICE SILENT` is used in user-facing or pipeline queries
> - [ ] Python `httpx` requests include a descriptive `User-Agent` header
> - [ ] Production enrichments are cached locally in `.ttl` or a Named Graph

---

## Guided Project Update
- **Added:** `src/m5_wikidata_enrich.py` querying live Wikidata for institution country & ROR metadata and caching results as Turtle.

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
