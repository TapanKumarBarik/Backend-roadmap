# The Ingestion Pipeline

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Ingestion:**
> **Make the job safe to run twice.** If running it again with the same input changes nothing, running it after a crash is safe, and running it after one document changed re-embeds only what changed, then the index stays correct without anyone watching it. That needs four habits: identify every document and chunk by something stable (a path and a content hash), write by upsert and never by blind append, delete by marking and sweeping rather than by hoping, and make the switch from old chunks to new chunks one step that readers cannot see half of.

---

After this lesson you can describe an ingestion job as a state machine, build one with a state table, content hashes, an atomic version swap and tombstones, predict how many chunks must be embedded again after a given edit and why fixed windows and paragraphs behave very differently, send chunks to a rate-limited embedding service with batching, backoff and a dead-letter list, and show with numbers three silent failures: a vector index that cannot delete, vectors from two embedding models mixed in one index, and a second run that doubles the index. The code uses `sqlite3` from the standard library for the state, so the Run button works for the first four programs. The company and the corpus are the constructed "Brindle Cloud" set of Lesson 01.

## 1. The question this lesson answers

Lesson 01 built an index by running a script. The first run worked. What happens on the second run, after one document was edited, one was deleted and the embedding service failed halfway through? A script that only knows how to start from nothing has no good answer: it either rebuilds everything (slow, expensive, and the index is empty or half-built while it runs) or appends (duplicates, stale chunks, deleted documents that still answer). The question is: **what is the smallest amount of state and the smallest set of rules that make "bring the index in line with the source" a job that can be repeated, interrupted and audited?**

---

## 2. Visual Mental Models: A State Table and a Version Swap

### The job as stages with a ledger

```mermaid
flowchart TD
    S["Source: files, pages, tickets"] -- "list and hash" --> L["Ledger: doc id, content hash, version, deleted"]
    L -- "only new or changed" --> P["Parse and split into chunks"]
    P -- "chunk id = hash of text" --> R["Reuse the vector of a known chunk id"]
    P -- "unknown chunk id" --> E["Embed in batches with retries"]
    R --> W["Write the new version, inactive"]
    E --> W
```

The ledger is what turns a script into a job. Before anything is parsed, the job lists the source, hashes each document and compares with the ledger: an unchanged hash means do nothing at all. For a changed document the job splits it and looks at each chunk's own hash: a chunk whose text is already in the index keeps its vector, and only unknown chunks are sent to the embedding service. That second level matters because the embedding call is the expensive step, and most edits touch one paragraph.

### The version swap

```mermaid
flowchart TD
    A["Version 1 active, readers search it"] --> B["Write version 2 chunks with active = 0"]
    B --> C["One transaction: version 1 off, version 2 on"]
    C --> D["Readers search version 2"]
    C --> E["Version 1 rows kept for rollback, swept later"]
```

Writing the new chunks *beside* the old ones, inactive, and then flipping a flag in one transaction means a reader sees version 1 or version 2 and never a mixture of both, and a job that crashes after step B leaves the index unchanged. Deleting a document is the same move without a new version: mark it deleted and turn its chunks off. A sweep that removes inactive rows for good can run later, once nobody needs to roll back.

---

## 3. Worked Example: What One Edit Costs

> [!NOTE]
> **A constructed scenario, not a real incident.** The corpus size, the churn, the price (0.10 per million tokens embedded, a made-up number) and the rate limit of 600 requests a minute are invented to make the arithmetic visible. Program 4 below prints the table; the chunk-id counts are computed by Program 2 and by Step 1 on a real file.

**Setup.** A knowledge base has 1,000,000 chunks of 300 tokens each, 300 million tokens in all. A nightly job keeps it in line with the source. **Full rebuild**: embed everything every night. 300,000,000 tokens at 0.10 per million is 30.00 per night, 10,950 in a year, and with 64 chunks per request it is 15,625 requests, 26 minutes against a limit of 600 requests a minute. **Incremental, 0.5% of chunks changed**: 5,000 chunks, 0.15 per night, 54.75 in a year, 79 requests, a few seconds. A night with nothing changed costs nothing. The incremental job is about 200 times cheaper over a year in the made-up currency, and it holds the index in a consistent state for the 26 minutes that a rebuild would not.

**The part that is easy to get wrong.** "0.5% of chunks changed" is only true if an edit changes few chunk ids. Program 2 builds a document of 12 paragraphs and applies four edits. A changed word in one paragraph costs one chunk under both schemes. A sentence added at the top, or a paragraph deleted, costs **all 8 chunks** (and 10 of 10 with an overlap) under fixed 50-word windows, because every later window starts at a different word, but **0 or 1 chunk** under paragraph chunks. On a real file (`docs/ARCHITECTURE.md`, 4,433 words, Step 1) the same edit at the top changes all 23 fixed-window ids and 1 of 42 paragraph ids. So the 0.5% churn of the cost model is a property of the *chunker*, not of the edit, and a fixed-window chunker on documents that are edited at the top, as a changelog or a status line often is, can make the incremental job as expensive as the rebuild.

**What goes wrong, and the fix.** A job that identifies chunks by position (document id and chunk number) instead of by content cannot tell an edit from a shift: after a sentence is added at the top, every position holds different text, so the whole document is re-embedded and its old rows have to be found and replaced by position. A job that identifies chunks by the hash of their text re-embeds only the texts it has not seen. The fix has two parts, both in this lesson: key chunks by content hash, and prefer a chunker whose boundaries move with the structure (Track 08, Lesson 07 and Lesson 03 of this track) rather than with a word count.

---

## 4. Runnable Python Example: Ledger, Id Stability, Batching and Cost

All four programs use only the standard library, so the Run button works. The "embedding" in the first is a counter, and the embedding service in the third is a constructed fake that rate-limits; the real embedding model appears in Section 5.

### Program 1: an incremental job with a ledger, a swap and tombstones

