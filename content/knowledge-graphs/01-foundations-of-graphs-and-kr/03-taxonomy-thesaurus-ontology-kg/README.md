---
title: "1.3 The Semantic Spectrum: Taxonomy, Thesaurus, Ontology, and Knowledge Graph"
seo_title: "Taxonomy vs Thesaurus vs Ontology vs Knowledge Graph (1.3)"
description: "Understand the semantic spectrum from controlled vocabularies and SKOS taxonomies to formal OWL ontologies and enterprise Knowledge Graphs."
slug: "taxonomy-thesaurus-ontology-kg"
primary_keyword: "taxonomy vs ontology vs knowledge graph"
secondary_keywords:
  - "semantic spectrum"
  - "thesaurus skos"
  - "formal ontology"
  - "knowledge graph vs ontology"
difficulty: "Beginner"
reading_time: "25 min"
prerequisites:
  - "1.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
---

# 1.3 · The Semantic Spectrum: Taxonomy, Thesaurus, Ontology, and Knowledge Graph

Teams often say *"We need an ontology!"* when all they actually need is a **taxonomy** (a clean category tree)—or they build a **tag list** when they really need logical rules and instance facts. Mixing up these terms wastes months of engineering time.

In Knowledge Engineering, semantic models sit along a **Semantic Spectrum** of increasing expressivity—from simple lists of terms all the way to machine-processable logic and populated Knowledge Graphs.

---

## Learning Objectives

- Distinguish controlled vocabularies, SKOS taxonomies, formal ontologies, and KGs.
- Classify real-world enterprise artifacts along the semantic spectrum.

---

## Prerequisites

- [Lesson 1.1: Comparing Relational, Document, and Graph Data Models](../01-relational-document-and-graph-models/README.md).

---

## Core Concepts

### 1. Controlled Vocabulary & Taxonomy
- **Controlled Vocabulary:** An approved, unambiguous list of terms (e.g., ISO country codes, official department names) eliminating typos and synonyms.
- **Taxonomy:** A **hierarchical** controlled vocabulary organizing terms into parent-child (`broader` / `narrower`) relationships.
  - *OpenAlex Example:* `Computer Science → Artificial Intelligence → Knowledge Graphs`.
- **Maturity:** **Widely used in industry** (e-commerce category trees, content tagging).

### 2. Thesaurus (`SKOS`)
- **Plain-English Explanation:** A taxonomy enriched with **synonyms** (`altLabel`), **definitions**, and **associative ("related") links** (`related`) across branches.
- **Real-World Standard:** **W3C SKOS** (Simple Knowledge Organization System).
- **Example:** *"LLM"* is an `altLabel` for *"Large Language Model"*, which is `related` to *"Information Retrieval"*.

### 3. Formal Ontology
- **Formal Definition (Gruber, 1993 / Guarino et al.):** An explicit specification of a shared conceptualization—defining **classes**, **properties**, **domains/ranges**, and **logical axioms** that constrain how concepts may relate.
- **Key Difference from Taxonomy:** A taxonomy only says `A is narrower than B`. An ontology says *"Every `JournalArticle` has at least one `Author` and a `publicationYear` integer, and `Author` is disjoint from `JournalArticle`."*

### 4. Knowledge Graph (`KG`)
- **Plain-English Explanation:** **Ontology/Schema + Populated Instance Data** connected together. An ontology is the blueprint; a Knowledge Graph is the blueprint *plus* millions of real facts (authors, papers, citations, institutions).

---

## The Semantic Spectrum Compared

| Artifact | Expressivity | Main Relations | Industry Example |
| :--- | :--- | :--- | :--- |
| **Controlled Vocabulary** | Low | Approved term list | ISO-3166 country codes |
| **Taxonomy** | Low–Medium | `broader` / `narrower` | Amazon product categories |
| **Thesaurus (SKOS)** | Medium | `broader`, `related`, `altLabel` | Library of Congress Subject Headings |
| **Ontology (OWL 2)** | High | Classes, properties, axioms, disjointness | SNOMED CT, FIBO |
| **Knowledge Graph** | Schema + Instances | All above + populated entities & facts | Google KG, OpenAlex KG |

---

## Visual Diagram

```mermaid
flowchart LR
  CV["Controlled Vocabulary<br/>(Approved Terms)"] --> TX["Taxonomy<br/>(Parent / Child Tree)"]
  TX --> TH["Thesaurus (SKOS)<br/>(+ Synonyms & Related)"]
  TH --> ON["Ontology (OWL 2)<br/>(+ Axioms & Constraints)"]
  ON --> KG["Knowledge Graph<br/>(Ontology + Real Instances)"]
```

*Caption: Moving left to right along the Semantic Spectrum increases semantic precision and machine reasoning power.*

---

## Hands-On Walkthrough: Represent the Spectrum in Python

Create `src/m1_semantic_spectrum.py` showing how OpenAlex data maps across all four layers:

```python
CONTROLLED_LANGUAGES = {"en", "es", "fr", "de"}

TAXONOMY_PARENT = {
    "Knowledge Graphs": "Artificial Intelligence",
    "Artificial Intelligence": "Computer Science",
}

THESAURUS_SYNONYMS = {
    "KG": "Knowledge Graphs",
    "GraphRAG": "Knowledge Graphs",
}


def resolve_topic(term: str) -> list[str]:
    canonical = THESAURUS_SYNONYMS.get(term, term)
    chain = [canonical]
    while canonical in TAXONOMY_PARENT:
        canonical = TAXONOMY_PARENT[canonical]
        chain.append(canonical)
    return chain


if __name__ == "__main__":
    print("Synonym + Taxonomy chain for 'GraphRAG':", resolve_topic("GraphRAG"))
```

