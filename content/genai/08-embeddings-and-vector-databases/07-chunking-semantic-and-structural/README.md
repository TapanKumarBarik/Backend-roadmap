# Chunking: Semantic, Structural, and Code-Aware Strategies

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Structural Chunking:**
> **Cut where the author already cut, and only guess where the author left no seams.** Headings, paragraphs, list items and syntax-tree nodes are boundaries somebody chose on purpose, and they are free: no model call, no threshold to tune. A window that respects them holds whole answers at a lower token cost than a blind window of the same size. Use embedding-based "semantic" cutting for flat text with no structure, and measure it against the free alternative before you pay for it.

---

After this lesson you can split a Markdown document at its headings without being fooled by `#` lines inside code fences, cut long sections recursively along paragraphs, lines and sentences, put a heading path in front of each chunk, split Python source along its syntax tree, cut text where neighbouring sentences stop resembling each other, and index small child chunks while returning larger parents. Each of these is run on the same 20 questions as lesson 06, so you can read the results as "whole answers per token" against the fixed windows of that lesson.

## 1. The question this lesson answers

Lesson 06 showed that a window which counts tokens and ignores meaning cuts answers: at 128 tokens, 5 of the 20 questions had their answer held whole by the single best chunk, and 10 with two chunks. The documents, however, already say where one idea ends and the next begins. So: when should a chunker follow the document's own structure, when should it look at the meaning of the sentences, what does each approach cost, and does either one actually beat the fixed window on a real corpus, or only look more sophisticated?

---

## 2. Visual Mental Models: Seams, Paths and Parents

### Which seams does the content have?

```mermaid
flowchart TD
    C["Content type"] --> M["Markdown or HTML"]
    C --> P["Source code"]
    C --> F["Flat text or transcript"]
    M -- "headings, paragraphs, list items" --> M2["Section split, breadcrumb path"]
    P -- "functions and classes" --> P2["Syntax tree split"]
    F -- "no seams, so look at meaning" --> F2["Recursive or semantic split"]
```

The decision is made per content type, not per project: a repository of handbooks, source files and call transcripts wants three chunkers behind one interface. Whatever chunker runs, every chunk keeps its start and end offset in the source, exactly as in lesson 06.

### What a structural chunk carries

```mermaid
flowchart TD
    D["Document"] -- "split at headings, ignoring code fences" --> S["Sections with their heading path"]
    S -- "a section longer than W tokens" --> R["Cut recursively: paragraph, line, sentence, space"]
    S -- "a section that fits" --> K["One chunk"]
    R --> K
    K -- "prefix: Architecture > Decisions worth knowing" --> E["Embedded text = path + body"]
```

A section is the unit that a human would call "the part about X". The heading path ("Architecture > Decisions worth knowing") is stored with the chunk and put in front of the text that is embedded, so that a sentence that says "it" or "the build" still sits under its subject.

### Search small, return big

```mermaid
flowchart TD
    Q["Query"] -- "nearest neighbour" --> C["Child chunk: 32 tokens, sharp vector"]
    C -- "parent id" --> P["Parent chunk: a whole section up to 256 tokens"]
    P --> L["Language model reads the parent"]
```

Small chunks have focused vectors but little context, and large chunks give the language model context but have blurred vectors. The parent-child design (also called small-to-big) separates the two jobs: the index holds the children, the prompt receives their parents.

The strategies compared in this lesson, with what each needs:

| Strategy | Boundary comes from | Needs | Typical failure |
|---|---|---|---|
| Recursive | a list of separators, coarse to fine | nothing but text | merges unrelated paragraphs when they fit together |
| Markdown sections | headings | well-formed Markdown | one huge section stays huge; a fence mistaken for a heading |
| Syntax tree | the parser | valid source | code that does not parse; a class larger than the budget |
| Semantic | a drop in similarity between neighbouring sentences | one embedding per sentence, a threshold | a threshold that fits one document and not the next; sentence splitting errors |
| Parent-child | any of the above, twice | two chunk levels, a parent id | storage, and a parent that is too large dilutes the prompt |

---

## 3. Worked Example: A Section Tree, by Arithmetic

> [!NOTE]
> **A constructed scenario, not a real incident.** The section sizes below are made up to make the counting easy. The size of a heading path, about 8 tokens, is measured in Section 5.

**Setup.** A guide has three sections: "Overview" (40 tokens), "Rotate the key" (600 tokens, with a numbered procedure in the middle) and "Roll back" (90 tokens), 730 tokens in all. The window budget is 256 tokens.

**Fixed windows.** The cuts fall at tokens 256 and 512, both inside "Rotate the key". Window 1 holds the whole overview and the first 216 tokens of the rotation section, so its vector blends two topics. Window 2 is the middle of the rotation section and is likely to start in mid-sentence. Window 3 (tokens 512 to 730) holds the last 128 tokens of the rotation section and all 90 tokens of "Roll back", another blend. Three windows, and none of them is "the part about rotating a key".

**Sections first.** "Overview" is one chunk of 40 tokens and "Roll back" one of 90. "Rotate the key" is 600 tokens, so it is cut recursively: first at blank lines (paragraphs), then at line breaks, merged greedily up to 256 tokens. If its paragraphs have lengths 150, 200, 130 and 120, the merge gives 150, then 200 (150 + 200 = 350 would exceed 256), then 130 + 120 = 250. Three chunks of 150, 200 and 250 tokens, each starting at a paragraph. Five chunks, none crossing a heading. Each carries the prefix "Guide > Rotate the key", about 6 to 8 tokens, so the prefix has to be inside the budget: a 256-token window plus a 7-token prefix is 263, and the embedding model in lesson 06 reads only 254.

**What goes wrong, and the fix.** The flaw in this design is a section that is bigger than the budget and has no internal seams (a table, a long code block, a one-line paragraph of 800 tokens). Then the recursive step falls through to the sentence level and finally to spaces, and you are back to a fixed window for that stretch, and the real corpus below has exactly this: the longest section of one document is 2,887 tokens. The fix is to make the fallback visible: log how many chunks came from the last separator level, and treat a high count as a signal to add a better separator (a table-row splitter, say) or to accept the fixed window for that content. The programs in Section 4 show the fence trap and the syntax-tree split on small constructed inputs, and Section 5 measures the rest on the real documents.

