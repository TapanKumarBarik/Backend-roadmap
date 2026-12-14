# Lesson 8.2: Entity Resolution, Record Linkage & Canonicalization

<!-- hero: hld -->
**Track 08: KG Construction & Hybrid Systems · Lesson 2 of 6** · Prerequisites: Lesson 8.1 · Estimated Reading Time: 40 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Blocking turns $O(N^2)$ into near-$O(N)$.** Never compare every entity against every other entity; group candidates by surname + initial, ORCID, or compound keys (`surname + first_initial + institution`) first.
> 2. **Prefer Canonical IRI Merging over `owl:sameAs` in ETL.** Because `owl:sameAs` is transitive and symmetric, a single false positive chains hundreds of unrelated entities into one mega-node and breaks functional properties.
> 3. **Use `skos:exactMatch` or `skos:closeMatch` for external links.** They express conceptual equivalence without dragging external OWL axioms into your local consistency check.
> 4. **Multi-pass blocking catches missing IDs.** Blocking *only* on ORCID misses records without ORCIDs; pair Pass 1 (exact ORCID) with Pass 2 (`surname + first_initial`).
> 5. **Make winner selection deterministic and keep provenance.** Always pick the canonical IRI deterministically (`ORCID > OpenAlex ID > lexicographical min`) and record merged source IDs with `prov:wasDerivedFrom`.

Suppose OpenAlex lists an author as `"A. Lovelace"` (no ORCID), Crossref lists `"Ada Lovelace"` (with ORCID `0000-0002-1825-0097`), and your university HR system lists `"Augusta Ada King"` at `"University of London"`.

If you mint three separate nodes, your graph fragments: citation counts split in three, co-authorship paths break, and GraphRAG answers miss two-thirds of her papers!

**Entity Resolution (ER)**—also called **Record Linkage** or **Deduplication**—is the pipeline stage that decides which records represent the **same real-world entity** and merges or links them cleanly.

---

## Roadmap

Merging multi-source knowledge requires scalable candidate generation, calibrated similarity scoring, and safe identity representation that avoids reasoner collapse.

After this lecture you will be able to:
- Design a scalable **Blocking → Similarity Scoring → Canonicalization** ER pipeline that avoids $O(N^2)$ comparisons.
- Choose correctly between **Canonical IRI Merging**, **`owl:sameAs`**, and **`skos:exactMatch`**.
- Implement deterministic blocking, fuzzy scoring, and canonical RDF graph rewriting in Python (`rdflib 7.6.0`).
- Prevent `owl:sameAs` transitive explosion and false-positive entity merges in production.

> [!key]
> Scale Entity Resolution with multi-pass blocking, score pairs only inside blocks, and rewrite triples to a deterministic Canonical IRI internally (reserving `skos:exactMatch` for external links) instead of chaining risky `owl:sameAs` assertions.

---

## 1. Why the Old Way Failed vs. Why the New Way Wins

### The Production Failure Story: The `owl:sameAs` Explosion & $O(N^2)$ Hang
A research-analytics team ingested 2 million author records from OpenAlex, Crossref, and internal grant systems. They made two classic mistakes:
1. They ran all-pairs string matching in Python—$2\times 10^{12}$ comparisons—which hung their ETL worker for 36 hours.
2. When they finally matched `"J. Smith"` records with fuzzy similarity `>= 0.70`, they connected them with **`owl:sameAs`**. Because `owl:sameAs` is transitive and symmetric in OWL, 400 different `"J. Smith"` researchers chained together into **one mega-node** with 18,000 papers, 95 institutions, and conflicting `owl:FunctionalProperty` values—crashing their reasoner!

### Old Way (Naive All-Pairs + `owl:sameAs`) vs. New Way (Blocking + Canonical IRI Merge)

