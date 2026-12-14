# 4.5 · Linked Data Principles, 5-Star Open Data, and FAIR Principles

<!-- hero: hld -->
**Track 04: RDF and Linked Data · Lesson 5 of 7** · Prerequisites: [Lesson 4.1: RDF Fundamentals](../01-rdf-fundamentals-triples-iris-literals-blanks/README.md) · Estimated Reading Time: 18 minutes · Target Audience: Knowledge engineers and data architects publishing discoverable, machine-actionable Linked Data and FAIR enterprise Knowledge Graphs.

> [!sixty]
> 1. **Follow Tim Berners-Lee's 4 Linked Data rules.** Use IRIs for things, use HTTP(S) IRIs so clients can look them up, return useful RDF/SPARQL data on lookup, and link out to other IRIs.
> 2. **5-Star Open Data culminates in external links.** 1★ (open license) → 2★ (structured) → 3★ (non-proprietary CSV/JSON) → 4★ (RDF + IRIs) → **5★ (linked to Wikidata, ORCID, or ROR)**.
> 3. **FAIR = Findable, Accessible, Interoperable, Reusable.** Note that **Accessible** means standard HTTP/SPARQL protocols *with auth/authz*—enterprise KGs can be 100% FAIR without being public.
> 4. **Always declare `dcterms:license` in RDF.** Without a machine-readable license IRI (e.g., `CC0 1.0`), automated AI pipelines and legal teams cannot safely reuse your graph.
> 5. **Reserve `owl:sameAs` for strict identity.** Linking two "close enough" entities with `owl:sameAs` merges them under OWL reasoning; use `skos:exactMatch` or `rdfs:seeAlso` for softer links.

Publishing a ZIP file of CSVs on a webpage technically puts data on the web—but a script still can't look up an author's ID, follow a link to their university, or know what license applies without human guesswork.

**Linked Data** (coined by Tim Berners-Lee in 2006) and **FAIR Principles** (Wilkinson et al., 2016) turn isolated data dumps into a connected, machine-actionable web of knowledge.

---

## Roadmap

Applying Linked Data and FAIR turns static data silos into self-describing, cross-linked graphs that both humans and AI agents can traverse and audit.

After this lesson you will be able to:
- Apply Tim Berners-Lee's 4 Linked Data rules and 5-Star Open Data maturity model.
- Audit Knowledge Graphs against **FAIR** (Findable, Accessible, Interoperable, Reusable).
- Mint dereferenceable HTTP(S) IRIs and external authority links (`owl:sameAs`, `rdfs:seeAlso`) in `rdflib 7.6.0`.

> [!key]
> Publish **5-Star FAIR Linked Data** by minting persistent `https://` IRIs, reusing standard vocabularies, linking to external authorities (`owl:sameAs` only for strict identity, otherwise `rdfs:seeAlso`), and attaching machine-readable `dcterms:license` + `PROV-O` provenance.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Unlinkable Biotech CSV Silo

A pharmaceutical consortium spent $2M building a shared disease-target portal by uploading 400 CSVs to an S3 bucket. Within 6 months, downstream AI pipelines stalled: `gene_id` in one CSV used NCBI integers (`7157`), another used Ensembl strings (`ENSG00000141510`), and none of the files declared a machine-readable license or HTTP endpoint. Data scientists spent 70% of their sprint writing brittle string-matching scripts—and legal blocked model training because provenance and usage rights were missing. Refactoring the portal into **5-Star FAIR Linked Data** (persistent HTTP IRIs, `owl:sameAs` links to Wikidata/UniProt, and explicit `dcterms:license` + `PROV-O` triples) let automated agents resolve entities and verify licenses in milliseconds.

### Side-by-Side Comparison