---

## 4. Runnable Python Example: Fences and Syntax Trees

Both programs use only the standard library, so the Run button works. Both inputs are **constructed** to be small and to contain the trap.

The first one splits a Markdown guide at its headings. Its bash block contains two lines that start with `#`, which are shell comments. A heading regex that does not know about code fences takes them for headings, so the section tree gets two phantom sections, and the real "Roll back" section ends up filed under the wrong parent.

```python
import re

TOKEN = re.compile(r"\w+|[^\w\s]")          # a word or one punctuation mark: a crude stand-in for a tokenizer

# A CONSTRUCTED mini-document: a guide whose bash block contains lines that start with "#" (shell comments).
DOC = """# Deploy guide

Run the checks before you push.

## Rotate the key

Create the new key, then remove the old one.

```bash
# Create the replacement key
make new-key
# Remove the old key
make drop-old-key
```

## Roll back

Redeploy the previous build.
"""


def headings_naive(text):
    return [m.group(0) for m in re.finditer(r"^#{1,6} .*$", text, flags=re.M)]


def sections(text):
    """Split at headings, but not at '#' lines inside a ``` fence. Returns [(path, body)]."""
    out, stack, fence, buf = [], [], False, []
    def flush():
        if buf and "".join(buf).strip():
            out.append((" > ".join(t for _, t in stack), "".join(buf)))
        buf.clear()
    for line in text.splitlines(keepends=True):
        if line.lstrip().startswith("```"):
            fence = not fence
        h = None if fence else re.match(r"(#{1,6}) +(.*)", line)
        if h:
            flush()
            level = len(h.group(1))
            stack = [x for x in stack if x[0] < level] + [(level, h.group(2).strip())]
        buf.append(line)
    flush()
    return out


print("naive heading regex finds:", headings_naive(DOC))
print("\nfence-aware sections:")
for path, body in sections(DOC):
    n_tokens = len(TOKEN.findall(body))
    print(f"  [{path}] {n_tokens} tokens, first line {body.splitlines()[0]!r}")

# what a naive splitter would do with the same text
naive_paths, stack = [], []
for line in DOC.splitlines():
    m = re.match(r"(#{1,6}) +(.*)", line)
    if m:
        level = len(m.group(1)); stack = [x for x in stack if x[0] < level] + [(level, m.group(2))]
        naive_paths.append(" > ".join(t for _, t in stack))
print("\nsection paths a naive splitter would produce:")
for p in naive_paths:
    print("  ", p)
```

**Output:**

```text
naive heading regex finds: ['# Deploy guide', '## Rotate the key', '# Create the replacement key', '# Remove the old key', '## Roll back']

fence-aware sections:
  [Deploy guide] 10 tokens, first line '# Deploy guide'
  [Deploy guide > Rotate the key] 43 tokens, first line '## Rotate the key'
  [Deploy guide > Roll back] 9 tokens, first line '## Roll back'

section paths a naive splitter would produce:
   Deploy guide
   Deploy guide > Rotate the key
   Create the replacement key
   Remove the old key
   Remove the old key > Roll back
```

The naive regex finds five "headings", two of them the lines `# Create the replacement key` and `# Remove the old key`. The fence-aware splitter finds three sections with the right paths: "Deploy guide", "Deploy guide > Rotate the key" (43 tokens, the whole procedure including its code block) and "Deploy guide > Roll back". The naive path for "Roll back" would have been "Remove the old key > Roll back", a breadcrumb that puts the text in front of the wrong subject in every embedding. The rule is small: track whether you are inside a fence (a line that starts with three backticks toggles it) and look for headings only outside. Real Markdown has more fence forms (`~~~`, indented code, an unclosed fence), so treat this as the minimum.

The second program splits Python source along its syntax tree with the standard `ast` module and compares it with a fixed number of lines.

```python
import ast

# CONSTRUCTED source file, small enough to read. Chunking code by lines cuts functions; chunking by syntax tree does not.
SRC = '''import hashlib

SECRET_LEN = 32


def make_key(user_id: int) -> str:
    """Return a new key for the user."""
    raw = f"{user_id}:{SECRET_LEN}".encode()
    return hashlib.sha256(raw).hexdigest()[:SECRET_LEN]


class KeyStore:
    """Keeps keys in memory."""

    def __init__(self):
        self.keys = {}

    @staticmethod
    def valid(key: str) -> bool:
        return len(key) == SECRET_LEN

    def add(self, user_id: int) -> str:
        key = make_key(user_id)
        self.keys[user_id] = key
        return key
'''
lines = SRC.splitlines()


def first_line(node):
    return min([node.lineno] + [d.lineno for d in node.decorator_list])


def ast_chunks(src, max_lines=10):
    """One chunk per top-level definition, decorators and docstring included. The imports and constants before the first
    definition form a header chunk. A class longer than max_lines is cut into its header and its methods."""
    out, first_def = [], None
    for node in ast.parse(src).body:
        if isinstance(node, (ast.FunctionDef, ast.ClassDef)):
            first_def = first_def or first_line(node)
            if isinstance(node, ast.ClassDef) and node.end_lineno - first_line(node) + 1 > max_lines:
                methods = [m for m in node.body if isinstance(m, ast.FunctionDef)]
                out.append((first_line(node), first_line(methods[0]) - 1, node.name + " (header)"))
                out += [(first_line(m), m.end_lineno, f"{node.name}.{m.name}") for m in methods]
            else:
                out.append((first_line(node), node.end_lineno, node.name))
    return [(1, first_def - 1, "<header>")] + out


def line_chunks(n, window):
    return [(i + 1, min(i + window, n)) for i in range(0, n, window)]


print(f"source: {len(lines)} lines")
defs = []
for node in ast.walk(ast.parse(SRC)):
    if isinstance(node, (ast.FunctionDef, ast.ClassDef)):
        defs.append((node.name, first_line(node), node.end_lineno))
print("definitions (name, first line, last line):", sorted(defs, key=lambda x: x[1]))

for window in (8, 12):
    cuts = [name for name, a, b in defs for s, e in line_chunks(len(lines), window) if a <= e < b]
    print(f"\nfixed {window}-line windows cut inside: {sorted(set(cuts))}")
print("\nAST chunks (top-level definitions):")
for s, e, name in ast_chunks(SRC):
    print(f"  lines {s:2}-{e:2}  {name}")
```

**Output:**

```text
source: 25 lines
definitions (name, first line, last line): [('make_key', 6, 9), ('KeyStore', 12, 25), ('__init__', 15, 16), ('valid', 18, 20), ('add', 22, 25)]

fixed 8-line windows cut inside: ['KeyStore', 'add', 'make_key']

fixed 12-line windows cut inside: ['KeyStore', 'add']

AST chunks (top-level definitions):
  lines  1- 5  <header>
  lines  6- 9  make_key
  lines 12-14  KeyStore (header)
  lines 15-16  KeyStore.__init__
  lines 18-20  KeyStore.valid
  lines 22-25  KeyStore.add
```

A 25-line file with four functions and a class. Windows of 8 lines cut inside `make_key`, `KeyStore` and the method `add`, and windows of 12 lines still cut `KeyStore` and `add`, because a line count knows nothing about where a function ends. The syntax-tree chunker returns a header chunk (imports and constants, lines 1 to 5), `make_key` as one piece and, because `KeyStore` is longer than the 10-line limit, the class header followed by one chunk per method, each of which keeps its decorator (`valid` starts at line 18 with `@staticmethod`; on Python 3.13, which I ran, a decorated definition's own `lineno` is the `def` line, so the code takes the minimum over the decorator lines). Two limits to remember: the parser needs valid source, so a file that does not parse needs a fallback to line windows, and a method chunk loses the class name unless you add it as a prefix, which is the same idea as the heading path for prose.

---

## 5. Practical CLI Workflows: Measure the Seams on a Real Corpus

These ran on this machine on 2026-12-26 with the versions and the corpus of lesson 06 (Python 3.13.14, `sentence-transformers` 6.3.0, the model all-MiniLM-L6-v2, the two documents at commit `81f0cb9d` and the 20 questions with answer spans). They need those libraries, so they are plain blocks. Keep `harness.py` and `corpus/` from lesson 06 in the same folder (lesson 06 Step 0).

### Step 0: the chunkers

Save this as `chunkers.py`. It has the section splitter, the recursive splitter (which counts the model's tokens through the offsets of one tokenizer pass), the breadcrumb option, the sentence splitter, the semantic splitter and the parent-child evaluator.

```python
"""chunkers.py - structure-aware and semantic chunkers for lesson 07. Needs harness.py from lesson 06.
Every chunker returns a list of (start, end) or (start, end, prefix) for one document text."""
import bisect, re
from harness import *


class Counter:
    """Counts the model tokens of any character range of one document, from one tokenizer pass."""
    def __init__(self, text):
        self.off = tok_offsets(text)
        self.starts = [s for s, _ in self.off]

    def count(self, s, e):
        return bisect.bisect_left(self.starts, e) - bisect.bisect_left(self.starts, s)


def sections(text):
    """Split a Markdown text at its headings, ignoring lines inside code fences.
    Returns [(start, end, path)], where path is the list of ancestor headings, the section's own heading last."""
    out, stack, fence, pos = [], [], False, 0
    cur = [0, []]
    for m in re.finditer(r"^.*$", text, flags=re.M):
        line = m.group(0)
        if line.lstrip().startswith("```"):
            fence = not fence
            continue
        h = re.match(r"(#{1,6}) +(.*)", line) if not fence else None
        if h:
            if m.start() > cur[0]:
                out.append((cur[0], m.start(), cur[1]))
            level, title = len(h.group(1)), h.group(2).strip()
            stack = [x for x in stack if x[0] < level] + [(level, title)]
            cur = [m.start(), [t for _, t in stack]]
    out.append((cur[0], len(text), cur[1]))
    return [(s, e, p) for s, e, p in out if text[s:e].strip()]


