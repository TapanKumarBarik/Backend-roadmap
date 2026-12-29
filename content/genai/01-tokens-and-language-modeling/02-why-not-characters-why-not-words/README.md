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

## Going deeper: the byte-level penalty is (bytes per token) squared

The lesson's comparison used assumed ratios (1.3 tokens per word, 5.2 bytes per word). The real question is simpler and does not need either number. A subword tokenizer turns a text into $N_s$ tokens and a byte tokenizer turns the same text into $N_b$ bytes, and the average token is $N_b / N_s$ bytes long. Naive attention stores $N^2$ scores per head, so

$$\frac{\text{byte-level score matrix}}{\text{subword score matrix}} = \left(\frac{N_b}{N_s}\right)^2 = (\text{bytes per token})^2.$$

If a token averages 5 bytes, the byte model's matrix is 25 times larger; if the tokenizer fragments the text into 3-byte pieces, it is 9 times larger. The lab measures this on three kinds of text. Two honest limits apply: the samples are tiny (a few lines each), so the ratios are illustrations, not averages for a language; and the memory figure is for naive attention, which memory-efficient kernels avoid, although the compute and the generation steps still grow with the longer sequence.

### Two measurements on a real text: the long tail, and the spectrum

The lab's vocabulary had 27 words, which is too small to show how a real word vocabulary behaves. Python ships with a ready corpus: `pydoc_data.topics`, the text of 79 sections of the Python language reference (about 516,000 characters). Anyone with Python can rerun the two programs below. The numbers are for this text only: English documentation full of code snippets, not a general sample of English. (Python 3.12.14, `tiktoken` 0.14.0.)

**The long tail of words.** Split the 79 documents into two halves (alternate documents), build a word vocabulary from one half (lowercase `\w+` words, no stemming), and count what the other half contains that the vocabulary does not know. Then ask what a subword tokenizer does with the unknown ones.

```python
import re
from collections import Counter
import tiktoken
from pydoc_data.topics import topics

# 79 short documents from the Python reference manual that ships with Python itself.
names = sorted(topics)
train_docs = [topics[n] for i, n in enumerate(names) if i % 2 == 0]
test_docs = [topics[n] for i, n in enumerate(names) if i % 2 == 1]
word = re.compile(r"\w+")
train = [w.lower() for d in train_docs for w in word.findall(d)]
test = [w.lower() for d in test_docs for w in word.findall(d)]
counts = Counter(train)
print(f"train: {len(train):,} word occurrences, {len(counts):,} distinct words")
print(f"test : {len(test):,} word occurrences, {len(set(test)):,} distinct words")
print()
print(f"{'vocabulary':>16} {'embedding MiB':>13} {'unknown occurrences':>20} {'unknown distinct':>17}")
test_set = set(test)
for k in (500, 1000, 2000, len(counts)):
    vocab = {w for w, _ in counts.most_common(k)}
    unk_occ = sum(1 for w in test if w not in vocab)
    unk_dist = len(test_set - vocab)
    label = f"top {k:,}" if k < len(counts) else f"all {k:,}"
    mib = k * 4096 * 2 / 2**20
    print(f"{label:>16} {mib:>13.1f} {unk_occ / len(test):>19.1%} {unk_dist / len(test_set):>16.1%}")
print()
data = " ".join(test_docs).encode("utf-8")
print(f"byte-level view of the test text: {len(data):,} bytes, {len(set(data))} distinct values, 0 unknown")

# Heaps-style growth: new distinct words as the text gets longer
seen, marks = set(), {}
for i, w in enumerate(train + test, 1):
    seen.add(w)
    if i in (1000, 4000, 16000, 64000):
        marks[i] = len(seen)
print("distinct words after N occurrences:", marks)

# What are the words the full training vocabulary still does not know, and what does a subword tokenizer do with them?
enc = tiktoken.get_encoding("cl100k_base")
known = set(counts)
unseen = Counter(w for w in test if w not in known)
print()
print("most frequent unseen test words, with their cl100k_base pieces:")
for w, c in unseen.most_common(8):
    pieces = [enc.decode_single_token_bytes(i).decode("utf-8", "replace") for i in enc.encode(w)]
    print(f"  {w:18} x{c:<3} -> {pieces}")
once = sum(1 for c in unseen.values() if c == 1)
print(f"{len(unseen):,} distinct unseen words, {once:,} of them occur exactly once in the test text")
```

