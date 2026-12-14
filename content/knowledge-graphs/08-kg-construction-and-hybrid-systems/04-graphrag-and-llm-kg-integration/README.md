# 8.4 · GraphRAG, Agentic Guardrails & LLM-to-KG Integration

<!-- hero: hld -->
**Track 08: KG Construction & Hybrid Systems · Lesson 4 of 6** · Prerequisites: Modules 3, 5, 6, 7 · Estimated Reading Time: 55 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Vector-only RAG fails on multi-hop joins and aggregations.** Top-$k$ chunk retrieval cannot traverse `Researcher -> Authorship -> Work -> Grant` or compute exact `COUNT(...)` queries; GraphRAG grounds answers in deterministic Cypher/SPARQL subgraphs.
> 2. **English system prompts drift in agent loops.** Over dozens of tool calls, LLMs invent predicates (`:wrote_paper`) and pass raw strings (`"NSF"`) instead of IRIs.
> 3. **"Pydantic at the door, Ontology at the ledger."** Pydantic validates single-payload JSON syntax, but only OWL 2 + SHACL (`pyshacl`) enforces closed predicate allowlists (`sh:closed true`), IRI class targets (`sh:class :Grant`), and global consistency.
> 4. **Feed SHACL errors back to the agent for self-correction.** Returning structured `SH.ValidationResult` messages turns a probabilistic extractor into a high-precision neurosymbolic loop.
> 5. **Lock down Text-to-Cypher and Text-to-SPARQL.** Always execute LLM-generated queries on read-only endpoints, validate predicates/labels against your ontology allowlist, and enforce timeouts and `LIMIT` bounds.

---

## Roadmap

Combining Large Language Models with Knowledge Graphs solves both LLM hallucinations on structured reads and schema drift on agentic writes.

After this lecture you will be able to:
- Contrast **Vector-Only RAG** with **GraphRAG** for multi-hop reasoning, exact aggregations, and provenance.
- Implement the **"Pydantic at the door, Ontology at the ledger"** pattern using `pyshacl` (`sh:closed true`, `sh:nodeKind sh:IRI`, `ont_graph`).
- Build an agentic self-correction loop that feeds `SH.ValidationResult` errors back to the LLM before committing writes.
- Secure Text-to-Cypher and Text-to-SPARQL endpoints against injection and unbounded scans.

> [!key]
> Use GraphRAG for exact multi-hop reads and aggregations, and pair Pydantic syntax checks with a `pyshacl` + `ont_graph` ledger gate so LLM extraction agents self-correct before mutating your Knowledge Graph.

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
flowchart TD
    Q["User Question"] --> RET["1. GraphRAG Retrieval<br/>(Vector + 2-Hop Subgraph)"]
    RET --> LLM["2. Grounded LLM Answer<br/>(Cites IRIs/DOIs)"]
    TXT["Paper Abstract"] --> EXT["LLM Agent + Pydantic<br/>(Door Check)"]
    EXT --> SHACL["OWL + pyshacl Gate<br/>(Ledger Check)"]
    SHACL -->|"conforms == True"| KG["Production KG"]
    SHACL -->|"conforms == False<br/>(Feed Error Back)"| EXT
