# 4.2 · Named Graphs and RDF Datasets (TriG & N-Quads)

<!-- hero: hld -->
**Track 04: RDF and Linked Data · Lesson 2 of 7** · Prerequisites: [Lesson 4.1: RDF Fundamentals](../01-rdf-fundamentals-triples-iris-literals-blanks/README.md) · Estimated Reading Time: 20 minutes · Target Audience: Backend and knowledge engineers managing provenance, TBox/ABox separation, and atomic rollbacks in RDF stores.

> [!sixty]
> 1. **Named Graphs turn triples into `(S, P, O, G)` quads.** An **RDF Dataset** holds one unnamed **Default Graph** plus zero or more **Named Graphs** identified by Graph IRIs.
> 2. **Partition by source, batch, or tenant for atomic rollbacks.** Dropping an experimental NLP graph (`DROP GRAPH <.../nlp-v1>` or `ds.remove_graph(...)`) leaves curated data untouched.
> 3. **Separate `TBox` (ontology) from `ABox` (instance data).** Keeping `graph/ontology` distinct from `graph/openalex` lets you upgrade schema definitions without reloading millions of facts.
> 4. **Serialize Datasets with TriG (`.trig`) or N-Quads (`.nq`), never Turtle.** Turtle and N-Triples only encode a single graph and silently drop or reject Named Graph IRIs.
> 5. **Watch Default Graph behavior in SPARQL stores.** If data lives in Named Graphs, plain `WHERE { ?s ?p ?o }` returns 0 rows unless wrapped in `GRAPH ?g { ... }` or `unionDefaultGraph` is enabled.

Imagine your Knowledge Graph ingests facts from three sources: curated OpenAlex metadata (`CC0`), an automated NLP extractor (which sometimes hallucinates entity links), and a temporary QA test batch. If you dump all triples into one flat bucket, how do you **delete or re-run just the NLP extractor's triples** without touching the curated OpenAlex facts?

**Named Graphs** add a fourth element—a **Graph IRI**—turning `(S, P, O)` triples into `(S, P, O, G)` **quads**. An **RDF Dataset** is simply a collection containing one unnamed **Default Graph** plus zero or more **Named Graphs**.

---

## Roadmap

Partitioning an RDF Dataset into Named Graphs gives you atomic rollbacks, clean TBox/ABox isolation, and low-overhead provenance.

After this lesson you will be able to:
- Partition triples into named graphs for provenance, versioning, and multi-tenancy.
- Distinguish an **RDF Graph** from an **RDF Dataset** and choose between **TriG** and **N-Quads**.
- Execute safe graph-level reloads and provenance queries using `rdflib 7.6.0`.

> [!key]
> Use **Named Graphs** `(S, P, O, G)` to isolate TBox schemas, curated sources, and experimental extractors—serialize them as **TriG** or **N-Quads**, and query them with `GRAPH ?g { ... }`.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Flat-Graph NLP Rollback Incident

An enterprise research analytics team ingested 40 million OpenAlex triples into a single flat RDF graph, then ran an experimental LLM entity-extraction job that wrote 6 million `onto:hasTopic` triples into the **same** default graph. When QA discovered that the LLM had misclassified 18% of biomedical papers as astrophysics, engineers tried to run a `DELETE WHERE { ?s onto:hasTopic ?o }` query. Unfortunately, `onto:hasTopic` was also used by the curated OpenAlex pipeline! There was no way to distinguish curated topics from LLM-extracted topics without restoring a 3-day-old backup and losing 72 hours of production edits.

### Side-by-Side Comparison

