# 1.3 · The Semantic Spectrum: Taxonomy, Thesaurus, Ontology, and Knowledge Graph

<!-- hero: hld -->
**Track 01: Foundations of Graphs & Knowledge Representation · Lesson 3 of 6** · Prerequisites: [Lesson 1.1: Comparing Relational, Document, and Graph Data Models](../01-relational-document-and-graph-models/README.md)

> [!sixty]
> 1. **Semantic models sit on a spectrum of expressivity.** Controlled Vocabulary → Taxonomy → Thesaurus (SKOS) → Ontology (OWL 2) → Knowledge Graph.
> 2. **Controlled vocabularies & taxonomies standardize hierarchy.** Vocabularies eliminate typos; taxonomies add `broader`/`narrower` parent-child trees (like `Computer Science → AI → Knowledge Graphs`).
> 3. **Thesauri (SKOS) add synonyms and associative links.** `altLabel` maps `"GraphRAG"` or `"KG"` to canonical concepts, and `related` links across branches.
> 4. **Ontologies add formal logic; Knowledge Graphs add instance data.** An ontology defines classes, properties, and axioms (the blueprint); a Knowledge Graph pairs that blueprint with millions of populated facts.
> 5. **Start at the lowest point on the spectrum that solves your problem.** Don't spend six months building an OWL 2 ontology when a clean SKOS taxonomy answers your competency questions.

Teams often say *"We need an ontology!"* when all they actually need is a **taxonomy** (a clean category tree)—or they build a **tag list** when they really need logical rules and instance facts. Mixing up these terms wastes months of engineering time.

In Knowledge Engineering, semantic models sit along a **Semantic Spectrum** of increasing expressivity—from simple lists of terms all the way to machine-processable logic and populated Knowledge Graphs.

---

## Roadmap

After this lesson, you will be able to:
- Distinguish controlled vocabularies, taxonomies, SKOS thesauri, formal ontologies, and Knowledge Graphs.
- Classify real-world enterprise artifacts along the Semantic Spectrum.
- Implement synonym resolution and taxonomy rollup in Python.

> [!key]
> Start at the **lowest level of the Semantic Spectrum** (Vocabulary → Taxonomy → SKOS Thesaurus → OWL 2 Ontology → Knowledge Graph) that satisfies your competency questions—and never confuse a tag list with an ontology.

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

> [!model]
> **Blueprint vs. Building:** An **Ontology** is the architectural blueprint (`JournalArticle subClassOf Work`, `Author disjointWith Work`), while a **Knowledge Graph** is the blueprint *plus* all the concrete bricks (`oa:ada authored oa:paper_1`).

> [!pitfall]
> **Over-Engineering & Mislabeling:** Teams often demand a full OWL 2 ontology when a lightweight SKOS taxonomy suffices—or conversely, call an unlinked bag of string tags an "ontology." Match expressivity to actual reasoning needs.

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
flowchart TD
  CV["Controlled Vocabulary"] --> TX["Taxonomy (Parent / Child)"]
  TX --> TH["Thesaurus / SKOS (+ Synonyms)"]
  TH --> ON["Ontology / OWL 2 (+ Axioms)"]
  ON --> KG["Knowledge Graph (Ontology + Data)"]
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

## Practice Labs & Active Recall

### Query Resolution Across the Semantic Spectrum

```mermaid
flowchart LR
  Q["User Query:<br/>'GraphRAG'"] --> TH["SKOS Thesaurus<br/>altLabel -> 'Knowledge Graphs'"]
  TH --> TX["Taxonomy<br/>broader -> 'AI' -> 'CS'"]
  TX --> KG["KG Instance Lookup<br/>Works tagged in subtree"]
```

*Caption: A thesaurus resolves synonyms first, the taxonomy rolls up/down the hierarchy, and the Knowledge Graph retrieves matching entity instances.*

### In-Page Guided Labs

