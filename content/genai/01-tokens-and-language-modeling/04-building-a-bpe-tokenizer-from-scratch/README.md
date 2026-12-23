# Building a BPE Tokenizer from Scratch

> **Difficulty**: Advanced | **Estimated Time**: 45m | **Hands-On**: Mandatory Code Implementation

> [!TIP]
> **The Golden Rule of Tokenizer Engineering:**
> **Decode bytes, not characters.** In a Byte-Level BPE tokenizer, never attempt to decode individual intermediate token IDs into Unicode strings during processing. A single 4-byte emoji may be split across several tokens (in the program below, four one-byte tokens). Concatenate all token byte slices into a **single unified byte buffer** first, and decode the entire buffer as UTF-8 in a single atomic step.

---

## 1. Visual Mental Models: The Byte-Level Tokenizer Engine

To understand how modern tokenizers (like OpenAI's `tiktoken` or HuggingFace's `tokenizers`) operate under the hood, we engineer a **Byte-Level Byte-Pair Encoding (BBPE)** tokenizer from first principles.

**Step 1: Regex Pre-Tokenization & Byte Mapping**

```mermaid
flowchart TD
    InputText["Raw Text"] --> RegexSplit["Regex Splitter (cl100k pattern) -> ['Hello', ' world', '!']"]
    RegexSplit --> RawBytes["UTF-8 Bytes: [72,101,108,108,111], [32,119,...], [33]"]
```

**Step 2: Iterative Merge & Atomic Decoding**

```mermaid
flowchart TD
    RawBytes["UTF-8 Byte List"] --> RankCheck{"Adjacent pair in Merge Table?"}
    RankCheck -->|Yes: Lowest Rank| MergePair["Merge (108, 108) -> 256 ('ll')"] --> RankCheck
    RankCheck -->|No| FinalTokens["Token IDs -> Concat Bytes -> UTF-8 Decode"]
```

---

## 2. Tokenizer Architecture Specifications

```
Vocabulary Mapping Architecture:
[0 ... 255]       : The 256 fundamental UTF-8 byte values (Base Alphabet)
[256]             : First learned merge (e.g., b'e' + b' ' -> 256)   (illustrative)
[257]             : Second learned merge (e.g., b't' + b'h' -> 257)
...
[256 + K - 1]     : Final learned merge (where K is target merge count)
```

This is the simple layout used by teaching implementations such as Andrej Karpathy's [minbpe](https://github.com/karpathy/minbpe) (256 byte tokens, then merges numbered from 256). Production tokenizers number their tokens differently: in `cl100k_base`, as Lesson 00 showed, the ID of `Token` is 3404 and the byte `0xA4` is 97.

| Component | Responsibility | Implementation Standard |
| :--- | :--- | :--- |
| **Base Alphabet** | Maps byte values $0..255$ directly to initial token IDs. | Guarantees zero Out-Of-Vocabulary (`<UNK>`) failures. |
| **Pre-Tokenization Regex** | Slices text into words, contractions, and punctuation chunks. | Prevents merges from crossing punctuation or whitespace boundaries. |
| **Merge Priority Map** | Hash map: `(token_a, token_b) -> merge_rank`. | Evaluated in $O(1)$ time to select the lowest-rank pair. |
| **Vocab Inversion Table** | Hash map: `token_id -> bytes`. | Reverses IDs to exact byte sequences during decoding. |

---

## 3. Worked Example: A Merge Loop That Does Not Advance

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** An in-house tokenizer applies one merge rule at a time to a list of IDs. A tired author writes the inner loop so that the index `i` moves only when a pair *matches*. For most inputs the pair matches somewhere early and the loop finishes, so the unit tests, which use ordinary words, pass.

The two programs below are stdlib-only, so they have a Run button. The buggy one carries a step limit so that the page cannot hang; a service without that guard would spin forever on the same input.

