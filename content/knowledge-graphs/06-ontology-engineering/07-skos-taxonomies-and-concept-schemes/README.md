# Lesson 6.7: SKOS Taxonomies & Concept Schemes

<!-- hero: hld -->
**Track 06: Ontology Engineering · Lesson 7 of 8** · Prerequisites: [Lesson 6.1](../01-rdfs-classes-subclasses-domain-range/README.md)–[Lesson 6.6](../06-ontology-design-patterns-and-upper-ontologies/README.md) · ~45 minutes · Intermediate

> [!sixty]
> 1. **Keep subject tags out of `owl:Class`.** Modeling 4,500+ OpenAlex research topics as OWL subclasses bloats the TBox and breaks reasoner performance; model them as data-level **`skos:Concept`** instances instead.
> 2. **Organize concepts inside a `skos:ConceptScheme`.** Link every concept with `skos:inScheme` and mark root nodes with `skos:hasTopConcept` / `skos:topConceptOf` so multiple taxonomies never collide.
> 3. **Enforce one `skos:prefLabel` per language tag.** Put the canonical display name in `skos:prefLabel`, synonyms/acronyms in `skos:altLabel`, and common typos in `skos:hiddenLabel` (indexed for search, hidden from UI).
> 4. **`skos:broader` is NOT `rdfs:subClassOf`.** `skos:broader` / `skos:narrower` express conceptual scope for navigation and are **not** transitive by default; use `skos:broader+` in SPARQL to traverse multi-hop ancestors.
> 5. **Generate `ontologies/openalex-topics-skos.ttl` in Python.** Automate SKOS generation from `data/openalex_slice.jsonl` with `rdflib 7.6.0` and query `(skos:prefLabel|skos:altLabel)` for synonym-aware search.

## Roadmap

Taxonomies, subject headings, and faceted tags evolve far faster than core domain classes and need rich synonym support that `owl:Class` does not provide.

After this lesson you will be able to:
- Decide when to model a term as an **`owl:Class`** versus a **`skos:Concept`**.
- Structure controlled vocabularies using `skos:ConceptScheme`, `skos:broader`, `skos:narrower`, and `skos:related`.
- Apply SKOS labeling rules (`skos:prefLabel`, `skos:altLabel`, `skos:hiddenLabel`) without violating per-language uniqueness.
- Generate `ontologies/openalex-topics-skos.ttl` in Python (`rdflib 7.6.0`) and traverse hierarchies with `skos:broader+` in SPARQL.

> [!key]
> SKOS models evolving taxonomies and subject vocabularies as `skos:Concept` instances inside a `skos:ConceptScheme`, giving you clean synonyms (`prefLabel` / `altLabel`) and `skos:broader+` hierarchy queries without OWL class explosion.

---

Suppose your OpenAlex dataset tags one paper with `"Machine Learning"`, another with `"ML"`, and a third with `"Apprentissage automatique"`. Meanwhile, a user searches for `"Artificial Intelligence"` and expects to find all three!

If you try to model every research topic as an **OWL class** (`:MachineLearning rdfs:subClassOf :ArtificialIntelligence`), you immediately hit two nasty problems:
1. **Ontology bloat:** OpenAlex has **4,500+ topics** across domains, fields, and subfields. Turning 4,500 topics into OWL classes turns every topic lookup into heavyweight class-level reasoning (or OWL Full metamodeling!).
2. **Synonym & translation mess:** OWL classes don't have built-in *preferred vs. alternative vs. hidden* labels for search autocomplete.

This is why the W3C created **SKOS (Simple Knowledge Organization System)**. In SKOS, topics are **data-level `skos:Concept` instances** organized into a **`skos:ConceptScheme`**, complete with multilingual synonyms and clean `broader` / `narrower` / `related` links.

---

## 1. OWL Classes vs. SKOS Concepts: Know the Boundary