```

<!-- play: kg-graphrag-pipeline -->

### Vector-Only RAG vs. GraphRAG (Read Side)

| Dimension | **Vector-Only RAG** | **GraphRAG (Hybrid Vector + KG)** |
| :--- | :--- | :--- |
| **Multi-hop questions** | Fails when facts span 2+ documents | Traverses `Researcher -> Authorship -> Work -> Grant` in 1 query |
| **Aggregations ("How many...?")** | Hallucinates counts from top-$k$ chunks | Exact `COUNT(...)` via Cypher or SPARQL |
| **Explainability & Provenance** | Chunk ID | Exact entity IRIs, DOIs, and explicit graph paths |

> [!model]
> Think of **"Pydantic at the door, Ontology at the ledger"** like a bank vault: **Pydantic** is the lobby receptionist checking that your deposit slip has a name and an amount (local JSON syntax), while **OWL + SHACL** is the vault ledger verifying that the account ID actually exists, belongs to the right class (`:Grant`), and obeys accounting rules before any balance changes.

> [!pitfall]
> **Stuffing 500 raw triples into the GraphRAG prompt or granting write-enabled SPARQL/Cypher.** Unbounded subgraphs blow up context windows and trigger lost-in-the-middle hallucinations, while write-enabled Text-to-Cypher exposes your graph to prompt-injected `DETACH DELETE`. Always retrieve compact 1–2 hop neighborhoods on read-only endpoints.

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

## Practice Labs & Active Recall

### Lab 1: Hybrid GraphRAG 2-Hop Retrieval vs. Vector-Only RAG
> [!exercise]
> **Goal:** Given a user query *"Which MIT researchers co-authored 2024 papers funded by NSF?"*, write a parameterized read-only Cypher query that traverses the 2-hop subgraph (`Institution <-[:AFFILIATED_WITH]- Author -[:AUTHORED]-> Work -[:FUNDED_BY]-> Grant`) and returns deterministic provenance (`work.doi`, `author.orcid`).
>
> **Concrete Input:**
> - Graph nodes: `(:Institution {id: "MIT"})`, `(:Author {id: "A1", name: "Ada Lovelace"})`, `(:Work {id: "W1001", year: 2024, doi: "10.1000/a"})`, `(:Grant {funder: "NSF", id: "G42"})`
>
> **Expected Output:**
> ```json
> [{"author": "Ada Lovelace", "work_id": "W1001", "doi": "10.1000/a", "grant": "G42"}]
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> MATCH (i:Institution {id: $inst})<-[:AFFILIATED_WITH]-(a:Author)-[:AUTHORED]->(w:Work)-[:FUNDED_BY]->(g:Grant {funder: $funder})
> WHERE w.year = $year
> RETURN a.name AS author, w.id AS work_id, w.doi AS doi, g.id AS grant
> ORDER BY w.id
> LIMIT 25
> ```
> **Why it works:** Vector-only RAG embeds the question and retrieves isolated chunks mentioning `"MIT"` or `"NSF"`, missing the join across `Author -> Work -> Grant`. The GraphRAG traversal resolves the exact multi-hop intersection in 1 query with verifiable DOIs.
>
> </details>

### Lab 2: Neurosymbolic Self-Correction Loop with `pyshacl`
> [!exercise]
> **Goal:** Run an LLM extraction payload through `check_agent_output(g)` where the agent drifts on Attempt 1 (using `:wrote_paper` and literal `"NSF"`), extract the `SH.ValidationResult` strings, and verify Attempt 2 passes `sh:closed true` + `sh:nodeKind sh:IRI`.
>
> **Concrete Input (Attempt 1):**
> ```turtle
> oa:W9002 a :JournalArticle ; :title "GraphRAG Ops" ; :wrote_paper oa:A1 ; :fundedBy "NSF" .
> ```
>
> **Expected Output:**
> - Attempt 1: `conforms=False`, 2 feedback messages (`:wrote_paper` blocked by `sh:closed true`; `"NSF"` blocked by `sh:nodeKind sh:IRI` / `sh:class :Grant`)
> - Attempt 2 (after agent replaces `:wrote_paper` -> `:authoredBy` or `:Authorship`, and `"NSF"` -> `oa:G_NSF_42 a :Grant`): `conforms=True, errors=[]`
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> # Attempt 1 fails because :WorkShape sets sh:closed true (rejecting :wrote_paper)
> # and :fundedBy requires sh:nodeKind sh:IRI + sh:class :Grant (rejecting "NSF").
> # Returning `errors` to the LLM lets it rewrite the JSON/RDF tool call to match the ontology.
> ```
> **Why it works:** Pydantic only checks local JSON types (`str`, `int`), whereas `pyshacl` + `ont_graph` enforces ledger-wide predicate allowlists and IRI class targets before any triple mutates the KG.
>
> </details>

