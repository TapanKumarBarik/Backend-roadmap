# 6.2 · OWL 2 Core: Classes, Individuals, Object/Datatype Properties, and Characteristics

<!-- hero: hld -->
**Track 06: Ontology Engineering · Lesson 2 of 8** · Prerequisites: [Lesson 6.1: RDFS Fundamentals](../01-rdfs-classes-subclasses-domain-range/README.md)

> [!sixty]
> 1. **OWL 2 splits properties into three worlds.** Use `owl:ObjectProperty` (entity → entity), `owl:DatatypeProperty` (entity → literal), and `owl:AnnotationProperty` (metadata ignored by reasoners).
> 2. **Algebraic axioms only apply to `ObjectProperty`.** Literals cannot be RDF subjects, so only `ObjectProperty` can be `Symmetric`, `Transitive`, `InverseOf`, or `InverseFunctional`.
> 3. **Eliminate ETL edge duplication with `owl:inverseOf` and `SymmetricProperty`.** Store one canonical `:authored` or `:coauthoredWith` edge and let the reasoner derive the reverse.
> 4. **Mind OWL's Non-Unique Name Assumption (Non-UNA).** A `Functional` `ObjectProperty` with two IRIs merges them via `owl:sameAs` unless `owl:differentFrom` is asserted; two distinct literals on a `Functional` `DatatypeProperty` trigger an inconsistency.
> 5. **Never combine `TransitiveProperty` and `FunctionalProperty`.** Doing so makes OWL 2 DL reasoning undecidable; use `owl:hasKey` instead of `InverseFunctionalProperty` for literal keys.

---

## Roadmap

After this lesson, you will be able to:
- Distinguish `owl:Class`, `owl:NamedIndividual`, `owl:ObjectProperty`, `owl:DatatypeProperty`, and `owl:AnnotationProperty`.
- Apply all 6 algebraic property characteristics (`inverseOf`, `Symmetric`, `Asymmetric`/`Irreflexive`, `Transitive`, `Functional`, `InverseFunctional`) without breaking OWL 2 DL decidability.
- Materialize OWL 2 RL property axioms and check functional uniqueness in Python (`rdflib 7.6.0`).

> [!key]
> Encode domain laws once using `owl:ObjectProperty` algebraic axioms (`inverseOf`, `Symmetric`, `Transitive`, `Functional`, `InverseFunctional`) so reasoners derive missing edges and catch contradictions without duplicating ETL writes.

---

## 1. Why RDFS Alone Was Not Enough (The Production Failure Story)

Suppose you built a scholarly Knowledge Graph using only **RDFS** (`rdfs:subClassOf`, `rdfs:domain`, `rdfs:range`). Everything looks clean on day one. Then your product team ships three features—and your RDFS-only schema breaks down on all three:

1. **Duplicate Relationship Maintenance (No `owl:inverseOf`):**
   - Team A writes `oa:ada :authored oa:paper_1 .`
   - Team B's UI queries `?paper :authoredBy ?person .`
   - Without `owl:inverseOf`, Team B gets **0 results** unless every ETL script remembers to insert *both* triples (`:authored` AND `:authoredBy`). Inevitably, one script forgets, and your graph goes out of sync.
2. **One-Way Collaborations (No `owl:SymmetricProperty`):**
   - Your ETL records `oa:ada :coauthoredWith oa:charles .`
   - When Charles opens his profile page, his co-author list is **empty** unless you duplicate every edge in reverse!
3. **Silent Data Corruption Across Entity Types (No Disjointness / Functional Rules):**
   - A buggy parser accidentally tags `oa:paper_1` as both `:Work` and `:Researcher`, AND gives `oa:paper_1` two completely different DOIs (`"10.1000/a"` and `"10.1000/b"`).
   - RDFS says: *"Looks fine to me!"*

**Why the old way failed:** RDFS can only express *subset hierarchies* (`subClassOf`, `subPropertyOf`) and *typing hints* (`domain`, `range`). It has **no vocabulary for symmetry, transitivity, inverses, uniqueness, or mutual exclusion**.

**Why OWL 2 is better:** **OWL 2 (Web Ontology Language)** teaches your Knowledge Graph the *algebraic laws* of your domain so a reasoner computes inverses, symmetries, and transitive chains automatically—and catches logical contradictions before corrupt data spreads.

