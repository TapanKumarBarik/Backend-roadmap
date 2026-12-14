# 1.5 · Industry Applications and Realistic Boundaries of Knowledge Graphs

<!-- hero: hld -->
**Track 01: Foundations of Graphs & Knowledge Representation · Lesson 5 of 6** · Prerequisites: [Lesson 1.3: The Semantic Spectrum](../03-taxonomy-thesaurus-ontology-kg/README.md), [Lesson 1.4: Knowledge Representation Fundamentals](../04-knowledge-representation-fundamentals/README.md)

> [!sixty]
> 1. **KGs win when join depth $\ge 2$, silos collide, or provenance matters.** Search disambiguation (Google KG, Wikidata), `schema.org` JSON-LD, biomedical ontologies (SNOMED CT), fraud rings, and GraphRAG all rely on connected entities.
> 2. **Never force flat time-series or logs into a KG.** Storing 1-second IoT sensor ticks as RDF triples bloats storage 12x and slows dashboards from 40 ms to 18 s—keep telemetry in TimescaleDB/ClickHouse.
> 3. **Drive scope from Competency Questions, not speculative ontologies.** Don't spend 6 months building a 500-class ontology before loading real data.
> 4. **Use polyglot persistence.** Pair PostgreSQL (ACID orders/ledgers) or TimescaleDB (metrics) with a Graph DB (multi-hop entity subgraphs) instead of migrating everything.
> 5. **KGs do not auto-clean messy data.** You must engineer entity resolution and SHACL/constraint validation gates to avoid split nodes like `"MIT"` vs. `"Mass. Inst. of Tech."`.

Knowledge Graphs are powerful—but they are not magic pixie dust. Plenty of teams spend six months designing a 200-class ontology for a problem that a single PostgreSQL table and a `WHERE` clause would have solved in an afternoon.

Knowing **where Knowledge Graphs genuinely shine** in production—and **where they add unnecessary complexity**—is what separates a senior knowledge engineer from someone chasing hype.

---

## Roadmap

After this lesson, you will be able to:
- Identify documented industry KG use cases (search, fraud, life sciences, enterprise metadata, GraphRAG).
- Recognize when KGs add unnecessary complexity and should be replaced by SQL, time-series, or vector stores.
- Apply a quantitative fit-scoring framework (`src/m1_kg_fit_check.py`) to justify KG vs. non-KG architectures.

> [!key]
> A Knowledge Graph pays off when **multi-hop traversals ($\ge 2$ hops)**, **cross-silo entity resolution**, or **formal provenance/rules** drive value—otherwise, stick to SQL, TimescaleDB, or vector search.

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

> [!model]
> **Polyglot Vehicle Analogy:** SQL/TimescaleDB is a **freight train on fixed tracks** (unmatched for uniform tabular/time-series throughput); Vector Search is a **metal detector** (semantic similarity); a Knowledge Graph is a **city metro map** (multi-hop transfers across heterogeneous entities).

> [!pitfall]
> **Telemetry-in-RDF & 500-Class Speculation:** Forcing append-only sensor ticks into RDF triples causes billion-node bloat and 18-second queries, while designing 500 speculative OWL classes before loading data stalls delivery. Keep telemetry in TimescaleDB and scope your KG to 5–10 Competency Questions.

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
  Q1(["2+ hops or messy silos?"]) -->|"No"| SQL["PostgreSQL / Doc /<br/>Vector Search"]
  Q1 -->|"Yes"| Q2(["Formal reasoning or global IRIs?"])
  Q2 -->|"Yes"| RDF["RDF / OWL / SHACL<br/>(+ Neo4j if needed)"]
  Q2 -->|"No"| LPG["Property Graph<br/>(Neo4j / Cypher)"]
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

## Practice Labs & Active Recall

### Polyglot Persistence Architecture

```mermaid
flowchart LR
  APP["Backend API / GraphRAG"] -->|"ACID Orders & Ledgers"| PG["PostgreSQL"]
  APP -->|"1-Second Telemetry"| TS["TimescaleDB / ClickHouse"]
  APP -->|"2–6 Hop Entity Subgraph"| KG["Neo4j / RDF KG"]
  PG -.->|"Sync Core Entities"| KG
```

*Caption: Polyglot persistence keeps ACID transactions in PostgreSQL and high-volume telemetry in TimescaleDB while syncing only connected entity subgraphs into the Knowledge Graph.*

### In-Page Guided Labs