```python
# An incremental ingestion job with the standard library: content hashes, a state table, tombstones and an atomic swap.
# embed() only counts calls; swap in a real embedding model in Section 5.
import hashlib, sqlite3

calls = {"embed": 0}
def embed(text):
    calls["embed"] += 1
    return [len(text) % 7, len(text.split())]          # a fake 2-number "vector"

def sha(text): return hashlib.sha256(text.encode("utf8")).hexdigest()[:12]

def chunk(text, size=12):                               # fixed windows of 12 words, no overlap, to keep the demo short
    w = text.split()
    return [" ".join(w[i:i + size]) for i in range(0, len(w), size)]

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE docs   (doc_id TEXT PRIMARY KEY, doc_hash TEXT, version INTEGER, deleted INTEGER DEFAULT 0);
CREATE TABLE chunks (doc_id TEXT, version INTEGER, pos INTEGER, text TEXT, text_hash TEXT, vec TEXT, active INTEGER);
""")

def sync(source):
    """source: {doc_id: text} as it is NOW. Returns what the run did."""
    stats = {"new": 0, "changed": 0, "unchanged": 0, "deleted": 0}
    known = {r[0]: r for r in db.execute("SELECT doc_id, doc_hash, version, deleted FROM docs")}
    for doc_id, text in source.items():
        h = sha(text)
        if doc_id in known and known[doc_id][1] == h and not known[doc_id][3]:
            stats["unchanged"] += 1; continue                       # same bytes: do nothing at all
        version = (known[doc_id][2] + 1) if doc_id in known else 1
        reuse = {r[0]: r[1] for r in db.execute("SELECT text_hash, vec FROM chunks WHERE doc_id=? AND active=1", (doc_id,))}
        rows = []
        for pos, c in enumerate(chunk(text)):
            th = sha(c)
            vec = reuse[th] if th in reuse else str(embed(c))       # embed only chunks whose text is new
            rows.append((doc_id, version, pos, c, th, vec, 0))
        with db:                                                    # ONE transaction: readers see the old or the new chunks, never half
            db.executemany("INSERT INTO chunks VALUES (?,?,?,?,?,?,?)", rows)
            db.execute("UPDATE chunks SET active=0 WHERE doc_id=? AND version<?", (doc_id, version))
            db.execute("UPDATE chunks SET active=1 WHERE doc_id=? AND version=?", (doc_id, version))
            db.execute("INSERT OR REPLACE INTO docs VALUES (?,?,?,0)", (doc_id, h, version))
        stats["changed" if doc_id in known else "new"] += 1
    for doc_id in set(known) - set(source):
        if not known[doc_id][3]:                                    # gone from the source: tombstone it
            with db:
                db.execute("UPDATE chunks SET active=0 WHERE doc_id=?", (doc_id,))
                db.execute("UPDATE docs SET deleted=1 WHERE doc_id=?", (doc_id,))
            stats["deleted"] += 1
    return stats

def live(): return db.execute("SELECT count(*) FROM chunks WHERE active=1").fetchone()[0]

source = {
 "refunds.md": "A customer may ask for a refund within 14 days of the first payment on a plan. Refunds are paid back to the original payment method within 7 business days. Usage charges are not refunded.",
 "retention.md": "Request logs are kept for 90 days. Database backups are kept for 35 days. After an account is closed, customer data is deleted within 30 days.",
 "draft.md": "Status: draft. All plans carry a 0 percent early cancellation fee. Refunds are available within 60 days.",
}
def run(label):
    before = calls["embed"]; s = sync(source)
    print(f"{label:<34} {s}  embed calls: {calls['embed'] - before}  live chunks: {live()}")

run("run 1: first load")
run("run 2: nothing changed")
source["refunds.md"] = source["refunds.md"].replace("within 7 business days", "within 5 business days")
run("run 3: one number edited")
source["refunds.md"] += " Refund requests need the invoice number."
run("run 4: a sentence appended")
del source["draft.md"]
run("run 5: draft.md deleted at source")
run("run 6: nothing changed")
print("\nversions per document:", dict(db.execute("SELECT doc_id, version FROM docs")))
print("inactive chunk rows kept for rollback:", db.execute("SELECT count(*) FROM chunks WHERE active=0").fetchone()[0])
```

**Output:**

```text
run 1: first load                  {'new': 3, 'changed': 0, 'unchanged': 0, 'deleted': 0}  embed calls: 8  live chunks: 8
run 2: nothing changed             {'new': 0, 'changed': 0, 'unchanged': 3, 'deleted': 0}  embed calls: 0  live chunks: 8
run 3: one number edited           {'new': 0, 'changed': 1, 'unchanged': 2, 'deleted': 0}  embed calls: 1  live chunks: 8
run 4: a sentence appended         {'new': 0, 'changed': 1, 'unchanged': 2, 'deleted': 0}  embed calls: 2  live chunks: 9
run 5: draft.md deleted at source  {'new': 0, 'changed': 0, 'unchanged': 2, 'deleted': 1}  embed calls: 0  live chunks: 7
run 6: nothing changed             {'new': 0, 'changed': 0, 'unchanged': 2, 'deleted': 0}  embed calls: 0  live chunks: 7

versions per document: {'retention.md': 1, 'draft.md': 1, 'refunds.md': 3}
inactive chunk rows kept for rollback: 8
```

Follow the embed calls. Run 1 loads three documents and embeds all 8 chunks. Run 2 hashes the same bytes and does nothing: 0 embed calls, which is the property that makes a nightly schedule cheap. Run 3 changes "7" to "5" in one sentence, and only the chunk that contains it is embedded again, 1 call, because the other chunks keep their text hash and so their stored vector. Run 4 appends a sentence, which changes the last chunk and adds one, 2 calls, and the live chunk count rises by one. Run 5 removes `draft.md` from the source: no embedding at all, the document is marked deleted and its chunks are switched off, so the live count falls by the draft's chunks (9 to 7). Run 6 is quiet again. Two details are worth reading in the code. The new chunks are inserted with `active = 0` and the swap is one `with db:` transaction, so a crash between the insert and the swap leaves the old version live. And the old rows are not deleted: the last line shows 8 inactive rows kept for rollback, which a periodic sweep would remove.

### Program 2: which chunk ids survive an edit

```python
# Which chunk ids survive an edit? Fixed windows against paragraphs, on a constructed 12-paragraph document.
import hashlib

def cid(text): return hashlib.sha256(text.encode("utf8")).hexdigest()[:8]
paragraphs = [f"Paragraph {i}: " + " ".join(f"w{i}_{j}" for j in range(30)) for i in range(1, 13)]   # 12 paragraphs of 33 words
doc = "\n\n".join(paragraphs)

def fixed(text, size=50, overlap=0):
    w = text.split(); step = size - overlap
    return [" ".join(w[i:i + size]) for i in range(0, len(w), step)]
def by_paragraph(text): return [p for p in text.split("\n\n") if p.strip()]

def report(label, before, after):
    a = {cid(c) for c in before}; b = [cid(c) for c in after]
    kept = sum(1 for x in b if x in a)
    print(f"  {label:<30} chunks {len(before)} -> {len(after)}; ids kept {kept}, ids to embed again {len(b) - kept}")

edits = {
  "one word changed in paragraph 9":   doc.replace("w9_3 ", "CHANGED ", 1),
  "one paragraph deleted (paragraph 2)": "\n\n".join(p for i, p in enumerate(paragraphs) if i != 1),
  "a sentence added at the top":       "NEW SENTENCE AT THE TOP.\n\n" + doc,
  "a sentence added at the end":       doc + "\n\nNEW SENTENCE AT THE END.",
}
for name, new in edits.items():
    print(name)
    report("fixed windows of 50 words", fixed(doc), fixed(new))
    report("fixed windows, overlap 10", fixed(doc, 50, 10), fixed(new, 50, 10))
    report("one chunk per paragraph", by_paragraph(doc), by_paragraph(new))
```

