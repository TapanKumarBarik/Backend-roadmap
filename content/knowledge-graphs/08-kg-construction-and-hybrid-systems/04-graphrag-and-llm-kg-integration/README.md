# 8.4 · GraphRAG, Agentic Guardrails & LLM-to-KG Integration

> **Time:** ~55 minutes | **Level:** Intermediate–Advanced | **Prerequisites:** Modules 3, 5, 6, 7

---

## 1. Why Vector RAG & Prompt-Only Agents Break in Production

Imagine you deploy an AI research assistant powered by **Vector RAG** and **Pydantic** structured outputs. Within a week, two silent production failures appear:

1. **Read Failure (Vector-Only RAG):** A user asks *"Which MIT researchers co-authored 2024 papers funded by NSF?"* Vector search embeds the question, grabs the top-5 chunks mentioning `"MIT"` and `"NSF"`, misses the actual co-author link across two separate documents, and confidently hallucinates a researcher's name. If the user asks *"How many 2024 papers cite `oa:W1001`?"*, Vector RAG guesses a number because top-$k$ retrieval cannot count!
2. **Write Failure (Agent Tool-Use Loop Drift):** You build an LLM agent that reads 200 paper abstracts and writes triples into your Knowledge Graph. You put an English rule in the system prompt (*"Only use `:authored`, `:fundedBy`, `:Work`, and `:Grant`"*) and validate each JSON tool call with **Pydantic**. By abstract #47:
   - The LLM invents `:wrote_paper` instead of `:authored`.
   - It passes `"NSF"` (a raw string) to `:fundedBy` instead of a `:Grant` IRI.
   - It accidentally tags an `:Institution` as a `:Work`!

**Why did the old way fail?**
- **English instructions are probabilistic:** In multi-turn agent loops, LLMs silently paraphrase predicates and forget constraints.
- **Pydantic only checks the door, not the ledger:** As UC Berkeley's Frank Coyle puts it: *"Pydantic at the door, Ontology at the ledger."* Pydantic verifies that *one JSON payload* has `title: str` and `year: int`. It has **zero awareness** of whether `:Work` and `:Grant` are disjoint, whether `:fundedBy` points to a `:Grant` IRI, or whether a predicate belongs to your ontology!

**Why the new way is better (Neurosymbolic AI):** You wrap the probabilistic LLM in a **deterministic symbolic guardrail**—using **GraphRAG** for exact multi-hop reads and **OWL 2 + SHACL (`pyshacl`)** for ledger-level writes, feeding exact SHACL violation messages back to the agent so it **self-corrects** before mutating production!

---

## 2. "Pydantic at the Door, Ontology at the Ledger"

| Guardrail Layer | What It Checks | What It Misses |
| :--- | :--- | :--- |
| **English System Prompt** | Soft guidance (*"Please use `:authored`"*) | Silently ignored or paraphrased (`:wrote_by`) in long agent loops |
| **Pydantic / JSON Schema** | Single-payload syntax (`year: int`, `title: str`) | Cross-entity relationships, disjoint classes, existing IRIs, global consistency |
| **OWL 2 + SHACL (`pyshacl`)** | **Ledger-level semantics:** closed predicate allowlists (`sh:closed`), IRI class targets (`sh:class :Grant`), disjointness (`owl:disjointWith`), cross-field rules (`sh:sparql`) | Needs a deterministic validator step (milliseconds in Python!) |

```mermaid
flowchart LR
    Q["User Question"] --> RET["1. GraphRAG Retrieval (Vector Anchor + 2-Hop Cypher/SPARQL Subgraph)"]
    RET --> LLM["2. Grounded LLM Answer (Cites Exact IRIs/DOIs)"]
    TXT["Unstructured Paper Abstract"] --> EXT["LLM Agent + Pydantic (Door Check)"]
    EXT --> SHACL["OWL + pyshacl Gate (Ledger Check)"]
    SHACL -->|"conforms == True"| KG["Production KG"]
    SHACL -->|"conforms == False (Feed SHACL Error Back!)"| EXT
```

### Vector-Only RAG vs. GraphRAG (Read Side)

| Dimension | **Vector-Only RAG** | **GraphRAG (Hybrid Vector + KG)** |
| :--- | :--- | :--- |
| **Multi-hop questions** | Fails when facts span 2+ documents | Traverses `Researcher -> Authorship -> Work -> Grant` in 1 query |
| **Aggregations ("How many...?")** | Hallucinates counts from top-$k$ chunks | Exact `COUNT(...)` via Cypher or SPARQL |
| **Explainability & Provenance** | Chunk ID | Exact entity IRIs, DOIs, and explicit graph paths |

