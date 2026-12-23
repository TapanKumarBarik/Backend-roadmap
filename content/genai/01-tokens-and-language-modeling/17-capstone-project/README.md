# Module 17: Capstone Project — Train, Benchmark, and Report on a Domain Tokenizer

> **Prerequisites:** [Module 00](../00-what-is-a-token/README.md) through [Module 16](../16-sampling-strategies-greedy-temperature-top-k-top-p/README.md)  
> **Estimated Reading Time:** 35 minutes (plus hands-on training runtime)  
> **Target Audience:** Lead AI Engineers, Machine Learning Researchers, LLM Infrastructure Architects

> [!TIP]
> **The Golden Rule of Domain Tokenization**  
> A custom tokenizer can improve compression on a domain, but **it is incompatible with the weights of any model not trained with it**. Do not train a domain tokenizer in isolation unless you will train the model from scratch or adapt a pretrained model's embeddings. Benchmark honestly on held-out data, count the embedding table, and stress-test digits and round trips. And expect modest gains: the measurement in Section 2 shows a custom tokenizer roughly matching `cl100k_base` on code.

---

## 1. Capstone Architecture & Workflow

This capstone synthesizes every foundational concept from Track 01 into an end-to-end engineering pipeline: corpus collection, Byte-Pair Encoding (BPE) vs. Unigram LM model training, cross-model benchmarking, adversarial stress-testing, and financial impact modeling.

**Step 1: Domain Corpus & Tokenizer Training**

```mermaid
flowchart TD
    C1["Domain Corpus (80% Train / 20% Test)"] --> T1["Train BPE (16k/32k) & Unigram LM"]
```

**Step 2: Benchmarking, Stress-Testing & Verdict**

```mermaid
flowchart TD
    B["Benchmark: custom vs cl100k_base vs o200k_base on held-out files"] --> S["Audit: Digit Chunking, Glitch/UNK, Token Cost & VRAM"]
    S --> V["Definitive Engineering Report"]
```

---

## 2. Domain Compression: A Measured Reference

The Section 4 program trains byte-level BPE tokenizers of three sizes on Python standard-library source (the "domain") and compares them with OpenAI's two public encodings on files the custom tokenizers never saw. This is one real run, on **Python 3.13.14** (your standard library, and so your numbers, will differ a little); 312 training files, 79 held-out files, 1,931,226 held-out bytes:

| Tokenizer | Vocabulary | Tokens on held-out files | Bytes per token | Embedding table, fp16, $d=4096$ |
| :--- | ---: | ---: | ---: | ---: |
| Custom BPE | 8,192 | 530,875 | 3.64 | 0.07 GB |
| Custom BPE | 16,384 | 507,568 | 3.80 | 0.13 GB |
| Custom BPE | 32,768 | 495,196 | 3.90 | 0.27 GB |
| `cl100k_base` | 100,277 | 491,226 | 3.93 | 0.82 GB |
| `o200k_base` | 200,019 | 497,532 | 3.88 | 1.64 GB |

Read it honestly. A custom tokenizer trained on 312 files needs a 32,768-entry vocabulary to come within about 1% of `cl100k_base` on held-out code, and does not beat it. What it saves is embedding-table size (0.27 GB against 0.82 GB), not tokens. A gain from a domain tokenizer depends on how specialized the domain is, how much of it you have, and which baseline you compare with; measure all three.
---

## 3. Worked Example: A Custom Tokenizer on a Pretrained Model

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A team trains a tokenizer on its own domain text and is pleased with the compression. To save effort it plugs the new tokenizer in front of an existing pretrained model, which was trained with a different tokenizer, without retraining anything.

**What goes wrong, measured** (Section 4, a custom 16,384-entry byte-level BPE trained on Python standard-library source, compared with `cl100k_base`). The snippet `def total(items):\n    return sum(items)` gets these first eight IDs:

```text
custom tokenizer: [490, 2949, 7, 1534, 303, 263, 337, 4333]   ->  'def', ' total', '(', 'items', '):', '\n   ', ' return', ' sum'
cl100k_base:      [755, 2860, 25331, 997, 262, 471, 2694, 25331] ->  'def', ' total', '(items', '):\n', '   ', ' return', ' sum', '(items'
```

The token `def` is ID 490 in one and 755 in the other. A pretrained model's embedding matrix has one row per ID *of the tokenizer it was trained with*, so it would read ID 490 as whatever token 490 meant in its own vocabulary, not as `def`. For this snippet the two tokenizers share one ID out of nine distinct IDs, and a shared number is not a shared meaning. The model's input is scrambled text; its output IDs would be decoded with the wrong table too.

```mermaid
sequenceDiagram
    autonumber
    participant App as Application
    participant Tok as Custom tokenizer
    participant Model as Pretrained model (other vocabulary)

    App->>Tok: "def total(items): ..."
    Tok->>Model: IDs [490, 2949, 7, ...]
    Note over Model: Row 490 of its embedding table is a different token
    Model-->>App: Text that does not follow from the prompt
```

### What Went Wrong, and the Fix