| Dimension | **Old Way (Naive Pairwise + `owl:sameAs`)** | **New Way (Blocking + Deterministic Canonicalization)** |
| :--- | :--- | :--- |
| **Candidate Generation** | $O(N^2)$ all-pairs comparison (hangs at >50k nodes) | **Blocking** (`last_name + first_initial` or ORCID) $\to$ near-$O(N)$ |
| **Identity Representation** | `owl:sameAs` chains causing transitive mega-clusters | **Canonical IRI Merge** internally; **`skos:exactMatch`** externally |
| **Query Performance** | Queries must traverse `owl:sameAs*` paths | Single clean IRI (`oa:A1`)—zero join overhead |
| **Auditability** | Lost provenance after blind merge | Provenance alias (`owl:sameAs` / `skos:altLabel` / `prov:wasDerivedFrom`) |

---

## 2. Real-World Analogy & First-Principles Mental Model

### The Library Catalog Card Merger
Imagine merging three regional library card catalogs into one national archive:
- **Blocking:** You don't compare *every* card in Boston against *every* card in Chicago. You sort both stacks by **Surname + First Initial** (or ISBN/ORCID) and only compare cards inside the same drawer.
- **Scoring:** Inside the `"Lovelace, A"` drawer, you check strong identifiers (ORCID = instant 1.0 match) and weak signals (fuzzy name + shared institution).
- **Canonicalization:** You pick **one master card** (the one with a persistent ORCID/OpenAlex ID), copy all unique book references onto it, and stamp `"Also known as: cr:A9"` in the provenance notes rather than stapling two conflicting cards together.

---

## 3. The Three-Stage Entity Resolution Pipeline

Comparing every pair of $N$ researchers ($O(N^2)$) is impossible at scale (10 million authors = $10^{14}$ comparisons!). Production ER uses **Blocking -> Scoring -> Linking**:

```mermaid
flowchart TD
    RAW["Incoming Entities<br/>(OpenAlex + Crossref)"] --> BLK["1. Blocking<br/>(ORCID / Last Name + Init)"]
    BLK -->|"Compare inside blocks"| CMP["2. Similarity Scoring<br/>(Exact ID + String/Affiliation)"]
    CMP -->|"Score >= Threshold"| LNK["3. Canonicalize<br/>(Canonical IRI or skos:exactMatch)"]
    CMP -->|"Score < Threshold"| NEW["Mint Distinct Entity"]
```

### Linking Strategies: Merge vs. `owl:sameAs` vs. `skos:exactMatch`

| Strategy | Meaning | When to Use |
| :--- | :--- | :--- |
| **Canonical IRI Merge (ETL)** | Rewrite all triples to one master IRI (`oa:A_canonical`) | **Best for internal/enterprise KGs** (keeps queries fast & clean) |
| **`owl:sameAs`** | Strict logical identity (*every* property of A is a property of B) | Only when two IRIs are **100% identical** (risky across noisy datasets!) |
| **`skos:exactMatch` / `skos:closeMatch`** | Conceptual equivalence without merging all OWL axioms | Linking external taxonomies or uncertain cross-dataset matches |

> [!CAUTION]
> **The `owl:sameAs` Explosion Trap:** Because `owl:sameAs` is transitive and symmetric in OWL, linking two slightly different entities with `owl:sameAs` merges *all* their properties, labels, and conflicting functional values—often making your entire ontology inconsistent! Prefer **canonical IRI merging** inside ETL or **`skos:exactMatch`** for external links.

> [!model]
> Think of **Canonical IRI Merging** as consolidating duplicate bank accounts into one primary account number and archiving the old numbers in an audit ledger (`prov:wasDerivedFrom`), whereas **`owl:sameAs`** is like legally declaring two people are the exact same human—every debt, address, and SSN of one immediately becomes the other's.

> [!pitfall]
> **Blocking *only* by ORCID or persistent ID.** If Crossref has an ORCID and OpenAlex does not, they will never land in the same block. Always run **multi-pass blocking** (Pass 1: exact persistent ID; Pass 2: `surname + first_initial` or `surname + first_initial + institution`).

---

## 4. Step-by-Step Runnable Walkthrough: Blocking + Canonical RDF Rewrite (`rdflib 7.6.0`)

