# Why Not Characters? Why Not Words? The Subword Compromise

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Token Granularity:**
> **Subwords balance vocabulary memory against attention compute.** Whole-word tokenizers require massive vocabularies ($|\mathcal{V}| > 10^6$) that destroy memory and fail on typos (`<UNK>`). Pure character tokenizers create about $5\times$ longer sequences, and because Transformer self-attention compares every pair of positions ($O(N^2)$), a $5\times$ sequence length means about **$25\times$ more attention work** (and, in a naive implementation, $25\times$ more attention-score memory). Subwords (Byte-Pair Encoding) are the practical middle: no unknown words, and sequences only about $1.3\times$ the word count.

---

## 1. Visual Mental Models: The Token Granularity Spectrum

Every language model faces a fundamental architectural trade-off between **Vocabulary Dimension ($|\mathcal{V}|$)** and **Sequence Length ($N$)**:

```mermaid
flowchart TD
    W["1. Whole-Word: 500k+ vocab, 1x len (assumed)<br/>Flaw: OOV (&lt;UNK&gt;) & huge embedding tables"] <--> S["2. Subword (BPE / WordPiece): 32k–128k vocab, 1.3x len (assumed)<br/>Golden Mean: Zero OOV, high compression, bounded VRAM"]
    S <--> C["3. Character / Byte: 256 vocab, ~5x len (assumed)<br/>Flaw: Quadratic Attention O(N^2) GPU meltdown"]
```

---

## 2. Quantitative Trade-off Matrix

| Metric | Whole-Word Tokenization | Subword Tokenization (BPE) | Pure Character / Byte Tokenization |
| :--- | :--- | :--- | :--- |
| **Vocabulary Size ($|\mathcal{V}|$)** (typical) | $500,000$ or more | $32,000 - 200,000$ | **$256$ (Bytes)** |
| **Embedding table, fp16** ($d=4096$; rows: 500,000 / 100,000 / 256) | $3{,}906\text{ MiB}$ | $781\text{ MiB}$ | **$2\text{ MiB}$** |
| **Sequence Length ($N$) for 1,000 Words** (assumed ratios) | $1,000$ tokens | $1,300$ tokens | $5,200$ bytes |
| **Attention-score memory, naive attention ($N^2$)** | $1.0\times$ (baseline) | $1.69\times$ ($1.3^2$) | **$27.04\times$ ($5.2^2$)** |
| **Handling of Typos & Slang** | Fails (`<UNK>`) | **Splits into known subwords** | Encodes individual letters |
| **Agglutinative Languages (German/Finnish)** | Completely broken | **Splits compound words naturally** | Spells character by character |

---

## 3. The Mathematics of Attention Explosion: $O(N^2)$

Why do pure character or byte models cost so much more? Self-attention compares every position with every other, so the score matrix of one layer holds $N^2$ numbers per head. With a naive implementation that stores it:

$$\text{Score matrix size} = B \times H \times N^2 \times 2 \text{ bytes (fp16)}$$
$$\text{where } B = \text{Batch Size}, \quad H = \text{Attention Heads}, \quad N = \text{Sequence Length}$$

```
Comparison for a 2,000-word document (batch 4, 32 heads, fp16, ONE layer),
using the assumed ratios 1.3 tokens per word and 5.2 bytes per word:

1. Subword tokenizer (2,600 tokens):
   4 * 32 * 2,600^2 * 2 bytes  = 1.73 GB

2. Byte-level tokenizer (10,400 bytes):
   4 * 32 * 10,400^2 * 2 bytes = 27.7 GB   (more than a 24 GB GPU holds)
```

