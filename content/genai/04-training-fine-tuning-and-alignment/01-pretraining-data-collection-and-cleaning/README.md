# Pretraining Data: Collection and Cleaning

> **Difficulty**: Intermediate | **Estimated Time**: 55m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Pretraining Data:**
> **A token you train on is not worth a token you chose.** Raw web text is mostly navigation, boilerplate, code fragments and near-copies of itself, so every serious pipeline does the same four things before tokenizing: extract the text, filter pages with cheap rules or small classifiers, remove duplicates at three levels (document, near-duplicate, line), and set the mixture of sources. The effect is large and measurable: on the 5,000-page raw sample used below, C4-style rules keep 30% of the characters, and the filtered C4 beat the unfiltered one on every downstream score in the T5 paper's own comparison.

---

After this lesson you can describe the stages of a pretraining-data pipeline in order, implement MinHash with locality-sensitive hashing and say what its two parameters do to the chance that two near-copies are caught, apply the C4 and Gopher page filters to real web text and read the counts, explain why deduplication matters more as the pool grows (with a measured curve), and name the choices that the GPT-3, T5, Gopher, Llama 3 and FineWeb papers made and what they found when they tested them.

## 1. The question this lesson answers

Lesson 00 said that pretraining is where nearly all the compute goes. This lesson asks what that compute is spent on. GPT-3 read 300 billion tokens and Llama 3 read 15.6 trillion; none of it was written for a model, and almost none was read by a person before the model saw it. What turns "everything a crawler could download" into a training set, how do you know a cleaning step helped rather than just shrank the data, and what does cleaning cost you?

The honest answer is a pipeline whose individual steps are simple and whose effect is measured by training models. Most of this lesson reproduces those steps on real pages, so that the numbers in the papers become numbers you have seen yourself.

---

## 2. Visual Mental Models: The Funnel and the Net

### The funnel

```mermaid
flowchart TD
    A["Crawl: HTML pages from Common Crawl"] -- "parser keeps the main text" --> B["Plain text per page"]
    B -- "language ID and page rules" --> C["Filtered pages"]
    C -- "URL, near-duplicate and line dedup" --> D["Distinct text"]
    D -- "classifiers and source weights" --> E["Mixture to tokenize and train on"]
```

Reading down the funnel with the numbers each paper gives:

- **Crawl and extraction.** Common Crawl is a public archive of web crawls, published as monthly snapshots. GPT-3's filtered web text came from 41 monthly shards covering 2016 to 2019, "45TB of compressed plaintext before filtering and 570GB after filtering". Extraction quality matters: Llama 3's paper reports a custom HTML parser tuned for boilerplate removal and says that removing Markdown markers helped a model trained mostly on web text.
- **Page filters.** Rules about length, punctuation, letters and repeated lines (Section 4), or small classifiers trained to recognise "text that looks like Wikipedia or a book". The T5 paper's C4 went from 6.1 TB unfiltered to 745 GB.
- **Deduplication.** Three levels, from cheap to expensive: exact URL, near-duplicate documents (MinHash, below), and repeated lines.
- **Mixture.** The pool is not sampled in proportion to its size. GPT-3 drew from Common Crawl, WebText2, two book corpora and Wikipedia with different weights; Llama 3's final mix was about 50% general knowledge, 25% mathematical and reasoning tokens, 17% code and 8% multilingual.

### The net: how MinHash and bands catch near-copies

A page is a set of **shingles**: every run of $k$ consecutive words (here $k = 5$). Two pages are near-copies when the overlap of their shingle sets, the **Jaccard similarity** $J = |A \cap B| / |A \cup B|$, is high. Comparing every pair of pages is quadratic, which is impossible for billions of pages. MinHash and LSH make it linear:

```mermaid
flowchart TD
    P["Page: set of 5-word shingles"] -- "112 hash functions, keep the minimum of each" --> S["Signature: 112 numbers"]
    S -- "cut into 14 bands of 8 numbers" --> K["14 band keys"]
    K -- "any band key equal to another page's" --> C["Candidate pair: near-copy"]
```

The key fact is that for one hash function the chance that two pages have the same minimum equals their Jaccard similarity $J$. So the signature agreement estimates $J$. A band of $r = 8$ numbers all matching has probability $J^8$; at least one of $b = 14$ bands matching has probability $1 - (1 - J^8)^{14}$, an S-shaped curve that is close to 0 for dissimilar pages and close to 1 for near-copies. The FineWeb paper uses exactly these numbers (112 hashes in 14 buckets of 8, targeting documents at least 75% similar), and the program in Section 4 builds it from scratch.

---

## 3. Worked Example: What Does a Near-Copy Look Like to a Shingle?

> [!NOTE]
> **A constructed scenario, not a real incident.** The two pages are made of placeholder words `w0` to `w99`. No real site, number of crawled copies or cost is claimed; the numbers are computed by the program below.

**Setup.** A page has 100 distinct words. With 5-word shingles it has $100 - 5 + 1 = 96$ shingles. Now make a copy of the page and change one word in the middle. Every shingle that contained that word changes, and a word sits inside 5 different shingles, so 5 of the 96 shingles are new. The two pages share 91 shingles and together hold 101 distinct ones, so $J = 91/101 = 0.901$.

**More edits.** Each further changed word, if far enough away, costs 5 more shingles. The table shows what that does to $J$ and to the chance that the 14 x 8 banding flags the pair:

```python
# How many changed words does it take to push two 100-word pages below the 0.75 target?
BANDS, ROWS, K = 14, 8, 5
words = [f"w{i}" for i in range(100)]                       # 100 distinct words
def shingles(ws):
    return {tuple(ws[i:i + K]) for i in range(len(ws) - K + 1)}
def jaccard(a, b):
    return len(a & b) / len(a | b)
def candidate_probability(s):
    return 1 - (1 - s ** ROWS) ** BANDS

base = shingles(words)
print(f"100 words give {len(base)} five-word shingles")
print(f"{'words changed':>13} {'true Jaccard':>13} {'P(candidate)':>13}")
for changed in (0, 1, 2, 3, 5, 8, 12):
    page = list(words)
    for j in range(changed):
        page[8 + j * 8] = f"x{j}"                             # spread the edits 8 positions apart
    s = jaccard(base, shingles(page))
    print(f"{changed:>13} {s:>13.3f} {candidate_probability(s):>13.4f}")

print()
print("S-curve of the 14 x 8 banding:")
for s in (0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 0.95):
    print(f"  true similarity {s:.2f} -> chance of becoming a candidate pair {candidate_probability(s):.4f}")
```

