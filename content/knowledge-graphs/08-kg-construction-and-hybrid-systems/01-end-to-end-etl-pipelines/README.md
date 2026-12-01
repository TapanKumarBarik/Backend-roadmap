# Lesson 8.1: End-to-End KG ETL Pipelines (Structured APIs & Unstructured Text)

> **Time:** ~50 minutes | **Level:** Intermediate–Advanced | **Prerequisites:** Modules 3, 5, 6, 7

### Why Naive KG Scripts Fail in Production (The Old Way vs. The New Way)
When teams build their first Knowledge Graph loader, they usually write a quick script that loops over JSON, generates `uuid4()` URIs, and pushes triples straight into Fuseki or Neo4j. In production, that naive approach fails in **three predictable ways**:

| Failure Mode (Old Naive Script) | Production Consequence | Engineered Solution (New Pipeline) |
| :--- | :--- | :--- |
| **Random `uuid4()` IRIs** | Job crashes at record 4,000 -> retry creates **4,000 duplicate papers** | **Deterministic IRIs** (`oa:W2741809807`) + `MERGE` on unique keys |
| **All-or-nothing validation** | One paper with a malformed DOI crashes the entire 50k-paper nightly run | **Per-record/batch `pyshacl` gate** routing bad records to `dead_letter.ttl` |
| **No TBox inference at validation** | `:WorkShape` silently skips `:JournalArticle` records | Pass **`ont_graph`** + **`inference="rdfs"`** to `pyshacl.validate()` |

In this lesson, you will build an **automated, idempotent ETL (Extract, Transform, Load) pipeline** that extracts `data/openalex_slice.jsonl`, transforms records into deterministic RDF triples, validates every record against `shapes/openalex-shapes.ttl` (`pyshacl`), quarantines failures, and loads clean batches into **Fuseki** and/or **Neo4j**.

---

## 1. The Production KG ETL Architecture

```mermaid
flowchart LR
    SRC["1. Extract: OpenAlex JSONL / Text"] --> TR["2. Transform: Python -> RDF (rdflib 7.6.0)"]
    TR --> VAL["3. Validate: pyshacl 0.40.2 + ont_graph"]
    VAL -->|"conforms == True"| LOAD["4. Load: Fuseki Named Graph / Neo4j MERGE"]
    VAL -->|"conforms == False"| DLQ["Quarantine: data/dead_letter.ttl"]
```

> [!TIP]
> **Idempotency Is Non-Negotiable:** An ETL job *will* fail halfway through at 2:00 AM and be retried. Using deterministic IRIs (`oa:W2741809807`) for RDF and `MERGE` on unique constraints for Neo4j guarantees that re-running the pipeline never creates duplicate nodes.

---

## 2. Building the OpenAlex RDF ETL & Validation Gate in Python (`3.12+`)

This script reads `data/openalex_slice.jsonl`, transforms each work into `:JournalArticle` + `:Authorship` triples, validates with `pyshacl`, and separates valid vs. quarantined records:

