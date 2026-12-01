# 8.1 · End-to-End KG ETL Pipelines (Structured APIs & Unstructured Text)

> **Time:** ~55 minutes | **Level:** Intermediate–Advanced | **Prerequisites:** Modules 3, 5, 6, 7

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
flowchart LR
    SRC["1. Extract: OpenAlex JSONL / Text"] --> NORM["2. Normalize: Reconstruct Abstracts & Clean DOIs"]
    NORM --> TR["3. Transform: Deterministic IRIs -> RDF (rdflib 7.6.0)"]
    TR --> VAL["4. Validate: pyshacl 0.40.2 + ont_graph (inference='rdfs')"]
    VAL -->|"conforms == True"| LOAD1["5a. Load Fuseki (Named Graph + PROV-O)"]
    VAL -->|"conforms == True"| LOAD2["5b. Load Neo4j (UNWIND + MERGE)"]
    VAL -->|"conforms == False"| DLQ["Quarantine: data/dead_letter.ttl + Alert"]
```

> [!TIP]
> **Idempotency Is Non-Negotiable:** Derive every IRI deterministically from a stable source key (`oa:W2741809807`, `oa:authorship_W2741809807_A5001`) for RDF, and back every Neo4j `MERGE` key with a `UNIQUE` constraint. Re-running the pipeline 10 times must produce the **exact same graph** as running it once.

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
