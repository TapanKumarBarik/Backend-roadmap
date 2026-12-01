# 1.5 · Industry Applications and Realistic Boundaries of Knowledge Graphs

Knowledge Graphs are powerful—but they are not magic pixie dust. Plenty of teams spend six months designing a 200-class ontology for a problem that a single PostgreSQL table and a `WHERE` clause would have solved in an afternoon.

Knowing **where Knowledge Graphs genuinely shine** in production—and **where they add unnecessary complexity**—is what separates a senior knowledge engineer from someone chasing hype.

---

## Learning Objectives

- Identify documented industry KG use cases (search, fraud, life sciences, enterprise metadata, GraphRAG).
- Recognize when KGs add unnecessary complexity and should be replaced by SQL, time-series, or vector stores.
- Apply a quantitative fit-scoring framework to justify KG vs. non-KG architectures.

---

## Prerequisites

- [Lesson 1.3: The Semantic Spectrum](../03-taxonomy-thesaurus-ontology-kg/README.md) and [Lesson 1.4: Knowledge Representation Fundamentals](../04-knowledge-representation-fundamentals/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The 14-Month Ontology for IoT Telemetry
A European logistics company decided to modernize its cold-chain monitoring platform by modeling every truck's 1-second temperature, humidity, and GPS ping as RDF triples in a triple store. Within 90 days, the cluster ingested 4.2 billion triples—mostly `(:SensorReading)-[:HAS_TIMESTAMP]->(...)` and `(:SensorReading)-[:HAS_VALUE]->(...)`. Simple dashboard queries (`"Show average temperature for Truck 42 over the last 6 hours"`) took **18 seconds** instead of 40 milliseconds, and storage costs ballooned 12x compared to TimescaleDB. The team had forced a flat, append-only time-series workload into a semantic graph engine.

Conversely, when a global fintech tried to detect **synthetic identity fraud rings** using PostgreSQL, its 6-hop self-joins (`accounts -> devices -> cards -> addresses -> merchants -> accounts`) timed out at 30+ seconds under peak checkout load. Moving the entity-relationship subgraph to a Property Graph cut multi-hop ring detection to **14 milliseconds**.

| Dimension | Old Way (Hype-Driven / Wrong Tool) | New Way (Problem-Shaped Architecture) |
| :--- | :--- | :--- |
| **Time-Series / Logs** | Storing every sensor tick as RDF triples or Neo4j nodes | Store ticks in TimescaleDB/ClickHouse; keep only `Truck`, `Route`, `Warehouse` in the KG |
| **Cross-Silo Entity Links** | Fragile 8-table SQL `JOIN`s with hardcoded foreign keys | First-class graph edges + explicit entity resolution (`owl:sameAs` / canonical IDs) |
| **LLM Context Retrieval** | Pure vector chunking that misses multi-hop citations & provenance | **GraphRAG**: vector entry point + 2-hop KG traversal for grounded, explainable answers |
| **Schema Governance** | Building a 500-class speculative ontology before loading data | Competency-Question-driven thin vertical slices validated with SHACL / constraints |

---

## Real-World Analogy & First-Principles Mental Model

Think of databases like **vehicles for cargo**:
- **SQL / Columnar / Time-Series DB** is a **freight train on fixed tracks**: unmatched speed and throughput when every record has the same shape and travels a predictable route (invoices, CPU metrics, clickstreams).
- **Vector Search** is a **metal detector**: great at finding semantically similar text chunks, blind to explicit structural rules or multi-hop dependencies.
- **Knowledge Graph** is a **city metro map with transfer stations**: its superpower is **traversal across heterogeneous connections** (`Author -> Work -> Topic -> Funder -> Institution`) where the *relationships* carry just as much meaning as the entities themselves.

From first principles, a Knowledge Graph pays off when **join depth $\ge 2$**, **schema semantics evolve across silos**, or **explainable provenance** is a hard requirement.

---

## Core Concepts

### 1. Documented Industry & Open-Web Applications
- **Web Search & Entity Disambiguation:** **Google Knowledge Graph** and **Wikidata** connect billions of entities so search engines understand that *"Apple"* (fruit) vs. *"Apple Inc."* (company) are distinct things.
- **Structured Web Metadata (`schema.org`):** Millions of websites embed **JSON-LD** using `schema.org` so search engines extract recipes, job postings, products, and scholarly articles.
- **Life Sciences & Healthcare:** Ontologies like **SNOMED CT** and the **Gene Ontology (GO)** standardize clinical diagnoses, genes, and drug interactions across hospitals and research labs worldwide.
- **Financial Fraud & Risk:** Payment networks model shared devices, cards, addresses, and shell companies as graphs to spot multi-hop fraud rings in milliseconds.
- **Enterprise Data Catalogs & GraphRAG:** Connecting tables, dashboards, owners, and documentation—and grounding LLM assistants over complex multi-hop enterprise context.

### 2. When NOT to Build a Knowledge Graph
Avoid building a KG when:
1. Your data is **flat and tabular** (billing invoices, sensor time-series, clickstream logs).
2. Your queries are **0–1 hop** lookups by primary key.
3. You have **no cross-entity relationships** or evolving domain semantics to integrate.
4. Your team lacks ownership to maintain entity resolution and data quality.

---

## Decision Matrix: Should You Build a KG?

| Signal | Use SQL / Search | Use a Knowledge Graph |
| :--- | :--- | :--- |
| **Query depth** | 0–1 hop lookups & aggregations | 2–6+ hop paths, cycles, blast radius |
| **Data sources** | 1 clean transactional DB | 3+ messy silos needing entity resolution |
| **Semantics** | Simple fixed columns | Taxonomies, synonyms, inheritance, provenance |
| **AI Retrieval** | Simple chunk similarity | Multi-hop synthesis requiring grounded citations |

---

## Decision Flowchart

```mermaid
flowchart TD
  Q1{"Do queries cross 2+ hops<br/>or integrate messy silos?"} -->|"No"| SQL["Use PostgreSQL / Document / Vector Search"]
  Q1 -->|"Yes"| Q2{"Need formal reasoning<br/>or global web semantics?"}
  Q2 -->|"Yes"| RDF["RDF / OWL / SHACL (+ Neo4j if needed)"]
  Q2 -->|"No"| LPG["Property Graph (Neo4j / Cypher)"]
```

*Caption: A practical decision tree for choosing between SQL/Search, Property Graphs, and RDF/OWL.*

---

## Step-by-Step Walkthrough: Score & Route Workloads in Python

**Pinned Versions:** `Python 3.12+`

Let's build `src/m1_kg_fit_check.py` to evaluate real-world workloads—including our **OpenAlex** research graph, an enterprise **GraphRAG** catalog, and **IoT telemetry**—and output an architectural recommendation.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class WorkloadProfile:
    name: str
    multi_hop: bool
    multiple_silos: bool
    needs_taxonomy_or_rules: bool
    purely_timeseries: bool
    needs_formal_owl_interop: bool = False


def evaluate_kg_fit(
    multi_hop: bool,
    multiple_silos: bool,
    needs_taxonomy_or_rules: bool,
    purely_timeseries: bool,
    needs_formal_owl_interop: bool = False,
) -> str:
    if purely_timeseries and not multi_hop:
        return "Skip KG: use a time-series or columnar SQL database (e.g., TimescaleDB)."
    score = int(multi_hop) + int(multiple_silos) + int(needs_taxonomy_or_rules)
    if score >= 2:
        engine = "RDF / OWL / SHACL" if needs_formal_owl_interop else "Property Graph (Neo4j)"
        return f"Strong KG fit (score={score}/3): proceed with {engine}."
    return f"Borderline (score={score}/3): prototype in PostgreSQL before introducing a graph engine."


if __name__ == "__main__":
    workloads = [
        WorkloadProfile("OpenAlex Research Graph", True, True, True, False, False),
        WorkloadProfile("Clinical Drug-Allergy CDS", True, True, True, False, True),
        WorkloadProfile("IoT Cold-Chain CPU/Temp", False, False, False, True, False),
        WorkloadProfile("SaaS Billing Invoices", False, False, False, False, False),
    ]
    for w in workloads:
        verdict = evaluate_kg_fit(
            w.multi_hop,
            w.multiple_silos,
            w.needs_taxonomy_or_rules,
            w.purely_timeseries,
            w.needs_formal_owl_interop,
        )
        print(f"{w.name:28} -> {verdict}")
```

**Expected Output:**
```text
OpenAlex Research Graph      -> Strong KG fit (score=3/3): proceed with Property Graph (Neo4j).
Clinical Drug-Allergy CDS    -> Strong KG fit (score=3/3): proceed with RDF / OWL / SHACL.
IoT Cold-Chain CPU/Temp      -> Skip KG: use a time-series or columnar SQL database (e.g., TimescaleDB).
SaaS Billing Invoices        -> Borderline (score=0/3): prototype in PostgreSQL before introducing a graph engine.
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Speculative 500-class ontology** | 6 months spent in Protégé with zero production queries running | Drive schema strictly from 5–10 prioritized **Competency Questions** |
| **Time-series as graph nodes** | Billion-node bloat, OOMs, and 20-second dashboard aggregations | Keep raw metrics in TimescaleDB/ClickHouse; store only entity summaries in the KG |
| **Assuming KG auto-cleans data** | Duplicate `"MIT"` / `"Mass. Inst. of Tech."` nodes split traversal results | Implement explicit entity resolution & SHACL/constraint validation gates |
| **Replacing SQL CRUD with Cypher** | Higher operational overhead for simple 1-row `SELECT * BY id` lookups | Use a **polyglot architecture**: PostgreSQL for transactions, KG for multi-hop reasoning |

---

## Practice Exercises

### Easy: Spot the Non-KG Workload
Which needs a KG *least*: (A) Server CPU metrics per second, (B) Drug-gene-disease network, (C) Supply-chain dependency graph?

<details>
<summary>Show Solution</summary>

**(A)** Server CPU metrics per second is a flat time-series workload—use a time-series/columnar store.

</details>

### Medium: Justify Your Guided Track
Write 3 sentences explaining why your chosen Guided Project track (OpenAlex, MusicBrainz, Open Food Facts, or BYOD) passes the KG fit check.

<details>
<summary>Show Solution</summary>

OpenAlex passes because it requires multi-hop citation/co-author traversals (`multi_hop=True`), links works/authors/institutions/funders (`multiple_silos=True`), and uses a 4-level topic hierarchy (`needs_taxonomy_or_rules=True`).

</details>

### Hard: Polyglot Design Note
Design a 2-tier architecture for a hospital app that stores patient vitals in PostgreSQL/Timescale and drug-allergy rules in an OWL/RDF Knowledge Graph.

<details>
<summary>Show Solution</summary>

- **Vitals & Billing:** PostgreSQL / TimescaleDB (high-write append-only time-series + ACID).
- **Clinical Decision Support:** RDF/OWL KG modeling drugs, active ingredients, and contraindications (`Allergy ⊓ DrugClass`) queried before prescribing.
- **Integration Key:** Shared canonical `patient_id` and `rxnorm_drug_uri` linking transactional prescriptions to semantic safety checks.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "Our VP of Engineering wants to migrate our entire e-commerce PostgreSQL database—orders, line items, and clickstream logs—into Neo4j so we can 'do AI.' How do you respond?"

<details>
<summary>Show Solution</summary>

"I'd recommend a **polyglot split** rather than a full migration. Orders, line items, and payment ledgers are flat, ACID-transactional 0–1 hop workloads where PostgreSQL excels, and clickstream logs belong in a columnar or time-series store. Where a Knowledge Graph genuinely wins is in a **targeted subgraph**: connecting `Customer`, `Product`, `Category` taxonomy, `Brand`, and `Session` co-views to power explainable recommendations, fraud-ring detection, and GraphRAG customer support. We keep Postgres as the system of record for transactions and sync only the entity-relationship subgraph into Neo4j or RDF."

</details>

---

## Quiz

1. Which publicly documented knowledge graph powers structured entity cards on the open web?
   - A) Wikidata & `schema.org`
   - B) SQLite WAL
   - C) Redis Streams
   - D) HTTP/1.1
