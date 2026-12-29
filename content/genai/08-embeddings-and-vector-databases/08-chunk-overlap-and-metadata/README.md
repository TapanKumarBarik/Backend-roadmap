# Chunk Overlap and Metadata: Boundary Preservation and Provenance

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Overlap and Metadata:**
> **Overlap buys a guarantee, the metadata buys everything else you will need later.** If every chunk repeats the last O tokens of its neighbour, any answer of at most O + 1 tokens is guaranteed to sit whole inside some chunk, and the price is a bigger index by the factor W / (W - O). But the guarantee is about the index, not about the answer you get back: retrieval hands over only k chunks, and neighbours that overlap compete for those slots. And a chunk with no record of where it came from cannot be cited, filtered, deduplicated or refreshed without re-embedding the world.

---

After this lesson you can state and test the rule that an overlap of O tokens protects every answer of up to O + 1 tokens, compute what an overlap costs in vectors and embedded tokens, measure how much of that guarantee a real top-k retrieval delivers, design a chunk record (stable id, document, heading path, character offsets, content hash, tenant) and use it for three jobs (a citation that can be checked against the file, a re-index that re-embeds only what changed, and a filter that keeps one customer's text away from another's), and say what the order of filtering does to the number of results.

## 1. The question this lesson answers

Lessons 06 and 07 cut documents into chunks and measured how many answers survive the cuts. Two questions are left. First: if a fixed window cuts an answer in two, can we simply repeat some text across the cut, how much, and what does that really buy when only the top few chunks are retrieved? Second: besides its text and its vector, what must a chunk carry so that the system can show where an answer came from, replace a changed passage without redoing everything, and stop one tenant's text from being returned to another?

---

## 2. Visual Mental Models: Stride, Overlap and the Record

### Overlap is a stride smaller than the window

```mermaid
flowchart TD
    D["Document of N tokens"] -- "window W, overlap O, stride W minus O" --> C1["Chunk 1: tokens 0 to W"]
    C1 --> C2["Chunk 2: starts at W minus O, repeats the last O tokens of chunk 1"]
    C2 --> C3["Chunk 3: starts at 2 times (W minus O)"]
    C3 -- "an answer of L tokens is whole in some chunk if L is at most O plus 1" --> G["Guarantee"]
```

The proof is one line. The windows start every D = W - O tokens. An answer that starts at position x has its start at most D - 1 tokens after the start of the last window that begins at or before x. It still fits in that window if (D - 1) + L is at most W, that is L is at most W - D + 1 = O + 1. The program in Section 4 checks this by brute force, and it also finds that the first answer length that can be cut is exactly O + 2.

### The chunk record and its three jobs

```mermaid
flowchart TD
    R["Chunk record: id, doc, heading path, start, end, content hash, tenant"] --> J1["Cite: file, lines and commit"]
    R --> J2["Refresh: compare content hash, embed only what changed"]
    R --> J3["Filter: tenant and access tag before the nearest-neighbour search"]
```

The vector is 1,536 bytes for a 384-dimension float32 model, and a record like the one below prints at about 155 characters. Metadata is cheap next to the vector, and it is what makes the vector usable.

| Field | Example | Used for | Rule |
|---|---|---|---|
| `chunk_id` | hash of the document id and the content hash | upsert, delete | derived from content, so an unchanged chunk keeps its id |
| `doc_id` | `docs/LOCAL-SETUP.md@81f0cb9d` | delete or refresh a whole document | include the version, or the commit |
| `heading` | `Running the app locally > Why the port matters` | display, prefix for the embedding | from the section splitter of lesson 07 |
| `start_char`, `end_char` | `2532`, `2562` | citation, highlighting | offsets in the source, not in the chunk |
| `content_hash` | `91695d8ca427` | skip re-embedding, deduplicate | hash of the exact embedded text |
| `tenant` or `acl` | `public` | filtering | stored with the chunk, applied before ranking |

---

## 3. Worked Example: What an Overlap of 16 Costs and Buys

> [!NOTE]
> **A constructed scenario, not a real incident.** The corpus size is made up (a document of 2,000 tokens). The survival numbers in the table are computed by the program in Section 4, which checks every start position.

**Setup.** A document of 2,000 tokens is cut into windows of W = 64 tokens. Without overlap the stride is 64 and there are 32 chunks. With an overlap of O = 16 the stride is 48, and the number of chunks is 42: the first window covers tokens 0 to 63, and each further one adds 48 new tokens, so 1 + ceil((2000 - 64) / 48) = 42. The inflation is 64 / 48 = 1.33: 33 percent more vectors to compute, store and search, and 33 percent more tokens to embed.

**What it buys.** The guarantee covers answers of at most O + 1 = 17 tokens. An answer of 16 tokens survives every start position, where without overlap only 76.6 percent of the start positions keep it whole. Longer answers are protected only in part: an answer of 33 tokens survives 50.4 percent of start positions with no overlap and 66.7 percent with O = 16. To make a 33-token answer safe you need O = 32, which doubles the index (inflation 2.00).

