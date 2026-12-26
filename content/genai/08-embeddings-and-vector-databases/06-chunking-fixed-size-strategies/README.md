# Chunking: Fixed-Size Strategies and Boundary Mechanics

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Fixed-Size Chunking:**
> **A fixed window cuts where the count says, not where the meaning says, so the window size is a trade between two failures you can both measure.** Too small, and a vector is cheap and precise but the answer is split across two chunks that never travel together. Too large, and the answer is whole but the vector is a blur of many topics, the embedding model may never read the tail, and every retrieved chunk costs the language model more tokens. Count in the embedding model's own tokens, keep the window below its limit, and judge a size by whole answers delivered per token spent, not by whether the right page was touched.

---

After this lesson you can cut a document into fixed windows of characters, words or tokens and say what each unit gets wrong, compute the chance that a window boundary lands inside an answer, find out whether your chunks fit the embedding model's input limit (and what silently happens when they do not), run a sweep of window sizes against 20 hand-written questions with known answer spans, and read the result as "touched", "whole" and "tokens handed on" instead of one recall number. The corpus is two real documents of this repository, so every number below can be reproduced from a commit.

## 1. The question this lesson answers

A document of 10,000 tokens cannot be one vector, and a vector per word is useless. Somewhere between sits a chunk, and the simplest way to make chunks is to slide a window of fixed size over the text. That is a one-line loop, which is why it is the default in most tutorials and most first versions of a retrieval system. So the real question is not "how do I write the loop" but: what unit should the window count, how large should it be, what exactly gets lost at its edges, and how do I measure whether a size is good for my documents instead of copying a number from a blog post?

---

## 2. Visual Mental Models: Windows, Cuts and Budgets

### The data flow of a fixed-size chunker

```mermaid
flowchart TD
    A["Document text"] -- "tokenize, keep the offsets" --> B["N tokens, each with start and end character"]
    B -- "slide a window of W tokens" --> C["Chunks: text, start, end"]
    C -- "embed, the model reads at most 254 tokens" --> D["One vector per chunk"]
    D -- "store the vector with its offsets" --> E["Vector index"]
```

Two details of this flow decide most of what follows. The window counts tokens, and the tokens are the ones of the embedding model, because the model's input limit is stated in those tokens. And every chunk keeps its start and end character, so that a retrieved chunk can be traced back to the exact place in the source (for a citation, for a highlight, and for measuring the kind of failure this lesson is about).

### What a boundary does to an answer

```mermaid
flowchart TD
    D["An answer span of L tokens"] --> G{"Does a boundary fall inside it"}
    G -- "yes, with probability (L-1)/W" --> S["Two chunks each hold part of the answer"]
    G -- "no" --> O["One chunk holds the whole answer"]
    S --> R["Retrieval may find one part, the language model reads half an answer"]
```

The window does not read. A boundary at token 128 falls in the middle of a sentence, a URL or a numbered list as readily as between paragraphs. If the answer to a question is L tokens long and the grid of windows starts at an unknown place, the boundary grid is equally likely to sit at any of the W offsets, and exactly L-1 of them put a boundary between two tokens of the answer. That gives the cut probability (L-1)/W, capped at 1, which the program in Section 4 verifies by sliding the grid over every offset. Many texts write the rule as L/W; the exact count is the L-1 gaps between the L tokens, and the difference matters only for short answers.

### Where the budget goes

```mermaid
flowchart TD
    B["Evidence budget of T tokens"] --> K["k = T divided by W chunks"]
    K -- "small W" --> M["Many chunks, none long enough to hold a whole answer"]
    K -- "large W" --> F["Few chunks, blurred vectors, tail beyond 254 tokens unseen"]
```

The third picture is the one most chunking advice leaves out. Retrieval hands the language model k chunks, and the prompt has a fixed number of tokens for evidence. If you double W, you either halve k or double the cost. A comparison of two window sizes at the same k is therefore a comparison of two different amounts of text. The experiments below compare sizes at the same total tokens as well.

The three units a window can count differ in how well they track that budget:

| Unit | Counts | Good | Bad |
|---|---|---|---|
| Characters | `text[i:i+N]` | no tokenizer, exact byte positions | cuts words in half, tokens per chunk varies with the text (prose, code, Chinese) |
| Words | `text.split()` | never splits a whitespace-separated word | empty for languages written without spaces, and a "word" such as a URL or a path can be 20 tokens |
| Model tokens | the embedding model's tokenizer | the chunk fits the model's limit by construction | needs the tokenizer, and a boundary can still fall inside a word, because words are made of several tokens |

The last cell of the table is a common misconception. A token window does not keep words whole. The measurements in Section 5 show 37 of the 67 boundaries of a 128-token window landing between two non-space characters, for example inside a path or a URL.

---

## 3. Worked Example: Sizing a Window by Arithmetic

> [!NOTE]
> **A constructed scenario, not a real incident.** The numbers are chosen to make the arithmetic visible. The corpus sizes and the median answer length are measured in Section 5, and the cut probabilities are the formula of Section 2.

