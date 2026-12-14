# 0.4 · Setting Up a Local SPARQL Triple Store (Apache Jena Fuseki)

<!-- hero: hld -->
**Track 00: Environment Setup · Lesson 4 of 7** · Prerequisites: [Lesson 0.1](../01-course-roadmap-and-guided-project/README.md), [Lesson 0.3: Installing Protégé & RDFLib](../03-install-protege-and-reasoners/README.md)

> [!sixty]
> 1. **Triple stores persist and index RDF at scale.** Instead of re-parsing `.ttl` files in Python on every run, a triple store like **Apache Jena Fuseki 6.3.0** persists triples on disk using **TDB2** B+Tree indexes.
> 2. **SPARQL speaks standard HTTP.** Any language (Python `httpx`, TypeScript, `curl`) can query a SPARQL 1.1 endpoint (`http://localhost:3030/kg/sparql`) via `GET` or `POST`.
> 3. **Always distinguish `--mem` from `--loc=...`.** `--mem` is ephemeral and wipes data on restart; use `--loc=data/tdb2` when triples must survive restarts.
> 4. **Set `Accept: application/sparql-results+json`.** Without it, Fuseki may return XML or plain text instead of structured JSON bindings.
> 5. **Upload Turtle programmatically over HTTP.** POSTing `text/turtle` to `/kg/data` automates graph loading in CI and ETL scripts without clicking through the Web UI.

In Lesson 0.3, you parsed a 14-triple Turtle file in Python memory using `rdflib`. That works great for small files—just like loading a 10 KB CSV into a Python dictionary. But what happens when your Knowledge Graph grows to 5 million triples, multiple services need to query it over HTTP simultaneously, and updates must survive server restarts?

You need a **Triple Store**—a dedicated database engineered to store, index, and query RDF triples via **SPARQL** (the W3C standard query language for RDF, pronounced *"sparkle"*). In this lesson, you will launch **Apache Jena Fuseki 6.3.0** locally, upload `ontologies/00-smoke-test.ttl`, and query it over HTTP from Python.

---

## Roadmap

After this lesson, you will be able to:
- Deploy a local SPARQL 1.1 endpoint using Apache Jena Fuseki `6.3.0` (or Oxigraph).
- Upload `ontologies/00-smoke-test.ttl` and execute a verification `SELECT` query over HTTP from Python (`httpx`).
- Choose between ephemeral `--mem` and persistent TDB2 (`--loc=...`) storage modes.

> [!key]
> A **Triple Store** like **Apache Jena Fuseki** turns static `.ttl` files into a persistent, multi-client HTTP **SPARQL 1.1** database backed by **TDB2** disk indexes.

---

## Core Concepts