**What goes wrong, and the fix.** The flaw in "add 10 to 20 percent overlap and the boundary problem is solved" is that the percentage is chosen without looking at the answers. If typical answers are 30 tokens long, an overlap of 12 tokens protects almost none of them. The repair is to choose O from the length of the answers you need to keep whole: measure it, as Section 5 does for the 20 questions (median 32 tokens, 19 of 20 up to 61), and then read the cost off the inflation factor. The second flaw is subtler, and Section 5 measures it: the guarantee says some chunk holds the answer, but retrieval returns only the top k chunks, and the two chunks that overlap the same place are likely to rank next to each other and use up two of the slots.

<!-- play: genai-emb-overlap -->

---

## 4. Runnable Python Example: The Guarantee and a Stable Id

Both programs use only the standard library, so the Run button works. The first one slides windows over a document of 2,000 token positions, tries every start position of an answer of length L, and reports the fraction that stay whole.

```python
# Overlap: how long an answer is guaranteed to survive, and what it costs. Pure arithmetic and a brute-force check.
def windows(n, W, O):
    """Token windows [start, end) over n tokens with overlap O."""
    step, out, i = W - O, [], 0
    while True:
        out.append((i, min(i + W, n)))
        if i + W >= n:
            return out
        i += step


def survives(n, W, O, L):
    """Fraction of start positions of an L-token answer that lie wholly inside at least one window."""
    ws = windows(n, W, O)
    ok = sum(any(s <= x and x + L <= e for s, e in ws) for x in range(n - L + 1))
    return ok / (n - L + 1)


N, W = 2000, 64
print(f"document of {N} tokens, windows of {W}")
print(f"{'O':>3} {'stride':>6} {'chunks':>6} {'inflation':>9} | survival of an answer of L = 16, 33, 48, 64 tokens")
for O in (0, 8, 16, 32, 48):
    row = [survives(N, W, O, L) for L in (16, 33, 48, 64)]
    print(f"{O:3} {W - O:6} {len(windows(N, W, O)):6} {W / (W - O):9.2f} | " + "  ".join(f"{r:5.3f}" for r in row))

# the rule L <= O + 1, checked exhaustively
bad = [(O, L) for O in range(0, 60, 4) for L in range(1, W + 1) if L <= O + 1 and survives(N, W, O, L) < 1.0]
print("\ncases with L <= O + 1 where some answer position is NOT held whole:", bad)
first_fail = [(O, min(L for L in range(1, W + 1) if survives(N, W, O, L) < 1.0)) for O in (0, 8, 16, 32)]
print("smallest L that can be cut, for O = 0, 8, 16, 32:", first_fail)
```

**Output:**

```text
document of 2000 tokens, windows of 64
  O stride chunks inflation | survival of an answer of L = 16, 33, 48, 64 tokens
  0     64     32      1.00 | 0.766  0.504  0.270  0.016
  8     56     36      1.14 | 0.877  0.573  0.305  0.018
 16     48     42      1.33 | 1.000  0.667  0.357  0.021
 32     32     62      2.00 | 1.000  1.000  0.531  0.031
 48     16    122      4.00 | 1.000  1.000  1.000  0.063

cases with L <= O + 1 where some answer position is NOT held whole: []
smallest L that can be cut, for O = 0, 8, 16, 32: [(0, 2), (8, 10), (16, 18), (32, 34)]
```

Read the rows. With O = 0 the survival of a 16-token answer is 0.766 and of a 64-token answer, as long as the window, 0.016: only the one start position aligned with a window. With O = 16 the 16-token answer survives always (1.000) and the 33-token answer 0.667. With O = 32 the answers of 16 and 33 are always whole, and 48 tokens survive 0.531. The last two lines are the rule: for every overlap tried, every answer length L at most O + 1 survived at every position (the list of exceptions is empty), and the smallest length that can be cut is O + 2 (2, 10, 18 and 34 for O = 0, 8, 16, 32). The inflation column is W / (W - O): 1.14, 1.33, 2.00, 4.00. The price rises faster than the protection: going from O = 32 to O = 48 doubles the index again to protect answers of 48 tokens.

The second program is about ids and refreshing. A **constructed** handbook of 8 sections is generated from a seed, one sentence is inserted into its first section, and the program counts how many chunks keep their identity under two chunkers and two id schemes.

