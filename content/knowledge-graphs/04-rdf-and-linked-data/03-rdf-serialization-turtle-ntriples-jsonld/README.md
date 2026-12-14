# 4.3 · RDF Serialization Formats: Turtle, N-Triples, and JSON-LD

<!-- hero: hld -->
**Track 04: RDF and Linked Data · Lesson 3 of 7** · Prerequisites: [Lesson 4.1: RDF Fundamentals](../01-rdf-fundamentals-triples-iris-literals-blanks/README.md) · Estimated Reading Time: 18 minutes · Target Audience: Backend and data engineers choosing between Turtle, N-Triples, and JSON-LD for Git, Spark ETL, and REST APIs.

> [!sixty]
> 1. **All RDF formats encode the same `(S, P, O)` triple model.** Converting between Turtle, N-Triples, and JSON-LD in RDFLib is lossless for single-graph triples.
> 2. **Use Turtle (`.ttl`) for humans and Git.** `@prefix` aliases plus `;` (same subject) and `,` (same subject + predicate) shortcuts produce compact, clean diffs.
> 3. **Use N-Triples (`.nt`) for big-data streaming and Spark.** Every line is a self-contained `<S> <P> <O> .` triple with full IRIs, making byte-splitting, `grep`, and `sort -u` safe.
> 4. **Use JSON-LD (`.jsonld`) for REST APIs and web SEO.** Standard JSON clients read it as a normal dict, while `@context`, `@id`, and `@type` preserve full RDF semantics.
> 5. **Always set `"@type": "@id"` for object links in JSON-LD `@context`.** Without it, `"author": "https://..."` parses as a plain string `Literal` instead of a graph `URIRef` edge.

All RDF serialization formats express **the exact same underlying graph of triples**—just like Python `dict`s can be saved as JSON, YAML, or TOML. Choosing the right format matters in engineering: **Turtle** is best for humans and Git; **N-Triples** is best for streaming 100 million lines; and **JSON-LD** lets REST APIs and websites serve valid JSON that is *simultaneously* a valid RDF Knowledge Graph!

---

## Roadmap

Selecting the right RDF syntax avoids Spark parser crashes, broken JSON-LD links, and unreadable Git diffs.

After this lesson you will be able to:
- Author and validate Turtle (`.ttl`), N-Triples (`.nt`), and JSON-LD (`@context`, `@id`, `@type`) documents.
- Choose the optimal RDF serialization format for REST APIs, Git version control, and distributed ETL pipelines.
- Verify lossless round-trip conversions in Python (`rdflib 7.6.0`).

> [!key]
> Author ontologies in **Turtle** (`.ttl`), stream massive ETL jobs in **N-Triples** (`.nt`), serve web/AI APIs in **JSON-LD** (`.jsonld`) with explicit `"@type": "@id"` mappings, and verify lossless round-trips in RDFLib.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: Splitting a 40 GB Turtle File in Spark

A data engineering team exported 250 million OpenAlex triples as a single 40 GB **Turtle** (`.ttl`) file and fed it into an Apache Spark job that split the file into 10,000 byte-range chunks for parallel ingestion. Half the workers crashed with syntax errors! Why? Turtle relies on `@prefix` headers at the top of the file and multi-line `;` / `,` shorthand blocks. Slicing a Turtle file mid-block orphans predicates from their subjects and strips `@prefix` declarations. Switching the export to **N-Triples** (`.nt`)—where every line is a self-contained `<S> <P> <O> .` triple with full IRIs—enabled lock-free parallel splitting and cut ingestion time from 6 hours to 11 minutes.

### Formats Compared