---

## 2. Real-World Analogy: Teaching a Database the Laws of Physics

Think of raw RDF triples as **pieces on a chessboard**, and OWL 2 axioms as **the rules of chess**:
- **Symmetric (`:coauthoredWith`):** Like *"stood next to"* or *"married to"*—if Alice is married to Bob, Bob is automatically married to Alice. Storing only one direction is enough; the rule supplies the mirror image.
- **Transitive (`:locatedIn`):** Like Russian nesting dolls—if MIT is in Cambridge, Cambridge is in Massachusetts, and Massachusetts is in the USA, MIT is automatically in the USA.
- **Inverse (`:authored` $\leftrightarrow$ `:authoredBy`):** Two sides of the same coin: `"Alice wrote Paper 1"` and `"Paper 1 was written by Alice"` are the exact same real-world fact viewed from opposite ends.
- **Functional (`:hasDOI`, `:biologicalMother`):** A person has at most *one* biological mother. If two records say `"Ada's mother is Anne"` and `"Ada's mother is Lady Byron"`, OWL deduces `"Anne"` and `"Lady Byron"` must be the **same person** (`owl:sameAs`)—unless you explicitly say they are `owl:differentFrom` (triggering an inconsistency!).

---

## 3. Core Building Blocks: Classes, Individuals & The Two Property Worlds

OWL 2 cleanly splits the world into **Entities** and **Literals**, and forces you to choose which kind of property you are defining:

| OWL 2 Construct | Connects... | Examples in OpenAlex | Can It Be Symmetric / Transitive / Inverse? |
| :--- | :--- | :--- | :--- |
| **`owl:Class`** | Set of entities | `:Agent`, `:Researcher`, `:Work`, `:Grant` | N/A (Class) |
| **`owl:NamedIndividual`** | Concrete entity instance | `oa:ada`, `oa:paper_1`, `oa:mit` | N/A (Individual) |
| **`owl:ObjectProperty`** | **Individual $\to$ Individual** | `:authored`, `:cites`, `:affiliatedWith` | **Yes** (`Symmetric`, `Transitive`, `InverseOf`, `Functional`, `InverseFunctional`) |
| **`owl:DatatypeProperty`** | **Individual $\to$ Literal** (`xsd:string`, `xsd:integer`) | `:hasDOI`, `:publicationYear`, `:title` | **Only `FunctionalProperty`** (Literals can *never* be RDF Subjects!) |
| **`owl:AnnotationProperty`** | Metadata for humans/tools | `rdfs:label`, `rdfs:comment`, `owl:versionInfo` | Ignored by logical reasoners |

```mermaid
flowchart TD
  subgraph ObjectProperties["ObjectProperty World (Entity -> Entity)"]
    A["oa:ada<br/>(:Researcher)"] -->|":authored"| W["oa:W1<br/>(:Work)"]
    W -.->|":authoredBy<br/>(inverseOf)"| A
    A -->|":coauthoredWith<br/>(Symmetric)"| B["oa:charles<br/>(:Researcher)"]
    B -.->|"Inferred"| A
  end
  subgraph DatatypeProperties["DatatypeProperty World (Entity -> Literal)"]
    W -->|":hasDOI<br/>(Functional)"| D["'10.1000/xyz'^^xsd:string"]
    W -->|":publicationYear<br/>(Functional)"| Y["2025^^xsd:integer"]
  end
```

> [!model]
> **Two-World Property Model:** Think of `owl:ObjectProperty` as **graph edges** connecting two entity nodes (which can be reversed, chained, or mirrored), and `owl:DatatypeProperty` as **leaf attributes** pointing to immutable literal values (which can be functional, but never symmetric, transitive, or inverse).

> [!pitfall]
> **Expecting `FunctionalProperty` to Reject Duplicate Objects:** Under OWL's Non-Unique Name Assumption, giving `oa:ada` two different `:primaryInstitution` IRIs (`oa:mit` and `oa:MIT_univ`) does *not* raise an error—it infers `oa:mit owl:sameAs oa:MIT_univ`! Assert `owl:AllDifferent` or use SHACL `sh:maxCount 1` when you want rejection.