> [!exercise] Lab 1: Build a Polyhierarchy Taxonomy Rollup (`broader` DAG)
> **Goal:** Extend `src/m1_semantic_spectrum.py` so a concept can have **multiple** parents (a SKOS polyhierarchy DAG, not just a single-parent dict), and compute all unique ancestors without infinite loops.
>
> **Input:** `"Knowledge Graphs"` has parents `["Artificial Intelligence", "Databases"]`, both of which have parent `["Computer Science"]`.
>
> **Expected Output:**
> ```text
> Ancestors of 'GraphRAG': ['Knowledge Graphs', 'Artificial Intelligence', 'Databases', 'Computer Science']
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Replace `TAXONOMY_PARENT: dict[str, str]` with `dict[str, list[str]]` and run BFS with a `visited` set:
>    ```python
>    from collections import deque
>
>    BROADER = {
>        "Knowledge Graphs": ["Artificial Intelligence", "Databases"],
>        "Artificial Intelligence": ["Computer Science"],
>        "Databases": ["Computer Science"],
>    }
>    SYNONYMS = {"GraphRAG": "Knowledge Graphs", "KG": "Knowledge Graphs"}
>
>    def all_ancestors(term: str) -> list[str]:
>        start = SYNONYMS.get(term, term)
>        visited = {start}
>        order = [start]
>        q = deque([start])
>        while q:
>            cur = q.popleft()
>            for parent in BROADER.get(cur, []):
>                if parent not in visited:
>                    visited.add(parent)
>                    order.append(parent)
>                    q.append(parent)
>        return order
>    ```
> 2. **Why it works:** Real SKOS taxonomies are DAGs (diamond shapes), so BFS + `visited` avoids duplicating `"Computer Science"` or looping on accidental `broader` cycles.
>
> </details>

> [!exercise] Lab 2: Classify & Upgrade a Toy Tagging System
> **Goal:** Given a messy tag list `["AI", "Artificial Intelligence", "ML", "Machine Learning", "Deep Learning"]`, design the minimal Semantic Spectrum upgrade that fixes search recall.
>
> **Input:** 5 unlinked string tags on blog posts.
>
> **Expected Output:**
> - **Controlled Vocabulary + SKOS Thesaurus:** Canonical `prefLabel` (`"Artificial Intelligence"`, `"Machine Learning"`, `"Deep Learning"`), `altLabel` (`"AI"`, `"ML"`), and `broader` (`Deep Learning -> Machine Learning -> Artificial Intelligence`).
> - **No OWL 2 Ontology needed** unless you also need formal class disjointness or property cardinality reasoning.
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Map abbreviations (`"AI"`, `"ML"`) as `skos:altLabel` synonyms, not separate categories.
> 2. Connect `"Deep Learning" skos:broader "Machine Learning" skos:broader "Artificial Intelligence"`.
> 3. **Why it works:** Staying at the **SKOS Thesaurus** tier solves synonym recall and hierarchical facet filtering in days, avoiding months of unnecessary OWL 2 ontology engineering.
>
> </details>

### Spot the Bug Challenge

Diagnose what goes wrong in this synonym + taxonomy resolver when someone adds a reciprocal `related` or accidental cycle:

```python
PARENTS = {
    "Knowledge Graphs": "Semantic Web",
    "Semantic Web": "Knowledge Graphs",  # Accidental cycle in messy data
}

def resolve_chain(term: str) -> list[str]:
    chain = [term]
    while term in PARENTS:
        term = PARENTS[term]
        chain.append(term)
    return chain
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug (Infinite loop + unbounded memory):** `while term in PARENTS:` has no `seen` / `visited` set. On any cycle (`Knowledge Graphs <-> Semantic Web`), `chain` grows forever until Python runs out of memory!
2. **Fix:** Maintain `seen = {term}` and stop (or raise a cycle-validation error) if `nxt in seen`.

</details>

### What Breaks at 10x Scale? & Trace

