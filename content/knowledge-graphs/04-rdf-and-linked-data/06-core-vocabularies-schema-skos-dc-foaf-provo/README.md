# 4.6 · Core Vocabularies: `schema.org`, `SKOS`, `Dublin Core`, `FOAF`, and `PROV-O`

<!-- hero: hld -->
**Track 04: RDF and Linked Data · Lesson 6 of 7** · Prerequisites: [Lesson 4.3: RDF Formats](../03-rdf-serialization-turtle-ntriples-jsonld/README.md), [Lesson 4.5: Linked Data & FAIR](../05-linked-data-and-fair-principles/README.md) · Estimated Reading Time: 20 minutes · Target Audience: Knowledge engineers modeling bibliographic, taxonomic, and provenance graphs with standard W3C and web vocabularies.

> [!sixty]
> 1. **Never invent a custom predicate when a global standard exists.** Reusing `dcterms:title`, `schema:ScholarlyArticle`, and `foaf:name` makes your graph immediately understandable to external tools and SPARQL queries.
> 2. **Use `dcterms:` (`DCTERMS`), not legacy `dc:`.** Dublin Core Terms (`http://purl.org/dc/terms/`) defines formal domains and ranges for IRIs and typed literals.
> 3. **Model topic taxonomies with `SKOS`, not `rdfs:subClassOf`.** Topics are `skos:Concept` individuals linked via `skos:broader` / `skos:narrower` and labeled with `skos:prefLabel` / `skos:altLabel`.
> 4. **Track data lineage with `PROV-O`.** `prov:wasDerivedFrom` links a work to its upstream OpenAlex API URL, while `prov:wasGeneratedBy` links to a `prov:Activity` ETL run.
> 5. **`rdflib.namespace` ships built-in constants for `DCTERMS`, `FOAF`, `SKOS`, `RDF`, `RDFS`, and `XSD`.** You only need `Namespace(...)` for `schema:` and `prov:`.

One of the golden rules of Knowledge Engineering is: **never invent a new predicate when a global standard already exists.** If you invent `:paperTitle` and `:authorName`, nobody outside your team understands them. If you reuse `dcterms:title` and `foaf:name` (or `schema:name`), any RDF tool, search engine, or SPARQL query immediately understands your data!

---

## Roadmap

Reusing battle-tested vocabularies turns custom OpenAlex JSONL records into an interoperable, self-describing RDF Knowledge Graph ready for SPARQL in Module 5.

After this lesson you will be able to:
- Reuse standard predicates from `schema.org`, `dcterms`, `foaf`, `skos`, and `prov`.
- Map OpenAlex works, authors, and topics to standard vocabularies.

> [!key]
> Reuse **`schema:`** (entities & citations), **`dcterms:`** (title, creator, license), **`foaf:`** (people), **`skos:`** (concept hierarchies via `skos:broader`), and **`prov:`** (ETL & API lineage) before minting any custom `onto:` predicate.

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
flowchart TD
  W["oa:W1<br/>(schema:ScholarlyArticle)"]
  W -->|"dcterms:title / creator"| META["'GraphRAG Survey'@en<br/>oa:A1 (foaf:Person)"]
  W -->|"prov:wasDerivedFrom"| API["openalex:api_v1<br/>(prov:Entity)"]
  W -->|"dcterms:subject"| TP["oa:T_KG<br/>(skos:Concept)"]
  TP -->|"skos:broader"| TP2["oa:T_AI<br/>(skos:Concept)"]