---

## 4. Deep Dive: All 6 Algebraic Property Characteristics

### 1. `owl:inverseOf` (Eliminating Bidirectional Maintenance)
$$\forall x, y:\; (x, p, y) \iff (y, p^{-1}, x)$$
- Declare `:authoredBy owl:inverseOf :authored .`
- Your ETL only writes `oa:ada :authored oa:W1`. Any SPARQL query or UI asking for `oa:W1 :authoredBy ?who` gets `oa:ada` automatically.

### 2. `owl:SymmetricProperty` (Mutual Relationships)
$$\forall x, y:\; (x, p, y) \implies (y, p, x)$$
- Ideal for `:coauthoredWith`, `:marriedTo`, `:adjacentTo`.
- Note: A property can be **both** Symmetric and have an inverse (its inverse is itself!).

### 3. `owl:AsymmetricProperty` & `owl:IrreflexiveProperty` (Hierarchy Guardrails)
- **Asymmetric:** If $A$ is `:parentOf` $B$, then $B$ can *never* be `:parentOf` $A$ (also implies **Irreflexive**: $A$ cannot be `:parentOf` $A$).
- **Why it matters:** Catches circular org charts or self-citations if you declare `:cites a owl:IrreflexiveProperty`.

### 4. `owl:TransitiveProperty` (Multi-Hop Chains)
$$\forall x, y, z:\; (x, p, y) \land (y, p, z) \implies (x, p, z)$$
- Ideal for `:locatedIn`, `:subTopicOf`, `:dependsOn`.
- **Important OWL 2 DL Rule:** A `TransitiveProperty` **cannot** be declared `FunctionalProperty` or used in cardinality restrictions (`maxQualifiedCardinality`)—doing so makes OWL 2 DL undecidable!

### 5. `owl:FunctionalProperty` (At Most One Value)
$$\forall x, y_1, y_2:\; (x, p, y_1) \land (x, p, y_2) \implies y_1 = y_2$$
- **DatatypeProperty example (`:hasDOI`):** If `oa:W1` gets two *different* literal strings `"10.1/a"` and `"10.1/b"`, two distinct strings can never be equal $\implies$ **immediate logical inconsistency**.
- **ObjectProperty example (`:primaryInstitution`):** If `oa:ada` has `:primaryInstitution oa:mit` and `:primaryInstitution oa:MIT_univ`, OWL assumes **Non-Unique Name Assumption (Non-UNA)** and merges them (`oa:mit owl:sameAs oa:MIT_univ`)—unless `owl:differentFrom` was asserted!

### 6. `owl:InverseFunctionalProperty` (Global Identity Keys)
$$\forall x_1, x_2, y:\; (x_1, p, y) \land (x_2, p, y) \implies x_1 = x_2$$
- The inverse of Functional: at most one Subject can point to a given Object!
- **Real-world Entity Resolution superpower:** If `:hasORCIDRecord` is an `InverseFunctionalProperty` (linking a `:Researcher` to an ORCID URI), and two separate datasets mint `oa:ada_1` and `cr:ada_2` pointing to the *same* ORCID URI, an OWL reasoner automatically infers `oa:ada_1 owl:sameAs cr:ada_2`!

---

## 5. Step-by-Step Python Walkthrough (`rdflib 7.6.0`)

Let's build a complete OpenAlex ontology snippet in Python, run a lightweight **OWL 2 RL materializer** over it, and watch `inverseOf`, `SymmetricProperty`, `TransitiveProperty`, and `FunctionalProperty` conflict detection work live:

```python
from rdflib import Graph, Literal, Namespace
from rdflib.namespace import OWL, RDF, RDFS, XSD

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

g = Graph()
g.bind("onto", ONTO)
g.bind("oa", OA)
g.bind("owl", OWL)

# 1. Declare Classes
for cls in (ONTO.Agent, ONTO.Researcher, ONTO.Work, ONTO.Institution, ONTO.Topic):
    g.add((cls, RDF.type, OWL.Class))
g.add((ONTO.Researcher, RDFS.subClassOf, ONTO.Agent))

# 2. Declare ObjectProperties + Algebraic Laws
g.add((ONTO.authored, RDF.type, OWL.ObjectProperty))
g.add((ONTO.authoredBy, RDF.type, OWL.ObjectProperty))
g.add((ONTO.authoredBy, OWL.inverseOf, ONTO.authored))

g.add((ONTO.coauthoredWith, RDF.type, OWL.ObjectProperty))
g.add((ONTO.coauthoredWith, RDF.type, OWL.SymmetricProperty))

g.add((ONTO.subTopicOf, RDF.type, OWL.ObjectProperty))
g.add((ONTO.subTopicOf, RDF.type, OWL.TransitiveProperty))

# 3. Declare Functional DatatypeProperty
g.add((ONTO.hasDOI, RDF.type, OWL.DatatypeProperty))
g.add((ONTO.hasDOI, RDF.type, OWL.FunctionalProperty))
g.add((ONTO.hasDOI, RDFS.range, XSD.string))

# 4. Assert Minimal ABox Facts (no manual inverses or transitive shortcuts!)
g.add((OA.ada, RDF.type, ONTO.Researcher))
g.add((OA.charles, RDF.type, ONTO.Researcher))
g.add((OA.W1, RDF.type, ONTO.Work))
g.add((OA.ada, ONTO.authored, OA.W1))
g.add((OA.ada, ONTO.coauthoredWith, OA.charles))
g.add((OA.W1, ONTO.hasDOI, Literal("10.1000/xyz", datatype=XSD.string)))

g.add((OA.topic_gnn, ONTO.subTopicOf, ONTO.topic_ml))
g.add((ONTO.topic_ml, ONTO.subTopicOf, ONTO.topic_ai))

# 5. Materialize OWL 2 RL Property Axioms in Python
changed = True
while changed:
    new_triples = set()
    for inv_p, _, p in g.triples((None, OWL.inverseOf, None)):
        for s, _, o in g.triples((None, p, None)):
            if (o, inv_p, s) not in g:
                new_triples.add((o, inv_p, s))
    for sym_p in g.subjects(RDF.type, OWL.SymmetricProperty):
        for s, _, o in g.triples((None, sym_p, None)):
            if (o, sym_p, s) not in g:
                new_triples.add((o, sym_p, s))
    for tr_p in g.subjects(RDF.type, OWL.TransitiveProperty):
        for x, _, y in g.triples((None, tr_p, None)):
            for _, _, z in g.triples((y, tr_p, None)):
                if (x, tr_p, z) not in g:
                    new_triples.add((x, tr_p, z))
    for t in new_triples:
        g.add(t)
    changed = bool(new_triples)

# 6. Check Functional DatatypeProperty Uniqueness
for fp in g.subjects(RDF.type, OWL.FunctionalProperty):
    if (fp, RDF.type, OWL.DatatypeProperty) in g:
        for s in set(g.subjects(fp, None)):
            vals = list(g.objects(s, fp))
            assert len(vals) <= 1, f"Functional violation on {s} {fp}: {vals}"

print("Inferred authoredBy:", (OA.W1, ONTO.authoredBy, OA.ada) in g)
print("Inferred symmetric coauthor:", (OA.charles, ONTO.coauthoredWith, OA.ada) in g)
print("Inferred transitive topic:", (OA.topic_gnn, ONTO.subTopicOf, ONTO.topic_ai) in g)
```

---

## 6. Common Mistakes & Production Anti-Patterns

> [!WARNING]
> **Datatype Properties Cannot Be Symmetric, Transitive, or Inverse:** Literals (like `"2025"` or `"MIT"`) can never be the Subject of an RDF triple. Only `owl:ObjectProperty` can be declared `Symmetric`, `Transitive`, or `InverseOf`.

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Declaring `:hasAge` as `SymmetricProperty`** | Ontology becomes invalid OWL 2 DL | Only use algebraic axioms on `owl:ObjectProperty` |
| **Putting `owl:FunctionalProperty` on `:authored`** | Forces every researcher to have at most 1 paper (merges all their papers into one!) | `:authored` is 1-to-Many; only use `Functional` on single-valued links like `:hasDOI` |
| **Combining `TransitiveProperty` + `FunctionalProperty`** | Reasoner rejects ontology as undecidable OWL 2 DL | Keep transitive chains non-functional |
| **Expecting `FunctionalProperty` on an ObjectProperty to reject bad data** | Reasoner silently merges the two objects with `owl:sameAs`! | Assert `owl:AllDifferent` or enforce `sh:maxCount 1` in SHACL (Module 7) |