| Format | Extension | Readability | Streaming / `split()` Safe? | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Turtle** | `.ttl` | High (`;`, `,`, `@prefix`) | No (context-dependent) | Ontologies, Git diffs, human authoring |
| **N-Triples** | `.nt` | Low (full IRIs per line) | **Yes** (1 triple/line) | Big-data Spark/ETL bulk loads & `grep`/`sort -u` |
| **JSON-LD** | `.jsonld` | High (standard JSON + `@context`) | No | REST APIs, web SEO (`schema.org`), JS/Python apps |
| **RDF/XML** | `.rdf` | Low (verbose XML) | No | Legacy tooling only |

---

## Real-World Analogy & First-Principles Mental Model

Think of the **RDF Triple Model** as **Unicode text** in memory, and serialization formats as **file encodings / container formats** (`.txt`, `.json`, `.csv`):

- **Turtle** is like **cleanly formatted YAML/Python**: compact, human-readable, uses `@prefix` aliases and `;` / `,` shortcuts, and produces clean Git diffs.
- **N-Triples** is like **NDJSON (Newline-Delimited JSON)**: zero syntactic sugar, zero state across lines, 100% streamable with `split("\n")`, `grep`, or `sort -u` to deduplicate triples.
- **JSON-LD** is **bilingual JSON**: to a frontend React app or REST client, it looks like normal JSON (`{"name": "GraphRAG Survey"}`); to an RDF parser, the `@context` header translates every JSON key into a global IRI (`schema:name`).

> [!model]
> Think of the **RDF triple set** as **raw Unicode text** in memory, while **Turtle** is clean YAML for humans, **N-Triples** is NDJSON (one self-contained record per line) for distributed streaming, and **JSON-LD** is bilingual JSON for web APIs.

> [!pitfall]
> **Omitting `"@type": "@id"` in a JSON-LD `@context` or byte-splitting Turtle files.** Missing `"@type": "@id"` turns IRI references like `oa:A1` into plain `xsd:string` literals that break graph joins, while byte-splitting `.ttl` files strips `@prefix` headers and breaks `;`/`,` blocks.

---

## Visual Diagram: One Graph, Multiple Serializations

```mermaid
flowchart TD
  MEM["RDFLib Graph<br/>{(S, P, O)} Set"]
  MEM <-->|"Human & Git"| TTL["Turtle (.ttl)"]
  MEM <-->|"Line Streaming"| NT["N-Triples (.nt)"]
  MEM <-->|"Web & JSON APIs"| JLD["JSON-LD (.jsonld)<br/>@context, @id, @type"]
```

*Caption: Every RDF serialization encodes the exact same underlying set of triples, allowing lossless round-trips via RDFLib.*

---

## Step-by-Step Runnable Walkthrough: Convert Between Turtle, N-Triples & JSON-LD in Python

Create `src/m4_formats.py`. Notice how we define `"author": {"@id": "schema:author", "@type": "@id"}` in the JSON-LD `@context` so `oa:A1` is preserved as an IRI link rather than a plain string literal:

```python
import json
from rdflib import Graph

TURTLE_SAMPLE = """
@prefix oa: <https://kg.example.org/openalex/> .
@prefix schema: <https://schema.org/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

oa:W1 a schema:ScholarlyArticle ;
    schema:name "GraphRAG Survey"@en ;
    schema:datePublished "2025"^^xsd:integer ;
    schema:keywords "AI", "Knowledge Graphs" ;
    schema:author oa:A1 .

oa:A1 a schema:Person ;
    schema:name "Ada Lovelace"@en .
"""

CONTEXT = {
    "oa": "https://kg.example.org/openalex/",
    "schema": "https://schema.org/",
    "name": "schema:name",
    "datePublished": "schema:datePublished",
    "keywords": "schema:keywords",
    "author": {"@id": "schema:author", "@type": "@id"},
}


def main() -> None:
    # Step 1: Parse Turtle into an in-memory RDF Graph
    g = Graph().parse(data=TURTLE_SAMPLE, format="turtle")
    print(f"Parsed {len(g)} triples from Turtle.\n")

    # Step 2: Serialize to N-Triples (1 self-contained triple per line)
    nt_str = g.serialize(format="nt")
    print("--- N-Triples (Streaming-Safe) ---")
    print(nt_str.strip(), "\n")

    # Step 3: Serialize to JSON-LD for REST APIs
    jsonld_str = g.serialize(format="json-ld", context=CONTEXT, indent=2)
    print("--- JSON-LD (API-Ready) ---")
    print(jsonld_str, "\n")

    # Step 4: Verify lossless round-trip back to RDFLib
    g_back = Graph().parse(data=jsonld_str, format="json-ld")
    assert len(g_back) == len(g), f"Mismatch: {len(g_back)} != {len(g)}"
    print(f"Round-trip verified: {len(g_back)} triples preserved losslessly.")


if __name__ == "__main__":
    main()
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Omitting `"@type": "@id"` in JSON-LD `@context`** | `"author": "https://..."` is parsed as an `xsd:string` Literal instead of an IRI link, breaking graph joins | Declare `"author": {"@id": "schema:author", "@type": "@id"}` in `@context` |
| **Parallelizing Turtle `.ttl` by byte-splitting** | Workers crash on missing `@prefix` headers and truncated `;` / `,` blocks | Convert to **N-Triples** (`.nt`) or **N-Quads** (`.nq`) before parallel ETL |
| **Confusing `;` and `,` in Turtle** | Syntax errors or unintended predicate/object duplication | `;` repeats the **Subject**; `,` repeats **Subject + Predicate**; `.` ends the block |
| **Serving RDF/XML to modern web/AI clients** | Frontend teams reject XML; LLM tool-callers struggle to parse verbose namespaces | Serve **JSON-LD** on REST endpoints and **Turtle** in Git/ontology repos |

---

## Graded Practice Exercises

### 1. Easy: Turtle Punctuation
Rewrite these 2 triples using Turtle's `,` shortcut: `oa:W1 schema:keywords "AI" . oa:W1 schema:keywords "KG" .`

<details>
<summary>Show Solution</summary>

```turtle
oa:W1 schema:keywords "AI", "KG" .
```

</details>

### 2. Medium: JSON-LD `@id` vs. `@type`
In JSON-LD, what is the difference between `@id` and `@type`?

<details>
<summary>Show Solution</summary>

`@id` is the entity's unique IRI (`oa:W1`), while `@type` is its class (`schema:ScholarlyArticle`, equivalent to `rdf:type`).

</details>

### 3. Hard: Streaming N-Triples Line Filter
Filter serialized N-Triples in Python to keep only lines containing `datePublished`, then parse those filtered lines back into a new `Graph` and assert its length.

<details>
<summary>Show Solution</summary>

```python
nt_lines = [ln for ln in g.serialize(format="nt").splitlines() if "datePublished" in ln]
g_dates = Graph().parse(data="\n".join(nt_lines), format="nt")
assert len(g_dates) == 1
```

</details>

### 4. Architecture (2-Minute Interview Answer): Designing an API + Bulk-Export Serialization Strategy
*"Your Knowledge Graph platform serves both a public REST API for web/AI agents and a nightly 500M-triple dump for downstream Spark pipelines. Which RDF serializations do you choose and why?"*

<details>
<summary>Show Solution</summary>

- **REST API (Online):** Serve **JSON-LD** (`Content-Type: application/ld+json`) with a pinned `@context`. Standard JSON clients and LLM agents can consume it directly as `dict`s without an RDF parser, while semantic clients can still parse it into an RDF graph losslessly.
- **Nightly Bulk Export (Offline ETL):** Export **N-Triples** (`.nt.gz`) or **N-Quads** (`.nq.gz`). Because every line is a self-contained statement with full IRIs, downstream Spark/Dataflow workers can split, `grep`, and deduplicate (`sort -u`) files in parallel without loading an entire file into memory.
- **Ontology / Schema Repo (Git):** Author and version ontologies in **Turtle** (`.ttl`) for clean, human-reviewable pull-request diffs.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Fix a Broken JSON-LD `@context` So Links Parse as `URIRef`s**
>
> **Input JSON-LD:**
> ```json
> {
>   "@context": {
>     "schema": "https://schema.org/",
>     "name": "schema:name",
>     "author": "schema:author"
>   },
>   "@id": "https://kg.example.org/openalex/W1",
>   "@type": "schema:ScholarlyArticle",
>   "name": "GraphRAG Survey",
>   "author": "https://kg.example.org/openalex/A1"
> }
> ```
>
> **Task:** Parse this JSON-LD in `rdflib`, observe that the object of `schema:author` is a `Literal` instead of a `URIRef`, then fix `@context` so it parses as a `URIRef` graph edge.
>
> **Expected Output:**
> ```text
> Before: isinstance(obj, Literal) == True
> After:  isinstance(obj, URIRef) == True
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> Update `"author"` in `@context` to:
> ```json
> "author": {"@id": "schema:author", "@type": "@id"}
> ```
>
> **Why it works:** Without `"@type": "@id"`, JSON-LD treats any JSON string value as a plain `xsd:string` Literal. Adding `"@type": "@id"` instructs the JSON-LD processor to coerce the string into an IRI (`URIRef`), enabling graph joins to `oa:A1`.
>
> </details>