**Output:**

```text
one word changed in paragraph 9
  fixed windows of 50 words      chunks 8 -> 8; ids kept 7, ids to embed again 1
  fixed windows, overlap 10      chunks 10 -> 10; ids kept 9, ids to embed again 1
  one chunk per paragraph        chunks 12 -> 12; ids kept 11, ids to embed again 1
one paragraph deleted (paragraph 2)
  fixed windows of 50 words      chunks 8 -> 8; ids kept 0, ids to embed again 8
  fixed windows, overlap 10      chunks 10 -> 9; ids kept 0, ids to embed again 9
  one chunk per paragraph        chunks 12 -> 11; ids kept 11, ids to embed again 0
a sentence added at the top
  fixed windows of 50 words      chunks 8 -> 8; ids kept 0, ids to embed again 8
  fixed windows, overlap 10      chunks 10 -> 10; ids kept 0, ids to embed again 10
  one chunk per paragraph        chunks 12 -> 13; ids kept 12, ids to embed again 1
a sentence added at the end
  fixed windows of 50 words      chunks 8 -> 8; ids kept 7, ids to embed again 1
  fixed windows, overlap 10      chunks 10 -> 10; ids kept 9, ids to embed again 1
  one chunk per paragraph        chunks 12 -> 13; ids kept 12, ids to embed again 1
```

The first edit, one changed word, is cheap under every scheme: one id to embed again. After that the schemes separate. Deleting paragraph 2 shifts every later word by 33 positions, so all 8 fixed windows change (and none of the 10 windows with overlap survive), while the 11 remaining paragraphs keep their ids and nothing needs embedding at all. Adding a sentence at the top does the same to the fixed windows and costs the paragraph scheme one new chunk. Adding at the end is cheap for everyone, which is why append-only logs are friendly to any chunker. The lesson is not "always use paragraphs", since paragraphs can be one word or five thousand; it is that **the cost of an incremental update is decided by how stable the chunk boundaries are**, and you should measure that on your own documents' edit patterns.

### Program 3: batches, backoff and a dead-letter list

```python
# Sending chunks to an embedding service that rate-limits, with batches, retries and a dead-letter list.
# The service is a CONSTRUCTED fake: it accepts at most 4 batches in any 10 time units and rejects one poison chunk.
import random

class FakeService:
    def __init__(self): self.calls = []; self.now = 0
    def embed(self, batch):
        self.calls = [t for t in self.calls if self.now - t < 10]
        if len(self.calls) >= 4: raise RuntimeError("429 rate limited")
        if any("POISON" in c for c in batch): raise ValueError("400 bad input")
        self.calls.append(self.now)
        return [[len(c)] for c in batch]

def pack(chunks, max_items=8, max_chars=400):          # batches limited by item count and by total size
    batch, size = [], 0
    for c in chunks:
        if batch and (len(batch) == max_items or size + len(c) > max_chars): yield batch; batch, size = [], 0
        batch.append(c); size += len(c)
    if batch: yield batch

def embed_retry(svc, batch, rng, stats, max_retries=5):
    for attempt in range(max_retries + 1):
        try: return svc.embed(batch)
        except RuntimeError:                             # 429: wait with exponential backoff and full jitter, then retry
            wait = rng.uniform(0, min(8, 2 ** attempt)); stats["retries"] += 1; stats["waits"].append(round(wait, 1)); svc.now += wait
    raise TimeoutError("gave up after retries")         # a real job would put the batch back on a queue

def run(chunks, svc, rng):
    stats = {"done": 0, "dead": [], "retries": 0, "waits": []}
    for batch in pack(chunks):
        try:
            embed_retry(svc, batch, rng, stats); stats["done"] += len(batch)
        except ValueError:                               # 400: retrying the same batch cannot help, so try each chunk alone
            for c in batch:
                try: embed_retry(svc, [c], rng, stats); stats["done"] += 1
                except ValueError: stats["dead"].append(c)   # this chunk goes to the dead-letter list
        svc.now += 1                                     # the loop itself takes one time unit per batch
    return stats

chunks = [f"chunk {i} " + "x" * 60 for i in range(60)]
chunks[17] = "POISON " + chunks[17]
svc = FakeService(); rng = random.Random(0)
st = run(chunks, svc, rng)
print(f"{len(chunks)} chunks in {len(list(pack(chunks)))} batches -> embedded {st['done']}, dead-lettered {len(st['dead'])}, 429 retries {st['retries']}")
print("backoff waits (time units):", st["waits"])
print("dead letter:", [d[:14] + '...' for d in st["dead"]])
```

**Output:**

```text
60 chunks in 12 batches -> embedded 59, dead-lettered 1, 429 retries 14
backoff waits (time units): [0.8, 1.5, 1.7, 2.1, 4.1, 0.4, 1.6, 1.2, 3.8, 4.7, 0.9, 1.0, 1.1, 6.0]
dead letter: ['POISON chunk 1...']
```

The fake service accepts four batches in any ten time units and rejects any input containing "POISON". The job packs 60 chunks into 12 batches (limited by item count and total size), retries a rejected batch after an exponentially growing, randomised wait (the "full jitter" strategy: a random wait between zero and a cap that doubles each attempt), and, when a batch is rejected as invalid, retries each chunk alone so that one bad chunk costs one dead-letter entry and not the whole batch. 59 chunks are embedded, 1 is dead-lettered, and there were 14 rate-limit retries. The waits are drawn from a seeded generator, so the numbers repeat. Two rules from this program matter in practice: a rate-limit error is a reason to wait and try again, and an invalid-input error is not, since retrying the same input will fail the same way; and a job must finish with an account of what did not make it (the dead-letter list) instead of stopping at the first bad chunk or silently skipping it.