| Question | Use **OWL (`owl:Class`)** | Use **SKOS (`skos:Concept`)** |
| :--- | :--- | :--- |
| **What does it describe?** | Structural entity types (`:Work`, `:Researcher`, `:Grant`) | Subject headings, tags, taxonomies, thesauri (`oa:topic_ml`) |
| **Expected count** | Tens to a few hundred stable types | Hundreds to tens of thousands of evolving terms |
| **Hierarchy relation** | `rdfs:subClassOf` (strict *is-a* inheritance) | `skos:broader` / `skos:narrower` (conceptual scope; *not* strict inheritance!) |
| **Search synonyms** | Basic `rdfs:label` | `skos:prefLabel`, `skos:altLabel`, `skos:hiddenLabel` |

```mermaid
flowchart TD
    CS["oa:OpenAlexTopicScheme (skos:ConceptScheme)"] -- "skos:hasTopConcept" --> CSCI["oa:domain_cs (Computer Science)"]
    CSCI <-- "skos:narrower / broader" --> AI["oa:field_ai (Artificial Intelligence)"]
    AI <-- "skos:narrower / broader" --> ML["oa:topic_ml (prefLabel: 'Machine Learning'@en, altLabel: 'ML'@en)"]
    AI -. "skos:related" .-> STAT["oa:topic_stats (Statistics)"]
```

---

## 2. Core SKOS Vocabulary You Must Know

### A. Concept Schemes & Concepts
- **`skos:ConceptScheme`**: The container representing a whole taxonomy (e.g., `oa:OpenAlexTopicScheme`).
- **`skos:Concept`**: An individual topic or term inside the scheme (e.g., `oa:topic_ml`).
- **`skos:inScheme`**: Links every `skos:Concept` back to its `skos:ConceptScheme`.
- **`skos:hasTopConcept` / `skos:topConceptOf`**: Marks the root nodes of the taxonomy tree.

### B. Labeling Properties (with Strict Rules!)
- **`skos:prefLabel`**: The canonical display name—**at most one per language tag** (e.g., `"Machine Learning"@en`, `"Apprentissage automatique"@fr`).
- **`skos:altLabel`**: Synonyms, acronyms, or spelling variants (`"ML"@en`, `"Statistical Learning"@en`).
- **`skos:hiddenLabel`**: Common typos or legacy terms indexed for search, but **never shown in the UI** (`"Machien Learning"@en`).

> [!WARNING]
> **The `skos:prefLabel` Uniqueness Rule:** Under the W3C SKOS Reference, a single `skos:Concept` must **never** have two `skos:prefLabel` values with the *same* language tag (for example, both `"ML"@en` and `"Machine Learning"@en` as `prefLabel`). Put the canonical name in `skos:prefLabel` and all synonyms in `skos:altLabel`.

> [!model]
> Think of **OWL vs. SKOS** like **database tables vs. tag dictionaries**: `:Work` and `:Researcher` are your core tables (`owl:Class`), while 4,500+ OpenAlex research topics are rows in a hierarchical tag dictionary (`skos:Concept` in `oa:OpenAlexTopicScheme`).

> [!pitfall]
> **Treating `skos:broader` as Transitive `rdfs:subClassOf`:** `skos:broader` is *not* transitive by default and does *not* trigger OWL class inheritance. Always use `skos:broader+` (or `skos:broaderTransitive`) in SPARQL when you need all descendant topics under a domain.

### C. Semantic Relations
- **`skos:broader` / `skos:narrower`**: Hierarchical links (`oa:topic_ml skos:broader oa:field_ai`). Note that `skos:broader` is **not** transitive by default—if you want multi-hop ancestors in SPARQL, use `skos:broader+` (property path) or `skos:broaderTransitive`.
- **`skos:related`**: Associative (non-hierarchical) "see also" link (`oa:field_ai skos:related oa:topic_stats`).

---

## 3. Guided Project: Generating `ontologies/openalex-topics-skos.ttl` in Python

Let's write a clean Python (`3.12+`, `rdflib 7.6.0`) script that builds our OpenAlex topic taxonomy from `data/openalex_slice.jsonl` (or falls back to a minimal representative OpenAlex topic hierarchy if the file isn't present yet) and writes **`ontologies/openalex-topics-skos.ttl`**.

