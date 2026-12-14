# 8.1 · End-to-End KG ETL Pipelines (Structured APIs & Unstructured Text)

<!-- hero: hld -->
**Track 08: KG Construction & Hybrid Systems · Lesson 1 of 6** · Prerequisites: Modules 3, 5, 6, 7 · Estimated Reading Time: 55 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Deterministic IRIs make retries safe.** Never mint `uuid4()` or anonymous blank nodes (`BNode()`) for entities or N-ary nodes like `:Authorship`; derive IRIs from stable source keys so re-running ETL 10 times yields the exact same graph.
> 2. **Quarantine poison pills per record or small batch.** Validating 100k triples in one `pyshacl` call lets a single malformed record halt the entire nightly load; validate per record or chunk and route failures to `dead_letter.ttl`.
> 3. **Always pass `ont_graph` and `inference="rdfs"` to `pyshacl`.** Without the ontology graph, subclass instances like `:JournalArticle` silently bypass shapes targeting `:Work`.
> 4. **Normalize dirty source fields before emitting RDF.** Strip `https://doi.org/` prefixes, whitespace, and malformed values before serialization so regex and datatype shapes don't reject valid entities.
> 5. **Gate dual-store loading behind one validation step.** Emit both Fuseki RDF triples and Neo4j `UNWIND` / `MERGE` rows from the *same* validated records so your RDF and property-graph stores never drift.

---

## Roadmap

Every production Knowledge Graph starts with dirty, heterogeneous data from APIs, dumps, and text pipelines that must land cleanly in both RDF and property-graph stores.

After this lecture you will be able to:
- Design an idempotent **Extract → Normalize → Transform → Validate → Load / Quarantine** pipeline.
- Mint deterministic IRIs for entities and N-ary reification nodes (`:Authorship`) to eliminate retry duplication.
- Isolate malformed records using per-record `pyshacl` validation with `ont_graph` RDFS inference and `dead_letter.ttl` quarantine.
- Drive synchronized dual-store loading into Apache Jena Fuseki (Named Graphs) and Neo4j (`UNWIND` + `MERGE` with `UNIQUE` constraints).

> [!key]
> A production KG ETL pipeline is idempotent by construction: normalize inputs, mint deterministic IRIs, validate per record against SHACL + `ont_graph`, quarantine failures to `dead_letter.ttl`, and load clean batches into Fuseki and Neo4j from the same gate.

---

## 1. Why Naive KG Scripts Fail in Production (The Failure Story)

When teams build their first Knowledge Graph loader, they usually write a 30-line script that reads JSON, generates `uuid4()` URIs, and pushes triples straight into Fuseki or Neo4j. In production, that naive approach fails in **four predictable ways**:

1. **The Retry Duplication Disaster (No Idempotency):** Your nightly job loads 4,200 papers, hits a transient network timeout at 2:03 AM, and Airflow retries it. Because the script used `uuid4()` (or Neo4j `CREATE` instead of `MERGE`), **you now have 8,400 duplicate papers**—and every citation count is doubled!
2. **The Poison-Pill Crash (All-or-Nothing Validation):** Paper #18,432 has `publication_year: null` and a malformed DOI `"pending"`. Validating the entire 50,000-record graph in one shot crashes the whole nightly run, leaving **zero** fresh papers in production.
3. **The Blank-Node Drift Trap:** Using anonymous blank nodes (`_:b1`) for `:Authorship` works on day one, but tomorrow's incremental update cannot look up `_:b1` by IRI—so it creates a *second* `:Authorship` node for the same paper and author.
4. **The Unvalidated Subclass Bypass:** Validating raw ABox triples without `ont_graph` lets invalid `:JournalArticle` records slip right past `:WorkShape`.

**Why the new way is better:** A production KG ETL pipeline uses **deterministic IRIs**, **per-record/batch `pyshacl` validation with dead-letter quarantine (`dead_letter.ttl`)**, and **idempotent dual-store loading** (Fuseki Named Graphs + Neo4j `UNWIND` / `MERGE`).