```python
def merge_buggy(ids, pair, new_id, limit=50):
    """The bug: nothing advances i when the pair does not match here."""
    ids, i, steps = list(ids), 0, 0
    while i < len(ids) - 1:
        steps += 1
        if steps > limit:
            return None, steps          # a real service would just spin here
        if (ids[i], ids[i + 1]) == pair:
            ids[i:i + 2] = [new_id]
            i += 1
        # missing: else: i += 1


def merge_fixed(ids, pair, new_id):
    out, i = [], 0
    while i < len(ids):
        if i < len(ids) - 1 and (ids[i], ids[i + 1]) == pair:
            out.append(new_id)
            i += 2                      # skip both halves of the pair
        else:
            out.append(ids[i])
            i += 1                      # always advance
    return out


print("buggy, input [5, 6, 7], pair (6, 7):", merge_buggy([5, 6, 7], (6, 7), 256))
print("fixed, input [5, 6, 7], pair (6, 7):", merge_fixed([5, 6, 7], (6, 7), 256))
print("fixed, five zero bytes, pair (48, 48):", merge_fixed([48] * 5, (48, 48), 256))
print("fixed, 1000 zero bytes: first merge pass gives", len(merge_fixed([48] * 1000, (48, 48), 256)), "ids")
```

**Output:**

```text
buggy, input [5, 6, 7], pair (6, 7): (None, 51)
fixed, input [5, 6, 7], pair (6, 7): [5, 256]
fixed, five zero bytes, pair (48, 48): [256, 256, 48]
fixed, 1000 zero bytes: first merge pass gives 500 ids
```

The buggy loop reaches the limit on `[5, 6, 7]`: position 0 holds `5`, which does not match, and `i` never moves. Input whose first pair happens to match avoids it, which is why such a bug survives ordinary tests.

### What Went Wrong, and the Fix

- **The flaw**: a loop whose index advances only on one branch. The rule to remember: after a match, advance by 2 (both halves are consumed); otherwise advance by 1. Every path through the loop must move `i` forward.
- **Overlap is a rule, not a detail**: in `[48, 48, 48, 48, 48]` with the pair `(48, 48)`, the left-to-right scan gives `[256, 256, 48]`. A scan from the right would give `[48, 256, 256]`. Training and encoding must use the same scan order, or token IDs differ between them.
- **The fix**: the fixed function above, plus fuzz inputs made of repeated bytes (`"0" * 1000`, `"\x00" * 500`). The program in Section 4 runs those and checks `decode(encode(x)) == x`.
---

## 4. Runnable Python Example: Full Byte-Level BPE Tokenizer

The program below needs `regex`, which the browser's Python does not have, so it has no Run button. Run it on your machine (`pip install regex`); the output shown was produced by running it.

### Python (`byte_level_bpe.py`)