```python
import hashlib, json, random, re

# A CONSTRUCTED handbook: 8 sections of 6 sentences each, from a fixed seed, so that the numbers below are repeatable.
rnd = random.Random(7)
nouns = "gateway queue cache index worker ledger token session router budget schema probe".split()
verbs = "retries drains rotates validates archives throttles signs replays".split()
def sentence():
    return f"The {rnd.choice(nouns)} {rnd.choice(verbs)} the {rnd.choice(nouns)} after {rnd.randint(2, 90)} seconds and logs {rnd.choice(nouns)} {rnd.randint(100, 999)}."
SECTIONS = {f"Part {i}": " ".join(sentence() for _ in range(6)) for i in range(1, 9)}
OLD = "\n\n".join(f"## {t}\n{b}" for t, b in SECTIONS.items())
NEW = OLD.replace("## Part 1\n", "## Part 1\nA new sentence was added here by an editor in a hurry. ", 1)   # one edit, in the first section


def sha(s):
    return hashlib.sha256(s.encode()).hexdigest()[:12]


def fixed_chunks(text, words=40):
    ws = text.split(" ")
    return [" ".join(ws[i:i + words]) for i in range(0, len(ws), words)]


def section_chunks(text):
    return [c for c in re.split(r"\n\n(?=## )", text)]


def record(doc_id, index, text, heading=None):
    return {"chunk_id": sha(doc_id + "|" + sha(text)), "position_id": f"{doc_id}#{index}", "doc_id": doc_id,
            "content_hash": sha(text), "heading": heading, "chars": len(text)}


for name, fn in [("fixed 40-word windows", fixed_chunks), ("one chunk per section", section_chunks)]:
    old = [record("handbook", i, c) for i, c in enumerate(fn(OLD))]
    new = [record("handbook", i, c) for i, c in enumerate(fn(NEW))]
    keep_content = len({r["chunk_id"] for r in old} & {r["chunk_id"] for r in new})
    keep_position = sum(a["content_hash"] == b["content_hash"] for a, b in zip(old, new))
    print(f"{name:24} {len(old):3} chunks before, {len(new):3} after one inserted sentence: "
          f"{keep_content:3} keep their content-hash id, {keep_position:3} keep text at the same position")

print("\none record, as it would be stored next to its vector:")
r = record("docs/LOCAL-SETUP.md@81f0cb9d", 7, "Use **4173** for the frontend.", heading="Running the app locally > Why the port matters")
r.update(start_char=2532, end_char=2562, tenant="public")
print(json.dumps(r, indent=1))
print("bytes of this record as JSON:", len(json.dumps(r)), "| bytes of a 384-float32 vector:", 384 * 4)
```

**Output:**

```text
fixed 40-word windows     15 chunks before,  15 after one inserted sentence:   0 keep their content-hash id,   0 keep text at the same position
one chunk per section      8 chunks before,   8 after one inserted sentence:   7 keep their content-hash id,   7 keep text at the same position

one record, as it would be stored next to its vector:
{
 "chunk_id": "542d9a957c25",
 "position_id": "docs/LOCAL-SETUP.md@81f0cb9d#7",
 "doc_id": "docs/LOCAL-SETUP.md@81f0cb9d",
 "content_hash": "91695d8ca427",
 "heading": "Running the app locally > Why the port matters",
 "chars": 30,
 "start_char": 2532,
 "end_char": 2562,
 "tenant": "public"
}
bytes of this record as JSON: 283 | bytes of a 384-float32 vector: 1536
```

After the one-sentence edit, none of the 15 fixed 40-word windows keeps its text: the insert shifts every word after it by the same amount, so every later window starts at a different word. With one chunk per section, 7 of the 8 chunks are unchanged, and the same 7 are the ones whose text sits at the same position. The id derived from the content hash is stable exactly when the text is stable, so an upsert of the new version leaves 7 vectors alone and replaces 1, where the fixed windows replace all 15. The record at the end shows the fields of Section 2 filled in: 283 characters of JSON next to a 1,536-byte vector.

---

## 5. Practical CLI Workflows: Overlap, Re-index and Citations on a Real Corpus

These ran on this machine on 2026-12-26 with the same versions, corpus and 20 questions as lesson 06 (Python 3.13.14, `sentence-transformers` 6.3.0, all-MiniLM-L6-v2, two documents at commit `81f0cb9d`). They need `harness.py`, `chunkers.py` (lesson 07) and `corpus/` in one folder, and they are plain blocks.

### Step 1: how much of the guarantee do real answers need?

The program takes the lengths of the 20 real answer spans and, for several windows and overlaps, prints the inflation, how many answers satisfy L at most O + 1, and how many are in fact held whole by some chunk of the index.

```python
from harness import *

docs, gold = setup()
L = [n_tokens(g["answer"]) for g in gold]
print("answer lengths (tokens):", sorted(L))
print(f"{'W':>4} {'O':>4} {'inflation S/(S-O)':>18} {'answers with L <= O+1':>22} {'answers in some chunk (measured)':>34}")
for W, O in [(128, 0), (128, 16), (128, 32), (128, 64), (128, 96), (64, 32), (256, 64)]:
    flat = [(d, s, e) for d, t in docs.items() for s, e in token_chunks(t, W, O)]
    held = sum(any(d == g["doc"] and s <= g["start"] and e >= g["end"] for d, s, e in flat) for g in gold)
    print(f"{W:4} {O:4} {W / (W - O):18.2f} {sum(l <= min(O + 1, W) for l in L):22} {held:34}")
```

**Output:**

```text
answer lengths (tokens): [9, 18, 21, 24, 26, 27, 29, 30, 31, 32, 33, 36, 37, 41, 43, 58, 59, 59, 61, 374]
   W    O  inflation S/(S-O)  answers with L <= O+1   answers in some chunk (measured)
 128    0               1.00                      0                                 11
 128   16               1.14                      1                                 13
 128   32               1.33                     11                                 17
 128   64               2.00                     19                                 19
 128   96               4.00                     19                                 19
  64   32               2.00                     11                                 12
 256   64               1.33                     19                                 19
```

Two columns that must never contradict each other do not: the guaranteed count is always at most the measured one (for W = 128 and O = 32 the guarantee covers 11 answers and 17 are in fact whole in some chunk, because the rule is the worst case over all start positions and a given document has one). With 128-token windows, an overlap of 32 tokens (1.33 times the index) puts 17 of the 20 answers whole in some chunk, an overlap of 64 puts 19 (2.00 times), and an overlap of 96 buys nothing more at 4.00 times. The one answer that no window of 128 can hold is the 374-token build order. Windows of 256 with an overlap of 64 (1.33 times) hold the same 19 answers as windows of 128 with an overlap of 64 (2.00 times): a bigger window is a cheaper way to the same ceiling, as long as its vector is not blurred (lesson 06).