---

## 2. The Production KG ETL Architecture

```mermaid
flowchart TD
    SRC["1. Extract: OpenAlex JSONL"] --> NORM["2. Normalize: Abstracts & DOIs"]
    NORM --> TR["3. Transform: Deterministic RDF"]
    TR --> VAL["4. Validate: pyshacl + RDFS"]
    VAL -->|"conforms == True"| LOAD["5. Load: Fuseki (PROV-O) & Neo4j"]
    VAL -->|"conforms == False"| DLQ["Quarantine: dead_letter.ttl"]
```

> [!TIP]
> **Idempotency Is Non-Negotiable:** Derive every IRI deterministically from a stable source key (`oa:W2741809807`, `oa:authorship_W2741809807_A5001`) for RDF, and back every Neo4j `MERGE` key with a `UNIQUE` constraint. Re-running the pipeline 10 times must produce the **exact same graph** as running it once.

> [!model]
> Think of a production KG ETL pipeline as a **customs inspection and dual-warehouse shipping line**: every parcel gets a deterministic tracking number (no random `uuid4()` stickers), passes through an automated SHACL customs scanner (`ont_graph` + shapes), sends damaged parcels to a quarantine bay (`dead_letter.ttl`) without stopping the conveyor belt, and dispatches only cleared parcels to both warehouses (Fuseki and Neo4j).

> [!pitfall]
> **Validating 100,000 triples in a single `pyshacl.validate()` call.** One poison-pill record with `publication_year: null` will fail the entire batch and block fresh data from reaching production, while `owlrl` inference over a massive graph can exhaust worker RAM. Validate per record or in small 500-record chunks.

---

## 3. Step-by-Step Production Python ETL (`3.12+`, `rdflib 7.6.0`, `pyshacl 0.40.2`)

Let's build a complete, modular ETL pipeline that:
1. Cleans and normalizes raw OpenAlex JSON records,
2. Emits deterministic RDF triples (`:JournalArticle`, `:Researcher`, `:Authorship`, `:Institution`),
3. Validates every record against `shapes/openalex-shapes.ttl` + `ont_graph`,
4. Routes valid triples to `valid_graph` and failing records to `quarantine_graph` (`dead_letter.ttl`) with structured error logs, and
5. Prepares clean Neo4j `UNWIND` batch rows from the **same** validated records!