```python
import regex as re
from typing import List, Dict, Tuple

# The cl100k_base (GPT-4) split pattern from tiktoken 0.14.0
GPT4_SPLIT_PATTERN = r"""'(?i:[sdmt]|ll|ve|re)|[^\r\n\p{L}\p{N}]?+\p{L}++|\p{N}{1,3}+| ?[^\s\p{L}\p{N}]++[\r\n]*+|\s++$|\s*[\r\n]|\s+(?!\S)|\s"""

class ByteLevelBPE:
    def __init__(self):
        # 1. Base vocabulary: 256 bytes -> token IDs 0..255
        self.vocab: Dict[int, bytes] = {i: bytes([i]) for i in range(256)}
        # Merge dictionary: (token_a, token_b) -> new_token_id
        self.merges: Dict[Tuple[int, int], int] = {}
        self.compiled_pattern = re.compile(GPT4_SPLIT_PATTERN)

    def _get_stats(self, token_chunks: List[List[int]]) -> Dict[Tuple[int, int], int]:
        """Counts frequency of all adjacent token pairs."""
        counts: Dict[Tuple[int, int], int] = {}
        for chunk in token_chunks:
            for i in range(len(chunk) - 1):
                pair = (chunk[i], chunk[i + 1])
                counts[pair] = counts.get(pair, 0) + 1
        return counts

    def train(self, text: str, target_vocab_size: int = 300):
        """Trains BPE merge rules on raw text."""
        # Pre-tokenize into regex chunks and convert to bytes
        chunks = [list(chunk.encode("utf-8")) for chunk in self.compiled_pattern.findall(text)]
        next_id = 256

        while next_id < target_vocab_size:
            stats = self._get_stats(chunks)
            if not stats:
                break
            
            # Find most frequent pair
            best_pair = max(stats, key=stats.get)
            if stats[best_pair] < 2:
                break # Stop if no pair appears at least twice

            # Register new token and merge rule
            self.merges[best_pair] = next_id
            self.vocab[next_id] = self.vocab[best_pair[0]] + self.vocab[best_pair[1]]

            # Replace pair in all chunks
            new_chunks = []
            for chunk in chunks:
                new_chunk = []
                i = 0
                while i < len(chunk):
                    if i < len(chunk) - 1 and (chunk[i], chunk[i + 1]) == best_pair:
                        new_chunk.append(next_id)
                        i += 2 # CRITICAL: Advance by 2 to prevent infinite loops!
                    else:
                        new_chunk.append(chunk[i])
                        i += 1
                new_chunks.append(new_chunk)
            chunks = new_chunks
            next_id += 1

    def encode(self, text: str) -> List[int]:
        """Encodes text string into a list of token IDs."""
        raw_chunks = self.compiled_pattern.findall(text)
        token_ids = []

        for chunk_str in raw_chunks:
            chunk = list(chunk_str.encode("utf-8"))
            while len(chunk) >= 2:
                # Find all pairs in current chunk that exist in our merge table
                pairs = [(chunk[i], chunk[i + 1]) for i in range(len(chunk) - 1)]
                # Find the pair with the lowest merge rank
                candidate_pair = min(pairs, key=lambda p: self.merges.get(p, float("inf")))
                
                if candidate_pair not in self.merges:
                    break # No more mergeable pairs

                merged_id = self.merges[candidate_pair]
                new_chunk = []
                i = 0
                while i < len(chunk):
                    if i < len(chunk) - 1 and (chunk[i], chunk[i + 1]) == candidate_pair:
                        new_chunk.append(merged_id)
                        i += 2
                    else:
                        new_chunk.append(chunk[i])
                        i += 1
                chunk = new_chunk
            token_ids.extend(chunk)

        return token_ids

    def decode(self, token_ids: List[int]) -> str:
        """Decodes token IDs by concatenating raw byte slices and decoding UTF-8."""
        byte_stream = b"".join(self.vocab[tid] for tid in token_ids)
        return byte_stream.decode("utf-8", errors="replace")

if __name__ == "__main__":
    training_data = "Database systems process transactions. Distributed databases scale transactions. ACID transactions guarantee consistency."
    
    tokenizer = ByteLevelBPE()
    tokenizer.train(training_data, target_vocab_size=280)

    sample = "Distributed database consistency 🚀"
    encoded_ids = tokenizer.encode(sample)
    decoded_text = tokenizer.decode(encoded_ids)

    print("=== BYTE-LEVEL BPE FROM SCRATCH ===")
    print(f"Original Text:   '{sample}'")
    print(f"Encoded Token IDs: {encoded_ids}")
    print(f"Decoded String:  '{decoded_text}'")
    print(f"Verification:    {'PASSED' if sample == decoded_text else 'FAILED'}")

    # Why the golden rule says "decode bytes, not characters": the rocket is four byte tokens.
    emoji_ids = encoded_ids[-4:]
    print(f"Last 4 token IDs decoded one at a time: {[tokenizer.decode([t]) for t in emoji_ids]}")
    print(f"Last 4 token IDs decoded together:      {tokenizer.decode(emoji_ids)!r}")

    # Edge cases from the worked example: repeated bytes must terminate and round-trip.
    for stress in ["0" * 1000, "\x00" * 500, "aaa aaa aaa", "héllo wörld 字 🚀🚀🚀"]:
        assert tokenizer.decode(tokenizer.encode(stress)) == stress
    print("Stress strings (repeats, NUL bytes, accents, emoji): round-trip OK")
```

**Output** (the training text is tiny, so only a few merges form and the emoji stays four byte tokens):

