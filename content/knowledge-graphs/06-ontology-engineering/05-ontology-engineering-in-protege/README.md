# Lesson 6.5: Ontology Engineering in Protégé & Competency Questions

<!-- hero: hld -->
**Track 06: Ontology Engineering · Lesson 5 of 8** · Prerequisites: [Lesson 6.1](../01-rdfs-classes-subclasses-domain-range/README.md)–[Lesson 6.4](../04-owl2-profiles-el-ql-rl/README.md) · ~45 minutes · Intermediate

> [!sixty]
> 1. **Competency Questions (CQs) are schema unit tests.** Write 5–10 concrete natural-language questions before creating a single class in Protégé; every class and property must trace back to a CQ.
> 2. **Follow the Ontology 101 lifecycle.** Scope and CQs first, reuse existing vocabularies (`Schema.org`, `SKOS`, `FOAF`) second, then build class hierarchies, disjointness, properties, and defined classes.
> 3. **Protégé 5.6.9 is your visual OWL workbench.** Author `owl:AllDisjointClasses`, `owl:inverseOf`, `owl:SymmetricProperty`, `owl:FunctionalProperty`, and Manchester Syntax defined classes, then test immediately with HermiT.
> 4. **Always save as Turtle (`.ttl`) and separate TBox from ABox.** Protégé defaults to RDF/XML; saving as Turtle keeps Git diffs readable, and keeping test individuals out of `ontologies/openalex-ontology.ttl` prevents schema pollution.
> 5. **Automate ontology audits in CI.** Run a Python `rdflib` script on every PR to verify valid Turtle syntax, `rdfs:label` coverage, and required CQ terms.

## Roadmap

Before opening Protégé, you need a disciplined engineering workflow so your ontology stays minimal, testable, and aligned with real queries.

After this lesson you will be able to:
- Formulate Competency Questions (CQs) that drive class, property, and restriction design.
- Apply the 7-step Ontology 101 workflow to assemble `ontologies/openalex-ontology.ttl` in Protégé `5.6.9`.
- Separate TBox schema axioms from ABox instance data and save clean Turtle (`.ttl`) files.
- Automate Turtle syntax, `rdfs:label`, and CQ term-coverage audits in Python (`rdflib 7.6.0`).

> [!key]
> Competency Questions turn ontology authoring from ad-hoc diagramming into test-driven schema engineering: every OWL class, property, and defined-class axiom exists to answer a concrete query.

---

Imagine opening a blank CAD editor to design a bridge without knowing how many lanes of traffic it will carry, how heavy the trucks are, or how wide the river is. You might draw impressive arches, only to discover halfway through that trains cannot cross it.

Most failed ontologies fail for the exact same reason: engineers open **Protégé** (the standard open-source visual ontology editor from Stanford) and immediately start clicking *"Add Subclass"* before deciding what questions the Knowledge Graph actually needs to answer.

In this lesson, you will learn the **Ontology 101** engineering workflow—starting with **Competency Questions**, scoping your domain, assembling our OpenAlex ontology (`ontologies/openalex-ontology.ttl`) in Protégé `5.6.9`, and validating the serialized Turtle file in Python (`rdflib 7.6.0`).

---

## 1. The Ontology Engineering Lifecycle (Ontology 101)

