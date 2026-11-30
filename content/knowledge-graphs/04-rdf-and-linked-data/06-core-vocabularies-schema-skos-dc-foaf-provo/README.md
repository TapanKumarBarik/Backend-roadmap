---
title: "4.6 Core Vocabularies: schema.org, SKOS, Dublin Core, FOAF, and PROV-O"
seo_title: "Core RDF Vocabularies: schema.org, SKOS, PROV-O (Lesson 4.6)"
description: "Reuse standard W3C and web vocabularies—schema.org, SKOS, Dublin Core (dcterms), FOAF, and PROV-O—to model OpenAlex works, authors, topics, and lineage."
slug: "core-vocabularies-schema-skos-dc-foaf-provo"
primary_keyword: "core rdf vocabularies schema skos prov-o"
secondary_keywords:
  - "dublin core dcterms rdf"
  - "foaf vocabulary"
  - "prov-o provenance"
  - "skos broader narrower"
difficulty: "Intermediate"
reading_time: "35 min"
prerequisites:
  - "4.3"
  - "4.5"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  rdflib: "7.6.0"
---

# 4.6 · Core Vocabularies: `schema.org`, `SKOS`, `Dublin Core`, `FOAF`, and `PROV-O`

One of the golden rules of Knowledge Engineering is: **never invent a new predicate when a global standard already exists.** If you invent `:paperTitle` and `:authorName`, nobody outside your team understands them. If you reuse `dcterms:title` and `foaf:name` (or `schema:name`), any RDF tool, search engine, or SPARQL query immediately understands your data!

---

## Learning Objectives

- Reuse standard predicates from `schema.org`, `dcterms`, `foaf`, `skos`, and `prov`.
- Map OpenAlex works, authors, and topics to standard vocabularies.

---

## Prerequisites

- [Lesson 4.3: RDF Formats](../03-rdf-serialization-turtle-ntriples-jsonld/README.md) and [Lesson 4.5: Linked Data & FAIR](../05-linked-data-and-fair-principles/README.md).

---

## The 5 Essential Vocabularies

| Vocabulary | Prefix | Best Used For | OpenAlex Mapping |
| :--- | :--- | :--- | :--- |
| **Schema.org** | `schema:` | Web entities (`ScholarlyArticle`, `Person`, `Organization`) | `schema:ScholarlyArticle`, `schema:citation` |
| **Dublin Core Terms** | `dcterms:` | Bibliographic metadata (`title`, `issued`, `license`, `creator`) | `dcterms:title`, `dcterms:license` |
| **FOAF** | `foaf:` | People, agents, groups, homepages | `foaf:Person`, `foaf:name` |
| **SKOS** | `skos:` | Concept hierarchies, synonyms (`broader`, `prefLabel`, `altLabel`) | 4-level OpenAlex `Topic` hierarchy |
| **PROV-O** | `prov:` | Data lineage (`wasDerivedFrom`, `wasGeneratedBy`, `Activity`) | Tracking ETL run & LLM extraction provenance |

---

## Visual Diagram: Multi-Vocabulary OpenAlex Graph

```mermaid
flowchart LR
  W["oa:W1<br/>(schema:ScholarlyArticle)"] -->|"dcterms:title"| T["'GraphRAG Survey'@en"]
  W -->|"dcterms:creator"| A["oa:A1 (foaf:Person)"]
  W -->|"dcterms:subject"| TP["oa:T_KG (skos:Concept)"]
  TP -->|"skos:broader"| TP2["oa:T_AI (skos:Concept)"]
  W -->|"prov:wasDerivedFrom"| API["openalex:api_v1 (prov:Entity)"]
```

*Caption: Reusing `schema:`, `dcterms:`, `foaf:`, `skos:`, and `prov:` makes one OpenAlex work instantly interoperable.*

---

## Hands-On Walkthrough: Map OpenAlex to All 5 Vocabularies in Python

Create `src/m4_vocabularies.py`:

```python
from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import DCTERMS, FOAF, RDF, SKOS

OA = Namespace("https://kg.example.org/openalex/")
SCHEMA = Namespace("https://schema.org/")
PROV = Namespace("http://www.w3.org/ns/prov#")


def main() -> None:
    g = Graph()
    for pfx, ns in [("oa", OA), ("schema", SCHEMA), ("dcterms", DCTERMS), ("foaf", FOAF), ("skos", SKOS), ("prov", PROV)]:
        g.bind(pfx, ns)

    work = OA["work/W1"]
    author = OA["author/A1"]
    topic_kg = OA["topic/KG"]
    topic_ai = OA["topic/AI"]

    g.add((work, RDF.type, SCHEMA.ScholarlyArticle))
    g.add((work, DCTERMS.title, Literal("GraphRAG Survey", lang="en")))
    g.add((work, DCTERMS.creator, author))
    g.add((work, DCTERMS.subject, topic_kg))
    g.add((work, DCTERMS.license, URIRef("https://creativecommons.org/publicdomain/zero/1.0/")))
    g.add((work, PROV.wasDerivedFrom, URIRef("https://api.openalex.org/works/W1")))

    g.add((author, RDF.type, FOAF.Person))
    g.add((author, FOAF.name, Literal("Ada Lovelace", lang="en")))

    g.add((topic_kg, RDF.type, SKOS.Concept))
    g.add((topic_kg, SKOS.prefLabel, Literal("Knowledge Graphs", lang="en")))
    g.add((topic_kg, SKOS.altLabel, Literal("KG", lang="en")))
    g.add((topic_kg, SKOS.broader, topic_ai))

    g.add((topic_ai, RDF.type, SKOS.Concept))
    g.add((topic_ai, SKOS.prefLabel, Literal("Artificial Intelligence", lang="en")))

    print(g.serialize(format="turtle"))


if __name__ == "__main__":
    main()
```

### Full Guided Project Exporter (`src/export_openalex_rdf.py`)
To prepare `data/openalex_slice.ttl` for **Module 5 (SPARQL)**, create `src/export_openalex_rdf.py`:

```python
import json
from pathlib import Path
from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import DCTERMS, FOAF, RDF, SKOS, XSD

IN_PATH = Path("data/openalex_slice.jsonl")
OUT_PATH = Path("data/openalex_slice.ttl")

OA = Namespace("https://kg.example.org/openalex/")
SCHEMA = Namespace("https://schema.org/")
PROV = Namespace("http://www.w3.org/ns/prov#")


def short_id(raw: str) -> str:
    return raw.rstrip("/").split("/")[-1]


def export_rdf() -> None:
    g = Graph()
    for pfx, ns in [("oa", OA), ("schema", SCHEMA), ("dcterms", DCTERMS), ("foaf", FOAF), ("skos", SKOS), ("prov", PROV)]:
        g.bind(pfx, ns)

    slice_ids: set[str] = set()
    works = [json.loads(ln) for ln in IN_PATH.read_text(encoding="utf-8").splitlines() if ln.strip()]
    for w in works:
        slice_ids.add(w["id"])

    for w in works:
        w_iri = OA[f"work/{short_id(w['id'])}"]
        g.add((w_iri, RDF.type, SCHEMA.ScholarlyArticle))
        g.add((w_iri, DCTERMS.title, Literal(w.get("title") or "Untitled", lang="en")))
        if yr := w.get("publication_year"):
            g.add((w_iri, SCHEMA.datePublished, Literal(int(yr), datatype=XSD.integer)))
        g.add((w_iri, DCTERMS.license, URIRef("https://creativecommons.org/publicdomain/zero/1.0/")))
        g.add((w_iri, PROV.wasDerivedFrom, URIRef(w["id"])))

        for au in w.get("authorships", []):
            author = au.get("author") or {}
            if not author.get("id"):
                continue
            a_iri = OA[f"author/{short_id(author['id'])}"]
            g.add((a_iri, RDF.type, FOAF.Person))
            g.add((a_iri, FOAF.name, Literal(author.get("display_name") or "Unknown")))
            g.add((w_iri, DCTERMS.creator, a_iri))

        if pt := w.get("primary_topic"):
            t_iri = OA[f"topic/{short_id(pt['id'])}"]
            g.add((t_iri, RDF.type, SKOS.Concept))
            g.add((t_iri, SKOS.prefLabel, Literal(pt.get("display_name") or "Topic", lang="en")))
            g.add((w_iri, DCTERMS.subject, t_iri))
            if sf := pt.get("subfield"):
                sf_iri = OA[f"topic/{short_id(sf['id'])}"]
                g.add((sf_iri, RDF.type, SKOS.Concept))
                g.add((sf_iri, SKOS.prefLabel, Literal(sf.get("display_name") or "Subfield", lang="en")))
                g.add((t_iri, SKOS.broader, sf_iri))

        for ref_id in w.get("referenced_works", []):
            if ref_id in slice_ids:
                g.add((w_iri, SCHEMA.citation, OA[f"work/{short_id(ref_id)}"]))

    g.serialize(destination=str(OUT_PATH), format="turtle")
    print(f"Exported {len(g)} triples to {OUT_PATH}")


if __name__ == "__main__":
    export_rdf()
```

---

## Common Mistakes

1. **Mistake:** Mixing up legacy `dc:` (`http://purl.org/dc/elements/1.1/`) with modern `dcterms:` (`http://purl.org/dc/terms/`).
   - **Fix:** Always use `DCTERMS` (`dcterms:`) in new RDF graphs—its properties have formal domains/ranges.