```text
=== BYTE-LEVEL BPE FROM SCRATCH ===
Original Text:   'Distributed database consistency 🚀'
Encoded Token IDs: [68, 105, 115, 258, 105, 98, 117, 257, 100, 32, 100, 273, 32, 99, 259, 105, 275, 110, 99, 121, 32, 240, 159, 154, 128]
Decoded String:  'Distributed database consistency 🚀'
Verification:    PASSED
Last 4 token IDs decoded one at a time: ['�', '�', '�', '�']
Last 4 token IDs decoded together:      '🚀'
Stress strings (repeats, NUL bytes, accents, emoji): round-trip OK
```

---

## 5. Practical CLI Workflows

Verify that our custom BPE correctly handles 4-byte UTF-8 emojis without splitting bytes by executing this Python test in the terminal:

```bash
python -c "
text = '🚀'
raw_bytes = list(text.encode('utf-8'))
print(f'Emoji: {text}')
print(f'UTF-8 Byte Sequence: {raw_bytes}')
print(f'Reconstructed: {bytes(raw_bytes).decode(\"utf-8\")}')
"
```

**Expected Output:**
```
Emoji: 🚀
UTF-8 Byte Sequence: [240, 159, 154, 128]
Reconstructed: 🚀
```

---

## Going deeper: why encoding looks quadratic, why it usually is not, and how a heap fixes the worst case

Checkpoint 3 says the lesson's `encode` is $O(N^2)$ for a chunk of $N$ bytes and that a priority queue gives $O(N \log N)$. Here is the mechanism step by step, so you can check it rather than take it on trust.

The lesson's loop does two things per pass: it scans all adjacent pairs to find the one with the lowest rank (about $N$ looks), then scans again to merge that pair everywhere (another $N$). It repeats until no pair is in the merge table. If every pass can merge only one place, there are about $N$ passes, and the total is about $N$ times $2N$.

The faster version keeps the pieces in a linked list and the candidate pairs in a heap ordered by rank. It pops the lowest-rank pair, checks that it is still valid (an entry is stale if one of its two pieces has changed since it was pushed), merges, and pushes the two new neighbouring pairs. Each merge touches a constant number of entries, so the work is about one heap operation per merge, and each heap operation costs $O(\log N)$.

Two things keep the slow version from mattering in practice. A real word is short (the regex cuts text into words, digit groups and punctuation runs), so $N$ is a few bytes. And real merges are applied in rounds that touch many places at once. The worst case needs one long chunk with a chain of rules in which each pass can merge only once; the lab builds exactly that. The regex therefore does a second job besides keeping merges inside words: by cutting text into short chunks it keeps $N$ small (that is reasoning, not something the lab measures).

---

## Hands-on lab: split, check, count the work, and stream half a character

**Goal.** By the end you will have shown that pre-tokenization keeps merges inside words, checked tiktoken's real split pattern against its encoder, counted the work of the lesson's encoder against a heap-based one on a worst-case input (and shown they give identical answers), and watched a streamed response print a replacement character until the last byte of an emoji arrives.

**Setup.** Steps 1 and 3 are standard-library Python (Run button). Steps 2 and 4 need `tiktoken` and `regex` (`pip install tiktoken regex`; tiktoken 0.14.0 produced the output).

### Step 1: What the split pattern prevents

Train 40 merges twice on the same text: once on the whole text as one chunk, once after splitting it with a small stand-in for the GPT pattern (a word with its leading space, a punctuation run, or other whitespace). Then count the learned pieces that cross a word boundary.