| Dimension | Static CSV / PDF Dump (1★–3★) | 5-Star FAIR Linked Data (4★–5★) |
| :--- | :--- | :--- |
| **Identifiers** | Local row IDs (`123`, `MIT_1`) that collide across files | Global dereferenceable **HTTP(S) IRIs** |
| **Schema & Semantics** | Column headers with ambiguous meaning | Shared W3C vocabularies (`schema.org`, `SKOS`, `DC`) |
| **Cross-Dataset Joins** | Brittle string matching on names | Explicit `owl:sameAs` / `rdfs:seeAlso` to Wikidata, ORCID, ROR |
| **Licensing & Reuse** | Buried in a PDF README (or missing) | Machine-readable `dcterms:license` triple (`CC0 1.0`) |

---

## Real-World Analogy & First-Principles Mental Model

Think of the difference between a **printed phonebook** and the **World Wide Web**:

- A **1★–3★ CSV/PDF** is a **scanned phonebook**: you have to download the whole book, parse columns manually, and if you see "MIT", you can't click it to learn its country or founding year.
- **4★ RDF** turns every entity into a **web page with a structured JSON-LD/Turtle card** at a persistent `https://` address.
- **5★ Linked Data** adds **hyperlinks (`owl:sameAs`, `rdfs:seeAlso`)** from your entity cards to global authorities (Wikidata, ORCID, ROR)—so a crawler or AI agent starting at your OpenAlex paper can seamlessly traverse to MIT's Wikidata entry!
- **FAIR** is the **engineering checklist** ensuring that those links stay Findable (persistent IDs), Accessible (HTTP/SPARQL), Interoperable (RDF/vocabularies), and Reusable (explicit license + provenance).

> [!model]
> Think of **4★ RDF** as giving every entity a **structured web page** at a persistent `https://` URL, **5★ Linked Data** as adding **hyperlinks (`owl:sameAs`, `rdfs:seeAlso`)** out to Wikidata/ORCID/ROR, and **FAIR** as the **production SLA checklist** (PIDs, standard protocols, shared vocabularies, and explicit license/lineage).

> [!pitfall]
> **Overusing `owl:sameAs` for approximate matches or omitting `dcterms:license`.** Because `owl:sameAs` asserts strict logical identity, an OWL reasoner will merge all properties of two distinct things (e.g., a city and its university) and trigger contradictions—use `rdfs:seeAlso` or `skos:exactMatch` instead, and always attach `dcterms:license` so consumers aren't blocked by **R** in FAIR.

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
flowchart TD
  S1["1★ PDF"] --> S2["2★ Excel"] --> S3["3★ CSV / JSON"] --> S4["4★ RDF + IRIs"] --> S5["5★ Linked to Wikidata / ORCID / ROR"]
```

---

## Step-by-Step Runnable Walkthrough: Build & Audit a 5-Star FAIR Graph in Python

Create `src/m4_fair_audit.py`. This script constructs a 5-Star OpenAlex Institution + Work snippet with `dcterms:license`, `owl:sameAs`, and `rdfs:seeAlso`, then runs an automated FAIR compliance check:

```python
from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import DCTERMS, OWL, RDF, RDFS

OA = Namespace("https://kg.example.org/openalex/")
SCHEMA = Namespace("https://schema.org/")


def build_five_star_graph() -> Graph:
    g = Graph()
    g.bind("oa", OA)
    g.bind("schema", SCHEMA)
    g.bind("dcterms", DCTERMS)
    g.bind("owl", OWL)

    inst = OA["I136199984"]  # MIT
    work = OA["W1"]

    # 4-Star: RDF + HTTP IRIs + standard vocabularies
    g.add((inst, RDF.type, SCHEMA.Organization))
    g.add((inst, SCHEMA.name, Literal("Massachusetts Institute of Technology", lang="en")))
    g.add((work, RDF.type, SCHEMA.ScholarlyArticle))
    g.add((work, DCTERMS.title, Literal("FAIR Knowledge Graphs", lang="en")))
    g.add((work, SCHEMA.sourceOrganization, inst))

    # FAIR Reusable (R): Explicit machine-readable CC0 license
    g.add((work, DCTERMS.license, URIRef("https://creativecommons.org/publicdomain/zero/1.0/")))

    # 5-Star: External links to Wikidata & OpenAlex authority records
    g.add((inst, OWL.sameAs, URIRef("https://www.wikidata.org/entity/Q49108")))
    g.add((work, RDFS.seeAlso, URIRef("https://openalex.org/W1")))
    return g


