# Lesson 8.4: GraphRAG, Agentic Guardrails & LLM-to-KG Integration

> **Time:** ~55 minutes | **Level:** Intermediate–Advanced | **Prerequisites:** Modules 3, 5, 6, 7

Imagine you deploy an AI research assistant powered by **Vector RAG** and **Pydantic** structured outputs. Within a week, two production bugs appear:
1. **Read Failure (Vector RAG):** A user asks *"Which MIT researchers co-authored 2024 papers funded by NSF?"* Vector search grabs 5 chunks that mention `"MIT"` and `"NSF"`, misses the actual co-author link across two separate papers, and confidently invents a name.
2. **Write Failure (Agent Tool-Use Loop):** An autonomous extraction agent reads 200 abstracts in a loop. Even with an English prompt saying *"Use only our schema!"* and a Pydantic model validating JSON types, by abstract #47 the LLM invents `:wrote_paper` instead of `:authored`, passes `"NSF"` (a string) instead of an `:Grant` IRI, and accidentally types an institution as a `:Work`!

**Why did the old way fail?**
- **English instructions are probabilistic:** LLMs drift over long context windows and multi-step tool loops.
- **Pydantic only checks the door, not the ledger:** Pydantic verifies that *one JSON object* has a string `title` and an integer `year`—it has **zero awareness** of whether `:Work` and `:Grant` are disjoint, whether `oa:G_NSF_42` actually exists in the graph, or whether a predicate matches your ontology!

**Why the new way is better (Neurosymbolic AI):** You wrap the probabilistic LLM in a **deterministic symbolic guardrail**—using **GraphRAG** for multi-hop reads and **OWL 2 + SHACL (`pyshacl`)** for ledger-level writes.

---

## 1. "Pydantic at the Door, Ontology at the Ledger"

| Guardrail Layer | What It Checks | What It Misses |
| :--- | :--- | :--- |
| **English System Prompt** | Soft guidance (*"Please use `:authored`"*) | Silently ignored or paraphrased (`:wrote_by`) in long agent loops |
| **Pydantic / JSON Schema** | Single-payload syntax (`year: int`, `title: str`) | Cross-entity relationships, disjoint classes, existing IRIs, global consistency |
| **OWL 2 + SHACL (`pyshacl`)** | **Ledger-level semantics:** valid predicates (`sh:closed`), IRI targets (`sh:class :Grant`), disjointness (`owl:disjointWith`), cross-field rules (`sh:sparql`) | Needs a deterministic parser/validator step (which takes milliseconds in Python!) |

```mermaid
flowchart LR
    Q["User Question"] --> RET["1. Hybrid Retrieval (Vector Anchor + 2-Hop Cypher/SPARQL Subgraph)"]
    RET --> LLM["2. Grounded LLM Answer (Cites Exact IRIs/DOIs)"]
    TXT["Unstructured Paper Abstract"] --> EXT["LLM Agent + Pydantic (Door Check)"]
    EXT --> SHACL["OWL + pyshacl Gate (Ledger Check)"]
    SHACL -->|"conforms == True"| KG["Production KG"]
    SHACL -->|"conforms == False (Self-Correction!)"| EXT
```

Notice that feedback arrow (`conforms == False -> EXT`)! When `pyshacl` rejects an agent's tool call, you feed the exact `SH.ValidationResult` message (*"fundedBy must be an IRI of class :Grant, got literal 'NSF'"*) back into the agent loop so it **self-corrects** before touching production!

### Why Vector-Only RAG Struggles vs. GraphRAG

| Dimension | **Vector-Only RAG** | **GraphRAG (Hybrid Vector + KG)** |
| :--- | :--- | :--- |
| **Multi-hop questions** | Fails when facts span 2+ documents | Traverses `Researcher -> Authorship -> Work -> Grant` in 1 query |
| **Aggregations ("How many...?")** | Hallucinates counts from top-k chunks | Exact `COUNT(...)` via Cypher or SPARQL |
| **Provenance** | Chunk ID | Exact entity IRIs, DOIs, and edge paths |

---

## 2. Schema-Constrained LLM-to-KG Verification in Python (`rdflib 7.6.0` + `pyshacl 0.40.2`)

Never let an LLM invent random predicate names like `:wrote_paper` or `:funded_by_agency`! Pass your allowed ontology classes/predicates in the prompt, then **enforce** them with `pyshacl` (`sh:closed true` or `sh:nodeKind`):