```python
import re
from collections import Counter

TEXT = ("The model reads tokens, and the tokens are numbers. The tokenizer cuts the text, "
        "and the model reads the pieces. A token is a piece, and a piece is a number. "
        "The text is cut, the pieces are counted, and the numbers go to the model. ") * 3

# A small, ASCII-only stand-in for the GPT split pattern: words (with the space before them), punctuation runs, other spaces.
SPLIT = re.compile(r" ?[A-Za-z0-9]+| ?[^\sA-Za-z0-9]+|\s+")


def train(chunks, n_merges):
    chunks = [list(c.encode("utf-8")) for c in chunks]
    tokens = {i: bytes([i]) for i in range(256)}
    merges = []
    for k in range(n_merges):
        counts = Counter()
        for c in chunks:
            counts.update(zip(c, c[1:]))
        if not counts:
            break
        pair, _ = max(counts.items(), key=lambda kv: (kv[1], kv[0]))
        new_id = 256 + k
        tokens[new_id] = tokens[pair[0]] + tokens[pair[1]]
        merges.append(new_id)
        new_chunks = []
        for c in chunks:
            out, i = [], 0
            while i < len(c):
                if i < len(c) - 1 and (c[i], c[i + 1]) == pair:
                    out.append(new_id)
                    i += 2
                else:
                    out.append(c[i])
                    i += 1
            new_chunks.append(out)
        chunks = new_chunks
    return [tokens[i] for i in merges]


def crosses(piece):
    """True when a merged piece joins a word with punctuation or spans two words (one leading space is allowed)."""
    text = piece.decode("utf-8").lstrip(" ")
    return any(ch.isalnum() for ch in text) and any(not ch.isalnum() for ch in text)


for label, chunks in [("whole text as one chunk", [TEXT]), ("split first, then BPE", SPLIT.findall(TEXT))]:
    learned = train(chunks, 40)
    bad = [p.decode() for p in learned if crosses(p)]
    print(f"{label}: {len(learned)} merges, {len(bad)} cross a word boundary")
    print("   examples:", bad[:6])
```

**Output:**

```text
whole text as one chunk: 40 merges, 10 cross a word boundary
   examples: [' the ', 's a', ', and', '. The', ' is a', ' is a ']
split first, then BPE: 40 merges, 0 cross a word boundary
   examples: []
```

Without the split, 10 of the 40 learned pieces join a word with punctuation or span two words (`', and'`, `'. The'`, `' is a '`). Those are shortcuts for this paragraph's repeated phrases, which would waste vocabulary on a different text and make `and` after a comma a different token from `and` elsewhere. With the split, none can form, because a merge can only join symbols inside one chunk. (The stand-in pattern is ASCII-only and much simpler than the real one in Section 3.)

### Step 2: Check the real pattern against the real encoder

The claim "no merges across category boundaries" is testable: split with the pattern that `tiktoken` stores for `cl100k_base`, encode each chunk on its own, concatenate, and compare with encoding the whole text.

```python
import regex
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
pattern = regex.compile(enc._pat_str)                  # the split pattern tiktoken itself uses

samples = [
    "Hello, world! It's 2025 and they'll ship 12345 units.",
    "def total(prices):\n    return sum(prices)  # sum\n",
    "naive cafe" + chr(0x301) + " " + chr(0x1F680) + " and " + chr(0x4E2D) + chr(0x6587),
    "   leading spaces and trailing   ",
]
for s in samples:
    chunks = pattern.findall(s)
    per_chunk = [t for c in chunks for t in enc.encode(c)]
    whole = enc.encode(s)
    print(f"{len(chunks):>2} chunks, {len(whole):>2} tokens, encoding chunk by chunk gives the same IDs: {per_chunk == whole}")

print()
print([c for c in pattern.findall(samples[0])])
```

**Output:**

```text
18 chunks, 18 tokens, encoding chunk by chunk gives the same IDs: True
13 chunks, 15 tokens, encoding chunk by chunk gives the same IDs: True
 6 chunks, 10 tokens, encoding chunk by chunk gives the same IDs: True
 6 chunks,  6 tokens, encoding chunk by chunk gives the same IDs: True

['Hello', ',', ' world', '!', ' It', "'s", ' ', '202', '5', ' and', ' they', "'ll", ' ship', ' ', '123', '45', ' units', '.']
```

All four samples agree, including text with a combining accent, an emoji and Chinese characters. The list at the bottom shows the pattern at work: `' world'` keeps its space, `"'s"` and `"'ll"` are split off, `'12345'` becomes `'123'` and `'45'`, and the space before `2025` is a chunk of its own (`' '`).

### Step 3: Count the work

