# 1.4 · Knowledge Representation Fundamentals: Assertions, Schemas, and Semantics

<!-- hero: hld -->
**Track 01: Foundations of Graphs & Knowledge Representation · Lesson 4 of 6** · Prerequisites: [Lesson 1.3: The Semantic Spectrum](../03-taxonomy-thesaurus-ontology-kg/README.md)

> [!sixty]
> 1. **Knowledge Representation splits into TBox and ABox.** The **TBox** (Terminological Box) defines classes, properties, and rules; the **ABox** (Assertional Box) stores facts about specific individuals.
> 2. **TBox is small and versioned; ABox is large and continuous.** TBox axioms (`JournalArticle subClassOf Work`) evolve carefully via releases, while ABox facts (`oa:W123 a :JournalArticle`) stream in from ETL and APIs.
> 3. **Explicit semantics beat implicit JSON keys.** Binding `"creator"` to a shared IRI or TBox property lets independent teams merge graphs without guessing key equivalence.
> 4. **Keep TBox and ABox physically separated.** Store TBox schemas in `ontologies/` and ABox instance data in `data/` so ontologies remain reusable and testable.
> 5. **TBox rules drive automated type inference.** Walking `rdfs:subClassOf` chains in Python (or HermiT) infers implicit superclasses (`oa:ada` is both `Researcher` and `Agent`).

When a developer writes `{"type": "Paper", "creator": "Ada"}` in JSON, a human knows what `"creator"` means—but Python only sees a string key. Unless you also declare *what* a `Paper` is, *who* can be a `creator`, and whether `creator` means the same thing as `author`, two teams will inevitably invent incompatible keys (`author_id`, `writtenBy`, `creator`).

**Knowledge Representation (KR)** solves this by separating **terminological rules (TBox)** from **instance facts (ABox)** and giving every symbol explicit, machine-readable **semantics**.

---

## Roadmap

After this lesson, you will be able to:
- Differentiate **ABox** (instance facts) from **TBox** (schema/rules).
- Explain how explicit semantics enable machine interoperability across independent teams.
- Implement TBox-driven subclass type inference in Python.

> [!key]
> Separate **TBox** (the small, versioned schema/rulebook) from **ABox** (the large, continuously updated instance facts) and bind terms to explicit IRIs so machines can integrate graphs unambiguously.

---

## Core Concepts

### 1. TBox (Terminological Box)
- **Formal Definition (Description Logics):** The **TBox** contains intensional knowledge—definitions of classes (concepts), properties (roles), and general axioms governing a domain.
- **Plain-English Explanation:** The **rulebook / schema** of your Knowledge Graph (e.g., *"Every `JournalArticle` is a `Work`"* or *"`:authored` connects an `:Agent` to a `:Work`"*).
- **Analogy:** The **TBox** is the SQL `CREATE TABLE` DDL + business rules, or Python `class` definitions.

### 2. ABox (Assertional Box)
- **Formal Definition (Description Logics):** The **ABox** contains extensional knowledge—assertions about specific named individuals and their relationships.
- **Plain-English Explanation:** The **data / facts** (e.g., *"`oa:ada` is a `:Researcher`"* and *"`oa:ada` `:authored` `oa:paper_1`"*).
- **Analogy:** The **ABox** is the `INSERT INTO` rows, or Python object instances.

### 3. Explicit Semantics & Interoperability
- **Plain-English Explanation:** In traditional APIs, meaning is **implicit** (buried in Python code or developer memory). With **explicit semantics** (shared IRIs + TBox axioms), two independent systems can merge graphs without guessing whether `"creator"` and `"authored"` mean the same thing.

> [!model]
> **TBox vs. ABox Mental Model:** Think of **TBox** as your SQL `CREATE TABLE` DDL + type constraints (small, carefully versioned) and **ABox** as the `INSERT INTO` rows (large, continuously arriving). Unlike SQL DDL, TBox axioms also *infer* new facts automatically.

> [!pitfall]
> **Implicit Keys & Mixed Layers:** Mixing TBox axioms and ABox facts in ad-hoc JSON blobs—or assuming `"creator"` is self-explanatory without binding it to a standard vocabulary (`dcterms:creator`, `schema:author`)—breaks cross-team graph merging.