- **The flaw**: treating a tokenizer as a swappable preprocessing step. It is part of the model: the weights are tied to its IDs.
- **The fix**: use the tokenizer that ships with the model. If you need a different vocabulary, you have two real options: train a model with it from scratch, or adapt a pretrained model (extend or replace its embedding rows and train further), which is a research-and-compute project, not a configuration change.
- **A guard that is cheap**: record a hash of the tokenizer files next to the model's name and check it at load time, so that a mismatch fails loudly instead of producing garbage.
---

## 4. Runnable Python Example

The program below needs `tiktoken` and `tokenizers`, which the browser's Python does not have, so it has no Run button. Run it on your machine (`pip install tiktoken tokenizers`; it takes about ten seconds); the output shown was produced by running it with tiktoken 0.14.0 and tokenizers 0.23.3 on Python 3.13.14.

### Python (`capstone_tokenizer_trainer.py`)

```python
"""
capstone_tokenizer_trainer.py
Train a domain tokenizer on real code (the Python standard library on YOUR machine), then:
  1. split the files into train and held-out test (the split is by FILE, so the test text is truly unseen),
  2. benchmark against tiktoken's cl100k_base and o200k_base on the held-out files,
  3. show why a custom tokenizer cannot be dropped into a pretrained model (the token IDs disagree),
  4. stress-test digits and round-trip reversibility, and estimate the embedding-table size.
Needs: pip install tiktoken tokenizers.   Numbers depend on your Python version's standard library.
"""
import sysconfig
from pathlib import Path

import tiktoken
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

D_MODEL = 4096  # width used for the embedding-table estimate


def load_corpus():
    lib = Path(sysconfig.get_paths()["stdlib"])
    files = []
    for path in sorted(lib.glob("*.py")) + sorted(lib.glob("*/*.py")):
        if any(part in {"test", "tests", "site-packages", "idlelib", "turtledemo", "lib2to3"} for part in path.parts):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        if 2_000 <= len(text) <= 200_000:
            files.append(text)
    train = [t for i, t in enumerate(files) if i % 5 != 0]
    test = [t for i, t in enumerate(files) if i % 5 == 0]
    return train, test


def train_bpe(train_texts, vocab_size):
    tok = Tokenizer(models.BPE())
    tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
    tok.decoder = decoders.ByteLevel()
    trainer = trainers.BpeTrainer(vocab_size=vocab_size, show_progress=False,
                                  initial_alphabet=pre_tokenizers.ByteLevel.alphabet())
    tok.train_from_iterator(train_texts, trainer=trainer)
    return tok


def count_tokens(encode, texts):
    return sum(len(encode(t)) for t in texts)


if __name__ == "__main__":
    train, test = load_corpus()
    test_bytes = sum(len(t.encode("utf-8")) for t in test)
    print("=== Step 1: corpus (Python standard library source) ===")
    print(f"{len(train)} training files, {len(test)} held-out files, {test_bytes:,} held-out bytes")

    print("\n=== Step 2: held-out benchmark (bytes per token: higher is better) ===")
    results = {}
    for size in (8_192, 16_384, 32_768):
        tok = train_bpe(train, size)
        results[f"custom BPE {size:,}"] = (size, count_tokens(lambda t: tok.encode(t).ids, test), tok)
    for name in ("cl100k_base", "o200k_base"):
        enc = tiktoken.get_encoding(name)
        results[name] = (enc.n_vocab, count_tokens(lambda t: enc.encode(t, disallowed_special=()), test), None)
    print(f"{'tokenizer':<18} | {'vocab':>8} | {'tokens':>9} | {'bytes/token':>11} | {'embedding fp16':>14}")
    for name, (vocab, tokens, _) in results.items():
        print(f"{name:<18} | {vocab:>8,} | {tokens:>9,} | {test_bytes / tokens:>11.2f} | {vocab * D_MODEL * 2 / 1e9:>11.2f} GB")

    custom = results["custom BPE 16,384"][2]
    cl = tiktoken.get_encoding("cl100k_base")
    print("\n=== Step 3: held-out vs training text (the contamination check) ===")
    train_sample = train[:len(test)]
    on_train = sum(len(t.encode("utf-8")) for t in train_sample) / count_tokens(lambda t: custom.encode(t).ids, train_sample)
    on_test = test_bytes / results["custom BPE 16,384"][1]
    print(f"custom BPE 16,384 on training files: {on_train:.2f} bytes/token; on held-out files: {on_test:.2f}")

    print("\n=== Step 4: the same text gets different IDs ===")
    snippet = "def total(items):\n    return sum(items)"
    mine, theirs = custom.encode(snippet).ids, cl.encode(snippet)
    print(f"custom tokenizer: {mine[:8]}  ->  {[custom.decode([i]) for i in mine[:8]]}")
    print(f"cl100k_base:      {theirs[:8]}  ->  {[cl.decode([i]) for i in theirs[:8]]}")
    same = sum(1 for i in set(mine) if i in set(theirs))
    print(f"IDs the two tokenizers have in common for this snippet: {same} of {len(set(mine))} distinct")

    print("\n=== Step 5: stress tests ===")
    for number in ("123", "123456", "99999999"):
        print(f"  {number:<9} -> {[custom.decode([i]) for i in custom.encode(number).ids]}")
    for text in (snippet, "naïve café 字 🚀", "    indented\n\ttabbed"):
        ok = custom.decode(custom.encode(text).ids) == text
        print(f"  round trip {text[:22]!r:<26} {'PASS' if ok else 'FAIL'}")
```