Two encoders: the lesson's loop (counting every pair examined and every position visited) and the linked-list-plus-heap version. First they are compared for equal output on 1,500 random strings; then both encode a chain of rules built so that every pass can merge only once.

```python
import heapq
import random
from collections import Counter


def train(text_bytes, n_merges):
    """Byte-level BPE training on one list of byte values; returns {(a, b): (rank, new_id)}."""
    ids = list(text_bytes)
    merges = {}
    for k in range(n_merges):
        counts = Counter(zip(ids, ids[1:]))
        if not counts:
            break
        pair, c = max(counts.items(), key=lambda kv: (kv[1], kv[0]))
        if c < 2:
            break
        new_id = 256 + k
        merges[pair] = (k, new_id)
        out, i = [], 0
        while i < len(ids):
            if i < len(ids) - 1 and (ids[i], ids[i + 1]) == pair:
                out.append(new_id)
                i += 2
            else:
                out.append(ids[i])
                i += 1
        ids = out
    return merges


def encode_naive(ids, merges, counter):
    """The lesson's loop: find the lowest-rank pair, merge it everywhere, repeat."""
    ids = list(ids)
    while len(ids) >= 2:
        pairs = list(zip(ids, ids[1:]))
        counter[0] += len(pairs)                                   # one look per adjacent pair
        best = min(pairs, key=lambda p: merges.get(p, (10**9,))[0])
        if best not in merges:
            break
        new_id = merges[best][1]
        out, i = [], 0
        while i < len(ids):
            counter[0] += 1                                        # one look per position in the merge pass
            if i < len(ids) - 1 and (ids[i], ids[i + 1]) == best:
                out.append(new_id)
                i += 2
            else:
                out.append(ids[i])
                i += 1
        ids = out
    return ids


def encode_heap(ids, merges, counter):
    """Linked list of pieces plus a heap of candidate pairs ordered by rank."""
    n = len(ids)
    if n < 2:
        return list(ids)
    val, nxt, prv, alive = list(ids), list(range(1, n + 1)), list(range(-1, n - 1)), [True] * n
    nxt[-1] = -1
    heap = []

    def push(i):
        j = nxt[i]
        if j != -1 and (val[i], val[j]) in merges:
            heapq.heappush(heap, (merges[(val[i], val[j])][0], i, j))
            counter[0] += 1

    for i in range(n - 1):
        push(i)
    while heap:
        rank, i, j = heapq.heappop(heap)
        counter[0] += 1
        if not (alive[i] and alive[j] and nxt[i] == j and merges.get((val[i], val[j]), (None,))[0] == rank):
            continue                                               # a stale entry: one of the pieces changed
        val[i] = merges[(val[i], val[j])][1]
        alive[j] = False
        nxt[i] = nxt[j]
        if nxt[j] != -1:
            prv[nxt[j]] = i
        if prv[i] != -1:
            push(prv[i])
        push(i)
    out, i = [], 0
    while i != -1:
        out.append(val[i])
        i = nxt[i]
    return out


# 1. Do the two encoders agree? Train on random text, then compare on random strings.
random.seed(5)
alphabet = b"abcde fg"
merges = train(bytes(random.choice(alphabet) for _ in range(3000)), 60)
checked = 0
for _ in range(1500):
    s = [random.choice(alphabet) for _ in range(random.randint(0, 40))]
    assert encode_naive(s, merges, [0]) == encode_heap(s, merges, [0]), s
    checked += 1
print(f"naive and heap encoders agree on {checked} random strings ({len(merges)} merges)")

# 2. The worst case for the naive loop: a chain of rules in which every pass can merge only once.
print()
print(f"{'N':>6} {'naive looks':>12} {'heap operations':>16} {'ratio':>7}")
SIZES = (100, 200, 400, 800)      # try (1600,)
for n in SIZES:
    chain = {(0, 1): (0, 256)}
    for k in range(2, n):
        chain[(255 + k - 1, k)] = (k - 1, 255 + k)                 # (previous merged piece, next symbol)
    word = list(range(n))
    a, b = [0], [0]
    out1, out2 = encode_naive(word, chain, a), encode_heap(word, chain, b)
    assert out1 == out2 and len(out1) == 1
    print(f"{n:>6} {a[0]:>12,} {b[0]:>16,} {a[0] / b[0]:>6.1f}x")
```