> [!exercise] Lab 1: Score & Route Workloads with `evaluate_kg_fit()`
> **Goal:** Run `evaluate_kg_fit()` on two new borderline workloads—(1) an **Enterprise Data Catalog** and (2) an **Append-Only Clickstream Log**—and verify how the score changes when `multi_hop` flips.
>
> **Input:**
> - Workload A: `multi_hop=True, multiple_silos=True, needs_taxonomy_or_rules=True, purely_timeseries=False`
> - Workload B: `multi_hop=False, multiple_silos=False, needs_taxonomy_or_rules=False, purely_timeseries=True`
>
> **Expected Output:**
> ```text
> Enterprise Data Catalog -> Strong KG fit (score=3/3): proceed with Property Graph (Neo4j).
> Clickstream Event Log   -> Skip KG: use a time-series or columnar SQL database (e.g., TimescaleDB).
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Add both `WorkloadProfile` entries to `src/m1_kg_fit_check.py` and run `python src/m1_kg_fit_check.py`.
> 2. **Why it works:** The data catalog connects tables, pipelines, dashboards, and owners across silos (3/3), whereas clickstream logs are flat append-only events where `purely_timeseries=True` short-circuits immediately to TimescaleDB/ClickHouse.
>
> </details>

> [!exercise] Lab 2: Design a Polyglot Split for an IoT Fleet + Maintenance KG
> **Goal:** Separate a logistics system's data into **TimescaleDB** (telemetry) vs. **Knowledge Graph** (connected entities) so dashboard queries stay `<50 ms` while root-cause blast-radius queries work.
>
> **Input:** Entities/events: `Truck`, `Route`, `Warehouse`, `Part`, `Supplier`, `1Hz_GPS_Ping`, `1Hz_Temp_Reading`.
>
> **Expected Output:**
> - **TimescaleDB / ClickHouse:** `1Hz_GPS_Ping`, `1Hz_Temp_Reading` (keyed by `truck_id, ts`).
> - **Knowledge Graph:** `Truck`, `Route`, `Warehouse`, `Part`, `Supplier` + threshold-alert summary nodes (`AlertEvent`).
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Keep raw 1 Hz readings out of the KG—store them in hypertables/columnar partitions.
> 2. Emit only anomalous `AlertEvent` summaries into the KG linked to `(Truck)-[:HAS_PART]->(Part)-[:SUPPLIED_BY]->(Supplier)`.
> 3. **Why it works:** You get 40 ms time-series aggregations in TimescaleDB *and* 10 ms multi-hop supplier-defect blast-radius queries in the KG without 4.2-billion-triple bloat.
>
> </details>

### Spot the Bug Challenge

Diagnose the architectural/logic bug in this workload router:

```python
def route_workload(multi_hop: bool, multiple_silos: bool, purely_timeseries: bool, needs_owl: bool) -> str:
    if needs_owl:
        return "RDF / OWL / SHACL"
    if multi_hop or multiple_silos:
        return "Neo4j Property Graph"
    if purely_timeseries:
        return "TimescaleDB"
    return "PostgreSQL"
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug 1 (`purely_timeseries` checked too late):** If a telemetry system pulls data from 2 IoT gateways (`multiple_silos=True, purely_timeseries=True, multi_hop=False`), `if multi_hop or multiple_silos:` triggers *first* and routes 1-second sensor ticks into Neo4j!
2. **Bug 2 (Low threshold):** `multiple_silos=True` alone without `multi_hop` or taxonomy rules often just needs a warehouse/ETL join in PostgreSQL/DuckDB, not a full graph database.
3. **Fix:** Check `if purely_timeseries and not multi_hop:` *first*, and require `score >= 2` (out of `multi_hop`, `multiple_silos`, `needs_taxonomy_or_rules`) before recommending a KG.

</details>

### What Breaks at 10x Scale? & Trace

Suppose you ignore the telemetry boundary and store **1-second IoT sensor readings** as RDF triples or Neo4j nodes, scaling **10x** from **100 trucks** to **1,000 trucks** over 90 days:

- 1,000 trucks × 86,400 sec/day × 90 days = **7.77 billion readings**.
- At ~5 triples per reading = **38.8 billion triples** (instead of ~4B).
- **What breaks:** Triple-store/Neo4j index memory overflows, ingestion falls behind real-time, and a simple `"6-hour average temperature for Truck 42"` query scans millions of timestamp edges—degrading from **40 ms** in TimescaleDB to **minutes/timeouts** and **12x+ storage cost**.
- **Trace:** `1,000 Trucks × 1 Hz Telemetry in KG -> 38.8B Triples -> Index/Page-Cache Exhaustion -> 12x Storage Cost & Minute-Long Dashboards`.

### When to Use vs. When NOT to Use a Knowledge Graph

| Workload | Use a Knowledge Graph? | Better Alternative / Anti-Pattern |
| :--- | :--- | :--- |
| 2–6+ hop fraud rings, citation paths, supply-chain blast radius | **Yes** (Neo4j LPG or RDF) | **Anti-pattern:** 6-hop `WITH RECURSIVE` SQL joins |
| Cross-silo entity resolution + formal clinical/regulatory rules | **Yes** (RDF/OWL/SHACL) | **Anti-pattern:** 500-class speculative ontology before data |
| 1-second IoT telemetry, clickstream logs, CPU metrics | **No** | Use **TimescaleDB** or **ClickHouse** |
| ACID payment ledgers, invoices, 0–1 hop CRUD | **No** | Use **PostgreSQL** (keep polyglot boundary) |