**Output:**

```text
100 words give 96 five-word shingles
words changed  true Jaccard  P(candidate)
            0         1.000        1.0000
            1         0.901        0.9997
            2         0.811        0.9456
            3         0.730        0.6907
            5         0.587        0.1797
            8         0.412        0.0115
           12         0.239        0.0001

S-curve of the 14 x 8 banding:
  true similarity 0.50 -> chance of becoming a candidate pair 0.0533
  true similarity 0.60 -> chance of becoming a candidate pair 0.2111
  true similarity 0.70 -> chance of becoming a candidate pair 0.5645
  true similarity 0.75 -> chance of becoming a candidate pair 0.7716
  true similarity 0.80 -> chance of becoming a candidate pair 0.9235
  true similarity 0.90 -> chance of becoming a candidate pair 0.9996
  true similarity 0.95 -> chance of becoming a candidate pair 1.0000
```

Reading the table: one changed word in a hundred is caught almost surely (0.9997). Three changed words push the pair to $J = 0.730$, just under the 0.75 target, and the chance of being flagged is already down to 69%. Eight changed words give 1% and twelve give 0.01%. The banding is a threshold with a soft edge: pages that are "mostly the same" are removed, pages that share a long passage but differ elsewhere are kept. That is a design choice, not a defect. A page that quotes a long passage from another page has a low overall $J$ and survives this stage, which is one reason pipelines add line-level and substring dedup after it.

**What goes wrong, and the fix.** The flaw is assuming that "deduplicated" means "no repeated text". Document-level MinHash at 0.75 leaves behind any text that appears inside different documents (a licence paragraph, a quoted article, a cookie banner). The check that does not catch it: counting identical documents, which found 15 in the raw 5,000-page sample while 29.2% of its (page, line) pairs were repeated lines. The checks that do: a line-level count (Section 5, step 5) and a substring search on a sample.

---

## 4. Runnable Python Example: MinHash, Page Rules and Source Mixtures

All three programs use only the standard library, so the Run button on them works in your browser. Outputs were pasted from runs.

### Program 1: MinHash and LSH from scratch (`minhash_lsh.py`)

For each of five edit rates, the program makes 30 pairs of 80-word pages (an original and a copy with that fraction of words replaced), computes the true 5-word Jaccard similarity, the MinHash estimate from 112 hashes, whether the 14 x 8 banding flags the pair, and what the formula $1 - (1 - J^8)^{14}$ predicts.

```python
import random, zlib

NUM_HASH, BANDS, ROWS = 112, 14, 8              # FineWeb's setting: 14 buckets of 8 hashes
P = (1 << 61) - 1                               # a Mersenne prime for the hash family
rng = random.Random(0)
A = [rng.randrange(1, P) for _ in range(NUM_HASH)]
B = [rng.randrange(0, P) for _ in range(NUM_HASH)]

def shingles(words, k=5):
    return {zlib.crc32(" ".join(words[i:i + k]).encode()) for i in range(len(words) - k + 1)}

def signature(sh):
    return [min((a * x + b) % P for x in sh) for a, b in zip(A, B)]

def jaccard(s, t):
    return len(s & t) / len(s | t)

def candidate(sig1, sig2):
    """Two documents become a candidate pair if ANY band of ROWS hashes matches exactly."""
    return any(sig1[i * ROWS:(i + 1) * ROWS] == sig2[i * ROWS:(i + 1) * ROWS] for i in range(BANDS))

def formula(s):
    return 1 - (1 - s ** ROWS) ** BANDS

VOCAB = [f"w{i}" for i in range(3000)]
def edit(words, rate, rnd):
    return [rnd.choice(VOCAB) if rnd.random() < rate else w for w in words]

print(f"{NUM_HASH} hashes = {BANDS} bands x {ROWS} rows; rule of thumb threshold (1/b)^(1/r) = {(1 / BANDS) ** (1 / ROWS):.3f}")
print(f"{'edit rate':>9} {'true J':>7} {'MinHash J':>10} {'candidates':>11} {'formula':>8}")
rnd = random.Random(1)
for rate in (0.02, 0.05, 0.10, 0.20, 0.35):
    tj = mj = cand = fm = 0.0
    TR = 30
    for _ in range(TR):
        doc = [rnd.choice(VOCAB) for _ in range(80)]
        other = edit(doc, rate, rnd)
        s, t = shingles(doc), shingles(other)
        sa, sb = signature(s), signature(t)
        j = jaccard(s, t)
        tj += j; fm += formula(j)
        mj += sum(x == y for x, y in zip(sa, sb)) / NUM_HASH
        cand += candidate(sa, sb)
    print(f"{rate:>9.2f} {tj / TR:>7.3f} {mj / TR:>10.3f} {cand / TR:>11.2f} {fm / TR:>8.2f}")
```

**Output:**

```text
112 hashes = 14 bands x 8 rows; rule of thumb threshold (1/b)^(1/r) = 0.719
edit rate  true J  MinHash J  candidates  formula
     0.02   0.817      0.819        0.87     0.82
     0.05   0.669      0.665        0.40     0.47
     0.10   0.437      0.436        0.13     0.11
     0.20   0.200      0.198        0.00     0.00
     0.35   0.065      0.065        0.00     0.00
```

The MinHash column tracks the true similarity to within 0.004 on average (0.817 against 0.819, 0.437 against 0.436). The candidate column follows the formula: 87% at $J \approx 0.82$ (formula 82%), 40% at 0.67 (formula 47%), 13% at 0.44 (formula 11%) and none below. With only 30 pairs per row, each cell is accurate to roughly 8 percentage points, so the agreement is as good as the sample allows.

### Program 2: the C4 and Gopher page rules (`rules.py`)

The two functions below implement rules as the papers list them. `c4_page` follows the T5 paper's Section 2.2 (lines must end in terminal punctuation and have at least 5 words, lines with "javascript" or policy strings are dropped, pages with "lorem ipsum" or a curly bracket are dropped, pages need at least 3 sentences) but not the bad-words list or the language detector, which would need downloads. `gopher_page` follows the Gopher paper's list: 50 to 100,000 words, mean word length 3 to 10, symbol-to-word ratio at most 0.1 for hash and ellipsis, at most 90% bullet lines and at most 30% ellipsis lines, at least 80% of words containing a letter, and at least two of eight stop words. The sentence count is a regular expression, so it is approximate. The demonstration pages are constructed.