### Spot the Bug: Vector-Only RAG Missing 2nd Hop & Unbounded Text-to-Cypher
> [!exercise]
> **Find the 2 bugs** in this GraphRAG endpoint:
> ```python
> def answer_question(user_q: str, driver):
>     cypher = llm.generate(f"Write Cypher to answer: {user_q}")
>     # Bug 1: executes directly on read-write admin driver with no validation!
>     records, _, _ = driver.execute_query(cypher)
>     # Bug 2: dumps all raw records into prompt without hop/row cap
>     return llm.generate(f"Answer {user_q} using {records}")
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (Unvalidated read-write Text-to-Cypher):** A prompt-injected or buggy query can run `MATCH (n) DETACH DELETE n` or trigger an unbounded Cartesian scan. **Fix:** Run on a **read-only** Neo4j user/routing (`RoutingControl.READ`), validate all labels/relationship types against an ontology allowlist, and enforce `LIMIT` + transaction timeout.
> 2. **Bug 2 (Unbounded context stuffing):** Dumping 500+ raw records into the LLM prompt triggers lost-in-the-middle hallucinations and token-limit errors. **Fix:** Cap retrieval to compact 1–2 hop neighborhoods (top-25 ranked paths) with explicit provenance IDs.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale (5M works, 25M triples, 200 concurrent GraphRAG users):
- **Unbounded 3-hop `MATCH` explosion:** A single unindexed or hub-node 3-hop Cypher query on a paper with 5,000 citations can expand $5,000 \times 50 = 250,000$ paths, saturating Neo4j heap and timing out at >10 seconds.
- **LLM retry storm on SHACL errors:** If 50 extraction workers each retry 5 times on complex SHACL failures, LLM token cost and latency spike 5x.
- **Production trace:** Vector ANN pre-filters to top-10 seed nodes (<12 ms) -> bounded 1–2 hop Cypher with `LIMIT 25` and 2s timeout (<25 ms) -> compact 1,200-token context to LLM (~600 ms). On the write path, capping SHACL self-correction at 2 retries routes persistent failures to `dead_letter.ttl` (<3% rate).

```mermaid
sequenceDiagram
    participant U as User / Agent
    participant V as Vector Index (Top-10)
    participant G as Read-Only Neo4j (<=2 Hops)
    participant L as LLM + pyshacl Gate
    U->>V: Embed question (<12 ms)
    V-->>G: Seed IRIs (oa:W1001...)
    G-->>L: Compact subgraph (LIMIT 25, <25 ms)
    L-->>U: Grounded answer + DOIs