### Explain Out Loud in 60s (Active Recall)

1. **What are the three signals that justify building a Knowledge Graph?**
   <details>
   <summary>Model Answer</summary>

   (1) **Multi-hop query depth** ($\ge 2$ hops like fraud rings, blast radius, or citation paths), (2) **cross-silo integration** requiring entity resolution across 3+ messy sources, and (3) **explicit semantics/provenance** (taxonomies, inheritance, or grounded GraphRAG citations).
   </details>

2. **Why did storing 1-second IoT sensor ticks in RDF fail in the cold-chain case study?**
   <details>
   <summary>Model Answer</summary>

   Every 1-second reading created multiple triples, ballooning to billions of triples (12x storage) and turning a 40 ms TimescaleDB time-window aggregation into an 18-second graph scan.
   </details>

3. **What is polyglot persistence, and how do you pitch it to a stakeholder who wants to put everything in Neo4j?**
   <details>
   <summary>Model Answer</summary>

   Polyglot persistence matches each workload to its best engine: keep ACID orders/ledgers in PostgreSQL and raw metrics in TimescaleDB, and sync only the connected entity-relationship subgraph into Neo4j/RDF for multi-hop reasoning and GraphRAG.
   </details>

---

## Interview questions

> [!interview]
> **When would you explicitly advise AGAINST building a Knowledge Graph?**  
> Avoid a KG when the workload is flat append-only time-series/telemetry (IoT sensor ticks, clickstreams), 0–1 hop CRUD lookups by primary key, or single-table reporting (`SUM`/`GROUP BY`). Those belong in PostgreSQL, TimescaleDB, or ClickHouse.

> [!interview]
> **How would you respond to a stakeholder who wants to migrate an entire transactional PostgreSQL database into Neo4j?**  
> Propose a **polyglot architecture**: keep PostgreSQL as the ACID system of record for orders, invoices, and inventory, and sync only the **connected subgraph** (`Customer`, `Product`, `Category`, `Device`) into Neo4j or RDF to power recommendations, fraud-ring detection, and GraphRAG.

> [!interview]
> **How do you prevent a Knowledge Graph project from stalling in "ontology paralysis"?**  
> Drive the schema strictly from 5–10 concrete **Competency Questions**, deliver thin vertical slices end-to-end, and enforce entity resolution plus SHACL/uniqueness constraints early rather than designing a 500-class speculative ontology upfront.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Industry Applications & Boundaries Quiz](/practice/quizzes/kg-industry-applications-and-boundaries/).

<details>
<summary><strong>1. Which publicly documented knowledge graph powers structured entity cards on the open web?</strong></summary>

**Wikidata & `schema.org`** — foundational open-web Knowledge Graph standards.
</details>

<details>
<summary><strong>2. Which workload is a poor fit for a Knowledge Graph?</strong></summary>

High-volume append-only **server CPU time-series metrics** (use TimescaleDB or ClickHouse).
</details>

<details>
<summary><strong>3. What should drive the scope of your ontology and graph schema?</strong></summary>

Concrete **Competency Questions** (not maximum class count or blind category copying).
</details>

<details>
<summary><strong>4. Why do life sciences rely heavily on ontologies like SNOMED CT and Gene Ontology?</strong></summary>

To standardize complex terminology and enable logical consistency and hierarchy checks across institutions.
</details>

<details>
<summary><strong>5. What is the first rule before introducing a dedicated graph database?</strong></summary>

Verify that **multi-hop relationships, silo integration, or semantic rules** justify the operational complexity.
</details>

---

> [!cheatsheet] KG Applications & Boundaries — Master Cheat Sheet
> ### 1. Green-Light Signals vs. Red-Light Signals
> - **Green Light (KG):** 2–6+ hop paths, 3+ messy silos needing entity resolution, taxonomies/provenance, GraphRAG.
> - **Red Light (Skip KG):** Flat time-series/logs, 0–1 hop CRUD by ID, single-table `SUM`/`GROUP BY`.
>
> ### 2. LPG vs. RDF Decision Gate
> - **Formal reasoning / global IRIs?** → RDF / OWL / SHACL.
> - **Fast operational traversals / analytics?** → Property Graph (Neo4j).
>
> ### 3. Architecture Checklist
> - [ ] Scored workload with `evaluate_kg_fit(...)` in `src/m1_kg_fit_check.py`
> - [ ] Scoped schema to 5–10 concrete Competency Questions
> - [ ] Kept flat telemetry/ACID ledgers in TimescaleDB / PostgreSQL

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