SEPARATORS = ["\n\n", "\n", ". ", " "]


def recursive_spans(text, s, e, W, count, level=0):
    """Pieces of text[s:e], each at most W tokens where the separators allow it, merged greedily up to W."""
    if count(s, e) <= W or level >= len(SEPARATORS):
        return [(s, e)]
    sep, pieces, pos = SEPARATORS[level], [], s
    while pos < e:
        i = text.find(sep, pos, e)
        j = e if i < 0 else i + len(sep)
        pieces.append((pos, j))
        pos = j
    flat = []
    for a, b in pieces:
        flat += recursive_spans(text, a, b, W, count, level + 1) if count(a, b) > W else [(a, b)]
    merged = []
    for a, b in flat:                      # merge neighbours while they fit
        if merged and count(merged[-1][0], b) <= W:
            merged[-1] = (merged[-1][0], b)
        else:
            merged.append((a, b))
    return merged


def recursive_chunks(text, W):
    c = Counter(text)
    return [(a, b) for a, b in recursive_spans(text, 0, len(text), W, c.count) if text[a:b].strip()]


def markdown_chunks(text, W, breadcrumb=True, merge_small=0):
    """One chunk per section; a section longer than W tokens is cut recursively. The chunk's prefix is its heading path.
    merge_small: sections shorter than this many tokens are joined to the next section of the same chunk run."""
    c = Counter(text)
    out = []
    for s, e, path in sections(text):
        prefix = " > ".join(path) + "\n" if breadcrumb and path else ""
        for a, b in recursive_spans(text, s, e, W, c.count):
            if text[a:b].strip():
                out.append((a, b, prefix))
    return out


SENT = re.compile(r"(?<=[.!?])\s+|\n+")


def sentences(text):
    out, pos = [], 0
    for m in SENT.finditer(text):
        if m.start() > pos:
            out.append((pos, m.start()))
        pos = m.end()
    if pos < len(text):
        out.append((pos, len(text)))
    return [(a, b) for a, b in out if text[a:b].strip()]