Let's run a complete ER pipeline that blocks records, scores pairs **only inside each block**, picks a deterministic canonical winner (preferring ORCID), and rewrites an `rdflib` graph cleanly:

```python
from difflib import SequenceMatcher
from rdflib import Graph, Literal, Namespace, RDF

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

def normalize_name(name: str) -> str:
    return " ".join(name.lower().replace(".", " ").split())

def blocking_key(record: dict) -> str:
    # Block by last-name + first-initial so ORCID and non-ORCID records meet!
    parts = normalize_name(record["name"]).split()
    return f"NAME:{parts[-1]}_{parts[0][0]}" if parts else "UNK"

def similarity_score(a: dict, b: dict) -> float:
    if a.get("orcid") and a.get("orcid") == b.get("orcid"):
        return 1.0
    name_sim = SequenceMatcher(None, normalize_name(a["name"]), normalize_name(b["name"])).ratio()
    inst_bonus = 0.15 if a.get("institution") and a.get("institution") == b.get("institution") else 0.0
    return min(1.0, name_sim + inst_bonus)

records = [
    {"uri": OA.A1, "name": "Ada Lovelace", "institution": "MIT", "orcid": "0000-0002-1825-0097"},
    {"uri": OA.cr_A9, "name": "A. Lovelace", "institution": "MIT", "orcid": None},
    {"uri": OA.A2, "name": "Alan Turing", "institution": "Cambridge", "orcid": None},
]

# Step 1: Group into blocks (avoids O(N^2) across unrelated names)
blocks: dict[str, list[dict]] = {}
for r in records:
    blocks.setdefault(blocking_key(r), []).append(r)

# Step 2: Compare pairs ONLY within each block & build alias -> canonical map
canonical_map: dict = {}
for bkey, group in blocks.items():
    for i in range(len(group)):
        for j in range(i + 1, len(group)):
            r1, r2 = group[i], group[j]
            score = similarity_score(r1, r2)
            if score >= 0.75:
                winner, loser = (r1, r2) if r1["orcid"] else (r2, r1)
                canonical_map[loser["uri"]] = winner["uri"]
                print(f"[{bkey}] MATCH ({score:.2f}): {loser['uri']} -> {winner['uri']}")

# Step 3: Rewrite RDF graph to canonical IRIs
g = Graph()
g.add((OA.A1, RDF.type, ONTO.Author))
g.add((OA.cr_A9, ONTO.authored, OA.paper_42))

rewritten = Graph()
for s, p, o in g:
    rewritten.add((canonical_map.get(s, s), p, canonical_map.get(o, o)))

print("\nCanonicalized triples:")
print(rewritten.serialize(format="turtle"))
```

**Expected Output:**
```text
[NAME:lovelace_a] MATCH (0.93): https://kg.example.org/openalex/cr_A9 -> https://kg.example.org/openalex/A1

Canonicalized triples:
@prefix ns1: <https://kg.example.org/openalex/ontology#> .

<https://kg.example.org/openalex/A1> a ns1:Author ;
    ns1:authored <https://kg.example.org/openalex/paper_42> .
```

### Preserving Provenance After Canonicalization
Instead of losing the source ID `oa:cr_A9`, record it in a provenance graph or `skos:exactMatch` / `dcterms:source` link so downstream audits can trace *why* `oa:cr_A9` merged into `oa:A1`.

---

## 5. Quiz

1. Why do production ER pipelines use **Blocking** before similarity scoring?
   - A) To avoid $O(N^2)$ all-pairs comparisons across millions of entities
   - B) To delete records without ORCIDs
   - C) To disable Turtle serialization
2. Why is **Canonical IRI Merging** usually safer than `owl:sameAs` for fuzzy matches?
   - A) `owl:sameAs` is transitive and symmetric, so one false positive can merge hundreds of entities and break functional properties
   - B) `owl:sameAs` is not valid in RDF
   - C) Canonical merging disables SPARQL

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A**

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-entity-resolution/)

