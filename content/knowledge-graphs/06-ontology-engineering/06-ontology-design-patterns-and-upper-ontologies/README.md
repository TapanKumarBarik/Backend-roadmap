# Lesson 6.6: Ontology Design Patterns & Upper Ontologies

<!-- hero: hld -->
**Track 06: Ontology Engineering · Lesson 6 of 8** · Prerequisites: [Lesson 6.1](../01-rdfs-classes-subclasses-domain-range/README.md)–[Lesson 6.5](../05-ontology-engineering-in-protege/README.md) · ~40 minutes · Intermediate

> [!sixty]
> 1. **RDF triples are strictly binary (`subject, predicate, object`).** To attach attributes like `authorPosition`, `isCorresponding`, or `withAffiliation` to a relationship, reify it into a first-class node using the **N-ary Relation / Agent-Role ODP** (`:Authorship`).
> 2. **Mark `:Authorship` links with `owl:FunctionalProperty`.** Making `:contributor`, `:forWork`, and `:authorPosition` functional ensures a single `:Authorship` record cannot point to two different papers or researchers.
> 3. **Know when to use RDF-star vs. N-ary ODP.** Use RDF-star for lightweight provenance or confidence metadata on a single triple; use a full N-ary class when a relationship connects 3+ entities and needs SHACL/OWL validation.
> 4. **Prefer lightweight industry vocabularies over heavy Upper Ontologies.** Align to **Schema.org**, **SKOS**, and **PROV-O** for 90% of industry KGs; reserve **BFO** and **DOLCE** `[Academic/Niche]` for strict biomedical or defense interoperability.
> 5. **Query N-ary patterns cleanly with SPARQL property paths.** Traverse `:Authorship` nodes using `:contributor/rdfs:label` and `:forWork/:title` in `rdflib 7.6.0`.

## Roadmap

Binary triples break down as soon as a relationship carries role, time, or affiliation metadata. You need reusable modeling patterns and a clear strategy for vocabulary reuse.

After this lesson you will be able to:
- Model multi-attribute relationships in RDF using the **N-ary Relation** and **Agent-Role** Ontology Design Patterns (ODPs).
- Implement and query an `:Authorship` ODP in Turtle and Python (`rdflib 7.6.0`).
- Distinguish when to use RDF-star versus a reified N-ary class.
- Choose pragmatically between lightweight web vocabularies (`Schema.org`, `PROV-O`, `SKOS`) and formal upper ontologies (`BFO`, `DOLCE`).

> [!key]
> When a relationship connects three or more entities or carries its own attributes (like author position and paper-specific affiliation), turn the relationship itself into a first-class N-ary node—and reuse `Schema.org`/`SKOS`/`PROV-O` before reaching for a formal upper ontology.

---

Every RDF triple has **one subject, one predicate, and one object**—a binary relationship. That works great for `"Alice authored Paper X"`.

Now ask a realistic question: *"Alice authored Paper X **as First Author**, **affiliated with MIT**, **in 2024**."*

A naive triple `oa:alice :authored oa:paperX` has nowhere to attach `"First Author"` or `"affiliated with MIT"`! If you instead attach `:affiliatedWith oa:MIT` directly to `oa:alice`, you lose which paper that affiliation applied to when Alice moves to Stanford in 2025.

In this lesson, you will solve this classic Knowledge Graph problem using **Ontology Design Patterns (ODPs)**—specifically the **N-ary Relation / Agent-Role pattern**—and understand when to reuse lightweight web vocabularies (**Schema.org**) versus formal **Upper Ontologies** (**BFO**, **DOLCE** `[Academic/Niche]`).

---

## 1. What Is an Ontology Design Pattern (ODP)?

Just like Software Design Patterns (Factory, Strategy, Observer) solve recurring code structure problems, an **Ontology Design Pattern (ODP)** is a reusable modeling blueprint for recurring Knowledge Graph structure problems.