**Output:**

```text
train: 39,030 word occurrences, 2,945 distinct words
test : 31,137 word occurrences, 2,562 distinct words

      vocabulary embedding MiB  unknown occurrences  unknown distinct
         top 500           3.9               21.8%            81.1%
       top 1,000           7.8               14.0%            65.3%
       top 2,000          15.6                7.7%            43.0%
       all 2,945          23.0                5.4%            28.8%

byte-level view of the test text: 225,131 bytes, 104 distinct values, 0 unknown
distinct words after N occurrences: {1000: 333, 4000: 809, 16000: 1843, 64000: 3554}

most frequent unseen test words, with their cl100k_base pieces:
  guard              x18  -> ['guard']
  sep                x15  -> ['sep']
  sub                x15  -> ['sub']
  hand               x14  -> ['hand']
  defparameter       x14  -> ['def', 'parameter']
  chars              x14  -> ['chars']
  subpatterns        x13  -> ['sub', 'patterns']
  typevar            x13  -> ['type', 'var']
738 distinct unseen words, 366 of them occur exactly once in the test text
```

Read the table from the top. A vocabulary of the 500 most frequent training words still leaves 21.8% of the running test words unknown, and 81.1% of the distinct test words. Keeping every one of the 2,945 training words cuts the occurrence rate to 5.4%, but 28.8% of the distinct words in the test half are still new, because new words keep arriving: the distinct-word count grows from 333 after 1,000 occurrences to 3,554 after 64,000, and it does not level off. This is the long tail. The unseen words are mostly not typos. They are names (`defparameter`, `typevar`), compounds (`subpatterns`) and ordinary words that happened to appear in only one half, and about half of them (366 of 738) occur exactly once. A bigger word list shrinks the occurrence rate slowly and pays for it in table size (the embedding column), but it can never reach zero, because the next document brings new strings. The subword tokenizer's answer is in the last block: it covers every unseen word with pieces it already has, one piece for `guard` and two for `defparameter` (`def` and `parameter`). The byte view needs no list at all: 104 distinct values appear in the test half, all inside a 256-entry table.

**The spectrum on one text.** Now put real vocabularies on one axis with the byte baseline, and count the tokens each needs for the same 516,254 characters. The last column is the lesson's quadratic law applied to a ratio of lengths: the attention work of a design relative to `cl100k_base`, $(N / N_{\text{cl100k}})^2$, for the same text.

```python
import re
import tiktoken
from pydoc_data.topics import topics

text = "\n".join(topics[n] for n in sorted(topics))
words = len(re.findall(r"\w+", text))
nbytes = len(text.encode("utf-8"))
print(f"corpus: {len(topics)} documents, {len(text):,} characters, {nbytes:,} bytes, {words:,} words")
print()
print(f"{'tokenizer':12} {'vocab':>8} {'N tokens':>9} {'tokens/word':>11} {'bytes/token':>11} {'emb MiB':>8} {'attention work':>14}")

rows = []
for name in ("o200k_base", "cl100k_base", "gpt2"):
    enc = tiktoken.get_encoding(name)
    n = len(enc.encode(text, disallowed_special=()))
    rows.append((name, enc.n_vocab, n))
rows.append(("bytes", 256, nbytes))
# attention work relative to cl100k_base on the same text: (N / N_cl100k) squared
for name, v, n in rows:
    print(f"{name:12} {v:>8,} {n:>9,} {n / words:>11.2f} {nbytes / n:>11.2f} {v * 4096 * 2 / 2**20:>8.1f} {(n / rows[1][2]) ** 2:>13.2f}x")
```

**Output:**

```text
corpus: 79 documents, 516,254 characters, 517,459 bytes, 70,167 words

tokenizer       vocab  N tokens tokens/word bytes/token  emb MiB attention work
o200k_base    200,019   115,368        1.64        4.49   1562.6          1.01x
cl100k_base   100,277   114,826        1.64        4.51    783.4          1.00x
gpt2           50,257   157,554        2.25        3.28    392.6          1.88x
bytes             256   517,459        7.37        1.00      2.0         20.31x
```