def semantic_chunks(text, W, percentile=90, buffer=1):
    """Cut where the cosine distance between neighbouring sentence windows is in the top (100 - percentile) percent,
    then cut any run longer than W tokens at its largest gap. Returns (chunks, distances, sentence list)."""
    sents = sentences(text)
    wins = [text[sents[max(0, i - buffer)][0]:sents[min(len(sents) - 1, i + buffer)][1]] for i in range(len(sents))]
    E = embed(wins)
    dist = 1 - np.sum(E[:-1] * E[1:], axis=1)
    cut_at = dist >= np.percentile(dist, percentile)           # a cut after sentence i
    c = Counter(text)
    runs, start = [], 0
    for i, cut in enumerate(cut_at):
        if cut:
            runs.append((start, i)); start = i + 1
    runs.append((start, len(sents) - 1))
    chunks = []
    for a, b in runs:
        stack = [(a, b)]
        while stack:
            x, y = stack.pop()
            if c.count(sents[x][0], sents[y][1]) > W and y > x:
                k = x + int(np.argmax(dist[x:y]))
                stack += [(k + 1, y), (x, k)]
            else:
                chunks.append((sents[x][0], sents[y][1]))
    chunks.sort()
    return chunks, dist, sents


def covers(s_, e_, g):
    return s_ <= g["start"] and e_ >= g["end"]


def evaluate_parent_child(children, parents, docs, gold, ks=(1, 2, 3)):
    """Rank the small child chunks, hand on the parent chunk of each (distinct parents, best child first).
    children, parents: {doc: [(s, e), ...]}. A child's parent is the parent span that contains its start."""
    flat = [(d, s, e) for d, cs in children.items() for s, e in cs]
    E = embed([docs[d][s:e] for d, s, e in flat])
    Q = embed([g["q"] for g in gold])
    S = Q @ E.T
    res = {}
    for k in ks:
        hit = whole = 0; toks = []
        for qi, g in enumerate(gold):
            got = []
            for i in np.argsort(-S[qi]):
                d, s, e = flat[i]
                p = next(pp for pp in parents[d] if pp[0] <= s < pp[1])
                if (d, p) not in got:
                    got.append((d, p))
                if len(got) == k:
                    break
            toks.append(sum(n_tokens(docs[d][p[0]:p[1]]) for d, p in got))
            sel = [p for d, p in got if d == g["doc"]]
            hit += any(p[0] < g["end"] and p[1] > g["start"] for p in sel)
            whole += any(covers(p[0], p[1], g) for p in sel)
        res[k] = {"hit": int(hit), "whole": int(whole), "tokens": float(np.mean(toks))}
    return res
```

### Step 1: what structure does the corpus have?

```python
import re, statistics as st
from chunkers import *

docs, gold = setup()
for d, t in docs.items():
    c = Counter(t)
    sec = sections(t)
    toks = [c.count(s, e) for s, e, p in sec]
    naive = len(re.findall(r"^#{1,6} ", t, flags=re.M))
    print(f"{d:16} headings: naive regex {naive}, fence-aware {len(sec)} sections; section tokens min/median/max "
          f"{min(toks)}/{int(st.median(toks))}/{max(toks)}; over 254 tokens: {sum(x > 254 for x in toks)}; under 30: {sum(x < 30 for x in toks)}")
t = docs["ARCHITECTURE.md"]
c = Counter(t)
print("\nthe five longest sections of ARCHITECTURE.md:")
for s, e, p in sorted(sections(t), key=lambda x: x[0] - x[1])[:5]:
    print(f"  {c.count(s, e):5} tokens  {' > '.join(p)}")

# a chunk with its breadcrumb: the one that answers 'How long does drawing the share cards take?'
g = next(g for g in gold if "share cards" in g["q"])
for a, b, prefix in markdown_chunks(t, 128):
    if a <= g["start"] < b:
        print("\nchunk that holds the answer, as it is embedded:")
        print(repr(prefix + t[a:b]))
```

**Output:**

```text
LOCAL-SETUP.md   headings: naive regex 12, fence-aware 12 sections; section tokens min/median/max 6/130/285; over 254 tokens: 2; under 30: 1
ARCHITECTURE.md  headings: naive regex 12, fence-aware 12 sections; section tokens min/median/max 56/544/2887; over 254 tokens: 9; under 30: 0

the five longest sections of ARCHITECTURE.md:
   2887 tokens  Architecture > How a page is built and served
   1679 tokens  Architecture > Where to change what
    691 tokens  Architecture > The account side
    668 tokens  Architecture > Practice
    543 tokens  Architecture > Where things are

chunk that holds the answer, as it is embedded:
'Architecture > Decisions worth knowing\n- **Share cards are drawn at build time, in Node,** not by a headless browser and not on request. About 650 cards take 15 to 30 seconds.\n- **An overview is never a placeholder.** `npm run check` fails if a curriculum or track page carries the "not written yet" sentence.\n\n'
```

Both documents have 12 headings, and the naive regex and the fence-aware one agree: in this corpus no `#` line sits inside a fence, so the trap of Section 4 does not bite here. The sections are very uneven. The shorter document has sections from 6 to 285 tokens (median 130), the longer one from 56 to 2,887 (median 544), and 9 of its 12 sections are longer than the 254 tokens the model reads. The two longest, "How a page is built and served" (2,887 tokens) and "Where to change what" (1,679), are a long procedure with its paragraphs and a long table: a section split alone would give a chunk the model cannot read, so a recursive step inside the section is not optional. The last lines show a chunk as it is embedded, with its path in front. The prefix is "Architecture > Decisions worth knowing" followed by a newline.

### Step 2: the same 20 questions, five chunkers

For each window budget (128 and 256 tokens) the program builds fixed windows, recursive chunks, Markdown sections (cut recursively when too long) without a heading path, and the same with it. "Max" is measured on the source text, so it excludes the prefix. It reports touched and whole answers and the tokens handed on at k = 1, 2 and 3.