Rather than inventing classes at random, ontology engineers follow a structured iterative loop (popularized by Noy & McGuinness's *Ontology Development 101* and *Methontology*):

#### Phase 1: Scope & Schema Definition (Steps 1–4)

```mermaid
flowchart TD
    CQ["1. Define Scope & Competency Questions"] --> REUSE["2. Consider Reuse (Schema.org, FOAF, SKOS)"]
    REUSE --> TERMS["3. Enumerate Important Terms"]
    TERMS --> HIER["4. Define Class Hierarchy & Disjointness"]
```

#### Phase 2: Properties, Axioms & Validation Loop (Steps 5–7)

```mermaid
flowchart TD
    PROPS["5. Define Properties, Domain & Characteristics"] --> AXIOMS["6. Add Restrictions & Defined Classes"]
    AXIOMS --> TEST["7. Populate Individuals & Run Reasoner / SPARQL"]
    TEST -->|"Gap found -> refine Step 1"| PROPS
```

### What is a Competency Question (CQ)?

A **Competency Question (CQ)** is a concrete natural-language question that your Knowledge Graph *must* be able to answer once populated and reasoned over. CQs act as **unit tests for your schema**:
- If a class or property does not help answer at least one CQ, **cut it** (avoid over-engineering).
- If a CQ cannot be translated into a SPARQL query or OWL class expression over your ontology, **your schema is missing a concept or link**.

> [!TIP]
> Write 5–10 Competency Questions *before* creating a single class in Protégé. Every class, object property, and restriction you add should trace back to a CQ.

> [!model]
> Think of **Competency Questions** like **acceptance tests in TDD**: you write the questions your Knowledge Graph must answer first, then add only the minimal OWL classes, properties, and restrictions needed to make those tests pass.

---

## 2. Competency Questions for Our OpenAlex Guided Project

Let's lock down the exact Competency Questions for our OpenAlex scholarly Knowledge Graph (`https://kg.example.org/openalex/ontology#`):

| ID | Competency Question | Required Ontology Constructs |
| :--- | :--- | :--- |
| **CQ1** | Which works were authored (directly or via inverse lookup) by a specific researcher? | `:Researcher`, `:Work`, `:authored`, `:authoredBy` (`owl:inverseOf`) |
| **CQ2** | Which researchers are co-authors of a given researcher (regardless of direction)? | `:coauthoredWith` (`owl:SymmetricProperty`) |
| **CQ3** | Which works qualify as `:FundedWork` even if their `rdf:type` was only asserted as `:Work`? | `:FundedWork` defined class (`owl:equivalentClass` + `owl:someValuesFrom :Grant`) |
| **CQ4** | Can a single work accidentally be classified as both a `:Work` and an `:Agent`? | `owl:disjointWith` between `:Work` and `:Agent` |
| **CQ5** | Does every `:JournalArticle` carry at most one DOI? | `:hasDOI` as `owl:FunctionalProperty` |
| **CQ6** | Which broad research fields encompass a work's specific topic? | `skos:ConceptScheme`, `skos:broader` / `skos:narrower` (Lesson 6.7) |

Notice how **zero** guesswork is left! Every axiom we wrote in Lessons `6.1`–`6.3` exists directly to satisfy **CQ1–CQ5**.

---

## 3. Building `ontologies/openalex-ontology.ttl` in Protégé `5.6.9`

Let's walk through how to build and inspect our OpenAlex ontology cleanly in **Protégé `5.6.9`** (desktop edition).

### Step-by-Step Protégé Workflow

1. **Set the Ontology IRI & Prefixes (*Active Ontology* tab):**
   - Set **Ontology IRI** to `https://kg.example.org/openalex/ontology` (and default namespace `https://kg.example.org/openalex/ontology#` with prefix `:`).
   - Add `owl:versionInfo "1.0.0"` and `rdfs:label "OpenAlex Scholarly Ontology"@en`.
2. **Create the Class Hierarchy (*Entities -> Classes* tab):**
   - Under `owl:Thing`, add `:Agent`, `:Work`, `:Institution`, `:Source`, `:Grant`.
   - Under `:Agent`, add `:Researcher`.
   - Under `:Work`, add `:JournalArticle`.
   - Select `:Agent` and in **Description -> Disjoint With**, add `:Work`, `:Institution`, `:Source`, `:Grant` (or create an `owl:AllDisjointClasses` axiom).
3. **Create Object Properties (*Entities -> Object properties* tab):**
   - Add `:authored` (Domain `:Researcher`, Range `:Work`).
   - Add `:authoredBy` (Domain `:Work`, Range `:Researcher`, **Inverse Of** `:authored`).
   - Add `:coauthoredWith` (Domain `:Researcher`, Range `:Researcher`, check **Symmetric**).
   - Add `:affiliatedWith` (Domain `:Researcher`, Range `:Institution`).
   - Add `:publishedIn` (Domain `:Work`, Range `:Source`).
   - Add `:fundedBy` (Domain `:Work`, Range `:Grant`).
4. **Create Data Properties (*Entities -> Data properties* tab):**
   - Add `:hasDOI` (Domain `:Work`, Range `xsd:string`, check **Functional**).
   - Add `:publicationYear` (Domain `:Work`, Range `xsd:gYear` or `xsd:integer`, check **Functional**).
   - Add `:title` (Domain `:Work`, Range `xsd:string`).
5. **Create the Defined Class `:FundedWork` (*Classes* tab):**
   - Add `:FundedWork` as a subclass of `:Work`.
   - In **Description -> Equivalent To**, enter the Manchester Syntax expression:
     `Work and (fundedBy some Grant)`
6. **Test with the Built-in Reasoner (*Reasoner -> HermiT* -> *Start reasoner*):**
   - Add a quick test individual `ex:paper1` typed as `:Work` with `:fundedBy ex:grant1` (typed as `:Grant`).
   - Run **Start reasoner**. In the *Inferred* hierarchy/types view, `ex:paper1` turns yellow-highlighted as an inferred `:FundedWork`!
7. **Save as Turtle (`.ttl`):**
   - *File -> Save as...* -> Choose **Turtle Syntax** -> save to `ontologies/openalex-ontology.ttl`.

> [!WARNING]
> **Protégé Default Format Gotcha:** Protégé defaults to **RDF/XML** when saving a new file unless you explicitly select **Turtle Syntax** in the save dialog. Always save as `.ttl` so your ontology stays human-readable in Git diffs!

> [!pitfall]
> **TBox + ABox Mixing in Protégé:** Creating test individuals inside `ontologies/openalex-ontology.ttl` and forgetting to delete them ships sample data into your production schema. Keep test individuals in a separate `test-abox.ttl` that `owl:imports` the ontology.

---

## 4. The Complete `ontologies/openalex-ontology.ttl`

Here is the clean, version-controlled Turtle output that matches our Guided Project conventions:

```turtle
@prefix :     <https://kg.example.org/openalex/ontology#> .
@prefix oa:   <https://kg.example.org/openalex/> .
@prefix owl:  <http://www.w3.org/2002/07/owl#> .
@prefix rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

<https://kg.example.org/openalex/ontology> a owl:Ontology ;
    rdfs:label "OpenAlex Scholarly Ontology"@en ;
    rdfs:comment "Core OWL 2 DL ontology for the OpenAlex Guided Project."@en ;
    owl:versionInfo "1.0.0" .

### Classes ###
:Agent a owl:Class ;
    rdfs:label "Agent"@en .

:Researcher a owl:Class ;
    rdfs:subClassOf :Agent ;
    rdfs:label "Researcher"@en .

:Work a owl:Class ;
    rdfs:label "Scholarly Work"@en .

:JournalArticle a owl:Class ;
    rdfs:subClassOf :Work ;
    rdfs:label "Journal Article"@en .

:Institution a owl:Class ;
    rdfs:label "Institution"@en .

:Source a owl:Class ;
    rdfs:label "Publication Source"@en .

:Grant a owl:Class ;
    rdfs:label "Funding Grant"@en .

:FundedWork a owl:Class ;
    owl:equivalentClass [
        a owl:Class ;
        owl:intersectionOf (
            :Work
            [ a owl:Restriction ;
              owl:onProperty :fundedBy ;
              owl:someValuesFrom :Grant ]
        )
    ] ;
    rdfs:label "Funded Work"@en .

[] a owl:AllDisjointClasses ;
    owl:members ( :Agent :Work :Institution :Source :Grant ) .

### Object Properties ###
:authored a owl:ObjectProperty ;
    rdfs:domain :Researcher ;
    rdfs:range :Work ;
    rdfs:label "authored"@en .

:authoredBy a owl:ObjectProperty ;
    owl:inverseOf :authored ;
    rdfs:domain :Work ;
    rdfs:range :Researcher ;
    rdfs:label "authored by"@en .

:coauthoredWith a owl:ObjectProperty, owl:SymmetricProperty ;
    rdfs:domain :Researcher ;
    rdfs:range :Researcher ;
    rdfs:label "co-authored with"@en .

:affiliatedWith a owl:ObjectProperty ;
    rdfs:domain :Researcher ;
    rdfs:range :Institution ;
    rdfs:label "affiliated with"@en .

:publishedIn a owl:ObjectProperty ;
    rdfs:domain :Work ;
    rdfs:range :Source ;
    rdfs:label "published in"@en .

:fundedBy a owl:ObjectProperty ;
    rdfs:domain :Work ;
    rdfs:range :Grant ;
    rdfs:label "funded by"@en .

### Data Properties ###
:hasDOI a owl:DatatypeProperty, owl:FunctionalProperty ;
    rdfs:domain :Work ;
    rdfs:range xsd:string ;
    rdfs:label "has DOI"@en .

:publicationYear a owl:DatatypeProperty, owl:FunctionalProperty ;
    rdfs:domain :Work ;
    rdfs:range xsd:integer ;
    rdfs:label "publication year"@en .

:title a owl:DatatypeProperty ;
    rdfs:domain :Work ;
    rdfs:range xsd:string ;
    rdfs:label "title"@en .
```

---

## 5. Automated CI Check in Python (`rdflib 7.6.0`)

In production Knowledge Graph pipelines, you should never rely on manual GUI clicks alone to verify an ontology file. Every time someone edits `ontologies/openalex-ontology.ttl`, a quick Python script can verify:
1. Valid Turtle syntax.
2. Every class and property has a human-readable `rdfs:label`.
3. Competency-question coverage (required classes and properties exist).

```python
from pathlib import Path
from rdflib import Graph, Namespace, RDF, RDFS, OWL

ONTO = Namespace("https://kg.example.org/openalex/ontology#")

def audit_ontology(ttl_path: str) -> None:
    g = Graph()
    g.parse(ttl_path, format="turtle")
    print(f"Loaded {len(g)} triples from {ttl_path}")

    # 1. Check all declared classes & properties have rdfs:label
    missing_labels = []
    for entity_type in (OWL.Class, OWL.ObjectProperty, OWL.DatatypeProperty):
        for s in g.subjects(RDF.type, entity_type):
            if isinstance(s, type(ONTO.Work)) and not list(g.objects(s, RDFS.label)):
                missing_labels.append(str(s))

    assert not missing_labels, f"Missing rdfs:label on: {missing_labels}"

    # 2. Verify Competency Question schema coverage (CQ1-CQ5)
    required_terms = [
        ONTO.Agent, ONTO.Researcher, ONTO.Work, ONTO.JournalArticle,
        ONTO.Grant, ONTO.FundedWork,
        ONTO.authored, ONTO.authoredBy, ONTO.coauthoredWith,
        ONTO.fundedBy, ONTO.hasDOI,
    ]
    missing_terms = [str(t) for t in required_terms if (t, RDF.type, None) not in g]
    assert not missing_terms, f"Missing CQ terms: {missing_terms}"

    print("Audit passed: all labels present and CQ1-CQ5 terms verified.")

if __name__ == "__main__":
    # Save the ontology above to ontologies/openalex-ontology.ttl before running
    path = Path("ontologies/openalex-ontology.ttl")
    if path.exists():
        audit_ontology(str(path))
    else:
        print(f"Create {path} first using the Turtle snippet from Section 4.")
```

---

## 6. Common Mistakes & How to Avoid Them

1. **Putting instance data inside the ontology file (TBox + ABox mixing):** Keep schema axioms (`ontologies/openalex-ontology.ttl`) separate from instance data (`data/*.ttl`). Protégé makes it tempting to save test individuals into your main ontology—delete test individuals or keep them in a separate `test-abox.ttl` file that imports the ontology.
2. **Skipping `rdfs:label` and `rdfs:comment`:** IRIs like `:W123` or even `:FundedWork` are hard for downstream UIs and LLM agents to interpret without clean `rdfs:label` and `rdfs:comment` annotations.
3. **Writing ontologies without Competency Questions:** Leads to bloated 200-class hierarchies where 80% of classes are never queried or populated.

---

## 7. Exercises

### Exercise 1: Write Competency Questions for a Domain Adapter
Write 3 Competency Questions (one requiring a subclass, one requiring an inverse or symmetric property, and one requiring a defined class) for **either** MusicBrainz (music) **or** Open Food Facts (nutrition).

<details>
<summary>Show Solution</summary>

Example for **MusicBrainz**:
- **CQ1 (Subclass):** Which releases are `:StudioAlbum` instances (a subclass of `:Release`)?
- **CQ2 (Inverse):** Which `:Recording` tracks are contained on a given `:Release` (`:containsTrack` / `:trackOf` `owl:inverseOf`)?
- **CQ3 (Defined Class):** Which `:Artist` instances qualify as `:ActiveSoloArtist` (`:Artist and (:hasMemberCount value 1)` or `:SoloArtist and (:hasStatus value "active")`)?

</details>

### Exercise 2: Spot the Protégé Modeling Bug
A teammate opens Protégé and asserts `rdfs:domain :Researcher` and `rdfs:domain :Institution` on the *same* object property `:hasWebsite` (thinking it means "either a Researcher or an Institution can have a website"). Why will HermiT infer something unexpected when `:Agent` and `:Institution` are disjoint?

<details>
<summary>Show Solution</summary>

Multiple `rdfs:domain` assertions on a property mean **intersection (`AND`)**, not union (`OR`). Any subject using `:hasWebsite` is inferred to be **both** `:Researcher` (hence `:Agent`) **and** `:Institution`. Because `:Agent` and `:Institution` are `owl:disjointWith`, the ontology becomes **inconsistent** as soon as any individual uses `:hasWebsite`! To express "either", use an anonymous `owl:unionOf ( :Researcher :Institution )` or omit `rdfs:domain`.

</details>

### Exercise 3: Extend the Python Audit Script
How would you extend `audit_ontology()` to also fail if `:FundedWork` is missing an `owl:equivalentClass` axiom?

<details>
<summary>Show Solution</summary>

Add a single assertion inside `audit_ontology()`:
```python
assert (ONTO.FundedWork, OWL.equivalentClass, None) in g, (
    ":FundedWork must be a defined class with owl:equivalentClass"
)
```

</details>

---

## Summary
- **Competency Questions (CQs)** act as schema unit tests: every class, property, and restriction should exist to answer a concrete CQ.
- **Protégé `5.6.9`** lets you author OWL 2 classes, disjointness, property characteristics, and defined classes visually, then test inferences immediately with **HermiT**.
- Always save ontologies in **Turtle (`.ttl`)**, keep **TBox** (schema) separate from **ABox** (instance data), and automate label/CQ checks in Python.

## Glossary
- **Competency Question (CQ):** A natural-language question used to scope and test whether an ontology captures the required domain knowledge.
- **Protégé:** Open-source ontology editor developed at Stanford University for authoring OWL 2 ontologies and running reasoners.
- **Ontology 101:** An iterative seven-step methodology for designing ontologies from scope and CQs down to properties, restrictions, and instance validation.
- **TBox (Terminological Box):** The schema layer of a Knowledge Graph (classes, properties, and axioms), kept separate from instance data (ABox).

---

## Interview questions

> [!interview]
> **How do you prevent an ontology from becoming bloated with unused classes?**  
> Start with 5–10 **Competency Questions (CQs)** derived from actual product or GraphRAG queries. Every class, object property, and restriction must trace back to at least one CQ; if a term doesn't help answer a CQ, cut it.

> [!interview]
> **Why should TBox schema files be separated from ABox instance data?**  
> Separating TBox (`ontologies/openalex-ontology.ttl`) from ABox (`data/*.ttl`) lets you version-control schema changes cleanly, run fast TBox satisfiability checks in CI with HermiT, and reuse the same ontology across staging, test, and production datasets without leaking test individuals.

> [!interview]
> **What happens if someone asserts multiple `rdfs:domain` triples on a shared property in Protégé?**  
> Multiple `rdfs:domain` axioms mean **intersection (`AND`)**, not union (`OR`). If `:Agent` and `:Institution` are disjoint and `:hasWebsite` has both as `rdfs:domain`, any individual with `:hasWebsite` makes the ontology inconsistent. Use `owl:unionOf` or omit `rdfs:domain`.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Ontology Engineering in Protégé Quiz](/practice/quizzes/kg-ontology-engineering-protege/).