```

### When to Use vs. When NOT to Use This Pattern
| Scenario | Use GraphRAG + SHACL Gate? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Multi-hop questions & exact aggregations (`COUNT`, intersections)** | **Yes** | Subgraph traversals + Cypher/SPARQL eliminate counting hallucinations. |
| **Autonomous LLM-to-KG extraction pipelines** | **Yes** | `pyshacl` (`sh:closed true`) catches predicate drift and string-for-IRI bugs. |
| **Purely unstructured document Q&A ("Summarize this PDF")** | **No** | Standard Vector RAG is simpler and faster when no entity/relation joins are needed. |
| **Write-enabled Text-to-Cypher exposed to untrusted user prompts** | **No (anti-pattern)** | Prompt injection can execute `DETACH DELETE`; always use read-only roles + allowlists. |

### Explain Out Loud in 60s (Active Recall)
1. **What does "Pydantic at the door, Ontology at the ledger" mean?**
   <details><summary>Model Answer</summary>Pydantic validates the local JSON syntax of a single LLM tool call, while OWL 2 + SHACL (`pyshacl`) validates graph-wide semantics—closed predicate allowlists, IRI class targets, and disjointness—before mutating the KG.</details>
2. **Why does Vector-Only RAG fail on "How many 2024 papers by MIT authors cite `oa:W1001`?"**
   <details><summary>Model Answer</summary>Top-$k$ vector retrieval only fetches a fixed slice of similar text chunks; it cannot perform global `COUNT` aggregations or exact multi-hop joins across `Author -> Work -> Citation`.</details>
3. **What are the three mandatory guardrails for Text-to-Cypher in production?**
   <details><summary>Model Answer</summary>Execute on a read-only database role, validate every label and relationship type against an ontology allowlist, and enforce query timeouts plus `LIMIT` bounds.</details>

---

## Quiz

1. Why does GraphRAG outperform Vector-Only RAG on *"How many 2024 papers by MIT authors cite `oa:W1001`?"*?
   - A) Top-$k$ chunk retrieval cannot compute exact set intersections or global `COUNT` aggregations, whereas GraphRAG runs an exact Cypher/SPARQL query
   - B) Vector RAG cannot embed the year 2024
   - C) GraphRAG compresses all PDFs into a single vector
2. Which two SHACL features in `WorkShape` caught `"NSF"` and `:wrote_paper` in Attempt 1?
   - A) `sh:nodeKind sh:IRI` / `sh:class :Grant` caught `"NSF"`, and `sh:closed true` caught `:wrote_paper`
   - B) `sh:minLength` and `sh:pattern`
   - C) `owl:sameAs` and `rdfs:label`
3. What is the safest way to execute LLM-generated Cypher or SPARQL for GraphRAG reads?
   - A) Run on a read-only role/endpoint, validate labels/predicates against the ontology allowlist, and enforce timeouts + `LIMIT`
   - B) Run with admin credentials so `MERGE` works if a node is missing
   - C) Disable query timeouts for complex multi-hop questions

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-graphrag-llm/)

---

## Interview questions

> [!interview]
> What does "Pydantic at the door, Ontology at the ledger" mean when building LLM-to-KG extraction agents?

<details><summary>What a strong answer covers</summary>

- **Pydantic at the door:** Validates the local JSON structure of a single tool call (`title: str`, `year: int`), but has no knowledge of ontology predicates, class disjointness, or whether an entity IRI exists.
- **Ontology at the ledger:** OWL 2 + SHACL (`pyshacl` with `sh:closed true`, `sh:nodeKind sh:IRI`, `sh:class`, and `ont_graph`) validates graph-wide semantics before any triple enters production.
- **Self-correction:** Structured `SH.ValidationResult` errors are fed back to the agent so it fixes drifted predicates or literal references on retry.

</details>

> [!interview]
> When does Vector-Only RAG break down, and how does GraphRAG fix it?

<details><summary>What a strong answer covers</summary>

- **Multi-hop reasoning:** Vector RAG retrieves isolated text chunks and misses facts split across `Researcher -> Authorship -> Work -> Grant`.
- **Exact aggregations:** Top-$k$ retrieval cannot count (`COUNT`), sum, or intersect sets accurately.
- **Provenance:** GraphRAG returns deterministic entity IRIs, DOIs, and explicit graph paths alongside compact 1–2 hop subgraphs.

</details>

> [!interview]
> How do you secure a Text-to-Cypher or Text-to-SPARQL interface in production?

<details><summary>What a strong answer covers</summary>

- Execute queries strictly against a **read-only** database role/endpoint (blocking `DELETE`, `DROP`, `INSERT`, `MERGE`, `SET`).
- Parse and validate all predicates/labels against the explicit ontology allowlist (`ontologies/openalex-ontology.ttl`).
- Enforce query timeouts and `LIMIT` bounds to prevent prompt-injected or accidental Cartesian explosions.

</details>

---

> [!cheatsheet] GraphRAG & Agentic Guardrails — Master Cheat Sheet
> ### 1. Read Side (GraphRAG) vs. Write Side (Neurosymbolic Gate)
> - **GraphRAG Reads:** Hybrid vector + 1–2 hop subgraph retrieval; exact `COUNT`/joins via Cypher or SPARQL; cite IRIs and DOIs.
> - **Agentic Writes:** Pydantic (JSON syntax) + `pyshacl` (`sh:closed true`, `sh:nodeKind sh:IRI`, `ont_graph`) → feed `SH.ValidationResult` back on failure.
>
> ### 2. Text-to-Query Security
> - **Read-Only Role:** Block all write/DDL clauses (`DELETE`, `DROP`, `MERGE`, `SET`, `INSERT`).
> - **Allowlist & Bounds:** Validate predicates/labels against ontology + enforce timeouts and `LIMIT`.
>
> ### 3. Production Checklist
> - [ ] LLM extraction writes are gated by `pyshacl` with `sh:closed true` and `ont_graph`
> - [ ] Validation errors are returned to the agent for structured self-correction
> - [ ] Text-to-Cypher / Text-to-SPARQL runs on a read-only endpoint with timeouts and `LIMIT`
> - [ ] GraphRAG prompts receive compact 1–2 hop neighborhoods rather than raw 500-triple dumps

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
