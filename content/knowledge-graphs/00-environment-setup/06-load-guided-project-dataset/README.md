---
title: "0.6 Fetching and Inspecting the Guided Project Dataset (OpenAlex Slice)"
seo_title: "Fetch OpenAlex Dataset Slice via Python API (Lesson 0.6)"
description: "Download a reproducible CC0 1.0 OpenAlex research slice into JSONL, reconstruct abstracts, and inspect entities for your Knowledge Graph."
slug: "load-guided-project-dataset"
primary_keyword: "openalex dataset python api"
secondary_keywords:
  - "openalex cc0 license"
  - "reconstruct abstract inverted index"
  - "knowledge graph dataset slice"
difficulty: "Beginner"
reading_time: "30 min"
prerequisites:
  - "0.5"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  httpx: "0.27+"
---

# 0.6 · Fetching and Inspecting the Guided Project Dataset (OpenAlex Slice)

Tutorials that hard-code 5 toy nodes give you a false sense of confidence—real Knowledge Graphs have missing fields, authors with multiple affiliations, and text stored in quirks like inverted indexes. At the same time, downloading a 300 GB bulk snapshot isn't practical on a laptop.

In this lesson, you will fetch a deterministic, reproducible **slice of scholarly works** from the **OpenAlex REST API** (`CC0 1.0` Public Domain), reconstruct their plain-text abstracts, and save them locally to `data/openalex_slice.jsonl` so every future lesson runs offline in seconds. *(Track B/C/D learners: the Domain Adapter notes below show how to slice MusicBrainz, Open Food Facts, or your own CSV/JSON equivalently.)*

---

## Learning Objectives

- Fetch a deterministic slice from the OpenAlex API into local JSONL.
- Verify `CC0 1.0` license metadata, base IRI conventions, and repository layout.

---

## Prerequisites

- [Lesson 0.5: Configuring Python & Dependencies](../05-configure-python-and-dependencies/README.md) (`httpx` installed).

---

## Core Concepts

### 1. JSON Lines (`.jsonl`) Format
- **Plain-English Explanation:** Unlike a giant single `[...]` JSON array that must be loaded entirely into RAM, **JSON Lines (`.jsonl`)** stores **one independent JSON object per line**, making streaming ETL fast and memory-safe.

### 2. OpenAlex Inverted-Index Abstracts
- **Real-World Quirk:** To respect publisher text rules while remaining indexable, OpenAlex stores `abstract_inverted_index` as `{"word": [pos1, pos2, ...]}` instead of a single string. Reconstructing the abstract takes a simple 6-line Python sort by position!

```mermaid
flowchart LR
  API["OpenAlex /works API"] -->|"Cursor pagination"| INV["abstract_inverted_index"]
  INV -->|"reconstruct_abstract()"| CLEAN["Normalized JSON Record"]
  CLEAN -->|"1 JSON object per line"| JSONL["data/openalex_slice.jsonl"]
```

---

## Hands-On Walkthrough: Fetch & Inspect `data/openalex_slice.jsonl`

Create `src/fetch_openalex.py`:

```python
import json
from pathlib import Path
import httpx

OUT_PATH = Path("data/openalex_slice.jsonl")
API_URL = "https://api.openalex.org/works"


def reconstruct_abstract(inv_idx: dict[str, list[int]] | None) -> str:
    if not inv_idx:
        return ""
    words: dict[int, str] = {}
    for token, positions in inv_idx.items():
        for pos in positions:
            words[pos] = token
    return " ".join(words[i] for i in sorted(words))


def fetch_slice(query: str = "knowledge graph", target: int = 200) -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    collected = 0
    cursor = "*"
    with OUT_PATH.open("w", encoding="utf-8") as fh:
        while collected < target and cursor:
            resp = httpx.get(
                API_URL,
                params={
                    "search": query,
                    "filter": "has_abstract:true,publication_year:2022-2026",
                    "per-page": 100,
                    "cursor": cursor,
                },
                timeout=30.0,
            )
            resp.raise_for_status()
            data = resp.json()
            results = data.get("results", [])
            if not results:
                break
            for work in results:
                work["abstract_text"] = reconstruct_abstract(work.get("abstract_inverted_index"))
                fh.write(json.dumps(work, ensure_ascii=False) + "\n")
                collected += 1
                if collected >= target:
                    break
            cursor = data.get("meta", {}).get("next_cursor")
    print(f"Saved {collected} works (CC0 1.0) to {OUT_PATH}")


if __name__ == "__main__":
    fetch_slice()
```

*(Note: We start with `target=200` for fast initial verification and can bump to `target=5000` whenever you want a larger local graph.)*

---

## Common Mistakes

1. **Mistake:** Trying to iterate `page=1, 2, ...` beyond 10,000 results instead of using **cursor pagination** (`cursor=*`).
   - **Fix:** Always pass `cursor` and read `meta.next_cursor`.
