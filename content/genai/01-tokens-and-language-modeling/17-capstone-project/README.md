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