```python
import re

STOP = {"the", "be", "to", "of", "and", "that", "have", "with"}
POLICY = ("terms of use", "privacy policy", "cookie policy", "uses cookies", "use of cookies", "use cookies")

def c4_page(text):
    """C4-style cleaning (Raffel et al., 2020, section 2.2), without the bad-words list and language detector.
    Returns the cleaned text, or None if the whole page is dropped, plus the reason."""
    low = text.lower()
    if "lorem ipsum" in low:
        return None, "lorem ipsum"
    if "{" in text:
        return None, "curly bracket"
    kept = []
    for line in text.split("\n"):
        line = line.strip()
        if not line.endswith((".", "!", "?", '"', "\u201d")):
            continue                                   # only lines ending in terminal punctuation
        if len(line.split()) < 5:
            continue                                   # only lines with at least 5 words
        l = line.lower()
        if "javascript" in l or any(p in l for p in POLICY):
            continue
        kept.append(line)
    sentences = len(re.findall(r'[.!?]["\u201d]?(?:\s|$)', " ".join(kept)))   # a rough sentence count
    if sentences < 3:
        return None, "fewer than 3 sentences kept"
    return "\n".join(kept), "kept"

def gopher_page(text):
    """Gopher quality rules (Rae et al., 2021, appendix on MassiveWeb), as listed in the text of the paper.
    Returns (ok, reason)."""
    words = text.split()
    n = len(words)
    if not 50 <= n <= 100_000:
        return False, "word count outside 50..100,000"
    mean_len = sum(len(w) for w in words) / n
    if not 3 <= mean_len <= 10:
        return False, "mean word length outside 3..10"
    if text.count("#") / n > 0.1 or (text.count("...") + text.count("\u2026")) / n > 0.1:
        return False, "symbol-to-word ratio above 0.1"
    lines = [l for l in text.split("\n") if l.strip()]
    if lines:
        bullets = sum(l.lstrip().startswith(("\u2022", "-", "*")) for l in lines) / len(lines)
        ellips = sum(l.rstrip().endswith(("...", "\u2026")) for l in lines) / len(lines)
        if bullets > 0.9:
            return False, "more than 90% of lines are bullets"
        if ellips > 0.3:
            return False, "more than 30% of lines end in an ellipsis"
    if sum(any(c.isalpha() for c in w) for w in words) / n < 0.8:
        return False, "under 80% of words contain a letter"
    if len(STOP & {w.lower() for w in words}) < 2:
        return False, "fewer than 2 stop words"
    return True, "ok"


ARTICLE = ("The city council voted on Tuesday to extend the bus network to the eastern districts.\n"
           "Residents have asked for a direct route to the hospital for several years.\n"
           "The new line will run every twenty minutes and will connect with the existing tram stops.\n"
           "Officials said the work would begin in the spring and that fares would not change.\n"
           "A public meeting to discuss the timetable will be held at the library next month.")
MENU = "Home\nAbout\nContact Us\nSearch\nPrivacy Policy\nLogin"
CODE = "function f(x) { return x + 1; }\nvar y = f(2);\nThis page needs JavaScript to run correctly."
LOREM = "Lorem ipsum dolor sit amet, consectetur adipiscing elit.\nSed do eiusmod tempor incididunt ut labore et dolore.\nUt enim ad minim veniam, quis nostrud exercitation."
CAPTIONS = ("Photo of the harbour at dawn\nA fishing boat leaving the port\nMore pictures from the festival\n"
            "Click here to see the gallery\nShare this post with your friends")

print("C4-style rules on short pages")
for name, text in [("article", ARTICLE), ("menu", MENU), ("code", CODE), ("lorem", LOREM), ("captions", CAPTIONS)]:
    cleaned, why = c4_page(text)
    verdict = f"keep, {len(cleaned.splitlines())} of {len(text.splitlines())} lines" if cleaned else f"drop: {why}"
    print(f"  {name:<9} {verdict}")

# Pages long enough (60+ words) to reach the other Gopher-style rules
words = "river stone market window garden bridge letter winter engine candle".split()
LONG = {
    "plain prose":    " ".join(["the", "river", "and", "the", "market"] * 14),
    "numbers table":  " ".join(str(1000 + i) for i in range(70)),
    "long tokens":    " ".join("https://example.org/a/very/long/path/%d" % i for i in range(60)),
    "no stop words":  " ".join(words * 7),
    "ellipsis lines": "\n".join("read more about this story today and see the full list of things ..." for _ in range(8)),
}
print("Gopher-style rules on pages of 60+ words")
for name, text in LONG.items():
    ok, why = gopher_page(text)
    print(f"  {name:<15} {'keep' if ok else 'drop: ' + why}")
```

**Output:**

```text
C4-style rules on short pages
  article   keep, 5 of 5 lines
  menu      drop: fewer than 3 sentences kept
  code      drop: curly bracket
  lorem     drop: lorem ipsum
  captions  drop: fewer than 3 sentences kept
Gopher-style rules on pages of 60+ words
  plain prose     keep
  numbers table   drop: under 80% of words contain a letter
  long tokens     drop: mean word length outside 3..10
  no stop words   drop: fewer than 2 stop words
  ellipsis lines  drop: more than 30% of lines end in an ellipsis
```

Each rule catches one family of junk: menus and captions have too few full sentences, code pages have braces, placeholder text has "lorem ipsum", a table of numbers has too few real words, a page of URLs has an absurd mean word length, a page of nouns has no function words, a teaser list is all ellipses.

### Program 3: source mixtures in numbers (`mix.py`)

The GPT-3 paper's Table 2.2 gives the size of each source, its "weight in training mix" (a share of *examples* drawn, not of tokens) and the epochs that resulted. The program turns these into tokens drawn, so you can see how unevenly the sources are used.