```python
from chunkers import *

docs, gold = setup()
KS = (1, 2, 3)
print(f"{'strategy':30} {'chunks':>6} {'mean':>5} {'max':>4} | " + " | ".join(f"k={k} touched whole tokens" for k in KS))
def run(name, ch):
    r = evaluate(ch, docs, gold, ks=KS)
    mx = max(n_tokens(docs[d][c[0]:c[1]]) for d, cs in ch.items() for c in cs)
    print(f"{name:30} {r['n_chunks']:6} {r['mean_tok']:5.0f} {mx:4} | " + " | ".join(
        f"{r[k]['hit']:11} {r[k]['whole']:5} {r[k]['tokens']:6.0f}" for k in KS))
for W in (128, 256):
    run(f"fixed {W}", {d: token_chunks(t, W) for d, t in docs.items()})
    run(f"recursive {W}", {d: recursive_chunks(t, W) for d, t in docs.items()})
    run(f"markdown {W}", {d: markdown_chunks(t, W, breadcrumb=False) for d, t in docs.items()})
    run(f"markdown {W} + breadcrumb", {d: markdown_chunks(t, W) for d, t in docs.items()})
```

**Output:**

```text
strategy                       chunks  mean  max | k=1 touched whole tokens | k=2 touched whole tokens | k=3 touched whole tokens
fixed 128                          82   126  128 |           7     5    128 |          15    10    256 |          15    10    384
recursive 128                     105    99  128 |           8     7     98 |          14    13    201 |          15    14    311
markdown 128                      112    92  128 |          11    10    105 |          13    11    205 |          16    14    312
markdown 128 + breadcrumb         112   100  128 |           9     8    110 |          14    12    224 |          16    14    336
fixed 256                          41   253  256 |           9     9    244 |          11    10    500 |          14    13    756
recursive 256                      52   199  256 |           8     8    201 |          12    12    403 |          14    14    611
markdown 256                       62   167  256 |          10    10    174 |          13    13    364 |          14    14    558
markdown 256 + breadcrumb          62   175  256 |           9     9    172 |          13    13    381 |          16    16    585
```

Read two rows against each other. At a budget of 256 tokens (k = 2 chunks of at most 128), fixed windows give 10 whole answers for 256 tokens handed on, recursive chunks 13 for 201 tokens, and Markdown sections 11 for 205. Recursive chunks are shorter on average (99 tokens against 126) because they stop at a paragraph or a line instead of filling the window, so two of them cost 201 tokens and not 256: part of the gain is simply less text. At the larger budget the structure effect is clearer: at k = 3 with a 256-token limit, fixed windows give 13 whole for 756 tokens, Markdown sections with a heading path give 16 for 585. That is three more whole answers from 23 percent fewer tokens: 36.6 tokens per whole answer against 58.2.

The heading path is not a clear winner. At 128 tokens it lowers the k = 1 count (10 to 8) and raises k = 2 (11 to 12); at 256 it changes k = 1 from 10 to 9, leaves k = 2 at 13 and raises k = 3 from 14 to 16. With 20 questions these are inside the noise. It costs about 8 tokens per chunk (mean 92 to 100 at W = 128, 167 to 175 at W = 256), measured. Its case rests on chunks where the subject has been left behind, which only a targeted test would show; none of the 20 questions is built for that. I report it as "not shown to help or to hurt on this set".

### Step 3: semantic chunking, and whether the distances see the structure

The semantic chunker embeds each sentence together with one neighbour on each side (a buffer of 1), takes the cosine distance between consecutive windows, cuts after the distances in the top 10 percent (or 20 percent), and then cuts any run longer than the budget at its biggest gap. The program first asks the question behind the whole idea: do the distances rise at the headings, which are known boundaries?

```python
from chunkers import *

docs, gold = setup()
print("do neighbouring-sentence distances see the headings?")
for d, t in docs.items():
    chunks, dist, sents = semantic_chunks(t, 128)
    starts = {s for s, e, p in sections(t)}
    first = [i + 1 for i in range(len(dist)) if sents[i + 1][0] in starts]     # sentences that open a section
    other = [i for i in range(len(dist)) if (i + 1) not in set(first)]
    top = sum(dist[i - 1] >= np.percentile(dist, 90) for i in first)
    print(f"  {d:16} {len(sents):3} sentences; mean distance at a section opening {np.mean([dist[i - 1] for i in first]):.3f}, "
          f"elsewhere {np.mean(dist[other]):.3f}; {top} of {len(first)} openings are in the top 10% of distances")
t = docs["LOCAL-SETUP.md"]
chunks, dist, sents = semantic_chunks(t, 128)
print("\nthe five largest distances in LOCAL-SETUP.md (what the cut would be between):")
for i in np.argsort(-dist)[:5]:
    a, b = sents[i], sents[i + 1]
    print(f"  {dist[i]:.3f}  {t[a[0]:a[1]][-40:]!r}  |  {t[b[0]:b[1]][:40]!r}")

print(f"\n{'strategy':22} {'chunks':>6} {'mean':>5} {'max':>4} | k=2 touched whole tokens | k=3 touched whole tokens")
for W, pc in [(128, 90), (256, 80), (256, 90)]:
    ch = {d: semantic_chunks(t, W, percentile=pc)[0] for d, t in docs.items()}
    r = evaluate(ch, docs, gold, ks=(2, 3))
    mx = max(n_tokens(docs[d][s:e]) for d, cs in ch.items() for s, e in cs)
    print(f"semantic W={W} p{pc:<9} {r['n_chunks']:6} {r['mean_tok']:5.0f} {mx:4} | " + " | ".join(
        f"{r[k]['hit']:14} {r[k]['whole']:5} {r[k]['tokens']:6.0f}" for k in (2, 3)))
```

**Output:**

```text
do neighbouring-sentence distances see the headings?
  LOCAL-SETUP.md   123 sentences; mean distance at a section opening 0.422, elsewhere 0.243; 4 of 11 openings are in the top 10% of distances
  ARCHITECTURE.md  288 sentences; mean distance at a section opening 0.390, elsewhere 0.238; 7 of 11 openings are in the top 10% of distances

the five largest distances in LOCAL-SETUP.md (what the cut would be between):
  0.874  '```'  |  '### 4.'
  0.761  'un it after adding or renaming a module.'  |  '### 3.'
  0.735  '```'  |  'How the pieces fit together, and where t'
  0.676  'It is'  |  '**gitignored** and must stay that way.'
  0.672  '```'  |  '### 2.'