A $4\times$ longer sequence gives a $16\times$ larger score matrix ($4^2$). That is the quadratic law at work. As Section 4 notes, memory-efficient kernels such as [FlashAttention](https://arxiv.org/abs/2205.14135) avoid storing this matrix, so treat the gigabytes as the cost of the naive method; the $N^2$ growth in compute remains.

---

## 4. Worked Example: Switching to Bytes Without Budgeting for Attention

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A team that trains models on long reports considers dropping the subword tokenizer for a byte-level one, to get rid of the vocabulary and its edge cases. Their documents are 8,000 words. They assume 6 bytes per word including the space and 1.3 tokens per word for a subword tokenizer. The model has 32 attention heads, and they run attention that **materializes the full score matrix** in fp16 (2 bytes per number), one layer at a time, batch size 1.

**The arithmetic.**

| | Sequence length $N$ | Score matrix per layer: $32 \times N^2 \times 2$ bytes |
| :--- | ---: | ---: |
| Subword (8,000 x 1.3) | 10,400 tokens | $32 \times 10{,}400^2 \times 2 = 6.9\text{ GB}$ |
| Byte-level (8,000 x 6) | 48,000 bytes | $32 \times 48{,}000^2 \times 2 = 147.5\text{ GB}$ |

The sequence is $48{,}000 / 10{,}400 \approx 4.6\times$ longer, so the score matrix is $4.6^2 \approx 21\times$ larger. At 147.5 GB, a single layer's scores exceed the 80 GB of memory on one 80 GB accelerator, so the job fails with an out-of-memory error before any learning happens. The tiny embedding table (256 rows) saved a few hundred MiB; the attention matrix cost 140 GB more.

```mermaid
sequenceDiagram
    autonumber
    participant Plan as Plan
    participant Cfg as Training config
    participant GPU as 80 GB accelerator

    Plan->>Cfg: Byte-level tokenizer, vocabulary of 256
    Cfg->>GPU: 8,000-word document becomes 48,000 positions
    Note over GPU: Score matrix: 32 heads x 48,000 x 48,000 x 2 bytes = 147.5 GB
    GPU-->>Cfg: Out of memory
```

### What Went Wrong, and the Fix

- **The flaw**: judging the byte-level design by its vocabulary (small) and not by its sequence length (long). Attention cost grows with the square of $N$.
- **A caveat that matters**: memory-efficient attention kernels such as [FlashAttention](https://arxiv.org/abs/2205.14135) compute attention in blocks and never store the full $N \times N$ matrix, so with them the *memory* problem above shrinks a lot. The *compute* still grows with $N^2$, and the byte sequence is still 4.6x longer to process and to generate. So the example shows the naive cost, not a law that byte models are impossible: [ByT5](https://arxiv.org/abs/2105.13626) and [MambaByte](https://arxiv.org/abs/2401.13660) are real byte-level models that pay for the longer sequences in other ways.
- **The fix for this plan**: keep a subword tokenizer (10,400 positions, 6.9 GB for the same matrix), or budget sequence length first and choose the tokenizer second.
---

## 5. Runnable Python Example: Token Efficiency Calculator

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it.

### Python (`token_efficiency_calculator.py`)

```python
from dataclasses import dataclass

@dataclass
class TokenizationSizing:
    strategy: str
    vocab_size: int
    seq_length: int
    embedding_mib: float
    attention_mib: float

def compute_model_footprint(
    word_count: int,
    strategy: str,
    d_model: int = 4096,
    num_heads: int = 32,
    batch_size: int = 1
) -> TokenizationSizing:
    """Calculates embedding memory and self-attention tensor memory (in MiB; 1 MiB = 1,048,576 bytes)."""
    if strategy == "word":
        vocab_size = 500_000
        seq_len = int(word_count * 1.0)
    elif strategy == "subword":
        vocab_size = 100_000
        seq_len = int(word_count * 1.3)
    elif strategy == "character":
        vocab_size = 256
        seq_len = int(word_count * 5.2)
    else:
        raise ValueError("Unknown strategy")

    # Embedding Table: Vocab * d_model * 2 bytes (fp16)
    embed_mib = (vocab_size * d_model * 2) / (1024 * 1024)

    # Attention Matrix per layer: Batch * Heads * N^2 * 2 bytes
    attn_mib = (batch_size * num_heads * (seq_len ** 2) * 2) / (1024 * 1024)

    return TokenizationSizing(
        strategy=strategy,
        vocab_size=vocab_size,
        seq_length=seq_len,
        embedding_mib=round(embed_mib, 2),
        attention_mib=round(attn_mib, 2),
    )

if __name__ == "__main__":
    words = 2000
    print(f"=== SIZING FOOTPRINT FOR {words:,} WORDS ===")
    for strat in ["word", "subword", "character"]:
        res = compute_model_footprint(words, strat)
        print(f"\nStrategy: {res.strategy.upper()}")
        print(f"  Vocab Size:        {res.vocab_size:,}")
        print(f"  Sequence Length:   {res.seq_length:,} tokens")
        print(f"  Embedding Table:   {res.embedding_mib:8.2f} MiB")
        print(f"  Attention Layer:   {res.attention_mib:8.2f} MiB")
```

**Output:**

```text
=== SIZING FOOTPRINT FOR 2,000 WORDS ===

Strategy: WORD
  Vocab Size:        500,000
  Sequence Length:   2,000 tokens
  Embedding Table:    3906.25 MiB
  Attention Layer:     244.14 MiB

Strategy: SUBWORD
  Vocab Size:        100,000
  Sequence Length:   2,600 tokens
  Embedding Table:     781.25 MiB
  Attention Layer:     412.60 MiB

Strategy: CHARACTER
  Vocab Size:        256
  Sequence Length:   10,400 tokens
  Embedding Table:       2.00 MiB
  Attention Layer:    6601.56 MiB
```

The attention figure uses the same formula as Section 3 for batch 1 and one layer, and the ratios are the assumed ones: the character-level sequence is 5.2x longer and its score matrix $27\times$ larger ($6{,}601.56 / 244.14 = 27.04$), while the embedding table is 1,953x smaller ($3{,}906.25 / 2.00$).

---

## 6. Practical CLI Workflows

Observe how subwords elegantly split compound words and rare terminology compared to words and characters:

```bash
python -c "
import tiktoken
enc = tiktoken.get_encoding('cl100k_base')

terms = [
    'database',
    'unconditionally',
    'Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz',
    'microservices_v2_prod'
]

print('{:<30} | {:<6} | {}'.format('Term', 'Tokens', 'Subword Chunks'))
print('-' * 65)
for t in terms:
    ids = enc.encode(t)
    chunks = [enc.decode_single_token_bytes(i).decode('utf-8', errors='replace') for i in ids]
    print(f'{t[:28]:<30} | {len(ids):<6} | {chunks}')
"
```

**Expected Output:**
```
Term                           | Tokens | Subword Chunks
-----------------------------------------------------------------
database                       | 1      | ['database']
unconditionally                | 2      | ['un', 'conditionally']
Rindfleischetikettierungsübe   | 23     | ['R', 'ind', 'f', 'le', 'isch', 'et', 'ik', 'ett', 'ier', 'ungs', 'über', 'w', 'ach', 'ung', 'sa', 'uf', 'gaben', 'über', 'trag', 'ung', 'sg', 'es', 'etz']
microservices_v2_prod          | 5      | ['micro', 'services', '_v', '2', '_prod']
```

A common word is **1 token**. Rare words and identifiers are sliced into pieces; the pieces are chosen by frequency, not by meaning, so they are not always morphemes (`un|conditionally`, and the German compound above breaks mid-word). What the tokenizer guarantees is coverage, with no unknown word.

---

## 7. Operational Validation Checkpoints

Confirm your understanding of token granularity trade-offs.

<details>
<summary><b>Checkpoint 1: Why does German or Finnish challenge whole-word tokenizers more than English?</b></summary>

**Agglutination and Compounding:**
German and Finnish freely create new compound words by concatenating roots (*"Donaudampfschifffahrtsgesellschaftskapitän"*).
- In a **whole-word tokenizer**, every compound must exist in the dictionary as an exact entry. If missing, it becomes `<UNK>`.
- In a **subword tokenizer**, the compound is split into known pieces, so nothing is unknown. Be honest about the quality, though: `cl100k_base` splits this word into 17 pieces (`D`, `ona`, `ud`, `amp`, `fs`, `ch`, ... `ellschaft`, `sk`, `ap`, `it`, `än`), most of which are not the roots `Donau`, `dampf`, `schiff`. Coverage is guaranteed; linguistic neatness is not.
</details>

<details>
<summary><b>Checkpoint 2: Could we use character tokenizers if we replaced standard attention with linear attention?</b></summary>

**Architectural Nuance:**
Partly. Architectures whose cost grows linearly with length make byte-level modeling more affordable: [MambaByte](https://arxiv.org/abs/2401.13660) applies a state space model to raw bytes, and its authors report matching or beating subword Transformers on language modeling. [ByT5](https://arxiv.org/abs/2105.13626) shows a standard Transformer can work on bytes, with the sequence-length cost its abstract points out.
However, even with cheaper attention:
1. The sequence is still several times longer, so each training example costs more steps and the model must spread its context window over fewer words.
2. Generation is autoregressive: one forward pass per generated item. With the assumed ratios, a 500-word response needs about **2,600 passes** at 5.2 bytes per word versus **650 passes** at 1.3 tokens per word.
</details>

<details>
<summary><b>Checkpoint 3: What is the primary drawback of setting the vocabulary size too large (e.g. $|\mathcal{V}| = 1,000,000$)?</b></summary>

**The Vocabulary Inflation Penalty:**
1. **Embedding Matrix Memory:** At $d_{\text{model}} = 4096$, the input embedding and output unembedding matrices would consume:
   $$2 \times (1,000,000 \times 4096 \times 2\text{ bytes}) \approx 16.4\text{ GB}$$
   in fp16, if the input and output matrices are separate (tying them halves it; Lesson 08 covers this).
2. **Softmax Compute Overhead:** Computing the final probability distribution over 1,000,000 classes on every single token step slows down GPU generation throughput.
</details>

---

## Further Reading & Sources

- [FlashAttention (Dao et al., 2022)](https://arxiv.org/abs/2205.14135) - states that self-attention's time and memory complexity are quadratic in sequence length, and avoids storing the full matrix.
- [ByT5: Towards a token-free future with pre-trained byte-to-byte models (Xue et al., 2021)](https://arxiv.org/abs/2105.13626) - byte-level models: benefits and the longer-sequence cost.
- [MambaByte: Token-free Selective State Space Model (Wang et al., 2024)](https://arxiv.org/abs/2401.13660) - a byte-level model built on a state space model instead of attention.

---

## Next

Continue to **[03-byte-pair-encoding-explained](../03-byte-pair-encoding-explained/README.md)** to master the exact algorithmic mechanics of Byte-Pair Encoding (BPE).