Three things to read from this table. The vocabulary sizes span almost three orders of magnitude (256 to 200,019), and the embedding table at d=4096 in fp16 follows them (2 MiB to about 1.5 GiB). Going from 50,257 to 100,277 entries cut the token count by 27% and the attention work by almost half (the second-last column ratio is 1.88x for `gpt2`), but doubling again to 200,019 did not help on this text: `o200k_base` needs 115,368 tokens against 114,826, so its extra 100,000 rows buy nothing here, and they are the table that the model has to store. The byte row is 4.5 times longer than `cl100k_base` and costs 20 times the attention work, which is the (bytes per token) squared law from above, measured: $4.51^2 \approx 20.3$. Finally, `gpt2` needs 2.25 tokens per word where `cl100k_base` needs 1.64 on the same text. Is that gap about code? A separate run tests one suspect, runs of spaces (indentation):

```python
import re
import tiktoken
from pydoc_data.topics import topics

text = "\n".join(topics[n] for n in sorted(topics))
flat = re.sub(r" {2,}", " ", text)          # every run of spaces becomes one space
print(f"bytes: {len(text.encode()):,} -> {len(flat.encode()):,} after collapsing runs of spaces")
for name in ("gpt2", "cl100k_base"):
    enc = tiktoken.get_encoding(name)
    a = len(enc.encode(text, disallowed_special=()))
    b = len(enc.encode(flat, disallowed_special=()))
    print(f"{name:12} {a:>8,} tokens -> {b:>8,} tokens ({a - b:,} fewer)")
```

**Output:**

```text
bytes: 517,459 -> 483,945 after collapsing runs of spaces
gpt2          157,554 tokens ->  124,040 tokens (33,514 fewer)
cl100k_base   114,826 tokens ->  108,254 tokens (6,572 fewer)
```

The 42,728-token gap between `gpt2` and `cl100k_base` shrinks to 15,786 tokens once the runs of spaces are collapsed, so about two thirds of it is whitespace handling: collapsing them removed 33,514 tokens for `gpt2` but only 6,572 for `cl100k_base`, which already packs runs of spaces into fewer tokens. The lesson's "1.3 tokens per word" is a figure for plain prose; documentation with code sits above it for every tokenizer here (1.54 even for `cl100k_base` after the spaces are collapsed, computed as 108,254 / 70,167).

The two measurements are the two sides of the compromise in numbers: the first one shows why a closed word list cannot be completed, the second one shows how little the vocabulary has to grow before the sequence stops getting shorter. Lesson 08 asks where the optimum lies.

---

## Hands-on lab: where the vocabulary breaks and where the length bites

**Goal.** By the end you will have measured the unknown-word rate of a word-level vocabulary on text it has not seen, measured tokens per word and bytes per token for English, code and German with a real tokenizer, and turned those measurements into the attention-memory comparison the lesson only assumed.

**Setup.** Steps 1 and 3 are standard-library Python (Run button). Step 2 needs `tiktoken` (`pip install tiktoken`, version 0.14.0 produced the output).

### Step 1: Count the unknown words

A word-level model has a closed list of words. Build one from a short training text and test it on a text it has not seen, which contains two typos and a few new words.

```python
train = ("the database stores each order in a table and the service reads the table "
         "when a customer opens the page the cache keeps the last result so the page "
         "loads fast but when the cache expires the service must read the database again")
test = ("a customer opens the orders page and the service reads the table the new "
        "cachee layer keeps results for a minute and the page loads fast unless the "
        "databse is slow")

vocab = set(train.split())
words = test.split()
unknown = [w for w in words if w not in vocab]
print("word vocabulary built from the training text:", len(vocab), "words")
print("test text:", len(words), "words,", len(unknown), "unknown ->",
      f"{len(unknown) / len(words):.0%} become <UNK>")
print("unknown words:", unknown)

# A byte-level view of the same test text: every byte is already in a 256-entry table.
data = test.encode("utf-8")
print()
print("byte-level view:", len(data), "bytes,", len(set(data)), "distinct values, 0 unknown")
print("bytes per word in this text:", round(len(data) / len(words), 2))
```

**Output:**

```text
word vocabulary built from the training text: 27 words
test text: 31 words, 11 unknown -> 35% become <UNK>
unknown words: ['orders', 'new', 'cachee', 'layer', 'results', 'for', 'minute', 'unless', 'databse', 'is', 'slow']

byte-level view: 163 bytes, 23 distinct values, 0 unknown
bytes per word in this text: 5.26
```