```python
import json
from pathlib import Path
from rdflib import Graph, Literal, Namespace, RDF
from rdflib.namespace import DCTERMS, SKOS

OA = Namespace("https://kg.example.org/openalex/")

def build_skos_from_topics(records: list[dict]) -> Graph:
    g = Graph()
    g.bind("oa", OA)
    g.bind("skos", SKOS)
    g.bind("dcterms", DCTERMS)

    scheme = OA.OpenAlexTopicScheme
    g.add((scheme, RDF.type, SKOS.ConceptScheme))
    g.add((scheme, DCTERMS.title, Literal("OpenAlex Research Topics Taxonomy", lang="en")))

    for rec in records:
        domain_id = rec["domain_id"]
        field_id = rec["field_id"]
        topic_id = rec["topic_id"]

        domain_uri = OA[f"concept_{domain_id}"]
        field_uri = OA[f"concept_{field_id}"]
        topic_uri = OA[f"concept_{topic_id}"]

        # Domain (Top Concept)
        g.add((domain_uri, RDF.type, SKOS.Concept))
        g.add((domain_uri, SKOS.inScheme, scheme))
        g.add((domain_uri, SKOS.topConceptOf, scheme))
        g.add((scheme, SKOS.hasTopConcept, domain_uri))
        g.add((domain_uri, SKOS.prefLabel, Literal(rec["domain_name"], lang="en")))

        # Field (Broader -> Domain)
        g.add((field_uri, RDF.type, SKOS.Concept))
        g.add((field_uri, SKOS.inScheme, scheme))
        g.add((field_uri, SKOS.broader, domain_uri))
        g.add((domain_uri, SKOS.narrower, field_uri))
        g.add((field_uri, SKOS.prefLabel, Literal(rec["field_name"], lang="en")))

        # Topic (Broader -> Field) + optional synonyms
        g.add((topic_uri, RDF.type, SKOS.Concept))
        g.add((topic_uri, SKOS.inScheme, scheme))
        g.add((topic_uri, SKOS.broader, field_uri))
        g.add((field_uri, SKOS.narrower, topic_uri))
        g.add((topic_uri, SKOS.prefLabel, Literal(rec["topic_name"], lang="en")))

        for alt in rec.get("alt_labels", []):
            g.add((topic_uri, SKOS.altLabel, Literal(alt, lang="en")))

    return g

if __name__ == "__main__":
    slice_path = Path("data/openalex_slice.jsonl")
    records = []
    if slice_path.exists():
        for line in slice_path.read_text(encoding="utf-8").splitlines():
            work = json.loads(line)
            for t in work.get("topics", []):
                records.append({
                    "domain_id": t["domain"]["id"].split("/")[-1],
                    "domain_name": t["domain"]["display_name"],
                    "field_id": t["field"]["id"].split("/")[-1],
                    "field_name": t["field"]["display_name"],
                    "topic_id": t["id"].split("/")[-1],
                    "topic_name": t["display_name"],
                    "alt_labels": t.get("alt_labels", []),
                })
    else:
        records = [
            {
                "domain_id": "D3",
                "domain_name": "Physical Sciences",
                "field_id": "F17",
                "field_name": "Computer Science",
                "topic_id": "T10001",
                "topic_name": "Knowledge Graphs",
                "alt_labels": ["KG", "Semantic Knowledge Graphs"],
            }
        ]

    skos_graph = build_skos_from_topics(records)
    out_path = Path("ontologies/openalex-topics-skos.ttl")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    skos_graph.serialize(destination=str(out_path), format="turtle")
    print(f"Wrote {len(skos_graph)} SKOS triples to {out_path}")
```

---

## 4. Querying SKOS Hierarchies with SPARQL Property Paths

Once `ontologies/openalex-topics-skos.ttl` is loaded alongside your works, you can expand any broad search (like `"Physical Sciences"`) down to every descendant topic using `skos:broader+`:

```sparql
PREFIX oa:   <https://kg.example.org/openalex/>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>

SELECT ?topic ?label WHERE {
    ?topic a skos:Concept ;
           skos:broader+ oa:concept_D3 ;
           skos:prefLabel ?label .
    FILTER(LANG(?label) = "en")
}
```

And if a user types `"KG"` into your search bar, matching `(skos:prefLabel|skos:altLabel)` finds `oa:concept_T10001` (`"Knowledge Graphs"`) immediately!

---

## 5. Common Mistakes & How to Avoid Them

1. **Treating `skos:broader` as OWL `rdfs:subClassOf`:** `skos:broader` is for conceptual navigation, not logical class inheritance. Don't expect an OWL reasoner to infer `rdf:type` from `skos:broader`.
2. **Duplicate `skos:prefLabel` per language:** Assigning two English `skos:prefLabel`s to one concept violates SKOS integrity constraints (and breaks UI dropdowns that expect one canonical label).
3. **Forgetting `skos:inScheme`:** Always link every concept to its `skos:ConceptScheme` so multiple taxonomies (e.g., OpenAlex Topics vs. MeSH Medical Headings) never collide in the same triple store.

---

## 6. Exercises

### Exercise 1: OWL Class vs. SKOS Concept
For an e-commerce Knowledge Graph, classify each item as **OWL `owl:Class`** or **SKOS `skos:Concept`**:
1. `:Customer`, `:Order`, `:Invoice`
2. `"Organic Cotton"`, `"Fair Trade"`, `"Vegan"` (product sustainability tags)

<details>
<summary>Show Solution</summary>

1. **OWL `owl:Class`**: Core structural entities with distinct properties and business rules.
2. **SKOS `skos:Concept`**: Facet tags / controlled vocabulary terms used to categorize products and support synonyms/hierarchies.

</details>

### Exercise 2: Fix the Invalid SKOS Turtle
Find and fix the SKOS integrity error below:
```turtle
oa:concept_T1 a skos:Concept ;
    skos:prefLabel "Natural Language Processing"@en ;
    skos:prefLabel "NLP"@en .
```

<details>
<summary>Show Solution</summary>

Change the acronym `"NLP"@en` to `skos:altLabel` so there is only one `skos:prefLabel` per language:
```turtle
oa:concept_T1 a skos:Concept ;
    skos:prefLabel "Natural Language Processing"@en ;
    skos:altLabel "NLP"@en .
```

</details>

### Exercise 3: Find All Top Concepts in SPARQL
Write a SPARQL `SELECT` query to list all top-level concepts and their English preferred labels in `oa:OpenAlexTopicScheme`.

<details>
<summary>Show Solution</summary>

```sparql
PREFIX oa:   <https://kg.example.org/openalex/>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>

SELECT ?concept ?label WHERE {
    oa:OpenAlexTopicScheme skos:hasTopConcept ?concept .
    ?concept skos:prefLabel ?label .
    FILTER(LANG(?label) = "en")
}
```

</details>

---

## Summary
- **SKOS** models controlled vocabularies, taxonomies, and thesauri as data-level `skos:Concept` nodes inside a `skos:ConceptScheme`—avoiding OWL class explosion.
- Use **one `skos:prefLabel` per language** plus `skos:altLabel` (synonyms) and `skos:hiddenLabel` (typos/search-only).
- Connect hierarchies with **`skos:broader` / `skos:narrower`** and traverse multi-hop trees in SPARQL via `skos:broader+`.

## Glossary
- **SKOS (Simple Knowledge Organization System):** A W3C standard vocabulary for representing taxonomies, thesauri, and classification schemes in RDF.
- **`skos:ConceptScheme`:** A container representing a coherent set of `skos:Concept` nodes (a taxonomy or controlled vocabulary).
- **`skos:prefLabel` / `skos:altLabel`:** Preferred canonical label (max one per language) and alternative synonym labels for a concept.
- **`skos:broader` / `skos:narrower`:** Hierarchical conceptual links between a narrower topic and a broader topic.