```python
# GPT-3's data mix (Brown et al. 2020, Table 2.2): weights are shares of EXAMPLES drawn, epochs are what the paper prints
TRAIN_TOKENS = 300e9
GPT3 = [("Common Crawl (filtered)", 410e9, 0.60, 0.44), ("WebText2", 19e9, 0.22, 2.9), ("Books1", 12e9, 0.08, 1.9),
        ("Books2", 55e9, 0.08, 0.43), ("Wikipedia", 3e9, 0.03, 3.4)]
print(f"{'source':<24}{'size':>7}{'weight':>8}{'epochs':>8}{'tokens drawn':>14}{'token share':>13}")
for name, tokens, weight, epochs in GPT3:
    drawn = epochs * tokens
    print(f"{name:<24}{tokens / 1e9:>6.0f}B{weight:>8.0%}{epochs:>8.2f}{drawn / 1e9:>13.0f}B{drawn / TRAIN_TOKENS:>13.1%}")
print(f"sum of printed weights {sum(w for _, _, w, _ in GPT3):.0%}; tokens drawn {sum(e * t for _, t, _, e in GPT3) / 1e9:.0f}B of {TRAIN_TOKENS / 1e9:.0f}B")

print()
raw_tb, kept_gb = 45, 570        # the paper: 45 TB compressed plaintext before filtering, 570 GB after
print(f"GPT-3 Common Crawl: {raw_tb} TB before filtering -> {kept_gb} GB after = {100 * kept_gb / (raw_tb * 1000):.2f}% of the bytes kept")
c4_raw, c4_clean = 6.1e3, 745     # T5 paper: unfiltered C4 6.1 TB, C4 745 GB
print(f"T5 paper: unfiltered C4 {c4_raw / 1e3:.1f} TB -> C4 {c4_clean} GB = {100 * c4_clean / c4_raw:.1f}% of the bytes kept")

print()
LLAMA3 = {"general knowledge": 50, "maths and reasoning": 25, "code": 17, "multilingual": 8}
total = 15.6e12
for k, v in LLAMA3.items():
    print(f"Llama 3 mix: {k:<20}{v:>3}%  = about {total * v / 100 / 1e12:.2f}T of {total / 1e12:.1f}T tokens")
```

**Output:**

```text
source                     size  weight  epochs  tokens drawn  token share
Common Crawl (filtered)    410B     60%    0.44          180B        60.1%
WebText2                    19B     22%    2.90           55B        18.4%
Books1                      12B      8%    1.90           23B         7.6%
Books2                      55B      8%    0.43           24B         7.9%
Wikipedia                    3B      3%    3.40           10B         3.4%
sum of printed weights 101%; tokens drawn 292B of 300B

GPT-3 Common Crawl: 45 TB before filtering -> 570 GB after = 1.27% of the bytes kept
T5 paper: unfiltered C4 6.1 TB -> C4 745 GB = 12.2% of the bytes kept

Llama 3 mix: general knowledge    50%  = about 7.80T of 15.6T tokens
Llama 3 mix: maths and reasoning  25%  = about 3.90T of 15.6T tokens
Llama 3 mix: code                 17%  = about 2.65T of 15.6T tokens
Llama 3 mix: multilingual          8%  = about 1.25T of 15.6T tokens
```

GPT-3 saw its filtered web text less than once (0.44 epochs) but its Wikipedia about 3.4 times, and its WebText2 about 2.9 times. The weights are shares of examples, which is why WebText2's printed weight (22%) is larger than its token share (18.4%): its documents are shorter than the average. A 0.44-epoch source never repeats; a 3.4-epoch source is a small, trusted source deliberately read several times, which the paper describes as accepting "a small amount of overfitting in exchange for higher quality training data". The byte reductions are also worth noting: only 1.27% of GPT-3's raw Common Crawl bytes and 12.2% of the unfiltered C4 bytes survived filtering.

---

## 5. Practical CLI Workflows: The Same Rules on Real Pages

These steps were run on this machine on 2026-12-24 with Python 3.13, `datasets` 5.2.0 and `numpy` 2.5.5, on CPU. They use two real samples, each the first 5,000 documents of a public dataset: `allenai/c4` in its **noclean** form (the C4 text before the filtering of the T5 paper, one shard of English web text) and `HuggingFaceFW/fineweb` (the 10-billion-token sample of FineWeb, which has already been filtered and deduplicated). Neither sample is random: they are the start of one shard and the start of one sample, and FineWeb's sample mixes eight crawls. Treat every percentage below as describing these 5,000 pages, not the web.

### Step 1: download and describe the samples

This block is plain (it needs the `datasets` library and the network); the descriptive program after it needs only the standard library.

```python
import json
from datasets import load_dataset

def take(ds, keys, n=5000):
    rows = []
    for i, r in enumerate(ds):
        rows.append({k: str(r[k]) for k in keys})
        if i + 1 >= n:
            break
    return rows

# a filtered and deduplicated web corpus (FineWeb, 10-billion-token sample), first 5,000 documents
fw = load_dataset("HuggingFaceFW/fineweb", name="sample-10BT", split="train", streaming=True)
json.dump(take(fw, ("url", "text", "dump")), open("fineweb5k.json", "w"))

# the unfiltered C4 text (the "noclean" files), first 5,000 documents of the first shard
c4 = load_dataset("allenai/c4", data_files={"train": "en.noclean/c4-train.00000-of-07168.json.gz"},
                  split="train", streaming=True)
json.dump(take(c4, ("url", "text")), open("c4noclean5k.json", "w"))
```

```bash
python - <<'PY'
import json, collections
for name in ("c4noclean5k.json", "fineweb5k.json"):
    docs = json.load(open(name, encoding="utf8"))
    lens = sorted(len(d["text"]) for d in docs)
    print(f"{name}: {len(docs)} docs, {sum(lens):,} characters, median {lens[len(lens) // 2]:,}, "
          f"mean {sum(lens) // len(lens):,}, shortest {lens[0]:,}, longest {lens[-1]:,}")
    if "dump" in docs[0]:
        c = collections.Counter(d["dump"] for d in docs)
        print("  crawl dumps in the sample:", len(c), "->", ", ".join(f"{k} ({v})" for k, v in sorted(c.items())))
PY
```

**Output:**

```text
c4noclean5k.json: 5000 docs, 31,986,459 characters, median 3,457, mean 6,397, shortest 10, longest 184,594
fineweb5k.json: 5000 docs, 15,132,101 characters, median 1,732, mean 3,026, shortest 136, longest 116,723
  crawl dumps in the sample: 8 -> CC-MAIN-2013-20 (704), CC-MAIN-2015-14 (731), CC-MAIN-2016-30 (646), CC-MAIN-2017-34 (779), CC-MAIN-2018-34 (531), CC-MAIN-2019-35 (622), CC-MAIN-2020-45 (416), CC-MAIN-2022-21 (571)
```

The raw pages are twice as long as FineWeb's (mean 6,397 characters against 3,026) and include 10-character pages. That already tells you something: cleaning is mostly removing material, and what it removes is disproportionately long (navigation, comment threads, listings).

### Step 2: apply the rules and count