<details>
<summary><strong>1. What is the primary role of Competency Questions (CQs) in Ontology 101?</strong></summary>

They act as schema unit tests defining what natural-language queries the Knowledge Graph must answer, preventing over-engineering and missing concepts.
</details>

<details>
<summary><strong>2. Why should you explicitly choose Turtle Syntax when saving a new ontology in Protégé?</strong></summary>

Protégé defaults to RDF/XML, which produces noisy diffs; Turtle (`.ttl`) is concise, human-readable, and standard for Git review and `rdflib` pipelines.
</details>

<details>
<summary><strong>3. In Protégé, how do you define `:FundedWork` so HermiT automatically classifies qualifying `:Work` instances?</strong></summary>

Set **Equivalent To** (`owl:equivalentClass`) to the Manchester Syntax expression `Work and (fundedBy some Grant)`.
</details>

<details>
<summary><strong>4. Why does `audit_ontology()` check for `rdfs:label` on every class and property?</strong></summary>

Raw IRIs are opaque to downstream UIs, documentation generators, and LLM/GraphRAG agents; enforcing `rdfs:label` in CI keeps the schema self-describing.
</details>

<details>
<summary><strong>5. What happens if you leave test individuals inside `ontologies/openalex-ontology.ttl`?</strong></summary>