### 1. Triple Store & TDB2
- **Formal Definition (Apache Jena Documentation):** A **Triple Store** (or **RDF Store**) is a purpose-built database for storing and retrieving `(Subject, Predicate, Object)` triples via SPARQL. Apache Jena Fuseki uses **TDB2** (Jena's transactional disk-backed storage engine) to persist triples with B+Tree indexes.
- **Plain-English Explanation:** Think of Fuseki as the "PostgreSQL server" for your RDF files: instead of re-parsing `.ttl` files on every Python run, you upload them once and query them over a standard HTTP URL (`http://localhost:3030/kg/sparql`).
- **Maturity:** **Widely used in Semantic Web, enterprise data catalogs, and life sciences** (**Optional for Neo4j-only** learners).

### 2. SPARQL Endpoint (HTTP Protocol)
- **Plain-English Explanation:** A **SPARQL Endpoint** is an HTTP API URL that accepts SPARQL queries (via `GET` or `POST`) and returns structured JSON, CSV, or Turtle results. Because it speaks standard HTTP, *any* language—Python, curl, or a browser UI—can query it.

> [!model]
> **In-Memory `rdflib` vs. Triple Store Server:** `rdflib` is like SQLite-in-memory for small scripts and unit tests; **Fuseki + TDB2** is like PostgreSQL—a long-running, disk-backed HTTP server supporting concurrent readers/writers and millions of triples.

> [!pitfall]
> **Ephemeral `--mem` & Missing `Accept` Header:** Launching Fuseki with `--mem /kg` loses all uploaded triples on server restart—use `--loc=data/tdb2 /kg` for persistence. And always send `Accept: application/sparql-results+json` so Python receives parseable JSON bindings.

---

## Triple Store Options Compared

| Engine | Language / Runtime | Strengths | Best For |
| :--- | :--- | :--- | :--- |
| **Apache Jena Fuseki `6.3.0`** | Java / Docker | Mature W3C SPARQL 1.1, TDB2 persistence, clean Web UI | Course default & local dev |
| **Oxigraph** | Rust / Python (`pyoxigraph`) | Tiny footprint, ultra-fast embedded or server mode | Lightweight local/CI setups |
| **GraphDB / Stardog** | Commercial + Free tiers | Built-in OWL/SHACL reasoning at scale | Enterprise RDF deployments |

---

## Architecture Diagram

```mermaid
flowchart TD
  PY["Python Script<br/>(httpx / SPARQLWrapper)"] -->|"HTTP POST (SPARQL 1.1)"| FUS["Apache Jena Fuseki 6.3.0<br/>http://localhost:3030/kg/sparql"]
  TTL["ontologies/00-smoke-test.ttl"] -->|"Upload via Web UI or HTTP"| FUS
  FUS --> TDB["TDB2 Persistent Triple Store"]
```

*Caption: Python queries Apache Jena Fuseki over HTTP using the standard SPARQL 1.1 protocol, backed by TDB2 disk storage.*

---

## Hands-On Walkthrough: Launch Fuseki & Query from Python

**Pinned Versions:** `Apache Jena Fuseki 6.3.0`, `Python 3.12+`

### Step 1: Start Fuseki Locally
- **Option A — Official Download:** Download `apache-jena-fuseki-6.3.0` from [Apache Jena Downloads](https://jena.apache.org/download/), extract it, and run:
  ```bash
  ./fuseki-server --mem /kg
  ```
- **Option B — Docker:**
  ```bash
  docker run -d --name kg-fuseki -p 3030:3030 -e ADMIN_PASSWORD=admin stain/jena-fuseki
  ```
Open `http://localhost:3030` in your browser and upload `ontologies/00-smoke-test.ttl` into dataset `/kg`.

### Step 2: Query the Endpoint from Python
Install `httpx` in `.venv` (`pip install httpx`), then create `src/verify_fuseki.py`:

```python
import httpx

SPARQL_ENDPOINT = "http://localhost:3030/kg/sparql"

QUERY = """
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX : <https://kg.example.org/openalex/ontology#>

SELECT ?authorName ?workTitle
WHERE {
  ?author :authored ?work .
  ?author rdfs:label ?authorName .
  ?work rdfs:label ?workTitle .
}
"""


def main() -> None:
    resp = httpx.post(
        SPARQL_ENDPOINT,
        data={"query": QUERY},
        headers={"Accept": "application/sparql-results+json"},
        timeout=10.0,
    )
    resp.raise_for_status()
    bindings = resp.json()["results"]["bindings"]
    for row in bindings:
        print(row["authorName"]["value"], "-->", row["workTitle"]["value"])


if __name__ == "__main__":
    main()
```

**Expected Output:**
```text
Ada Lovelace --> Notes on the Analytical Engine
```

---

## Common Mistakes

1. **Mistake:** Starting Fuseki with `--mem` and expecting triples to survive a restart.
   - **Fix:** Use `--loc=data/tdb2 /kg` for persistent disk storage.
2. **Mistake:** Sending a query without `Accept: application/sparql-results+json`.
   - **Fix:** Always set the `Accept` header so Fuseki returns structured JSON instead of XML.

---

## Practice Exercises

### Easy: Count All Triples
Run `SELECT (COUNT(*) AS ?total) WHERE { ?s ?p ?o }` against `/kg/sparql`.

<details>
<summary>Show Solution</summary>

```python
q = "SELECT (COUNT(*) AS ?total) WHERE { ?s ?p ?o }"
# Returns total triple count in dataset /kg
```

</details>

### Medium: Named Dataset Persistence
Restart Fuseki with `--loc=./data/tdb2 /kg`, upload `00-smoke-test.ttl`, restart the server, and verify the triples remain.

<details>
<summary>Show Solution</summary>

Using `--loc=./data/tdb2` writes TDB2 B+Tree files to disk so data persists across restarts.

</details>

### Challenging: Upload Turtle Programmatically via HTTP
Use `httpx.post("http://localhost:3030/kg/data", content=..., headers={"Content-Type": "text/turtle"})` to upload `00-smoke-test.ttl` without touching the Web UI.

<details>
<summary>Show Solution</summary>

```python
from pathlib import Path
import httpx

ttl = Path("ontologies/00-smoke-test.ttl").read_bytes()
r = httpx.post(
    "http://localhost:3030/kg/data",
    content=ttl,
    headers={"Content-Type": "text/turtle"},
)
r.raise_for_status()
print("Uploaded:", r.status_code)
```

</details>

---

## Interview questions

> [!interview]
> **When should you move from in-memory `rdflib` to a dedicated Triple Store like Fuseki or Oxigraph?**  
> Move to a dedicated triple store when your graph grows beyond a few hundred thousand triples, needs persistent disk indexes (`TDB2`) across restarts, or must serve concurrent HTTP SPARQL queries from multiple services.

> [!interview]
> **How does the SPARQL 1.1 HTTP protocol work for `SELECT` queries?**  
> Clients send an HTTP `GET` or `POST` (`application/x-www-form-urlencoded` with `query=...` or `application/sparql-query`) to the endpoint URL with an `Accept: application/sparql-results+json` header, and receive a JSON payload containing `results.bindings`.

> [!interview]
> **How can you automate loading Turtle files into Fuseki without using the Web UI?**  
> Use the SPARQL Graph Store HTTP Protocol (`POST` or `PUT` to `http://localhost:3030/kg/data` with `Content-Type: text/turtle`), which lets ETL scripts and CI pipelines load `.ttl` files idempotently.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question SPARQL Triple Store Quiz](/practice/quizzes/kg-setup-sparql-triple-store/).

<details>
<summary><strong>1. What is a Triple Store?</strong></summary>

A database engine specialized for storing, indexing, and querying `(Subject, Predicate, Object)` RDF triples via SPARQL.
</details>

<details>
<summary><strong>2. Which HTTP header asks Fuseki to return JSON results for a <code>SELECT</code> query?</strong></summary>

`Accept: application/sparql-results+json`.
</details>

<details>
<summary><strong>3. What does <code>--mem /kg</code> mean when launching Fuseki?</strong></summary>

Data is stored in memory only and disappears when Fuseki stops.
</details>

<details>
<summary><strong>4. Which Apache Jena storage engine provides persistent disk-backed triple storage?</strong></summary>

**TDB2** (enabled via `--loc=data/tdb2`).
</details>

<details>
<summary><strong>5. Why is a SPARQL endpoint useful across teams?</strong></summary>

Any language (Python, TypeScript, `curl`) can query it over standard HTTP using the W3C SPARQL 1.1 protocol.
</details>

---

> [!cheatsheet] SPARQL Triple Store (Fuseki) — Master Cheat Sheet
> ### 1. Server Modes & Endpoints
> - **In-memory (dev):** `./fuseki-server --mem /kg` (ephemeral)
> - **Persistent TDB2:** `./fuseki-server --loc=data/tdb2 /kg` (survives restarts)
> - **Query endpoint:** `POST http://localhost:3030/kg/sparql`
> - **Graph upload:** `POST http://localhost:3030/kg/data` (`Content-Type: text/turtle`)
>
> ### 2. Python `httpx` Query Pattern
> - Send `data={"query": QUERY}` with `headers={"Accept": "application/sparql-results+json"}`.
> - Read rows from `resp.json()["results"]["bindings"]`.
>
> ### 3. Setup Checklist
> - [ ] Fuseki `6.3.0` (or Docker `stain/jena-fuseki` / Oxigraph) running on port `3030`
> - [ ] `ontologies/00-smoke-test.ttl` uploaded to `/kg`
> - [ ] `python src/verify_fuseki.py` prints `Ada Lovelace --> Notes on the Analytical Engine`

---

## Guided Project Update
- **Added:** `src/verify_fuseki.py` connecting Python (`httpx`) to local Apache Jena Fuseki `/kg/sparql`.

---

## Summary
1. **Apache Jena Fuseki 6.3.0** provides a local SPARQL 1.1 server and Web UI.
2. **TDB2** (`--loc=...`) persists RDF triples on disk across restarts.
3. Python queries Fuseki cleanly via standard HTTP `POST` + `Accept: application/sparql-results+json`.

---

## Glossary
- **Triple Store (RDF Store):** A database engine optimized for storing, indexing, and querying RDF triples via SPARQL.
- **SPARQL:** *SPARQL Protocol and RDF Query Language* — the W3C standard query language and HTTP protocol for RDF graphs.
- **SPARQL Endpoint:** An HTTP URL exposing a SPARQL query/update interface over a triple store.
- **TDB2:** Apache Jena's persistent, transactional disk storage engine for RDF datasets.

---

## Next Lesson
In [Lesson 0.5: Configuring Python, Virtual Environments, and Project Dependencies](../05-configure-python-and-dependencies/README.md), you will pin all course Python packages (`neo4j`, `rdflib`, `pyshacl`, `httpx`) and run a unified health check.

---

## Further Reading
- [Apache Jena Fuseki Documentation](https://jena.apache.org/documentation/fuseki2/) — Apache Software Foundation
- [SPARQL 1.1 Protocol & Query Language](https://www.w3.org/TR/sparql11-query/) — W3C Recommendation
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — RDFLib Project
- [Oxigraph Documentation](https://oxigraph.org/) — Oxigraph Project