---

## 7. Practice Exercises

### Easy: Object vs. Datatype Property
Classify `:publicationYear`, `:cites`, `:orcidString`, and `:affiliatedWith` as `ObjectProperty` or `DatatypeProperty`.

<details>
<summary>Show Solution</summary>

- `:publicationYear`: `owl:DatatypeProperty` (`xsd:integer`)
- `:cites`: `owl:ObjectProperty` (`:Work -> :Work`)
- `:orcidString`: `owl:DatatypeProperty` (`xsd:string`)
- `:affiliatedWith`: `owl:ObjectProperty` (`:Researcher -> :Institution`)

</details>

### Medium: Define `:subTopicOf` Transitivity & Irreflexivity
Write Turtle declaring `:subTopicOf` as a `TransitiveProperty` between `:Topic` instances.

<details>
<summary>Show Solution</summary>

```turtle
:subTopicOf a owl:ObjectProperty, owl:TransitiveProperty ;
    rdfs:domain :Topic ;
    rdfs:range :Topic .
```

</details>

### Hard: `InverseFunctionalProperty` for Entity Resolution
Why is `owl:InverseFunctionalProperty` on `:hasORCID` (modeled as an ObjectProperty pointing to an ORCID URI) useful for entity resolution, and why is it invalid in OWL 2 DL on a `DatatypeProperty`?

<details>
<summary>Show Solution</summary>

1. If two author IRIs share the same inverse-functional ORCID URI, an OWL reasoner infers they represent the **same** person (`owl:sameAs`).
2. OWL 2 DL only allows `owl:InverseFunctionalProperty` on `owl:ObjectProperty` (for literals, OWL 2 provides `owl:hasKey` instead!).

</details>

### Architecture: 2-Minute Interview Answer
*"When should you store `:authoredBy` in your ETL vs. deriving it with `owl:inverseOf`?"*

<details>
<summary>Show Solution</summary>

Store only the canonical direction (`:authored`) in your source ETL to avoid drift, and declare `:authoredBy owl:inverseOf :authored` in your ontology. Depending on read latency requirements, either let your triple store materialize `:authoredBy` at ingest time (OWL 2 RL) or traverse `^:authored` in SPARQL property paths.

</details>

---

## Interview questions

> [!interview]
> **Why can't an `owl:DatatypeProperty` be declared `Symmetric`, `Transitive`, or `InverseOf`?**  
> RDF triples cannot have a literal as their Subject, so reversing or chaining an edge that ends at a literal (like `"2025"^^xsd:integer`) would produce invalid RDF. Only `owl:ObjectProperty` supports those algebraic axioms.

> [!interview]
> **How does `owl:InverseFunctionalProperty` enable automatic entity resolution, and why doesn't it work on literals in OWL 2 DL?**  
> An `InverseFunctionalProperty` guarantees at most one subject can point to a given object; if `oa:ada_1` and `cr:ada_2` both point to the same ORCID URI, the reasoner infers `oa:ada_1 owl:sameAs cr:ada_2`. OWL 2 DL restricts `InverseFunctionalProperty` to `ObjectProperty`—for literal keys, use `owl:hasKey`.

> [!interview]
> **What happens if you give a `Functional` `ObjectProperty` two different IRIs vs. giving a `Functional` `DatatypeProperty` two different literals?**  
> On an `ObjectProperty`, OWL's Non-UNA merges the two IRIs with `owl:sameAs` (unless `owl:differentFrom` is asserted). On a `DatatypeProperty`, distinct literals (like `"10.1/a"` and `"10.1/b"`) are inherently disjoint, producing an immediate logical inconsistency.

---

## Quiz

Test your understanding with these 4 quick questions, or take the full [16-question OWL 2 Core Quiz](/practice/quizzes/kg-owl2-core-classes-properties-axioms/).

<details>
<summary><strong>1. Which OWL 2 property type links an Individual to a Literal?</strong></summary>