---

## 6. Production Anti-Patterns

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Running $O(N^2)$ pairwise comparisons without blocking** | ETL job hangs or OOMs once entities exceed ~50,000 | Block by normalized surname + initial, ORCID, or phonetic key (Soundex/Metaphone) |
| **Overusing `owl:sameAs` for fuzzy matches** | Transitive chains merge hundreds of distinct people into one node | Merge to a **Canonical IRI** in ETL or use `skos:closeMatch` with confidence |
| **Blocking *only* by ORCID** | Records missing an ORCID never land in the same block as ORCID records | Use multi-pass blocking (Pass 1: ORCID; Pass 2: `surname + first_initial`) |
| **Non-deterministic canonical winner** | Re-running ETL flips canonical IRIs (`oa:A1` vs `cr:A9`), breaking links | Pick winner deterministically: `ORCID present > OpenAlex ID > lexicographical min` |

---

## 6. Practice Exercises

### Exercise 1 (Easy): Pick the Best Blocking Key
Which blocking key catches `"Ada Lovelace"` and `"A. Lovelace"` in the same bucket while keeping `"Alan Turing"` separate?

<details>
<summary>Show Solution</summary>

`last_name + "_" + first_initial` (both produce `"lovelace_a"`, whereas `"Alan Turing"` produces `"turing_a"`).

</details>

### Exercise 2 (Medium): `owl:sameAs` vs. `skos:exactMatch`
You link an OpenAlex topic `"Machine Learning"` to a Wikidata item `wd:Q2539`. Should you use `owl:sameAs` or `skos:exactMatch`?

<details>
<summary>Show Solution</summary>

**`skos:exactMatch`** (or `skos:closeMatch`). Both are `skos:Concept`s, and `skos:exactMatch` avoids dragging all of Wikidata's external OWL axioms into your local ontology's consistency check.

</details>

### Exercise 3 (Hard): Multi-Pass Blocking Design
Suppose `"J. Smith"` (with ORCID `0000-0001-1111-2222` at MIT) and `"Jane Smith"` (no ORCID, at MIT) are in your dataset, plus 5,000 other `"J. Smith"`s. How do you prevent a single `"smith_j"` block from blowing up?

<details>
<summary>Show Solution</summary>

Use **compound or multi-pass blocking**:
- Pass 1: Block on exact `ORCID` (instant 100% precision).
- Pass 2: Block on `surname + first_initial + normalized_institution` (or `surname + first_initial + country_code`), shrinking `"smith_j"` from 5,000 candidates to ~5 candidates at MIT!

</details>

### Exercise 4 (Architecture — 2-Minute Interview Answer): Entity Resolution at Scale
*"How do you design an Entity Resolution pipeline for 10 million researchers across OpenAlex, Crossref, and internal HR systems without breaking your Knowledge Graph?"*

<details>
<summary>Show Solution</summary>

**2-Minute Answer:** We implement a three-stage **Blocking $\to$ Scoring $\to$ Canonicalization** pipeline. First, **multi-pass blocking** (exact persistent IDs like ORCID, then compound keys like `surname + first_initial + institution`) reduces $O(N^2)$ comparisons to near-linear candidate pairs. Second, **weighted similarity scoring** combines exact ID matches, normalized string similarity, and co-authorship/affiliation overlap, routing borderline scores (e.g., 0.70–0.85) to human/LLM review rather than auto-merging. Third, instead of asserting risky **`owl:sameAs`** chains that cause transitive mega-clusters, we **deterministically pick one Canonical IRI** (preferring persistent OpenAlex/ORCID IDs), rewrite all triples in ETL, and preserve source IDs as `prov:wasDerivedFrom` metadata.

</details>

---

## Practice Labs & Active Recall