`rules.py` is the first part of Program 2 (the two functions) saved as a module, so `from rules import ...` works.

```bash
python - <<'PY'
import json, collections, sys
sys.path.insert(0, ".")
from rules import c4_page, gopher_page
for name in ("c4noclean5k.json", "fineweb5k.json"):
    docs = json.load(open(name, encoding="utf8"))
    n = len(docs); chars = sum(len(d["text"]) for d in docs)
    c4_reasons = collections.Counter(); g_reasons = collections.Counter()
    c4_kept_chars = 0
    for d in docs:
        out, why = c4_page(d["text"]); c4_reasons[why] += 1
        if out is not None: c4_kept_chars += len(out)
        ok, why2 = gopher_page(d["text"]); g_reasons[why2] += 1
    print(f"== {name}: {n} docs, {chars:,} characters")
    print("  C4-style:", dict(c4_reasons), f"-> chars kept {c4_kept_chars:,} ({100*c4_kept_chars/chars:.1f}%)")
    print("  Gopher-style:", dict(g_reasons))
PY
```

**Output:**

```text
== c4noclean5k.json: 5000 docs, 31,986,459 characters
  C4-style: {'kept': 3399, 'fewer than 3 sentences kept': 1197, 'curly bracket': 400, 'lorem ipsum': 4} -> chars kept 9,631,312 (30.1%)
  Gopher-style: {'ok': 4073, 'under 80% of words contain a letter': 463, 'word count outside 50..100,000': 217, 'fewer than 2 stop words': 152, 'symbol-to-word ratio above 0.1': 17, 'more than 30% of lines end in an ellipsis': 10, 'mean word length outside 3..10': 68}
== fineweb5k.json: 5000 docs, 15,132,101 characters
  C4-style: {'kept': 4793, 'fewer than 3 sentences kept': 207} -> chars kept 12,532,940 (82.8%)
  Gopher-style: {'ok': 4909, 'under 80% of words contain a letter': 12, 'word count outside 50..100,000': 43, 'more than 30% of lines end in an ellipsis': 23, 'more than 90% of lines are bullets': 6, 'fewer than 2 stop words': 7}
```

On the raw sample the C4-style rules drop 1,601 of 5,000 pages (32%): 1,197 for having fewer than three sentences after line filtering, 400 for containing a curly bracket and 4 for placeholder text. More important is what happens inside the pages that stay: only 30.1% of the characters survive, because terminal-punctuation and five-word line rules throw away most of the lines of every page. The Gopher-style rules drop 927 pages (18.5%); the largest group, 463, has fewer than 80% of its words containing a letter. On the FineWeb sample the same rules keep 82.8% of the characters and 98.2% of the pages under Gopher's rules: FineWeb has already done much of this work with its own filters.

Two cautions about reading these numbers. First, the FineWeb paper measured the individual C4 filters on a crawl of its own and found that the terminal-punctuation rule alone removed about 30% of tokens and gave the biggest single gain, while the curly-bracket rule removed 2.8% of tokens and the lorem-ipsum, JavaScript and policy rules under 0.5% each; the 400 curly-bracket pages here (8% of pages) are a larger share than that, which is unsurprising for a sample that has had no extraction filtering at all, though this lesson did not test why. Second, a rule that is right for prose is wrong for code: the curly bracket rule would delete almost every page of source code, which is why Llama 3 builds separate extraction and filtering pipelines for code and mathematics.

### Step 3: duplicates, near-duplicates, repeated lines

This step uses `numpy` for the signatures (several hundred million hash evaluations, too slow in pure Python for a lesson) and the same 112 hashes in 14 bands of 8 as Program 1. Pages sharing any band key are joined into one cluster, and one page per cluster is kept.

```python
import json, zlib, collections, time, sys
import numpy as np

NUM_HASH, BANDS, ROWS = 112, 14, 8
P = (1 << 31) - 1
rng = np.random.default_rng(0)
A = rng.integers(1, P, NUM_HASH, dtype=np.uint64)
B = rng.integers(0, P, NUM_HASH, dtype=np.uint64)

def sig(text, k=5):
    w = text.lower().split()
    if len(w) < k:
        return None
    x = np.fromiter({zlib.crc32(" ".join(w[i:i + k]).encode()) for i in range(len(w) - k + 1)}, dtype=np.uint64)
    return ((np.outer(A, x) + B[:, None]) % P).min(axis=1)

def find(parent, i):
    while parent[i] != i:
        parent[i] = parent[parent[i]]; i = parent[i]
    return i

for name in ("c4noclean5k.json", "fineweb5k.json"):
    t0 = time.time()
    docs = [d["text"] for d in json.load(open(name, encoding="utf8"))]
    n = len(docs)
    exact = n - len(set(docs))
    # line level: how many non-empty lines occur in more than one document?
    line_docs = collections.defaultdict(set)
    for i, t in enumerate(docs):
        for l in set(x.strip() for x in t.split("\n") if x.strip()):
            line_docs[l].add(i)
    total_lines = sum(len(v) for v in line_docs.values())
    rep_lines = sum(len(v) for v in line_docs.values() if len(v) > 1)
    top = sorted(((len(v), l) for l, v in line_docs.items() if len(l) > 3), reverse=True)[:5]
    # near duplicates by MinHash + LSH
    parent = list(range(n)); buckets = collections.defaultdict(list); used = 0
    for i, t in enumerate(docs):
        s = sig(t)
        if s is None:
            continue
        used += 1
        for b in range(BANDS):
            buckets[(b, tuple(s[b * ROWS:(b + 1) * ROWS].tolist()))].append(i)
    for members in buckets.values():
        for j in members[1:]:
            ra, rb = find(parent, members[0]), find(parent, j)
            if ra != rb: parent[rb] = ra
    clusters = collections.Counter(find(parent, i) for i in range(n))
    dup_docs = sum(c - 1 for c in clusters.values() if c > 1)
    big = max(clusters.values())
    print(f"== {name}: {n} docs ({used} with at least 5 words)  [{time.time() - t0:.0f} s]")
    print(f"  identical documents: {exact}")
    print(f"  lines: {total_lines:,} (doc, line) pairs; {100 * rep_lines / total_lines:.1f}% are in a line that appears in 2+ documents")
    print(f"  MinHash/LSH clusters of 2+ docs: {sum(1 for c in clusters.values() if c > 1)}; documents removed keeping one per cluster: {dup_docs} ({100 * dup_docs / n:.1f}%); largest cluster: {big}")
    for c, l in top:
        print(f"    in {c:>4} docs: {l[:70]!r}")
```