**Output:**

```text
=== Step 1: corpus (Python standard library source) ===
312 training files, 79 held-out files, 1,931,226 held-out bytes

=== Step 2: held-out benchmark (bytes per token: higher is better) ===
tokenizer          |    vocab |    tokens | bytes/token | embedding fp16
custom BPE 8,192   |    8,192 |   530,875 |        3.64 |        0.07 GB
custom BPE 16,384  |   16,384 |   507,568 |        3.80 |        0.13 GB
custom BPE 32,768  |   32,768 |   495,196 |        3.90 |        0.27 GB
cl100k_base        |  100,277 |   491,226 |        3.93 |        0.82 GB
o200k_base         |  200,019 |   497,532 |        3.88 |        1.64 GB

=== Step 3: held-out vs training text (the contamination check) ===
custom BPE 16,384 on training files: 4.15 bytes/token; on held-out files: 3.80

=== Step 4: the same text gets different IDs ===
custom tokenizer: [490, 2949, 7, 1534, 303, 263, 337, 4333]  ->  ['def', ' total', '(', 'items', '):', '\n   ', ' return', ' sum']
cl100k_base:      [755, 2860, 25331, 997, 262, 471, 2694, 25331]  ->  ['def', ' total', '(items', '):\n', '   ', ' return', ' sum', '(items']
IDs the two tokenizers have in common for this snippet: 1 of 9 distinct

=== Step 5: stress tests ===
  123       -> ['123']
  123456    -> ['1234', '56']
  99999999  -> ['9999', '9999']
  round trip 'def total(items):\n    '  PASS
  round trip 'naïve café 字 🚀'           PASS
  round trip '    indented\n\ttabbed'   PASS
```

Three things to read in it. The 16,384-entry tokenizer scores 4.15 bytes per token on its own training files and 3.80 on held-out files: the training-set figure flatters it, which is why you evaluate on held-out data. The digit stress test shows `123456` becoming `1234` and `56`: a custom tokenizer inherits whatever digit behaviour its merges learned, so test it. And all three round trips pass: byte-level BPE can encode any text.

## 5. Practical Hands-On Verification Workflows

### Verification 1: Inspecting a Trained Tokenizer's Structure

Train a tiny tokenizer on an inline corpus and look at the JSON the library would save (`pip install tokenizers`; merge order for ties can differ between library versions, shown here with tokenizers 0.23.3):

```bash
python -c "
import json
from tokenizers import Tokenizer, models, pre_tokenizers, trainers
tok = Tokenizer(models.BPE())
tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
trainer = trainers.BpeTrainer(vocab_size=270, show_progress=False, initial_alphabet=pre_tokenizers.ByteLevel.alphabet())
tok.train_from_iterator(['low lower newest widest ' * 50], trainer=trainer)
data = json.loads(tok.to_str())
print('Model type:', data['model']['type'])
print('Vocab size:', len(data['model']['vocab']))
print('Number of merges:', len(data['model']['merges']))
"
```

**Expected Output:**
```
Model type: BPE
Vocab size: 270
Number of merges: 14
```

### Verification 2: Tokens per Word for English and for Code

```bash
python -c "
import tiktoken
samples = {'English': 'The quick brown fox jumps over the lazy dog.', 'Code': 'for i in range(10): print(i)'}
for name in ('cl100k_base', 'o200k_base'):
    enc = tiktoken.get_encoding(name)
    for label, text in samples.items():
        words = len(text.split())
        tokens = len(enc.encode(text))
        print(f'{name:<12} {label:<8} words={words:<3} tokens={tokens:<3} tokens/word={tokens / words:.2f}')
"
```

**Expected Output:**
```
cl100k_base  English  words=9   tokens=10  tokens/word=1.11
cl100k_base  Code     words=5   tokens=10  tokens/word=2.00
o200k_base   English  words=9   tokens=10  tokens/word=1.11
o200k_base   Code     words=5   tokens=10  tokens/word=2.00
```

---

## Going deeper: one average can hide two populations, and a hash must cover more than the vocabulary

Section 2 says a 32,768-entry custom tokenizer comes "within about 1%" of `cl100k_base` on held-out code, and Section 3 suggests recording a hash of the tokenizer. Both sentences hide a mechanism. Here are the two, worked with numbers; the lab prints them.

**Is the 0.8% gap real, and where does it come from?** Follow the 32,768-entry run through five steps.

