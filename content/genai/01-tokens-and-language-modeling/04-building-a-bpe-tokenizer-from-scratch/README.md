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

## Further Reading & Sources

- [minbpe (Andrej Karpathy)](https://github.com/karpathy/minbpe) - minimal byte-level BPE with a regex tokenizer that reproduces the GPT-4 tokenization; the layout in Section 2 and the "no merges across category boundaries" idea.
- [tiktoken: `openai_public.py`](https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py) - the real `cl100k_base` split pattern used in the program.
- [Neural Machine Translation of Rare Words with Subword Units](https://arxiv.org/abs/1508.07909) - the original BPE-for-NLP paper.

---

## Next

Continue to **[05-wordpiece-and-sentencepiece](../05-wordpiece-and-sentencepiece/README.md)** to compare BPE against Google's WordPiece (BERT) and SentencePiece (T5, Llama).