**Output:**

```text
== c4noclean5k.json: 5000 docs (4982 with at least 5 words)  [23 s]
  identical documents: 15
  lines: 634,217 (doc, line) pairs; 29.2% are in a line that appears in 2+ documents
  MinHash/LSH clusters of 2+ docs: 20; documents removed keeping one per cluster: 39 (0.8%); largest cluster: 9
    in 2208 docs: 'Home'
    in 1363 docs: 'Contact Us'
    in 1113 docs: 'Search'
    in 1070 docs: 'Contact'
    in  966 docs: 'About'
== fineweb5k.json: 5000 docs (5000 with at least 5 words)  [12 s]
  identical documents: 0
  lines: 83,163 (doc, line) pairs; 0.5% are in a line that appears in 2+ documents
  MinHash/LSH clusters of 2+ docs: 0; documents removed keeping one per cluster: 0 (0.0%); largest cluster: 1
    in    6 docs: 'Post a Comment'
    in    6 docs: 'Frequently Asked Questions'
    in    5 docs: 'View Single Post'
    in    5 docs: 'MetadataShow full item record'
    in    4 docs: 'View Public Profile'
```

In the raw sample, 15 pages are byte-identical to another, 20 clusters of near-copies hold 39 removable pages (0.8%), and the largest cluster has 9 members. FineWeb's sample has none of either, as expected after per-crawl MinHash. The line counts say something different: 29.2% of the (page, line) pairs in the raw sample are lines that occur in two or more pages, and the most common lines are menu items: "Home" in 2,208 of the 5,000 pages, "Contact Us" in 1,363, "Search" in 1,113. A document-level dedup would never touch these, because the pages around them differ.

### Step 4: how much does dedup find as the pool grows?

The raw sample has 5,000 pages, a tiny pool. Deduplication finds more as the pool grows, because every new page can duplicate any earlier one. The program computes the signatures once and clusters prefixes of the sample.

```python
import json, zlib, collections
import numpy as np

NUM_HASH, BANDS, ROWS = 112, 14, 8
P = (1 << 31) - 1
rng = np.random.default_rng(0)
A = rng.integers(1, P, NUM_HASH, dtype=np.uint64); B = rng.integers(0, P, NUM_HASH, dtype=np.uint64)

def sig(text, k=5):
    w = text.lower().split()
    if len(w) < k: return None
    x = np.fromiter({zlib.crc32(" ".join(w[i:i + k]).encode()) for i in range(len(w) - k + 1)}, dtype=np.uint64)
    return ((np.outer(A, x) + B[:, None]) % P).min(axis=1)

docs = [d["text"] for d in json.load(open("c4noclean5k.json", encoding="utf8"))]
sigs = [sig(t) for t in docs]
def removed(m):
    parent = list(range(m))
    def find(i):
        while parent[i] != i: parent[i] = parent[parent[i]]; i = parent[i]
        return i
    buckets = collections.defaultdict(list)
    for i in range(m):
        if sigs[i] is None: continue
        for b in range(BANDS): buckets[(b, tuple(sigs[i][b * ROWS:(b + 1) * ROWS].tolist()))].append(i)
    for mem in buckets.values():
        for j in mem[1:]:
            ra, rb = find(mem[0]), find(j)
            if ra != rb: parent[rb] = ra
    return m - len({find(i) for i in range(m)})
print(f"{'pool size':>9} {'near-duplicate docs removed':>28} {'share':>7}")
for m in (500, 1000, 2000, 3500, 5000):
    r = removed(m); print(f"{m:>9} {r:>28} {100 * r / m:>6.2f}%")
```

**Output:**

```text
pool size  near-duplicate docs removed   share
      500                            0   0.00%
     1000                            2   0.20%
     2000                            7   0.35%
     3500                           23   0.66%
     5000                           39   0.78%
```

The share of removable pages rises from 0% at 500 pages to 0.78% at 5,000, faster than the pool grows (pages removed 2, 7, 23, 39 for pools of 1,000, 2,000, 3,500 and 5,000). Extrapolating a curve measured on 5,000 pages to billions is not safe, but the direction is the point: a corpus-wide dedup finds far more than a per-shard one. The Lee et al. paper found, on full-size corpora, a 61-word sequence repeated 61,036 times verbatim in C4's training set.

### Step 5: how much text sits in repeated lines?

Llama 3 removes lines that "appeared more than 6 times in each bucket of 30M documents". The program asks how much of the raw character mass lies in lines that occur in at least $k$ different pages.

```bash
python - <<'PY'
import json, collections
for name in ("c4noclean5k.json", "fineweb5k.json"):
    docs = [d["text"] for d in json.load(open(name, encoding="utf8"))]
    seen = collections.defaultdict(set)
    for i, t in enumerate(docs):
        for l in t.split("\n"):
            l = l.strip()
            if l:
                seen[l].add(i)
    total = sum(len(l) * len(s) for l, s in seen.items())
    print(f"== {name}: {len(docs)} docs, {len(seen):,} distinct non-empty lines, {total:,} characters in lines")
    for k in (2, 5, 20, 100):
        gone = sum(len(l) * len(s) for l, s in seen.items() if len(s) >= k)
        print(f"  lines found in at least {k:>3} documents hold {100 * gone / total:5.1f}% of the characters")
PY
```

**Output:**

```text
== c4noclean5k.json: 5000 docs, 481,334 distinct non-empty lines, 27,728,042 characters in lines
  lines found in at least   2 documents hold   9.7% of the characters
  lines found in at least   5 documents hold   4.6% of the characters
  lines found in at least  20 documents hold   2.7% of the characters
  lines found in at least 100 documents hold   1.1% of the characters
== fineweb5k.json: 5000 docs, 82,917 distinct non-empty lines, 15,047,853 characters in lines
  lines found in at least   2 documents hold   0.1% of the characters
  lines found in at least   5 documents hold   0.0% of the characters
  lines found in at least  20 documents hold   0.0% of the characters
  lines found in at least 100 documents hold   0.0% of the characters
```

In the raw sample, 9.7% of the characters are in lines found in at least two pages, 4.6% in lines found in at least five, and 1.1% in lines found in at least 100. In FineWeb's sample it is 0.1% at two pages and about nothing above. The Llama 3 paper warns about the cost: its authors say manual analysis showed that line-level dedup removes "not only leftover boilerplate ... but also frequent high-quality text", yet empirical evaluation showed strong improvements, so they kept it.