```python
import json
from pathlib import Path
from rdflib import Graph, Literal, Namespace, RDF, RDFS, XSD
from pyshacl import validate

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")


def normalize_doi(raw_doi: str | None) -> str | None:
    if not raw_doi:
        return None
    return raw_doi.replace("https://doi.org/", "").replace("http://doi.org/", "").strip()


def transform_work(record: dict) -> Graph:
    """Transform one OpenAlex JSON record into deterministic RDF triples."""
    g = Graph()
    g.bind("onto", ONTO)
    g.bind("oa", OA)

    wid = record["id"].split("/")[-1]
    work_uri = OA[wid]
    g.add((work_uri, RDF.type, ONTO.JournalArticle))

    if title := record.get("title"):
        g.add((work_uri, ONTO.title, Literal(title.strip(), datatype=XSD.string)))
    if year := record.get("publication_year"):
        g.add((work_uri, ONTO.publicationYear, Literal(int(year), datatype=XSD.integer)))
    if doi := normalize_doi(record.get("doi")):
        g.add((work_uri, ONTO.hasDOI, Literal(doi, datatype=XSD.string)))

    for idx, auth in enumerate(record.get("authorships", []), start=1):
        author = auth.get("author", {})
        aid = (author.get("id") or f"anon_{wid}_{idx}").split("/")[-1]
        author_uri = OA[aid]
        g.add((author_uri, RDF.type, ONTO.Researcher))
        if name := author.get("display_name"):
            g.add((author_uri, RDFS.label, Literal(name.strip(), datatype=XSD.string)))

        auth_node = OA[f"authorship_{wid}_{aid}"]
        g.add((auth_node, RDF.type, ONTO.Authorship))
        g.add((auth_node, ONTO.contributor, author_uri))
        g.add((auth_node, ONTO.forWork, work_uri))
        g.add((auth_node, ONTO.authorPosition, Literal(idx, datatype=XSD.integer)))

        for inst in auth.get("institutions", []):
            iid = inst["id"].split("/")[-1]
            inst_uri = OA[iid]
            g.add((inst_uri, RDF.type, ONTO.Institution))
            if inst_name := inst.get("display_name"):
                g.add((inst_uri, RDFS.label, Literal(inst_name.strip(), datatype=XSD.string)))
            g.add((auth_node, ONTO.withAffiliation, inst_uri))

    return g


def run_etl_batch(
    records: list[dict],
    shapes_graph: Graph,
    ont_graph: Graph | None = None,
) -> tuple[Graph, Graph, list[dict]]:
    """Validate each transformed record; isolate bad records into quarantine."""
    valid_graph = Graph()
    quarantine_graph = Graph()
    neo4j_rows: list[dict] = []

    for rec in records:
        rec_g = transform_work(rec)
        conforms, _, report_text = validate(
            rec_g,
            shacl_graph=shapes_graph,
            ont_graph=ont_graph,
            inference="rdfs",
        )
        target = valid_graph if conforms else quarantine_graph
        for triple in rec_g:
            target.add(triple)

        if conforms:
            neo4j_rows.append({
                "id": rec["id"].split("/")[-1],
                "title": rec.get("title"),
                "year": rec.get("publication_year"),
            })
        else:
            print(f"[QUARANTINED] {rec['id']}:\n{report_text}")

    return valid_graph, quarantine_graph, neo4j_rows


if __name__ == "__main__":
    shapes_ttl = """
    @prefix :    <https://kg.example.org/openalex/ontology#> .
    @prefix sh:  <http://www.w3.org/ns/shacl#> .
    @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
    :WorkShape a sh:NodeShape ;
        sh:targetClass :Work ;
        sh:property [ sh:path :title ; sh:minCount 1 ; sh:datatype xsd:string ; sh:minLength 3 ] ;
        sh:property [ sh:path :hasDOI ; sh:maxCount 1 ; sh:pattern "^10\\\\.[0-9]{4,9}/" ] .
    """
    ont_ttl = """
    @prefix :     <https://kg.example.org/openalex/ontology#> .
    @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
    :JournalArticle rdfs:subClassOf :Work .
    """

    sample_batch = [
        {
            "id": "https://openalex.org/W1001",
            "title": "Knowledge Graphs in Production",
            "publication_year": 2025,
            "doi": "https://doi.org/10.1000/kg-prod-1",
            "authorships": [{"author": {"id": "https://openalex.org/A5001", "display_name": "Ada Lovelace"}}],
        },
        {
            "id": "https://openalex.org/W1002_BAD",
            "title": None,  # Poison pill: missing title!
            "publication_year": 2025,
            "doi": "bad-doi",
            "authorships": [],
        },
    ]

    ok_g, bad_g, rows = run_etl_batch(
        sample_batch,
        Graph().parse(data=shapes_ttl, format="turtle"),
        Graph().parse(data=ont_ttl, format="turtle"),
    )
    print(f"Valid triples: {len(ok_g)} | Quarantined triples: {len(bad_g)} | Neo4j rows: {len(rows)}")
```

---

## 4. Common Mistakes & Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Validating 100k triples in one `validate()` call** | One bad record blocks the whole batch; `owlrl` uses gigabytes of RAM | Validate per record or 500-record chunk; route failures to `dead_letter.ttl` |
| **Minting `uuid4()` IRIs** | Retries create duplicate nodes across reloads | Derive deterministic IRIs (`oa:W1001`, `oa:authorship_W1001_A5001`) |
| **Using `BNode()` for `:Authorship`** | Incremental updates cannot match existing authorship nodes | Always mint deterministic IRIs for N-ary nodes |
| **Ignoring source-data quirks** | `https://doi.org/` prefix breaks DOI regex `^10\\.` | Normalize fields (`normalize_doi()`) before RDF generation |