### Step 2: does the guarantee survive retrieval?

For each window and overlap, the program builds the index, embeds it and retrieves the top k = 2 and 3 chunks for each question. Beside "whole" (one chunk holds the answer) it reports "cover" (the retrieved chunks together hold it), and the tokens handed on before and after joining overlapping retrieved chunks into single passages ("merged").

```python
from harness import *

docs, gold = setup()
total = sum(n_tokens(t) for t in docs.values())
KS = (2, 3)


def merged_tokens(spans_by_doc):
    """Tokens left after overlapping or touching retrieved ranges of one document are joined into one passage."""
    n = 0
    for d, spans in spans_by_doc.items():
        spans.sort()
        cur = None
        for s, e in spans:
            if cur and s <= cur[1]:
                cur[1] = max(cur[1], e)
            else:
                if cur: n += n_tokens(docs[d][cur[0]:cur[1]])
                cur = [s, e]
        if cur: n += n_tokens(docs[d][cur[0]:cur[1]])
    return n


def run(W, O):
    ch = {d: token_chunks(t, W, O) for d, t in docs.items()}
    flat = [(d, s, e) for d, cs in ch.items() for s, e in cs]
    embedded = sum(n_tokens(docs[d][s:e]) for d, s, e in flat)
    in_index = sum(any(d == g["doc"] and s <= g["start"] and e >= g["end"] for d, s, e in flat) for g in gold)
    E, Q = embed([docs[d][s:e] for d, s, e in flat]), embed([g["q"] for g in gold])
    S = Q @ E.T
    row = f"W={W:3} O={O:3} | {len(flat):4} {embedded / total:5.2f}x {in_index:2}/20 |"
    for k in KS:
        whole = cover = 0; raw = []; mrg = []
        for qi, g in enumerate(gold):
            top = np.argsort(-S[qi])[:k]
            sel = [flat[i] for i in top]
            same = [(s, e) for d, s, e in sel if d == g["doc"]]
            whole += any(s <= g["start"] and e >= g["end"] for s, e in same)
            ivs = sorted((max(s, g["start"]), min(e, g["end"])) for s, e in same if s < g["end"] and e > g["start"])
            pos = g["start"]
            for s, e in ivs:
                if s <= pos: pos = max(pos, e)
            cover += pos >= g["end"]
            raw.append(sum(n_tokens(docs[d][s:e]) for d, s, e in sel))
            by = {}
            for d, s, e in sel: by.setdefault(d, []).append((s, e))
            mrg.append(merged_tokens(by))
        row += f" k={k}: whole {whole:2} cover {cover:2} tokens {np.mean(raw):4.0f} merged {np.mean(mrg):4.0f} |"
    print(row)


print(f"corpus: {total} tokens.  columns: chunks, tokens embedded / corpus tokens, answers held whole by some chunk of the index,")
print("then per k: whole = one retrieved chunk holds the answer, cover = the retrieved chunks together hold it, tokens before and after merging overlaps")
for W, O in [(128, 0), (128, 16), (128, 32), (128, 64), (256, 0), (256, 32), (256, 64), (64, 0), (64, 16), (64, 32)]:
    run(W, O)
```

**Output:**

```text
corpus: 10358 tokens.  columns: chunks, tokens embedded / corpus tokens, answers held whole by some chunk of the index,
then per k: whole = one retrieved chunk holds the answer, cover = the retrieved chunks together hold it, tokens before and after merging overlaps
W=128 O=  0 |   82  1.00x 11/20 | k=2: whole 10 cover 10 tokens  256 merged  256 | k=3: whole 10 cover 10 tokens  384 merged  384 |
W=128 O= 16 |   93  1.14x 13/20 | k=2: whole  8 cover 10 tokens  254 merged  248 | k=3: whole  9 cover 11 tokens  382 merged  374 |
W=128 O= 32 |  109  1.33x 17/20 | k=2: whole  9 cover 10 tokens  248 merged  238 | k=3: whole 10 cover 12 tokens  376 merged  358 |
W=128 O= 64 |  161  1.98x 19/20 | k=2: whole 10 cover 10 tokens  253 merged  228 | k=3: whole 13 cover 13 tokens  381 merged  327 |
W=256 O=  0 |   41  1.00x 15/20 | k=2: whole 10 cover 10 tokens  500 merged  500 | k=3: whole 13 cover 14 tokens  756 merged  756 |
W=256 O= 32 |   47  1.14x 17/20 | k=2: whole 10 cover 12 tokens  489 merged  483 | k=3: whole 11 cover 13 tokens  745 merged  723 |
W=256 O= 64 |   54  1.32x 19/20 | k=2: whole 12 cover 12 tokens  500 merged  474 | k=3: whole 13 cover 13 tokens  756 merged  718 |
W= 64 O=  0 |  163  1.00x  5/20 | k=2: whole  3 cover  4 tokens  128 merged  128 | k=3: whole  3 cover  5 tokens  192 merged  192 |
W= 64 O= 16 |  216  1.33x 10/20 | k=2: whole  5 cover  6 tokens  127 merged  125 | k=3: whole  7 cover 10 tokens  191 merged  182 |
W= 64 O= 32 |  323  1.99x 12/20 | k=2: whole  2 cover  3 tokens  127 merged  119 | k=3: whole  4 cover  6 tokens  191 merged  170 |
```