### Program 4: the nightly bill

```python
# What a nightly job costs when it rebuilds everything against when it re-embeds only what changed.
# Every number is CONSTRUCTED: the corpus size, the churn, the price (0.10 per million tokens) and the rate limit.
chunks = 1_000_000                # chunks in the index
tokens_per_chunk = 300
price_per_m = 0.10                # made-up, per million tokens embedded
batch = 64                        # chunks per request
requests_per_min = 600            # made-up rate limit of the embedding service

def night(rebuilt_chunks):
    tokens = rebuilt_chunks * tokens_per_chunk
    requests = -(-rebuilt_chunks // batch)                    # ceiling division
    return tokens / 1e6 * price_per_m, requests, requests / requests_per_min
print(f"{'strategy':<34} {'chunks':>9} {'cost':>9} {'requests':>9} {'minutes at the limit':>21}")
for label, churn in (("full rebuild", 1.0), ("incremental, 5% changed", 0.05), ("incremental, 0.5% changed", 0.005), ("incremental, nothing changed", 0.0)):
    n = int(chunks * churn); c, r, m = night(n)
    print(f"{label:<34} {n:>9,} {c:>9.2f} {r:>9,} {m:>21.1f}")
full, inc = night(chunks)[0], night(int(chunks * 0.005))[0]
print(f"\nover a year of nightly runs: full {365 * full:,.0f}, incremental at 0.5% churn {365 * inc:,.2f} (made-up currency)")
```

**Output:**

```text
strategy                              chunks      cost  requests  minutes at the limit
full rebuild                       1,000,000     30.00    15,625                  26.0
incremental, 5% changed               50,000      1.50       782                   1.3
incremental, 0.5% changed              5,000      0.15        79                   0.1
incremental, nothing changed               0      0.00         0                   0.0

over a year of nightly runs: full 10,950, incremental at 0.5% churn 54.75 (made-up currency)
```

The incremental job is 20 times cheaper per night at 5% churn and 200 times cheaper at 0.5%, and its run time at the limit falls from 26 minutes to 1.3 minutes at 5% and to about 8 seconds at 0.5%. Every number is constructed and the ratios are linear in the churn: if your chunk ids are unstable (Program 2), your churn is not the edit rate, it is the share of documents touched.

---

## 5. Practical CLI Workflows: Real Chunks, a Real Embedding Model, a Real Index

These ran on this machine on 2026-12-26 with Python 3.13, `torch` 2.16.0 (CPU build), `sentence-transformers` 6.3.0 and `faiss-cpu` 1.16.1. They use `brindle.py` and `rag.py` from Lesson 01 and need the libraries, so they are plain blocks. Run them from the root of the repository. The machine was shared with other jobs while they ran, so every time is a rough figure; the counts are exact.

### Step 1: how many chunk ids survive an edit to a real file?

The real file is `docs/ARCHITECTURE.md`, read at commit `00ccfb2a` with `git show` so that the numbers do not move when the file does.

```python
import hashlib, re, subprocess
def sha(t): return hashlib.sha256(t.encode()).hexdigest()[:10]
text = subprocess.run(["git", "show", "00ccfb2a:docs/ARCHITECTURE.md"], capture_output=True, text=True, encoding="utf8").stdout
print("docs/ARCHITECTURE.md:", len(text.split()), "words")
def fixed(t, size=200): w = t.split(); return [" ".join(w[i:i + size]) for i in range(0, len(w), size)]
def paragraphs(t): return [p.strip() for p in re.split(r"\n\s*\n", t) if p.strip()]
edits = {"sentence added at the top": "Note: reviewed on 2026-12-26. " + text, "sentence added at the end": text + "\nNote: reviewed on 2026-12-26."}
for edit, new in edits.items():
    for name, fn in (("fixed 200-word windows", fixed), ("paragraphs", paragraphs)):
        before = {sha(c) for c in fn(text)}; after = [sha(c) for c in fn(new)]
        print(f"{edit:<26} {name:<24} {len(after):>2} chunks, {sum(1 for x in after if x not in before):>2} ids to embed again")
```

**Output:**

```text
docs/ARCHITECTURE.md: 4433 words
sentence added at the top  fixed 200-word windows   23 chunks, 23 ids to embed again
sentence added at the top  paragraphs               42 chunks,  1 ids to embed again
sentence added at the end  fixed 200-word windows   23 chunks,  1 ids to embed again
sentence added at the end  paragraphs               43 chunks,  1 ids to embed again
```

Adding one sentence at the top of a 4,433-word file changes all 23 fixed-window ids and one paragraph id out of 42. At the end, both schemes change one. The same is true of any chunker that cuts by a count: the edit location decides the cost. If your sources are edited at the top (status lines, "last reviewed" dates, release notes with the newest entry first), prefer structure-aware chunks, or strip the volatile lines before chunking.

### Step 2: does batching matter for embedding throughput?

The paragraphs of the same file that are 20 words or longer (the program keeps at most 200; this file has 29), embedded with all-MiniLM-L6-v2 at four batch sizes, best of two runs each after a warm-up.

```python
import time
from rag import *
paras = [p for p in paragraphs(text) if len(p.split()) >= 20][:200]
print(len(paras), "paragraphs, mean", round(sum(len(p.split()) for p in paras) / len(paras)), "words")
embed(paras[:8])                                                    # warm-up
for bs in (1, 8, 32, 128):
    best = 1e9
    for _ in range(2):
        t = time.time(); model().encode(paras, batch_size=bs, normalize_embeddings=True); best = min(best, time.time() - t)
    print(f"batch size {bs:>3}: {best:6.2f} s for {len(paras)} paragraphs = {len(paras) / best:6.1f} per second")
```

**Output:**

```text
29 paragraphs, mean 150 words
batch size   1:  47.83 s for 29 paragraphs =    0.6 per second
batch size   8:  10.85 s for 29 paragraphs =    2.7 per second
batch size  32:   4.82 s for 29 paragraphs =    6.0 per second
batch size 128:   5.31 s for 29 paragraphs =    5.5 per second
```

Going from one paragraph per call to 32 per call took the time from 47.83 s to 4.82 s for the same 29 paragraphs, about ten times faster, and going on to 128 did not help (5.31 s, within the noise of a shared machine). Batching amortises the fixed cost of each call into the model, and past a point the work is the model's arithmetic on the tokens, which batching cannot reduce. The absolute figures are poor because other jobs were using the same CPU, so treat them as a shape and not as a benchmark: measure your own machine before you size a job. Two other facts from the model card matter here. The 29 paragraphs average 150 words, and the model truncates its input at 256 word pieces, so the longest of them lose their tails when embedded; the ingestion job is where you should find that out, not the first user question. And the batch size that is best for speed is not a limit you can raise forever: a hosted service imposes its own cap on items and tokens per request, which is what Program 3 packed against.

