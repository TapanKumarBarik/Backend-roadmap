# 0.6 · Fetching and Inspecting the Guided Project Dataset (OpenAlex Slice)

<!-- hero: hld -->
**Track 00: Environment Setup · Lesson 6 of 7** · Prerequisites: [Lesson 0.5: Configuring Python & Dependencies](../05-configure-python-and-dependencies/README.md)

> [!sixty]
> 1. **Use a deterministic local slice, not a 300 GB dump.** Fetching 200–5,000 OpenAlex works (`CC0 1.0`) into `data/openalex_slice.jsonl` keeps every future lesson fast, offline-capable, and reproducible.
> 2. **Stream with JSON Lines (`.jsonl`).** Storing one JSON object per line avoids loading a giant array into RAM during ETL.
> 3. **Use cursor pagination (`cursor=*` -> `meta.next_cursor`).** Standard `page=` pagination fails past 10,000 results in OpenAlex.
> 4. **Reconstruct `abstract_inverted_index` at fetch time.** OpenAlex stores `{"word": [pos1, pos2]}` rather than plain prose; sorting by position produces clean `abstract_text` for NLP and GraphRAG.
> 5. **Map Tracks B/C/D with the Domain Adapter.** Whether you use OpenAlex, MusicBrainz, Open Food Facts, or a custom CSV, normalize to `{id, title, agents, topics, abstract}`.

Tutorials that hard-code 5 toy nodes give you a false sense of confidence—real Knowledge Graphs have missing fields, authors with multiple affiliations, and text stored in quirks like inverted indexes. At the same time, downloading a 300 GB bulk snapshot isn't practical on a laptop.

In this lesson, you will fetch a deterministic, reproducible **slice of scholarly works** from the **OpenAlex REST API** (`CC0 1.0` Public Domain), reconstruct their plain-text abstracts, and save them locally to `data/openalex_slice.jsonl` so every future lesson runs offline in seconds. *(Track B/C/D learners: the Domain Adapter notes below show how to slice MusicBrainz, Open Food Facts, or your own CSV/JSON equivalently.)*

---

## Roadmap

After this lesson, you will be able to:
- Fetch a deterministic slice from the OpenAlex REST API into local `.jsonl` using cursor pagination.
- Reconstruct plain-text abstracts from OpenAlex's `abstract_inverted_index`.
- Verify `CC0 1.0` license metadata, 4-level topic hierarchies, and Domain Adapter readiness.

> [!key]
> Save a deterministic **`.jsonl` slice** with cursor pagination and reconstructed `abstract_text` so every downstream Cypher, RDF, SHACL, and GraphRAG lesson runs fast and offline.

---

## Core Concepts

### 1. JSON Lines (`.jsonl`) Format
- **Plain-English Explanation:** Unlike a giant single `[...]` JSON array that must be loaded entirely into RAM, **JSON Lines (`.jsonl`)** stores **one independent JSON object per line**, making streaming ETL fast and memory-safe.

### 2. OpenAlex Inverted-Index Abstracts
- **Real-World Quirk:** To respect publisher text rules while remaining indexable, OpenAlex stores `abstract_inverted_index` as `{"word": [pos1, pos2, ...]}` instead of a single string. Reconstructing the abstract takes a simple 6-line Python sort by position!

> [!model]
> **Why `.jsonl` + Local Slice:** A local `.jsonl` file decouples upstream API rate limits and network flakiness from your graph modeling, Cypher/SPARQL queries, and SHACL tests—making every experiment deterministic.

> [!pitfall]
> **Page-Offset Limits & Missing Abstracts:** Using `page=1, 2, ...` breaks past 10,000 results in OpenAlex; always use `cursor=*` and `meta.next_cursor`. Also never skip reconstructing `abstract_inverted_index`, or Module 10 GraphRAG will have no text to embed.

```mermaid
flowchart TD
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

## Interview questions

> [!interview]
> **Why do data engineering pipelines prefer JSON Lines (`.jsonl`) over a single `.json` array?**  
> A single JSON array requires parsing the entire file into memory at once, whereas `.jsonl` puts one independent JSON object per line so Python can stream and process gigabytes line-by-line with constant memory.

> [!interview]
> **Why does the OpenAlex fetcher use cursor pagination (`cursor=*`) instead of `page=` offsets?**  
> Deep offset pagination (`page=101...`) is slow and capped at 10,000 results in OpenAlex. Cursor pagination (`meta.next_cursor`) is stateless, fast, and scales to arbitrarily large slices without missing or duplicating records.

> [!interview]
> **How do you reconstruct readable prose from OpenAlex's `abstract_inverted_index`?**  
> Invert the `{token: [positions]}` dictionary into `{pos: token}`, sort by integer position `pos`, and join the tokens with spaces into `abstract_text`.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Guided Project Dataset Quiz](/practice/quizzes/kg-load-guided-project-dataset/).

<details>
<summary><strong>1. What license applies to OpenAlex metadata?</strong></summary>

**CC0 1.0 Universal (Public Domain)** — zero attribution or share-alike friction.
</details>

<details>
<summary><strong>2. Why use <code>.jsonl</code> instead of one giant <code>.json</code> array?</strong></summary>

It enables **line-by-line streaming** without loading the entire file into memory.
</details>

<details>
<summary><strong>3. How does OpenAlex store abstracts in its API responses?</strong></summary>

As an `abstract_inverted_index` mapping word tokens to lists of integer positions.
</details>

<details>
<summary><strong>4. Which pagination parameter does OpenAlex recommend for deep paging?</strong></summary>

`cursor` (starting with `cursor=*` and advancing via `meta.next_cursor`).
</details>

<details>
<summary><strong>5. Why save the slice locally to <code>data/openalex_slice.jsonl</code>?</strong></summary>

It makes all later ETL, Cypher, RDF, and GraphRAG lessons deterministic and runnable offline.
</details>

---

> [!cheatsheet] Guided Project Dataset (OpenAlex) — Master Cheat Sheet
> ### 1. OpenAlex Fetch Pattern
> - **Endpoint:** `https://api.openalex.org/works` (`CC0 1.0`)
> - **Pagination:** Start `cursor="*"`, advance with `data["meta"]["next_cursor"]`
> - **Abstract:** Invert `{word: [pos...]}` → sort by `pos` → `" ".join(...)`
>
> ### 2. 4-Level Topic Hierarchy
> - `Domain -> Field -> Subfield -> Topic` (available under `work["primary_topic"]` and `work["topics"]`)
>
> ### 3. Dataset Checklist
> - [ ] `python src/fetch_openalex.py` saves `data/openalex_slice.jsonl`
> - [ ] Each line parses cleanly with `json.loads` and includes `abstract_text`
> - [ ] `data/*.jsonl` is gitignored so large slices aren't committed to Git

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