> [!exercise]
> **Lab 2: Stream-Deduplicate N-Triples Using Line-Oriented Processing**
>
> **Input (Turtle with `;` and `,` shortcuts):**
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix schema: <https://schema.org/> .
>
> oa:W1 schema:keywords "AI", "KG" ;
>       schema:author oa:A1 .
> ```
>
> **Task:** Serialize this graph to N-Triples (`format="nt"`), split by newline, and verify that every non-empty line is a standalone `<S> <P> <O> .` statement that can be parsed independently.
>
> **Expected Output:**
> ```text
> 3 self-contained N-Triples lines; parsing line 0 alone yields Graph of length 1.
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph
>
> g = Graph().parse(data=TTL, format="turtle")
> lines = [ln for ln in g.serialize(format="nt").splitlines() if ln.strip()]
> assert len(lines) == 3
> g_single = Graph().parse(data=lines[0], format="nt")
> assert len(g_single) == 1
> ```
>
> **Why it works:** N-Triples expands all `@prefix` aliases and `;`/`,` shortcuts into full `<IRI>` statements on every line. Because there is zero cross-line state, any line or chunk of lines is valid RDF on its own.
>
> </details>

---

### Spot the Bug Challenge

Find the two bugs in this Turtle + Spark ETL pipeline:

```python
# 1. Turtle file with invalid ; / , punctuation
TTL = """
@prefix oa: <https://kg.example.org/openalex/> .
@prefix schema: <https://schema.org/> .
oa:W1 schema:keywords "AI" ; "KG" .
"""

# 2. Parallel Spark ingestion splitting a 40 GB .ttl file by 64 MB byte chunks
rdd = spark.sparkContext.textFile("s3://bucket/openalex_250m.ttl")
rdd.mapPartitions(lambda lines: Graph().parse(data="\n".join(lines), format="turtle"))
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Turtle `;` vs `,` Bug:** `schema:keywords "AI" ; "KG" .` uses `;` (which expects a *new predicate* for the same subject), causing a syntax error on `"KG"`. Use `,` to repeat the *same subject and predicate*: `schema:keywords "AI", "KG" .`.
2. **Byte-Splitting Turtle in Spark:** Splitting a `.ttl` file across partitions strips `@prefix` headers from partitions 1..N and cuts multi-line `;` blocks in half. Export to **N-Triples** (`.nt`) or **N-Quads** (`.nq`) before `textFile(...)` partitioning.

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (**250M triples**, **40 GB**), parsing a single monolithic Turtle or JSON-LD file requires buffering prefix tables, `@context` resolution, or subject blocks in memory—hitting OOM or single-core bottlenecks.