---

## TBox vs. ABox Summary

| Aspect | TBox (Schema / Rules) | ABox (Instance Assertions) |
| :--- | :--- | :--- |
| **Role** | Vocabulary & constraints | Facts about specific entities |
| **Size** | Small (dozens to thousands of axioms) | Large (thousands to billions of facts) |
| **Change Frequency** | Evolves carefully via versioned releases | Updated continuously by ETL / APIs |
| **OpenAlex Example** | `:JournalArticle rdfs:subClassOf :Work` | `oa:W123 a :JournalArticle` |

---

## Visual Diagram

```mermaid
flowchart TB
  subgraph TBox["TBox (Rules & Vocabulary)"]
    R["Researcher ⊑ Agent"]
    W["JournalArticle ⊑ Work"]
    P["authored (Agent → Work)"]
  end
  subgraph ABox["ABox (Instance Facts)"]
    direction LR
    A["oa:ada<br/>(Researcher)"] -->|"authored"| P1["oa:paper_1<br/>(JournalArticle)"]
  end
  TBox -.->|"Governs & Infers Types"| ABox
```

*Caption: The TBox defines classes and properties; the ABox asserts facts about individuals governed by that TBox.*

---

## Hands-On Walkthrough: Separate TBox and ABox in Python

Create `src/m1_tbox_abox.py` to model TBox rules separately from ABox assertions and compute implicit types:

```python
TBOX_SUBCLASS = {
    "Researcher": "Agent",
    "JournalArticle": "Work",
}

ABOX_TYPES = {
    "oa:ada": {"Researcher"},
    "oa:paper_1": {"JournalArticle"},
}


def infer_all_types(entity: str) -> set[str]:
    types = set(ABOX_TYPES.get(entity, set()))
    queue = list(types)
    while queue:
        cls = queue.pop()
        parent = TBOX_SUBCLASS.get(cls)
        if parent and parent not in types:
            types.add(parent)
            queue.append(parent)
    return types


if __name__ == "__main__":
    print("oa:ada inferred types:    ", sorted(infer_all_types("oa:ada")))
    print("oa:paper_1 inferred types:", sorted(infer_all_types("oa:paper_1")))
```

**Expected Output:**
```text
oa:ada inferred types:     ['Agent', 'Researcher']
oa:paper_1 inferred types: ['JournalArticle', 'Work']
```

---

## Common Mistakes

1. **Mistake:** Mixing schema definitions and instance data without clear separation.
   - **Fix:** Keep ontology/TBox files (`ontologies/`) separate from instance/ABox data (`data/`).
2. **Mistake:** Assuming column names like `creator` are self-explanatory across teams.
   - **Fix:** Bind terms to explicit TBox definitions or standard vocabularies (`dcterms:creator`, `schema:author`).

---

## Practice Exercises

### Easy: Label TBox vs. ABox
Label each statement as **TBox** or **ABox**: (1) `City rdfs:subClassOf Place`, (2) `Berlin a City`, (3) `bornIn rdfs:domain Person`.

<details>
<summary>Show Solution</summary>

1. TBox · 2. ABox · 3. TBox

</details>

### Medium: Multi-Level TBox Inference
Extend `TBOX_SUBCLASS` with `"Professor": "Researcher"` and `"Preprint": "Work"`, and verify `infer_all_types` returns all ancestors.

<details>
<summary>Show Solution</summary>

Adding `"Professor": "Researcher"` causes `oa:prof_x` (typed as `Professor`) to infer `['Agent', 'Professor', 'Researcher']`.

</details>

### Challenging: Property Equivalence
Add a TBox mapping `EQUIVALENT_PROPS = {"creator": "authored"}` and normalize raw ABox triples `(s, p, o)` into canonical TBox predicates.

<details>
<summary>Show Solution</summary>

```python
EQUIV = {"creator": "authored", "wrote": "authored"}
raw = [("oa:ada", "creator", "oa:paper_1")]
canonical = [(s, EQUIV.get(p, p), o) for s, p, o in raw]
print(canonical)  # [('oa:ada', 'authored', 'oa:paper_1')]
```