It mixes ABox instance data into the TBox schema, polluting production graphs and complicating schema-only CI reasoning.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Ontology Engineering in Protégé — Master Cheat Sheet
> ### 1. Ontology 101 Workflow
> - **Phase 1 (Scope):** Competency Questions → Reuse (`Schema.org`, `SKOS`) → Enumerate Terms → Class Hierarchy & `owl:AllDisjointClasses`.
> - **Phase 2 (Axioms & Test):** Object/Data Properties (`inverseOf`, `Symmetric`, `Functional`) → Defined Classes (`owl:equivalentClass`) → HermiT + SPARQL.
>
> ### 2. Protégé 5.6.9 Essentials
> - **Active Ontology:** Set Ontology IRI (`.../ontology`) and default prefix `:` (`.../ontology#`).
> - **Manchester Syntax:** `Work and (fundedBy some Grant)` in *Equivalent To*.
> - **Save Format:** Always pick **Turtle Syntax (`.ttl`)**, never RDF/XML default.
>
> ### 3. Production Checklist
> - [ ] Every class and property traces back to a Competency Question
> - [ ] Top-level classes have `owl:AllDisjointClasses`
> - [ ] TBox (`ontologies/*.ttl`) is strictly separated from ABox (`data/*.ttl`)
> - [ ] CI runs `audit_ontology()` for Turtle syntax, `rdfs:label`, and CQ coverage

