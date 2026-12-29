# Comparing Tokenizers Across Frontier Models

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Model-Tokenizer Alignment:**
> **Never evaluate model price without checking its tokenizer compression ratio.** a hypothetical Model A charging $5.00 per million tokens with a dense tokenizer ($1.1\text{ tokens/word}$) costs $5.50$ per million words, while a hypothetical Model B at $3.50 per million tokens with an inefficient tokenizer ($1.9\text{ tokens/word}$) costs $6.65$ per million words. Always measure **cost per task**, not raw cost per token. (The prices and ratios are made up to show the arithmetic; Section 4 measures a real ratio.)

---

## 1. Visual Mental Models: The Tokenizer Comparison Landscape

Vocabularies have grown from about 30,000 entries (BERT) to about 200,000 (`o200k_base`), and the newer ones are byte-level, multilingual and tuned for code (the sizes below are measured from the tokenizer files):

```mermaid
flowchart TD
    Y18["BERT WordPiece (30,522) -> GPT-2 byte-level BPE (50,257)"] --> Y23["LLaMA 1/2 (32,000) -> cl100k_base (100,277 incl. special)"]
    Y23 --> Y24["LLaMA 3 (128,256) -> o200k_base (200,019 incl. special)"]
```

---

## 2. Frontier Tokenizer Comparison Matrix

| Model Family | Tokenizer (file checked) | Algorithm | Vocabulary size | Numbers (`1234567890`) | 16 spaces of indentation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BERT** | `bert-base-uncased` `vocab.txt` | WordPiece | 30,522 | Cut wherever the vocabulary happens to have a piece: `123` `##45` `##6` for `123456` | Whitespace is discarded before tokenizing |
| **GPT-2 / GPT-3** | `r50k_base` (tiktoken) | Byte-level BPE | 50,257 | Uneven groups: `123` `45` `678` `90` | 16 tokens (one per space) |
| **LLaMA 1 and 2** | SentencePiece model | BPE | 32,000 | Single digits (`split_digits`) | 2 tokens |
| **GPT-4 / GPT-3.5** | `cl100k_base` (tiktoken) | Byte-level BPE | 100,256 ordinary (`n_vocab` 100,277) | Groups of 3 from the left: `123` `456` `789` `0` | 1 token |
| **LLaMA 3** | `tokenizer.json` | Byte-level BPE (tiktoken-style) | 128,256 (128,000 ordinary + 256 special) | Groups of 3 from the left | 1 token |
| **GPT-4o** | `o200k_base` (tiktoken) | Byte-level BPE | 200,019 (`n_vocab`) | Groups of 3 from the left | 1 token |
| **Gemma 2** | SentencePiece model (public mirror) | **BPE** | 256,000 | Single digits (`split_digits`) | 1 token |