</details>

---

## Practice Labs & Active Recall

### TBox Reasoning vs. ABox Ingestion Pipeline

```mermaid
flowchart LR
  TTL["ontologies/schema.ttl<br/>(TBox: Small, Versioned)"] --> ENG["Reasoner / Query Engine"]
  ETL["data/openalex_slice.jsonl<br/>(ABox: Large, Continuous)"] --> ENG
  ENG --> OUT["Materialized / Inferred View<br/>(oa:ada a :Researcher, :Agent)"]
```

*Caption: Keeping the small, versioned TBox separate from high-volume ABox ETL lets engines combine schema rules with instance facts cleanly.*

### In-Page Guided Labs

> [!exercise] Lab 1: Multi-Parent TBox Inference (`rdfs:subClassOf` DAG)
> **Goal:** Upgrade `infer_all_types()` in `src/m1_tbox_abox.py` to support **multiple** superclasses per class (e.g., `Researcher` is a subclass of both `Agent` and `Person`) and verify cycle safety.
>
> **Input:** `TBOX_PARENTS = {"Researcher": ["Agent", "Person"], "Agent": ["Thing"], "Person": ["Thing"]}` and `ABOX_TYPES = {"oa:ada": {"Researcher"}}`.
>
> **Expected Output:**
> ```text
> oa:ada inferred types: ['Agent', 'Person', 'Researcher', 'Thing']
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Change `TBOX_SUBCLASS` values from `str` to `list[str]`:
>    ```python
>    TBOX_PARENTS = {
>        "Researcher": ["Agent", "Person"],
>        "Agent": ["Thing"],
>        "Person": ["Thing"],
>    }
>    ABOX_TYPES = {"oa:ada": {"Researcher"}}
>
>    def infer_all_types(entity: str) -> set[str]:
>        types = set(ABOX_TYPES.get(entity, set()))
>        queue = list(types)
>        while queue:
>            cls = queue.pop()
>            for parent in TBOX_PARENTS.get(cls, []):
>                if parent not in types:
>                    types.add(parent)
>                    queue.append(parent)
>        return types
>    ```
> 2. **Why it works:** Checking `if parent not in types:` guarantees termination even in diamond hierarchies (`Agent` and `Person` both pointing to `Thing`) or accidental cycles.
>
> </details>

> [!exercise] Lab 2: Unify Two Incompatible JSON Payloads Using Explicit TBox Mapping
> **Goal:** Merge two external records—one using `"creator"` and one using `"writtenBy"`—into canonical `:authored` triples using a TBox property-equivalence map.
>
> **Input:**
> - Source 1: `("oa:ada", "creator", "oa:paper_1")`
> - Source 2: `("oa:bo", "writtenBy", "oa:paper_2")`
>
> **Expected Output:**
> ```text
> [('oa:ada', 'https://kg.example.org/openalex/ontology#authored', 'oa:paper_1'),
>  ('oa:bo', 'https://kg.example.org/openalex/ontology#authored', 'oa:paper_2')]
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Map local JSON keys to canonical TBox IRIs:
>    ```python
>    ONTO = "https://kg.example.org/openalex/ontology#"
>    PROP_MAP = {"creator": f"{ONTO}authored", "writtenBy": f"{ONTO}authored"}
>    raw = [("oa:ada", "creator", "oa:paper_1"), ("oa:bo", "writtenBy", "oa:paper_2")]
>    unified = [(s, PROP_MAP.get(p, p), o) for s, p, o in raw]
>    ```
> 2. **Why it works:** Binding ambiguous local keys to a shared TBox IRI eliminates downstream query branching (`WHERE p = 'creator' OR p = 'writtenBy'`).
>
> </details>

### Spot the Bug Challenge

Diagnose what is wrong with this Knowledge Graph loader that mixes TBox and ABox updates on every incoming record:

```python
def ingest_record(record: dict, tx) -> None:
    label = record["type"]  # e.g. "JournalArticle" or user-supplied "journal_article"
    tx.run(f"MERGE (n:{label} {{id: $id}})", id=record["id"])
    # Also tries to dynamically add a new subclass rule per row without validation
    tx.run("MERGE (c:Class {name: $c}) MERGE (p:Class {name: 'Work'}) MERGE (c)-[:SUBCLASS_OF]->(p)", c=label)
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug 1 (Uncontrolled TBox mutation from raw ABox input):** Every typo in `record["type"]` (`"journal_article"`, `"JournalArticle"`, `"Article"`) silently creates a brand-new TBox class node and Neo4j label!
2. **Bug 2 (Cypher injection via dynamic label):** Interpolating `record["type"]` directly into `:{label}` allows Cypher injection if input is untrusted.
3. **Fix:** Validate `record["type"]` against an allowlisted, versioned TBox vocabulary (or SHACL shape) *before* ingesting ABox nodes, and keep TBox definitions in `ontologies/*.ttl` under Git review.

</details>

### What Breaks at 10x Scale? & Trace

Suppose your ABox grows **10x** from **100k entities** to **1M+ entities** (10M+ triples) across 5 data sources without TBox/ABox separation or canonical IRIs:

1. **Predicate & Label Proliferation:** 5 teams invent 5 synonym keys (`creator`, `author`, `writtenBy`, `authored_by`, `lead_author`). Every SPARQL/Cypher query must now union 5 patterns, and GraphRAG text-to-Cypher LLMs guess the wrong predicate 40% of the time.
2. **Materialization Bloat:** If you naively materialize every inferred `owl:Thing` and ancestor `rdf:type` triple into the ABox for 1M entities × 5 ancestors, you add **5M extra triples** to every bulk load.
3. **Trace:** `5 Sources + Implicit Keys -> 5x Predicate Variants -> Fragile Queries & LLM Hallucinations -> Fix with Versioned TBox + Canonical IRIs`.

### When to Use vs. When NOT to Use Formal TBox/ABox Separation

| Scenario | Use Explicit TBox + ABox? | Better Alternative / Anti-Pattern |
| :--- | :--- | :--- |
| Multi-source KG integration, shared domain semantics, GraphRAG | **Yes** — versioned TBox in `ontologies/`, ABox in `data/` | **Anti-pattern:** Letting raw ETL invent new classes/predicates per row |
| Single-service internal prototype with 1 table and 0 external consumers | **Keep it lightweight** (simple Python dataclass/SQL table) | Full OWL TBox ceremony is overkill |
| Closed-world validation ("every `Work` must have a `title`") | **Use SHACL alongside TBox** | **Anti-pattern:** Expecting OWL TBox `rdfs:domain` to reject missing fields |

### Explain Out Loud in 60s (Active Recall)

1. **How do TBox and ABox differ in purpose, size, and change frequency?**
   <details>
   <summary>Model Answer</summary>

   The **TBox** is the small, versioned schema/rulebook (classes, properties, subclass axioms) that changes deliberately via releases. The **ABox** is the large, continuously updated set of instance facts (`oa:ada a :Researcher`) ingested by ETL pipelines.
   </details>

2. **Why is `"creator"` in JSON considered *implicit* semantics, and how do Knowledge Graphs make it *explicit*?**
   <details>
   <summary>Model Answer</summary>

   `"creator"` in JSON is just an ambiguous string key whose meaning lives in developer memory. A KG binds it to a global IRI (like `dcterms:creator` or `:authored`) with declared domain, range, and equivalence axioms so any tool can merge it unambiguously.
   </details>

3. **What happens if you let ABox ETL pipelines dynamically mint new TBox classes from uncleaned strings?**
   <details>
   <summary>Model Answer</summary>

   Typos and casing variants (`"JournalArticle"`, `"journal_article"`) pollute the schema with duplicate classes and labels, breaking queries and LLM Cypher generation.
   </details>

---

## Interview questions

> [!interview]
> **What is the difference between TBox and ABox in Knowledge Representation?**  
> The **TBox** (Terminological Box) contains intensional schema knowledge—class definitions, subclass hierarchies, property domains/ranges, and logical axioms. The **ABox** (Assertional Box) contains extensional facts about specific named individuals (`oa:ada a :Researcher`).

> [!interview]
> **Why should TBox and ABox be stored and versioned separately?**  
> The TBox is small and evolves deliberately through versioned ontology releases, whereas the ABox can hold millions or billions of facts updated continuously by ETL pipelines. Separating them keeps the ontology reusable across datasets and lets CI validate schemas independently.

> [!interview]
> **How do explicit semantics solve schema collisions like `"creator"` vs. `"writtenBy"` when merging two datasets?**  
> Instead of relying on implicit local JSON keys, explicit semantics bind each predicate to a shared IRI or declare TBox property equivalence (`owl:equivalentProperty`), allowing automated pipelines and reasoners to unify facts without brittle custom glue code.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Knowledge Representation Fundamentals Quiz](/practice/quizzes/kg-knowledge-representation-fundamentals/).

<details>
<summary><strong>1. What belongs in the TBox?</strong></summary>

Class hierarchies, property definitions, and domain axioms (`JournalArticle rdfs:subClassOf Work`).
</details>

<details>
<summary><strong>2. What belongs in the ABox?</strong></summary>

Assertions about specific named individuals (`oa:ada a :Researcher`).
</details>

<details>
<summary><strong>3. Why does explicit semantics matter for merging two datasets?</strong></summary>

Shared IRIs and TBox axioms prevent ambiguous key collisions (`creator` vs. `author`).
</details>

<details>
<summary><strong>4. In <code>oa:ada a :Researcher</code>, <code>oa:ada</code> is part of the:</strong></summary>

**ABox** — it is an assertion about a specific individual.
</details>

<details>
<summary><strong>5. Which changes more frequently in a live production KG?</strong></summary>

The **ABox** — new facts and entities arrive continuously while the TBox evolves carefully.
</details>

---

> [!cheatsheet] TBox, ABox & Explicit Semantics — Master Cheat Sheet
> ### 1. TBox vs. ABox
> - **TBox (Terminological):** Classes, `rdfs:subClassOf`, `rdfs:domain`/`range`, `owl:disjointWith` (small, versioned in `ontologies/`).
> - **ABox (Assertional):** `rdf:type` and relationship assertions on individuals (large, stored in `data/` / triple store).
>
> ### 2. Interoperability
> - Bind ambiguous keys (`creator`, `writtenBy`) to explicit IRIs (`dcterms:creator`, `schema:author`) or TBox equivalence rules.
>
> ### 3. KR Checklist
> - [ ] TBox files kept separate from ABox data files
> - [ ] Subclass inference (`infer_all_types`) tested in `src/m1_tbox_abox.py`
> - [ ] Standard vocabularies reused where possible before minting custom predicates

---

## Guided Project Update
- **Added:** `src/m1_tbox_abox.py` demonstrating TBox/ABox separation and multi-hop class inference.

---

## Summary
1. **TBox** = schema, classes, properties, and rules.
2. **ABox** = assertions about specific individuals.
3. Separating TBox from ABox keeps ontologies reusable and cleanly versioned.
4. **Explicit semantics** allow machines and independent teams to integrate graphs reliably.
5. Even a 10-line Python script can demonstrate TBox-driven type inference.

---

## Glossary
- **TBox (Terminological Box):** The schema/ontology layer containing class definitions, property definitions, and domain axioms.
- **ABox (Assertional Box):** The data layer containing facts and assertions about specific individuals.
- **Explicit Semantics:** Representing the formal meaning of terms and relationships directly in machine-processable schemas/IRIs rather than implicit code.

---

## Next Lesson
In [Lesson 1.5: Industry Applications and Realistic Boundaries of Knowledge Graphs](../05-industry-applications-and-boundaries/README.md), you will examine documented real-world KG deployments and learn when *not* to build a Knowledge Graph.

---

## Further Reading
- *The Description Logic Handbook* — Baader et al. (Cambridge University Press)
- [OWL 2 Web Ontology Language Primer (Classes, Properties, Individuals)](https://www.w3.org/TR/owl2-primer/) — W3C Recommendation
