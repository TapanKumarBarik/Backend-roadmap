---
title: "4.5 Linked Data Principles, 5-Star Open Data, and FAIR Principles"
seo_title: "Linked Data, 5-Star Open Data & FAIR Principles (Lesson 4.5)"
description: "Apply Tim Berners-Lee's 4 Linked Data rules, the 5-Star Open Data model, and FAIR principles (Findable, Accessible, Interoperable, Reusable)."
slug: "linked-data-and-fair-principles"
primary_keyword: "linked data and fair principles"
secondary_keywords:
  - "tim berners-lee 4 rules linked data"
  - "5 star open data"
  - "fair data principles knowledge graph"
difficulty: "Beginner"
reading_time: "25 min"
prerequisites:
  - "4.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
---

# 4.5 · Linked Data Principles, 5-Star Open Data, and FAIR Principles

Publishing a ZIP file of CSVs on a webpage technically puts data on the web—but a script still can't look up an author's ID, follow a link to their university, or know what license applies without human guesswork.

**Linked Data** (coined by Tim Berners-Lee in 2006) and **FAIR Principles** (Wilkinson et al., 2016) turn isolated data dumps into a connected, machine-actionable web of knowledge.

---

## Learning Objectives

- Apply Tim Berners-Lee's 4 Linked Data rules and 5-Star Open Data model.
- Connect Linked Data to **FAIR** (Findable, Accessible, Interoperable, Reusable).

---

## Prerequisites

- [Lesson 4.1: RDF Fundamentals](../01-rdf-fundamentals-triples-iris-literals-blanks/README.md).

---

## Core Concepts

### 1. Tim Berners-Lee's 4 Rules of Linked Data
1. Use **URIs/IRIs** as names for things.
2. Use **HTTP URIs** so people and software can look up those names.
3. When someone looks up a URI, provide useful information using standards (**RDF**, **SPARQL**).
4. Include **links to other URIs** (e.g., `owl:sameAs` or `rdfs:seeAlso` to Wikidata/ORCID/ROR) so consumers can discover more things!

### 2. The 5-Star Open Data Scale
- ★ **1-Star:** Available on the web under an open license (e.g., PDF).
- ★★ **2-Star:** Machine-readable structured data (e.g., Excel `.xlsx`).
- ★★★ **3-Star:** Non-proprietary format (e.g., CSV, JSON).
- ★★★★ **4-Star:** Uses W3C open standards (RDF + IRIs) so anyone can point to individual entities.
- ★★★★★ **5-Star:** Linked to *other* people's data to provide context (e.g., linking our OpenAlex institutions to **Wikidata** & **ROR**).

### 3. FAIR Principles
- **F**indable (persistent IDs + rich metadata) · **A**ccessible (standard HTTP/SPARQL retrieval) · **I**nteroperable (RDF + shared vocabularies) · **R**eusable (explicit machine-readable license like `CC0 1.0` + `PROV-O` provenance).

---

## Visual Diagram: From 1-Star PDF to 5-Star FAIR Linked Data

```mermaid
flowchart LR
  S1["1★ PDF"] --> S2["2★ Excel"] --> S3["3★ CSV/JSON"] --> S4["4★ RDF + IRIs"] --> S5["5★ Linked to Wikidata / ORCID / ROR"]
```

---

## Hands-On Walkthrough: Audit a Dataset Against FAIR in Python

```python
def fair_audit(has_pid: bool, http_resolvable: bool, uses_rdf_vocab: bool, has_license_iri: bool) -> dict:
    return {
        "Findable": has_pid,
        "Accessible": http_resolvable,
        "Interoperable": uses_rdf_vocab,
        "Reusable": has_license_iri,
        "score": sum([has_pid, http_resolvable, uses_rdf_vocab, has_license_iri]),
    }


if __name__ == "__main__":
    print("OpenAlex Slice:", fair_audit(True, True, True, True))
```

---

## Common Mistakes