---

## Interview questions

> [!interview]
> **When should you model a hierarchy in SKOS (`skos:Concept`) instead of OWL (`owl:Class` + `rdfs:subClassOf`)?**  
> Use **OWL** for tens to a few hundred stable structural entity types (`:Work`, `:Researcher`, `:Grant`) that carry distinct properties and disjointness axioms. Use **SKOS** for hundreds to tens of thousands of evolving subject headings, tags, or thesauri (`oa:topic_ml`) that need canonical labels, synonyms (`altLabel`), and flexible `broader`/`narrower` navigation without bloating TBox reasoning.

> [!interview]
> **What is the difference between `skos:prefLabel`, `skos:altLabel`, and `skos:hiddenLabel`?**  
> `skos:prefLabel` is the single canonical display name per language tag; `skos:altLabel` stores valid synonyms, acronyms (`"ML"@en`), and variants; `skos:hiddenLabel` stores common misspellings or legacy terms indexed for search autocomplete without ever being displayed in the UI.

> [!interview]
> **Why does `SELECT ?t WHERE { ?t skos:broader oa:concept_D3 }` miss grandchild topics, and how do you fix it?**  
> Because `skos:broader` is not transitive by default—it only matches direct parent links. Use the SPARQL 1.1 property path `skos:broader+` (or `skos:broaderTransitive`) to traverse arbitrary depths.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question SKOS Taxonomies Quiz](/practice/quizzes/kg-skos-taxonomies/).

<details>
<summary><strong>1. Why shouldn't you model 4,500 OpenAlex research topics as `owl:Class` subclasses?</strong></summary>

It causes ontology bloat, slows down OWL reasoners, mixes TBox and ABox concerns, and lacks SKOS's built-in `prefLabel`/`altLabel`/`hiddenLabel` synonym model.
</details>

<details>
<summary><strong>2. How many `skos:prefLabel` values with the `@en` language tag may a single `skos:Concept` have?</strong></summary>

At most **one** per language tag; additional English synonyms or acronyms belong in `skos:altLabel`.
</details>

<details>
<summary><strong>3. What property links a `skos:Concept` back to its parent `skos:ConceptScheme`?</strong></summary>

`skos:inScheme` (and `skos:topConceptOf` / `skos:hasTopConcept` for root nodes).
</details>

<details>
<summary><strong>4. Which SPARQL property path matches both `skos:prefLabel` and `skos:altLabel` for synonym-aware search?</strong></summary>

`(skos:prefLabel|skos:altLabel)` (alternative property path).
</details>

<details>
<summary><strong>5. What is `skos:related` used for?</strong></summary>

Associative, non-hierarchical "see also" links between concepts (e.g., `Artificial Intelligence` `skos:related` `Statistics`).
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] SKOS Taxonomies & Concept Schemes — Master Cheat Sheet
> ### 1. OWL vs. SKOS Decision Boundary
> - **OWL (`owl:Class`):** Structural entity types (`:Work`, `:Grant`), strict `rdfs:subClassOf` *is-a* inheritance.
> - **SKOS (`skos:Concept`):** Subject tags & taxonomies (`oa:topic_ml`), conceptual `skos:broader` / `skos:narrower`.
>
> ### 2. Labeling & Hierarchy Properties
> - **Labels:** `skos:prefLabel` (max 1 per lang), `skos:altLabel` (synonyms/acronyms), `skos:hiddenLabel` (typos, search-only).
> - **Structure:** `skos:ConceptScheme`, `skos:inScheme`, `skos:hasTopConcept` / `skos:topConceptOf`, `skos:related`.
>
> ### 3. SPARQL & Python Checklist
> - [ ] Exactly one `skos:prefLabel` per language tag on each `skos:Concept`
> - [ ] Every concept linked to `oa:OpenAlexTopicScheme` via `skos:inScheme`
> - [ ] Multi-hop ancestor/descendant queries use `skos:broader+`

---

---

## Practice Labs & Active Recall