def fair_audit(g: Graph, entity: URIRef) -> dict[str, bool | int]:
    has_pid = str(entity).startswith("https://")
    has_vocab = any(True for _ in g.triples((entity, RDF.type, None)))
    has_license = any(True for _ in g.triples((entity, DCTERMS.license, None)))
    has_ext_link = any(True for _ in g.triples((entity, RDFS.seeAlso, None))) or any(
        True for _ in g.triples((entity, OWL.sameAs, None))
    )
    checks = {
        "Findable (HTTPS PID)": has_pid,
        "Accessible (RDF/SPARQL)": True,
        "Interoperable (Typed Vocab)": has_vocab,
        "Reusable (License IRI)": has_license,
        "5-Star External Link": has_ext_link,
    }
    checks["score"] = sum(1 for v in checks.values() if v is True)
    return checks


if __name__ == "__main__":
    graph = build_five_star_graph()
    print(graph.serialize(format="turtle"))
    print("FAIR Audit for oa:W1:", fair_audit(graph, OA["W1"]))
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Minting `urn:uuid:...` instead of `https://` IRIs** | Browsers and HTTP clients cannot dereference entities; fails Linked Data Rule #2 | Use persistent `https://` IRIs backed by content negotiation or a SPARQL endpoint |
| **Publishing RDF without `dcterms:license`** | Enterprise legal teams and AI crawlers block ingestion (fails **R** in FAIR) | Attach a standard license IRI (`CC0 1.0`, `CC-BY 4.0`) at the Dataset or Work level |
| **Overusing `owl:sameAs` for "close enough" matches** | Reasoners merge two distinct entities (e.g., a city and a university), causing contradictions | Use `owl:sameAs` *only* for strict identity; use `skos:exactMatch` or `rdfs:seeAlso` otherwise |
| **Minting custom predicates for `title` or `author`** | Zero interoperability; external tools don't understand `my:paperTitle` | Reuse `dcterms:title`, `schema:author`, `skos:prefLabel`, and `PROV-O` |

---

## Graded Practice Exercises

### 1. Easy: Rate a CSV
Where does an open-licensed CSV with no IRIs sit on the 5-Star scale?

<details>
<summary>Show Solution</summary>

**3-Star** (open license + machine-readable + non-proprietary format, but not RDF/linked).

</details>

### 2. Medium: Turn 4-Star into 5-Star
What single triple turns a 4-Star OpenAlex Institution into 5-Star Linked Data?

<details>
<summary>Show Solution</summary>

`oa:I1 owl:sameAs <https://www.wikidata.org/entity/Q49108> .` (linking to an external authority).

</details>

### 3. Hard: Add `dcterms:license` & `rdfs:seeAlso`
Add both triples for an OpenAlex work in `rdflib` and serialize as Turtle.

<details>
<summary>Show Solution</summary>

```python
g.add((work, DCTERMS.license, URIRef("https://creativecommons.org/publicdomain/zero/1.0/")))
g.add((work, RDFS.seeAlso, URIRef("https://openalex.org/W1")))
print(g.serialize(format="turtle"))
```

</details>

### 4. Architecture (2-Minute Interview Answer): Making an Internal Enterprise KG "FAIR"
*"Your company has an internal Knowledge Graph for R&D. Leadership asks you to make it FAIR-compliant for internal AI agents without exposing it to the public internet. How do you design this?"*

<details>
<summary>Show Solution</summary>

