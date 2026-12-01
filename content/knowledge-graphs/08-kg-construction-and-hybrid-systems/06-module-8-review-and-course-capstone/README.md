# Lesson 8.6: Module 8 Review, Final Quiz & Course Capstone

> **Time:** ~35 minutes | **Level:** Intermediate–Advanced | **Prerequisites:** Modules 0–8 (Lessons 0.1–8.5)

Congratulations! You have reached the **Capstone** of the **Ontologies & Knowledge Graphs** course—spanning Property Graphs (`Neo4j` & `Cypher`), Semantic Web standards (`RDF`, `Turtle`, `JSON-LD`, `RDF-star`, `SPARQL`), Formal Ontologies (`RDFS`, `OWL 2`, `Protégé`, `ODPs`, `SKOS`), Reasoning & Validation (`HermiT`, `SHACL`, `pyshacl`), and Hybrid Production Systems (`ETL`, `Entity Resolution`, `KGEs`, `GraphRAG`, `PROV-O`).

---

## 1. Full 8-Module Architecture Overview

```mermaid
flowchart TD
    M0["Modules 0-1: Setup, Graph Theory & Semantic Spectrum"] --> M23["Modules 2-3: Neo4j LPG & Cypher Querying"]
    M0 --> M45["Modules 4-5: RDF, Turtle/JSON-LD & SPARQL"]
    M45 --> M6["Module 6: RDFS, OWL 2, ODPs & SKOS"]
    M6 --> M7["Module 7: OWA vs CWA, HermiT & pyshacl"]
    M23 --> M8["Module 8: ETL, Entity Resolution, KGEs, GraphRAG & PROV-O"]
    M7 --> M8
```

---

## 2. Module 8 & Course Final Quiz (5 Questions)

### Question 1
Why should an RDF ETL pipeline derive deterministic IRIs (e.g., `oa:W1001`) instead of `uuid4()`?
- A) Deterministic IRIs make pipeline retries **idempotent** without creating duplicate nodes.
- B) `rdflib` does not support UUIDs.
- C) `uuid4()` breaks Turtle comments.
- D) Deterministic IRIs disable SHACL.

<details>
<summary>Show Answer</summary>

**A.** Deterministic IRIs ensure re-running failed batches updates or merges cleanly instead of duplicating entities.

</details>

### Question 2
Why is **Blocking** essential before running pairwise similarity in Entity Resolution?
- A) It reduces $O(N^2)$ comparisons by grouping records into small candidate buckets (e.g., ORCID or surname + initial).
- B) It deletes duplicate triples automatically.
- C) It replaces `pyshacl`.
- D) It converts Neo4j to Fuseki.

<details>
<summary>Show Answer</summary>

**A.** Blocking makes Entity Resolution tractable on millions of entities.

</details>

### Question 3
Why is `owl:sameAs` dangerous when linking noisy external datasets?
- A) `owl:sameAs` is transitive and symmetric, merging *all* properties and often causing global ontology inconsistencies on minor mismatches.
- B) `owl:sameAs` is only valid in Cypher.
- C) `owl:sameAs` deletes `rdfs:label`.
- D) `owl:sameAs` turns CWA into OWA.

<details>
<summary>Show Answer</summary>

**A.** Prefer canonical IRI merging in ETL or `skos:exactMatch` / `skos:closeMatch` for external concept links.

</details>

### Question 4
How do you prevent an LLM-to-KG extraction pipeline from inventing non-standard predicates?
- A) Constrain the prompt to `ontologies/openalex-ontology.ttl` and validate every extracted batch with `pyshacl` (`shapes/openalex-shapes.ttl`) before loading.
- B) Turn off `sh:datatype`.
- C) Let the LLM run `DROP GRAPH` directly.
- D) Use `TransE` instead of `rdflib`.

<details>
<summary>Show Answer</summary>

**A.** Ontology-guided prompting + `pyshacl` validation gates stop schema drift before it reaches production.

</details>

### Question 5
What is the cleanest way to support instant rollback of a bad ETL batch in an RDF triple store?
- A) Load each batch into a dedicated **Named Graph** stamped with **PROV-O** metadata so you can `DROP GRAPH` cleanly.
- B) Put everything into the Default Graph.
- C) Delete the entire server disk.
- D) Remove `rdfs:label` from the ontology.

<details>
<summary>Show Answer</summary>

**A.** Named Graphs + `PROV-O` lineage isolate every batch for auditing and 1-command rollback.

</details>

---

## 3. Course Capstone Checklist (OpenAlex or Your Domain Adapter)

Verify your complete end-to-end Knowledge Graph repository:

| Deliverable | Path | Verified By |
| :--- | :--- | :--- |
| **Raw Slice** | `data/openalex_slice.jsonl` | Lesson `0.6` fetcher |
| **Neo4j LPG** | `src/load_neo4j_openalex.py` + Constraints | `EXPLAIN`/`PROFILE` (`NodeUniqueIndexSeek`) |
| **OWL 2 Ontology** | `ontologies/openalex-ontology.ttl` | `audit_ontology()` + HermiT (0 red classes) |
| **SKOS Taxonomy** | `ontologies/openalex-topics-skos.ttl` | `build_skos_from_topics()` |
| **SHACL Contract** | `shapes/openalex-shapes.ttl` | `pyshacl 0.40.2` (`validate_kg()`) |
| **ETL + PROV-O Gate** | `run_etl_batch()` + `stamp_batch_provenance()` | Clean valid graph + `dead_letter.ttl` quarantine |

> [!TIP]
> **Portfolio Next Step:** Package your OpenAlex (or MusicBrainz / Open Food Facts / BYOD) repository with a `README.md` architecture diagram, `docker-compose.yml` (Neo4j + Fuseki), and a GitHub Actions workflow running `audit_ontology()` + `pyshacl` on every push!

---

## Summary
- You have mastered the complete **Ontologies & Knowledge Graphs** engineering lifecycle—from graph theory and Cypher/SPARQL to OWL 2, SHACL, Entity Resolution, KGEs, GraphRAG, and `PROV-O` governance.

## Further Reading
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [W3C PROV-O Overview](https://www.w3.org/TR/prov-o/)

---

## BIBLE UPDATE
- **Course Complete:** Modules `0`–`8` (`0.1`–`8.6`) finalized across Neo4j/Cypher, RDF/SPARQL, OWL 2/SKOS, HermiT/`pyshacl`, and Hybrid KG Systems (ETL, Entity Resolution, KGEs, GraphRAG, `PROV-O`).