strategy               chunks  mean  max | k=2 touched whole tokens | k=3 touched whole tokens
semantic W=128 p90           160    65  282 |             12     8    128 |             13     9    194
semantic W=256 p80           111    93  282 |             11     7    216 |             15    11    328
semantic W=256 p90            84   123  282 |             12     9    296 |             14    11    434
```

The signal exists. At the sentences that open a section, the mean distance to the previous window is 0.422 (shorter document) and 0.390 (longer), against 0.243 and 0.238 everywhere else, and 4 of 11 and 7 of 11 section openings are in the top 10 percent of distances. So embeddings do notice topic changes, but they catch only about half of the real ones at this threshold, and they flag others: the five largest distances in the shorter file are at code fences and at fragments such as `### 4.`, because my regex sentence splitter cuts "### 4. `.dev.vars`" after the number. The cause is the crude splitter, not the idea, and it is the usual state of sentence splitting on Markdown.

On retrieval it loses to the free alternative on this corpus. At k = 2, semantic chunks hold 7 to 9 whole answers (touched 11 or 12), where Markdown sections hold 11 to 13 and recursive chunks 12 to 13. The "max" of 282 is a single sentence-like unit longer than the budget that cannot be cut further. The semantic chunker also needs one embedding per sentence window, 411 extra embeddings for these two documents (123 and 288 sentences), before a single chunk is embedded. For documents that have headings, I would not pay for it; for a transcript with no structure it may be the best available seam, and a test like this one on your own transcripts is how to find out.

### Step 4: search small, return big

The index holds the children and the answer to each question is the parent that contains the best children. Parents are the Markdown-section chunks (at most 256 tokens). The first row is the baseline: the parents themselves in the index.

```python
from chunkers import *

docs, gold = setup()
parents = {d: [(a, b) for a, b, _ in markdown_chunks(t, 256, breadcrumb=False)] for d, t in docs.items()}
print(f"{'index of':28} {'k=1 whole':>9} {'k=2 whole':>9} {'k=3 whole':>9} {'tokens at k=1/2/3':>20}")
r = evaluate(parents, docs, gold, ks=(1, 2, 3))
print(f"{'parents (markdown 256)':28} {r[1]['whole']:9} {r[2]['whole']:9} {r[3]['whole']:9} {r[1]['tokens']:7.0f}{r[2]['tokens']:6.0f}{r[3]['tokens']:6.0f}")
for name, kids in [("children of 32 tokens", {d: token_chunks(t, 32) for d, t in docs.items()}),
                   ("children of 64 tokens", {d: token_chunks(t, 64) for d, t in docs.items()}),
                   ("children = sentences", {d: sentences(t) for d, t in docs.items()})]:
    r = evaluate_parent_child(kids, parents, docs, gold)
    print(f"{name + ' -> parent':28} {r[1]['whole']:9} {r[2]['whole']:9} {r[3]['whole']:9} {r[1]['tokens']:7.0f}{r[2]['tokens']:6.0f}{r[3]['tokens']:6.0f}")
```

**Output:**

```text
index of                     k=1 whole k=2 whole k=3 whole    tokens at k=1/2/3
parents (markdown 256)              10        13        14     174   364   558
children of 32 tokens -> parent        12        15        16     202   401   599
children of 64 tokens -> parent         9        12        13     192   376   568
children = sentences -> parent        12        14        16     185   372   565
```

Children of 32 tokens, indexed and mapped to their parents, give 12, 15 and 16 whole answers at k = 1, 2 and 3, against 10, 13 and 14 for the parents alone, for 28 to 41 more tokens (202 against 174 at k = 1). Sentence children do about as well (12, 14, 16, and slightly fewer tokens, 185 at k = 1). Children of 64 tokens do worse than the parents alone (9, 12, 13): the idea is not magic, and a child that is half the size of its parent does not sharpen the vector enough to pay for the extra layer. With 20 questions the +2 is the size of a plausible noise, so read it as consistent across k and not as a proven gain.

### Step 5: does the separator list matter?

LangChain's recursive splitter documents its default separator list as `["\n\n", "\n", " ", ""]` and measures `chunk_size` in characters. My splitter adds a sentence level (`". "`) and counts model tokens. Removing the sentence level:

```python
import chunkers
from chunkers import *

docs, gold = setup()
for name, seps in [("paragraph, line, sentence, space", ["\n\n", "\n", ". ", " "]),
                   ("paragraph, line, space (LangChain default without the empty string)", ["\n\n", "\n", " "])]:
    chunkers.SEPARATORS[:] = seps
    for W in (128, 256):
        ch = {d: recursive_chunks(t, W) for d, t in docs.items()}
        r = evaluate(ch, docs, gold, ks=(2,))
        print(f"{name:70} W={W}: chunks={r['n_chunks']:3} mean={r['mean_tok']:5.1f} k=2 touched={r[2]['hit']:2} whole={r[2]['whole']:2} tokens={r[2]['tokens']:.0f}")
```

**Output:**

```text
paragraph, line, sentence, space                                       W=128: chunks=105 mean= 98.6 k=2 touched=14 whole=13 tokens=201
paragraph, line, sentence, space                                       W=256: chunks= 52 mean=199.2 k=2 touched=12 whole=12 tokens=403
paragraph, line, space (LangChain default without the empty string)    W=128: chunks=104 mean= 99.6 k=2 touched=14 whole=13 tokens=201
paragraph, line, space (LangChain default without the empty string)    W=256: chunks= 52 mean=199.2 k=2 touched=12 whole=12 tokens=403
```

The result is almost the same: 105 chunks against 104 at 128 tokens, and the same whole-answer counts (13 at W = 128, 12 at W = 256). In these documents most pieces are already small enough after the paragraph and line levels, so the sentence level rarely fires. The separator list matters for text with long unbroken paragraphs; on handbooks with short paragraphs, lists and tables, the line level does the work.