```mermaid
flowchart LR
  SRC["250M Triples"] -->|"Export as .ttl (40 GB)"| SP1["Spark Byte-Split -> Missing @prefix & Broken ';' Blocks (CRASH)"]
  SRC -->|"Export as .nt (Streaming)"| SP2["Spark Line-Split (10,000 chunks) -> Lock-Free Parallel Parse (11 min)"]
```

- **1x (1M triples, ~150 MB `.ttl`):** Single-process `rdflib` parses in a few seconds.
- **10x (250M triples, ~40 GB `.nt`):** Streaming **N-Triples** + `sort -u` or parallel Spark partitions scales linearly across workers with constant per-worker RAM.

---

### When to Use vs. When NOT to Use

| Format | When to Use | When NOT to Use (Anti-Pattern) |
| :--- | :--- | :--- |
| **Turtle (`.ttl`)** | Ontologies, schemas, Git diffs, human authoring | Never byte-split `.ttl` across parallel Spark/Hadoop workers |
| **N-Triples (`.nt`)** | Multi-million-line ETL, `grep`, `sort -u`, Spark | Don't hand-edit `.nt` in Git (noisy full IRIs) |
| **JSON-LD (`.jsonld`)** | REST APIs, `schema.org` SEO, JS/Python apps | Never omit `"@type": "@id"` for link properties in `@context` |
| **RDF/XML (`.rdf`)** | Legacy enterprise XML integration only | Don't choose RDF/XML for new APIs or LLM pipelines |

---

### Explain Out Loud in 60s (Active Recall)

1. **Why is N-Triples safe for Spark byte-splitting and `sort -u` while Turtle is not?**
   <details>
   <summary>Model Answer</summary>
   Turtle relies on file-header `@prefix` declarations and multi-line `;`/`,` continuations, so splitting a `.ttl` file mid-stream breaks syntax and loses prefixes. N-Triples writes one self-contained `<S> <P> <O> .` triple per line with full IRIs, making every line independently parseable and deduplicable.
   </details>

2. **What happens in JSON-LD if you forget `"@type": "@id"` on a relationship property in `@context`?**
   <details>
   <summary>Model Answer</summary>
   The JSON string value (e.g., `"https://kg.example.org/openalex/A1"`) is parsed as a plain `xsd:string` Literal instead of a `URIRef` node link, silently breaking graph traversals and entity joins.
   </details>

3. **In Turtle, what is the exact difference between `.` , `;`, and `,`?**
   <details>
   <summary>Model Answer</summary>
   `.` ends the entire triple statement; `;` keeps the same Subject and starts a new Predicate + Object; and `,` keeps both the same Subject and Predicate and lists another Object.
   </details>

---

## Interview questions

> [!interview]
> **Why did byte-splitting a 40 GB Turtle (`.ttl`) file across Spark workers fail, and how does N-Triples (`.nt`) fix it?**  
> Turtle depends on `@prefix` declarations at the top of the file and multi-line `;`/`,` subject/predicate continuations. Splitting a `.ttl` file by byte offsets orphans predicates and strips prefixes. **N-Triples** writes one self-contained `<S> <P> <O> .` triple per line with full IRIs, making line-based splitting and `sort -u` 100% safe.

> [!interview]
> **In JSON-LD, what happens if you define `"author": "schema:author"` in `@context` without `"@type": "@id"`?**  
> A JSON string like `"author": "https://kg.example.org/openalex/A1"` is parsed as an `xsd:string` Literal instead of a `URIRef` node link, silently breaking graph traversals and joins on the author entity.

> [!interview]
> **How would you design serialization for a KG platform serving both a public REST API and a nightly 500M-triple bulk dump?**  
> Serve **JSON-LD** (`application/ld+json`) with a pinned `@context` on the REST API so both standard JSON clients and RDF parsers can consume it; export **N-Triples** (`.nt.gz`) or **N-Quads** (`.nq.gz`) for the nightly bulk dump so downstream pipelines can stream and split lines in parallel; and version ontologies in **Turtle** (`.ttl`) in Git.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question RDF Serialization Formats Quiz](/practice/quizzes/kg-rdf-serialization-formats/).

