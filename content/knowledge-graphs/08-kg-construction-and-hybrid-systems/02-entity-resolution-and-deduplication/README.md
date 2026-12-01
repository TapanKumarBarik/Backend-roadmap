# Lesson 8.2: Entity Resolution, Record Linkage & Canonicalization

> **Time:** ~40 minutes | **Level:** Intermediate–Advanced | **Prerequisites:** Lesson 8.1

Suppose OpenAlex lists an author as `"A. Lovelace"` (no ORCID), Crossref lists `"Ada Lovelace"` (with ORCID `0000-0002-1825-0097`), and your university HR system lists `"Augusta Ada King"` at `"University of London"`.

If you mint three separate nodes, your graph fragments: citation counts split in three, co-authorship paths break, and GraphRAG answers miss two-thirds of her papers!

**Entity Resolution (ER)**—also called **Record Linkage** or **Deduplication**—is the pipeline stage that decides which records represent the **same real-world entity** and merges or links them cleanly.

---

## 1. The Three-Stage Entity Resolution Pipeline

Comparing every pair of $N$ researchers ($O(N^2)$) is impossible at scale (10 million authors = $10^{14}$ comparisons!). Production ER uses **Blocking -> Scoring -> Linking**:

```mermaid
flowchart LR
    RAW["Incoming Entities (OpenAlex + Crossref)"] --> BLK["1. Blocking (Group by ORCID / Last Name + Init)"]
    BLK -->|"Only compare inside blocks"| CMP["2. Similarity Scoring (Exact ID + String/Affiliation Match)"]
    CMP -->|"Score >= Threshold"| LNK["3. Canonicalize (Merge to Canonical IRI or skos:exactMatch)"]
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

---

## 2. Python Entity Resolution Demo (Blocking + Fuzzy Scoring)

```python
from difflib import SequenceMatcher

def normalize_name(name: str) -> str:
    return " ".join(name.lower().replace(".", " ").split())

def blocking_key(record: dict) -> str:
    # Block by ORCID if available, otherwise last-name + first-initial
    if orcid := record.get("orcid"):
        return f"ORCID:{orcid}"
    parts = normalize_name(record["name"]).split()
    return f"NAME:{parts[-1]}_{parts[0][0]}" if parts else "UNK"

def similarity_score(a: dict, b: dict) -> float:
    if a.get("orcid") and a.get("orcid") == b.get("orcid"):
        return 1.0
    name_sim = SequenceMatcher(None, normalize_name(a["name"]), normalize_name(b["name"])).ratio()
    inst_bonus = 0.15 if a.get("institution") and a.get("institution") == b.get("institution") else 0.0
    return min(1.0, name_sim + inst_bonus)

records = [
    {"id": "oa:A1", "name": "Ada Lovelace", "institution": "MIT", "orcid": "0000-0002-1825-0097"},
    {"id": "cr:A9", "name": "A. Lovelace", "institution": "MIT", "orcid": None},
    {"id": "oa:A2", "name": "Alan Turing", "institution": "Cambridge", "orcid": None},
]

# Group into blocks
blocks: dict[str, list[dict]] = {}
for r in records:
    blocks.setdefault(blocking_key(r), []).append(r)

# Compare pairs sharing last-name/initial block
for i in range(len(records)):
    for j in range(i + 1, len(records)):
        score = similarity_score(records[i], records[j])
        if score >= 0.75:
            print(f"MATCH ({score:.2f}): {records[i]['id']} <-> {records[j]['id']}")
```

---

## 3. Common Mistakes & How to Avoid Them

1. **Running $O(N^2)$ pairwise comparisons without Blocking:** Always group by a cheap blocking key (ORCID, normalized surname + country, DOI prefix) first.
2. **Overusing `owl:sameAs` for approximate matches:** Use `skos:closeMatch` or a custom `:possibleSameAs` review edge with a confidence score until verified.

---

## 4. Exercises

### Exercise 1: Pick the Best Blocking Key
Which blocking key catches `"Ada Lovelace"` and `"A. Lovelace"` in the same bucket while keeping `"Alan Turing"` separate?

<details>
<summary>Show Solution</summary>

`last_name + "_" + first_initial` (both produce `"lovelace_a"`, whereas `"Alan Turing"` produces `"turing_a"`).

</details>

### Exercise 2: `owl:sameAs` vs. `skos:exactMatch`
You link an OpenAlex topic `"Machine Learning"` to a Wikidata item `wd:Q2539`. Should you use `owl:sameAs` or `skos:exactMatch`?

<details>
<summary>Show Solution</summary>

**`skos:exactMatch`** (or `skos:closeMatch`). Both are `skos:Concept`s, and `skos:exactMatch` avoids dragging all of Wikidata's external OWL axioms into your local ontology's consistency check.

</details>

### Exercise 3: Deterministic Canonical Winner
When merging two duplicate researcher records (`oa:A1` with an ORCID and `cr:A9` without an ORCID), which ID should become the canonical IRI?

<details>
<summary>Show Solution</summary>

`oa:A1` (prefer the record backed by a verified persistent identifier like ORCID or OpenAlex ID, and record `cr:A9` as an alias/provenance source).

</details>

---

## Summary
- **Entity Resolution** scales via **Blocking -> Similarity Scoring -> Canonicalization**.
- Prefer **canonical IRI merging** inside your ETL pipeline and **`skos:exactMatch`** for external links; reserve `owl:sameAs` for 100% verified identity.

## Glossary
- **Entity Resolution (Record Linkage):** Identifying and merging or linking records from one or more sources that refer to the same real-world entity.
- **Blocking:** Grouping records by a fast candidate key (e.g., surname + initial) to avoid $O(N^2)$ pairwise comparisons.
- **Canonical IRI:** The single authoritative IRI chosen to represent an entity after deduplication.

## Next Lesson
In [Lesson 8.3: Knowledge Graph Embeddings & Link Prediction](../03-knowledge-graph-embeddings-and-link-prediction/README.md) `[Advanced/ML]`, we explore how machine learning turns graph triples into dense vectors to predict missing citations and collaborations.

## Further Reading
- [W3C SKOS Primer (`exactMatch` & Mapping)](https://www.w3.org/TR/skos-primer/)
- [W3C OWL 2 Primer (`owl:sameAs`)](https://www.w3.org/TR/owl2-primer/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)

---

## BIBLE UPDATE
- **Established:** OpenAlex Entity Resolution pattern (ORCID/surname-initial blocking + canonical IRI merging over risky `owl:sameAs` linking).