The ceiling rises as the guarantee says: for W = 128, answers held by some chunk go from 11 to 13, 17 and 19 at O = 0, 16, 32 and 64, for 1.00, 1.14, 1.33 and 1.98 times the embedded tokens. The retrieved result does not follow. At k = 2, whole answers were 10, 8, 9 and 10; at k = 3 they were 10, 9, 10 and 13. Only the largest overlap raised k = 3, from 10 to 13, for twice the index, and "cover" shows the same pattern (10, 11, 12, 13). At W = 256, O = 64 (1.32 times) raised k = 2 from 10 to 12 and left k = 3 at 13; O = 32 lowered k = 3 to 11. At W = 64 an overlap of 16 raised k = 3 from 3 to 7 whole answers and 5 to 10 covered, and an overlap of 32 gave 4 and 6: the best is not the largest. These are differences of one to four questions out of 20, so none of them is firm; the consistent finding is that overlap raised what the index could hold much more than what top-k delivered.

One reason is visible in the last columns: with O = 64 the retrieved chunks at k = 3 total 381 tokens but only 327 after joining, so on average 54 tokens were handed over twice, because neighbouring chunks that share text both ranked high. Joining retrieved ranges that touch or overlap before building the prompt is therefore part of the overlap design, and it returns about 14 percent of the tokens at that setting (381 to 327), though not the slots the duplicates used.

### Step 3: what a small edit costs when you re-index

The program inserts one 12-word sentence into the second section of ARCHITECTURE.md (8,685 tokens), chunks the old and the new text, hashes the exact text of each chunk (with its heading path where there is one) and counts the chunks whose hash is new.

```python
import hashlib
from chunkers import *

docs, gold = setup()
t = docs["ARCHITECTURE.md"]
NEW_SENTENCE = "Pull requests that touch the build are reviewed by a second person. "
anchor = "## The idea in one paragraph\n"
new = t.replace(anchor, anchor + NEW_SENTENCE, 1)
assert new != t


def ids(text, fn):
    out = []
    for c in fn(text):
        body = (c[2] if len(c) > 2 else "") + text[c[0]:c[1]]
        out.append((hashlib.sha256(body.encode()).hexdigest()[:12], n_tokens(body)))
    return out


print(f"edit: one 12-word sentence inserted in the second section of ARCHITECTURE.md ({n_tokens(t)} tokens)")
print(f"{'chunker':24} {'chunks':>6} {'unchanged':>9} {'changed':>8} {'tokens to re-embed':>20} {'of total':>9}")
for name, fn in [("fixed 128", lambda x: token_chunks(x, 128)), ("fixed 128, overlap 32", lambda x: token_chunks(x, 128, 32)),
                 ("recursive 128", lambda x: recursive_chunks(x, 128)), ("markdown 256 + path", lambda x: markdown_chunks(x, 256))]:
    a, b = ids(t, fn), ids(new, fn)
    old = {h for h, _ in a}
    changed = [n for h, n in b if h not in old]
    print(f"{name:24} {len(b):6} {len(b) - len(changed):9} {len(changed):8} {sum(changed):20} {sum(changed) / sum(n for _, n in b):9.0%}")
```

**Output:**

```text
edit: one 12-word sentence inserted in the second section of ARCHITECTURE.md (8685 tokens)
chunker                  chunks unchanged  changed   tokens to re-embed  of total
fixed 128                    68         0       68                 8697      100%
fixed 128, overlap 32        91         0       91                11579      100%
recursive 128                88        85        3                  233        3%
markdown 256 + path          48        47        1                  179        2%
```

The edit shifts every later token, so every fixed window changes: 68 of 68 chunks, 8,697 tokens to embed again, 100 percent, and with an overlap of 32 it is 91 of 91 and 11,579 tokens (133 percent of the document, since overlap repeats text). The recursive chunker re-synchronises at the next paragraph break: 3 of 88 chunks changed (233 tokens, 3 percent). The Markdown chunker changed 1 of 48 (179 tokens, 2 percent). The same edit therefore costs either the whole document or two to three percent of it, depending on where the boundaries come from, and the content-hash id is what lets an upsert skip the 85 or 47 chunks that did not change. For a corpus of millions of tokens that edited by the day, this is a larger saving than any choice of overlap.

### Step 4: citations and a tenant filter

The program builds a record for every Markdown chunk of 128 tokens or less, writes the citation as `docs/<file>#L<first>-L<last>@81f0cb9d` from the offsets, and checks that for all 20 questions the first line of the answer is inside the cited lines. Then it labels the chunks with a **constructed** tenant (one chunk in ten belongs to tenant A, the rest to B), and compares filtering after the search with filtering before it, for a user of tenant A.