The three most practical ODPs for backend and KG engineers are:
1. **N-ary Relation (Reified Event / Contribution):** Turning a relationship that carries extra attributes (role, timestamp, rank, confidence) into a first-class node.
2. **Agent-Role Pattern:** Separating *who* someone is (`:Researcher`) from the temporary *role* they played (`:Authorship` with `authorOrder = 1`, `isCorresponding = true`).
3. **Time-Indexed Situation:** Capturing facts that change over time (e.g., an affiliation valid from `2020` to `2024`).

```mermaid
flowchart TD
    A["oa:alice (:Researcher)"] <-->|":hasContributor /<br/>:contributor"| C["oa:authorship_1 (:Authorship)<br/>:authorPosition 1 (xsd:integer)<br/>:isCorresponding true (xsd:boolean)"]
    C -->|":forWork"| W["oa:paperX (:Work)"]
    C -->|":withAffiliation"| I["oa:mit (:Institution)"]
```

Look how clean that is:
- `oa:alice` can be `:affiliatedWith oa:mit` on `paperX` (2024) and `:affiliatedWith oa:stanford` on `paperY` (2025) with **zero ambiguity**.
- Every attribute of the authorship (`:authorPosition`, `:isCorresponding`, `:withAffiliation`) hangs cleanly off `:Authorship`.

> [!NOTE]
> **Remember RDF-star (Lesson 4.4)?** RDF 1.2 / RDF-star (`<< oa:alice :authored oa:paperX >> :authorPosition 1 .`) is great for lightweight *provenance* or *confidence* metadata on a single triple. When a relationship itself connects **3+ entities** (Researcher + Work + Institution + Position), a full **N-ary `:Authorship` class** is much easier to query, validate with SHACL, and reason over in OWL 2.

> [!model]
> Think of an **N-ary `:Authorship` node** like a **join table with payload columns** (`authorships(researcher_id, work_id, institution_id, author_position)`) in a relational database: instead of cramming paper-specific attributes onto `Researcher`, you promote the event/contribution to its own entity.

---

## 2. Implementing the Agent-Role / Authorship ODP in Turtle & Python

Let's model Alice's authorship of `oa:paperX` using the **Authorship ODP** and query it with `rdflib 7.6.0`:

```python
from rdflib import Graph

ttl = """
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix oa:   <https://kg.example.org/openalex/> .
@prefix owl:  <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

# --- TBox (ODP Classes & Properties) ---
:Authorship a owl:Class ;
    rdfs:label "Authorship Contribution"@en .

:contributor a owl:ObjectProperty, owl:FunctionalProperty ;
    rdfs:domain :Authorship ;
    rdfs:range :Researcher .

:forWork a owl:ObjectProperty, owl:FunctionalProperty ;
    rdfs:domain :Authorship ;
    rdfs:range :Work .

:withAffiliation a owl:ObjectProperty ;
    rdfs:domain :Authorship ;
    rdfs:range :Institution .

:authorPosition a owl:DatatypeProperty, owl:FunctionalProperty ;
    rdfs:domain :Authorship ;
    rdfs:range xsd:integer .

# --- ABox (Instance Data) ---
oa:alice a :Researcher ; rdfs:label "Alice Smith" .
oa:paperX a :Work ; :title "Graph Reasoners at Scale" .
oa:mit a :Institution ; rdfs:label "MIT" .

oa:authorship_1 a :Authorship ;
    :contributor oa:alice ;
    :forWork oa:paperX ;
    :withAffiliation oa:mit ;
    :authorPosition 1 .
"""

g = Graph().parse(data=ttl, format="turtle")

query = """
PREFIX : <https://kg.example.org/openalex/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?researcherName ?paperTitle ?instName ?pos WHERE {
    ?auth a :Authorship ;
          :contributor/rdfs:label ?researcherName ;
          :forWork/:title ?paperTitle ;
          :withAffiliation/rdfs:label ?instName ;
          :authorPosition ?pos .
}
"""
for row in g.query(query):
    print(f"#{row.pos} {row.researcherName} ({row.instName}) -> {row.paperTitle}")
```