**`owl:DatatypeProperty`** (whereas `owl:ObjectProperty` links an Individual to another Individual, and `owl:AnnotationProperty` carries metadata ignored by reasoners).
</details>

<details>
<summary><strong>2. Can a property in OWL 2 DL be both <code>TransitiveProperty</code> and <code>FunctionalProperty</code>?</strong></summary>

**No** — combining transitivity with functionality (or cardinality restrictions) makes OWL 2 DL reasoning undecidable.
</details>

<details>
<summary><strong>3. Which axiom infers <code>oa:ada_1 owl:sameAs cr:ada_2</code> when both point to the same ORCID URI?</strong></summary>

**`owl:InverseFunctionalProperty`** on the object property linking researchers to their ORCID URI.
</details>

<details>
<summary><strong>4. Why should you store only <code>:authored</code> in ETL and derive <code>:authoredBy</code> via <code>owl:inverseOf</code>?</strong></summary>

Storing one canonical direction prevents out-of-sync edge drift across pipelines while letting the reasoner (or SPARQL `^:authored`) supply the inverse automatically.
</details>

---

> [!cheatsheet] OWL 2 Core: Classes & Properties — Master Cheat Sheet
> ### 1. Property Types
> - **`owl:ObjectProperty`:** Individual → Individual (supports all 6 algebraic axioms)
> - **`owl:DatatypeProperty`:** Individual → Literal (only `FunctionalProperty`)
> - **`owl:AnnotationProperty`:** Human/tool metadata (`rdfs:label`, `rdfs:comment`), ignored by reasoners
>
> ### 2. Algebraic Property Axioms
> - **`owl:inverseOf`:** `(x, p, y) ⇔ (y, p⁻¹, x)`
> - **`owl:SymmetricProperty`:** `(x, p, y) ⇒ (y, p, x)`
> - **`owl:AsymmetricProperty` / `IrreflexiveProperty`:** No mutual pairs / no self-loops
> - **`owl:TransitiveProperty`:** `(x, p, y) ∧ (y, p, z) ⇒ (x, p, z)`
> - **`owl:FunctionalProperty` / `InverseFunctionalProperty`:** At most 1 object / at most 1 subject
>
> ### 3. Verification Checklist
> - [ ] `DatatypeProperty` has no `Symmetric`, `Transitive`, or `inverseOf` axioms
> - [ ] `TransitiveProperty` is never combined with `FunctionalProperty`
> - [ ] 1-to-Many edges (like `:authored`) are not marked `FunctionalProperty`
> - [ ] Literal uniqueness keys use `owl:hasKey` (or SHACL) instead of `InverseFunctionalProperty`

---

## Summary
1. Split properties cleanly into **`owl:ObjectProperty`** (entity $\to$ entity) and **`owl:DatatypeProperty`** (entity $\to$ literal).
2. Use **`inverseOf`**, **`SymmetricProperty`**, **`TransitiveProperty`**, **`FunctionalProperty`**, and **`InverseFunctionalProperty`** to encode domain laws once instead of duplicating edges in ETL scripts.
3. Remember OWL's **Non-UNA**: a functional `ObjectProperty` merges values via `owl:sameAs` unless `owl:differentFrom` is present.

## Glossary
- **`owl:ObjectProperty` / `owl:DatatypeProperty`:** OWL 2 property types linking Individuals to Individuals vs. Individuals to Literals.
- **`owl:SymmetricProperty` / `owl:TransitiveProperty` / `owl:FunctionalProperty`:** Algebraic OWL 2 axioms expressing bidirectional symmetry, multi-hop transitivity, and single-value uniqueness.
- **`owl:InverseFunctionalProperty`:** An ObjectProperty whose object uniquely identifies the subject (at most one subject per object).

## Next Lesson
In [Lesson 6.3: OWL 2 Restrictions, Defined Classes, and Logical Axioms](../03-owl2-restrictions-and-defined-classes/README.md), you will build smart **defined classes** (`owl:equivalentClass`) that classify individuals automatically!

## Further Reading
- [OWL 2 Web Ontology Language Primer](https://www.w3.org/TR/owl2-primer/) — W3C Recommendation
- [Protégé Official Site](https://protege.stanford.edu/) — Visual OWL 2 ontology editor
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — Python OWL/RDF graph serialization
