# Lesson 6.7: SKOS Taxonomies & Concept Schemes

> **Time:** ~45 minutes | **Level:** Intermediate | **Prerequisites:** Lessons 6.1–6.6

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
    CSCI <-- "skos:narrower / skos:broader" --> AI["oa:field_ai (Artificial Intelligence)"]
    AI <-- "skos:narrower / skos:broader" --> ML["oa:topic_ml (Machine Learning)"]
    AI -. "skos:related" .-> STAT["oa:topic_stats (Statistics)"]
    ML --- L1["prefLabel: 'Machine Learning'@en"]
    ML --- L2["altLabel: 'ML'@en"]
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

## Next Lesson
In [Lesson 6.8: Module 6 Review & Quiz](../08-module-6-review-and-quiz/README.md), we tie together RDFS, OWL 2 axioms, defined classes, profiles, Protégé, ODPs, and SKOS, and verify your Module 6 Guided Project milestone!

## Further Reading
- [W3C SKOS Primer](https://www.w3.org/TR/skos-primer/)
- [W3C SKOS Reference](https://www.w3.org/TR/skos-reference/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)

---

## BIBLE UPDATE
- **Generated:** `ontologies/openalex-topics-skos.ttl` Python builder (`build_skos_from_topics` using `rdflib 7.6.0` and `SKOS` namespace).
- **Established:** OpenAlex subject taxonomy uses `oa:OpenAlexTopicScheme` (`skos:ConceptScheme`) with `skos:hasTopConcept` domains, `skos:broader` fields/topics, `skos:prefLabel`, and `skos:altLabel`.