| Dimension | Flat RDF Graph `(S, P, O)` | RDF Dataset with Named Graphs `(S, P, O, G)` |
| :--- | :--- | :--- |
| **Rollback / Reload** | Requires surgical `DELETE WHERE` or full DB restore | Atomic `DROP GRAPH <g>` + reload in seconds |
| **TBox / ABox Isolation** | Ontology classes mixed with millions of data rows | Separate `graph/ontology` and `graph/openalex` |
| **Multi-Tenancy & ACLs** | Must tag every node or reify every triple | Enforce permissions at the **Graph IRI** boundary |
| **Provenance Overhead** | 4+ triples per statement (legacy reification) | 1 triple per dataset (`<g> dcterms:license <cc0>`) |
| **Serialization Format** | Turtle (`.ttl`), N-Triples (`.nt`) | **TriG** (`.trig`), **N-Quads** (`.nq`) |

---

## Real-World Analogy & First-Principles Mental Model

Think of an **RDF Dataset** as a **multi-tab spreadsheet workbook** (or a **Git repository with branches**):

- Each **Named Graph** is a **labeled tab** (`graph/ontology`, `graph/openalex`, `graph/nlp-v1`). You can clear, replace, or audit a single tab without disturbing the others.
- The **Default Graph** is the **workbook cover sheet**—used for dataset-level metadata (licenses, ingestion timestamps, pipeline versions) or as a read-only union view across tabs.
- From first principles, a quad `(S, P, O, G)` simply scopes the truth claim `(S, P, O)` to a **context container `G`**. Two different Named Graphs can even hold conflicting values (e.g., `nlp-v1` vs. `nlp-v2` confidence scores) simultaneously without colliding, because set membership is scoped to `(S, P, O, G)`.

> [!model]
> Think of an **RDF Dataset** as a **multi-tab spreadsheet** (or a **Git repo with branches**): each Named Graph is a labeled tab (`graph/ontology`, `graph/openalex`, `graph/nlp-v1`) you can replace independently, while the Default Graph acts as the cover sheet holding dataset-level metadata.

> [!pitfall]
> **Minting millions of 1-triple Named Graphs or querying without `GRAPH ?g`.** Creating one Named Graph per triple bloats the triple store's graph index; group by batch, source, or tenant instead. And when querying Named Graphs in Fuseki/Oxigraph, wrap patterns in `GRAPH ?g { ... }` unless `unionDefaultGraph` is enabled.

---

## Core Concepts

### 1. RDF Graph vs. RDF Dataset
- **RDF Graph:** A single set of `(S, P, O)` triples (serialized as Turtle or N-Triples).
- **RDF Dataset:** One **Default Graph** + zero or more **(Graph IRI, RDF Graph)** pairs (serialized as **TriG** or **N-Quads**).

### 2. Why Named Graphs Matter in Production
1. **Atomic Batch Reloads:** Drop and replace `<https://kg.example.org/openalex/graph/nlp-v1>` cleanly in one SPARQL `DROP GRAPH` command or `ds.remove_graph(...)`.
2. **TBox / ABox Separation:** Keep `graph/ontology` (schema) separate from `graph/openalex` (instance data) so ontology upgrades never require re-ingesting ABox data.
3. **Graph-Level Provenance & Access Control:** Attach license, timestamp, or tenant permissions directly to the Graph IRI in the Default Graph.

---

## Visual Diagram: RDF Dataset Partitioning

```mermaid
flowchart LR
  DS["RDF Dataset"] --> DG["Default Graph<br/>(Merged View / Metadata)"]
  DS --> G1["Named Graph: graph/ontology<br/>(TBox Classes & Properties)"]
  DS --> G2["Named Graph: graph/openalex<br/>(Curated CC0 Facts)"]
  DS --> G3["Named Graph: graph/nlp-v1<br/>(Extracted Concepts)"]
```

*Caption: An RDF Dataset groups triples into isolated Named Graphs alongside an optional Default Graph.*

---

## Step-by-Step Runnable Walkthrough: Manage Named Graphs in Python (`rdflib 7.6.0`)

Create `src/m4_named_graphs.py`. This script builds a multi-graph OpenAlex dataset with TBox, curated ABox, and an experimental NLP graph, records graph-level provenance in the Default Graph, and demonstrates an atomic rollback of the NLP graph:

```python
from rdflib import Dataset, Literal, Namespace, URIRef
from rdflib.namespace import DCTERMS, RDF, RDFS, XSD

OA = Namespace("https://kg.example.org/openalex/")
ONTO = Namespace("https://kg.example.org/openalex/ontology#")

GRAPH_ONTO = OA["graph/ontology"]
GRAPH_DATA = OA["graph/openalex"]
GRAPH_NLP = OA["graph/nlp-v1"]


def main() -> None:
    ds = Dataset()
    ds.bind("oa", OA)
    ds.bind("onto", ONTO)
    ds.bind("dcterms", DCTERMS)

    # Step 1: Populate TBox (Ontology) Named Graph
    g_onto = ds.graph(GRAPH_ONTO)
    g_onto.add((ONTO.Work, RDF.type, RDFS.Class))
    g_onto.add((ONTO.hasTopic, RDF.type, RDF.Property))

    # Step 2: Populate Curated OpenAlex ABox Named Graph
    g_data = ds.graph(GRAPH_DATA)
    g_data.add((OA["W1"], RDF.type, ONTO.Work))
    g_data.add((OA["W1"], ONTO.title, Literal("Named Graphs in Practice", lang="en")))
    g_data.add((OA["W1"], ONTO.hasTopic, OA["T_KG"]))

    # Step 3: Populate Experimental NLP Named Graph
    g_nlp = ds.graph(GRAPH_NLP)
    g_nlp.add((OA["W1"], ONTO.hasTopic, OA["T_Astrophysics"]))  # Bad extraction!

    # Step 4: Record Graph-Level Provenance in the Default Graph
    ds.default_context.add((
        GRAPH_DATA,
        DCTERMS.license,
        URIRef("https://creativecommons.org/publicdomain/zero/1.0/"),
    ))
    ds.default_context.add((
        GRAPH_NLP,
        DCTERMS.created,
        Literal("2026-11-30", datatype=XSD.date),
    ))

    print(f"Total quads before rollback: {len(ds)}")
    print("\n--- TriG Serialization ---")
    print(ds.serialize(format="trig"))

    # Step 5: Atomic Rollback of bad NLP batch without touching curated data
    ds.remove_graph(GRAPH_NLP)
    print(f"Total quads after dropping nlp-v1: {len(ds)}")
    print(f"Curated W1 topics remaining: {list(ds.graph(GRAPH_DATA).objects(OA['W1'], ONTO.hasTopic))}")


if __name__ == "__main__":
    main()
```