FAIR does **not** mean "publicly open"—the **A** stands for *Accessible under well-defined authentication and authorization*:
1. **Findable:** Mint stable internal HTTPS IRIs (`https://kg.corp.internal/entity/...`) and register datasets in an internal catalog with rich `DCAT` metadata.
2. **Accessible:** Serve entities over authenticated HTTPS content negotiation (JSON-LD/Turtle) and an OAuth2-protected SPARQL endpoint.
3. **Interoperable:** Reuse standard ontologies (`schema.org`, `SKOS`, `PROV-O`) and link internal entities to public authorities (`Wikidata`, `ROR`) via `owl:sameAs` / `rdfs:seeAlso`.
4. **Reusable:** Attach explicit internal data-classification / usage-policy IRIs (`dcterms:license` / `odrl:hasPolicy`) and `PROV-O` lineage so AI agents know which facts are approved for downstream models.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Upgrade a 3-Star JSON Record to 5-Star FAIR Linked Data**
>
> **Input (3-Star JSON):**
> ```json
> {
>   "work_id": "W1",
>   "title": "FAIR Knowledge Graphs",
>   "institution": "MIT"
> }
> ```
>
> **Task:** Express this record in Turtle with persistent `https://` IRIs, `dcterms:license` (`CC0 1.0`), `schema:ScholarlyArticle`, and an outbound 5-Star link to Wikidata (`Q49108`) for MIT.
>
> **Expected Output:**
> ```text
> Valid Turtle passing all 5 checks in `fair_audit()` (score = 5/5).
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```turtle
> @prefix oa: <https://kg.example.org/openalex/> .
> @prefix schema: <https://schema.org/> .
> @prefix dcterms: <http://purl.org/dc/terms/> .
> @prefix owl: <http://www.w3.org/2002/07/owl#> .
> @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
>
> oa:W1 a schema:ScholarlyArticle ;
>       dcterms:title "FAIR Knowledge Graphs"@en ;
>       schema:sourceOrganization oa:I136199984 ;
>       dcterms:license <https://creativecommons.org/publicdomain/zero/1.0/> ;
>       rdfs:seeAlso <https://openalex.org/W1> .
>
> oa:I136199984 a schema:Organization ;
>               schema:name "MIT"@en ;
>               owl:sameAs <https://www.wikidata.org/entity/Q49108> .
> ```
>
> **Why it works:** Replacing local IDs (`"W1"`, `"MIT"`) with dereferenceable `https://` IRIs and standard vocabularies achieves 4-Star; adding `owl:sameAs`/`rdfs:seeAlso` to Wikidata/OpenAlex achieves 5-Star; and `dcterms:license` satisfies FAIR **R**eusable.
>
> </details>

> [!exercise]
> **Lab 2: Run an Automated FAIR Audit Check in Python (`rdflib`)**
>
> **Input:** A Turtle graph missing `dcterms:license` on `oa:W2`.
>
> **Task:** Write a Python check using `rdflib` that flags any `schema:ScholarlyArticle` lacking a `dcterms:license` or lacking an outbound `rdfs:seeAlso`/`owl:sameAs` link.
>
> **Expected Output:**
> ```text
> Missing license: ['https://kg.example.org/openalex/W2']
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph, Namespace
> from rdflib.namespace import DCTERMS, OWL, RDF, RDFS
>
> SCHEMA = Namespace("https://schema.org/")
>
> def audit_works(g: Graph) -> list[str]:
>     missing_license = []
>     for w in g.subjects(RDF.type, SCHEMA.ScholarlyArticle):
>         if not any(g.triples((w, DCTERMS.license, None))):
>             missing_license.append(str(w))
>     return missing_license
> ```
>
> **Why it works:** Checking `g.subjects(RDF.type, SCHEMA.ScholarlyArticle)` against `DCTERMS.license` enforces **R**eusable compliance automatically in CI before publishing dumps or SPARQL endpoints.
>
> </details>

---

### Spot the Bug Challenge

Identify the two Linked Data / FAIR anti-patterns in this Turtle snippet:

```turtle
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix schema: <https://schema.org/> .

<urn:local:inst:mit> a schema:Organization ;
    schema:name "MIT" ;
    owl:sameAs <https://www.wikidata.org/entity/Q49111> . # Q49111 = Cambridge, MA (city), NOT MIT (Q49108)!
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Non-Dereferenceable `urn:local:` IRI:** `urn:local:inst:mit` violates Linked Data Rule #2 (use HTTP(S) IRIs so clients can look up entities over standard HTTP).
2. **Incorrect `owl:sameAs` Identity Merge:** Linking MIT (`Organization`) via `owl:sameAs` to Cambridge, MA (`City`, `Q49111`) causes OWL reasoners to merge a university and a municipality into one entity, producing logical contradictions.

**Fixed Turtle:**
```turtle
@prefix oa: <https://kg.example.org/openalex/> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix schema: <https://schema.org/> .

oa:I136199984 a schema:Organization ;
    schema:name "Massachusetts Institute of Technology"@en ;
    owl:sameAs <https://www.wikidata.org/entity/Q49108> ;
    rdfs:seeAlso <https://www.wikidata.org/entity/Q49111> .
```

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (**50M entities** linked across **10 external authority datasets**), careless `owl:sameAs` assertions create **sameAs chains and equivalence-class blowups** where one bad link merges thousands of unrelated entities under OWL reasoning.

```mermaid
flowchart LR
  BAD["Bad owl:sameAs (MIT -> City of Cambridge)"] -->|"OWL Reasoning"| MERGE["Equivalence Class Explosion (University + City + Schools)"]
  GOOD["Strict owl:sameAs (Q49108) + skos:exactMatch / rdfs:seeAlso"] -->|"Safe Federation"| CLEAN["Clean Cross-Graph Joins without Contradictions"]
```

- **1x (100 links):** A single wrong `owl:sameAs` affects one record.
- **10x (10M links with transitive `owl:sameAs` closure):** One polluted bridge node collapses entire subgraphs (e.g., merging 5,000 authors named "J. Smith" into one entity). Audit `owl:sameAs` strictly and prefer `skos:exactMatch` or `rdfs:seeAlso` for approximate links.

---

### When to Use vs. When NOT to Use

| Practice | When to Use | When NOT to Use (Anti-Pattern) |
| :--- | :--- | :--- |
| **`owl:sameAs`** | Strict 1-to-1 real-world identity (`oa:I136199984` = `wd:Q49108`) | Never use for "related" or "similar" entities (e.g., city vs. university) |
| **`rdfs:seeAlso` / `skos:exactMatch`** | Cross-references, softer topic alignments, related web records | Don't expect OWL reasoners to merge properties across `rdfs:seeAlso` |
| **Internal `https://` IRIs + OAuth2** | Private enterprise FAIR Knowledge Graphs | Don't skip FAIR just because the KG isn't public (`A` allows authz) |
| **`dcterms:license` (`CC0 1.0`)** | Every dataset/Named Graph or published work | Never leave licensing buried only in a PDF README |

---

### Explain Out Loud in 60s (Active Recall)

1. **What are Tim Berners-Lee's 4 Rules of Linked Data?**
   <details>
   <summary>Model Answer</summary>
   (1) Use IRIs as names for things; (2) use HTTP(S) IRIs so people and software can look them up; (3) return useful RDF/SPARQL information when an IRI is looked up; and (4) include links to other IRIs (like Wikidata, ORCID, or ROR) so consumers can discover more context.
   </details>

2. **Why can a private, authenticated enterprise Knowledge Graph still be 100% FAIR?**
   <details>
   <summary>Model Answer</summary>
   In FAIR, **Accessible** does not mean "public on the open internet"—it means retrievable via standard protocols (HTTPS, SPARQL, content negotiation) under well-defined authentication and authorization. As long as it uses persistent IRIs (F), standard vocabularies (I), and explicit internal usage/license policies (R), it is FAIR.
   </details>