```python
import json
from pathlib import Path
from rdflib import Graph, Literal, Namespace, RDF, RDFS, XSD
from pyshacl import validate

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

def transform_work(record: dict) -> Graph:
    g = Graph()
    g.bind("onto", ONTO)
    g.bind("oa", OA)

    wid = record["id"].split("/")[-1]
    work_uri = OA[wid]
    g.add((work_uri, RDF.type, ONTO.JournalArticle))

    if title := record.get("title"):
        g.add((work_uri, ONTO.title, Literal(title, datatype=XSD.string)))
    if year := record.get("publication_year"):
        g.add((work_uri, ONTO.publicationYear, Literal(int(year), datatype=XSD.integer)))
    if doi := record.get("doi"):
        clean_doi = doi.replace("https://doi.org/", "")
        g.add((work_uri, ONTO.hasDOI, Literal(clean_doi, datatype=XSD.string)))

    for idx, auth in enumerate(record.get("authorships", []), start=1):
        author = auth.get("author", {})
        aid = (author.get("id") or f"anon_{wid}_{idx}").split("/")[-1]
        author_uri = OA[aid]
        g.add((author_uri, RDF.type, ONTO.Researcher))
        if name := author.get("display_name"):
            g.add((author_uri, RDFS.label, Literal(name, datatype=XSD.string)))

        auth_node = OA[f"authorship_{wid}_{aid}"]
        g.add((auth_node, RDF.type, ONTO.Authorship))
        g.add((auth_node, ONTO.contributor, author_uri))
        g.add((auth_node, ONTO.forWork, work_uri))
        g.add((auth_node, ONTO.authorPosition, Literal(idx, datatype=XSD.integer)))

    return g

def run_etl_batch(records: list[dict], shapes_path: str, ont_path: str) -> tuple[Graph, Graph]:
    valid_graph = Graph()
    quarantine_graph = Graph()
    shapes_g = Graph().parse(shapes_path, format="turtle") if Path(shapes_path).exists() else Graph()
    ont_g = Graph().parse(ont_path, format="turtle") if Path(ont_path).exists() else None

    for rec in records:
        rec_g = transform_work(rec)
        if len(shapes_g) > 0:
            conforms, _, _ = validate(rec_g, shacl_graph=shapes_g, ont_graph=ont_g, inference="rdfs")
        else:
            conforms = True
        target = valid_graph if conforms else quarantine_graph
        for triple in rec_g:
            target.add(triple)

    return valid_graph, quarantine_graph

if __name__ == "__main__":
    sample = [{
        "id": "https://openalex.org/W1001",
        "title": "Knowledge Graphs in Production",
        "publication_year": 2025,
        "doi": "https://doi.org/10.1000/kg-prod-1",
        "authorships": [{"author": {"id": "https://openalex.org/A5001", "display_name": "Ada Lovelace"}}],
    }]
    valid_g, bad_g = run_etl_batch(sample, "shapes/openalex-shapes.ttl", "ontologies/openalex-ontology.ttl")
    print(f"Valid triples: {len(valid_g)} | Quarantined triples: {len(bad_g)}")
```

---

## 3. Common Mistakes & How to Avoid Them

1. **Validating a 100k-record graph in one giant `validate()` call without isolating batches:** One bad record fails the whole load, and `owlrl` inference blows up RAM. Validate per record or small batch (e.g., 500 works) and route failures to `dead_letter.ttl`.
2. **Minting random UUIDs instead of deterministic IRIs:** Random UUIDs break idempotency on re-runs and duplicate every node in your graph. Always derive IRIs from stable source IDs (`oa:W1001`, `oa:authorship_W1001_A5001`).

---

## 4. Exercises

### Exercise 1: Handle Missing Titles Cleanly
In `transform_work()`, if `record.get("title")` is `None`, what happens when `run_etl_batch()` validates against `shapes/openalex-shapes.ttl`?

<details>
<summary>Show Solution</summary>

`pyshacl` sees `:title` has count `0` (violating `sh:minCount 1`), returns `conforms = False`, and routes `rec_g` into `quarantine_graph` instead of `valid_graph`.

</details>

### Exercise 2: Deterministic Authorship IDs
Why did we mint `OA[f"authorship_{wid}_{aid}"]` instead of using an anonymous blank node (`BNode()`)?

<details>
<summary>Show Solution</summary>

Blank nodes cannot be referenced reliably across incremental reloads or SPARQL updates; deterministic IRIs make re-runs 100% idempotent.

</details>

### Exercise 3: Dual-Store Loading
How would you extend `run_etl_batch()` to also push valid works into Neo4j?

<details>
<summary>Show Solution</summary>

Collect the valid `records` list alongside `valid_graph`, then send them in chunks of 500–1,000 via `driver.execute_query()` using `UNWIND $rows AS row MERGE (w:Work {openalex_id: row.id}) ...` (Lesson 3.7).

</details>

---

## Summary
- A production KG ETL pipeline follows **Extract -> Transform (deterministic IRIs) -> Validate (`pyshacl` + `ont_graph`) -> Load / Quarantine**.
- Batch-level validation prevents a single malformed record from poisoning or halting the entire pipeline.

## Glossary
- **Dead-Letter Quarantine:** Routing invalid RDF records to a separate file or graph (`dead_letter.ttl`) so clean records can load without blocking the pipeline.
- **Deterministic IRI:** An IRI derived reproducibly from a stable source identifier (e.g., `oa:W1001`) to guarantee idempotent reloads.

## Next Lesson
In [Lesson 8.2: Entity Resolution, Record Linkage & Canonicalization](../02-entity-resolution-and-deduplication/README.md), we tackle the #1 data-merging challenge: discovering when two records from different sources actually refer to the *same* researcher or institution!

## Further Reading
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [Neo4j Cypher Manual (UNWIND & MERGE)](https://neo4j.com/docs/cypher-manual/current/clauses/merge/)