### Lab 1: Multi-Pass Blocking & Deterministic Winner Selection
> [!exercise]
> **Goal:** Group 4 raw author records using Pass 1 (`orcid`) and Pass 2 (`surname + first_initial`) so candidate pairs are generated without $O(N^2)$ comparisons, then pick the canonical IRI deterministically.
>
> **Concrete Input:**
> ```python
> records = [
>     {"iri": "cr:A9", "name": "Ada Lovelace", "orcid": "0000-0002-1825-0097", "inst": "Univ of London"},
>     {"iri": "oa:A1", "name": "A. Lovelace", "orcid": None, "inst": "University of London"},
>     {"iri": "hr:A4", "name": "Ada Lovelace", "orcid": "0000-0002-1825-0097", "inst": "Univ of London"},
>     {"iri": "oa:A88", "name": "Alan Turing", "orcid": "0000-0001-0000-0001", "inst": "Cambridge"},
> ]
> ```
>
> **Expected Output:**
> - Block `lovelace_a`: `["cr:A9", "oa:A1", "hr:A4"]` (3 pairs checked instead of 6 all-pairs; `oa:A88` never compared against Lovelace)
> - Canonical IRI for Lovelace cluster: `cr:A9` (or `oa:A1` if OpenAlex ID outranks Crossref in your precedence rule—must be deterministic regardless of input order!)
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from collections import defaultdict
>
> def block_records(recs):
>     blocks = defaultdict(list)
>     for r in recs:
>         parts = r["name"].lower().replace(".", "").split()
>         key = f"{parts[-1]}_{parts[0][0]}"
>         blocks[key].append(r)
>     return blocks
>
> PRIORITY = {"oa:": 0, "cr:": 1, "hr:": 2}
> def pick_canonical(cluster):
>     return min(cluster, key=lambda r: (0 if r["orcid"] else 1, PRIORITY.get(r["iri"][:3], 9), r["iri"]))
> ```
> **Why it works:** Blocking on `surname + first_initial` catches `oa:A1` even though it lacks an ORCID, while `pick_canonical` uses a total order (`has_orcid`, source prefix rank, lexicographical IRI) so shuffling the input list never changes the canonical IRI.
>
> </details>

### Lab 2: Canonical Triple Rewriting Without `owl:sameAs` Chains
> [!exercise]
> **Goal:** Rewrite an RDF graph using `{alias_iri -> canonical_iri}` so all `:authored` triples point to `oa:A1`, and record `cr:A9` as provenance (`prov:wasDerivedFrom`) instead of `owl:sameAs`.
>
> **Concrete Input:**
> ```turtle
> cr:A9 a :Author ; rdfs:label "Ada Lovelace" .
> oa:W1 :authoredBy cr:A9 .
> ```
>
> **Expected Output:**
> ```turtle
> oa:A1 a :Author ; rdfs:label "Ada Lovelace" ; prov:wasDerivedFrom cr:A9 .
> oa:W1 :authoredBy oa:A1 .
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> def rewrite_canonical(g: Graph, alias_map: dict) -> Graph:
>     out = Graph()
>     for s, p, o in g:
>         s2 = alias_map.get(s, s)
>         o2 = alias_map.get(o, o)
>         out.add((s2, p, o2))
>     for alias, canon in alias_map.items():
>         if alias != canon:
>             out.add((canon, PROV.wasDerivedFrom, alias))
>     return out
> ```
> **Why it works:** Rewriting subjects and objects in ETL eliminates runtime `owl:sameAs*` property-path joins and avoids transitive mega-clusters, while `prov:wasDerivedFrom` preserves full auditability.
>
> </details>

### Spot the Bug: Transitive `owl:sameAs` Mega-Cluster
> [!exercise]
> **Find the bug** in this entity-resolution rule:
> ```python
> if name_similarity(a, b) >= 0.72:
>     g.add((a.iri, OWL.sameAs, b.iri))
> ```
> Assume `a = "J. Smith (MIT)"`, `b = "J. Smith (MIT & Stanford)"`, and `c = "J. Smith (Stanford)"`. What happens when an OWL reasoner runs?
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> **Bug:** `owl:sameAs` is **transitive and symmetric**. Even if `a` and `c` have similarity `0.40`, `a owl:sameAs b` + `b owl:sameAs c` forces the reasoner to merge `a`, `b`, and `c` into one mega-entity—collapsing hundreds of distinct `"J. Smith"` researchers and triggering `owl:FunctionalProperty` contradictions.
>
> **Fix:** Raise the auto-merge threshold (e.g., `>= 0.92` with shared affiliation/ORCID), route `0.72–0.91` to human/LLM review, and use **Canonical IRI Merging** internally (or `skos:closeMatch` for uncertain external links) instead of `owl:sameAs`.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale ($N = 2,000,000$ author records):
- **Naive all-pairs:** $\frac{N(N-1)}{2} \approx 2 \times 10^{12}$ comparisons. At 1M comparisons/sec, that takes **~23 days** on 1 core.
- **Single-key coarse blocking (`surname` only):** Common surnames like `"Li"` or `"Smith"` can hold 40,000 records in one block ($40,000^2 / 2 = 8 \times 10^8$ comparisons in a single skewed block!).
- **Compound blocking trace (`surname + first_initial + country/year`):** Average block size drops to ~15 records (~105 pairs/block). Across 130,000 blocks, total comparisons drop to **~13.6M** (~14 seconds in Python, or <2 seconds across 8 workers).

```mermaid
flowchart LR
    N["2M Authors"] --> P1["Pass 1: Exact ORCID<br/>(O(N) Hash Join)"]
    N --> P2["Pass 2: Surname + Initial + Inst<br/>(Max Block <= 50)"]
    P1 --> S["Score Pairs (~13.6M)"]
    P2 --> S
    S -->|">= 0.92"| M["Canonical IRI Rewrite"]
    S -->|"0.75 - 0.91"| R["Review Queue"]