**Output:**
```text
#1 Alice Smith (MIT) -> Graph Reasoners at Scale
```

---

## 3. Reusing Existing Vocabularies vs. Upper Ontologies

Before writing your own classes from scratch, always ask: **Should I reuse an existing vocabulary, or align to an Upper Ontology?**

### A. Industry Lightweight Reuse (`Schema.org`, `FOAF`, `DCAT`, `SKOS`)
In web, enterprise, and search Knowledge Graphs, teams reuse **pragmatic domain vocabularies**:
- **Schema.org** (`schema:ScholarlyArticle`, `schema:Person`, `schema:Organization`): huge adoption by Google, Bing, and LLM RAG pipelines.
- **SKOS** (`skos:Concept`, `skos:ConceptScheme`): standard for taxonomies and subject headings (Lesson 6.7).
- **PROV-O** (`prov:wasGeneratedBy`, `prov:Entity`, `prov:Activity`): standard for data lineage and provenance.

### B. Formal Upper Ontologies (`BFO`, `DOLCE`, `SUMO`) `[Academic/Niche]`

An **Upper Ontology** (also called a *Foundational Ontology*) defines ultra-general philosophical categories that sit above all domains—such as **Continuant** (things that persist through time, like a person or a rock) vs. **Occurrent** (things that unfold in time, like a conference or a chemical reaction).

| Feature | **Schema.org** (Industry Default) | **BFO** (Basic Formal Ontology) `[Academic/Niche]` | **DOLCE** `[Academic/Niche]` |
| :--- | :--- | :--- | :--- |
| **Primary Goal** | Web interoperability, SEO, fast app integration | Strict scientific & biomedical consistency (e.g., OBO Foundry) | Cognitive/linguistic modeling of physical & social reality |
| **Core Distinction** | `Thing -> CreativeWork / Person / Organization` | `Continuant` vs. `Occurrent` (4D processes) | `Endurant` (in space) vs. `Perdurant` (in time) + `Quality` |
| **Learning Curve** | Very low | High (requires philosophical training) | High (requires formal ontology training) |
| **Best Used When** | Building product KGs, enterprise data catalogs, scholarly KGs | Integrating dozens of biomedical/defense ontologies with strict logic | Researching cross-domain conceptual alignment |

```mermaid
flowchart TD
    BFO["BFO: Entity<br/>[Academic/Niche]"] --> CONT["Continuant<br/>(persists over time)"]
    BFO --> OCC["Occurrent<br/>(unfolds in time)"]
    CONT --> IND["Independent<br/>Continuant<br/>(:Researcher,<br/>:Institution)"]
    CONT --> DEP["Dependent<br/>Continuant<br/>(:Role,<br/>:Authorship)"]
    OCC --> PROC["Process<br/>(Publication Event,<br/>Grant Period)"]
```

> [!TIP]
> **Pragmatic Rule of Thumb:** For 90% of industry Knowledge Graphs (including our OpenAlex Guided Project), align selectively to **Schema.org**, **DCTERMS**, **PROV-O**, and **SKOS** instead of importing a heavy upper ontology like BFO or DOLCE. Only adopt BFO/DOLCE if you work in regulated biomedical/defense interoperability where foundational alignment is mandated.

> [!pitfall]
> **Overloading Binary Properties for Time-Varying Facts:** Attaching `:affiliatedWith oa:MIT` and `:authorPosition 1` directly onto `oa:alice` corrupts the graph the moment Alice publishes a second paper as 3rd author at Stanford. Always hang paper-specific role metadata off `:Authorship`.

---

## 4. Common Mistakes & How to Avoid Them