---

---

## Practice Labs & Active Recall

### Guided Lab 1: Trace a Competency Question to Manchester Syntax & Turtle
> [!exercise]
> **Goal:** Translate Competency Question **CQ3** (*"Which works qualify as `:FundedWork` even if their `rdf:type` was only asserted as `:Work`?"*) into an OWL 2 defined-class axiom and verify its classification on an ABox snippet.
>
> **Input (ABox Turtle):**
> ```turtle
> @prefix :   <https://kg.example.org/openalex/ontology#> .
> @prefix oa: <https://kg.example.org/openalex/> .
>
> oa:g_nsf a :Grant .
> oa:w_99  a :Work ; :fundedBy oa:g_nsf .
> oa:w_100 a :Work .
> ```
>
> **Expected Output:**
> - HermiT classifies `oa:w_99` as `rdf:type :FundedWork` (yellow-highlighted in Protégé's *Inferred* view).
> - `oa:w_100` remains only `:Work` (neither `:FundedWork` nor inconsistent under OWA).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> **Manchester Syntax (Protégé *Equivalent To*):**
> ```text
> Work and (fundedBy some Grant)
> ```
>
> **Turtle (`owl:equivalentClass`):**
> ```turtle
> :FundedWork a owl:Class ;
>     owl:equivalentClass [
>         a owl:Class ;
>         owl:intersectionOf (
>             :Work
>             [ a owl:Restriction ;
>               owl:onProperty :fundedBy ;
>               owl:someValuesFrom :Grant ]
>         )
>     ] .
> ```
>
> **Why it works:** `owl:equivalentClass` states *necessary and sufficient* (`iff`) conditions. Because `oa:w_99` is both a `:Work` and has `:fundedBy oa:g_nsf` (typed `:Grant`), HermiT deduces `oa:w_99 a :FundedWork`. `oa:w_100` is not rejected because OWL operates under the Open World Assumption.
>
> </details>

### Guided Lab 2: Run an Automated Ontology CI Audit in Python
> [!exercise]
> **Goal:** Extend `audit_ontology()` (`rdflib 7.6.0`) to verify that every `owl:DatatypeProperty` has an `rdfs:range` and that `:Agent` and `:Work` participate in an `owl:AllDisjointClasses` list.
>
> **Input (Turtle fragment):**
> ```turtle
> @prefix :    <https://kg.example.org/openalex/ontology#> .
> @prefix owl: <http://www.w3.org/2002/07/owl#> .
> @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
> @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
>
> :hasDOI a owl:DatatypeProperty ; rdfs:range xsd:string ; rdfs:label "has DOI"@en .
> [] a owl:AllDisjointClasses ; owl:members ( :Agent :Work :Grant ) .
> ```
>
> **Expected Output:**
> ```text
> All DatatypeProperties have rdfs:range.
> Disjointness list contains :Agent and :Work.
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph, Namespace, RDF, RDFS, OWL
> from rdflib.collection import Collection
>
> ONTO = Namespace("https://kg.example.org/openalex/ontology#")
>
> def check_ranges_and_disjoint(g: Graph) -> None:
>     for prop in g.subjects(RDF.type, OWL.DatatypeProperty):
>         assert (prop, RDFS.range, None) in g, f"Missing rdfs:range on {prop}"
>     print("All DatatypeProperties have rdfs:range.")
>
>     disjoint_nodes = list(g.subjects(RDF.type, OWL.AllDisjointClasses))
>     members = set()
>     for node in disjoint_nodes:
>         lst = g.value(node, OWL.members)
>         if lst:
>             members.update(Collection(g, lst))
>     assert ONTO.Agent in members and ONTO.Work in members, "Missing Agent/Work disjointness"
>     print("Disjointness list contains :Agent and :Work.")
> ```
>
> **Why it works:** `rdflib.collection.Collection` traverses the `rdf:first`/`rdf:rest` linked list created by Turtle's `( :Agent :Work :Grant )` syntax, letting CI verify `owl:AllDisjointClasses` membership reliably.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** A colleague saves a new ontology in Protégé `5.6.9` and commits it. Later, `audit_ontology()` fails on `owl:AllDisjointClasses` and the PR diff shows 4,000 lines of `<owl:Class rdf:about="...">` XML tags instead of Turtle, plus a stray `oa:testPaper1` individual. Find **both** bugs in the workflow below:
> ```turtle
> # Committed file: ontologies/openalex-ontology.owl (saved via Protégé File -> Save)
> # Contains:
> #   <owl:NamedIndividual rdf:about="https://kg.example.org/openalex/testPaper1">
> #       <rdf:type rdf:resource="https://kg.example.org/openalex/ontology#Work"/>
> #   </owl:NamedIndividual>
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Wrong serialization format:** Protégé defaults to **RDF/XML** (`.owl`) on `File -> Save`. Always use **File -> Save as... -> Turtle Syntax** to write `ontologies/openalex-ontology.ttl` so Git diffs stay clean and `g.parse(..., format="turtle")` succeeds.
> 2. **TBox/ABox mixing:** `oa:testPaper1` (`owl:NamedIndividual`) was saved directly into the schema file. Move all test individuals into a separate `tests/test-abox.ttl` file that `owl:imports` the TBox ontology.
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (50 classes, 0 instances in TBox):** Protégé + HermiT classifies `ontologies/openalex-ontology.ttl` in ~150 ms; `audit_ontology()` parses and checks labels in ~15 ms.
- **At 10x–100x (5,000 classes + 100k test individuals pasted into the same `.ttl` file):**
  1. Protégé GUI freezes on load and HermiT spends **tens of seconds to minutes** running hypertableau realization over 100k ABox individuals inside the editor.
  2. Git diffs become unreadable if saved as RDF/XML or if ABox dumps live in the ontology repo.
- **Trace:** `Protégé loads 100k-triple mixed file` -> `Swing UI parses RDF/XML` -> `HermiT builds tableau over 100k individuals` -> `OOM / UI hang`.
- **Fix:** Keep the TBox strictly under ~200 structural classes in `.ttl`, test TBox satisfiability in CI with HermiT, and validate/materialize 100k+ ABox triples in Python (`rdflib` / `pyshacl` / triple store).

### When to Use vs. When NOT to Use

| Scenario | Use Protégé + Ontology 101? | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Designing core TBox classes, disjointness, and defined classes | **Yes** — visual hierarchy + instant HermiT `?` justification | Inventing 100+ classes without Competency Questions |
| Managing 4,500+ evolving topic tags | **No** — model as `skos:Concept` instances in Python (Lesson 6.7) | Turning every topic tag into an `owl:Class` in Protégé |
| Storing production ABox instance data (100k+ papers) | **No** — keep ABox in `data/*.ttl` and load into Fuseki/Neo4j | Saving test or production individuals inside `openalex-ontology.ttl` |
| Enforcing required fields (`:title` must exist) | **No** — use SHACL `sh:minCount 1` (Module 7) | Relying on OWL `owl:minCardinality 1` under OWA |

### Explain Out Loud in 60s (Active Recall)
1. **Why are Competency Questions (CQs) called "schema unit tests" in Ontology 101?**
   <details>
   <summary>Model Answer</summary>
   CQs are concrete natural-language questions written before any class is created. Every OWL class, property, and restriction must trace back to at least one CQ—if a term answers no CQ, you cut it; if a CQ cannot be queried, your schema is missing a link.
   </details>
2. **Why should you never mix ABox test individuals into `ontologies/openalex-ontology.ttl`?**
   <details>
   <summary>Model Answer</summary>
   Mixing ABox individuals into the TBox file ships test data into production, bloats Protégé and HermiT runs, and breaks clean schema versioning. Keep test individuals in a separate `test-abox.ttl` that `owl:imports` the ontology.
   </details>
3. **Why does asserting two `rdfs:domain` triples on `:hasWebsite` (`:Researcher` and `:Institution`) cause an inconsistency when `:Agent` and `:Institution` are disjoint?**
   <details>
   <summary>Model Answer</summary>
   Multiple `rdfs:domain` axioms mean intersection (`AND`), not union (`OR`). Any subject using `:hasWebsite` is inferred to be both `:Researcher` (`:Agent`) and `:Institution`, violating `owl:disjointWith`. Use `owl:unionOf` instead.
   </details>

---

## Next Lesson
In [Lesson 6.6: Ontology Design Patterns & Upper Ontologies](../06-ontology-design-patterns-and-upper-ontologies/README.md), we learn how to model tricky N-ary relationships cleanly with **Ontology Design Patterns (ODPs)** and compare lightweight industry schemas (`Schema.org`) against formal upper ontologies (`BFO`, `DOLCE`).

## Further Reading
- [Protégé Official Site (Stanford)](https://protege.stanford.edu/)
- [W3C OWL 2 Primer](https://www.w3.org/TR/owl2-primer/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
