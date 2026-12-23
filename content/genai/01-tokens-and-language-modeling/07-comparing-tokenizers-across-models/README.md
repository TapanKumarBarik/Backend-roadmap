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

## Further Reading & Sources

- [Hello GPT-4o (OpenAI)](https://openai.com/index/hello-gpt-4o/) - the "Language tokenization" table: 20 languages, token counts under the old and new tokenizer.
- [Introducing Meta Llama 3](https://ai.meta.com/blog/meta-llama-3/) - 128K-token vocabulary and "up to 15% fewer tokens compared to Llama 2".
- [Tokenization counts: the impact of tokenization on arithmetic in frontier LLMs (Singh and Strouse, 2024)](https://arxiv.org/abs/2402.14903) - left-to-right vs right-to-left number chunking.
- [tiktoken](https://github.com/openai/tiktoken) - the encodings measured in this lesson.

---

## Next

Continue to **[08-vocabulary-size-tradeoffs](../08-vocabulary-size-tradeoffs/README.md)** to analyze the mathematical trade-offs between vocabulary size, embedding memory, and softmax compute overhead.