1. **Overloading binary properties for N-ary facts:** Trying to represent `"author position 1 at MIT"` with separate triples `oa:alice :affiliatedWith oa:mit` and `oa:alice :authorPosition 1` breaks as soon as Alice writes a second paper. Always introduce a reified `:Authorship` node.
2. **Importing an entire upper ontology unnecessarily:** Importing all of BFO or DOLCE into a small startup KG adds hundreds of abstract classes (`bfo:MaterialEntity`, `bfo:FiatObjectPart`) that confuse app developers and slow down Protégé/reasoners.
3. **Ignoring `owl:FunctionalProperty` on ODP links:** On `:Authorship`, `:contributor` and `:forWork` should be `owl:FunctionalProperty` so a single `:Authorship` record cannot accidentally point to two different papers.

---

## 5. Exercises

### Exercise 1: Model an N-ary Salary/Employment Fact
Design an Ontology Design Pattern in Turtle for: *"Bob worked at Acme Corp as Senior Engineer from 2022 to 2025."* Name the reified class and its 4 properties.

<details>
<summary>Show Solution</summary>

Use an `:Employment` (or `:Tenure`) N-ary class:
```turtle
oa:employment_1 a :Employment ;
    :employee oa:bob ;
    :employer oa:acme ;
    :roleTitle "Senior Engineer" ;
    :startYear 2022 ;
    :endYear 2025 .
```

</details>

### Exercise 2: Schema.org vs. BFO Decision
A fintech startup wants to expose its product catalog and company leadership to search engines and internal GraphRAG agents in 2 weeks. Should they align to **Schema.org** or **BFO**? Why?

<details>
<summary>Show Solution</summary>

**Schema.org.** It directly provides `schema:Organization`, `schema:Person`, and `schema:Product`, is understood out of the box by search engines and LLM toolchains, and requires zero philosophical training to maintain.

</details>

### Exercise 3: Querying Co-Authors via the Authorship ODP
Given `:Authorship` nodes connecting `:contributor` and `:forWork`, write a SPARQL `SELECT` query that finds pairs of distinct researchers (`?r1`, `?r2`) who co-authored the same `:Work`.

<details>
<summary>Show Solution</summary>

```sparql
PREFIX : <https://kg.example.org/openalex/ontology#>
SELECT DISTINCT ?r1 ?r2 ?work WHERE {
    ?a1 a :Authorship ; :contributor ?r1 ; :forWork ?work .
    ?a2 a :Authorship ; :contributor ?r2 ; :forWork ?work .
    FILTER(?r1 != ?r2)
}
```

</details>

---

## Summary
- **Ontology Design Patterns (ODPs)** like **N-ary Relation / Agent-Role** solve RDF's binary-triple limit by turning multi-attribute relationships (such as `:Authorship` with position and affiliation) into first-class nodes.
- **Schema.org, SKOS, and PROV-O** are the pragmatic industry standard for vocabulary reuse.
- **Upper Ontologies (`BFO`, `DOLCE`)** `[Academic/Niche]` divide reality into `Continuant`/`Endurant` vs. `Occurrent`/`Perdurant` and are reserved for strict cross-domain scientific or defense integration.

## Glossary
- **Ontology Design Pattern (ODP):** A reusable modeling solution to a recurring ontology engineering problem (such as N-ary relations or Agent-Role).
- **N-ary Relation Pattern:** Representing a relationship that connects 3+ entities or carries attributes by introducing an intermediate class (e.g., `:Authorship`).
- **Upper Ontology (Foundational Ontology):** A domain-independent ontology defining abstract top-level categories such as Continuant and Occurrent (e.g., BFO, DOLCE).

---

## Interview questions

> [!interview]
> **How do you model an N-ary relationship like "Alice was 1st author on Paper X while at MIT in 2024" in RDF?**  
> Introduce a reified intermediate class (`:Authorship`) representing the contribution event. Link it via `owl:FunctionalProperty` predicates (`:contributor oa:alice`, `:forWork oa:paperX`, `:authorPosition 1`) and attach `:withAffiliation oa:mit`. This avoids polluting `oa:alice` when she changes institutions or author positions on future papers.