More than a third of the test words are unknown, and not only the typos (`cachee`, `databse`): the plural `results` is unknown because only `result` was in the training text, and so are ordinary words such as `new`, `for` and `slow`. This is a toy vocabulary of 27 words, so the exact rate is meaningless; the mechanism is not. Every unseen form is an `<UNK>`, and a byte-level view of the same text has no unknown values by construction (163 bytes, 23 distinct values, all inside a 256-entry table).

### Step 2: Measure the real ratios

```python
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
samples = {
    "English prose": "the service reads the table when a customer opens the page and the cache keeps the last result so the page loads fast",
    "Python code": "def total(prices, tax):\n    return sum(p * (1 + tax) for p in prices if p > 0)\n",
    "German": "Die Donaudampfschifffahrtsgesellschaft prueft die Rindfleischetikettierung der Versicherungsunternehmen.",
}
print(f"{'text':14} {'words':>5} {'bytes':>5} {'tokens':>6} {'tokens/word':>11} {'bytes/token':>11}")
for name, s in samples.items():
    w, b, t = len(s.split()), len(s.encode("utf-8")), len(enc.encode(s))
    print(f"{name:14} {w:>5} {b:>5} {t:>6} {t / w:>11.2f} {b / t:>11.2f}")
```

**Output:**

```text
text           words bytes tokens tokens/word bytes/token
English prose     23   117     23        1.00        5.09
Python code       17    79     27        1.59        2.93
German             7   104     33        4.71        3.15
```

The lesson assumed 1.3 tokens per word for any text. Here common English words come out at 1.00 (every word of the sample is one token), code at 1.59, and a German sentence full of long compounds at 4.71. The last column is the number the Going deeper section needs: 5.09 bytes per token for the English prose but only 2.93 for the code and 3.15 for the German.

### Step 3: The attention table with measured ratios

The program below uses the numbers from Step 2 (words, bytes, tokens) for a 2,000-word document, with the lesson's formula: 32 heads, fp16, batch 1, one layer, naive attention.

```python
# (words, bytes, tokens) of each sample, copied from Step 2
measured = {
    "English prose": (23, 117, 23),
    "Python code": (17, 79, 27),
    "German": (7, 104, 33),
}
DOC_WORDS = 2000
HEADS, BYTES_PER_NUMBER = 32, 2          # 32 heads, fp16; batch 1, one layer, naive attention


def attention_mib(n):
    return HEADS * n * n * BYTES_PER_NUMBER / 2**20


print(f"{DOC_WORDS:,}-word document")
print(f"{'text':14} {'subword N':>9} {'byte N':>7} {'subword MiB':>11} {'byte MiB':>9} {'byte/subword':>12}")
for name, (w, b, t) in measured.items():
    n_sub = round(DOC_WORDS * t / w)
    n_byte = round(DOC_WORDS * b / w)
    a_sub, a_byte = attention_mib(n_sub), attention_mib(n_byte)
    print(f"{name:14} {n_sub:>9,} {n_byte:>7,} {a_sub:>11.1f} {a_byte:>9.1f} {a_byte / a_sub:>11.1f}x")
```

**Output:**

```text
2,000-word document
text           subword N  byte N subword MiB  byte MiB byte/subword
English prose      2,000  10,174       244.1    6317.8        25.9x
Python code        3,176   9,294       615.7    5272.1         8.6x
German             9,429  29,714      5426.4   53889.3         9.9x
```

Check the last column against Step 2: $5.09^2 = 25.9$, $2.93^2 = 8.6$ and $3.15^2 = 9.9$. The lesson's headline "about 25 times" is right for plain English prose and much too high for code or German, because the subword tokenizer already splits those into short pieces. Notice the second effect too: the German document needs 9,429 subword tokens against 2,000 for the English one, so the subword score matrix itself is 22 times larger (5,426 against 244 MiB). A tokenizer that fits a language poorly makes that language expensive before any byte-level idea is considered. Lesson 14 measures this properly.

### Change one thing and predict

Before running Step 3 again, predict which of the three texts has the **smallest** byte-to-subword memory ratio and why. Then change `DOC_WORDS` to 4,000 and predict what happens to the ratio column.