2. **Mistake:** Using `rdfs:subClassOf` for SKOS topic hierarchies when topics are `skos:Concept` individuals.
   - **Fix:** Use `skos:broader` / `skos:narrower` between `skos:Concept`s!

---

## Practice Exercises

### Easy: Pick the Right Vocabulary
Which vocabulary is best for: (a) synonyms of a topic, (b) tracking which ETL script generated a triple, (c) a paper's license?

<details>
<summary>Show Solution</summary>

(a) `SKOS` (`skos:altLabel`), (b) `PROV-O` (`prov:wasGeneratedBy`), (c) `Dublin Core Terms` (`dcterms:license`).

</details>

### Medium: Add `prov:Activity`
Add an ETL `prov:Activity` node (`oa:run/2026-11-30`) and link `work prov:wasGeneratedBy oa:run/2026-11-30`.

<details>
<summary>Show Solution</summary>

```python
run_iri = OA["run/2026-11-30"]
g.add((run_iri, RDF.type, PROV.Activity))
g.add((work, PROV.wasGeneratedBy, run_iri))
```

</details>

### Challenging: Export OpenAlex Slice to Turtle
Write a function reading 10 works from `data/openalex_slice.jsonl` and serializing them to `data/openalex_sample.ttl` using `schema:`, `dcterms:`, `foaf:`, `skos:`, and `prov:`.

<details>
<summary>Show Solution</summary>

Iterate over the first 10 JSONL lines, mint `OA[f"work/{short_id}"]`, bind `DCTERMS.title`, `SCHEMA.datePublished`, `DCTERMS.creator`, and call `g.serialize(destination="data/openalex_sample.ttl", format="turtle")`.

</details>

---

## Quiz

1. Which vocabulary is W3C's standard for **provenance and lineage**?
   - A) `PROV-O` (`prov:`)
   - B) `FOAF`
   - C) `SKOS`
   - D) `CSS`
2. Which property links a narrower `skos:Concept` to its parent concept?
   - A) `skos:broader`
   - B) `dcterms:license`
   - C) `foaf:knows`
   - D) `prov:atTime`
3. Why prefer `dcterms:` over legacy `dc:`?
   - A) `dcterms:` has cleaner range definitions for IRIs and typed literals
   - B) `dc:` only works in SQL
   - C) `dcterms:` disables Turtle
   - D) No reason

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m4_vocabularies.py` mapping OpenAlex entities to `schema.org`, `dcterms`, `foaf`, `skos`, and `prov`.

---

## Summary
1. Reuse **`schema:`**, **`dcterms:`**, **`foaf:`**, **`skos:`**, and **`prov:`** before inventing custom predicates.
2. `rdflib.namespace` ships built-in constants for `DCTERMS`, `FOAF`, `SKOS`, `RDF`, `RDFS`, `XSD`.
3. `PROV-O` tracks data lineage from source APIs through ETL runs.

---

## Glossary
- **`schema.org`:** Widely adopted vocabulary for describing web entities, articles, people, and organizations.
- **Dublin Core (`dcterms:`):** Standard metadata vocabulary for titles, creators, dates, subjects, and licenses.
- **FOAF (*Friend of a Friend*):** Vocabulary for describing people, agents, and social/professional links.
- **`PROV-O`:** The W3C Provenance Ontology for recording entity derivation, activities, and agents.

---

## Next Lesson
In [Lesson 4.7: Module 4 Review & RDF Serialization Quiz](../07-module-4-review-and-quiz/README.md), you will serialize a full OpenAlex RDF sample in Turtle and JSON-LD and load it into Fuseki!

---

## Further Reading
- [Schema.org](https://schema.org/) — Schema.org
- [SKOS Primer](https://www.w3.org/TR/skos-primer/) — W3C
- [PROV-O: The PROV Ontology](https://www.w3.org/TR/prov-o/) — W3C Recommendation
- [DCMI Metadata Terms (`dcterms:`)](https://www.dublincore.org/specifications/dublin-core/dcmi-terms/) — Dublin Core Metadata Initiative

---

## BIBLE UPDATE
- **Lesson:** `4.6 — Core Vocabularies` — Mapped OpenAlex entities to `schema:`, `dcterms:`, `foaf:`, `skos:`, and `prov:` in `src/m4_vocabularies.py`.
- **New Glossary Entries:** `schema.org`, `Dublin Core (dcterms:)`, `FOAF`, `PROV-O`.
- **Project Schema & State:** Standard vocabulary mapping locked for RDF exports.
- **Technical Decisions:** Use `dcterms:` over legacy `dc:`; use `skos:Concept` + `skos:broader` for Topic hierarchies.
- **Verification Items:** None.