**Output:**

```text
naive and heap encoders agree on 1500 random strings (60 merges)

     N  naive looks  heap operations   ratio
   100        9,900              198   50.0x
   200       39,800              398  100.0x
   400      159,600              798  200.0x
   800      639,200            1,598  400.0x
```

Doubling $N$ multiplies the naive count by 4 (9,900, 39,800, 159,600, 639,200) while the heap count only doubles. The heap count is a count of operations, each costing $O(\log N)$ comparisons, so the honest statement is "linear times a logarithm against quadratic", not "400 times faster". The two encoders agree everywhere they were tested.

### Change one thing and predict

Change the `SIZES` line to `(1600,)`. **Before you run it**, predict the naive count and the heap count for $N = 1600$.

<details>
<summary>Answer</summary>


     N  naive looks  heap operations   ratio
  1600    2,558,400            3,198  800.0x

The naive count is 4 times the $N = 800$ figure (639,200 x 4 = 2,556,800, plus a small rounding term: 2,558,400), and the heap count is about double the $N = 800$ figure of 1,598 (3,198). The ratio doubles each time N doubles, which is the signature of quadratic against linear.
</details>

### Step 4: Stream half a character

A model emits one token at a time. If a character is split across tokens, a client that decodes after every token shows garbage until the character is complete. On your machine:

```python
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
rocket = chr(0x1F680)
ids = enc.encode(rocket)
pieces = [enc.decode_single_token_bytes(i) for i in ids]
print("rocket ->", ids, pieces)
print("each token decoded alone :", [p.decode("utf-8", errors="replace") for p in pieces])
print("all bytes joined, decoded:", b"".join(pieces).decode("utf-8"))

# A stream cut between two tokens that split a character
text = "ok " + rocket
ids = enc.encode(text)
print()
print("text", repr(text), "->", ids)
for cut in range(len(ids) + 1):
    part = enc.decode(ids[:cut])
    print(f"  first {cut} token(s) decode to {part!r}")
```

**Output:**

```text
rocket -> [9468, 248, 222] [b'\xf0\x9f', b'\x9a', b'\x80']
each token decoded alone : ['�', '�', '�']
all bytes joined, decoded: 🚀

text 'ok 🚀' -> [564, 11410, 248, 222]
  first 0 token(s) decode to ''
  first 1 token(s) decode to 'ok'
  first 2 token(s) decode to 'ok �'
  first 3 token(s) decode to 'ok �'
  first 4 token(s) decode to 'ok 🚀'
```

In `cl100k_base` the rocket is three tokens: `b'\xf0\x9f'`, `b'\x9a'` and `b'\x80'`, none of which is valid UTF-8 alone. Decoding after the second token gives `ok �` and the emoji appears only with the fourth. This is the Golden Rule at the top of the lesson in a place you can see: a streaming client must buffer the bytes and decode only complete characters, not decode each token on its own.

### Stretch

Write the "decode bytes, not characters" fix for a streaming client: a function that takes the next token's bytes, keeps an internal buffer, and returns only the text that is complete so far (Python's `codecs.getincrementaldecoder("utf-8")` is one way; a hand-written version that checks continuation bytes is another). Test it against the token list of Step 4. No solution is given.

### What you should have noticed

Pre-tokenization is a correctness device (merges stay inside words) and a performance device (chunks are short). The encoder in the lesson is simple on purpose: its worst case is quadratic, a heap makes it nearly linear, and the two agree. And the byte-level design has a visible consequence at the edge of the system: a token is not always a character, so anything that prints tokens as they arrive has to think in bytes.

---

## 6. Operational Validation Checkpoints

Confirm your tokenizer engineering mastery with these scenarios.

<details>
<summary><b>Checkpoint 1: Why does a Byte-Level BPE tokenizer encode text using regex pre-tokenization rather than running BPE directly over the entire string?</b></summary>