---

## 6. Going Deeper: What the Big Pipelines Chose, and What They Tested

**GPT-3 (2020).** Common Crawl was filtered by a classifier that scored similarity to WebText, Wikipedia and a books corpus, fuzzy-deduplicated at the document level within and across datasets, and mixed with curated sources (Section 4, Program 3). The paper is also candid about a data bug: its attempt to remove benchmark examples from the training data failed on long documents, so several benchmarks had partial overlap, and it was "infeasible to retrain" to fix it. The check it ran afterwards was a 13-gram overlap test between each benchmark example and the training data.

**T5 and C4 (2019).** The T5 paper compared pretraining on C4 (745 GB) with the unfiltered version (6.1 TB) on seven downstream scores (the paper's Table 8). The filtered C4 was ahead on all seven: GLUE 83.28 against 81.46, SQuAD 80.88 against 78.78, SuperGLUE 71.36 against 68.04, English-to-German 26.98 against 26.55, English-to-French 39.82 against 39.34, English-to-Romanian 27.65 against 27.21, and CNN/DM by a hair, 19.24 against 19.14. It is a clean demonstration that fewer, better tokens can win, with the caveat that it is one model size on one set of tasks.

**Gopher (2021).** Rae et al. kept the heuristic list used in Program 2 and added repetition removal measured by the share of duplicated lines, paragraphs and n-grams in a document.

**Llama 3 (2024).** The paper describes URL-level dedup keeping the most recent version of each URL, global MinHash across the whole dataset, line-level dedup at "more than 6 times per bucket of 30M documents", heuristics (duplicated n-gram coverage, "dirty word" counting, a token-distribution KL divergence), and model-based quality filters including a fastText classifier trained to recognise text that Wikipedia would cite and a DistilRoBERTa classifier trained on Llama 2's judgments. The mixture was set with a knowledge classifier and small-model scaling-law experiments, ending at about 50% general, 25% maths and reasoning, 17% code, 8% multilingual.

**FineWeb (2024).** The most instructive part of the FineWeb paper is a negative result. Its first approach was MinHash dedup applied globally across all 96 crawls; the resulting model was far behind one trained on RefinedWeb. Investigating, the authors trained one model on the data that global dedup *kept* from an old crawl (about 31 billion tokens, 10% of it) and another on the data it *removed* (individually deduplicated, 171 billion tokens), and found the kept data was of worse quality than the removed data: global dedup had thrown away the better copies and kept the leftovers. Deduplicating each crawl separately worked better, and that is what FineWeb does. The pipeline's other published choices are 5-word shingles, 112 hashes in 14 buckets of 8 and a selection of C4 filters plus custom ones. The paper also reports a FineWeb-Edu subset, 1.3 trillion tokens rated highly educational by a classifier, whose models do better on knowledge benchmarks such as MMLU and ARC.

**Duplicates make models memorise.** Lee et al. (2021) found that over 1% of the unprompted output of language models trained on standard datasets is copied verbatim from the training data, that deduplication cut the rate of emitting memorised text by a factor of ten, and that train-validation overlap affected over 4% of the validation set of standard datasets. Duplication matters for privacy and for honest evaluation as well as for efficiency.

**Quality is also contested.** Llama 3 and Qwen2.5 both use language models (earlier Llama 2 and Qwen2-Instruct) to score or classify pretraining data. That helps, and it also means a model's tastes are inherited by the next one, a point the Qwen2.5 report makes about domain balance when it says e-commerce, social media and entertainment are over-represented in web-scale data and that it classifies and rebalances content by domain.

---

## 7. Hands-On Lab: Clean 5,000 Pages and Defend the Result

**Goal.** By the end you will have implemented MinHash and LSH and checked them against the formula, run two sets of page rules on raw and filtered web text and read the funnel, measured near-duplicate and repeated-line rates and how they grow with pool size, and judged what a rule costs.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need the two 5,000-page samples (Section 5, step 1); use a virtual environment for `datasets` and `numpy`.

### Step 1: MinHash against the formula

Run Program 1. Check that the MinHash column is within 0.01 of the true Jaccard column in every row and that the candidate column falls from about 0.9 to 0 as the edit rate goes from 0.02 to 0.20.

### Change one thing and predict

Change the first line of constants to `NUM_HASH, BANDS, ROWS = 112, 28, 4` (still 112 hashes, now 28 bands of 4). **Before you run it**, predict what happens to the threshold $(1/b)^{1/r}$, to the candidate rate at edit rate 0.10, and to the number of unrelated pages you would wrongly flag.

<details>
<summary>Answer</summary>

The threshold moves from $(1/14)^{1/8} = 0.719$ to $(1/28)^{1/4} = 0.435$: the net becomes much looser. A run gives:

```text
112 hashes = 28 bands x 4 rows; rule of thumb threshold (1/b)^(1/r) = 0.435
edit rate  true J  MinHash J  candidates  formula
     0.02   0.817      0.819        1.00     1.00
     0.05   0.669      0.665        0.97     0.97
     0.10   0.437      0.436        0.67     0.56
     0.20   0.200      0.198        0.13     0.08
     0.35   0.065      0.065        0.00     0.00
```

At edit rate 0.10 (true similarity 0.44) the candidate rate rises from 0.13 to 0.67, and pairs with similarity about 0.2 are now flagged 13% of the time instead of never. More bands of fewer rows catch more near-copies, and also flag pairs that merely share a paragraph. A lower threshold removes more paraphrased and quoted text, and some pages that only share boilerplate. (The MinHash column is unchanged because the same 112 hashes and the same random pages are used.)
</details>

### Step 2: the page rules

Run Program 2. Then write a seventh constructed page of your own that C4's rules keep but Gopher's reject, and one that Gopher keeps but C4's reject.

### Step 3: the funnel on real pages

Run Section 5, steps 1 and 2, and write down, for the raw sample, the pages dropped by each rule and the characters kept. Then compute what fraction of the raw sample's characters are in the pages that both rule sets keep.

### Step 4: duplicates and repeated lines

Run Section 5, steps 3 to 5. Record the near-duplicate share and the share of characters in lines found in at least two pages, for both samples.

### Stretch

Take the 5,000 raw pages, apply the C4 rules, and *then* count repeated lines again. How much of the repeated-line mass is already gone? Is the "Home" menu item gone? Decide, from your numbers, whether line-level dedup is still worth running after page filtering. No solution is given.

### What you should have noticed

Filtering and deduplication are different tools. Page rules remove pages and most of the lines of the pages that remain; MinHash removes a small share of pages that rises with pool size; the line count finds boilerplate that neither of those touches. No rule here uses a language model, and every rule is a trade: the curly-bracket and terminal-punctuation rules throw out useful code and lists, and line-level dedup throws out some high-quality sentences too. The sample numbers are small and specific to these 5,000 pages. The papers' numbers come from training models on the results.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The filtered corpus is much smaller, and the code benchmark got worse.</b></summary>

**Situation.** A team applies C4-style rules to a mixed web-and-code corpus and finds the next model is worse on code benchmarks.

**Question.** What is the most likely cause, and how do you check it?

**Answer.** The curly-bracket rule and the terminal-punctuation rule are written for prose; on the raw sample above the curly bracket alone dropped 400 of 5,000 pages (8%). Count how many pages in the code subset each rule removes, and what fraction of the code files that remain is left. Fix by applying prose rules only to the prose sources and using code-specific filters for code, which is the route the Llama 3 paper describes with its separate code and maths pipelines.
</details>

<details>
<summary><b>Checkpoint 2: Dedup across the whole pool made the model worse.</b></summary>

**Situation.** After deduplicating all crawl snapshots together, downstream scores fall below those of a model trained on a smaller, less aggressively deduplicated set.

**Question.** What does the FineWeb experience suggest checking?

**Answer.** Global dedup keeps one copy of each cluster, and when old snapshots are processed first the surviving copies can be the worst ones. Compare two models: one on the kept data of one snapshot and one on the removed data of the same snapshot, deduplicated on its own. If the removed data is better, switch to per-snapshot dedup, as FineWeb did, or choose which copy to keep by a quality score rather than by order.
</details>

<details>
<summary><b>Checkpoint 3: The benchmark score looks too good.</b></summary>

**Situation.** A model scores unusually high on a public benchmark, and the training data came from the open web.

**Question.** What do you check before believing it?

**Answer.** Test for overlap between benchmark examples and training text with an n-gram check, as GPT-3's paper did with 13-grams, and report scores on the "clean" subset as well as the full set. Lee et al. found train-validation overlap affecting over 4% of the validation set of standard datasets, and the GPT-3 authors found that their own overlap removal had failed on long documents. A score is trustworthy only with its contamination check next to it.
</details>

---

## Key takeaways

- **What are the stages of a pretraining-data pipeline?** Extract text from crawled pages, filter pages by rules or classifiers, deduplicate at URL, document and line level, and set the mixture of sources.
- **How much of the raw web survives?** GPT-3 kept 570 GB of 45 TB (1.27%) of its Common Crawl bytes and C4 kept 745 GB of 6.1 TB (12.2%); on a 5,000-page raw sample, C4-style rules kept 30.1% of the characters.
- **Does filtering actually help?** In the T5 paper, C4 beat the unfiltered version on all seven downstream scores, for example GLUE 83.28 against 81.46, though the margin on CNN/DM was only 0.1.
- **How does MinHash with LSH find near-copies?** Each page becomes a 112-number signature, cut into 14 bands of 8, and two pages that agree on any whole band are candidates; the chance is $1 - (1 - J^8)^{14}$, which was 0.77 at $J = 0.75$.
- **Why does the pool size matter for dedup?** Every new page can duplicate any earlier one, so the removable share grew from 0% at 500 pages to 0.78% at 5,000 and keeps growing.
- **What does document-level dedup miss?** Repeated lines: in the raw sample, 29.2% of (page, line) pairs were lines found in two or more pages, such as "Home" in 2,208 of 5,000.
- **Is more global dedup always better?** No: FineWeb found global MinHash across all crawls hurt, because the kept copies of an old crawl were worse than the removed ones, so it deduplicates each crawl separately.
- **Why do duplicates matter beyond wasted compute?** Lee et al. found that over 1% of unprompted output was copied from training data and that deduplication cut that rate by a factor of ten.

## Glossary: terms in one line

- **Common Crawl**: a public archive of monthly web crawls, the raw source of most open pretraining text.
- **shingle**: a run of consecutive words (here five) used as the unit when comparing two documents.
- **Jaccard similarity**: the number of shingles two pages share divided by the number either one has.
- **MinHash**: a signature of $n$ numbers per page whose agreement between two pages estimates their Jaccard similarity.
- **LSH banding**: cutting the signature into bands and treating two pages as candidates if any whole band is equal.
- **boilerplate**: menus, footers, cookie notices and other text that repeats across pages of a site.
- **data mixture**: the weights with which sources are sampled, which need not follow their sizes.
- **contamination**: benchmark examples appearing in the training data, which inflates scores.

---

## Further Reading & Sources

All of these were opened for this lesson; the dataset pages were read on 2026-12-24.

- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - Section 2.2 and Table 2.2 (sources, weights, epochs), Appendix A (filtering and fuzzy dedup), Section 4 (contamination and the failed overlap removal).
- [Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer (Raffel et al., 2019)](https://arxiv.org/abs/1910.10683) - Section 2.2 (the C4 rules) and Table 8 (C4 against unfiltered C4).
- [Scaling Language Models: Methods, Analysis and Insights from Training Gopher (Rae et al., 2021)](https://arxiv.org/abs/2112.11446) - the MassiveText quality and repetition filters.
- [Deduplicating Training Data Makes Language Models Better (Lee et al., 2021)](https://arxiv.org/abs/2107.06499) - memorisation, the 61,036-times sequence, train-test overlap.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Section 3.1 (de-duplication, heuristics, model-based filters, data mix).
- [The FineWeb Datasets (Penedo et al., 2024)](https://arxiv.org/abs/2406.17557) - Sections 3.4 and 3.5 (MinHash parameters, global against individual dedup, C4 filter ablations) and FineWeb-Edu.
- [Qwen2.5 Technical Report (Qwen Team, 2024)](https://arxiv.org/abs/2412.15115) - Section 3.1 on filtering and domain balance.
- Datasets read: [allenai/c4](https://huggingface.co/datasets/allenai/c4) (the `en.noclean` files) and [HuggingFaceFW/fineweb](https://huggingface.co/datasets/HuggingFaceFW/fineweb) (the `sample-10BT` configuration).

---

## Next

Continue to **[02-the-pretraining-objective-and-loss](../02-the-pretraining-objective-and-loss/README.md)** to see what the model is asked to do with these tokens, and what the loss number it reports means.