**Expected Output (abbreviated):**
```text
Total quads before rollback: 8
--- TriG Serialization ---
@prefix dcterms: <http://purl.org/dc/terms/> .
@prefix oa: <https://kg.example.org/openalex/> .
@prefix onto: <https://kg.example.org/openalex/ontology#> .

oa:graph/openalex dcterms:license <https://creativecommons.org/publicdomain/zero/1.0/> .
oa:graph/nlp-v1 dcterms:created "2026-11-30"^^xsd:date .

oa:graph/openalex {
    oa:W1 a onto:Work ;
        onto:hasTopic oa:T_KG ;
        onto:title "Named Graphs in Practice"@en .
}
...
Total quads after dropping nlp-v1: 7
Curated W1 topics remaining: [rdflib.term.URIRef('https://kg.example.org/openalex/T_KG')]
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Serializing a `Dataset` as `"turtle"`** | `rdflib` silently drops Named Graphs or raises a serialization error | Use `format="trig"` for human-readable datasets or `format="nquads"` for streaming |
| **Mixing TBox and ABox in one graph** | Upgrading ontology properties requires re-loading millions of entity triples | Isolate schema in `graph/ontology` and instance facts in `graph/openalex` |
| **Minting millions of 1-triple Named Graphs** | Triple store graph-index explodes; `GRAPH ?g` queries slow down drastically | Group by **batch, source, or tenant** (thousands of triples per graph, not 1) |
| **Querying `SELECT * WHERE { ?s ?p ?o }` without `GRAPH ?g`** | Returns empty results in Fuseki/Oxigraph when data lives in Named Graphs | Wrap patterns in `GRAPH ?g { ... }` or configure `unionDefaultGraph` on the store |

---

## Graded Practice Exercises

### 1. Easy: Drop One Named Graph
Using `ds.remove_graph(GRAPH_DATA)` in Python, prove that `GRAPH_ONTO` remains intact while `GRAPH_DATA` is cleared.

<details>
<summary>Show Solution</summary>

```python
ds.remove_graph(GRAPH_DATA)
print("Remaining in ontology graph:", len(ds.graph(GRAPH_ONTO)))
print("Remaining in data graph:", len(ds.graph(GRAPH_DATA)))  # 0
```

</details>

### 2. Medium: Serialize as N-Quads & Inspect the 4th Element
Change `format="trig"` to `format="nquads"` in `src/m4_named_graphs.py` and verify how Default Graph triples differ from Named Graph quads.

<details>
<summary>Show Solution</summary>

In N-Quads, every Named Graph line has 4 IRIs/terms: `<S> <P> <O> <G> .`—ideal for line-by-line bulk streaming (`split()`). Default Graph triples have only 3 terms `<S> <P> <O> .` (no 4th Graph IRI).

</details>

### 3. Hard: SPARQL `GRAPH` Provenance Audit
Write a SPARQL query against `ds.query(...)` that returns every work title alongside its `dcterms:license` by joining the Default Graph metadata with `GRAPH ?g { ... }`.

<details>
<summary>Show Solution</summary>

```sparql
PREFIX onto: <https://kg.example.org/openalex/ontology#>
PREFIX dcterms: <http://purl.org/dc/terms/>

SELECT ?title ?g ?license
WHERE {
  ?g dcterms:license ?license .
  GRAPH ?g {
    ?w a onto:Work ;
       onto:title ?title .
  }
}
```

</details>

### 4. Architecture (2-Minute Interview Answer): Named Graphs vs. Reification for Provenance
*"In an enterprise Knowledge Graph ingesting data from 12 upstream APIs and 3 LLM extractors, how do you decide between Named Graphs and statement-level reification (RDF 1.2)?"*

<details>
<summary>Show Solution</summary>

- **Use Named Graphs** for **coarse-grained, batch/source-level** partitioning: multi-tenancy, access control, license tracking, TBox/ABox separation, and atomic `DROP GRAPH` rollbacks. You pay zero extra triple overhead per edge.
- **Use RDF 1.2 / Reification** for **fine-grained, edge-level** metadata that varies per statement *within* the same source—such as per-edge LLM confidence scores (`0.92` vs `0.41`), extraction timestamps, or validity intervals (`startDate`/`endDate`).
- **In production, combine both:** Put each extractor's output in its own Named Graph (`graph/llm-v2`) for atomic rollback, and attach per-edge confidence scores inside that graph.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Query Across Default Graph Provenance & Named Graph Facts**
>
> **Input (`Dataset` in TriG):**
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix onto: <https://kg.example.org/openalex/ontology#> .
> @prefix dcterms: <http://purl.org/dc/terms/> .
>
> oa:graph/openalex dcterms:license <https://creativecommons.org/publicdomain/zero/1.0/> .
> oa:graph/nlp-v1   dcterms:license <https://example.org/internal-experimental> .
>
> oa:graph/openalex {
>   oa:W1 onto:hasTopic oa:T_KG .
> }
> oa:graph/nlp-v1 {
>   oa:W1 onto:hasTopic oa:T_Astrophysics .
> }
> ```
>
> **Task:** Parse the TriG string into an `rdflib.Dataset` and run a SPARQL query that returns `?topic` **only** from Named Graphs licensed under CC0 (`<https://creativecommons.org/publicdomain/zero/1.0/>`).
>
> **Expected Output:**
> ```text
> topic = https://kg.example.org/openalex/T_KG  (T_Astrophysics is excluded!)
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Dataset
>
> ds = Dataset()
> ds.parse(data=TRIG_DATA, format="trig")
> q = """
> PREFIX onto: <https://kg.example.org/openalex/ontology#>
> PREFIX dcterms: <http://purl.org/dc/terms/>
> SELECT ?topic WHERE {
>   ?g dcterms:license <https://creativecommons.org/publicdomain/zero/1.0/> .
>   GRAPH ?g {
>     ?w onto:hasTopic ?topic .
>   }
> }
> """
> print([str(r.topic) for r in ds.query(q)])
> ```
>
> **Why it works:** The Default Graph acts as a catalog mapping each Graph IRI `?g` to its `dcterms:license`. Binding `?g` in the Default Graph and passing `?g` into `GRAPH ?g { ... }` restricts triple matching exclusively to CC0-licensed Named Graphs.
>
> </details>