Suppose your enterprise taxonomy grows **10x** from **500 concepts** to **5,000+ concepts** (e.g., OpenAlex's ~4,500 Topics across 4 levels) and **10x more teams** tag content:

1. **Uncontrolled Flat Tags (No Spectrum Discipline):** Without `prefLabel`/`altLabel` canonicalization, `"LLM"`, `"LLMs"`, `"Large Language Model"`, and `"large-language-models"` splinter into 4+ separate buckets—cutting search recall by 50–75% and breaking analytics rollups.
2. **Premature Heavy OWL 2 Ontology:** Conversely, modeling 5,000 topics as full OWL 2 DL classes with complex restrictions when you only need `skos:broader` / `skos:altLabel` slows reasoners and blocks domain experts from editing simple SKOS concepts.
3. **Trace:** `10x Teams + No SKOS altLabel -> 4x Synonym Fragmentation -> Broken Facet Counts & Low Search Recall`.

### When to Use vs. When NOT to Use Each Spectrum Tier

| Tier | Use When... | Anti-Pattern / Do NOT Use When... |
| :--- | :--- | :--- |
| **Controlled Vocabulary** | Fixed codes (ISO countries, currencies, status enums) | You need parent-child rollups or synonyms |
| **Taxonomy / SKOS Thesaurus** | Search facets, synonym expansion (`altLabel`), multi-parent topic trees | You need formal logical inference (`owl:disjointWith`, cardinality) |
| **OWL 2 Ontology** | Cross-org data integration, automated consistency & class inference | **Anti-pattern:** Using OWL 2 just for simple product categories |
| **Knowledge Graph** | Combining schema/semantics with populated entity & edge facts | **Anti-pattern:** Calling an unlinked bag of string tags a "KG" |

### Explain Out Loud in 60s (Active Recall)

1. **What is the difference between a Taxonomy and a SKOS Thesaurus?**
   <details>
   <summary>Model Answer</summary>

   A **Taxonomy** organizes canonical terms into parent-child (`broader`/`narrower`) hierarchies. A **SKOS Thesaurus** adds synonym mappings (`altLabel`), definitions, and cross-branch associative links (`related`) so queries for `"KG"` or `"GraphRAG"` resolve to `"Knowledge Graphs"`.
   </details>

2. **How do an Ontology and a Knowledge Graph relate to each other?**
   <details>
   <summary>Model Answer</summary>

   An **Ontology** is the formal blueprint (classes, properties, domains/ranges, and logical axioms—the TBox), while a **Knowledge Graph** pairs that blueprint with populated real-world entities and relationships (the ABox).
   </details>

3. **Why should you start at the lowest point on the Semantic Spectrum that solves your problem?**
   <details>
   <summary>Model Answer</summary>

   Higher expressivity (OWL 2 DL) adds modeling complexity, governance overhead, and reasoning cost. If a controlled vocabulary or SKOS thesaurus already answers your competency questions, shipping it avoids months of over-engineering.
   </details>

---

## Interview questions

> [!interview]
> **What is the difference between a Taxonomy, a SKOS Thesaurus, and an OWL 2 Ontology?**  
> A **Taxonomy** organizes terms in `broader`/`narrower` parent-child hierarchies. A **SKOS Thesaurus** adds synonyms (`altLabel`), definitions, and cross-branch associative links (`related`). An **OWL 2 Ontology** adds formal logic: typed classes, property domains/ranges, cardinality restrictions, and disjointness axioms for automated reasoning.

> [!interview]
> **How is a Knowledge Graph different from an Ontology?**  
> An ontology defines the schema and logical rules (the TBox), whereas a **Knowledge Graph** combines the ontology/schema with populated real-world entity instances and relationships (the ABox).

> [!interview]
> **How do you decide where on the Semantic Spectrum to start a new enterprise project?**  
> Start at the **lowest expressivity** that answers your competency questions: use a controlled vocabulary for canonical codes, a SKOS taxonomy/thesaurus for search facets and synonym expansion, and an OWL 2 ontology only when you need automated consistency checking or logical inference.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Semantic Spectrum Quiz](/practice/quizzes/kg-taxonomy-thesaurus-ontology-kg/).

<details>
<summary><strong>1. Which artifact adds synonyms (<code>altLabel</code>) and associative (<code>related</code>) links to a taxonomy?</strong></summary>

A **Thesaurus** (e.g., W3C **SKOS**).
</details>

<details>
<summary><strong>2. What distinguishes a Knowledge Graph from a standalone Ontology?</strong></summary>

A Knowledge Graph includes **populated real-world instance data** alongside the schema/ontology (`KG = Ontology + Instance Facts`).
</details>

<details>
<summary><strong>3. Which standard is purpose-built by W3C for taxonomies and thesauri?</strong></summary>

**SKOS** (*Simple Knowledge Organization System*).
</details>

<details>
<summary><strong>4. Moving right on the Semantic Spectrum increases:</strong></summary>

**Formal semantics** and **machine reasoning capability**.
</details>

<details>
<summary><strong>5. An e-commerce site with <code>Electronics &gt; Audio &gt; Headphones</code> (no axioms, no synonyms) is best described as a:</strong></summary>

**Taxonomy** — a pure parent-child category tree.
</details>

---

> [!cheatsheet] The Semantic Spectrum — Master Cheat Sheet
> ### 1. Spectrum Ladder (Low → High Expressivity)
> - **Controlled Vocabulary:** Approved term list (ISO codes).
> - **Taxonomy:** Parent-child `broader`/`narrower` tree/DAG.
> - **Thesaurus (SKOS):** Adds `altLabel` (synonyms) and `related` links.
> - **Ontology (OWL 2):** Adds classes, properties, domains/ranges, and logical axioms.
> - **Knowledge Graph:** Ontology/schema + populated instance facts.
>
> ### 2. Design Rule
> - Pick the **simplest** layer that answers your competency questions; don't build OWL axioms if SKOS `altLabel` + `broader` already solves search.
>
> ### 3. Spectrum Checklist
> - [ ] Separated schema/ontology axioms from instance facts
> - [ ] Normalized synonyms (`altLabel`) before walking `broader` chains
> - [ ] Run `python src/m1_semantic_spectrum.py` cleanly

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