```python
import hashlib
from chunkers import *

docs, gold = setup()
COMMIT = "81f0cb9d"
chunks = {d: markdown_chunks(t, 128) for d, t in docs.items()}


def line_range(text, s, e):
    return text.count("\n", 0, s) + 1, text.count("\n", 0, e) + 1


# 1. a record per chunk with a citation that can be checked against the file
records = []
for d, cs in chunks.items():
    t = docs[d]
    for s, e, prefix in cs:
        a, b = line_range(t, s, e)
        records.append({"doc": d, "start": s, "end": e, "heading": prefix.strip(),
                        "cite": f"docs/{d}#L{a}-L{b}@{COMMIT}", "id": hashlib.sha256((d + t[s:e]).encode()).hexdigest()[:12]})
print(len(records), "records; one record prints as", len(str(records[0])), "characters, against 1,536 bytes for its vector")
ok = 0
for g in gold:
    r = next(r for r in records if r["doc"] == g["doc"] and r["start"] <= g["start"] < r["end"])
    a, b = (int(x) for x in r["cite"].split("#L")[1].split("@")[0].split("-L"))
    lines = "\n".join(docs[g["doc"]].splitlines()[a - 1:b])
    ok += g["answer"].split("\n")[0] in lines
print(f"citation round trip: for {ok} of {len(gold)} questions the first line of the answer is inside the cited lines")
for g in gold[:3]:
    r = next(r for r in records if r["doc"] == g["doc"] and r["start"] <= g["start"] < r["end"])
    print("  ", g["q"][:60], "->", r["cite"], "|", r["heading"])

# 2. a tenant tag and the order of filtering. CONSTRUCTED labels: one chunk in ten belongs to tenant A, the rest to tenant B.
flat = [(r["doc"], r["start"], r["end"]) for r in records]
tenant = np.array(["A" if int(r["id"], 16) % 10 == 0 else "B" for r in records])
print(f"\ntenant labels: A {int((tenant == 'A').sum())} chunks, B {int((tenant == 'B').sum())} chunks (constructed)")
E = embed([docs[d][s:e] for d, s, e in flat]); Q = embed([g["q"] for g in gold])
S = Q @ E.T
for k in (5, 20):
    top = np.argsort(-S, axis=1)[:, :k]
    post = [int((tenant[row] == "A").sum()) for row in top]
    pre = [min(k, int((tenant == "A").sum())) for _ in top]
    print(f"k={k:2}: tenant A asks. Top-{k} of everything holds on average {np.mean(post):.2f} chunks of A and {k - np.mean(post):.2f} of B; "
          f"after filtering the answer has {np.mean(post):.2f} results. Filtering first returns {np.mean(pre):.0f}.")
```

**Output:**

```text
112 records; one record prints as 155 characters, against 1,536 bytes for its vector
citation round trip: for 20 of 20 questions the first line of the answer is inside the cited lines
   Which port must I use for the frontend so that Google sign-i -> docs/LOCAL-SETUP.md#L77-L84@81f0cb9d | Running the app locally > Why the port matters
   What error do I get if I run the frontend on another port? -> docs/LOCAL-SETUP.md#L84-L89@81f0cb9d | Running the app locally > Why the port matters
   Where does the local API keep its data? -> docs/LOCAL-SETUP.md#L9-L12@81f0cb9d | Running the app locally

tenant labels: A 12 chunks, B 100 chunks (constructed)
k= 5: tenant A asks. Top-5 of everything holds on average 0.55 chunks of A and 4.45 of B; after filtering the answer has 0.55 results. Filtering first returns 5.
k=20: tenant A asks. Top-20 of everything holds on average 2.40 chunks of A and 17.60 of B; after filtering the answer has 2.40 results. Filtering first returns 12.
```

The citations round-trip for 20 of 20 questions: the offsets stored with the chunk are enough to name the lines. The first question's chunk is `docs/LOCAL-SETUP.md#L77-L84@81f0cb9d`, under the path "Running the app locally > Why the port matters". The tenant part shows why the order of operations is a correctness matter. With 12 of 112 chunks in tenant A, the top 5 of all chunks holds on average 0.55 chunks of A and 4.45 of B. If the search ran first and the filter after, tenant A would receive 0.55 results out of the 5 it asked for (and the top 20 gives 2.40); if the filter ran first (a pre-filter, which most vector databases implement as a filter inside the search), tenant A gets 5 results, or 12 when asking for 20, which is all that tenant has. The leaked-text side of it is the other 4.45: a system that ranks first and filters later has already read tenant B's text into the candidate list, and any code path that forgets the filter returns it. The labels here are constructed, so the 0.55 is a property of the 10 percent share and not of any real product, and the way vector databases implement filtering is the subject of lesson 16.

---

## 6. Going Deeper: What the Published Numbers Say

**A report's view on overlap.** The Chroma research report on evaluating chunking (cited in lessons 06 and 07) scores retrieval by token-level recall, precision and IoU. It reports that reducing overlap improves IoU, because that metric penalises redundant tokens, and that the 800-token window with 400 overlap, which it names as the OpenAI Assistants default, scored lowest on most efficiency metrics. For all-MiniLM-L6-v2 it reports a token splitter at 250 tokens with 125 overlap reaching the highest recall (82.4) against 77.1 without overlap, and draws the conclusion that overlap may matter more for models with small context. Those are its numbers on its corpora, and they match this lesson in kind: overlap raised recall at a cost in efficiency, and the amount depended on the model and the metric.