1. **The aggregate.** The custom tokenizer needs 495,196 tokens on the 79 held-out files and `cl100k_base` needs 491,226: a ratio of $495{,}196 / 491{,}226 = 1.0081$. Resample the 79 files with replacement 2,000 times (a bootstrap) and recompute the ratio each time: the middle 95% of the results runs from 0.9763 to 1.0349. That interval contains 1.0, so as a sum the two tokenizers cannot be told apart.
2. **The files.** The custom tokenizer needs fewer tokens in only 19 of the 79 files, and the median per-file ratio is 1.047 (4.7% more). A sum that says "equal" next to a median that says "worse" means the files are not alike.
3. **The split.** Separate the 17 files in `encodings/` (character-set tables such as `cp865.py`) from the other 62. On the 17 the ratio is 0.8243: the custom tokenizer needs 17.6% fewer tokens and wins on 16 of them. On the other 62 the ratio is 1.0605 (interval 1.0502 to 1.0720), the custom tokenizer wins on only 3, and it gets 4.07 bytes per token against 4.32 for `cl100k_base`.
4. **The reason.** 80.8% of the lines (20 or more characters) of the held-out `encodings/` files also occur word for word in a training file, against 7.5% for the other files. The training half holds 65 of these tables, so a "held-out" table is a near-copy of files the tokenizer was trained on. The split was by file, as Scenario 2 in Section 6 recommends, and it still leaked: a split by file keeps a file out of both sets, but it does not keep two nearly identical files apart.
5. **The reading.** The apparent parity is an average of a leak and a loss. On code that resembles nothing in its training set, this tokenizer needs about 6% more tokens than `cl100k_base`, which is what Section 2's table already hints at ("does not beat it").

*The limits.* This is one library, and the bootstrap treats files as independent although the files of one package share conventions, so the real uncertainty is wider than the interval. Nothing here says what `cl100k_base` was trained on. The remedy is in the design of the split, not in the statistics: split by group (folder, project, author, date), remove near-duplicates before the split, and report each group separately.

**What a tokenizer hash has to cover.** Section 3's guard is "a hash of the tokenizer files, checked at load time". Three things decide whether it works (lab Step 2 prints all three).

- *A byte hash is too strict.* The same tokenizer saved once compactly and once indented has two different byte hashes (`270e26bb9b51`, `0e2faa5cd29f`) and one canonical hash (`3b37f965a434`: parse the JSON, write it back with sorted keys and no spaces, hash that). A guard that cries wolf on a re-save is soon switched off.
- *A hash of the vocabulary and merges is too weak.* Change only the pre-tokenizer (`add_prefix_space=True`) and the vocabulary and merges stay identical, so a hash of just those two tables gives the same value twice (`4d280fd5c15a`), but `lower` is encoded as `['low', 'er']` before and `['Ġlower']` after. Hash the whole definition.
- *A match proves less than it seems.* The hash shows you loaded the file that was recorded. It says nothing about whether that file is the tokenizer the model was trained with, so record the hash of the tokenizer that ships with the model, not of a copy you made.

---

## Hands-on lab: the capstone brief

**Goal.** Deliver the five things listed in Section 7 for a domain of your own choosing, and pass the acceptance checks below. This lab is a brief, not a walkthrough: the Section 4 program is a reference build for one domain, and no solution is given for yours.

**Setup.** `pip install tiktoken tokenizers` (tiktoken 0.14.0 and tokenizers 0.23.3 on Python 3.13.14 produced every number on this page). The reference domain is the Python standard library, as in Section 4.

### The brief

1. **Choose a domain** that is not the Python standard library and whose text you may use: your own repository's SQL, a set of public-domain books in one language, a folder of log files, the documentation of one project. Aim for at least 500 KB, in many files.
2. **Split before you look.** 80% of the files for training, 20% held out, decided by a rule you write down (by group if your files come in families). Open a handful of the held-out files next to their nearest training files and ask whether they are really unseen.
3. **Train a byte-level BPE tokenizer** at three vocabulary sizes of your choice, with the Hugging Face `tokenizers` library.
4. **Benchmark** bytes per token on the held-out files against `cl100k_base` and one other public encoding, as a sum and per file, with a bootstrap interval, and by group where your files fall into groups (the reference analysis below shows the pattern).
5. **Stress-test** digit runs, whitespace (spaces, tabs, `\r\n`) and a non-Latin string, and report what each does.
6. **Count the cost** of the embedding table for the $d_{\text{model}}$ you assume, and write a hash guard for your tokenizer.
7. **Decide**, in five sentences, whether training your own tokenizer is justified for this domain (Scenario 1 in Section 6 is the argument to answer).

### Acceptance checks

These test your work; they do not build it. Save as `acceptance.py`, then call `acceptance(tok, train_texts, test_texts, requested_vocab)` with your tokenizer and your two lists of file texts. Every line starting `FAIL` is something to fix; the `REPORT` lines are numbers to put in your write-up.