> [!exercise]
> **Lab 2: Stream Quads as N-Quads & Perform Atomic Graph Rollback**
>
> **Input:** The `Dataset` from Lab 1 (`oa:graph/openalex` + `oa:graph/nlp-v1`).
>
> **Task:** Serialize the dataset to `nquads`, verify each Named Graph line has 4 terms, then atomically drop `oa:graph/nlp-v1` using SPARQL Update (`DROP GRAPH`) or `ds.remove_graph(...)`.
>
> **Expected Output:**
> ```text
> Before: 5 quads (2 default + 2 named) -> After DROP GRAPH: 3 quads remaining
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import URIRef
>
> nq = ds.serialize(format="nquads")
> print("N-Quads lines:", len([ln for ln in nq.splitlines() if ln.strip()]))
> ds.update("DROP GRAPH <https://kg.example.org/openalex/graph/nlp-v1>")
> print("Remaining quads:", len(ds))
> ```
>
> **Why it works:** `DROP GRAPH <...>` removes all quads sharing that 4th Graph IRI component in one operation without scanning or rewriting triples in `oa:graph/openalex` or the Default Graph.
>
> </details>

---

### Spot the Bug Challenge

Why does this `rdflib` export script silently lose all Named Graph provenance, and why does the subsequent SPARQL query return `0` rows?

```python
from rdflib import Dataset, URIRef, Namespace

OA = Namespace("https://kg.example.org/openalex/")
ds = Dataset()
ds.graph(OA["graph/openalex"]).add((OA["W1"], OA["title"], OA["Demo"]))

# Bug 1: Exporting Dataset to Turtle
ttl = ds.serialize(format="turtle")

# Bug 2: Querying Named Graph data without GRAPH ?g in Fuseki/Oxigraph
q = "SELECT ?s ?o WHERE { ?s <https://kg.example.org/openalex/title> ?o }"
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Serializing a `Dataset` as `"turtle"`:** Turtle only supports a single unnamed graph and drops Named Graph IRIs. Always serialize a `Dataset` with `format="trig"` (human-readable) or `format="nquads"` (streaming).
2. **Missing `GRAPH ?g { ... }` in SPARQL:** When data is loaded into Named Graphs and `unionDefaultGraph` is off, `WHERE { ?s ?p ?o }` queries only the empty Default Graph and returns 0 rows. Wrap the pattern in `GRAPH ?g { ... }`.

**Fixed Code:**
```python
trig = ds.serialize(format="trig")
q = "SELECT ?g ?s ?o WHERE { GRAPH ?g { ?s <https://kg.example.org/openalex/title> ?o } }"
```

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (**50M quads** across **10,000+ micro-graphs** vs. **5 coarse Named Graphs**), minting one Named Graph per triple or per document (`oa:graph/work_W1`, `oa:graph/work_W2`, ...) destroys triple-store query performance.

```mermaid
flowchart TD
  BAD["Anti-Pattern: 10M 1-Triple Named Graphs"] -->|"GRAPH ?g { ... }"| IDX["Graph Index Bloat -> Slow GSPO/GPOS Scans"]
  GOOD["Best Practice: 5-20 Source/Batch Named Graphs"] -->|"DROP GRAPH nlp-v1"| FAST["O(1) Graph Lookup + Instant Batch Rollback"]