<details>
<summary>Answer</summary>

The Python code has the smallest ratio, 8.6x, because its subword tokens are the shortest (2.93 bytes each) and the ratio is bytes per token squared. Doubling `DOC_WORDS` to 4,000 doubles both sequence lengths, so every memory figure grows by a factor of 4 (the $N^2$ law), while the ratio column does not change at all: it depends on the text's bytes per token, not on its length.
</details>

### Stretch

Add a fourth sample to Steps 2 and 3: a paragraph in a language you read, or a block of your own code or log lines. Report tokens per word, bytes per token and the byte-to-subword memory ratio. Then explain, in two sentences, why a log line full of identifiers sits closer to the code row than to the English row.

### What you should have noticed

The lesson's three numbers (1.3 tokens per word, 5.2 bytes per word, 25 times) are not properties of "subwords" or "bytes"; they are properties of a tokenizer and a text. English prose of common words is the best case for subwords, so it is also where bytes look worst. For code and non-English text the gap is narrower, but the subword sequence is longer to begin with. Measure the ratio on your own data before you reason about cost.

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

## Key takeaways

- **What happens to words a word-level vocabulary has not seen?** Each becomes the unknown token: in the lab 11 of 31 test words (35%) were unknown, including `results` because only `result` was in the training text, while a byte-level view had no unknown values.
- **What is the byte-level attention penalty, exactly?** The score-matrix ratio is (bytes per token) squared: 25.9x for the English sample, 9.9x for German and 8.6x for code.
- **Is 1.3 tokens per word a constant?** No: the lab measured 1.00 for common English words, 1.59 for code and 4.71 for a German compound sentence in `cl100k_base`.
- **What happens to naive attention memory when a document doubles in length?** It grows 4x, because the score matrix holds N squared numbers per head, and the byte-to-subword ratio stays the same.
- **How big are the embedding tables of the three designs?** For d=4096 in fp16, 500,000 words take 3,906 MiB, 100,000 subwords 781 MiB and 256 bytes 2 MiB.
- **Does this make byte-level models impossible?** No: FlashAttention avoids storing the matrix, and ByT5 and MambaByte are real byte-level models, but compute and generation steps still grow with the longer sequence.
- **Can a bigger word list ever remove unknown words?** No: on 79 Python reference documents, a vocabulary of every word in one half still left 28.8% of the distinct words in the other half unknown (5.4% of the running words), because the distinct-word count keeps growing with text length.
- **Does a bigger subword vocabulary always shorten the sequence?** No: on the same 516,254 characters `gpt2` (50,257 entries) needed 157,554 tokens, `cl100k_base` (100,277) 114,826 and `o200k_base` (200,019) 115,368, so the gains stop while the embedding table keeps doubling.

## Glossary: terms in one line

- **unknown token (UNK)**: the placeholder a closed-vocabulary tokenizer emits for anything it has no entry for.
- **subword token**: a frequent piece of a word, so common words stay whole and rare ones split into known parts.
- **attention score matrix**: the table of one score per pair of positions, N times N numbers per head and layer.
- **bytes per token**: the average length of a token in UTF-8 bytes, which sets how much longer a byte-level sequence is.
- **embedding table**: one row of d_model numbers for every vocabulary entry, so its size is vocabulary times d_model times bytes per number.
- **long tail**: the many words that occur once or never in any given text, which is why a closed word list always leaves some words unknown.

---

## Further Reading & Sources

- [FlashAttention (Dao et al., 2022)](https://arxiv.org/abs/2205.14135) - states that self-attention's time and memory complexity are quadratic in sequence length, and avoids storing the full matrix.
- [ByT5: Towards a token-free future with pre-trained byte-to-byte models (Xue et al., 2021)](https://arxiv.org/abs/2105.13626) - byte-level models: benefits and the longer-sequence cost.
- [MambaByte: Token-free Selective State Space Model (Wang et al., 2024)](https://arxiv.org/abs/2401.13660) - a byte-level model built on a state space model instead of attention.

---

## Next

Continue to **[03-byte-pair-encoding-explained](../03-byte-pair-encoding-explained/README.md)** to master the exact algorithmic mechanics of Byte-Pair Encoding (BPE).