```python
"""acceptance.py: the capstone's pass/fail checks. They test your work; they do not build it."""
import hashlib
import json

from tokenizers import Tokenizer


def canonical_hash(tok):
    """Hash of the whole tokenizer definition, independent of how the JSON file was laid out."""
    blob = json.dumps(json.loads(tok.to_str()), sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()[:12]


def acceptance(tok, train_texts, test_texts, requested_vocab, min_bytes=500_000):
    def check(name, ok, detail=""):
        print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  ({detail})" if detail else ""))

    size = lambda texts: sum(len(t.encode("utf-8")) for t in texts)
    tokens = lambda texts: sum(len(tok.encode(t).ids) for t in texts)

    check("corpus is at least 500 KB", size(train_texts) + size(test_texts) >= min_bytes, f"{size(train_texts) + size(test_texts):,} bytes")
    share = len(test_texts) / (len(train_texts) + len(test_texts))
    check("held-out share is 15 to 25 percent of the files", 0.15 <= share <= 0.25, f"{share:.1%}")
    check("no file is in both splits", not set(train_texts) & set(test_texts))
    check("vocabulary has the requested size", tok.get_vocab_size() == requested_vocab, f"{tok.get_vocab_size():,} of {requested_vocab:,}")
    bad = [t for t in test_texts if tok.decode(tok.encode(t).ids) != t]
    check("every held-out file round-trips exactly", not bad, f"{len(test_texts) - len(bad)} of {len(test_texts)}")
    data = json.loads(tok.to_str())
    (data["model"].get("merges") or data["model"]["vocab"]).pop()
    check("the tokenizer hash changes when one merge is removed", canonical_hash(tok) != canonical_hash(Tokenizer.from_str(json.dumps(data))), canonical_hash(tok))

    print(f"REPORT  bytes per token: training files {size(train_texts) / tokens(train_texts):.2f}, held-out files {size(test_texts) / tokens(test_texts):.2f}")
    seen = {line.strip() for t in train_texts for line in t.splitlines() if len(line.strip()) >= 20}
    lines = [line.strip() for t in test_texts for line in t.splitlines() if len(line.strip()) >= 20]
    print(f"REPORT  held-out lines of 20+ characters that also occur in a training file: {sum(l in seen for l in lines) / len(lines):.1%}")
    print("REPORT  digit runs:", {n: [tok.decode([i]) for i in tok.encode(n).ids] for n in ("7", "123", "123456", "99999999")})
```

The reference run: the Section 4 program's `load_corpus` and `train_bpe` (saved as `capstone_tokenizer_trainer.py` next to `acceptance.py`) on the Python standard library, with a 16,384-entry vocabulary.

```python
```python
from capstone_tokenizer_trainer import load_corpus, train_bpe
from acceptance import acceptance

train, test = load_corpus()                      # the Section 4 functions, on the Python standard library
tok = train_bpe(train, 16_384)
acceptance(tok, train, test, requested_vocab=16_384)
```
```

**Output:**

```text
PASS  corpus is at least 500 KB  (9,101,333 bytes)
PASS  held-out share is 15 to 25 percent of the files  (20.2%)
PASS  no file is in both splits
PASS  vocabulary has the requested size  (16,384 of 16,384)
PASS  every held-out file round-trips exactly  (79 of 79)
PASS  the tokenizer hash changes when one merge is removed  (c60de99ae929)
REPORT  bytes per token: training files 3.97, held-out files 3.80
REPORT  held-out lines of 20+ characters that also occur in a training file: 20.3%
REPORT  digit runs: {'7': ['7'], '123': ['123'], '123456': ['1234', '56'], '99999999': ['9999', '9999']}
```

The held-out figure (3.80) is lower than the training figure (3.97) as Scenario 2 in Section 6 predicts. Section 4's 4.15 used only the first 79 training files, so a training-set number depends on which files you average. The line-overlap report says that 20.3% of all held-out lines of 20 or more characters also occur in a training file; that overall number looks mild, and the analysis below shows what it hides.

### Reference analysis 1: is the gap real?

The script that produced the numbers in "Going deeper", for the 32,768-entry tokenizer. Apply the same shape of analysis to your domain.