### Guided Lab 1: Build & Query a Synonym-Aware SKOS Concept
> [!exercise]
> **Goal:** Author a valid SKOS concept `oa:concept_T42` (`"Graph Neural Networks"@en`, synonym `"GNN"@en`, typo `"Graph Nueral Networks"@en`) under `oa:field_ai` in `oa:OpenAlexTopicScheme`, and write a SPARQL query that finds it when searching `"GNN"`.
>
> **Input (Turtle):**
> ```turtle
> @prefix oa:   <https://kg.example.org/openalex/> .
> @prefix skos: <http://www.w3.org/2004/02/skos/core#> .
>
> oa:OpenAlexTopicScheme a skos:ConceptScheme .
> oa:field_ai a skos:Concept ; skos:inScheme oa:OpenAlexTopicScheme ; skos:prefLabel "Artificial Intelligence"@en .
> ```
>
> **Expected Output:**
> - SPARQL returns `oa:concept_T42` with canonical label `"Graph Neural Networks"@en` when matching `"GNN"@en`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> **SKOS Turtle:**
> ```turtle
> oa:concept_T42 a skos:Concept ;
>     skos:inScheme oa:OpenAlexTopicScheme ;
>     skos:broader oa:field_ai ;
>     skos:prefLabel "Graph Neural Networks"@en ;
>     skos:altLabel "GNN"@en ;
>     skos:hiddenLabel "Graph Nueral Networks"@en .
> ```
>
> **SPARQL Query:**
> ```sparql
> PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
> SELECT ?concept ?canonical WHERE {
>     ?concept a skos:Concept ;
>              (skos:prefLabel|skos:altLabel|skos:hiddenLabel) "GNN"@en ;
>              skos:prefLabel ?canonical .
>     FILTER(LANG(?canonical) = "en")
> }
> ```
>
> **Why it works:** Keeping one `skos:prefLabel` per language satisfies SKOS integrity while `(skos:prefLabel|skos:altLabel|skos:hiddenLabel)` lets search match acronyms and typos and still return the canonical UI label.
>
> </details>

### Guided Lab 2: Enforce SKOS Integrity in Python (`rdflib 7.6.0`)
> [!exercise]
> **Goal:** Write a Python check that fails if any `skos:Concept` is missing `skos:inScheme` or has more than one `skos:prefLabel` in the same language.
>
> **Input:** `skos_graph` parsed from `ontologies/openalex-topics-skos.ttl`.
>
> **Expected Output:**
> - Raises `AssertionError` on any concept missing `skos:inScheme` or having duplicate `@en` `skos:prefLabel`s; prints `[PASS]` otherwise.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph, RDF
> from rdflib.namespace import SKOS
>
> def audit_skos(g: Graph) -> None:
>     for c in g.subjects(RDF.type, SKOS.Concept):
>         assert (c, SKOS.inScheme, None) in g, f"{c} missing skos:inScheme"
>         langs = [lbl.language for lbl in g.objects(c, SKOS.prefLabel)]
>         assert len(langs) == len(set(langs)), f"Duplicate prefLabel lang on {c}: {langs}"
>     print("[PASS] All SKOS concepts have inScheme and unique prefLabel per language.")
> ```
>
> **Why it works:** Checking `len(langs) == len(set(langs))` catches multiple `skos:prefLabel` values sharing the same language tag (e.g., two `"@en"` labels) in $O(L)$ per concept.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** A developer writes this SPARQL query to fetch all papers under `"Physical Sciences"` (`oa:concept_D3`), including papers tagged with leaf topic `oa:concept_T10001` (`"Knowledge Graphs"` -> `skos:broader` `oa:concept_F17` -> `skos:broader` `oa:concept_D3`), but it returns **0 results**:
> ```sparql
> PREFIX oa:   <https://kg.example.org/openalex/>
> PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
> PREFIX :     <https://kg.example.org/openalex/ontology#>
>
> SELECT ?work ?topic WHERE {
>     ?work :hasTopic ?topic .
>     ?topic skos:broader oa:concept_D3 .
> }
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> **Bug:** `skos:broader` is **not** transitive by default, so `?topic skos:broader oa:concept_D3` only matches direct children (`oa:concept_F17`), missing grandchild leaf topics (`oa:concept_T10001`).
>
> **Fix:** Use the SPARQL 1.1 `+` property path (`skos:broader+`):
> ```sparql
> ?topic skos:broader+ oa:concept_D3 .
> ```
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (450 concepts):** Modeling topics as `owl:Class` vs. `skos:Concept` looks similar in small demos.
- **At 10x–100x (4,500–45,000 OpenAlex/MeSH concepts):**
  - **If modeled as `owl:Class`:** TBox classification in HermiT balloons from milliseconds to minutes/OOM, and every new topic requires a schema PR.
  - **If modeled as `skos:Concept`:** Concepts live as ABox data rows; `rdflib` parses 4,500 concepts in ~100 ms, and `skos:broader+` over a shallow 3-level tree (`Domain -> Field -> Topic`) stays fast. (Note: deep cyclic `skos:broader+` graphs of 50k+ nodes can slow unindexed property paths—keep hierarchies acyclic and bounded.)