---

## 3. Step-by-Step Python Demo: Agent Self-Correction Loop with `pyshacl`

Let's simulate an **LLM Agent Tool-Use Loop** extracting triples from an abstract.
- **Attempt 1 (Hallucinated / Drifted):** The agent outputs `:fundedBy "NSF"` (a literal string) and forgets `:title`.
- **Symbolic Guardrail (`pyshacl`):** Catches both errors and returns the exact `SH.ValidationResult` messages to the agent.
- **Attempt 2 (Self-Corrected):** The agent fixes `:fundedBy` to `oa:G_NSF_42` (`a :Grant`) and adds `:title`, passing the ledger gate!

```python
from rdflib import Graph, Literal, Namespace, RDF, RDFS, XSD
from rdflib.namespace import SH
from pyshacl import validate

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

SHAPES_TTL = """
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix sh:   <http://www.w3.org/ns/shacl#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

:WorkShape a sh:NodeShape ;
    sh:targetClass :Work ;
    sh:closed true ;
    sh:ignoredProperties ( rdf:type rdfs:label ) ;
    sh:property [ sh:path :title ; sh:minCount 1 ; sh:datatype xsd:string ; sh:message "Work needs :title (xsd:string)." ] ;
    sh:property [ sh:path :publicationYear ; sh:maxCount 1 ; sh:datatype xsd:integer ] ;
    sh:property [ sh:path :fundedBy ; sh:class :Grant ; sh:nodeKind sh:IRI ; sh:message ":fundedBy must point to a :Grant IRI." ] .
"""

ONT_TTL = """
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
:JournalArticle rdfs:subClassOf :Work .
"""


def check_agent_output(g: Graph) -> tuple[bool, list[str]]:
    conforms, results_g, _ = validate(
        g,
        shacl_graph=Graph().parse(data=SHAPES_TTL, format="turtle"),
        ont_graph=Graph().parse(data=ONT_TTL, format="turtle"),
        inference="rdfs",
    )
    errors = [
        f"{results_g.value(r, SH.resultPath)}: {results_g.value(r, SH.resultMessage)}"
        for r in results_g.subjects(None, SH.ValidationResult)
    ]
    return conforms, errors


# --- Attempt 1: Agent drifts (literal "NSF" + invented :wrote_paper predicate) ---
g_attempt1 = Graph()
w = OA.W9001
g_attempt1.add((w, RDF.type, ONTO.JournalArticle))
g_attempt1.add((w, ONTO.title, Literal("Neuro-Symbolic GraphRAG", datatype=XSD.string)))
g_attempt1.add((w, ONTO.fundedBy, Literal("NSF")))          # Bug 1: string instead of IRI!
g_attempt1.add((w, ONTO.wrote_paper, OA.ada))               # Bug 2: hallucinated predicate!

ok1, errs1 = check_agent_output(g_attempt1)
print("Attempt 1 conforms?", ok1)
for e in errs1:
    print("  Guardrail feedback ->", e)

# --- Attempt 2: Agent reads feedback and self-corrects ---
g_attempt2 = Graph()
g_attempt2.add((w, RDF.type, ONTO.JournalArticle))
g_attempt2.add((w, ONTO.title, Literal("Neuro-Symbolic GraphRAG", datatype=XSD.string)))
g_attempt2.add((OA.G_NSF_42, RDF.type, ONTO.Grant))
g_attempt2.add((w, ONTO.fundedBy, OA.G_NSF_42))

ok2, errs2 = check_agent_output(g_attempt2)
print("Attempt 2 conforms?", ok2, "| Errors:", errs2)
```

Notice how `sh:closed true` **caught the hallucinated `:wrote_paper` predicate**, while `sh:nodeKind sh:IRI` **caught `"NSF"`**—two bugs that English prompts and Pydantic JSON schemas regularly miss!

---

## 4. Safe Text-to-Cypher / Text-to-SPARQL for GraphRAG Reads

> [!WARNING]
> **Text-to-Cypher / Text-to-SPARQL Injection Guard:** If an LLM generates Cypher or SPARQL from user input:
> 1. **Always** run it on a **read-only** database role/endpoint (blocking `DELETE`, `DROP`, `INSERT`, `MERGE`, `SET`).
> 2. **Validate every predicate/label** in the generated query against your ontology allowlist (`ontologies/openalex-ontology.ttl`).
> 3. **Enforce timeouts and `LIMIT` bounds** so a bad generated query cannot trigger an unbounded Cartesian scan.