---

## 5. Practice Exercises

### Easy: Handle Missing Titles Cleanly
In `transform_work()`, if `record.get("title")` is `None`, what happens when `run_etl_batch()` validates against `shapes/openalex-shapes.ttl`?

<details>
<summary>Show Solution</summary>

`pyshacl` sees `:title` has count `0` (violating `sh:minCount 1`), returns `conforms = False`, and routes `rec_g` into `quarantine_graph` while `W1001` still loads into `valid_graph` and `neo4j_rows`.

</details>

### Medium: Deterministic Authorship IDs
Why did we mint `OA[f"authorship_{wid}_{aid}"]` instead of using an anonymous blank node (`BNode()`)?

<details>
<summary>Show Solution</summary>

Blank nodes cannot be referenced reliably across incremental reloads or SPARQL updates; deterministic IRIs make re-runs 100% idempotent.

</details>

### Hard: Dual-Store Loading Consistency
Why is it safer to generate `neo4j_rows` *after* `pyshacl` validation passes rather than loading Neo4j and RDF in two separate uncoordinated scripts?

<details>
<summary>Show Solution</summary>

Validating once and emitting both `valid_graph` and `neo4j_rows` from the same gate guarantees that Fuseki and Neo4j stay 100% consistent—neither store receives quarantined poison-pill records.

</details>

### Architecture: 2-Minute Interview Answer
*"How do you design an idempotent Knowledge Graph ingestion pipeline that handles dirty real-world APIs?"*

<details>
<summary>Show Solution</summary>

Normalize source fields, mint deterministic IRIs from stable IDs (no `uuid4()` or blank nodes), validate each record/batch against SHACL + `ont_graph` using `pyshacl`, quarantine failing records to a dead-letter store for alerting, and load clean batches atomically into Fuseki Named Graphs and Neo4j via `UNWIND` + `MERGE` backed by unique constraints.

</details>

---

## Practice Labs & Active Recall

### Lab 1: Idempotent Dual-Store Batch Gate
> [!exercise]
> **Goal:** Normalize a dirty OpenAlex JSONL record, mint deterministic IRIs, validate it against `:WorkShape` + `ont_graph`, and emit both RDF triples and Neo4j `UNWIND` rows only if `conforms == True`.
>
> **Concrete Input:**
> ```json
> {"id": "W9042", "type": "JournalArticle", "doi": " https://doi.org/10.1000/xyz ", "title": "Graph ETL", "year": 2025, "authors": ["A5001", "A5002"]}
> ```
>
> **Expected Output:**
> - Normalized DOI: `"10.1000/xyz"`
> - Deterministic IRIs: `oa:W9042`, `oa:authorship_W9042_A5001`, `oa:authorship_W9042_A5002`
> - Validation status: `conforms=True` -> 1 Neo4j work row + 2 authorship rows queued; `dead_letter.ttl` remains untouched.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> def transform_and_gate(rec: dict, shapes_g, ont_g):
>     doi = (rec.get("doi") or "").strip().removeprefix("https://doi.org/")
>     work_iri = OA[rec["id"]]
>     g = Graph()
>     g.add((work_iri, RDF.type, ONTO[rec["type"]]))
>     g.add((work_iri, ONTO.title, Literal(rec["title"].strip(), datatype=XSD.string)))
>     g.add((work_iri, ONTO.doi, Literal(doi, datatype=XSD.string)))
>     for idx, aid in enumerate(rec["authors"], start=1):
>         auth_iri = OA[f"authorship_{rec['id']}_{aid}"]
>         g.add((auth_iri, RDF.type, ONTO.Authorship))
>         g.add((auth_iri, ONTO.forWork, work_iri))
>         g.add((auth_iri, ONTO.forAuthor, OA[aid]))
>         g.add((auth_iri, ONTO.authorPosition, Literal(idx, datatype=XSD.integer)))
>
>     conforms, _, report = validate(g, shacl_graph=shapes_g, ont_graph=ont_g, inference="rdfs")
>     if not conforms:
>         return None, None, report
>     neo4j_row = {"id": rec["id"], "doi": doi, "title": rec["title"].strip(), "authors": rec["authors"]}
>     return g, neo4j_row, None
> ```
> **Why it works:** Stripping the `https://doi.org/` prefix and whitespace *before* RDF emission prevents regex/datatype rejections. Deterministic IRIs (`oa:W9042`, `oa:authorship_W9042_A5001`) ensure Airflow retries overwrite/merge the exact same nodes rather than duplicating them, and gating `neo4j_row` behind `conforms` keeps Fuseki and Neo4j synchronized.
>
> </details>