2. Which workload is a **poor** fit for a Knowledge Graph?
   - A) Multi-hop fraud detection
   - B) High-volume append-only server CPU time-series metrics
   - C) Cross-silo enterprise data lineage
   - D) Biomedical gene-disease linking
3. What should drive the scope of your ontology and graph schema?
   - A) Concrete Competency Questions
   - B) Copying every Wikipedia category blindly
   - C) Maximum class count
   - D) Random JSON keys
4. Why do life sciences rely heavily on ontologies like SNOMED CT and Gene Ontology?
   - A) To avoid using HTTPS
   - B) To standardize complex terminology and enable logical consistency/hierarchy checks across institutions
   - C) To replace lab hardware
   - D) To store video files
5. What is the first rule before introducing a dedicated graph database?
   - A) Verify that multi-hop relationships, silo integration, or semantic rules justify the operational complexity
   - B) Delete all SQL databases
   - C) Disable backups
   - D) Avoid tests

<details>
<summary>Show Answer Key</summary>

1. **A** — Wikidata and `schema.org` are foundational public KG initiatives.
2. **B** — Flat append-only time-series metrics belong in time-series/columnar DBs.
3. **A** — Competency Questions keep schemas lean and purposeful.
4. **B** — Shared clinical/biological semantics require standardized ontologies.
5. **A** — Always match the tool to the problem shape.