### Step 3: the job with a real model

Program 1 again, with `all-MiniLM-L6-v2` doing the embedding, vectors stored as bytes in the same SQLite file, and a search that reads only the active rows. The runs mirror Program 1: first load, nothing changed, one number edited, the archived document removed at the source.

```python
import sqlite3, time
db = sqlite3.connect(":memory:")
db.executescript("""CREATE TABLE docs (doc_id TEXT PRIMARY KEY, doc_hash TEXT, version INTEGER, deleted INTEGER DEFAULT 0);
CREATE TABLE chunks (doc_id TEXT, version INTEGER, pos INTEGER, text TEXT, text_hash TEXT, vec BLOB, active INTEGER);""")
calls = {"chunks": 0}
def sync(source):
    known = {r[0]: r for r in db.execute("SELECT doc_id, doc_hash, version, deleted FROM docs")}
    stats = {"new": 0, "changed": 0, "unchanged": 0, "deleted": 0}
    for doc_id, text in source.items():
        h = sha(text)
        if doc_id in known and known[doc_id][1] == h and not known[doc_id][3]: stats["unchanged"] += 1; continue
        version = known[doc_id][2] + 1 if doc_id in known else 1
        old = {r[0]: r[1] for r in db.execute("SELECT text_hash, vec FROM chunks WHERE doc_id=? AND active=1", (doc_id,))}
        pieces = split(text); hashes = [sha(c) for c in pieces]
        todo = [c for c, th in zip(pieces, hashes) if th not in old]
        vecs = dict(zip([sha(c) for c in todo], embed(todo))) if todo else {}; calls["chunks"] += len(todo)
        rows = [(doc_id, version, i, c, th, old[th] if th in old else vecs[th].astype("float32").tobytes(), 0) for i, (c, th) in enumerate(zip(pieces, hashes))]
        with db:
            db.executemany("INSERT INTO chunks VALUES (?,?,?,?,?,?,?)", rows)
            db.execute("UPDATE chunks SET active=0 WHERE doc_id=? AND version<?", (doc_id, version))
            db.execute("UPDATE chunks SET active=1 WHERE doc_id=? AND version=?", (doc_id, version))
            db.execute("INSERT OR REPLACE INTO docs VALUES (?,?,?,0)", (doc_id, h, version))
        stats["changed" if doc_id in known else "new"] += 1
    for doc_id in set(known) - set(source):
        if not known[doc_id][3]:
            with db: db.execute("UPDATE chunks SET active=0 WHERE doc_id=?", (doc_id,)); db.execute("UPDATE docs SET deleted=1 WHERE doc_id=?", (doc_id,))
            stats["deleted"] += 1
    return stats
def search(q, k=1):
    rows = db.execute("SELECT doc_id, text, vec FROM chunks WHERE active=1").fetchall()
    M = np.vstack([np.frombuffer(r[2], dtype="float32") for r in rows])
    return [(rows[i][0], round(s, 3), rows[i][1][:70]) for i, s in topk(embed([q])[0], M, k)]
source = dict(DOCS)
for label in ("run 1: first load", "run 2: nothing changed"):
    t = time.time(); before = calls["chunks"]; st = sync(source)
    print(f"{label:<28} {st}  chunks embedded: {calls['chunks'] - before:>2}  {time.time() - t:5.2f} s")
q = "How many business days until a refund is paid?"
print("   before the edit:", search(q))
source["refunds.md"] = source["refunds.md"].replace("within 7 business days", "within 5 business days")
t = time.time(); before = calls["chunks"]; st = sync(source)
print(f"{'run 3: one number edited':<28} {st}  chunks embedded: {calls['chunks'] - before:>2}  {time.time() - t:5.2f} s")
print("   after the edit :", [(d, s, x.replace(chr(10), ' ')) for d, s, x in search(q)])
q2 = "How long do I have to ask for a refund?"; print("   refund window, archive present:", search(q2)[0][0])
del source["refunds_archive.md"]; before = calls["chunks"]; st = sync(source)
print(f"{'run 4: archive removed':<28} {st}  chunks embedded: {calls['chunks'] - before:>2}")
print("   refund window, archive gone   :", search(q2)[0][0])
```

**Output:**

```text
run 1: first load            {'new': 14, 'changed': 0, 'unchanged': 0, 'deleted': 0}  chunks embedded: 25  14.19 s
run 2: nothing changed       {'new': 0, 'changed': 0, 'unchanged': 14, 'deleted': 0}  chunks embedded:  0   0.00 s
   before the edit: [('refunds_archive.md', 0.711, '# Refund policy (archived, replaced on 2026-03-01) Status: archived. A')]
run 3: one number edited     {'new': 0, 'changed': 1, 'unchanged': 13, 'deleted': 0}  chunks embedded:  2   1.16 s
   after the edit : [('refunds_archive.md', 0.711, '# Refund policy (archived, replaced on 2026-03-01) Status: archived. A')]
   refund window, archive present: refunds_archive.md
run 4: archive removed       {'new': 0, 'changed': 0, 'unchanged': 13, 'deleted': 1}  chunks embedded:  0
   refund window, archive gone   : refunds.md
```

Run 1 embedded 25 chunks for 14 documents; its 14.19 s includes loading the model, which is why the later runs are not comparable to it. Run 2 found 14 unchanged documents and embedded nothing, in 0.00 s. Run 3 changed one number in one document: one document was reported changed, 13 unchanged, and 2 chunks were embedded, not 25. Run 4 removed the archived document at the source, the ledger marked it deleted, and no embedding was needed at all.

Read the search lines, because they show a limit of ingestion. Before and after the edit, the best match for "How many business days until a refund is paid?" is the archived policy, with the same score of 0.711, and so is the best match for the refund-window question (`refunds_archive.md`). The edit to `refunds.md` was ingested correctly (two new vectors, the old ones inactive), but the stale document still outscores the current one for this wording, so the user still gets the old policy. Only run 4, which removed the archive at the source, makes `refunds.md` the best match. The pipeline did its job each time and the answer was still wrong until the deletion arrived: freshness is a property of the corpus as well as of the job, and an archived page that stays in the index is a wrong answer waiting for the right wording.

### Step 4: can the vector index delete?