### Lab 2: Per-Record Dead-Letter Quarantine
> [!exercise]
> **Goal:** Process a 3-record micro-batch containing 1 poison-pill record (`year: "unknown"`, missing `title`) so the 2 valid records load and the poison pill is isolated with its SHACL violation message.
>
> **Concrete Input:**
> ```python
> batch = [
>     {"id": "W1", "type": "JournalArticle", "title": "Valid One", "year": 2024},
>     {"id": "W2", "type": "JournalArticle", "title": "", "year": "unknown"},
>     {"id": "W3", "type": "JournalArticle", "title": "Valid Two", "year": 2025},
> ]
> ```
>
> **Expected Output:**
> - `valid_count = 2` (`W1`, `W3` merged into Fuseki + Neo4j)
> - `quarantined_count = 1` (`W2` written to `dead_letter.ttl` with `sh:resultMessage` annotation)
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> valid_g, dlq_g = Graph(), Graph()
> for rec in batch:
>     rec_g, row, report = transform_and_gate(rec, shapes_g, ont_g)
>     if rec_g is not None:
>         valid_g += rec_g
>     else:
>         dlq_g.add((OA[rec["id"]], ONTO.shaclReport, Literal(report)))
> ```
> **Why it works:** Isolating validation at the record (or small chunk) boundary converts an all-or-nothing crash into partial progress with observable quarantine metrics.
>
> </details>

### Spot the Bug: Silent Subclass Bypass & Non-Idempotent Retries
> [!exercise]
> **Find the 2 bugs** in this ETL snippet before it runs in production:
> ```python
> import uuid
> def load_record(rec, shapes_g):
>     g = Graph()
>     w = OA[str(uuid.uuid4())]
>     g.add((w, RDF.type, ONTO.JournalArticle))
>     g.add((w, ONTO.publicationYear, Literal("not-a-year")))
>     conforms, _, _ = validate(g, shacl_graph=shapes_g)  # shapes_g targets :Work
>     return conforms, g
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (`uuid.uuid4()`):** Every retry generates a brand-new IRI, duplicating `:JournalArticle` nodes and breaking idempotency. **Fix:** Derive the IRI from a stable source key (`OA[rec["id"]]`).
> 2. **Bug 2 (missing `ont_graph` & `inference="rdfs"`):** `shapes_g` targets `:Work`, but the record is typed `:JournalArticle`. Without `ont_graph=ont_g` and `inference="rdfs"`, `pyshacl` does not know `:JournalArticle rdfs:subClassOf :Work` and returns `conforms=True` on invalid `"not-a-year"` data! **Fix:** Pass `ont_graph=ont_g, inference="rdfs"`.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale (500,000 papers/night, ~4M triples):
- **Whole-graph `pyshacl` OOM & timeout:** Running RDFS inference + SHACL over 4M triples in a single `rdflib.Graph` consumes ~12–16 GB RAM and takes 25+ minutes; one poison pill fails all 500k records.
- **Unindexed Neo4j `MERGE` cliff:** Without a `UNIQUE` constraint on `:Work(id)`, `UNWIND` + `MERGE` degrades from $O(1)$ index lookup to an $O(N)$ label scan per row—turning a 500k-row load from ~15 seconds into >3 hours.
- **Chunked trace (500 records/chunk):** ~1,000 chunks × ~45 MB peak Python RSS, ~180 ms/chunk = ~3 minutes total (parallelizable across workers), with `UNWIND $rows` in batches of 2,000 rows keeping Neo4j transaction memory <256 MB.