---

## 6. Going Deeper: What the Published Recipes and Reports Say

**The semantic splitter is a recipe, not a standard.** The widely copied version comes from Greg Kamradt's "5 Levels of Text Splitting" notebook. It splits the text into sentences with a regex that the author calls quick and easy, combines each sentence with its neighbours (a `buffer_size` of 1 in the example), embeds the combined sentences, takes the distance between consecutive embeddings as one minus the cosine similarity, and treats any distance above the 95th percentile as a break point, which he describes as the only parameter to configure. The program of Section 5 follows the same steps with my own sentence regex and a 90th (or 80th) percentile and all-MiniLM-L6-v2, so its numbers are not those of the notebook.

**A published comparison found the cheap baseline strong and the model-based chunkers better on some metrics.** The Chroma research report that lesson 06 cites compared recursive and token splitters with several semantic chunkers (including one it calls ClusterSemanticChunker and one that asks an LLM to choose the boundaries) on five corpora. It found that recursive splitting at 200 tokens without overlap was consistently strong, that its cluster-based semantic chunker at 200 tokens had the best precision and IoU, and that the LLM-based chunker had the highest recall (91.9) at average efficiency. That is the shape of the trade here: the cheapest method is a strong baseline, and the methods that cost model calls buy a few points on some metrics. The report's data is its own and not comparable to the 20 questions of this lesson.

**Cost accounting.** Fixed, recursive, Markdown and syntax-tree chunkers cost one tokenizer pass. The semantic splitter costs one embedding per sentence window on top of the embeddings of the chunks (411 extra for 411 sentences here against 82 to 112 chunk embeddings), and the LLM-based splitters cost a generation per document. Parent-child costs storage for both levels, though the parents need no vectors: only the children are embedded. For this corpus at 32-token children that is 325 child vectors against 62 parent chunks in the index of Markdown sections, about five times as many vectors at 1,536 bytes each (384 float32 values), roughly 0.5 MB.

**Code is its own case.** A syntax tree gives function and class boundaries for any language with a parser; `tree-sitter` provides parsers for many languages, and the standard `ast` module does it for Python. What the program of Section 4 leaves out is the part that makes code retrieval work in practice: adding the file path and class name as a prefix, and deciding what to do with a 300-line function (split by blocks and repeat the signature). Those are measured on code questions, which this lesson's corpus does not have, so I make no claim about the size of the effect.

**The seam that is missing.** The fence trap showed that a splitter has to know what it is splitting. The same is true of tables (a row cut in half is nonsense), lists (a bullet without its parent bullet), and HTML (tags that open in one chunk and close in another). The general repair is a splitter per format that treats these as atomic or repeats their header, which is how the table in Section 2 should be read.

---

## 7. Hands-On Lab: Split Your Own Document

**Goal.** Reproduce the comparison, then run it on a document you choose, and decide with numbers whether structure beats windows for it.

### Step 1: reproduce

Put `harness.py`, `chunkers.py` and `corpus/` in one folder and run `t1_structure.py`. You should see 12 and 12 sections, medians of 130 and 544 tokens, and the five longest sections of the architecture document (2,887 tokens first).

### Step 2: compare

Run `t2_compare.py`. Find, among the eight rows, the one with the most whole answers at k = 2 and the one with the fewest tokens per whole answer at k = 2 (tokens divided by whole). Are they the same row? At k = 2 the most whole answers is 13, by three rows (recursive 128, Markdown 256 and its breadcrumb variant), and the fewest tokens per whole answer is recursive 128, at 201 / 13 = 15.5.

### Step 3: the fence trap

In `p1.py`, delete the `fence` handling (set `h = re.match(...)` unconditionally) and re-run. How many sections do you get and what is the path of "Roll back"?

```text
fence-aware sections:
  [Deploy guide] 10 tokens, first line '# Deploy guide'
  [Deploy guide > Rotate the key] 20 tokens, first line '## Rotate the key'
  [Create the replacement key] 9 tokens, first line '# Create the replacement key'
  [Remove the old key] 14 tokens, first line '# Remove the old key'
  [Remove the old key > Roll back] 9 tokens, first line '## Roll back'
```

Five sections instead of three, two of them phantom, and the path of "Roll back" starts with "Remove the old key".

### Step 4: your document

Take a Markdown file of your own with at least five headings and write ten questions about it with answer spans, using the format of the `GOLD` list of lesson 06. Run fixed 128, recursive 128 and Markdown 128. Which one wins, at what token cost, and does it agree with the table above?

### Change one thing and predict

In `chunkers.py` change `SEPARATORS` to leave out the sentence level (`". "`). Predict the number of whole answers at k = 2 for recursive chunks of 128 tokens.

<details>
<summary>Answer</summary>

Unchanged at 13 whole and 14 touched, with 104 chunks instead of 105 (Step 5 above). Most pieces are already below the budget after the paragraph and line levels, so removing the sentence level changes one chunk. If you predicted a drop, you assumed that sentence boundaries matter in a corpus of short lines; they would matter in a corpus of long paragraphs.
</details>

### Stretch

Make the heading path earn its place or fail: write five questions whose answer sentence contains only a pronoun for its subject ("It enforces ...", "The build refuses ...") and compare Markdown chunks with and without the breadcrumb on them. No solution is given. Report the counts and say whether five questions can show an effect.

### What you should have noticed

- The free seams (paragraphs, headings) beat blind windows in whole answers per token on this corpus.
- Semantic cutting saw about half of the real boundaries and lost to them on retrieval for 411 extra embeddings.
- A heading path costs about 8 tokens per chunk and was not shown to help on these 20 questions.
- A recursive step inside the sections is not optional: 9 of 12 sections of one document are longer than the model reads.
- Parent-child gave about two more whole answers at every k for about 30 more tokens, but only with children of 32 tokens or sentences.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The section tree has headings that are not in the document.</b></summary>

**Situation.** Breadcrumbs in retrieved chunks include odd entries such as "Create the replacement key" or "Remove the old key", and a later section appears under them.