1. **Mistake:** Minting `urn:uuid:...` instead of HTTP(S) IRIs when publishing public Linked Data.
   - **Fix:** Use `https://` IRIs so they can be dereferenced over HTTP.
2. **Mistake:** Publishing RDF without an explicit `dcterms:license` triple (failing the **R** in FAIR).

---

## Practice Exercises

### Easy: Rate a CSV
Where does an open-licensed CSV with no IRIs sit on the 5-Star scale?

<details>
<summary>Show Solution</summary>

**3-Star** (open license + machine-readable + non-proprietary format, but not RDF/linked).

</details>

### Medium: Turn 4-Star into 5-Star
What single triple turns a 4-Star OpenAlex Institution into 5-Star Linked Data?

<details>
<summary>Show Solution</summary>

`oa:I1 owl:sameAs <https://www.wikidata.org/entity/Q49108> .` (linking to an external authority).

</details>

### Challenging: Add `dcterms:license` & `rdfs:seeAlso`
Add both triples for an OpenAlex work in `rdflib` and serialize as Turtle.

<details>
<summary>Show Solution</summary>

```python
g.add((work, DCTERMS.license, URIRef("https://creativecommons.org/publicdomain/zero/1.0/")))
g.add((work, RDFS.seeAlso, URIRef("https://openalex.org/W1")))
```

</details>

---

## Quiz

1. What distinguishes **5-Star** Open Data from **4-Star** Open Data?
   - A) 5-Star links your RDF entities to external datasets (e.g., Wikidata, ORCID, ROR)
   - B) 5-Star uses Excel
   - C) 5-Star removes licenses
   - D) 5-Star disables HTTP
2. What does the **R** in **FAIR** stand for?
   - A) Reusable (clear license + provenance)
   - B) Relational
   - C) Random
   - D) Restricted
3. Which of Tim Berners-Lee's 4 rules enables looking up an entity over the web?
   - A) Use HTTP(S) URIs
   - B) Use Blank Nodes
   - C) Use PDFs
   - D) Use local integers

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** Explicit `dcterms:license` (`CC0 1.0`) and external linking (`rdfs:seeAlso` / `owl:sameAs`) conventions for FAIR compliance.

---

## Summary
1. Linked Data uses **HTTP IRIs**, **RDF/SPARQL**, and **external links**.
2. **5-Star Open Data** progresses from PDFs to interlinked RDF.
3. **FAIR** ensures Knowledge Graphs are Findable, Accessible, Interoperable, and Reusable.

---

## Glossary
- **Linked Data:** Publishing structured RDF using HTTP IRIs and links to external datasets so machines can follow connections across the web.
- **5-Star Open Data:** Tim Berners-Lee's maturity model for open data, culminating in interlinked RDF (5★).
- **FAIR Principles:** Guidelines ensuring data is Findable, Accessible, Interoperable, and Reusable.

---

## Next Lesson
In [Lesson 4.6: Core Vocabularies: `schema.org`, `SKOS`, `Dublin Core`, `FOAF`, and `PROV-O`](../06-core-vocabularies-schema-skos-dc-foaf-provo/README.md), you will reuse battle-tested standard vocabularies instead of reinventing predicates from scratch.

---

## Further Reading
- [5-Star Open Data](https://5stardata.info/en/) — Tim Berners-Lee
- [GO FAIR: FAIR Principles](https://www.go-fair.org/fair-principles/) — GO FAIR Initiative
- [Linked Data Design Issues](https://www.w3.org/DesignIssues/LinkedData.html) — W3C

---

## BIBLE UPDATE
- **Lesson:** `4.5 — Linked Data & FAIR Principles` — Covered 4 Linked Data rules, 5-Star scale, and FAIR audit.
- **New Glossary Entries:** `Linked Data`, `5-Star Open Data`, `FAIR Principles`.
- **Project Schema & State:** Added FAIR `dcterms:license` requirement.
- **Technical Decisions:** Use `https://` IRIs + explicit `dcterms:license` on all exported graphs.
- **Verification Items:** None.