```python
"""per_file_gap.py: is the custom-vs-cl100k gap real, and where does it come from? Needs: pip install tiktoken tokenizers."""
import random
import statistics
import sysconfig
from pathlib import Path

import tiktoken
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

lib = Path(sysconfig.get_paths()["stdlib"])
files = []                                   # (path inside the standard library, text), the same corpus as Section 4
for path in sorted(lib.glob("*.py")) + sorted(lib.glob("*/*.py")):
    if any(part in {"test", "tests", "site-packages", "idlelib", "turtledemo", "lib2to3"} for part in path.parts):
        continue
    try:
        text = path.read_text(encoding="utf-8")
    except (UnicodeDecodeError, OSError):
        continue
    if 2_000 <= len(text) <= 200_000:
        files.append((path.relative_to(lib).as_posix(), text))
train = [x for i, x in enumerate(files) if i % 5 != 0]
test = [x for i, x in enumerate(files) if i % 5 == 0]

tok = Tokenizer(models.BPE())
tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
tok.decoder = decoders.ByteLevel()
tok.train_from_iterator([t for _, t in train], trainer=trainers.BpeTrainer(
    vocab_size=32_768, show_progress=False, initial_alphabet=pre_tokenizers.ByteLevel.alphabet()))
cl = tiktoken.get_encoding("cl100k_base")

rows = [(name, len(text.encode("utf-8")), len(tok.encode(text).ids), len(cl.encode(text, disallowed_special=()))) for name, text in test]


def ratio(items):                            # custom tokens / cl100k tokens: above 1.0 means the custom tokenizer needs more
    return sum(r[2] for r in items) / sum(r[3] for r in items)


def interval(items, rounds=2000):            # bootstrap over files: resample the files with replacement
    rng, n, out = random.Random(0), len(items), []
    for _ in range(rounds):
        pick = [items[rng.randrange(n)] for _ in range(n)]
        out.append(ratio(pick))
    out.sort()
    return out[int(0.025 * rounds)], out[int(0.975 * rounds) - 1]


print(f"all {len(rows)} held-out files: ratio {ratio(rows):.4f}, 95% interval {interval(rows)[0]:.4f} to {interval(rows)[1]:.4f}")
print(f"  the custom tokenizer needs fewer tokens in {sum(r[2] < r[3] for r in rows)} of {len(rows)} files; median per-file ratio {statistics.median(r[2] / r[3] for r in rows):.3f}")
codec = [r for r in rows if r[0].startswith("encodings/")]
rest = [r for r in rows if not r[0].startswith("encodings/")]
for label, items in (("encodings/ (codec tables)", codec), ("everything else", rest)):
    lo, hi = interval(items)
    print(f"  {label:<26} {len(items):>2} files: ratio {ratio(items):.4f} (95% {lo:.4f} to {hi:.4f}), custom {sum(r[1] for r in items) / sum(r[2] for r in items):.2f} vs cl100k {sum(r[1] for r in items) / sum(r[3] for r in items):.2f} bytes/token, custom fewer in {sum(r[2] < r[3] for r in items)}")

seen = {line.strip() for _, text in train for line in text.splitlines() if len(line.strip()) >= 20}
print("share of held-out lines (20+ characters) that also occur in a training file:")
for label, group in (("encodings/", codec), ("everything else", rest)):
    names = {r[0] for r in group}
    lines = [line.strip() for name, text in test if name in names for line in text.splitlines() if len(line.strip()) >= 20]
    print(f"  {label:<16} {sum(l in seen for l in lines) / len(lines):.1%} of {len(lines):,} lines")
```

**Output:**

```text
all 79 held-out files: ratio 1.0081, 95% interval 0.9763 to 1.0349
  the custom tokenizer needs fewer tokens in 19 of 79 files; median per-file ratio 1.047
  encodings/ (codec tables)  17 files: ratio 0.8243 (95% 0.8089 to 0.8502), custom 3.11 vs cl100k 2.56 bytes/token, custom fewer in 16
  everything else            62 files: ratio 1.0605 (95% 1.0502 to 1.0720), custom 4.07 vs cl100k 4.32 bytes/token, custom fewer in 3
share of held-out lines (20+ characters) that also occur in a training file:
  encodings/       80.8% of 5,700 lines
  everything else  7.5% of 26,940 lines
```

### Reference analysis 2: what does the guard cover?

```python
"""hash_guard.py: what a tokenizer hash has to cover. Needs: pip install tokenizers."""
import hashlib
import json
import os
import tempfile

from tokenizers import Tokenizer, models, pre_tokenizers, trainers

tok = Tokenizer(models.BPE())
tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
trainer = trainers.BpeTrainer(vocab_size=270, show_progress=False, initial_alphabet=pre_tokenizers.ByteLevel.alphabet())
tok.train_from_iterator(["low lower newest widest " * 50], trainer=trainer)


def sha(text_or_bytes):
    data = text_or_bytes if isinstance(text_or_bytes, bytes) else text_or_bytes.encode("utf-8")
    return hashlib.sha256(data).hexdigest()[:12]


def canonical_hash(t):
    """Hash of the whole definition (vocabulary, merges, pre-tokenizer, decoder, added tokens), whatever the file layout."""
    return sha(json.dumps(json.loads(t.to_str()), sort_keys=True, separators=(",", ":")))


folder = tempfile.mkdtemp()
paths = [os.path.join(folder, "compact.json"), os.path.join(folder, "indented.json")]
tok.save(paths[0], pretty=False)
tok.save(paths[1], pretty=True)
file_hashes = [sha(open(p, "rb").read()) for p in paths]
canon = [canonical_hash(Tokenizer.from_file(p)) for p in paths]
print("1. one tokenizer saved two ways")
print("   hash of the file bytes :", file_hashes)
print("   canonical hash         :", canon)

dropped_data = json.loads(tok.to_str())
removed = dropped_data["model"]["merges"].pop()
dropped = Tokenizer.from_str(json.dumps(dropped_data))
print("2. the last merge", removed, "removed")
print("   canonical hash         :", canonical_hash(tok), "->", canonical_hash(dropped))

prefixed = Tokenizer.from_str(tok.to_str())
prefixed.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=True)
tables = [json.dumps(json.loads(t.to_str())["model"], sort_keys=True) for t in (tok, prefixed)]
print("3. only the pre-tokenizer changed (add_prefix_space=True)")
print("   vocabulary and merges identical:", tables[0] == tables[1], "| hash of them alone:", sha(tables[0]), sha(tables[1]))
print("   canonical hash         :", canonical_hash(tok), "->", canonical_hash(prefixed))
print("   'lower' encodes as     :", tok.encode("lower").tokens, "->", prefixed.encode("lower").tokens)
```