**Expected Output:**
```text
Synonym + Taxonomy chain for 'GraphRAG': ['Knowledge Graphs', 'Artificial Intelligence', 'Computer Science']
```

---

## Common Mistakes

1. **Mistake:** Building a full OWL 2 ontology when a simple SKOS taxonomy solves the search problem.
   - **Fix:** Start at the lowest point on the spectrum that answers your competency questions.
2. **Mistake:** Calling a raw table of unlinked tags an "ontology."
   - **Fix:** Without typed properties and logical axioms, it is a vocabulary or taxonomy, not an ontology.

---

## Practice Exercises

### Easy: Classify 3 Artifacts
Classify (a) HTTP status codes, (b) a nested folder tree of engineering docs, and (c) an OWL schema defining `VeganProduct`.

<details>
<summary>Show Solution</summary>

- (a) Controlled Vocabulary
- (b) Taxonomy
- (c) Formal Ontology

</details>

### Medium: Add `related` Links
Extend `src/m1_semantic_spectrum.py` with a `RELATED_TOPICS` dictionary so searching `"Knowledge Graphs"` also suggests `"Databases"`.

<details>
<summary>Show Solution</summary>

```python
RELATED_TOPICS = {"Knowledge Graphs": ["Databases", "Semantic Web"]}
print("Related:", RELATED_TOPICS.get("Knowledge Graphs", []))
```

</details>

### Challenging: Ontology vs. KG Split
Given `"Ada Lovelace authored 'Notes on the Analytical Engine', which is a JournalArticle"`, separate the **Ontology** statements from the **Knowledge Graph instance** statements.

<details>
<summary>Show Solution</summary>

- **Ontology:** `JournalArticle rdfs:subClassOf Work`, `authored rdfs:domain Author; rdfs:range Work`.
- **Instance facts:** `oa:ada a Author`, `oa:paper_1 a JournalArticle`, `oa:ada authored oa:paper_1`.

</details>

---

## Quiz

1. Which artifact adds synonyms (`altLabel`) and associative (`related`) links to a taxonomy?
   - A) Controlled vocabulary
   - B) Thesaurus (e.g., SKOS)
   - C) Primary key
   - D) CSV header
2. What distinguishes a Knowledge Graph from a standalone Ontology?
   - A) A Knowledge Graph includes populated real-world instance data alongside the schema/ontology
   - B) An Ontology cannot have classes
   - C) A Knowledge Graph cannot use IRIs
   - D) They are identical
3. Which standard is purpose-built by W3C for taxonomies and thesauri?
   - A) SQL
   - B) SKOS
   - C) HTML
   - D) YAML
4. Moving right on the Semantic Spectrum increases:
   - A) Ambiguity
   - B) Formal semantics and machine reasoning capability
   - C) Syntax errors
   - D) Latency only
5. An e-commerce site with `Electronics > Audio > Headphones` (no axioms, no synonyms) is best described as a:
   - A) Taxonomy
   - B) OWL 2 DL Reasoner
   - C) SHACL Shape
   - D) Bolt Protocol

<details>
<summary>Show Answer Key</summary>

1. **B** — Thesauri extend taxonomies with synonyms and associative relationships.
2. **A** — KG = Schema/Ontology + Instance Facts.
3. **B** — Simple Knowledge Organization System (SKOS).
4. **B** — Expressivity and formal machine-interpretable semantics increase.
5. **A** — A pure parent-child category tree is a taxonomy.

</details>

---

## Guided Project Update
- **Added:** `src/m1_semantic_spectrum.py` illustrating synonym normalization + taxonomy rollup for OpenAlex topics.

---

## Summary
1. The **Semantic Spectrum** runs from Controlled Vocabularies → Taxonomies → Thesauri → Ontologies → Knowledge Graphs.
2. **Controlled Vocabularies** standardize names; **Taxonomies** add parent-child trees.
3. **Thesauri (SKOS)** add synonyms and cross-branch `related` links.
4. **Ontologies** define formal classes, properties, and logical axioms.
5. **Knowledge Graphs** combine schemas/ontologies with populated real-world facts.

---

## Glossary
- **Controlled Vocabulary:** A curated, standardized list of unambiguous terms.
- **Taxonomy:** A hierarchical classification of terms into parent-child (`broader`/`narrower`) relationships.
- **Thesaurus:** A taxonomy extended with synonyms (`altLabel`) and associative (`related`) links.
- **SKOS (Simple Knowledge Organization System):** A W3C standard vocabulary for representing taxonomies and thesauri in RDF.

---

## Next Lesson
In [Lesson 1.4: Knowledge Representation Fundamentals](../04-knowledge-representation-fundamentals/README.md), you will learn the foundational split between **TBox** (schema/rules) and **ABox** (instance assertions).

---

## Further Reading
- [SKOS Simple Knowledge Organization System Primer](https://www.w3.org/TR/skos-primer/) — W3C Working Group Note
- [OWL 2 Web Ontology Language Primer](https://www.w3.org/TR/owl2-primer/) — W3C Recommendation
- *Toward Principles for the Design of Ontologies Used for Knowledge Sharing* — Thomas R. Gruber (1993)

---

## BIBLE UPDATE
- **Lesson:** `1.3 — The Semantic Spectrum` — Defined Controlled Vocabulary, Taxonomy, Thesaurus (SKOS), Ontology, and KG distinctions.
- **New Glossary Entries:** `Controlled Vocabulary`, `Taxonomy`, `Thesaurus`, `SKOS`.
- **Project Schema & State:** `src/m1_semantic_spectrum.py` added.
- **Technical Decisions:** None.
- **Verification Items:** None.