```python
from rdflib import Graph, Literal, Namespace, RDF, XSD
from pyshacl import validate

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

# Simulated structured JSON output from an LLM extracting from an abstract
llm_extracted = {
    "work_id": "W9001",
    "title": "Neuro-Symbolic GraphRAG",
    "year": 2025,
    "grant_id": "G_NSF_42",
}

g = Graph()
w = OA[llm_extracted["work_id"]]
gr = OA[llm_extracted["grant_id"]]
g.add((w, RDF.type, ONTO.JournalArticle))
g.add((w, ONTO.title, Literal(llm_extracted["title"], datatype=XSD.string)))
g.add((w, ONTO.publicationYear, Literal(llm_extracted["year"], datatype=XSD.integer)))
g.add((gr, RDF.type, ONTO.Grant))
g.add((w, ONTO.fundedBy, gr))

shapes_ttl = """
@prefix :    <https://kg.example.org/openalex/ontology#> .
@prefix sh:  <http://www.w3.org/ns/shacl#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

:WorkShape a sh:NodeShape ;
    sh:targetClass :Work ;
    sh:property [ sh:path :title ; sh:minCount 1 ; sh:datatype xsd:string ] ;
    sh:property [ sh:path :fundedBy ; sh:class :Grant ; sh:nodeKind sh:IRI ] .
"""
ont_ttl = """
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
:JournalArticle rdfs:subClassOf :Work .
"""

conforms, _, report = validate(
    g,
    shacl_graph=Graph().parse(data=shapes_ttl, format="turtle"),
    ont_graph=Graph().parse(data=ont_ttl, format="turtle"),
    inference="rdfs",
)
print("LLM extraction passed SHACL gate?", conforms)
```

> [!WARNING]
> **Text-to-Cypher / Text-to-SPARQL Injection Guard:** If an LLM generates Cypher or SPARQL from user input, **always** run it on a **read-only** database user/endpoint (never allow `DELETE`, `DROP`, `INSERT`, or `MERGE` from generated queries), and validate predicates against your ontology allowlist!

---

## 3. Common Mistakes & How to Avoid Them

1. **Free-form LLM triple extraction with no ontology:** Produces 50 synonymous predicates (`:wrote`, `:authored_by`, `:isAuthorOf`) that fragment your graph. Always constrain extraction to `ontologies/openalex-ontology.ttl` and gate with `pyshacl`.
2. **Stuffing 500 graph triples into the LLM prompt:** Truncate or rank neighborhood subgraphs (e.g., 1–2 hops around the anchor entity) and format only the relevant `:title`, `:Researcher`, and `:Grant` facts.

---

## 4. Exercises

### Exercise 1: Why GraphRAG Beats Vector RAG Here
User asks: *"Count how many 2024 papers by MIT authors cite `oa:W1001`."* Why does GraphRAG answer accurately where Vector RAG fails?

<details>
<summary>Show Solution</summary>

Vector RAG only retrieves top-$k$ text chunks and cannot compute exact set intersections or global `COUNT` aggregations; GraphRAG translates the question into an exact Cypher/SPARQL query over `:Authorship` and `:cites`.

</details>

### Exercise 2: Catching an LLM Extraction Hallucination
If the LLM outputs `"fundedBy": "NSF"` (a plain string literal instead of an IRI `oa:G_NSF`), which SHACL constraint in Section 2 rejects it?

<details>
<summary>Show Solution</summary>

`sh:nodeKind sh:IRI` (and `sh:class :Grant`) immediately rejects the string literal `"NSF"`.

</details>

### Exercise 3: Safe Read-Only GraphRAG Endpoint
Name two safeguards you should put around LLM-generated SPARQL/Cypher queries before executing them in production.

<details>
<summary>Show Solution</summary>

1. Execute against a **read-only** role/endpoint (blocking `INSERT`/`DELETE`/`DROP`/`MERGE`).
2. Enforce query timeouts and `LIMIT` bounds to prevent expensive Cartesian queries.

</details>

---

## Summary
- **GraphRAG** anchors LLM reasoning in exact multi-hop KG subgraphs and exact aggregations.
- **Schema-constrained LLM-to-KG** pairs `ontologies/openalex-ontology.ttl` with **`pyshacl`** gates so extracted triples never corrupt your graph.

## Glossary
- **GraphRAG:** Retrieval-Augmented Generation that retrieves structured subgraphs (via Cypher/SPARQL or hybrid vector+graph search) to ground LLM responses.
- **Schema-Constrained Extraction:** Restricting LLM entity/relation extraction to an explicit ontology's classes and predicates, validated by SHACL before ingestion.

## Next Lesson
In [Lesson 8.5: Production KG Operations (Versioning, Provenance & CI/CD)](../05-production-ops-versioning-and-governance/README.md), we cover ontology semantic versioning, **PROV-O** data lineage, and automated CI/CD quality gates.

## Further Reading
- [Neo4j Cypher Manual](https://neo4j.com/docs/cypher-manual/current/)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