```

- **1x (5 Named Graphs, 5M quads):** `DROP GRAPH <.../nlp-v1>` completes in <1s; `GRAPH ?g` hits a tiny graph-directory index.
- **10x (10M 1-triple Named Graphs, 10M quads):** Triple store maintains 10M graph entries in its `GSPO`/`GPOS` quad indexes; wildcard `GRAPH ?g` queries degrade by orders of magnitude. Keep Named Graphs coarse-grained (by source, tenant, or batch).

---

### When to Use vs. When NOT to Use

| Scenario | Use Named Graphs `(S, P, O, G)`? | Better Alternative / Anti-Pattern Warning |
| :--- | :--- | :--- |
| **TBox (`ontology`) vs. ABox (`openalex`) isolation** | **Yes** | Don't mix schema & instance triples in one default graph |
| **Atomic rollback of an LLM/NLP extraction batch** | **Yes** (`DROP GRAPH`) | Don't run slow surgical `DELETE WHERE` across mixed sources |
| **Per-edge confidence score (`0.92` vs `0.41`)** | **No** (Use **RDF 1.2** `rdf:reifies`) | Anti-pattern: minting 1 Named Graph per edge bloats quad indexes |
| **Single-graph ontology authored in Git** | **No** (Use **Turtle** `.ttl`) | Don't use TriG/N-Quads when you only have one graph |

---

### Explain Out Loud in 60s (Active Recall)

1. **What is the structural difference between an RDF Graph and an RDF Dataset?**
   <details>
   <summary>Model Answer</summary>
   An RDF Graph is a single set of `(S, P, O)` triples, serialized as Turtle or N-Triples. An RDF Dataset contains one unnamed Default Graph plus zero or more Named Graphs identified by Graph IRIs—turning triples into `(S, P, O, G)` quads serialized as TriG or N-Quads.
   </details>

2. **Why is separating TBox and ABox into distinct Named Graphs a production best practice?**
   <details>
   <summary>Model Answer</summary>
   Keeping ontology definitions (`graph/ontology`) separate from millions of instance facts (`graph/openalex`) lets you upgrade, validate, or reload the schema atomically with `DROP GRAPH` without touching or re-ingesting the ABox data.
   </details>

3. **Why did `SELECT * WHERE { ?s ?p ?o }` return zero rows right after loading a `.trig` file into Fuseki or Oxigraph?**
   <details>
   <summary>Model Answer</summary>
   Because TriG blocks (`GRAPH <iri> { ... }`) place triples into Named Graphs rather than the Default Graph. Unless `unionDefaultGraph` is enabled on the store, plain `WHERE` patterns only inspect the Default Graph—you must wrap the pattern in `GRAPH ?g { ... }`.
   </details>

---

## Interview questions

> [!interview]
> **When should you use Named Graphs vs. RDF 1.2 statement-level metadata for provenance?**  
> Use **Named Graphs** for **coarse-grained, batch/source-level** partitioning (multi-tenancy, TBox/ABox isolation, dataset licenses, and atomic `DROP GRAPH` rollbacks) with zero per-triple bloat. Use **RDF 1.2** for **fine-grained, per-edge** metadata that varies within a single source (like per-edge LLM confidence scores).

> [!interview]
> **Why did a `SELECT * WHERE { ?s ?p ?o }` query return zero rows right after loading a `.trig` file into a triple store?**  
> In TriG, triples inside `GRAPH <iri> { ... }` blocks belong to Named Graphs, not the Default Graph. Unless the store is configured with `unionDefaultGraph`, queries must explicitly target `GRAPH ?g { ?s ?p ?o }` or `FROM NAMED <iri>`.

> [!interview]
> **Why is minting a separate Named Graph for every single triple an anti-pattern?**  
> Triple stores maintain dedicated indexes over Graph IRIs. Creating millions of 1-triple Named Graphs explodes graph-index memory and slows `GRAPH ?g` joins; instead, scope Named Graphs to sources, ingestion batches, or tenants.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question Named Graphs & RDF Datasets Quiz](/practice/quizzes/kg-named-graphs-and-rdf-datasets/).

1. What is an **RDF Dataset**?
   - A) One Default Graph plus zero or more Named Graphs
   - B) A single Turtle file
   - C) A SQL database
   - D) A Neo4j Bolt session
2. Which format extends Turtle with `{ ... }` blocks for Named Graphs?
   - A) TriG
   - B) N-Triples
   - C) CSV
   - D) YAML
3. What is a major operational benefit of Named Graphs?
   - A) You can reload or delete one data source's triples cleanly without touching other sources
   - B) It removes IRIs
   - C) It disables SPARQL
   - D) It converts RDF into PNG

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

> [!cheatsheet] Named Graphs & RDF Datasets — Master Cheat Sheet
> ### 1. Core Concepts
> - **RDF Graph:** Set of `(S, P, O)` triples (Turtle, N-Triples).
> - **RDF Dataset:** 1 Default Graph + 0..N Named Graphs `(S, P, O, G)` (TriG, N-Quads).
> - **Default Graph Use:** Dataset-level provenance (`dcterms:license`, `dcterms:created`).
>
> ### 2. Partitioning Strategy
> - **TBox vs. ABox:** `graph/ontology` separate from `graph/openalex`.
> - **Source / Extractor Isolation:** `graph/nlp-v1` allows instant `DROP GRAPH` / `ds.remove_graph()`.
> - **Granularity:** Thousands of triples per graph (by source/batch/tenant), never 1 triple per graph.
>
> ### 3. Operations Checklist
> - [ ] Serialize `Dataset` objects as `format="trig"` or `format="nquads"` (never `"turtle"`)
> - [ ] Record `dcterms:license` and `dcterms:created` for each Named Graph in the Default Graph
> - [ ] Use `GRAPH ?g { ... }` in SPARQL when querying Named Graphs
> - [ ] Isolate experimental LLM/NLP batches in their own Named Graph for safe rollback

---

## Guided Project Update
- **Added:** `src/m4_named_graphs.py` partitioning `graph/ontology` (TBox), `graph/openalex` (ABox), and `graph/nlp-v1` in TriG with Default Graph provenance and atomic rollback.

---

## Summary
1. **Named Graphs** turn triples into `(S, P, O, G)` **quads** inside an **RDF Dataset**.
2. Use **TriG** (readable) or **N-Quads** (line-by-line streaming) to serialize RDF Datasets.
3. Partitioning by source, tenant, and TBox/ABox makes rollbacks, provenance, and access control clean.

---

## Glossary
- **Named Graph:** An RDF graph identified by a Graph IRI inside an RDF Dataset.
- **RDF Dataset:** A collection of one Default Graph and zero or more Named Graphs.
- **TriG / N-Quads:** Standard W3C formats for serializing multi-graph RDF Datasets.

---

## Next Lesson
In [Lesson 4.3: RDF Serialization Formats: Turtle, N-Triples, and JSON-LD](../03-rdf-serialization-turtle-ntriples-jsonld/README.md), you will compare all major RDF syntaxes and expose Linked Data via **JSON-LD** APIs.

---

## Further Reading
- [RDF 1.1 TriG Specification](https://www.w3.org/TR/trig/) — W3C Recommendation
- [RDF 1.1 N-Quads Specification](https://www.w3.org/TR/n-quads/) — W3C Recommendation