> [!interview]
> **When should you use RDF-star vs. a full N-ary Relation ODP?**  
> Use **RDF-star** for statement-level metadata (provenance, extraction confidence, source URL) attached to a single binary triple. Use a **full N-ary ODP** (`:Authorship`, `:Employment`) when the relationship itself connects 3+ entities or requires strict OWL domain/range axioms and SHACL validation.

> [!interview]
> **Should a startup or enterprise KG import BFO or DOLCE?**  
> Almost never. Importing formal upper ontologies adds hundreds of abstract philosophical classes (`Continuant`, `Occurrent`, `FiatObjectPart`) that slow down reasoners and confuse engineers. Reuse **Schema.org**, **SKOS**, **DCTERMS**, and **PROV-O** unless regulated biomedical or defense interoperability mandates BFO/DOLCE.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Ontology Design Patterns Quiz](/practice/quizzes/kg-ontology-design-patterns/).

<details>
<summary><strong>1. Why can't a plain binary triple `oa:alice :authored oa:paperX` cleanly store Alice's affiliation at the time of that paper?</strong></summary>

RDF triples only have subject, predicate, and object; attaching `:affiliatedWith` directly to `oa:alice` loses which paper each affiliation applied to when Alice moves institutions.
</details>

<details>
<summary><strong>2. Why should `:contributor` and `:forWork` on `:Authorship` be declared `owl:FunctionalProperty`?</strong></summary>

To guarantee that each `:Authorship` record refers to at most one `:Researcher` and at most one `:Work`.
</details>

<details>
<summary><strong>3. What is the difference between a Continuant and an Occurrent in BFO?</strong></summary>

A Continuant (e.g., a `:Researcher` or `:Institution`) persists as a whole through time, whereas an Occurrent (e.g., a publication event or grant period) unfolds over time.
</details>

<details>
<summary><strong>4. Which lightweight vocabularies are preferred over BFO/DOLCE for 90% of industry Knowledge Graphs?</strong></summary>

**Schema.org**, **SKOS**, **DCTERMS**, and **PROV-O**.
</details>

<details>
<summary><strong>5. How do you find co-authors in SPARQL when using the `:Authorship` ODP?</strong></summary>

Match two `:Authorship` nodes `?a1` and `?a2` sharing the same `:forWork ?work`, project `:contributor ?r1` and `:contributor ?r2`, and filter `FILTER(?r1 != ?r2)`.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Ontology Design Patterns & Upper Ontologies — Master Cheat Sheet
> ### 1. Core ODPs
> - **N-ary Relation / Agent-Role:** Promote multi-attribute links (`:Authorship`, `:Employment`) to first-class nodes.
> - **Time-Indexed Situation:** Model roles/affiliations valid over `[startYear, endYear]` without mutating the entity.
> - **RDF-star vs. N-ary:** RDF-star for single-triple provenance/confidence; N-ary class for 3+ entities & SHACL.
>
> ### 2. Vocabulary Reuse vs. Upper Ontologies
> - **Industry Default:** `Schema.org` (entities), `SKOS` (taxonomies), `PROV-O` (lineage), `DCTERMS` (metadata).
> - **Upper Ontologies (`BFO`, `DOLCE`) `[Academic/Niche]`:** `Continuant`/`Endurant` vs. `Occurrent`/`Perdurant` for strict scientific/defense alignment.
>
> ### 3. ODP Checklist
> - [ ] No paper- or time-specific attributes attached directly to `:Researcher`
> - [ ] `:contributor` and `:forWork` marked `owl:FunctionalProperty` on `:Authorship`
> - [ ] Reused `Schema.org` / `PROV-O` / `SKOS` before inventing custom classes

---

## Next Lesson
In [Lesson 6.7: SKOS Taxonomies & Concept Schemes](../07-skos-taxonomies-and-concept-schemes/README.md), we build controlled vocabularies and hierarchical topic trees using **SKOS**, and generate `ontologies/openalex-topics-skos.ttl` from our OpenAlex slice in Python!

## Further Reading
- [W3C Defining N-ary Relations on the Semantic Web](https://www.w3.org/TR/swbp-n-aryRelations/)
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