2. **Mistake:** Forgetting to reconstruct `abstract_inverted_index`.
   - **Fix:** Store `abstract_text` during fetch so Module 8 NLP and Module 10 GraphRAG have clean prose ready.

---

## Practice Exercises

### Easy: Count Unique Authors in Slice
Write a 6-line Python script reading `data/openalex_slice.jsonl` and printing the count of unique `author.id` values.

<details>
<summary>Show Solution</summary>

```python
import json
from pathlib import Path

authors = set()
for line in Path("data/openalex_slice.jsonl").read_text(encoding="utf-8").splitlines():
    w = json.loads(line)
    for a in w.get("authorships", []):
        if aid := a.get("author", {}).get("id"):
            authors.add(aid)
print("Unique authors:", len(authors))
```

</details>

### Medium: Extract Topic Hierarchy Sample
Print the `(domain, field, subfield, topic)` tuple for the `primary_topic` of the first 5 works.

<details>
<summary>Show Solution</summary>

```python
pt = w.get("primary_topic") or {}
print(
    pt.get("domain", {}).get("display_name"),
    "->", pt.get("field", {}).get("display_name"),
    "->", pt.get("subfield", {}).get("display_name"),
    "->", pt.get("display_name"),
)
```

</details>

### Challenging: Track B/C/D Adapter Script
Write a small normalizer function emitting `{id, title, agents, topics, abstract}` regardless of whether input comes from OpenAlex or a custom CSV.

<details>
<summary>Show Solution</summary>

Map `work["id"]`, `work["title"]`, `[a["author"]["id"] for a in work["authorships"]]`, `[t["id"] for t in work["topics"]]`, and `work["abstract_text"]` into a canonical `dict`.

</details>

---

## Quiz

1. What license applies to OpenAlex metadata?
   - A) CC0 1.0 Universal (Public Domain)
   - B) Proprietary
   - C) GPLv3
   - D) CC BY-NC-ND
2. Why use `.jsonl` instead of one giant `.json` array?
   - A) Enables line-by-line streaming without loading the entire file into memory
   - B) JSONL is encrypted
   - C) Python cannot parse `.json`
   - D) Required by Turtle
3. How does OpenAlex store abstracts in its API responses?
   - A) As an `abstract_inverted_index` mapping word tokens to integer positions
   - B) As a PDF attachment
   - C) As SQL `BLOB`
   - D) Base64 PNG
4. Which pagination parameter does OpenAlex recommend for deep paging?
   - A) `cursor` (`cursor=*` then `meta.next_cursor`)
   - B) `offset=999999`
   - C) `random=true`
   - D) None
5. Why save the slice locally to `data/openalex_slice.jsonl`?
   - A) Makes all later ETL, Cypher, RDF, and GraphRAG lessons deterministic and runnable offline
   - B) Avoids using Python
   - C) Required by Protégé
   - D) Deletes Neo4j

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** `src/fetch_openalex.py` fetching `data/openalex_slice.jsonl` (`CC0 1.0`) with reconstructed `abstract_text`.

---

## Summary
1. OpenAlex (`CC0 1.0`) gives us rich works, authors, institutions, citations, 4-level topics, and abstracts.
2. `.jsonl` enables streaming, memory-safe Python ETL.
3. Reconstructing `abstract_inverted_index` prepares clean text for Modules 8 & 10.

---

## Glossary
- **JSON Lines (`.jsonl`):** A newline-delimited text format where each line is a valid standalone JSON object.
- **Inverted Index:** A mapping from word tokens to the list of positions where each token appears in a document.
- **Cursor Pagination:** Stateless, stable API paging using an opaque `next_cursor` token rather than numeric offsets.

---

## Next Lesson
In [Lesson 0.7: Module 0 Review & Environment Verification Checklist](../07-module-0-review-and-checklist/README.md), you will verify the entire local toolchain end-to-end.

---

## Further Reading
- [OpenAlex API Documentation](https://docs.openalex.org/) — OpenAlex
- [OpenAlex Bulk Snapshot Guide](https://docs.openalex.org/download-snapshot) — OpenAlex

---

## BIBLE UPDATE
- **Lesson:** `0.6 — Fetching and Inspecting the Guided Project Dataset` — Added `src/fetch_openalex.py` saving `data/openalex_slice.jsonl` (`CC0 1.0`) with `abstract_text`.
- **New Glossary Entries:** `JSON Lines (.jsonl)`, `Inverted Index`, `Cursor Pagination`.
- **Project Schema & State:** `data/openalex_slice.jsonl` populated locally; ready for Module 1–3 ingestion.
- **Technical Decisions:** Use cursor pagination and pre-reconstruct `abstract_text` during fetch.
- **Verification Items:** None.