---

## 5. Common Mistakes & Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Free-form LLM triple extraction with no ontology** | 50 synonymous predicates (`:wrote`, `:authored_by`, `:isAuthorOf`) fragment your graph | Constrain prompts to `ontologies/openalex-ontology.ttl` and enforce `sh:closed true` in `pyshacl` |
| **Trusting Pydantic alone for agent writes** | Syntactically valid JSON creates dangling string references (`:fundedBy "NSF"`) | Pair Pydantic (door) with `pyshacl` + `ont_graph` (ledger) |
| **Stuffing 500 triples into the GraphRAG prompt** | Context window bloat and lost-in-the-middle hallucinations | Retrieve 1–2 hop neighborhoods ranked by relevance and format compactly |
| **Giving an LLM agent write-enabled SPARQL/Cypher** | Prompt injection can `DROP GRAPH` or `MATCH (n) DETACH DELETE n` | Use read-only endpoints for GraphRAG reads; route writes through validated Python tool calls |

---

## 6. Practice Exercises

### Easy: Why GraphRAG Beats Vector RAG Here
User asks: *"Count how many 2024 papers by MIT authors cite `oa:W1001`."* Why does GraphRAG answer accurately where Vector RAG fails?

<details>
<summary>Show Solution</summary>

Vector RAG only retrieves top-$k$ text chunks and cannot compute exact set intersections or global `COUNT` aggregations; GraphRAG translates the question into an exact Cypher/SPARQL query over `:Authorship` and `:cites`.

</details>

### Medium: Catching an LLM Extraction Hallucination
In Section 3 Attempt 1, which two SHACL features caught `"NSF"` and `:wrote_paper`?

<details>
<summary>Show Solution</summary>

1. `sh:nodeKind sh:IRI` (and `sh:class :Grant`) caught the literal `"NSF"`.
2. `sh:closed true` caught the unallowed predicate `:wrote_paper`.

</details>

### Hard: Agent Self-Correction Loop
Why is returning `errs1` back to the LLM better than silently dropping the entire extraction?

<details>
<summary>Show Solution</summary>

LLMs are very good at fixing specific, structured constraint errors (*"fundedBy must be a :Grant IRI; :wrote_paper is not allowed"*) on retry, turning a probabilistic extractor into a high-precision neurosymbolic pipeline.

</details>

### Architecture: 2-Minute Interview Answer
*"What does 'Pydantic at the door, Ontology at the ledger' mean for AI agents?"*

<details>
<summary>Show Solution</summary>

Pydantic validates the local JSON syntax of a single LLM tool call at the API boundary, but cannot enforce graph-wide semantics. An OWL 2 ontology + SHACL (`pyshacl`) gate validates the ledger state—enforcing predicate allowlists, IRI class targets, disjointness, and cross-entity consistency—and feeds structured violations back to the agent before committing writes.

</details>

---

## Summary
- **GraphRAG** anchors LLM reasoning in exact multi-hop KG subgraphs and exact aggregations.
- **Neurosymbolic Guardrails ("Pydantic at the door, Ontology at the ledger")** pair `ontologies/openalex-ontology.ttl` with **`pyshacl`** (`sh:closed true`, `sh:nodeKind sh:IRI`, `ont_graph`) so LLM agents self-correct before corrupting your graph.

## Glossary
- **GraphRAG:** Retrieval-Augmented Generation that retrieves structured subgraphs (via Cypher/SPARQL or hybrid vector+graph search) to ground LLM responses.
- **Neurosymbolic AI:** Combining probabilistic neural models (LLMs/KGEs) with deterministic symbolic guardrails (OWL 2 ontologies, SHACL validators, SPARQL/Cypher engines).
- **Schema-Constrained Extraction:** Restricting LLM entity/relation extraction to an explicit ontology's classes and predicates, validated by SHACL before ingestion.

## Next Lesson
In [Lesson 8.5: Production KG Operations (Versioning, Provenance & CI/CD)](../05-production-ops-versioning-and-governance/README.md), we cover ontology semantic versioning, **PROV-O** data lineage, and automated CI/CD quality gates.

## Further Reading
- [Neo4j Cypher Manual](https://neo4j.com/docs/cypher-manual/current/)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