An index file stores vectors in a structure built for search, and not every structure can remove a vector. The program builds three indexes of 100 random unit vectors of 384 dimensions with FAISS and asks each to remove two ids, then shows the usual workaround: over-fetch and drop the tombstoned ids.

```python
import faiss, numpy as np
d = 384; x = np.random.RandomState(0).randn(100, d).astype("float32"); faiss.normalize_L2(x)
print("faiss", faiss.__version__)
for name in ("IndexFlatIP", "IndexHNSWFlat(32)", "IndexIVFFlat(4 lists)"):
    if name == "IndexFlatIP": idx = faiss.IndexFlatIP(d)
    elif name.startswith("IndexHNSW"): idx = faiss.IndexHNSWFlat(d, 32, faiss.METRIC_INNER_PRODUCT)
    else: idx = faiss.IndexIVFFlat(faiss.IndexFlatIP(d), d, 4, faiss.METRIC_INNER_PRODUCT); idx.train(x)
    idx.add(x)
    try: print(f"{name:<22} remove_ids -> removed {idx.remove_ids(np.array([3, 4], dtype='int64'))}, ntotal now {idx.ntotal}")
    except Exception as e: print(f"{name:<22} remove_ids raised {type(e).__name__}: {str(e).splitlines()[0][:70]}")
hnsw = faiss.IndexHNSWFlat(d, 32, faiss.METRIC_INNER_PRODUCT); hnsw.add(x)
tombstones = {3, 4}; q = x[3:4]                                     # a query identical to the deleted vector 3
scores, ids = hnsw.search(q, 5)
print("HNSW top 5 as stored        :", ids[0].tolist())
scores, ids = hnsw.search(q, 5 + len(tombstones))
print("HNSW top 5 after tombstoning:", [i for i in ids[0].tolist() if i not in tombstones][:5], "(searched for 7, dropped the tombstoned ids)")
```

**Output:**

```text
faiss 1.16.1
IndexFlatIP            remove_ids -> removed 2, ntotal now 98
IndexHNSWFlat(32)      remove_ids raised RuntimeError: Error in unsigned __int64 __cdecl faiss::Index::remove_ids(const struc
IndexIVFFlat(4 lists)  remove_ids -> removed 2, ntotal now 98
HNSW top 5 as stored        : [3, 39, 91, 86, 79]
HNSW top 5 after tombstoning: [39, 91, 86, 79, 82] (searched for 7, dropped the tombstoned ids)
```

In FAISS 1.16.1 the flat index and the IVF index removed the two ids and reported 98 vectors; the HNSW index raised a `RuntimeError` from its `remove_ids` method. (The message is cut at 70 characters in the output; it names the method and is not repeated here.) This is a property of this version of this library, tested on 100 random vectors, so check the version you use. The workaround works: when the query is identical to the deleted vector 3, the stored index returns id 3 first; asking for 7 results and dropping the two tombstoned ids still leaves five live results: ids 39, 91, 86 and 79, which were already in the stored top five behind id 3, plus id 82, which entered only because we over-fetched. If you fetch exactly k and filter afterwards, you return fewer than k results, or none, as tombstones accumulate.

### Step 5: two models, same dimension, one index

The index holds vectors from `all-MiniLM-L6-v2`. The questions are embedded with another model of the same dimension, which is what happens when a team upgrades the query side and forgets the index. Three other 384-dimension models stand in; the metric is how often the gold document is at rank 1 for the 16 questions (15 with the right model).

```python
from sentence_transformers import SentenceTransformer
chunks = load_chunks(); texts = [c for _, _, c in chunks]; qs = [q for q, _, _ in QA]
E_ref = embed(texts)
def gold_at_1(Q, E): return sum(chunks[topk(qv, E, 1)[0][0]][0] == g for (q, g, a), qv in zip(QA, Q))
print(f"{'query model':<46} {'dim':>4} {'own index':>9} {'vs MiniLM index':>15} {'mean cosine, same text':>22}")
print(f"{'sentence-transformers/all-MiniLM-L6-v2':<46} {384:>4} {gold_at_1(embed(qs), E_ref):>7}/16 {'-':>15} {'-':>22}")
for name in ("mixedbread-ai/mxbai-embed-xsmall-v1", "BAAI/bge-small-en-v1.5", "sentence-transformers/paraphrase-MiniLM-L3-v2"):
    m = SentenceTransformer(name); E = m.encode(texts, normalize_embeddings=True); Q = m.encode(qs, normalize_embeddings=True)
    print(f"{name:<46} {E.shape[1]:>4} {gold_at_1(Q, E):>7}/16 {gold_at_1(Q, E_ref):>13}/16 {float(np.mean((E * E_ref).sum(1))):>22.3f}")
```

**Output:**

```text
query model                                     dim own index vs MiniLM index mean cosine, same text
sentence-transformers/all-MiniLM-L6-v2          384      15/16               -                      -
mixedbread-ai/mxbai-embed-xsmall-v1             384      15/16            15/16                  0.994
BAAI/bge-small-en-v1.5                          384      15/16             7/16                  0.265
sentence-transformers/paraphrase-MiniLM-L3-v2   384      14/16             9/16                  0.266
```

The model that wrote the index finds the gold document for 15 of 16 questions. `bge-small-en-v1.5` also scores 15 of 16 against its own index, but against the MiniLM index it finds 7 of 16, and the same text embedded by the two models has a mean cosine of only 0.265: the two spaces are unrelated, and a cosine across them is a number like any other. `paraphrase-MiniLM-L3-v2` goes from 14 of 16 on its own index to 9 of 16 against the MiniLM index (mean cosine 0.266). All of this at 384 dimensions, so a dimension check passes. Nothing raises, and the retrieval degrades by an amount you cannot predict.

The third row is the exception that proves why you should not rely on luck: `mxbai-embed-xsmall-v1` scores 15 of 16 against the MiniLM index, with a mean cosine of 0.994 on the same text. The cause is in its model card, read from the local copy of the card on this machine: it says the model is built upon `all-MiniLM-L6-v2` and trained further, so its space stayed close to the original. That is a lucky relationship between two particular models, and you cannot assume it for another pair. The test is cheap: embed a few hundred of your own chunks with both models and compute the mean cosine of the same text. A value near 1 means aligned, a value near 0.27 as above means not.

### Step 6: a guard that would have caught it

Store the model name, its dimension and a version with the index, and compare them with the query-time model before searching. A dimension check alone passes in Step 5.