3. **Why is `owl:sameAs` dangerous for approximate matches, and what should you use instead?**
   <details>
   <summary>Model Answer</summary>
   `owl:sameAs` asserts strict logical identity, meaning an OWL reasoner merges every property of both entities—so one wrong link between a city and a university causes cascading contradictions. Use `owl:sameAs` only for exact 1-to-1 identity, and `skos:exactMatch`, `skos:closeMatch`, or `rdfs:seeAlso` for softer links.
   </details>

---

## Interview questions

> [!interview]
> **Can an internal, private enterprise Knowledge Graph be FAIR-compliant?**  
> Yes. In **FAIR**, **Accessible** means retrievable via standard protocols (HTTPS, SPARQL, content negotiation) *under well-defined authentication and authorization*—not "publicly open on the internet." You still mint persistent internal `https://` IRIs, use standard vocabularies, and attach internal usage/license policies.

> [!interview]
> **Why is overusing `owl:sameAs` dangerous when linking your Knowledge Graph to Wikidata or DBpedia?**  
> `owl:sameAs` asserts **strict logical identity**: every property of A becomes a property of B. Linking a university entity to a city entity or a slightly different concept causes OWL reasoners to merge them and produce logical contradictions. Use `owl:sameAs` only for true 1-to-1 identity, and `skos:exactMatch`, `skos:closeMatch`, or `rdfs:seeAlso` otherwise.

> [!interview]
> **What is the difference between 3-Star, 4-Star, and 5-Star Open Data?**  
> **3-Star** is open-licensed data in a non-proprietary format like CSV or JSON. **4-Star** upgrades to W3C RDF with global IRIs so every entity has a dereferenceable address. **5-Star** adds outbound links (`owl:sameAs`, `rdfs:seeAlso`) to external datasets like Wikidata, ORCID, or ROR for cross-graph context.

---

## Quiz

Test your understanding with these 3 quick questions, or take the full [16-question Linked Data & FAIR Principles Quiz](/practice/quizzes/kg-linked-data-and-fair/).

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

> [!cheatsheet] Linked Data & FAIR Principles — Master Cheat Sheet
> ### 1. Tim Berners-Lee's 4 Rules & 5-Star Scale
> - **4 Rules:** (1) IRIs as names, (2) HTTP(S) IRIs for lookup, (3) return RDF/SPARQL on lookup, (4) link to other IRIs.
> - **1★–3★:** PDF (1★) → Excel (2★) → CSV/JSON (3★).
> - **4★ → 5★:** RDF + IRIs (4★) → External links to Wikidata/ORCID/ROR (5★).
>
> ### 2. FAIR Audit Pillars
> - **F (Findable):** Persistent `https://` PIDs + rich metadata.
> - **A (Accessible):** Standard HTTP/SPARQL retrieval (with auth if private).
> - **I (Interoperable):** RDF + standard vocabularies (`schema:`, `SKOS`, `dcterms:`).
> - **R (Reusable):** Explicit `dcterms:license` + `PROV-O` lineage.
>
> ### 3. Publishing Checklist
> - [ ] Use persistent `https://` IRIs instead of `urn:uuid:...` or local integers
> - [ ] Attach `dcterms:license` (e.g., `CC0 1.0`) at dataset or entity level
> - [ ] Link entities to Wikidata/ROR/ORCID using `owl:sameAs` (strict) or `rdfs:seeAlso`
> - [ ] Run an automated FAIR audit (`src/m4_fair_audit.py`) before publishing

---

## Guided Project Update
- **Added:** Explicit `dcterms:license` (`CC0 1.0`) and external linking (`rdfs:seeAlso` / `owl:sameAs`) conventions with `src/m4_fair_audit.py` for FAIR compliance.

---

## Summary
1. Linked Data uses **HTTP IRIs**, **RDF/SPARQL**, and **external links**.
2. **5-Star Open Data** progresses from PDFs (1★) to interlinked RDF (5★).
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