```

*Caption: Reusing `schema:`, `dcterms:`, `foaf:`, `skos:`, and `prov:` makes one OpenAlex work instantly interoperable.*

> [!model]
> Think of these 5 vocabularies as **standard Lego bricks** for Knowledge Graphs: `schema:` and `foaf:` name the nouns (`ScholarlyArticle`, `Person`), `dcterms:` handles library-card metadata (`title`, `license`), `skos:` builds thesaurus trees (`broader`, `altLabel`), and `prov:` stamps the audit trail (`wasDerivedFrom`, `wasGeneratedBy`).

> [!pitfall]
> **Using legacy `dc:` instead of `dcterms:`, or `rdfs:subClassOf` for `skos:Concept`s.** Legacy `dc:` lacks formal IRI/datatype ranges, and `rdfs:subClassOf` turns topic individuals into OWL classes—always use `DCTERMS` (`dcterms:`) and `skos:broader` / `skos:narrower` for topic hierarchies.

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

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Model a 3-Level OpenAlex Topic Hierarchy with `SKOS`**
>
> **Input:** Domain `"Computer Science"` (`T_CS`) → Subfield `"Artificial Intelligence"` (`T_AI`) → Topic `"Knowledge Graphs"` (`T_KG`, synonym `"KG"`).
>
> **Task:** Write Turtle triples using `skos:Concept`, `skos:prefLabel`, `skos:altLabel`, and `skos:broader` (without using `rdfs:subClassOf`).
>
> **Expected Output:**
> ```text
> oa:topic/KG skos:broader oa:topic/AI ; oa:topic/AI skos:broader oa:topic/CS .
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix skos: <http://www.w3.org/2004/02/skos/core#> .
>
> oa:topic/KG a skos:Concept ;
>     skos:prefLabel "Knowledge Graphs"@en ;
>     skos:altLabel "KG"@en ;
>     skos:broader oa:topic/AI .
>
> oa:topic/AI a skos:Concept ;
>     skos:prefLabel "Artificial Intelligence"@en ;
>     skos:broader oa:topic/CS .
>
> oa:topic/CS a skos:Concept ;
>     skos:prefLabel "Computer Science"@en .
> ```
>
> **Why it works:** Topics are `skos:Concept` *individuals*, not OWL classes. `skos:broader` builds a clean navigable thesaurus tree (`skos:broader+` in SPARQL) without triggering OWL class-inheritance side effects.
>
> </details>

> [!exercise]
> **Lab 2: Stamp ETL Lineage with `PROV-O` in Python (`rdflib`)**
>
> **Input:** An OpenAlex work `oa:work/W1` derived from `https://api.openalex.org/works/W1` and generated by ETL run `oa:run/2026-12-14`.
>
> **Task:** Add `PROV-O` triples linking `oa:work/W1` to both the upstream API `prov:Entity` and the `prov:Activity` run, then serialize as Turtle.
>
> **Expected Output:**
> ```text
> oa:work/W1 prov:wasDerivedFrom <https://api.openalex.org/works/W1> ;
>            prov:wasGeneratedBy oa:run/2026-12-14 .
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph, Namespace, RDF, URIRef
>
> OA = Namespace("https://kg.example.org/openalex/")
> PROV = Namespace("http://www.w3.org/ns/prov#")
>
> g = Graph()
> g.bind("oa", OA)
> g.bind("prov", PROV)
>
> work = OA["work/W1"]
> run = OA["run/2026-12-14"]
> g.add((run, RDF.type, PROV.Activity))
> g.add((work, PROV.wasDerivedFrom, URIRef("https://api.openalex.org/works/W1")))
> g.add((work, PROV.wasGeneratedBy, run))
> print(g.serialize(format="turtle"))
> ```
>
> **Why it works:** `PROV-O` separates *data lineage* (`prov:wasDerivedFrom` pointing to the source API record) from *execution lineage* (`prov:wasGeneratedBy` pointing to the `prov:Activity` ETL job), making debugging and audits straightforward.
>
> </details>

---

### Spot the Bug Challenge

Find the two vocabulary modeling bugs in this Turtle snippet:

```turtle
@prefix dc:   <http://purl.org/dc/elements/1.1/> .
@prefix oa:   <https://kg.example.org/openalex/> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .

oa:work/W1 dc:license "CC0" ;
           dc:subject oa:topic/KG .

oa:topic/KG a skos:Concept ;
            rdfs:subClassOf oa:topic/AI .
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Legacy `dc:` Instead of `dcterms:` + String License:** `dc:` (`elements/1.1/`) lacks formal IRI/datatype ranges, and `"CC0"` is an ambiguous string instead of the standard CC0 license IRI. Use `dcterms:license <https://creativecommons.org/publicdomain/zero/1.0/>`.
2. **`rdfs:subClassOf` on `skos:Concept` Individuals:** `oa:topic/KG` is an individual `skos:Concept`, not an `rdfs:Class`. Using `rdfs:subClassOf` confuses OWL reasoners; use `skos:broader` instead.

**Fixed Turtle:**
```turtle
@prefix dcterms: <http://purl.org/dc/terms/> .
@prefix oa:      <https://kg.example.org/openalex/> .
@prefix skos:    <http://www.w3.org/2004/02/skos/core#> .

oa:work/W1 dcterms:license <https://creativecommons.org/publicdomain/zero/1.0/> ;
           dcterms:subject oa:topic/KG .

oa:topic/KG a skos:Concept ;
            skos:broader oa:topic/AI .
```

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (**50M works**, **65,000 OpenAlex topics**), modeling topics with `rdfs:subClassOf` instead of `skos:broader`—or inventing custom `onto:paperTitle` predicates instead of `dcterms:title`—breaks both reasoning performance and external federation.

```mermaid
flowchart LR
  TP["65k Topics"] -->|"Anti-pattern: rdfs:subClassOf"| OWL["OWL Reasoner Class-Tree Blowup"]
  TP -->|"Best Practice: skos:broader"| SK["Fast SPARQL Property Path (skos:broader+)"]
  JSONL["OpenAlex JSONL"] -->|"export_openalex_rdf.py"| TTL["data/openalex_slice.ttl (schema, dcterms, foaf, skos, prov)"]
```

- **1x (1,000 works, 50 topics):** Custom predicates and `rdfs:subClassOf` appear to work in small `rdflib` scripts.
- **10x (50M works, 65k topics):** Enabling an OWL reasoner over 65k `rdfs:subClassOf` topic classes spikes materialization time and memory, whereas `skos:broader` queries run as simple indexed property paths (`skos:broader+`) in milliseconds.

---

### When to Use vs. When NOT to Use

| Vocabulary / Term | When to Use | When NOT to Use (Anti-Pattern) |
| :--- | :--- | :--- |
| **`dcterms:` (`DCTERMS`)** | Titles, creators, licenses, subjects (`dcterms:title`, `dcterms:license`) | Never use legacy `dc:` (`elements/1.1/`) in new graphs |
| **`skos:Concept` + `skos:broader`** | Topic taxonomies, synonyms (`skos:altLabel`), 4-level OpenAlex trees | Never use `rdfs:subClassOf` for topic individuals |
| **`prov:Activity` + `prov:wasDerivedFrom`** | Tracking ETL runs and upstream API URLs | Don't store pipeline timestamps only in log files |
| **`schema:` & `foaf:`** | `schema:ScholarlyArticle`, `schema:citation`, `foaf:Person`, `foaf:name` | Don't mint custom `onto:authorName` or `onto:paperTitle` |

---

### Explain Out Loud in 60s (Active Recall)

1. **Why should you reuse `schema:`, `dcterms:`, `foaf:`, `skos:`, and `prov:` before inventing `onto:` predicates?**
   <details>
   <summary>Model Answer</summary>
   Standard vocabularies give your Knowledge Graph immediate interoperability: search engines, Wikidata, SHACL validators, and external SPARQL queries already understand `dcterms:title`, `schema:ScholarlyArticle`, and `foaf:Person` without custom schema mapping. Reserve `onto:` only for domain-specific gaps.
   </details>