**Punctuation and Boundary Isolation:**
Without regex pre-tokenization:
- Pairs that straddle a word and its punctuation would appear often and could merge into dedicated tokens, binding words to punctuation.
- This would fill the vocabulary with near-duplicates such as `'apple'`, `'apple,'`, `'apple.'`, `'apple!'`.
The regex enforces hard structural walls: **punctuation, numbers, and words are tokenized in isolated compartments**. The minbpe README puts it as "no merges will happen across category boundaries", a technique it attributes to the GPT-2 paper.
</details>

<details>
<summary><b>Checkpoint 2: During tokenization, why must we greedily select the pair with the LOWEST merge rank rather than the highest frequency in the input text?</b></summary>

**Consistency with Training History:**
The merge rank represents the exact chronological order in which the tokenizer learned merges during pre-training.
A pair with rank 5 was learned before a pair with rank 80,000. If an encoder merged pair 80,000 first simply because it happened to appear twice in this specific user prompt, the token boundaries would deviate from the training distribution, feeding unrecognizable token ID combinations to the foundation model.
</details>

<details>
<summary><b>Checkpoint 3: What is the computational complexity of BPE encoding for an input of $N$ bytes?</b></summary>

**Complexity:**
- **The implementation above:** each pass scans the chunk and applies one merge, and there can be up to $N-1$ passes, so $O(N^2)$ for a chunk of $N$ bytes.
- **A priority queue over the adjacent pairs** (with a linked list of the pieces) gives $O(N \log N)$.
- **The regex helps too:** it keeps each chunk short, so the quadratic term applies to words, not to whole documents. (This is reasoning, not a benchmark: measure your tokenizer on your text. The `tiktoken` repository publishes its own throughput chart.)
</details>

---

## Key takeaways

- **What does the pre-tokenization split prevent?** Merges that cross a word boundary: on the lab paragraph 10 of 40 learned pieces crossed one without the split (`, and`, `. The`) and 0 did with it.
- **Does splitting first change the token IDs?** No: with tiktoken's own `cl100k_base` pattern, encoding each chunk alone and joining gave the same IDs as encoding the whole text on all four samples.
- **How does the `cl100k_base` pattern cut `12345`?** Into `123` and `45`, because digits are taken in groups of one to three from the left; a leading space before a number becomes its own chunk.
- **What is the worst case of the lesson's encode loop?** Quadratic: on a chain of rules each pass merges once, and doubling N from 100 to 800 multiplied the count of looks by 4 each time (9,900 to 639,200).
- **What does the heap version change?** It keeps pieces in a linked list and pairs in a heap, so the operation count only doubled (198 to 1,598) and the output matched the naive encoder on 1,500 random strings.
- **Why can a stream print a replacement character?** In `cl100k_base` the rocket is three tokens (`F0 9F`, `9A`, `80`), so decoding after two tokens gives a broken character and only the full set gives the emoji.

## Glossary: terms in one line

- **pre-tokenization**: splitting text into words, digit groups and punctuation runs before BPE, so merges stay inside one chunk.
- **merge table**: the map from a pair of tokens to the rank and ID of the token they merge into.
- **stale entry**: a heap candidate whose pieces have since changed, which the encoder must skip when it pops it.
- **byte buffer**: the bytes a client keeps until they form a whole UTF-8 character, so tokens are never decoded one by one.
- **priority queue**: a structure that always gives back the smallest item next, here the lowest-rank pair.

---

## Further Reading & Sources

- [minbpe (Andrej Karpathy)](https://github.com/karpathy/minbpe) - minimal byte-level BPE with a regex tokenizer that reproduces the GPT-4 tokenization; the layout in Section 2 and the "no merges across category boundaries" idea.
- [tiktoken: `openai_public.py`](https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py) - the real `cl100k_base` split pattern used in the program.
- [Neural Machine Translation of Rare Words with Subword Units](https://arxiv.org/abs/1508.07909) - the original BPE-for-NLP paper.

---

## Next

Continue to **[05-wordpiece-and-sentencepiece](../05-wordpiece-and-sentencepiece/README.md)** to compare BPE against Google's WordPiece (BERT) and SentencePiece (T5, Llama).