```python
meta = {"model": "sentence-transformers/all-MiniLM-L6-v2", "dim": 384, "normalize": True, "chunker": "words-40-8"}
def check_query_model(name, dim):
    problems = [f"{k}: index has {meta[k]!r}, query side has {v!r}" for k, v in (("model", name), ("dim", dim)) if meta[k] != v]
    if problems: raise RuntimeError("index and query side disagree: " + "; ".join(problems))
    return "ok"
print(check_query_model("sentence-transformers/all-MiniLM-L6-v2", 384))
for name in ("BAAI/bge-small-en-v1.5",):
    try: check_query_model(name, 384)
    except RuntimeError as e: print("blocked:", e)
```

**Output:**

```text
ok
blocked: index and query side disagree: model: index has 'sentence-transformers/all-MiniLM-L6-v2', query side has 'BAAI/bge-small-en-v1.5'
```

The guard costs three lines and a metadata record, and it turns a silent quality drop into an error at startup. The same record is what tells a re-embedding job which chunks are out of date when the model changes: every row whose `model` differs from the current one needs a new vector.

---

## 6. Going Deeper: How Libraries Do It, and What They Warn About

**The LangChain indexing API.** LangChain's `index()` function is an implementation of the same idea, and its reference page states the design. A **record manager** tracks which documents were added, updated, deleted or skipped. Documents are identified by a hash that covers the content *and* the metadata, so a change of metadata alone is an update, and the hash function is configurable (`sha1` by default, with the page noting that SHA-1 is "not collision-resistant" and that a stronger encoder or a custom one is advisable for new applications; changing the encoder later requires changing the index to avoid duplicates). The `cleanup` argument has four modes: `None` deletes nothing; `incremental` deletes old versions of documents whose source id was seen in this run, during indexing, which "reduces the chance that users see duplicate content"; `full` deletes everything the loader did not return, after all documents are indexed, so "users may see duplicated content during indexing"; and `scoped_full` (added in langchain-core 0.3.25) is `full` restricted to the source ids seen in the run. The page warns that `full` requires the loader to return the *entire* dataset, because otherwise cleanup will delete documents it should not, and offers `force_update=True` for re-indexing documents already in the record manager, for example after the embeddings change. Compare with Program 1: the ledger is the record manager, the swap is `incremental` cleanup, the tombstone sweep is `full`, and the warning about partial loaders is the reason Program 1 treats "absent from the source" as deleted only when the source listing is complete.

**Why delete is the hard operation.** Step 4 found that FAISS's flat and IVF indexes accept `remove_ids` and its HNSW index raises, in version 1.16.1. That is the common situation: graph indexes make insertion cheap and deletion awkward, so many systems mark a vector as deleted and drop it at query time, rebuilding the index periodically. Two consequences are worth designing for. The query must fetch more than k to leave room for the dropped ones, and the number of tombstones should be monitored, because a graph full of dead nodes searches more slowly and returns fewer live results. Track 08 (Lessons 13 and 14) covers the indexes; this lesson's rule is simply that a delete in the source must reach the vector index before the next question, and that you test it by asking for the deleted text.

**Idempotence as a test.** A good ingestion test needs no model at all: run the job twice on the same input and assert that the second run reports zero changes and zero embeddings; edit one paragraph and assert that the number of embeddings equals the number of chunk ids that changed; delete a document and assert that a search for its text returns nothing. Program 1 is written so that those three assertions are one line each.

**Where to put the state.** The ledger can live in the same database as the vectors (Postgres with pgvector, a SQLite file as here) which gives you one transaction across both, or beside a separate vector service, which makes the swap a two-system operation that you have to order carefully: write the new vectors, then flip the pointer, then delete the old ones, so that a crash at any point leaves a state that a re-run repairs. The lesson's rules ("hash, upsert, mark, swap") do not change with the choice; only where the transaction boundary is.

**Cost shape.** The made-up price of Program 4 can be replaced by a real one for a hosted embedding service, but read the provider's current page on the day, and remember the two non-price limits that shaped Program 3: requests per minute and tokens per request. Open-source models on your own hardware replace the price by time, and Step 2 measures that on this machine.

---

## 7. Hands-On Lab: Make It Safe to Run Twice

**Goal.** By the end you will have run the ledger through every kind of change, found where fixed windows hurt, and sized a nightly job for your own corpus.

**Setup.** Steps 1 and 2 use the standard library (Run button, Programs 1 and 2). Steps 3 and 4 use the code of Section 5.

### Step 1: add the edit that hurts

In Program 1, add a seventh run: insert a new first sentence into `retention.md` ("Retention rules were reviewed on 2026-12-26."). Predict how many embed calls it costs before running it. The chunker is `chunk(text, size=12)`.

### Change one thing and predict

Print `[len(c.split()) for c in chunk(source["retention.md"])]` first to see how the file splits. After the new sentence is added at the top, **predict** how many chunks the job embeds again.

<details>
<summary>Answer</summary>

The original text is 26 words, so it splits into three chunks of 12, 12 and 2 words. The new sentence is 6 words, so the new text has 32 words and splits into chunks of 12, 12 and 8: every window starts at a different word than before, so none of the three old text hashes appears among the new ones (I checked: 0 of 3 survive) and all **3** chunks are embedded again. The job reports one changed document, three embed calls and a live chunk count that is unchanged. Had the chunker been paragraph-based, the new sentence would have been a new paragraph and only that one would have been embedded. That is Program 2's lesson reproduced inside the ledger.
</details>

### Step 2: break the swap on purpose

In Program 1, raise an exception inside the `with db:` block after the first of the two UPDATE statements (for example `raise RuntimeError("crash")`). Run the job, catch the error, then print `live()` and the active rows of the document. What does a reader see?

### Step 3: size your own job

Edit Program 4 for your corpus: the number of chunks, the tokens per chunk, a price you read today from a provider's page or your own measured throughput from Step 2 of Section 5, and a realistic daily churn. Write down the nightly cost and the minutes at the limit for the full and the incremental strategies.

### Step 4: audit your model guard

Run Step 6 with a query model whose name differs and whose dimension is 768. Which of the two checks catches it? Then make a second guard that compares a canary: embed a fixed sentence with the current model at index time, store the vector, and compare it with a fresh embedding of the same sentence at query time. What cosine would you accept?

### Stretch

Add a `deleted_at` column and a sweep that removes inactive rows older than seven days. Add a test that a document restored at the source within the seven days is revived without any embedding. No solution is given.

### What you should have noticed