**Output:**

```text
1. one tokenizer saved two ways
   hash of the file bytes : ['270e26bb9b51', '0e2faa5cd29f']
   canonical hash         : ['3b37f965a434', '3b37f965a434']
2. the last merge ['Ġlow', 'er'] removed
   canonical hash         : 3b37f965a434 -> 8db2a9bafcfa
3. only the pre-tokenizer changed (add_prefix_space=True)
   vocabulary and merges identical: True | hash of them alone: 4d280fd5c15a 4d280fd5c15a
   canonical hash         : 3b37f965a434 -> 9799ec8854ce
   'lower' encodes as     : ['low', 'er'] -> ['Ġlower']
```

The hash values depend on the library version that wrote the JSON, so compare hashes only within one environment.

### Predict before you measure

Before you run the benchmark on your domain, write down: (a) whether your 32,768-entry tokenizer will need more or fewer tokens than `cl100k_base`, and by how much; (b) whether the overall held-out score will be above or below the training score; (c) the share of your held-out lines that also occur in a training file.

<details>
<summary>The reference domain's answers</summary>

(a) 495,196 tokens against 491,226, a ratio of 1.0081, but 1.0605 on the 62 files that are not near-copies of training files. (b) Below: 3.80 against 3.97 bytes per token for the 16,384-entry tokenizer. (c) 20.3% overall, 80.8% in the group that carried the wins and 7.5% in the rest. Your numbers will differ; the questions are the ones to ask.
</details>

### Stretch

Train a Unigram tokenizer of the same size (`models.Unigram` with `trainers.UnigramTrainer`, with the same byte-level pre-tokenizer and initial alphabet) and compare bytes per token and round trips with the BPE one. In one reference run with the trainer's default settings (16,384 entries, same corpus) it needed 648,761 tokens for the held-out files, 2.98 bytes per token against 3.80 for BPE, and round-tripped all 79 files. Treat that as one configuration and not as a verdict on Unigram: find which trainer settings matter before you conclude anything.

### What you should have noticed

A single number such as "bytes per token" answers a question that nobody asked. The questions that matter are "on which text, compared with what, and could the test text have been seen in training?" A tokenizer benchmark is only as honest as its split, and a guard is only as useful as what it covers. The Golden Rule at the top of the lesson, "benchmark honestly on held-out data", is a design problem before it is a measurement.

---

## 6. Operational Validation Checkpoints

### Scenario 1: Evaluating the "Make vs. Buy" Tokenizer Decision
<details>
<summary><strong>Question:</strong> An insurance firm processes 50,000,000 PDF claim documents per year. They train a custom WordPiece tokenizer that reduces average token count per document from 1,200 to 950 (a 20.8% reduction). Why might deploying this custom tokenizer still be an architectural disaster?</summary>

**Answer:**
While a 20.8% token reduction yields substantial savings on compute and context length, **a custom tokenizer cannot be used with an existing pretrained model, hosted or open-weights**. 

Pre-trained model weights are hardwired to their own native vocabulary embeddings. If the firm uses hosted APIs or open-weights foundation models, adopting a custom tokenizer requires:
1. Training a model from scratch with the new vocabulary, or
2. Extending or replacing the embedding rows of a pretrained model and training it further on a large amount of text.

Both are large projects. Unless the organization already pre-trains models, using an off-the-shelf model with prompt caching and batch discounts (Lesson 12) is usually the practical choice; compare the saving from fewer tokens (here 20.8%) with the cost of that project before deciding.
</details>

### Scenario 2: Held-Out Split Contamination
<details>
<summary><strong>Question:</strong> An engineer reports that their custom BPE tokenizer achieves a much higher bytes-per-token figure than a public tokenizer on their "test corpus". On fresh production data the advantage shrinks or disappears. What experimental error could explain it?</summary>

**Answer:**
This is **training-set contamination**: the tokenizer was evaluated on text it was trained on. BPE learns the most frequent substrings of its training corpus, so that corpus compresses better than anything new. The Section 4 program shows the size of the effect on a real run: 4.15 bytes per token on the training files, 3.80 on held-out files (a 9% difference with a corpus of 312 files; a smaller training set would show a bigger gap). Evaluate on held-out files, split by file or by document so no near-duplicates leak across.
</details>

### Scenario 3: Embedding Matrix Memory Footprint
<details>
<summary><strong>Question:</strong> A team decides to build a multilingual legal model. To maximize compression, they set the vocabulary size to 256,000 tokens. The model has hidden dimension $d_{\text{model}} = 8,192$. How much GPU VRAM does the embedding and LM head consume at FP16 precision, and what is the engineering consequence?</summary>