**Question.** What do you check?

**Answer.** Print the section tree for a few documents that contain code blocks and look for headings that are shell comments, Python comments or YAML. The cause is a heading detector that ignores fences, as in Section 4. Add a test with a document whose code block contains lines starting with `#` and assert the number of sections. Also test an unclosed fence: a missing closing fence turns the rest of the file into one code block, and the check is that the section count is not 1.
</details>

<details>
<summary><b>Checkpoint 2: A semantic chunker gives very uneven chunks on one corpus and good ones on another.</b></summary>

**Situation.** The percentile threshold that gave sensible chunks on transcripts gives 20-token fragments on a manual.

**Question.** Why, and what do you do?

**Answer.** A percentile threshold always cuts a fixed share of the gaps (the top 10 percent here) whatever the text, so it produces fragments on text with many abrupt changes (lists, tables, code) and merges topics on text that changes slowly. In this lesson's run the chunks ranged from a mean of 65 tokens (W = 128, 90th percentile) to 123 (W = 256). The check is the chunk-length histogram per corpus and the whole-answer rate on questions with marked spans; the fix is a minimum size (merge a fragment into its neighbour), a maximum size (as the program has) and a threshold chosen per corpus on a gold set. If a structure-aware splitter is possible, use it.
</details>

<details>
<summary><b>Checkpoint 3: A parent returned to the prompt is large and mostly irrelevant.</b></summary>

**Situation.** With parent-child retrieval, the prompt grows and answers get worse on a corpus whose parents are 1,500-token sections.

**Question.** What is wrong and what do you measure?

**Answer.** The parent must stay within the budget and within what a human would call one passage. In this lesson the parents were capped at 256 tokens, and the returned text at k = 3 was 599 tokens; a parent of 1,500 tokens (the longest sections here have 2,887) multiplies this. Measure the tokens handed on per question and the whole-answer rate at the same k, and cap the parent size (cut long sections into parents recursively, as Section 5 does). Also check that a child's parent is the one that contains it: the evaluator maps each child to the parent span that contains its start.
</details>

---

## Key takeaways

- **Why follow the document's structure?** Because the seams are free and were chosen by the author: at k = 3 with a 256-token limit, Markdown sections with a heading path gave 16 whole answers for 585 tokens against 13 for 756 with fixed windows.
- **Why is the fence check not optional?** A heading regex that ignores code fences takes shell comments for headings: in the constructed guide it found five headings instead of three and filed "Roll back" under "Remove the old key".
- **Is a recursive step needed inside a section split?** Yes: 9 of the 12 sections of the longer document are longer than the 254 tokens the model reads, and one has 2,887 tokens.
- **What does the heading path cost and give?** About 8 tokens per chunk, and on these 20 questions no clear gain or loss (k = 3 at 256: 14 to 16, k = 1 at 128: 10 to 8); its case rests on chunks that lost their subject.
- **Do embedding distances see topic changes?** Yes: 0.42 and 0.39 at section openings against 0.24 elsewhere, but only 4 of 11 and 7 of 11 openings were in the top 10 percent of distances.
- **Should I pay for semantic chunking on structured text?** Not by default: it held 7 to 9 whole answers at k = 2 against 11 to 13 for Markdown sections, and cost 411 extra embeddings.
- **When does search small, return big help?** When the children are sharp and the parents are real passages: 32-token children gave 12, 15, 16 whole answers at k = 1, 2, 3 against 10, 13, 14 for the parents alone, while 64-token children gave 9, 12, 13.
- **How do I chunk code?** Along the syntax tree, keep decorators and the docstring with the function, and cut a long class into its header and methods.

## Glossary: terms in one line

- **recursive splitter**: a chunker that tries coarse separators first (paragraph, line, sentence, space) and falls to finer ones only for pieces that are still too long.
- **breadcrumb**: the path of ancestor headings, for example "Architecture > Decisions worth knowing", stored and prepended to a chunk before it is embedded.
- **section split**: cutting a document at its headings, with a rule that ignores heading-like lines inside code fences.
- **abstract syntax tree (AST)**: the parser's tree of a source file, whose nodes give function and class boundaries.
- **semantic chunking**: cutting where the cosine distance between neighbouring sentence embeddings is large.
- **breakpoint percentile**: the threshold, as a percentile of all neighbour distances, above which a cut is made.
- **buffer**: the number of neighbouring sentences combined with each sentence before it is embedded.
- **parent-child retrieval**: indexing small child chunks but returning the larger parent that contains the best child.
- **atomic unit**: a piece that must not be cut, such as a table row or a code block that fits the budget.

---

## Further Reading & Sources

All of these were opened for this lesson (2026-12-26).

- [LangChain: RecursiveCharacterTextSplitter](https://docs.langchain.com/oss/python/integrations/splitters/recursive_text_splitter) - default separators `["\n\n", "\n", " ", ""]`, chunk size measured in characters.
- [5 Levels of Text Splitting (Greg Kamradt)](https://github.com/FullStackRetrieval-com/RetrievalTutorials/blob/main/tutorials/LevelsOfTextSplitting/5_Levels_Of_Text_Splitting.ipynb) - the semantic-chunking recipe: buffer of neighbouring sentences, distance as one minus cosine, 95th percentile break point (the raw notebook was read).
- [Evaluating Chunking Strategies for Retrieval (Chroma research)](https://www.trychroma.com/research/evaluating-chunking) - recursive, token and semantic chunkers compared on token-level recall, precision and IoU.
- [Python `ast` module](https://docs.python.org/3/library/ast.html) - `lineno`, `end_lineno` and `decorator_list`.
- [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the embedding model used in Section 5.
- The corpus and the questions: lesson 06 of this track, `docs/LOCAL-SETUP.md` and `docs/ARCHITECTURE.md` at commit `81f0cb9d`.

---

## Next

Continue to **[08-chunk-overlap-and-metadata](../08-chunk-overlap-and-metadata/README.md)** to see what repeating a margin between chunks buys, what it costs, and which metadata fields a chunk should carry.