```

### When to Use vs. When NOT to Use This Pattern
| Scenario | Use Canonical IRI Merging? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Internal multi-source KG ETL (OpenAlex + Crossref + HR)** | **Yes** | Eliminates duplicate nodes and `owl:sameAs*` query overhead. |
| **Linking to external LOD hubs (Wikidata, DBpedia)** | **No (use `skos:exactMatch`)** | External graphs carry conflicting OWL axioms; `skos:exactMatch` links concepts safely without merging ABoxes. |
| **Low-confidence fuzzy matches (`0.70–0.85`)** | **No (anti-pattern)** | Auto-merging borderline pairs corrupts graphs permanently; send to a review queue first. |
| **Single authoritative source with enforced unique IDs** | **No** | ER adds unnecessary compute when no cross-source duplicates exist. |

### Explain Out Loud in 60s (Active Recall)
1. **Why does `owl:sameAs` cause catastrophic false merges in large KGs?**
   <details><summary>Model Answer</summary>`owl:sameAs` is transitive and symmetric under OWL semantics, so a single false-positive link between two clusters chains hundreds of unrelated entities into one mega-node and breaks functional properties.</details>
2. **Why isn't blocking on `surname` alone sufficient at 2M-node scale?**
   <details><summary>Model Answer</summary>Skewed blocks for common surnames like `Smith` or `Wang` still contain tens of thousands of records, recreating an $O(B^2)$ bottleneck inside those hot blocks.</details>
3. **Why must canonical IRI winner selection be deterministic?**
   <details><summary>Model Answer</summary>If winner selection depends on input order or dict iteration, incremental runs pick different canonical IRIs for the same cluster and re-fragment the graph.</details>

---

## Interview questions

> [!interview]
> Your Entity Resolution job hangs at 500,000 authors and later crashes the OWL reasoner after merging `"J. Smith"` records. What went wrong and how do you fix both issues?

<details><summary>What a strong answer covers</summary>

- **O(N²) Hang:** All-pairs comparison scales quadratically ($2.5 \times 10^{11}$ pairs). Fix with multi-pass blocking (Pass 1: exact ORCID; Pass 2: `surname + first_initial + institution`).
- **Reasoner Crash:** Using `owl:sameAs` on fuzzy matches creates transitive chains that merge hundreds of distinct `"J. Smith"`s into one mega-node with conflicting functional properties. Fix by rewriting triples to a **Canonical IRI** in ETL and preserving source IDs via `prov:wasDerivedFrom`.

</details>

> [!interview]
> When should you use Canonical IRI Merging vs. `owl:sameAs` vs. `skos:exactMatch`?

<details><summary>What a strong answer covers</summary>

- **Canonical IRI Merging:** Default inside an enterprise/internal KG so queries hit one clean IRI without `owl:sameAs*` join overhead.
- **`skos:exactMatch` / `skos:closeMatch`:** Best for linking external vocabularies or uncertain cross-dataset concepts without importing external OWL axioms.
- **`owl:sameAs`:** Reserve strictly for 100%-verified logical identity where all properties of A truly belong to B.

</details>

> [!interview]
> How do you prevent non-deterministic canonical IRI flips across incremental nightly ETL runs?

<details><summary>What a strong answer covers</summary>

- Define a strict, deterministic winner-selection hierarchy (e.g., `has ORCID > has OpenAlex ID > lexicographical min IRI`).
- Persist the alias-to-canonical mapping table and provenance (`prov:wasDerivedFrom`) so future incremental batches resolve aliases to the same master IRI.

</details>

---

> [!cheatsheet] Entity Resolution & Canonicalization — Master Cheat Sheet
> ### 1. Three-Stage ER Pipeline
> - **Stage 1 — Multi-Pass Blocking:** Pass 1 on exact IDs (`ORCID`, `DOI`); Pass 2 on compound keys (`surname + first_initial + institution`).
> - **Stage 2 — Similarity Scoring:** Combine exact ID matches, normalized string similarity (`SequenceMatcher`), and affiliation/co-author overlap.
> - **Stage 3 — Canonicalization:** Rewrite triples to one deterministic master IRI; log `prov:wasDerivedFrom` for auditability.
>
> ### 2. Identity Strategy Selection
> - **Internal KG:** Canonical IRI Merge (fastest queries, zero `owl:sameAs` explosion).
> - **External Taxonomies:** `skos:exactMatch` / `skos:closeMatch`.
> - **Strict Identity Only:** `owl:sameAs` (never on fuzzy matches).
>
> ### 3. Production Checklist
> - [ ] Multi-pass blocking avoids $O(N^2)$ comparisons and catches records missing persistent IDs
> - [ ] Compound blocking keys prevent hot-bucket blowups (e.g., `"smith_j"`)
> - [ ] Winner selection is deterministic across incremental ETL runs
> - [ ] Provenance links (`prov:wasDerivedFrom`) preserve merged source IRIs

---

## Summary
- **Entity Resolution** scales via **Blocking -> Similarity Scoring -> Canonicalization**.
- Prefer **canonical IRI merging** inside your ETL pipeline and **`skos:exactMatch`** for external links; reserve `owl:sameAs` for 100% verified identity.
- Always use deterministic winner selection so incremental ETL runs remain idempotent.

---

## Glossary
- **Entity Resolution (Record Linkage):** Identifying and merging or linking records from one or more sources that refer to the same real-world entity.
- **Blocking:** Grouping records by a fast candidate key (e.g., surname + initial) to avoid $O(N^2)$ pairwise comparisons.
- **Canonical IRI:** The single authoritative IRI chosen to represent an entity after deduplication.

---

## Next Lesson
In [Lesson 8.3: Knowledge Graph Embeddings & Link Prediction](../03-knowledge-graph-embeddings-and-link-prediction/README.md) `[Advanced/ML]`, we explore how machine learning turns graph triples into dense vectors to predict missing citations and collaborations.

---

## Further Reading
- [W3C SKOS Primer (`exactMatch` & Mapping)](https://www.w3.org/TR/skos-primer/)
- [W3C OWL 2 Primer (`owl:sameAs`)](https://www.w3.org/TR/owl2-primer/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