The expensive step runs only for texts the job has not seen, and the cost of an edit is decided by how stable the chunk boundaries are. The swap makes a half-finished run invisible. A second run with no changes is the first test of any ingestion job, and its result must be zero, not "about zero".

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Answers quote a document that was deleted last week.</b></summary>

**Situation.** A policy page was removed at the source, but the assistant still quotes it.

**Question.** What do you check first, and what do you change?

**Answer.** Search the index directly for a distinctive sentence of the deleted page and look at the row's version, `active` flag and the ledger's `deleted` flag. If the row is active, the job treats a missing source as "nothing to do" (the append-only habit), so add the tombstone step of Program 1 and run it. If the row is inactive but still returned, the vector index kept the vector (Step 4: HNSW cannot remove) and the query must filter tombstoned ids or the index must be rebuilt. Then add "delete a document, ask for its text, expect no hits" to the job's tests.
</details>

<details>
<summary><b>Checkpoint 2: The nightly job takes six hours and the bill is the same as a full rebuild.</b></summary>

**Situation.** The job is "incremental", but each night re-embeds nearly everything.

**Question.** Where do you look?

**Answer.** Count, per night, the documents whose hash changed and the chunk ids that were new. If few documents changed but many ids did, the chunker is unstable under the edits (Program 2: a sentence at the top shifts every fixed window), so look at what changes in those documents (a date, a counter, a "last updated" line) and either strip it before chunking or chunk by structure. If many documents changed, check whether something rewrites the files without changing their meaning (line endings, a generated timestamp) and hash a normalised form of the text.
</details>

<details>
<summary><b>Checkpoint 3: Search quality fell after a model upgrade, with no errors.</b></summary>

**Situation.** The team switched the query-side embedding model to a newer one of the same dimension. Nothing failed, and relevance dropped.

**Question.** What happened and what prevents it?

**Answer.** The index holds vectors from the old model and the queries come from the new one. The two spaces are not comparable, and a cosine between them is still a number between -1 and 1, so nothing raises (Step 5: 7 of 16 gold documents at rank 1 against 15 with matching models, for one pair; one pair that happened to be near-identical, because one model was built on the other, lost nothing, which is not a reason to rely on it). The fix is to re-embed the whole index with the new model, in a new version and swapped in as one step, and to store the model name and dimension in the index metadata so the guard of Step 6 blocks the mismatch at startup.
</details>

---

## Key takeaways

- **What makes ingestion safe to repeat?** A ledger of document ids and content hashes, chunk ids derived from the chunk's text, writes by upsert, deletion by marking, and a version swap in one transaction; Program 1's second run did 0 embed calls.
- **What does an edit cost?** The number of chunk ids that change, which depends on the chunker: a sentence added to a 12-paragraph document changed all 8 fixed windows and 1 of 13 paragraphs, and on a real 4,433-word file all 23 windows against 1 of 42 paragraphs.
- **Why identify chunks by hash and not by position?** Position cannot tell an edit from a shift: after an insertion every position holds new text, while a hash re-embeds only texts not seen before.
- **How do you call a rate-limited embedding service?** Pack batches by item count and size, retry rate-limit errors with exponential backoff and jitter, never retry an invalid input, and finish with a dead-letter list: 59 of 60 chunks were embedded and 1 dead-lettered, after 14 retries.
- **Can every vector index delete?** No: FAISS 1.16.1 removed ids from the flat and IVF indexes and raised on HNSW, so deletes need tombstones filtered at query time and a periodic rebuild.
- **What if the query model differs from the index model?** Nothing fails: with the same 384 dimensions, queries from `bge-small-en-v1.5` against a MiniLM index found the gold document for 7 of 16 questions against 15 with matching models, so store the model name and dimension with the index and check them at startup.
- **How large is the saving?** On the constructed 1,000,000-chunk corpus, 30.00 a night for a full rebuild against 0.15 for 0.5% churn, 26 minutes against a few seconds; the ratio is the churn, not the corpus size.
- **What is the first test of an ingestion job?** Run it twice on the same input and require zero changes and zero embeddings the second time.

## Glossary: terms in one line

- **ingestion pipeline**: the job that turns a changing source into a current, searchable index.
- **ledger (state table)**: a record of what has been ingested, with ids, hashes and versions.
- **content hash**: a fixed-length digest of the text, equal exactly when the text is equal.
- **idempotent**: giving the same state however many times it is run on the same input.
- **upsert**: insert a record, or replace the one with the same key.
- **tombstone**: a mark that a record is deleted, applied before its space is reclaimed.
- **atomic swap**: switching readers from the old version to the new in one indivisible step.
- **exponential backoff with jitter**: waiting longer after each failure, by a random amount, so that clients do not retry in step.
- **dead-letter list**: the record of inputs that could not be processed, kept for inspection.
- **canary vector**: a stored embedding of a fixed sentence, used to detect that the embedding model changed.

---

## Further Reading & Sources

The LangChain reference page and the MiniLM model card were opened for this lesson (2026-12-26). The model card of `mixedbread-ai/mxbai-embed-xsmall-v1` was read from the copy downloaded to this machine (it states that the model is built upon all-MiniLM-L6-v2). The FAISS `remove_ids` behaviour and the other two embedding models of Step 5 (`BAAI/bge-small-en-v1.5`, `sentence-transformers/paraphrase-MiniLM-L3-v2`) are reported only as observed by running them; their model cards were not read for this lesson.

- [LangChain reference: `index()` in `langchain_core.indexing.api`](https://reference.langchain.com/python/langchain-core/indexing/api/index) - the record manager, the four cleanup modes, the hash covering content and metadata, and the cautions quoted in Section 6.
- [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the embedding model of Steps 2, 3 and 5.
- [mixedbread-ai/mxbai-embed-xsmall-v1](https://huggingface.co/mixedbread-ai/mxbai-embed-xsmall-v1) - the card that says the model is built upon all-MiniLM-L6-v2 (Step 5).
- Related lessons: [Track 08, Lesson 08: Chunk overlap and metadata](../../08-embeddings-and-vector-databases/08-chunk-overlap-and-metadata/README.md), [Track 08, Lesson 13: Exact vs. approximate search](../../08-embeddings-and-vector-databases/13-exact-vs-approximate-search/README.md) and [Track 08, Lesson 14: HNSW explained](../../08-embeddings-and-vector-databases/14-hnsw-explained/README.md).

---

## Next

Continue to **[03-document-loaders-and-parsing](../03-document-loaders-and-parsing/README.md)** to see what goes wrong before the text reaches the chunker: HTML boilerplate, encodings and Word files.