```mermaid
flowchart LR
    T["4,500+ Topics"] -->|"Bad: owl:Class"| OWL["TBox Bloat -> HermiT Tableau Blowup"]
    T -->|"Good: skos:Concept"| SKOS["ABox Taxonomy -> Fast skos:broader+ Queries"]
```

### When to Use vs. When NOT to Use

| Scenario | Use SKOS (`skos:Concept`)? | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| 4,500+ evolving research topics, tags, or thesauri | **Yes** | Declaring every topic as an `owl:Class` subclass |
| Synonym-aware search (`prefLabel`, `altLabel`, `hiddenLabel`) | **Yes** | Cramming acronyms into `rdfs:label` or multiple `prefLabel@en` |
| Core structural domain entities (`:Work`, `:Researcher`, `:Grant`) | **No (use `owl:Class`)** | Modeling structural tables/entities as `skos:Concept` |
| Strict *is-a* logical inheritance for OWL reasoning | **No (use `rdfs:subClassOf`)** | Expecting `skos:broader` to infer `rdf:type` membership |

### Explain Out Loud in 60s (Active Recall)
1. **Why shouldn't 4,500 OpenAlex topics be modeled as `owl:Class` subclasses?**
   <details>
   <summary>Model Answer</summary>
   Turning thousands of evolving subject tags into `owl:Class`es bloats the TBox, slows OWL reasoners, mixes schema with data, and lacks SKOS's built-in `prefLabel`/`altLabel`/`hiddenLabel` synonym model. Model them as data-level `skos:Concept` instances inside a `skos:ConceptScheme`.
   </details>
2. **What is the difference between `skos:prefLabel`, `skos:altLabel`, and `skos:hiddenLabel`?**
   <details>
   <summary>Model Answer</summary>
   `skos:prefLabel` is the single canonical display name per language tag; `skos:altLabel` holds synonyms and acronyms (`"ML"@en`); `skos:hiddenLabel` holds common typos or legacy terms indexed for search without being shown in the UI.
   </details>
3. **Why does `skos:broader` miss grandchild topics in SPARQL, and how do you fix it?**
   <details>
   <summary>Model Answer</summary>
   `skos:broader` is not transitive by default—it only traverses one hop. Use the SPARQL 1.1 property path `skos:broader+` (or `skos:broaderTransitive`) to match arbitrary ancestor depths.
   </details>

---

## Next Lesson
In [Lesson 6.8: Module 6 Review & Quiz](../08-module-6-review-and-quiz/README.md), we tie together RDFS, OWL 2 axioms, defined classes, profiles, Protégé, ODPs, and SKOS, and verify your Module 6 Guided Project milestone!

## Further Reading
- [W3C SKOS Primer](https://www.w3.org/TR/skos-primer/)
- [W3C SKOS Reference](https://www.w3.org/TR/skos-reference/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