Facts above were read from the files with `tiktoken` 0.14.0, `sentencepiece` 0.2.3 and `tokenizers` 0.22.2, not from memory. Two surprises: Gemma's SentencePiece model is BPE (`model_type` 2), not unigram, and Llama 3's first 100,256 ordinary token IDs are **identical** to `cl100k_base`'s (it was built by adding 27,744 tokens to a tiktoken-style vocabulary; Meta's announcement says the tokenizer has a 128K vocabulary and "up to 15% fewer tokens compared to Llama 2"). Sources: [Meta's Llama 3 announcement](https://ai.meta.com/blog/meta-llama-3/).

---

## 3. The Code Indentation & Number Tokenization Traps

### Indentation Whitespace Compression
In Python, YAML, and JSON, leading spaces are frequent:
- **GPT-2's `r50k_base`** has no token for a run of spaces: 16 spaces became 16 tokens. A deeply indented line burned one token per space.
- **`cl100k_base`, `o200k_base` and Llama 3** each have a single token for a run of 16 spaces, and tokens for runs up to 128 spaces. The Llama 1/2 SentencePiece model needed 2 tokens for 16 spaces.
- On the six-line sample of Section 4, GPT-2 needed 69 tokens and `cl100k_base` 43, a **38% reduction** for that sample. Do not generalize the percentage; measure your own code.

### Number Chunking
How tokenizers split integers changes what arithmetic looks like to the model. Measured:

```
Number: 123456
  r50k / cl100k / o200k / Llama 3 :  ['123', '456']
  Llama 1/2, Gemma 2              :  one token per digit  ('1','2','3','4','5','6')

Number: 1234567890
  GPT-2 (r50k)                    :  ['123', '45', '678', '90']   <-- uneven
  cl100k / o200k / Llama 3        :  ['123', '456', '789', '0']   <-- 3 from the left
  Llama 1/2, Gemma 2              :  ten single digits
```

Groups of three are cut **from the left**, so the grouping depends on the length: `10485` becomes `104` `85` and `23120` becomes `231` `20`, and the tens and hundreds of the two numbers do not line up. [Singh and Strouse (2024)](https://arxiv.org/abs/2402.14903) compared left-to-right and right-to-left tokenization of numbers in frontier models and found right-to-left (enforced by comma-separating the number) "leads to largely improved performance" on arithmetic, with the gap shrinking for larger models.

---

## 4. Worked Example: The Same Code, a Different Tokenizer

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A code-review tool sends Python files to a model and pays per input token. The team compares two models only on price per token. Model A uses a modern tokenizer; Model B uses an old one and is 30% cheaper per token. The prices are placeholders, not real prices.

**Measured, not assumed.** The Section 5 program tokenizes the same six-line, 148-byte indented Python function with real tokenizers:

| Tokenizer | Tokens for the sample | Bytes per token |
| :--- | ---: | ---: |
| GPT-2 (`r50k_base`) | 69 | 2.14 |
| `cl100k_base` | 43 | 3.44 |
| `o200k_base` | 43 | 3.44 |

The old tokenizer needs 69 / 43 = **1.60x** the tokens. Why: it has no token for a run of spaces, so each indent costs one token per space (16 spaces cost 16 tokens), while `cl100k_base` and `o200k_base` have one token for 16 spaces (and tokens for runs up to 128).

**The arithmetic (assumed prices, measured ratio).** Per task, price of the input side is tokens x price:

- Model A: 43 tokens x 1.00 per million = 0.0000430
- Model B: 69 tokens x 0.70 per million = 0.0000483

Model B is 30% cheaper per token and **12% more expensive per task** (0.0000483 / 0.0000430 = 1.12). There is a second effect: if a file takes 6,000 tokens with the modern tokenizer, the same file takes about 6,000 x 1.60 = 9,630 tokens with the old one, which no longer fits an 8,192-token context window. Both figures rest on one small sample; the ratio on your own code will differ, so measure it.

```mermaid
sequenceDiagram
    autonumber
    participant Bot as Review tool
    participant A as Model A (modern tokenizer)
    participant B as Model B (old tokenizer)

    Bot->>A: Python file
    A-->>Bot: 43 tokens for the sample
    Bot->>B: Same Python file
    Note over B: 69 tokens for the same sample: 1.6x
    B-->>Bot: Cheaper per token, dearer per task
```

### What Went Wrong, and the Fix

- **The flaw**: comparing price per token instead of price per task. Tokens are the unit of a tokenizer, not of your work.
- **The fix**: run your own representative inputs (code, your languages, your JSON) through each candidate's tokenizer, multiply by price, and compare per task. The program in Section 5 does the arithmetic.
---

## 5. Runnable Python Example: Cross-Tokenizer Benchmark Suite

The program below needs `tiktoken`, which the browser's Python does not have, so it has no Run button. Run it on your machine (`pip install tiktoken`); the output shown was produced by running it.

### Python (`cross_tokenizer_benchmark.py`)

```python
import tiktoken
from typing import Dict, List

ENCODINGS = [("GPT-2 (r50k)", "gpt2"), ("GPT-4 (cl100k)", "cl100k_base"), ("GPT-4o (o200k)", "o200k_base")]


def benchmark_sample(text: str) -> Dict[str, int]:
    """Token count of one text under each tokenizer, plus its size in UTF-8 bytes."""
    counts = {label: len(tiktoken.get_encoding(name).encode(text)) for label, name in ENCODINGS}
    counts["bytes"] = len(text.encode("utf-8"))
    return counts


def cost_per_task(tokens: int, price_per_million: float) -> float:
    """Price of the input side of one task. Prices here are PLACEHOLDERS to show the formula, not real prices."""
    return tokens * price_per_million / 1_000_000


if __name__ == "__main__":
    test_cases: Dict[str, str] = {
        "Python code": "def calculate_matrix_norm(data):\n    total = 0.0\n    for row in data:\n        for val in row:\n            total += val ** 2\n    return total ** 0.5\n",
        "Hindi": "कृत्रिम बुद्धिमत्ता और मशीन लर्निंग तकनीक",
        "JSON": '{"order_id": 98124, "status": "CONFIRMED", "customer": "Alice"}',
        "Number": "1234567890",
    }
    print("=== CROSS-TOKENIZER COMPRESSION BENCHMARK ===")
    for name, sample in test_cases.items():
        res = benchmark_sample(sample)
        print(f"\nTest: {name} ({res['bytes']} bytes)")
        for label, _ in ENCODINGS:
            print(f"  {label:<15} {res[label]:3d} tokens  ({res['bytes'] / res[label]:.2f} bytes/token)")

    # Cost per task, not cost per token: a cheaper-per-token model with a worse tokenizer can cost more.
    code = benchmark_sample(test_cases["Python code"])
    price_a, price_b = 1.00, 0.70  # placeholder prices per million tokens
    cost_a = cost_per_task(code["GPT-4o (o200k)"], price_a)
    cost_b = cost_per_task(code["GPT-2 (r50k)"], price_b)
    print("\n=== COST PER TASK (placeholder prices) ===")
    print(f"  Model A: {code['GPT-4o (o200k)']} tokens x {price_a:.2f} per 1M = {cost_a:.8f}")
    print(f"  Model B: {code['GPT-2 (r50k)']} tokens x {price_b:.2f} per 1M = {cost_b:.8f}")
    print(f"  B is 30% cheaper per token but costs {cost_b / cost_a:.2f}x as much for this code")
```

**Output** (`tiktoken` 0.14.0):

```text
=== CROSS-TOKENIZER COMPRESSION BENCHMARK ===

Test: Python code (148 bytes)
  GPT-2 (r50k)     69 tokens  (2.14 bytes/token)
  GPT-4 (cl100k)   43 tokens  (3.44 bytes/token)
  GPT-4o (o200k)   43 tokens  (3.44 bytes/token)

Test: Hindi (113 bytes)
  GPT-2 (r50k)     71 tokens  (1.59 bytes/token)
  GPT-4 (cl100k)   43 tokens  (2.63 bytes/token)
  GPT-4o (o200k)   14 tokens  (8.07 bytes/token)

Test: JSON (63 bytes)
  GPT-2 (r50k)     23 tokens  (2.74 bytes/token)
  GPT-4 (cl100k)   22 tokens  (2.86 bytes/token)
  GPT-4o (o200k)   22 tokens  (2.86 bytes/token)

Test: Number (10 bytes)
  GPT-2 (r50k)      4 tokens  (2.50 bytes/token)
  GPT-4 (cl100k)    4 tokens  (2.50 bytes/token)
  GPT-4o (o200k)    4 tokens  (2.50 bytes/token)

=== COST PER TASK (placeholder prices) ===
  Model A: 43 tokens x 1.00 per 1M = 0.00004300
  Model B: 69 tokens x 0.70 per 1M = 0.00004830
  B is 30% cheaper per token but costs 1.12x as much for this code
```

The Hindi sentence is where `o200k_base` pays off: 14 tokens against 43 for `cl100k_base`, 3.1x fewer. Code and JSON barely change between the two.

---

## 6. Practical CLI Workflows

Compare token counts between the `cl100k_base` and `o200k_base` encodings in your terminal using Python:

```bash
python -c "
import tiktoken
c100 = tiktoken.get_encoding('cl100k_base')
o200 = tiktoken.get_encoding('o200k_base')

text = 'Machine learning architectures for high-throughput distributed database querying'
print(f'Text: {text}')
print(f'cl100k_base (GPT-4):  {len(c100.encode(text))} tokens')
print(f'o200k_base  (GPT-4o): {len(o200.encode(text))} tokens')
"
```

**Expected Output:**
```
Text: Machine learning architectures for high-throughput distributed database querying
cl100k_base (GPT-4):  10 tokens
o200k_base  (GPT-4o): 10 tokens
```

---

## Going deeper: the break-even discount, and why digits are cut from the left

Two ideas in this lesson reduce to one line of arithmetic each.

**Break-even discount.** If model B needs $r$ times the tokens of model A for the same task, B is only cheaper per task when its price per token is below $1/r$ of A's. With the lesson's measured $r = 69/43 = 1.60$, a discount smaller than $1 - 43/69 = 37.7\%$ per token still loses. So "30% cheaper per token" in the worked example is not close.

**Left-aligned digit groups.** The `cl100k_base` and `o200k_base` pre-tokenization pattern takes digits in groups of up to three from the left, so a number's token boundaries depend on its length, and the ones digit lands in a token of 1, 2 or 3 digits depending on how many digits the number has. A model that adds two numbers must work out place value across tokens whose boundaries do not line up. The lab measures how consistent that cut is over 199,999 integers.

### Nine tokenizers, four texts, one table

Section 2 compares tokenizers by design (algorithm, vocabulary size, digits, indentation). The question a team needs answered is simpler: for my text, which tokenizer is cheapest? The program below counts the UTF-8 bytes per token of nine tokenizers on four texts, so higher means fewer tokens for the same text. The tokenizers are read from the public tokenizer files of the models (loaded with `transformers` 5.27.1, plus `tiktoken` 0.14.0), without downloading any model weights. The texts: 60,000 characters of the Python language reference (`pydoc_data.topics`), the source of Python's own `json/decoder.py` (12,525 bytes), and two short paragraphs of Hindi and Chinese that I wrote for this lesson, each repeated 20 times (7,340 and 3,600 bytes; repetition does not matter to a tokenizer that splits text into chunks first, but they are a single sample of each language, not a corpus). The mirror repositories used for Llama 2, Llama 3 and Mistral are community copies of the tokenizer files (`NousResearch` and `unsloth`), and `len(tokenizer)` counts added tokens, so Llama 2 shows 32,001 rather than 32,000.

```python
import json.decoder
import re
import inspect

import tiktoken
from pydoc_data.topics import topics
from transformers import AutoTokenizer

english = "\n".join(topics[n] for n in sorted(topics))[:60_000]
code = inspect.getsource(json.decoder)
hindi = ("कृत्रिम बुद्धिमत्ता और मशीन लर्निंग तकनीक आज हर क्षेत्र में इस्तेमाल हो रही है। "
         "भारत में कई भाषाएँ बोली जाती हैं और हर भाषा की अपनी लिपि है। ") * 20
chinese = ("人工智能和机器学习技术如今已经应用在各个领域。分词器决定了模型看到的文字被切成多少段，"
           "也决定了处理中文时需要花多少成本。") * 20
texts = {"English docs": english, "Python code": code, "Hindi": hindi, "Chinese": chinese}

MODELS = {
    "gpt2": "gpt2",
    "Llama 2": "NousResearch/Llama-2-7b-chat-hf",
    "Mistral 7B v0.3": "unsloth/mistral-7b-instruct-v0.3",
    "Llama 3": "NousResearch/Meta-Llama-3-8B",
    "Qwen2.5": "Qwen/Qwen2.5-0.5B",
    "DeepSeek-V3": "deepseek-ai/DeepSeek-V3",
    "Gemma 2": "unsloth/gemma-2-9b-it",
}
tokenizers = {}
for label, repo in MODELS.items():
    try:
        tokenizers[label] = AutoTokenizer.from_pretrained(repo)
    except Exception as e:
        print("could not load", label, type(e).__name__)
counters = {label: (lambda t, tk=tk: len(tk(t, add_special_tokens=False)["input_ids"])) for label, tk in tokenizers.items()}
for name in ("cl100k_base", "o200k_base"):
    enc = tiktoken.get_encoding(name)
    counters[name] = lambda t, enc=enc: len(enc.encode(t, disallowed_special=()))

print("bytes:", {k: len(v.encode()) for k, v in texts.items()})
print()
print(f"{'tokenizer':16} {'vocab':>8} " + " ".join(f"{k:>13}" for k in texts))
table = {}
for label, count in counters.items():
    vocab = len(tokenizers[label]) if label in tokenizers else tiktoken.get_encoding(label).n_vocab
    table[label] = [len(t.encode()) / count(t) for t in texts.values()]
    print(f"{label:16} {vocab:>8,} " + " ".join(f"{x:>13.2f}" for x in table[label]))
print("(cells are UTF-8 bytes per token: higher means fewer tokens for the same text)")
print()
print(f"{'best / worst':16} {'':>8} " + " ".join(f"{max(c) / min(c):>12.1f}x" for c in zip(*table.values())))
print("best tokenizer per text:", {k: max(table, key=lambda m: table[m][i]) for i, k in enumerate(texts)})
```

**Output:**

```text
bytes: {'English docs': 60115, 'Python code': 12525, 'Hindi': 7340, 'Chinese': 3600}

tokenizer           vocab  English docs   Python code         Hindi       Chinese
gpt2               50,257          3.67          2.22          1.68          1.40
Llama 2            32,001          3.85          3.35          2.37          2.37
Mistral 7B v0.3    32,768          3.87          3.37          2.46          3.00
Llama 3           128,256          4.47          4.12          5.17          4.29
Qwen2.5           151,665          4.46          4.10          2.80          5.29
DeepSeek-V3       128,815          4.29          3.91          4.83          6.00
Gemma 2           256,000          4.25          3.64          8.15          4.86
cl100k_base       100,277          4.47          4.12          2.66          2.61
o200k_base        200,019          4.44          4.07          8.93          4.62
(cells are UTF-8 bytes per token: higher means fewer tokens for the same text)

best / worst                       1.2x          1.9x          5.3x          4.3x
best tokenizer per text: {'English docs': 'Llama 3', 'Python code': 'Llama 3', 'Hindi': 'o200k_base', 'Chinese': 'DeepSeek-V3'}
```

Read the columns, not the rows. On English documentation the spread is small: from 3.67 bytes per token for `gpt2` to 4.47 for Llama 3 and `cl100k_base` (they tie to two decimals, which fits the lesson's finding that Llama 3 reuses the first 100,256 IDs of `cl100k_base`), a best-to-worst ratio of 1.2. On Python code it is 1.9, mostly indentation, as Step 1 below measures. On Hindi it is 5.3 and on Chinese 4.3, and the ranking changes with the language: `o200k_base` is best on the Hindi sample (8.93) and Gemma 2 is next (8.15), while on Chinese the best is DeepSeek-V3 (6.00), then Qwen2.5 (5.29). On Hindi the weakest after `gpt2` are the two 32,000-entry vocabularies (Llama 2 2.37, Mistral 2.46), and on Chinese Llama 2 (2.37). A large vocabulary is not best in every column either: Qwen2.5 has 151,665 entries and is below Llama 3 on Hindi (2.80 against 5.17), and `cl100k_base` is far below `o200k_base` on both languages (2.66 against 8.93 and 2.61 against 4.62). A bigger vocabulary helps only where the text it was built from covers your language, which is the point lesson 14 develops.

A single "tokens per word" number for a model therefore hides the thing that matters. If your traffic is English prose, any of the eight tokenizers other than `gpt2` is within 15% of the best (3.85 and 3.87 bytes per token for the two 32,000-entry ones against 4.47, and 4.25 to 4.47 for the rest). If it contains Hindi or Chinese, the difference between the best and the worst is a factor of four or five in sequence length, which multiplies the cost per task, the latency and the share of the context window the text takes. Tokenizer counts also say nothing about quality: a model with a worse tokenizer can still be the better model, and the table says nothing about prices. It only gives the factor to apply to a price once you have one.

---

## Hands-on lab: price indentation, check the number rule, compute a break-even

**Goal.** By the end you will have measured what indentation costs in three tokenizers, confirmed the "three digits from the left" rule over two hundred thousand integers, seen that the same token ID means different text in different tokenizers, and computed the break-even price discount from measured token counts.

**Setup.** Steps 1 to 3 need `pip install tiktoken` (version 0.14.0 produced the outputs); Step 4 is standard-library Python (Run button).

### Step 1: What does indentation cost?

```python
import tiktoken

encs = {"r50k_base": tiktoken.get_encoding("r50k_base"),
        "cl100k_base": tiktoken.get_encoding("cl100k_base"),
        "o200k_base": tiktoken.get_encoding("o200k_base")}

print(f"{'spaces':>6} " + " ".join(f"{name:>12}" for name in encs))
for n in (1, 2, 4, 8, 16, 32, 64, 128, 256):
    print(f"{n:>6} " + " ".join(f"{len(e.encode(' ' * n)):>12}" for e in encs.values()))

print()
print("a 4-space indent, level by level (nested code):")
for depth in (1, 2, 4, 8):
    line = " " * (4 * depth) + "return x"
    print(f"  depth {depth}: " + ", ".join(f"{name} {len(e.encode(line))}" for name, e in encs.items()))
```

**Output:**

```text
spaces    r50k_base  cl100k_base   o200k_base
     1            1            1            1
     2            2            1            1
     4            4            1            1
     8            8            1            1
    16           16            1            1
    32           32            1            1
    64           64            1            1
   128          128            1            1
   256          256            2            2

a 4-space indent, level by level (nested code):
  depth 1: r50k_base 5, cl100k_base 3, o200k_base 3
  depth 2: r50k_base 9, cl100k_base 3, o200k_base 3
  depth 4: r50k_base 17, cl100k_base 3, o200k_base 3
  depth 8: r50k_base 33, cl100k_base 3, o200k_base 3
```

`r50k_base` pays one token per space at every size up to 128. The two newer encodings pay one token for any run of up to 128 spaces and two for 256. A code line indented four levels deep (16 spaces) costs 17 tokens in GPT-2's tokenizer and 3 in the others; at eight levels it is 33 against 3. Indentation is why the same Python file can be about 1.6 times longer in the old tokenizer, which Section 4 measured on one sample.

### Step 2: Check the number rule

```python
import tiktoken

encs = {"r50k_base": tiktoken.get_encoding("r50k_base"),
        "cl100k_base": tiktoken.get_encoding("cl100k_base"),
        "o200k_base": tiktoken.get_encoding("o200k_base")}


def pieces(enc, text):
    return [enc.decode_single_token_bytes(i).decode() for i in enc.encode(text)]


def left_groups_of_3(s):
    return [s[i:i + 3] for i in range(0, len(s), 3)]


for number in ["10485", "23120", "123456", "1234567890"]:
    print(number, {name: pieces(e, number) for name, e in encs.items()})

print()
N = range(1, 200_000)
for name, e in encs.items():
    same = sum(1 for n in N if pieces(e, str(n)) == left_groups_of_3(str(n)))
    print(f"{name:12} splits {same:>7,} of {len(N):,} integers exactly as groups of 3 from the left")

print()
print("how many digits sit in the LAST token (the one holding the ones digit), cl100k_base, numbers 10000-99999:")
from collections import Counter
last = Counter(len(pieces(encs["cl100k_base"], str(n))[-1]) for n in range(10000, 100000))
print(dict(sorted(last.items())))
```

**Output:**

```text
10485 {'r50k_base': ['10', '485'], 'cl100k_base': ['104', '85'], 'o200k_base': ['104', '85']}
23120 {'r50k_base': ['23', '120'], 'cl100k_base': ['231', '20'], 'o200k_base': ['231', '20']}
123456 {'r50k_base': ['123', '456'], 'cl100k_base': ['123', '456'], 'o200k_base': ['123', '456']}
1234567890 {'r50k_base': ['123', '45', '678', '90'], 'cl100k_base': ['123', '456', '789', '0'], 'o200k_base': ['123', '456', '789', '0']}

r50k_base    splits  73,446 of 199,999 integers exactly as groups of 3 from the left
cl100k_base  splits 199,999 of 199,999 integers exactly as groups of 3 from the left
o200k_base   splits 199,999 of 199,999 integers exactly as groups of 3 from the left

how many digits sit in the LAST token (the one holding the ones digit), cl100k_base, numbers 10000-99999:
{2: 90000}
```

`cl100k_base` and `o200k_base` cut every one of the 199,999 integers from 1 to 199,999 exactly as groups of three from the left, so the rule in Section 3 holds without exception here. `r50k_base` follows it for only 73,446 of them: it cuts `10485` as `10` + `485` but `1234567890` as `123`, `45`, `678`, `90`, so its boundaries depend on which pieces happen to be in its vocabulary. The last line shows the consequence for five-digit numbers in `cl100k_base`: in all 90,000 of them the token that holds the ones digit has exactly 2 digits, so the tens and ones are in one token and the hundreds in another, while for a six-digit number it would hold three.

### Step 3: The same ID in two tokenizers

```python
import tiktoken

cl, o2 = tiktoken.get_encoding("cl100k_base"), tiktoken.get_encoding("o200k_base")
print("' apple' ->", "cl100k", cl.encode(" apple"), "| o200k", o2.encode(" apple"))
for tid in (18059, 24149):
    print(f"id {tid}: cl100k {cl.decode([tid])!r} | o200k {o2.decode([tid])!r}")
print("vocabulary sizes (n_vocab):", {n: tiktoken.get_encoding(n).n_vocab for n in ("r50k_base", "cl100k_base", "o200k_base")})
```

**Output:**

```text
' apple' -> cl100k [24149] | o200k [30366]
id 18059: cl100k ' Vegas' | o200k ' pharm'
id 24149: cl100k ' apple' | o200k 'ourses'
vocabulary sizes (n_vocab): {'r50k_base': 50257, 'cl100k_base': 100277, 'o200k_base': 200019}
```

`' apple'` is 24149 in `cl100k_base` and 30366 in `o200k_base`; ID 18059 is `' Vegas'` in one and `' pharm'` in the other, and 24149 is `' apple'` in one and `'ourses'` in the other. IDs are row numbers into one model's embedding table, so they cannot be moved between models (Checkpoint 2). The last line confirms the vocabulary sizes quoted in the lesson (50,257, 100,277, 200,019).

### Step 4: The break-even discount

The two token counts are the lesson's measured ones (69 and 43). The program sweeps the per-token discount of the old model.

```python
# Token counts of the same six-line Python function (from the lesson's benchmark)
OLD, NEW = 69, 43
print(f"old tokenizer needs {OLD / NEW:.2f}x the tokens")
print(f"break-even discount: the old model must be at least {1 - NEW / OLD:.1%} cheaper per token to tie")
print()
print(f"{'discount per token':>18} {'old model cost / new model cost per task':>42}")
for discount in (0.0, 0.1, 0.2, 0.3, 0.377, 0.4, 0.5):
    ratio = OLD * (1 - discount) / NEW
    verdict = "old is dearer" if ratio > 1.0005 else ("tie" if ratio > 0.9995 else "old is cheaper")
    print(f"{discount:>18.1%} {ratio:>34.2f}   {verdict}")
```

**Output:**

```text
old tokenizer needs 1.60x the tokens
break-even discount: the old model must be at least 37.7% cheaper per token to tie

discount per token   old model cost / new model cost per task
              0.0%                               1.60   old is dearer
             10.0%                               1.44   old is dearer
             20.0%                               1.28   old is dearer
             30.0%                               1.12   old is dearer
             37.7%                               1.00   tie
             40.0%                               0.96   old is cheaper
             50.0%                               0.80   old is cheaper
```

### Change one thing and predict

Suppose your own code has fewer indents and the old tokenizer needs only 55 tokens instead of 69 (set `OLD = 55`). **Before you run it**, predict the break-even discount.

<details>
<summary>Answer</summary>

$1 - 43/55 = 21.8\%$. The old model then has to be at least 21.8% cheaper per token to tie, so the "30% cheaper" model would win. The ratio of token counts is a property of your text, and the break-even moves with it, which is why the lesson insists on measuring your own inputs.
</details>

### Stretch

Take one real file from your own project (code, a JSON log, a paragraph in your language) and report its token count under all three encodings, its bytes per token, and the break-even discount between the cheapest and the dearest tokenizer. No solution is given.

### What you should have noticed

A tokenizer is part of a model's price. The differences measured here (indentation, digit grouping, IDs that do not transfer) are mechanical consequences of how each vocabulary was built, so they can be predicted and checked before you commit to a model.

---

## 7. Operational Validation Checkpoints

Confirm your understanding of cross-model tokenizer dynamics.

<details>
<summary><b>Checkpoint 1: What did GPT-4o's larger vocabulary (about 200,000 entries, against about 100,000) buy?</b></summary>

**Multilingual efficiency:**
A larger vocabulary has room for more whole words in more scripts. OpenAI's GPT-4o announcement lists 20 languages with the token counts for one sample text under the old and new tokenizer, for example Hindi 90 to 31 tokens (2.9x fewer), Arabic 53 to 26 (2.0x), Japanese 37 to 26 (1.4x) and English 27 to 24 (1.1x), with the largest gain for Gujarati (4.4x). Our own check agrees in direction: the Hindi sentence of Section 5 is 43 tokens in `cl100k_base` and 14 in `o200k_base`. OpenAI's page does not explain *why* it doubled the vocabulary; this answer is about what the larger vocabulary buys.
</details>

<details>
<summary><b>Checkpoint 2: Why can you NOT feed token IDs generated by `cl100k_base` into Llama 3?</b></summary>

**Incompatible Index Manifolds:**
Each model's embedding matrix ($W_{\text{embed}}$) is trained against **its own** vocabulary table, so an ID only means something to the tokenizer the model was trained with.
- Between *different* families the IDs disagree: `" apple"` is $24149$ in `cl100k_base` and $30366$ in `o200k_base`, and ID $18059$ is `" Vegas"` in both `cl100k_base` and Llama 3 but `" pharm"` in `o200k_base`.
- Llama 3 is a surprising case: its first 100,256 ordinary IDs are *identical* to `cl100k_base`'s, but its special tokens differ (`<|begin_of_text|>` is $128000$; `cl100k_base`'s `<|endoftext|>` is $100257$), and the 27,744 tokens it adds have no counterpart. Matching IDs would not make the weights interchangeable anyway: each model learned its own embedding for them.
Feeding IDs from the wrong tokenizer gives the model embeddings it was never trained to associate with that text.
</details>

<details>
<summary><b>Checkpoint 3: How does number tokenization affect an LLM's mathematical reasoning capabilities?</b></summary>

**Token Chunking Alignment:**
If a tokenizer splits large numbers inconsistently:
- Example: $10485 + 123456$. Measured with `cl100k_base`: `10485` becomes `['104', '85']` and `123456` becomes `['123', '456']`. The last token of the first number holds two digits (tens and units) and the last token of the second holds three (hundreds, tens and units), so token boundaries do not line up with place values: to add them the model has to work out where each digit sits.
- A one-token-per-digit tokenizer (Llama 1/2, Gemma 2) keeps every digit in its own position, at the cost of longer sequences. Singh and Strouse found that chunking direction changes arithmetic accuracy, with right-to-left helping.
- The practical lesson: do not trust a model to do exact arithmetic on long numbers; call a calculator tool, and if you must put numbers in a prompt, format them consistently.
</details>

---

## Key takeaways

- **What does indentation cost in each tokenizer?** `r50k_base` pays one token per space (16 spaces cost 16), while `cl100k_base` and `o200k_base` pay one token for up to 128 spaces; a line indented 8 levels costs 33 tokens against 3.
- **How are digits cut in `cl100k_base` and `o200k_base`?** In groups of three from the left, which held for all 199,999 integers tested, so `10485` is `104` + `85` and the ones digit sits in a 2-digit token.
- **Does `r50k_base` follow that rule?** Only for 73,446 of the 199,999 integers: it cuts `1234567890` as `123`, `45`, `678`, `90`.
- **Can token IDs move between tokenizers?** No: ID 18059 is ` Vegas` in `cl100k_base` and ` pharm` in `o200k_base`, because an ID is a row of one model's embedding table.
- **How much cheaper per token must an old tokenizer's model be to tie?** With 69 against 43 tokens it needs a 37.7% discount; a 30% discount still costs 12% more per task.
- **Where did `o200k_base` pay off in the lesson's benchmark?** Hindi: 14 tokens against 43 in `cl100k_base`, while code and JSON barely changed.
- **How much does the best tokenizer depend on the text?** In the nine-tokenizer table the best-to-worst ratio in bytes per token was 1.2 on English documentation, 1.9 on Python code, 4.3 on a Chinese paragraph and 5.3 on a Hindi paragraph, with a different winner for Hindi (`o200k_base`) and Chinese (DeepSeek-V3).

## Glossary: terms in one line

- **compression ratio**: how many bytes or words a tokenizer packs into one token on average, which sets cost per task.
- **cost per task**: tokens needed for the job times the price per token, the number to compare between models.
- **break-even discount**: the per-token price cut at which a model with a worse tokenizer costs the same per task, one minus the token-count ratio.
- **digit grouping**: how a tokenizer cuts numbers into tokens, such as three digits from the left, which decides where place values fall.
- **vocabulary ID**: the integer a token has in one tokenizer; it has no meaning in another.

---

## Further Reading & Sources

- [Hello GPT-4o (OpenAI)](https://openai.com/index/hello-gpt-4o/) - the "Language tokenization" table: 20 languages, token counts under the old and new tokenizer.
- [Introducing Meta Llama 3](https://ai.meta.com/blog/meta-llama-3/) - 128K-token vocabulary and "up to 15% fewer tokens compared to Llama 2".
- [Tokenization counts: the impact of tokenization on arithmetic in frontier LLMs (Singh and Strouse, 2024)](https://arxiv.org/abs/2402.14903) - left-to-right vs right-to-left number chunking.
- [tiktoken](https://github.com/openai/tiktoken) - the encodings measured in this lesson.

---

## Next

Continue to **[08-vocabulary-size-tradeoffs](../08-vocabulary-size-tradeoffs/README.md)** to analyze the mathematical trade-offs between vocabulary size, embedding memory, and softmax compute overhead.