**Setup.** You have two handbook pages that are 10,358 embedding-model tokens in total (this lesson's corpus, counted with the all-MiniLM-L6-v2 tokenizer). The typical question has an answer that is 32 tokens long (the median of the 20 questions used later). The embedding model reads at most 256 positions, two of which are used by the markers [CLS] and [SEP], so a chunk can show the model 254 tokens. You can spend about 256 tokens of evidence per question.

**Choice A: W = 32.** The window is as long as the median answer. Chunks: 10,358 / 32 = about 324 vectors. Cut probability of a 32-token answer: 31/32 = 96.9%, so nearly every answer is cut. Under a 256-token budget you can hand over k = 8 chunks, which will often be 8 neighbouring fragments.

**Choice B: W = 128.** About 81 vectors. Cut probability 31/128 = 24.2%. Under the same budget, k = 2 chunks. A quarter of the answers are cut, but in three quarters of the cases one chunk holds the full answer and the second chunk is a spare.

**Choice C: W = 512.** About 21 vectors. Cut probability only 31/512 = 6.1%, and it looks like the winner. But the model reads 254 of the 512 tokens, so the second half of every chunk is invisible to the embedding, and one such chunk is already twice the 256-token budget.

**What goes wrong, and the fix.** The flaw in choosing by one number is that each choice fails in a different place: A on cuts, C on blur and truncation. The repair is to measure three things per window size on questions with known answers: how often a retrieved chunk touches the answer, how often one chunk contains all of it, and how many tokens the language model is given. The program in Section 4 checks the arithmetic of this section (the cut probabilities and the vector counts), and Section 5 measures the three quantities on real text. One more point: the vector counts here are per document total, but real chunkers round up per document, which is why Section 5 reports 163 chunks for W = 64 where the arithmetic says 162.

---

## 4. Runnable Python Example: Cutting a Real Paragraph and Checking the Formula

Both programs use only the standard library, so the Run button works. The first one takes a real paragraph of this repository's local-setup guide, cuts it with a window of regex tokens (a word or one punctuation mark, a crude stand-in for a real tokenizer), and shows where the cuts land and whether a 47-token answer survives. Then it slides the window grid over every possible start and compares the measured cut rate with (L-1)/W.

```python
import re

DOC = """## Why the port matters

Use **4173** for the frontend. Google only redirects OAuth back to a URI
registered on the client, and `http://localhost:4173/api/auth/callback` is the
one registered for local development. `SITE_ORIGINS` in `.dev.vars` must
include `http://localhost:4173`.

On any other port you'll get `redirect_uri_mismatch` from Google, or a
`400 Sign-in link expired or invalid` from the callback - the `oauth_state`
cookie is host-and-port scoped."""

TOKEN = re.compile(r"\w+|[^\w\s]")          # a crude stand-in for a real tokenizer: a word or one punctuation mark


def spans(text):
    return [m.span() for m in TOKEN.finditer(text)]


def fixed_chunks(text, W, overlap=0):
    sp = spans(text)
    out, step = [], W - overlap
    for i in range(0, len(sp), step):
        j = min(i + W, len(sp))
        out.append((sp[i][0], sp[j - 1][1]))
        if j == len(sp):
            break
    return out


sp = spans(DOC)
print(f"{len(DOC)} characters, {len(DOC.split())} words, {len(sp)} regex tokens")
a0 = DOC.index("Use **4173**"); a1 = DOC.index("local development.") + len("local development.")
ANSWER = DOC[a0:a1]
for W in (16, 32, 64):
    cs = fixed_chunks(DOC, W)
    inside = [k for k, (s, e) in enumerate(cs) if s <= a0 and e >= a1]
    print(f"\nW={W}: {len(cs)} chunks; the answer span ({len(spans(ANSWER))} tokens) sits whole inside chunk {inside or 'NONE (cut)'}")
    for k, (s, e) in enumerate(cs[:-1][:2]):
        print(f"  chunk {k}: ...{DOC[max(s, e - 28):e]!r} | next starts {DOC[cs[k+1][0]:cs[k+1][0] + 28]!r}")

# severance: slide the grid over every possible start and count how often a span of L tokens is cut
print("\nfraction of grid positions that cut a span of L tokens (measured over every shift) against (L-1)/W")
print(f"{'L':>4} {'W':>4} {'measured':>9} {'(L-1)/W':>8}")
for L in (10, 32, 48):
    for W in (32, 64, 128):
        cut = sum((i + sh) // W != (i + L - 1 + sh) // W for i in (0,) for sh in range(W))
        print(f"{L:4} {W:4} {cut / W:9.3f} {min(1, (L - 1) / W):8.3f}")
```

**Output:**

```text
462 characters, 64 words, 118 regex tokens

W=16: 8 chunks; the answer span (47 tokens) sits whole inside chunk NONE (cut)
  chunk 0: ...'e **4173** for the frontend.' | next starts 'Google only redirects OAuth '
  chunk 1: ...'red on the client, and `http' | next starts '://localhost:4173/api/auth/c'

W=32: 4 chunks; the answer span (47 tokens) sits whole inside chunk NONE (cut)
  chunk 0: ...'red on the client, and `http' | next starts '://localhost:4173/api/auth/c'
  chunk 1: ...'ORIGINS` in `.dev.vars` must' | next starts 'include `http://localhost:41'

W=64: 2 chunks; the answer span (47 tokens) sits whole inside chunk [0]
  chunk 0: ...'ORIGINS` in `.dev.vars` must' | next starts 'include `http://localhost:41'

fraction of grid positions that cut a span of L tokens (measured over every shift) against (L-1)/W
   L    W  measured  (L-1)/W
  10   32     0.281    0.281
  10   64     0.141    0.141
  10  128     0.070    0.070
  32   32     0.969    0.969
  32   64     0.484    0.484
  32  128     0.242    0.242
  48   32     1.000    1.000
  48   64     0.734    0.734
  48  128     0.367    0.367
```

Read the first half. The answer is the passage that explains why the frontend must run on port 4173: 47 regex tokens, from "Use **4173** for the frontend." to "registered for local development.". With a window of 16 or 32 it is cut: the first chunk ends at `...and \`http` and the next one starts at `://localhost:4173/api/auth/c`, so a URL is torn in two. With W = 64 the answer happens to sit inside chunk 0, but only because this paragraph starts the document at offset 0. Move the grid by a few tokens and it would be cut, which is exactly what the second half measures: over every shift of the grid, a 32-token span is cut 96.9% of the time at W = 32, 48.4% at W = 64 and 24.2% at W = 128, and a 48-token span is cut 73.4% of the time at W = 64. The measured column equals (L-1)/W to three decimals because the formula is exact for uniformly random grid offsets, not an approximation.

The second program turns Section 3 into a helper you can use to plan a configuration before running anything: the number of chunks, the tokens handed to the language model, the cut probability of a median answer, and whether the window fits the model.

```python
LIMIT, SPECIAL = 256, 2          # all-MiniLM-L6-v2: 256 positions, two of them taken by [CLS] and [SEP]
DOC_TOKENS = 10_358              # the two documents of this lesson, in the model's own tokens
ANSWER = 32                      # the median answer span of the 20 gold questions, in tokens


def plan(W, k, overlap=0):
    step = W - overlap
    n_chunks = -(-(DOC_TOKENS - overlap) // step)          # ceiling division
    p_cut = min(1.0, (ANSWER - 1) / step) if overlap == 0 else 0.0   # with overlap >= ANSWER-1 no answer can be cut
    return n_chunks, k * W, p_cut, W + SPECIAL <= LIMIT


print(f"{'W':>4} {'k':>2} {'chunks':>6} {'tokens to LLM':>13} {'P(cut 32-token answer)':>23} {'fits 256?':>10}")
for W, k in [(32, 8), (64, 4), (128, 2), (254, 1), (256, 1), (384, 1), (512, 1)]:
    n, t, p, ok = plan(W, k)
    print(f"{W:4} {k:2} {n:6} {t:13} {p:23.3f} {str(ok):>10}")

# the arithmetic of the budget: how many chunks of W tokens fit in a context budget after the question and the instructions
BUDGET, FIXED = 4096, 600
for W in (128, 256, 512):
    print(f"W={W}: {(BUDGET - FIXED) // W} chunks fit in a {BUDGET}-token prompt with {FIXED} tokens of instructions and question")
```

**Output:**

```text
   W  k chunks tokens to LLM  P(cut 32-token answer)  fits 256?
  32  8    324           256                   0.969       True
  64  4    162           256                   0.484       True
 128  2     81           256                   0.242       True
 254  1     41           254                   0.122       True
 256  1     41           256                   0.121      False
 384  1     27           384                   0.081      False
 512  1     21           512                   0.061      False
W=128: 27 chunks fit in a 4096-token prompt with 600 tokens of instructions and question
W=256: 13 chunks fit in a 4096-token prompt with 600 tokens of instructions and question
W=512: 6 chunks fit in a 4096-token prompt with 600 tokens of instructions and question
```

Look at the `fits 256?` column. A window of 256 does not fit, because the limit of 256 positions includes the two marker tokens, so the real maximum is 254. The model silently drops the last two tokens. Windows of 254 and below are safe, and 384 or 512 are chunks the model reads only in part. The last three lines show the other budget: in a 4,096-token prompt with 600 tokens of instructions and question, 27 chunks of 128 tokens fit, 13 of 256 and 6 of 512. Chunk size is a decision about how many independent pieces of evidence the prompt can hold as much as it is about vectors.

---

## 5. Practical CLI Workflows: Count, Sweep, Truncate

These ran on this machine on 2026-12-26 with Python 3.13.14, `sentence-transformers` 6.3.0, `transformers` 5.27.1, `tokenizers` 0.23.3, `torch` 2.16.0 (CPU build), `tiktoken` 0.14.0, `numpy` 2.5.5 and the model `sentence-transformers/all-MiniLM-L6-v2`. They need those libraries, so they are plain blocks, not Run-button examples. Chunking and embedding on CPU are deterministic here, so a re-run on the same versions prints the same numbers. All numbers are for this corpus and these 20 questions.

### Step 0: the corpus, the questions and the harness

The corpus is two documents of this repository at commit `81f0cb9d`: `docs/LOCAL-SETUP.md` (5,442 characters) and `docs/ARCHITECTURE.md` (29,407 characters). The 20 questions are written by me, each with an answer span marked by its first and last words (found verbatim in the document, and the loader asserts that). The questions are worded differently from the text, so the embedding model has real work to do. The same harness is reused by the next two lessons.

```bash
mkdir corpus
git show 81f0cb9d:docs/LOCAL-SETUP.md   > corpus/LOCAL-SETUP.md
git show 81f0cb9d:docs/ARCHITECTURE.md  > corpus/ARCHITECTURE.md
```

Save this as `harness.py` next to the `corpus` folder:

```python
"""harness.py - the corpus, the 20 gold questions and the chunk evaluator used in lessons 06, 07 and 08.
Corpus: docs/LOCAL-SETUP.md and docs/ARCHITECTURE.md of this repository at commit 81f0cb9d, saved in ./corpus/.
Each question has an answer span: the text from its first words to its last words, found verbatim in the document."""
import logging, os, pathlib, re, warnings

import numpy as np

os.environ["TOKENIZERS_PARALLELISM"] = "false"
os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
warnings.filterwarnings("ignore")
logging.getLogger("sentence_transformers").setLevel(logging.ERROR)

HERE = pathlib.Path("corpus")
DOCS = ["LOCAL-SETUP.md", "ARCHITECTURE.md"]


def load():
    out = {}
    for name in DOCS:
        out[name] = (HERE / name).read_text(encoding="utf-8").replace("\r\n", "\n")
    return out


# (question, doc, span_start, span_end): the answer is the text from span_start to the END of span_end (inclusive)
GOLD = [
    ("Which port must I use for the frontend so that Google sign-in works locally, and why?",
     "LOCAL-SETUP.md", "Use **4173** for the frontend.", "registered for local development."),
    ("What error do I get if I run the frontend on another port?",
     "LOCAL-SETUP.md", "On any other port you'll get", "host-and-port scoped."),
    ("Where does the local API keep its data?",
     "LOCAL-SETUP.md", "Locally the API runs under", "never the production database."),
    ("What does the API answer for an admin route when I have not signed in?",
     "LOCAL-SETUP.md", "`/api/manage/*` returns **401**", "who isn't an admin."),
    ("Why must the secrets file never be copied under the built site folder?",
     "LOCAL-SETUP.md", "`wrangler pages deploy` does", "published this file."),
    ("How do I run the browser tests against the built site?",
     "LOCAL-SETUP.md", "npm run preview &", "npm run test:e2e"),
    ("What does the Linux CI command do?",
     "LOCAL-SETUP.md", "`npm run ci:linux` runs the deploy workflow's verify steps", "Chromium)"),
    ("What does the app show when the module index is missing?",
     "LOCAL-SETUP.md", "If the module index is missing", "run `npm run index`."),
    ("How many kilobytes of JavaScript may the first page download?",
     "ARCHITECTURE.md", "**The first-page budget is 130 KB of JavaScript (gzip)**", "raised on purpose from 125"),
    ("Why did the project stay on React 18?",
     "ARCHITECTURE.md", "**React 18, not 19.**", "for nothing this app uses."),
    ("Why does the project not use Prettier?",
     "ARCHITECTURE.md", "**No Prettier.**", "burying history for no gain."),
    ("How are login sessions stored?",
     "ARCHITECTURE.md", "Sign-in is Google OAuth;", "so there is no session table."),
    ("Which change orphans a reader's saved progress?",
     "ARCHITECTURE.md", "**renaming a module folder is", "breaks an address**"),
    ("In what order does the build make the site?",
     "ARCHITECTURE.md", "1. **`vite build`** bundles the app.", "what it covers."),
    ("How long does drawing the share cards take?",
     "ARCHITECTURE.md", "About 650 cards take", "15 to 30 seconds."),
    ("Which command runs every coding problem in ordinary Python and in Pyodide?",
     "ARCHITECTURE.md", "`npm run check:code`\nruns every problem", "in Pyodide"),
    ("How do I change the database schema and when do I apply it?",
     "ARCHITECTURE.md", "a new numbered file in `api/migrations/`", "that needs it"),
    ("What happens to a deploy when a CI step fails?",
     "ARCHITECTURE.md", "**A failing step", "stays on the last good version."),
    ("What does the tracker's sync return when two browsers write at once?",
     "ARCHITECTURE.md", "a write quotes the stamp it is based on", "what is there now"),
    ("Why does the build refuse to copy some files into the deploy folder?",
     "ARCHITECTURE.md", "**`copy-content`** copies the curricula to `dist/`", "local secrets."),
]


def spans(docs):
    """Return list of dicts with question, doc, char start/end of the answer span."""
    out = []
    for q, doc, a, b in GOLD:
        t = docs[doc]
        s = t.find(a)
        assert s >= 0 and t.count(a) == 1, (q, a, t.count(a))
        e = t.find(b, s)
        assert e >= 0, (q, b)
        e += len(b)
        out.append({"q": q, "doc": doc, "start": s, "end": e, "answer": t[s:e]})
    return out


# ---------------------------------------------------------------- chunking and evaluation

_model = None


def model():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer
        _model = SentenceTransformer("all-MiniLM-L6-v2")
    return _model


def tok_offsets(text):
    """(start, end) character offsets of every WordPiece token of the model's own tokenizer."""
    enc = model().tokenizer(text, add_special_tokens=False, return_offsets_mapping=True, truncation=False,
                            verbose=False)
    return [tuple(o) for o in enc["offset_mapping"]]


def token_chunks(text, W, overlap=0):
    """Fixed windows of W model tokens, stepping W - overlap. Returns [(start_char, end_char)]."""
    off = tok_offsets(text)
    step = W - overlap
    out = []
    for i in range(0, len(off), step):
        j = min(i + W, len(off))
        out.append((off[i][0], off[j - 1][1]))
        if j == len(off):
            break
    return out


def char_chunks(text, N, overlap=0):
    step = N - overlap
    out = []
    for i in range(0, len(text), step):
        out.append((i, min(i + N, len(text))))
        if i + N >= len(text):
            break
    return out


def word_chunks(text, N, overlap=0):
    ws = [(m.start(), m.end()) for m in re.finditer(r"\S+", text)]
    step = N - overlap
    out = []
    for i in range(0, len(ws), step):
        j = min(i + N, len(ws))
        out.append((ws[i][0], ws[j - 1][1]))
        if j == len(ws):
            break
    return out


def n_tokens(text):
    return len(tok_offsets(text))


def embed(texts):
    return model().encode(texts, normalize_embeddings=True, batch_size=64, show_progress_bar=False)


def evaluate(chunks_by_doc, docs, gold, ks=(1, 3, 5)):
    """chunks_by_doc: {doc: [(s, e), ...]}; a chunk may also be (s, e, prefix), and then the text that is embedded
    and handed on is the prefix (a heading path, say) followed by the source text from s to e. Rank all chunks of all docs for each question.
    Returns dict of metrics. hit: a retrieved chunk overlaps the answer span; whole: one retrieved chunk
    contains the whole span; cover: the union of the retrieved chunks contains the whole span."""
    flat = [(d, c[0], c[1]) for d, cs in chunks_by_doc.items() for c in cs]
    texts = [(c[2] if len(c) > 2 else "") + docs[d][c[0]:c[1]] for d, cs in chunks_by_doc.items() for c in cs]
    E = embed(texts)
    Q = embed([g["q"] for g in gold])
    S = Q @ E.T
    res = {"n_chunks": len(flat), "mean_tok": float(np.mean([n_tokens(t) for t in texts]))}
    for k in ks:
        hit = whole = cover = 0
        toks = []
        for qi, g in enumerate(gold):
            top = np.argsort(-S[qi])[:k]
            sel = [flat[i] for i in top if flat[i][0] == g["doc"]]
            toks.append(sum(n_tokens(texts[i]) for i in top))
            if any(s < g["end"] and e > g["start"] for _, s, e in sel):
                hit += 1
            if any(s <= g["start"] and e >= g["end"] for _, s, e in sel):
                whole += 1
            # union coverage of the span
            ivs = sorted((max(s, g["start"]), min(e, g["end"])) for _, s, e in sel if s < g["end"] and e > g["start"])
            pos = g["start"]
            for s, e in ivs:
                if s <= pos:
                    pos = max(pos, e)
            if pos >= g["end"]:
                cover += 1
        n = len(gold)
        res[k] = {"hit": hit, "whole": whole, "cover": cover, "tokens": float(np.mean(toks)), "n": n}
    return res


def setup():
    docs = load()
    return docs, spans(docs)
```

The answer spans are not equal. They run from 9 to 61 tokens for 19 of the questions (median 32), and one answer, the five-step build order, is 374 tokens long. That is a fact about real documents: some answers are a phrase and some are a procedure.

### Step 1: how big is the corpus, in whose units?

```python
import tiktoken
from harness import *

docs, gold = setup()
cl100k, o200k = tiktoken.get_encoding("cl100k_base"), tiktoken.get_encoding("o200k_base")
print("model limit:", model().max_seq_length, "tokens;", model().get_embedding_dimension(), "dimensions")
print(f"{'document':16} {'chars':>7} {'words':>6} {'MiniLM':>7} {'cl100k':>7} {'o200k':>7}")
for d, t in docs.items():
    print(f"{d:16} {len(t):7} {len(t.split()):6} {n_tokens(t):7} {len(cl100k.encode(t)):7} {len(o200k.encode(t)):7}")

def inside_word(text, cuts):
    return sum(1 for c in cuts if not text[c - 1].isspace() and not text[c].isspace())

print("\nboundaries that fall between two non-space characters (no whitespace there):")
for d, t in docs.items():
    for name, chunks in [("1000 chars", char_chunks(t, 1000)), ("150 words", word_chunks(t, 150)),
                         ("128 tokens", token_chunks(t, 128))]:
        cuts = [e for s, e in chunks][:-1]
        print(f"  {d:16} {name:11} {inside_word(t, cuts):2} of {len(cuts):2}")

print("\ncharacters per token depends on the text:")
for name, s in [("prose", "The session is an HMAC-signed HttpOnly cookie, so there is no session table."),
                ("shell", "npm run db:migrate:remote && npx wrangler pages deploy dist/"),
                ("Chinese", "会话是一个带有 HMAC 签名的 HttpOnly cookie，因此没有会话表。")]:
    print(f"  {name:8} {len(s):3} chars, {len(s.split()):2} space-separated words, {n_tokens(s):2} MiniLM tokens, "
          f"{len(cl100k.encode(s)):2} cl100k tokens")
```

**Output:**

```text
model limit: 256 tokens; 384 dimensions
document           chars  words  MiniLM  cl100k   o200k
LOCAL-SETUP.md      5442    830    1673    1387    1382
ARCHITECTURE.md    29407   4433    8685    7327    7341

boundaries that fall between two non-space characters (no whitespace there):
  LOCAL-SETUP.md   1000 chars   5 of  5
  LOCAL-SETUP.md   150 words    0 of  5
  LOCAL-SETUP.md   128 tokens   6 of 13
  ARCHITECTURE.md  1000 chars  23 of 29
  ARCHITECTURE.md  150 words    0 of 29
  ARCHITECTURE.md  128 tokens  37 of 67

characters per token depends on the text:
  prose     76 chars, 13 space-separated words, 20 MiniLM tokens, 17 cl100k tokens
  shell     60 chars,  9 space-separated words, 20 MiniLM tokens, 16 cl100k tokens
  Chinese   41 chars,  5 space-separated words, 25 MiniLM tokens, 24 cl100k tokens
```

Three things to notice. The same text is 4,433 words, 7,327 tokens for the OpenAI `cl100k_base` encoding (the one used by `tiktoken` for GPT-3.5 and GPT-4 era models) and 8,685 tokens for the MiniLM tokenizer: each tokenizer counts differently, so a window of "256 tokens" is not portable between models. A window of 150 words never cuts inside a word, but 128 MiniLM tokens do in 6 of 13 boundaries for the short file and 37 of 67 for the long one, and 1,000 characters cut in 5 of 5 and 23 of 29. And characters per token is a property of the text: this prose is 3.8 characters per token (76 characters, 20 tokens), the shell line 3.0, and the Chinese sentence 1.6 (41 characters, 25 tokens), where a character window would be far too generous and a word window would see 5 "words".

### Step 2: sweep the window size

For each size W from 16 to 512 tokens the program cuts both documents with no overlap, embeds every chunk, ranks all chunks for each of the 20 questions, and reports for the top k: how many questions had a retrieved chunk that **touched** the answer span ("hit"), how many had one chunk that contained the **whole** answer, how many had the answer **covered** by the union of the retrieved chunks, and the mean number of tokens handed on.

```python
from harness import *

docs, gold = setup()
print(f"{'W':>4} {'chunks':>6} {'meanTok':>7} | k=1 hit whole | k=3 hit whole cover tokens | k=5 hit whole cover tokens")
for W in (16, 32, 64, 128, 256, 512):
    chunks = {d: token_chunks(t, W) for d, t in docs.items()}
    r = evaluate(chunks, docs, gold, ks=(1, 3, 5))
    a, b, c = r[1], r[3], r[5]
    print(f"{W:4} {r['n_chunks']:6} {r['mean_tok']:7.1f} | {a['hit']:>8} {a['whole']:>4} | "
          f"{b['hit']:>8} {b['whole']:>4} {b['cover']:>5} {b['tokens']:6.0f} | {c['hit']:>8} {c['whole']:>4} {c['cover']:>5} {c['tokens']:6.0f}")

print("\nthe same total budget (about 256 tokens) spent as k chunks of W tokens:")
for W in (32, 64, 128, 256):
    k = 256 // W
    r = evaluate({d: token_chunks(t, W) for d, t in docs.items()}, docs, gold, ks=(k,))[k]
    print(f"  W={W:3} k={k}: touched={r['hit']:2}/20 whole={r['whole']:2}/20 covered={r['cover']:2}/20 tokens handed on={r['tokens']:.0f}")
```

**Output:**

```text
   W chunks meanTok | k=1 hit whole | k=3 hit whole cover tokens | k=5 hit whole cover tokens
  16    648    16.0 |        9    1 |       12    1     1     48 |       13    1     2     80
  32    325    31.9 |        9    2 |       12    2     2     96 |       15    2     3    160
  64    163    63.5 |        8    2 |       14    3     5    192 |       16    4     8    319
 128     82   126.3 |        7    5 |       15   10    10    384 |       16   10    12    640
 256     41   252.6 |        9    9 |       14   13    14    756 |       16   13    15   1266
 512     21   493.2 |        6    5 |       10    9     9   1458 |       13   12    13   2443

the same total budget (about 256 tokens) spent as k chunks of W tokens:
  W= 32 k=8: touched=17/20 whole= 2/20 covered= 3/20 tokens handed on=255
  W= 64 k=4: touched=15/20 whole= 3/20 covered= 6/20 tokens handed on=256
  W=128 k=2: touched=15/20 whole=10/20 covered=10/20 tokens handed on=256
  W=256 k=1: touched= 9/20 whole= 9/20 covered= 9/20 tokens handed on=244
```

Read the k = 3 columns first. "Touched" barely moves: 12, 12, 14, 15, 14 questions of 20 for W from 16 to 256. Retrieval finds the right neighbourhood at every size. "Whole" moves a lot: 1, 2, 3, 10, 13 of 20. At W = 16 or 32 retrieval finds the place and then holds one fragment of the answer. The gap between touched and whole is the damage done by boundaries, and a metric that only asks whether the right page was retrieved cannot see it. At W = 512, whole drops to 9 and touched to 10 although each chunk is large: that is the truncation of Step 3 and the blur of a 493-token chunk.

The second table fixes the budget at about 256 tokens. Eight chunks of 32 touch 17 answers but contain 2 whole. Two chunks of 128 touch 15 and contain 10 whole, and one chunk of 256 touches 9 and contains 9. For this corpus the best use of 256 tokens of evidence was two chunks of 128. A budget of 768 tokens, from `s5_budget.py` below, moves the best size up:

```python
from harness import *

docs, gold = setup()
print("equal budget of about 768 tokens handed to the LLM, whole answers inside one chunk:")
for W, k in [(64, 12), (128, 6), (256, 3), (512, 1)]:
    r = evaluate({d: token_chunks(t, W) for d, t in docs.items()}, docs, gold, ks=(k,))[k]
    print(f"  W={W:3} k={k:2}: whole={r['whole']:2}/20 touched={r['hit']:2}/20 tokens handed on={r['tokens']:.0f}")
```

**Output:**

```text
equal budget of about 768 tokens handed to the LLM, whole answers inside one chunk:
  W= 64 k=12: whole= 5/20 touched=19/20 tokens handed on=765
  W=128 k= 6: whole=11/20 touched=18/20 tokens handed on=768
  W=256 k= 3: whole=13/20 touched=14/20 tokens handed on=756
  W=512 k= 1: whole= 5/20 touched= 6/20 tokens handed on=474
```

With about 768 tokens, W = 256 with k = 3 delivers 13 whole answers, W = 128 with k = 6 delivers 11, W = 64 with k = 12 only 5 although it touches 19 of 20. The last line (W = 512, k = 1) is only 474 tokens and not equal to the others: it is shown because it is what a single large chunk gives. With 20 questions one question is 5 percentage points, so a difference of one or two questions is noise. The shape, whole rising with W up to about 128 to 256 and then falling, is what to trust, and your own documents will move the peak.

### Step 3: what the model does not read

```python
from harness import *

docs, gold = setup()
W = 512
chunks = {d: token_chunks(t, W) for d, t in docs.items()}
flat = [(d, s, e) for d, cs in chunks.items() for s, e in cs]
texts = [docs[d][s:e] for d, s, e in flat]

# 1. is the tail of a 512-token chunk really invisible to the model?
t0 = texts[5]
cut = tok_offsets(t0)[253][1]                      # end of the 254th token: 254 + [CLS] + [SEP] = 256
full, head, junk = embed([t0, t0[:cut], t0[:cut] + " purple elephants banana" * 30])
print(f"chunk of {n_tokens(t0)} tokens; cosine(full, first 254 tokens) = {full @ head:.6f}; "
      f"cosine(full, first 254 + junk tail) = {full @ junk:.6f}")

# 2. where inside its chunk does the answer start, and how well does that chunk rank?
E, Q = embed(texts), embed([g["q"] for g in gold])
S = Q @ E.T
rows = []
for qi, g in enumerate(gold):
    i = next(i for i, (d, s, e) in enumerate(flat) if d == g["doc"] and s <= g["start"] < e)
    d, s, e = flat[i]
    pos = next(k for k, (a, b) in enumerate(tok_offsets(docs[d][s:e])) if b > g["start"] - s)
    rows.append((pos, int((S[qi] > S[qi][i]).sum()) + 1))
for name, sel in [("answer starts in the first 256 tokens", [r for p, r in rows if p < 256]),
                  ("answer starts at token 256 or later ", [r for p, r in rows if p >= 256])]:
    med = f"{np.median(sel):.0f}" if sel else "n/a"
    print(f"{name}: {len(sel):2} questions, median rank of the chunk {med}, in the top 3: {sum(r <= 3 for r in sel)}")
```

**Output:**

```text
chunk of 512 tokens; cosine(full, first 254 tokens) = 1.000000; cosine(full, first 254 + junk tail) = 1.000000
answer starts in the first 256 tokens: 11 questions, median rank of the chunk 2, in the top 3: 8
answer starts at token 256 or later :  9 questions, median rank of the chunk 7, in the top 3: 1
```

The first line is a proof, not an estimate: the embedding of a 512-token chunk and the embedding of its first 254 tokens have cosine 1.000000, and appending a junk tail changes nothing. The second half applies it to the 20 questions with W = 512. For the 11 questions whose answer starts in the first 256 tokens of its chunk, the chunk with the answer ranks 2nd out of 21 at the median and is in the top 3 for 8 of them. For the 9 whose answer starts at token 256 or later, the median rank is 7 and only 1 is in the top 3. The text is in the index, and in the chunk that is returned when something else matches, but the vector was computed without it.

### Step 4: look at a cut

```python
from harness import *

docs, gold = setup()
g = gold[0]
print("question:", g["q"])
print("answer  :", g["answer"].replace("\n", " "))
t = docs[g["doc"]]
chunks = token_chunks(t, 32)
E = embed([t[s:e] for s, e in chunks])
q = embed([g["q"]])[0]
sims = E @ q
order = np.argsort(-sims)
print("\nthe 3 chunks that overlap the answer, with their cosine to the question and their rank among all", len(chunks))
for i, (s, e) in enumerate(chunks):
    if s < g["end"] and e > g["start"]:
        rank = int(np.where(order == i)[0][0]) + 1
        print(f"  chunk {i:3} cos={sims[i]:.3f} rank={rank:3}  {t[s:e]!r}")
```

**Output:**

```text
question: Which port must I use for the frontend so that Google sign-in works locally, and why?
answer  : Use **4173** for the frontend. Google only redirects OAuth back to a URI registered on the client, and `http://localhost:4173/api/auth/callback` is the one registered for local development.

the 3 chunks that overlap the answer, with their cosine to the question and their rank among all 53
  chunk  25 cos=0.640 rank=  1  '## Why the port matters\n\nUse **4173** for the frontend. Google only redirects OAuth back to a URI\nregistered'
  chunk  26 cos=0.423 rank=  3  'on the client, and `http://localhost:4173/api/auth/callback` is the\none registered for local development'
  chunk  27 cos=0.230 rank= 11  '. `SITE_ORIGINS` in `.dev.vars` must\ninclude `http://localhost:4173`.\n\nOn any other'
```

The answer to the port question is split over three chunks of 32 tokens. The first one has the heading, the instruction and half of the explanation, and ranks first with a cosine of 0.640. The second holds the registered URL that is the reason for the port, and ranks 3rd (0.423). The third contains only the closing full stop and a sentence about `SITE_ORIGINS`. A system that takes only the top chunk answers "use 4173" and does not know why. This is the cost of a cut in practice: the answer is partly there, and the part that explains it is in a different chunk.

### Step 5: units at the same size

The same question with three chunkers tuned to the same average of about 128 tokens, at k = 2:

```python
from harness import *

docs, gold = setup()
print(f"{'unit':12} {'chunks':>6} {'meanTok':>7} {'longest':>7} | k=2: touched whole")
for name, fn in [("128 tokens", lambda t: token_chunks(t, 128)), ("430 chars", lambda t: char_chunks(t, 430)),
                 ("65 words", lambda t: word_chunks(t, 65))]:
    chunks = {d: fn(t) for d, t in docs.items()}
    longest = max(n_tokens(docs[d][s:e]) for d, cs in chunks.items() for s, e in cs)
    r = evaluate(chunks, docs, gold, ks=(2,))
    print(f"{name:12} {r['n_chunks']:6} {r['mean_tok']:7.1f} {longest:7} | {r[2]['hit']:>13} {r[2]['whole']:>5}")
```

**Output:**

```text
unit         chunks meanTok longest | k=2: touched whole
128 tokens       82   126.3     128 |            15    10
430 chars        82   127.2     173 |            11     7
65 words         82   126.3     216 |            10     6
```

The three chunkers have the same chunk count (82) and the same mean size, so they spend the same budget. The token window is best on this corpus: 15 touched and 10 whole, against 11 and 7 for characters and 10 and 6 for words. The "longest" column shows part of the difference: the token window has a hard maximum of 128, while the character and word windows have the same average but chunks up to 173 and 216 tokens, so some of them run toward the 256-token limit and some others are short. I did not measure why the longer ones match worse, so treat the cause as a guess. The gap of 3 to 4 questions is larger than I would put down to noise on a single run, but it is still 20 questions: a direction, not a proof.

---

## 6. Going Deeper: What the Model Card and the Studies Say

**Model limits are the model's, not yours.** The model card of all-MiniLM-L6-v2 says that "by default, input text longer than 256 word pieces is truncated" and that "the sequence length was limited to 128 tokens" during training. The configuration agrees: `sentence_bert_config.json` has `max_seq_length` 256 and `config.json` has `max_position_embeddings` 512, so the position table exists up to 512 but the library cuts at 256. Two numbers follow. According to the card, training sequences were limited to 128 tokens, so the model's behaviour at 200 tokens is an extrapolation that you should measure and not assume, and the sweep above is one such measurement. And when you change the embedding model you change the limit: always read it from the model's own files and make the chunker take it as a parameter.

**Index size is arithmetic.** Each vector of this model has 384 float32 values, 1,536 bytes. Our 10,358-token corpus at W = 16 is 648 vectors (about 1.0 MB), at W = 128 it is 82 vectors (126 KB), and at W = 512 it is 21 (32 KB). For a corpus of one million tokens, W = 64 means 15,625 vectors (about 24 MB) and W = 16 means 62,500 vectors (about 96 MB), before any index structure. Small windows multiply storage, the number of nearest-neighbour candidates and the number of boundaries, each linearly.

**Published evaluations measure at token level.** The Chroma research report on evaluating chunking argues for scoring retrieval at the level of tokens instead of documents, with recall (how many relevant tokens were retrieved), precision (how many retrieved tokens were relevant) and a token-wise intersection over union. It compared recursive and token splitters and several semantic chunkers on five corpora, and reported that a recursive splitter at 200 tokens with no overlap was consistently strong, while the 800-token window with 400 overlap (which it names as the default of the OpenAI Assistants API) scored lowest on most efficiency metrics. With the same all-MiniLM-L6-v2 model it reports a token splitter at 250 tokens with 125 overlap reaching the highest recall (82.4), against 77.1 without overlap. Those are its numbers on its corpora, not mine; they agree in direction with the sweep (a few hundred tokens is a good region for a small model) and they put overlap on the table, which is the next-but-one lesson. The next lesson takes up the splitters that respect structure.

**What the language model does with position.** "Lost in the Middle" (Liu et al., 2023) found that language models use information best when it is at the beginning or the end of a long input, and worse in the middle. That is a reason to prefer fewer, well-ordered chunks over a large k of small fragments: a prompt of twelve fragments is a long middle.

**Recall at a fixed k is not a fair comparison.** The sweep makes the point in numbers: W = 512 at k = 3 delivers 1,458 tokens against 192 for W = 64. When you compare chunk sizes, fix the token budget or report both "whole" and "tokens".

---

## 7. Hands-On Lab: Find Your Window

**Goal.** Reproduce the sweep, locate the best window for the corpus, and see for yourself both failures: the cut and the truncation.

### Step 1: set up

Create `corpus/` and `harness.py` as in Section 5, Step 0. Run `python -c "from harness import *; d, g = setup(); print(len(g), 'questions')"`. You should see `20 questions`, and printing `sorted(n_tokens(x['answer']) for x in g)` should give the list `[9, 18, 21, 24, 26, 27, 29, 30, 31, 32, 33, 36, 37, 41, 43, 58, 59, 59, 61, 374]`.

### Step 2: sweep

Run `s2_sweep.py`. Check your k = 3 row for W = 128: touched 15, whole 10, cover 10, 384 tokens. If your numbers differ, check the `sentence-transformers` and `tokenizers` versions first, then the commit of the documents.

### Step 3: find the break

Sizes between 128 and 256 were skipped. Run `s7_between.py` and find the first size at which "whole" at k = 3 is at least 12.

```python
from harness import *

docs, gold = setup()
for W in (128, 192, 224, 256):
    r = evaluate({d: token_chunks(t, W) for d, t in docs.items()}, docs, gold, ks=(3,))[3]
    print(f"W={W}: touched={r['hit']:2} whole={r['whole']:2} covered={r['cover']:2} tokens handed on={r['tokens']:.0f}")
```

**Output:**

```text
W=128: touched=15 whole=10 covered=10 tokens handed on=384
W=192: touched=13 whole=10 covered=11 tokens handed on=548
W=224: touched=13 whole=10 covered=11 tokens handed on=654
W=256: touched=14 whole=13 covered=14 tokens handed on=756
```

Whole stays at 10 for W = 128, 192 and 224 and jumps to 13 at 256, while the tokens handed on grow from 384 to 756. The jump from 10 to 13 is three questions. I did not trace which ones, and that is the point: a 20-question measurement is lumpy, so do not read a smooth curve into it.

### Step 4: the truncation test

Run `s3_truncation.py` (output in Section 5). Then change `W = 512` to `W = 254` and run it again. With 254 tokens there is no tail to lose:

```text
chunk of 254 tokens; cosine(full, first 254 tokens) = 1.000000; cosine(full, first 254 + junk tail) = 1.000000
answer starts in the first 256 tokens: 20 questions, median rank of the chunk 2, in the top 3: 14
answer starts at token 256 or later :  0 questions, median rank of the chunk n/a, in the top 3: 0
```

All 20 answers now start inside the readable part, the median rank of the right chunk is 2, and 14 of the 20 chunks are in the top 3, against 8 of 11 and 1 of 9 in the 512 run.

### Change one thing and predict

Replace `token_chunks(t, 128)` in a copy of the sweep with `char_chunks(t, 430)` (the same mean size). Predict the number of whole answers at k = 2 before you run it.

<details>
<summary>Answer</summary>

7 whole and 11 touched, against 10 and 15 for 128 tokens (see the table in Step 5). The chunk count is the same, 82, but 430 characters are 127 tokens on average with a longest chunk of 173, and code and paths make the character windows uneven; the token window keeps the cut and the boundary on the unit that the embedding model counts. If you predicted "the same", you assumed that average size is the only thing that matters. Part of the effect is a few points of noise, so rerun with a different chunk start (drop the first 17 characters of each document) to see how stable the 3-question gap is.
</details>

### Stretch

Write ten more questions with answer spans on a third document of your own, add them to `GOLD`, and compute a bootstrap interval for "whole at k = 2" at W = 128 by resampling the question set 1,000 times. Does the interval separate 128 from 64? No solution is given: the point is to learn how wide an interval is when n is small.

### What you should have noticed

- Touching the answer is easy at any size; holding all of it is not.
- The best "whole" per token was in the 128 to 256 token region, and moved up as the budget grew.
- Anything beyond 254 tokens of a MiniLM chunk does not exist for the vector.
- Token windows still cut inside URLs and paths; only a structure-aware splitter avoids that.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Two configurations are compared at "recall at 3" and the larger chunks win.</b></summary>

**Situation.** A team compares 128-token and 512-token chunks at top 3 and sees the larger chunks "contain the answer" more often.

**Question.** What is wrong with the comparison and what do you run?

**Answer.** The 512-token configuration hands the language model 1,458 tokens on average at k = 3 and the 128-token one 384, in the sweep above, so the larger chunks win by carrying four times as much text. Run the comparison at equal tokens handed on (a total budget), and report whole answers per 1,000 tokens as well as the count. A pass is a larger configuration that still wins at equal budget; in this corpus it does not, since W = 128 at k = 6 holds 11 whole answers in 768 tokens and W = 512 at k = 1 holds 5 in 474.
</details>

<details>
<summary><b>Checkpoint 2: Chunks are longer than the embedding model reads.</b></summary>

**Situation.** The chunker is set to 384 tokens because "the model supports 512 positions", and the retrieval of facts from the end of a chunk is unreliable.

**Question.** What do you check?

**Answer.** Read `max_seq_length` from the model, not the number of positions, and subtract the two marker tokens. Then assert in the pipeline that every chunk has at most `max_seq_length - 2` tokens, and run the cosine test of Step 3: embed a chunk and its truncated head, and if the cosine is 1.0 the tail is invisible. Pass is zero chunks above the limit. Fail is any chunk above it, and the fix is to lower W, or to pick a model with a longer limit and then re-measure, since a model trained on sequences of 128 tokens may not use a long window well.
</details>

<details>
<summary><b>Checkpoint 3: Retrieval finds the right place and the answer is still wrong.</b></summary>

**Situation.** Users report incomplete answers, while the retrieval log shows that the right section is in the top results.

**Question.** How do you tell a cut answer from a model failure?

**Answer.** With questions that have marked answer spans, count the gap between touched and whole: at W = 32 and k = 3, 12 questions touched the answer but only 2 had one chunk holding all of it, so 10 of 20 answers were found and cut. Log this "split rate" for your gold set. A high split rate with a good touched rate points to the chunker (a larger window, overlap, or a structure-aware splitter). A low split rate with wrong answers points to the prompt or the model. The threshold for acceptable is a judgement for your product; the fact worth checking is that the number exists and that you watch it when you change W.
</details>

---

## Key takeaways

- **Which unit should a window count?** The embedding model's own tokens, because the model's limit is in those tokens: on this corpus 128 tokens gave 10 whole answers at k = 2, against 7 for 430 characters and 6 for 65 words at the same mean size.
- **What is the chance a boundary cuts an answer?** (L-1)/W for an answer of L tokens and a window of W tokens, measured exactly by sliding the grid: 24.2% for a 32-token answer at W = 128.
- **Does a token window keep words whole?** No: 37 of 67 boundaries of a 128-token window fell between two non-space characters, for example inside a URL.
- **What does the model do with a chunk beyond its limit?** It ignores the tail: the cosine of a 512-token chunk with its first 254 tokens was 1.000000, and answers that start after token 256 ranked in the top 3 for 1 of 9 questions against 8 of 11.
- **Why is "recall at k" not enough?** Because it counts touching and ignores the text delivered: at k = 3, touched was 12 to 15 of 20 for every size from 16 to 256 tokens while whole answers went from 1 to 13.
- **Which size is best?** There is no universal one: about 128 tokens for a 256-token budget and about 256 for a 768-token budget on this corpus; measure on your own questions.
- **What should you log?** Touched, whole and tokens handed on, so a cut shows up as a gap between the first two.

## Glossary: terms in one line

- **chunk**: a piece of a document that is embedded and retrieved as one unit, stored with its source offsets.
- **window size (W)**: the number of units (characters, words or tokens) in one chunk.
- **boundary severance**: a chunk boundary falling inside a span, such as an answer, that should have stayed together.
- **max_seq_length**: the number of input positions an embedding model reads, including its two marker tokens.
- **truncation**: the model silently ignoring input past its limit, so those tokens do not influence the vector.
- **answer span**: the character range of the source text that answers a question, used to score retrieval.
- **touched**: a retrieved chunk overlaps the answer span.
- **whole**: a single retrieved chunk contains the entire answer span.
- **evidence budget**: the number of tokens of retrieved text the prompt can carry, which equals k times W.

---

## Further Reading & Sources

All of these were opened for this lesson (2026-12-26).

- [sentence-transformers/all-MiniLM-L6-v2 model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the 256 word-piece truncation, the 128-token training length, the 384 dimensions. The files `sentence_bert_config.json` and `config.json` of the downloaded model were read as well.
- [Evaluating Chunking Strategies for Retrieval (Chroma research)](https://www.trychroma.com/research/evaluating-chunking) - token-level recall, precision and IoU, the recursive and token splitters, the 800/400 default, the MiniLM overlap numbers.
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - performance is best when the relevant information is at the start or end of the input.
- [tiktoken](https://github.com/openai/tiktoken) - the `cl100k_base` and `o200k_base` encodings used for the token counts in Step 1.
- The corpus: `docs/LOCAL-SETUP.md` and `docs/ARCHITECTURE.md` of this repository at commit `81f0cb9d`.

---

## Next

Continue to **[07-chunking-semantic-and-structural](../07-chunking-semantic-and-structural/README.md)** to cut where the document itself has boundaries (headings, paragraphs, sentences, code) and where the meaning changes, and to see what that does to the same 20 questions.