**The cost, in one formula.** Inflation is W / (W - O). At O = W/2 the index doubles, and at O = 3W/4 it quadruples: the last row of the first program (W = 64, O = 48) has 122 chunks for 2,000 tokens against 32 without overlap. The same ratio applies to embedding time, storage, memory for the index, and the number of near-duplicate candidates that a search has to rank.

**Choosing O from the answer lengths.** Take the distribution of answer lengths for your questions (the lesson's are 9 to 61 tokens, plus one of 374), choose the percentile of answers you want guaranteed, and set O to that length minus one. Then read the inflation. If the cost is too high, the better lever is usually a bigger window or a structure-aware splitter (lesson 07), not more overlap: windows of 256 with O = 64 held as many answers as windows of 128 with O = 64 at two thirds of the cost.

**Ids.** There are three common choices. A position id (document id and chunk number) is simple and breaks on every edit that shifts text, as the second program showed. A content-hash id is stable for unchanged text and changes when the text changes, which is what a refresh wants. A hash of the document id and the character span is stable against edits elsewhere only if the chunker is. Whatever the choice, keep the content hash as its own field so that a re-index can compare it with the stored one before calling the embedding model.

**Deduplication.** Two chunks with the same content hash can share one vector and keep two records, one per document or tenant. Near-duplicates (the same boilerplate with a different date) need an embedding or shingle comparison and a decision about which copy wins; the content hash catches only exact repeats, and this lesson did not measure how common they are in any corpus.

**Metadata that goes into the embedded text and metadata that does not.** The heading path is put in front of the text (lesson 07) because it carries meaning that the embedding can use. The tenant, the commit, the offsets and the hash are not: they would be noise in the vector, and they are needed as fields to filter and cite. A rule of thumb that held in this lesson: embed what a reader needs to understand the passage, store what the system needs to manage it.

---

## 7. Hands-On Lab: Pick an Overlap and Prove the Refresh

**Goal.** Choose an overlap for a given set of answers by arithmetic, test it in retrieval, and measure what a re-index costs.

### Step 1: the guarantee

Run `p1.py`. Which overlap guarantees that an answer of 33 tokens survives every position in a window of 64? Check it against the table (the answer is O = 32, and the inflation is 2.00).

### Step 2: the lengths of your answers

Run `u2_guarantee.py`. Pick the cheapest setting that has at least 17 of 20 answers whole in some chunk of the index. In this table it is W = 128 with O = 32 (1.33 times) or W = 256 with O = 64 (19 answers). Step 2 below also lists W = 256 with O = 32: 17 answers at 1.14 times.

### Step 3: retrieval

Run `u1_overlap.py`. For W = 128 compare the rows of O = 0 and O = 32 at k = 3. Do they differ? Whole is 10 for both and cover 10 against 12. Write down what you would tell a colleague who proposed an overlap of 25 percent "for safety".

### Step 4: the refresh

Run `u3_reindex.py`. Change `NEW_SENTENCE` to a 3-word sentence and re-run. Does the ranking of the four chunkers change? Then move the inserted sentence to the last section of the document (change `anchor`) and see which numbers change and which do not.

### Change one thing and predict

In `u3_reindex.py` insert the sentence at the very end of ARCHITECTURE.md instead of the second section. Predict how many tokens fixed 128-token windows must re-embed.

<details>
<summary>Answer</summary>

```text
edit: one 12-word sentence inserted at the end of ARCHITECTURE.md (8685 tokens)
chunker                  chunks unchanged  changed   tokens to re-embed  of total
fixed 128                    68        67        1                  122        1%
fixed 128, overlap 32        91        90        1                   58        1%
recursive 128                88        87        1                   38        0%
markdown 256 + path          48        47        1                  247        3%
```

Only the last chunk: nothing before the edit moves, so every earlier window keeps its text, and the cost drops from 100 percent to 1 chunk of 122 tokens (1 percent). The Markdown chunker, whose last section is long, re-embeds one chunk of 247 tokens (3 percent), so at the end of the file the fixed windows are not worse. The point of the experiment: for fixed windows the cost of an edit is proportional to the amount of text after it, so an edit near the top is the worst case and an append is the best case. The structure-aware chunkers pay for the section or paragraph that changed, wherever it is. If you predicted that the cost would stay at 100 percent, you assumed that the shift reaches backwards.
</details>

### Stretch

Take one document that you maintain and write a script that stores a chunk record for every Markdown section and, when run twice around an edit, prints how many vectors it has to compute. No solution is given. Add a deletion test: delete a section and check that its chunk is removed from the store and nothing else changes.

### What you should have noticed

- The guarantee is exact and exhaustive (L at most O + 1) and it is about the index.
- The measured retrieval gain from overlap was small and uneven compared with the gain in the index, and some overlaps were worse than none.
- Overlapping retrieved chunks hand the same tokens over twice (54 tokens on average at O = 64, k = 3).
- A one-sentence edit forced a full re-embed with fixed windows and 2 to 3 percent with structure-aware chunks.
- Filtering after the search returned 0.55 of the 5 results that filtering before the search returned.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The overlap was raised from 10 to 50 percent and quality did not improve.</b></summary>

**Situation.** A team doubled the index by setting a 50 percent overlap, because answers were being cut, and the evaluation barely moved.

**Question.** What do you check?

**Answer.** First, whether the answers are short enough for the overlap to protect: O must be at least L minus 1, and in this lesson O = 96 added nothing over O = 64 because the only unprotected answer was 374 tokens long. Second, whether the top k is filled with neighbours of the same passage: compare the tokens handed on before and after joining overlapping chunks (381 and 327 at O = 64, k = 3) and the whole-answer rate at the same k. Third, whether a larger window (W = 256 with O = 64 held as many answers as W = 128 with O = 64 at 1.32 times against 1.98) would have been cheaper. A pass is a gain in whole answers per token, not in the ceiling alone.
</details>

<details>
<summary><b>Checkpoint 2: A small documentation edit triggers a full re-embedding job.</b></summary>

**Situation.** Every commit to a handbook re-embeds all of it, and the embedding bill is proportional to the number of commits.

**Question.** How do you find out whether the chunker or the pipeline is the cause?

**Answer.** Run the experiment of Step 3 on one real edit: chunk the old and the new text, hash each chunk and count the new hashes. If 100 percent are new with fixed windows, the chunker shifts every window after the edit and the fix is to cut on structure and to key vectors by content hash. If few are new but the job re-embeds anyway, the pipeline ignores the hash: the check is that it reads the stored `content_hash` and skips the embedding call for matches. A pass is a re-embedded share close to the share of text that changed (2 to 3 percent here).
</details>

<details>
<summary><b>Checkpoint 3: One tenant sometimes sees too few results, or another tenant's text.</b></summary>

**Situation.** Searches by a small tenant return one or two results where five were asked, and a security review asks whether another tenant's text can reach the candidate list.

**Question.** What do you check?

**Answer.** Where the filter runs. If it runs after the nearest-neighbour search on the top k, a tenant with a small share gets few results (0.55 of 5 for a 10 percent share here) and other tenants' chunks were in the candidate list. The check is a test with a small tenant: ask for 5 and assert 5 are returned when the tenant has at least 5, and assert that no returned chunk has another tenant's tag. The fix is a filter applied inside the search (a pre-filter), with the tag stored on every chunk record. Whether your database applies filters before or after the search, and how it behaves when the filter is very selective, is something to read in its documentation and to test, not to assume (lesson 16).
</details>

---

## Key takeaways

- **What does an overlap of O tokens guarantee?** Every answer of at most O + 1 tokens sits whole in some chunk, and the smallest answer that can be cut is O + 2: checked by brute force over every start position.
- **What does it cost?** An index W / (W - O) times larger: 1.33 times for W = 128 and O = 32, 2.00 times for O = 64.
- **Does the guarantee reach the retrieved answer?** Only partly: for W = 128, the answers held by some chunk rose from 11 to 19 of 20 with O from 0 to 64, while whole answers at k = 3 went 10, 9, 10, 13.
- **Why is the top-k gain smaller than the index gain?** Chunks that share text rank next to each other: at O = 64 and k = 3 the retrieved chunks totalled 381 tokens and 327 once joined.
- **How should I choose O?** From the lengths of the answers you want kept whole, then read the inflation; a bigger window was cheaper than more overlap (W = 256 with O = 64 held 19 answers at 1.32 times).
- **What should a chunk record hold?** An id derived from the content hash, the document and its version, the heading path, start and end offsets, the content hash and a tenant or access tag.
- **What does a content-hash id buy?** A refresh that re-embeds only what changed: one inserted sentence changed 100 percent of the fixed windows and 2 to 3 percent of the structure-aware chunks.
- **Why must the tenant filter run before the ranking?** After the search a tenant with a 10 percent share got 0.55 of its 5 results, and the candidate list held the other tenant's text.

## Glossary: terms in one line

- **overlap (O)**: the number of tokens that consecutive chunks have in common.
- **stride**: the distance between the starts of consecutive chunks, W minus O.
- **inflation**: the factor W / (W - O) by which overlap enlarges the number of chunks and embedded tokens.
- **survival**: the share of start positions at which an answer of a given length lies whole inside some chunk.
- **merge**: joining retrieved chunks whose ranges touch or overlap into one passage before prompting.
- **content hash**: a hash of the exact text that is embedded, used for ids, deduplication and skipping unchanged chunks.
- **upsert**: write a record by id, replacing it if it exists, so that re-running a job leaves one copy.
- **citation**: the file, line range and version computed from a chunk's offsets so a reader can check the source.
- **pre-filter and post-filter**: applying a metadata condition before or after the nearest-neighbour ranking.

---

## Further Reading & Sources

All of these were opened for this lesson (2026-12-26).

- [Evaluating Chunking Strategies for Retrieval (Chroma research)](https://www.trychroma.com/research/evaluating-chunking) - overlap against IoU and recall, the 800/400 default, the MiniLM 250/125 result.
- [sentence-transformers/all-MiniLM-L6-v2 model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - 384 dimensions, truncation at 256 word pieces.
- Lessons 06 and 07 of this track - the corpus (`docs/LOCAL-SETUP.md` and `docs/ARCHITECTURE.md` at commit `81f0cb9d`), the 20 questions, and the chunkers used here.

---

## Next

Continue to **[09-the-vector-database-landscape](../09-the-vector-database-landscape/README.md)** to see where these chunks and records are stored, and how to choose between a library, an extension to a database you already run, and a dedicated server.