1. Which RDF format is safe to split line-by-line across parallel workers?
   - A) N-Triples (`.nt`)
   - B) Turtle (`.ttl`)
   - C) JSON-LD
   - D) RDF/XML
2. What does `@context` do in JSON-LD?
   - A) Maps short JSON keys (`name`, `author`) to global IRIs (`schema:name`, `schema:author`)
   - B) Encrypts JSON
   - C) Replaces Bolt
   - D) Runs HermiT
3. In Turtle, what does a semicolon `;` do?
   - A) Continues with the **same Subject** and a new Predicate
   - B) Ends the file
   - C) Starts a comment
   - D) Repeats the Predicate

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

> [!cheatsheet] RDF Serialization Formats — Master Cheat Sheet
> ### 1. Format Selection Matrix
> - **Turtle (`.ttl`):** Human-readable, `@prefix`, `;` (same Subject), `,` (same Subject+Predicate). Best for ontologies & Git.
> - **N-Triples (`.nt`):** 1 full `<S> <P> <O> .` triple per line. Best for Spark, `grep`, `sort -u`.
> - **JSON-LD (`.jsonld`):** Standard JSON + `@context`, `@id`, `@type`. Best for REST APIs & `schema.org` SEO.
> - **RDF/XML (`.rdf`):** Legacy XML only.
>
> ### 2. JSON-LD Essentials
> - **`@id`:** Entity's unique IRI (`rdf` Subject/Object).
> - **`@type`:** Entity's class (`rdf:type`).
> - **`"@type": "@id"`:** Required in `@context` for object-link properties so values become IRIs, not strings.
>
> ### 3. Serialization Checklist
> - [ ] Author and diff ontology/schema files in Turtle (`.ttl`)
> - [ ] Export large ETL dumps as N-Triples (`.nt`) or N-Quads (`.nq`) before parallelizing
> - [ ] Declare `"@type": "@id"` on every relationship property in JSON-LD `@context`
> - [ ] Test lossless round-trip triple counts (`len(g_back) == len(g)`) in Python

---

## Guided Project Update
- **Added:** `src/m4_formats.py` converting OpenAlex triples cleanly across Turtle, N-Triples, and JSON-LD with round-trip verification.

---

## Summary
1. All RDF formats serialize the exact same `(S, P, O)` triple model.
2. **Turtle** = human/Git; **N-Triples** = big-data streaming; **JSON-LD** = web APIs & `schema.org`.
3. Always verify round-trips and `"@type": "@id"` mappings when authoring JSON-LD `@context`s.

---

## Glossary
- **N-Triples:** A line-based RDF syntax writing one full triple per line with no prefixes—ideal for streaming.
- **JSON-LD:** *JSON for Linking Data* — a W3C standard embedding RDF semantics into standard JSON via `@context`, `@id`, and `@type`.
- **Turtle:** *Terse RDF Triple Language* — a compact, human-readable RDF syntax supporting `@prefix`, `;`, and `,`.

---

## Next Lesson
In [Lesson 4.4: RDF 1.2 and RDF-star: Statement-Level Metadata and Standard Status](../04-rdf-12-and-rdf-star-metadata/README.md), you will see how W3C's latest RDF 1.2 specification closes the gap with Neo4j edge properties!

---

## Further Reading
- [RDF 1.1 Turtle Specification](https://www.w3.org/TR/turtle/) — W3C Recommendation
- [JSON-LD 1.1 Specification](https://www.w3.org/TR/json-ld11/) — W3C Recommendation
- [RDF 1.1 N-Triples](https://www.w3.org/TR/n-triples/) — W3C Recommendation