2. **Why is `skos:broader` preferred over `rdfs:subClassOf` for OpenAlex topics?**
   <details>
   <summary>Model Answer</summary>
   OpenAlex topics are `skos:Concept` individuals (values/tags), not ontological classes whose instances inherit properties. Using `skos:broader` and `skos:altLabel` models thesaurus hierarchies and synonyms cleanly without triggering unintended OWL class-inference explosions.
   </details>

3. **What is the difference between `prov:wasDerivedFrom` and `prov:wasGeneratedBy` in `PROV-O`?**
   <details>
   <summary>Model Answer</summary>
   `prov:wasDerivedFrom` links a generated entity (like `oa:work/W1`) to its upstream source entity (the OpenAlex API URL), whereas `prov:wasGeneratedBy` links it to the `prov:Activity` (the specific ETL script run or LLM job) that created it.
   </details>

---

## Interview questions

> [!interview]
> **Why should you model a 4-level topic taxonomy with `SKOS` (`skos:Concept`, `skos:broader`) instead of `rdfs:subClassOf`?**  
> `rdfs:subClassOf` models *ontological class inheritance* (every instance of Subclass is an instance of Superclass). Topics and subject tags are **individuals** (`skos:Concept`), not classes—using `skos:broader`, `skos:prefLabel`, and `skos:altLabel` avoids unintended OWL class-inference explosions while cleanly supporting synonyms and thesaurus trees.

> [!interview]
> **Why do knowledge engineers prefer `dcterms:` (`http://purl.org/dc/terms/`) over legacy `dc:` (`http://purl.org/dc/elements/1.1/`)?**  
> `dcterms:` defines formal domains and ranges (distinguishing IRI resources vs. typed literals), whereas legacy `dc:` leaves property ranges unconstrained.

> [!interview]
> **How do you track which ETL script or LLM pipeline produced a set of RDF triples using `PROV-O`?**  
> Model the ETL run as a `prov:Activity` (`oa:run/2026-11-30`), link generated entities via `prov:wasGeneratedBy`, and link back to the upstream API or source record via `prov:wasDerivedFrom`.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question Core RDF Vocabularies Quiz](/practice/quizzes/kg-core-rdf-vocabularies/).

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

> [!cheatsheet] Core RDF Vocabularies — Master Cheat Sheet
> ### 1. The 5 Essential Vocabularies
> - **`schema:` (`schema.org`):** `schema:ScholarlyArticle`, `schema:datePublished`, `schema:citation`.
> - **`dcterms:` (`Dublin Core Terms`):** `dcterms:title`, `dcterms:creator`, `dcterms:subject`, `dcterms:license`.
> - **`foaf:` (`FOAF`):** `foaf:Person`, `foaf:name`.
> - **`skos:` (`SKOS`):** `skos:Concept`, `skos:prefLabel`, `skos:altLabel`, `skos:broader`.
> - **`prov:` (`PROV-O`):** `prov:Activity`, `prov:wasDerivedFrom`, `prov:wasGeneratedBy`.
>
> ### 2. OpenAlex Export Mapping
> - **Works:** `rdf:type schema:ScholarlyArticle`, `dcterms:title`, `schema:datePublished`, `dcterms:license`, `prov:wasDerivedFrom`.
> - **Authors:** `rdf:type foaf:Person`, `foaf:name`, linked via `dcterms:creator`.
> - **Topics:** `rdf:type skos:Concept`, `skos:prefLabel`, `skos:broader` (subfield/field tree).
>
> ### 3. Vocabulary Checklist
> - [ ] Use `dcterms:` instead of legacy `dc:` for all new graphs
> - [ ] Use `skos:broader` / `skos:narrower` for topic hierarchies (not `rdfs:subClassOf`)
> - [ ] Attach `prov:wasDerivedFrom` and `dcterms:license` in `src/export_openalex_rdf.py`
> - [ ] Generate `data/openalex_slice.ttl` for Module 5 SPARQL queries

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