</details>

---

## Guided Project Update
- **Added:** `src/m1_kg_fit_check.py` and justification for our Guided Project.

---

## Summary
1. KGs power real production systems in **search, structured web data (`schema.org`), life sciences, fraud, and GraphRAG**.
2. Avoid KGs for **flat time-series**, **0–1 hop CRUD**, or **single-table reporting**.
3. Drive scope with **Competency Questions**, not giant speculative ontologies.
4. Entity resolution and data quality do not happen automatically—you must engineer them.
5. Choosing **LPG vs. RDF** depends on whether traversal analytics or formal semantics/interoperability dominates.

---

## Glossary
- **Entity Disambiguation:** Resolving an ambiguous surface string (e.g., `"Apple"`) to the exact canonical entity (`Apple Inc.` vs. `Apple (fruit)`).
- **Polyglot Persistence:** Using different data stores (e.g., PostgreSQL + Neo4j + TimescaleDB) for different workload shapes within one system.

---

## Next Lesson
In [Lesson 1.6: Module 1 Review & Knowledge Representation Quiz](../06-module-1-review-and-quiz/README.md), you will synthesize Module 1 and write **ADR-01** mapping your Guided Project entities and semantic layers.

---

## Further Reading
- *Google Official Blog: Introducing the Knowledge Graph* (2012)
- [Schema.org Documentation](https://schema.org/) — Schema.org
- [Wikidata Documentation](https://www.wikidata.org/wiki/Wikidata:Main_Page) — Wikimedia Foundation