**Answer:**
The embedding layer and final unembedding projection (LM head) each have shape:
$$\text{Vocab Size} \times d_{\text{model}} = 256,000 \times 8,192 = 2,097,152,000\text{ parameters}$$

At FP16 precision ($2\text{ bytes per parameter}$):
$$\text{Memory} = 2,097,152,000 \times 2\text{ bytes} \approx 4.19\text{ GB per matrix}$$

Across both the input embedding matrix and the output LM head matrix (if untied), this consumes:
$$4.19\text{ GB} \times 2 = \mathbf{8.39\text{ GB of VRAM}}$$

About 8.4 GB of GPU memory goes to the vocabulary tables before any attention layer or KV-cache block is allocated (Lessons 08 and 11), and tying the two matrices would halve it.
</details>

---

## 7. Capstone Deliverables & Verification Checklist

To successfully complete this capstone, assemble and document:
1. **The Domain Corpus:** A defined text corpus ($\ge 500\text{ KB}$) partitioned into 80% train and 20% held-out test splits.
2. **Trained Models:** A verified Byte-Level BPE and/or Unigram LM tokenizer trained using the Hugging Face `tokenizers` library.
3. **Comparative Benchmark Table:** Exact bytes-per-token measurements comparing your custom model against `cl100k_base` and at least one other public tokenizer on the held-out split.
4. **Pitfall Stress-Test Report:** Documented observations on digit chunking, whitespace stability, and unicode round-trip reversibility.
5. **Architectural Recommendation:** A definitive "Make vs. Buy" conclusion specifying whether custom tokenizer training is justified for your domain.

---

## Key takeaways

- **How close is a custom 32,768-entry BPE to `cl100k_base` on held-out code?** 495,196 tokens against 491,226, a ratio of 1.0081 with a bootstrap 95% interval of 0.9763 to 1.0349, so as a sum the two cannot be told apart.
- **Does that mean parity?** No: the custom tokenizer needed fewer tokens in only 19 of 79 files and the median per-file ratio was 1.047, which means the files are not alike.
- **Where did the custom tokenizer win?** On 17 codec-table files (ratio 0.8243, 16 wins) whose lines were 80.8% present in the training files; on the other 62 files it needed 6.05% more tokens (4.07 against 4.32 bytes per token) and won only 3.
- **Does a split by file prevent leakage?** No: it keeps a file out of both sets, not two near-copies apart, so compare held-out lines with the training set (here 20.3% overall, 7.5% outside the codec tables) and split by group.
- **What must a tokenizer hash cover?** The whole definition in canonical form: one tokenizer saved two ways had two byte hashes but one canonical hash, and changing only the pre-tokenizer left vocabulary and merges identical while `lower` went from `['low', 'er']` to `['Ġlower']`.
- **Why can a custom tokenizer not be dropped into a pretrained model?** The IDs disagree: `def` is 490 in the custom 16,384 tokenizer and 755 in `cl100k_base`, and the two share 1 ID out of 9 distinct ones for the same snippet.

## Glossary: terms in one line

- **held-out set**: text kept out of training so a benchmark measures text the tokenizer has not seen.
- **near-duplicate leakage**: files that differ in name but not in content, one in each split, which makes the held-out score optimistic.
- **bootstrap interval**: the range of a statistic when the files are resampled with replacement many times, used to see how much of a gap could be noise.
- **bytes per token**: bytes of text divided by tokens; higher means better compression, and it is comparable across tokenizers.
- **canonical hash**: a hash of a tokenizer's parsed definition, written back in a fixed layout, so that re-saving the file does not change it.
- **embedding table**: the matrix with one row per token, $|V| \times d_{\text{model}}$ values; the one part of the model that grows with the vocabulary.

---

## Further Reading & Sources

- [Hugging Face `tokenizers`: training from memory and the BPE trainer](https://huggingface.co/docs/tokenizers/quicktour) - the API the program uses.
- [tiktoken](https://github.com/openai/tiktoken) - `cl100k_base` and `o200k_base`.
- Lessons 03, 04 and 08 of this track - how BPE merges and vocabulary size trade off.

---

## 8. Summary & Track Completion

Congratulations on completing **Track 01: Tokens and Language Modeling**! You have mastered:
- UTF-8 byte serialization, Unicode code points, and byte-level BPE algorithms.
- WordPiece, SentencePiece, and Unigram LM pruning mechanics.
- Chat templates, special-token handling, and role-boundary injection defenses.
- Context window budgets, quadratic attention scaling, and KV-cache VRAM estimation.
- Token cost economics, asymmetric input/output pricing, and prompt caching prefix stability.
- Representation pitfalls: character blindness, digit chunking, and glitch tokens.
- Next-token prediction, stable softmax, Shannon entropy, and the sampling rules (greedy, top-k, top-p, min-p).

Proceed to [Track 02: Transformer Architecture](../../02-transformer-architecture/README.md) to explore multi-head attention, RoPE positional encodings, MLP feed-forward blocks, and deep residual connections.