```mermaid
flowchart LR
    C["500-Rec Chunk"] --> V["pyshacl + ont_graph<br/>(~180 ms, ~45 MB RSS)"]
    V -->|"Valid"| F["Fuseki Named Graph<br/>(HTTP POST TriG)"]
    V -->|"Valid"| N["Neo4j UNWIND 2k<br/>(UNIQUE Index Merge)"]
    V -->|"Invalid"| Q["dead_letter.ttl<br/>+ Alert Metric"]
```

### When to Use vs. When NOT to Use This Pattern
| Scenario | Use Dual-Store Gated ETL? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Multi-source KG needing both SPARQL/SHACL and fast Cypher traversals** | **Yes** | Single validation gate keeps Fuseki and Neo4j synchronized without drift. |
| **Nightly API syncs with transient network retries** | **Yes** | Deterministic IRIs + `UNIQUE`-backed `MERGE` make retries 100% safe. |
| **Single-store prototype with <5,000 static rows** | **No** | Maintaining dual Fuseki + Neo4j loaders adds operational overhead for zero benefit. |
| **Streaming sub-10ms event ingestion** | **No (anti-pattern)** | Per-record `pyshacl` + RDFS inference (~1–5 ms/record) is built for micro-batches, not ultra-low-latency OLTP hot paths. |

### Explain Out Loud in 60s (Active Recall)
1. **Why do deterministic IRIs and `UNIQUE` constraints both matter in a dual-store pipeline?**
   <details><summary>Model Answer</summary>Deterministic IRIs prevent duplicate RDF resources in Fuseki on retries, while `UNIQUE` constraints prevent duplicate Neo4j nodes during concurrent or retried `UNWIND` + `MERGE` batches.</details>
2. **What happens if you omit `ont_graph` when calling `pyshacl.validate()`?**
   <details><summary>Model Answer</summary>Subclass axioms like `:JournalArticle rdfs:subClassOf :Work` are invisible to SHACL, so subclass instances silently bypass `:WorkShape` constraints.</details>
3. **Why quarantine per record or small chunk instead of validating the whole nightly graph at once?**
   <details><summary>Model Answer</summary>Whole-graph validation lets a single poison-pill record fail 50,000 valid records and spikes RAM; chunked/record-level validation isolates bad records to `dead_letter.ttl` while clean data loads.</details>

---

## Quiz

1. Why does a production KG ETL pipeline avoid `uuid4()` and `BNode()` when minting IRIs for works and `:Authorship` nodes?
   - A) `uuid4()` and blank nodes break idempotency on retries and incremental updates
   - B) `rdflib` does not support `uuid4()` strings
   - C) Neo4j rejects deterministic IDs
2. What happens if you call `pyshacl.validate()` on `:JournalArticle` records without passing `ont_graph` and `inference="rdfs"`?
   - A) `:JournalArticle` instances silently bypass `:WorkShape` constraints
   - B) `pyshacl` automatically downloads the ontology from the web
   - C) All triples are routed to `dead_letter.ttl`
3. Why should `neo4j_rows` be generated *after* `pyshacl` validation passes in the same pipeline gate?
   - A) To guarantee Fuseki and Neo4j stay consistent and neither store receives quarantined poison-pill records
   - B) Because Neo4j cannot run `MERGE` without Turtle files
   - C) To double the number of `Authorship` nodes

<details>
<summary>Show Answer Key</summary>

1. **A** — Deterministic IRIs ensure retries and incremental updates target the exact same node.
2. **A** — Without `ont_graph` and RDFS inference, subclass relationships (`:JournalArticle rdfs:subClassOf :Work`) are invisible to SHACL.
3. **A** — A single validation gate keeps both stores synchronized and free of poison-pill records.

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-etl-pipelines/)

---

## Interview questions

> [!interview]
> How do you make a Knowledge Graph ETL pipeline 100% idempotent across Airflow retries and incremental nightly runs?

<details><summary>What a strong answer covers</summary>

- Deterministic IRI minting from stable source keys (e.g., `oa:W1001`, `oa:authorship_W1001_A5001`) instead of `uuid4()` or anonymous blank nodes (`BNode()`).
- Named Graph replacement or `DELETE/INSERT` patterns in Fuseki rather than blind `INSERT DATA`.
- `UNWIND` + `MERGE` in Neo4j backed by `UNIQUE` constraints on every merge key so concurrent or retried batches never create duplicate nodes.

</details>

> [!interview]
> A single malformed record in a 50,000-paper nightly batch crashes your `pyshacl` validation job. How do you redesign the validation stage?

<details><summary>What a strong answer covers</summary>

- Switch from whole-graph validation to per-record or small-chunk (e.g., 500-record) validation so one poison pill does not block 49,999 valid records.
- Route failing record graphs into a dead-letter quarantine (`dead_letter.ttl` or a quarantine Named Graph) with structured SHACL validation reports for alerting.
- Keep `ont_graph` + `inference="rdfs"` enabled on each slice so subclass shapes (`:JournalArticle` → `:Work`) still fire accurately without exhausting RAM.

</details>

> [!interview]
> Your team maintains both an Apache Jena Fuseki RDF store and a Neo4j property graph. How do you prevent data drift between them?

<details><summary>What a strong answer covers</summary>

- Normalize and transform records once, then pass them through a single `pyshacl` validation gate.
- Emit both `valid_graph` (RDF) and `neo4j_rows` (for `UNWIND` + `MERGE`) only when `conforms == True`.
- Track batch provenance (`prov:wasGeneratedBy`, batch timestamp, record counts) so reconciliation checks can compare entity counts across both stores.

</details>

---

> [!cheatsheet] End-to-End KG ETL Pipelines — Master Cheat Sheet
> ### 1. Pipeline Stages
> - **Extract & Normalize:** Clean DOIs, strip whitespace, handle `None` before RDF emission.
> - **Transform:** Mint deterministic IRIs (`oa:W1001`, `oa:authorship_W1001_A5001`)—never `uuid4()` or `BNode()`.
> - **Validate:** Run `pyshacl.validate(rec_g, shacl_graph=shapes_graph, ont_graph=ont_graph, inference="rdfs")` per record/chunk.
> - **Load / Quarantine:** Route `conforms == True` to Fuseki + Neo4j `UNWIND`/`MERGE`; route `conforms == False` to `dead_letter.ttl`.
>
> ### 2. Production Readiness Checklist
> - [ ] Every entity and N-ary reification node uses a deterministic IRI from a stable source key
> - [ ] Every Neo4j `MERGE` key is backed by a `UNIQUE` constraint
> - [ ] `pyshacl` runs per record/chunk with `ont_graph` and routes failures to `dead_letter.ttl`
> - [ ] Both Fuseki and Neo4j loads are fed from the same validated gate

---

## Summary
- A production KG ETL pipeline follows **Extract -> Normalize -> Transform (deterministic IRIs) -> Validate (`pyshacl` + `ont_graph`) -> Load / Quarantine**.
- Record/batch-level quarantine prevents a single malformed record from halting the entire pipeline.

## Glossary
- **Dead-Letter Quarantine:** Routing invalid RDF records to a separate file or graph (`dead_letter.ttl`) so clean records can load without blocking the pipeline.
- **Deterministic IRI:** An IRI derived reproducibly from a stable source identifier (e.g., `oa:W1001`) to guarantee idempotent reloads.

## Next Lesson
In [Lesson 8.2: Entity Resolution, Record Linkage & Canonicalization](../02-entity-resolution-and-deduplication/README.md), we tackle the #1 data-merging challenge: discovering when two records from different sources actually refer to the *same* researcher or institution!

## Further Reading
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [Neo4j Cypher Manual (`MERGE`)](https://neo4j.com/docs/cypher-manual/current/clauses/merge/)
