# Byte-Pair Encoding (BPE) Explained

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of BPE Tokenization:**
> **Merge order is deterministic law.** A BPE tokenizer is not just a vocabulary of strings; it is an **ordered sequence of merge rules**. At inference time, candidate subword pairs must be merged in the exact chronological order in which they were learned during training. Merging pairs out of order changes the token boundaries, so text maps to token IDs the model was not trained on and output quality degrades (Section 4 shows it on a toy).

---

## 1. Visual Mental Models: The BPE Iteration Loop

Originally described as a data compression algorithm by Philip Gage in 1994, **Byte-Pair Encoding (BPE)** was adapted for neural machine translation by Rico Sennrich, Barry Haddow and Alexandra Birch in a paper first submitted in 2015 ([arXiv:1508.07909](https://arxiv.org/abs/1508.07909)).

BPE is an **unsupervised, greedy subword clustering algorithm**. It begins with a base vocabulary of individual characters or bytes, counts adjacent pair frequencies, and iteratively merges the most frequent pair into a new composite token:

**Step 1: Initialization & Frequency Counting**

```mermaid
flowchart TD
    Corpus["Corpus: ['low', 'lower', 'newest', 'widest']"] --> BaseVocab["Base Vocab: {'d','e','i','l','n','o','r','s','t','w'}"]
    BaseVocab --> Pairs["Count Adjacent Pairs (unweighted; several tie):<br/>('e','s'): 2, ('s','t'): 2, ('l','o'): 2, ('o','w'): 2"]
```

**Step 2: Merge Most Frequent Pair & Repeat**

```mermaid
flowchart TD
    Pairs["Top Pair: ('e', 's')"] --> MergeRule["New token 'es' — rule #1 = ('e','s') -> 'es'"]
    MergeRule --> NewCorpus["Updated: ['l o w', 'l o w e r', 'n e w es t', 'w i d es t']<br/>Repeat for K iterations"]
```

---

## 2. Walkthrough: From Characters to Subwords

Let's trace BPE over a toy corpus with word frequencies:
- `"low"`: 5 occurrences
- `"lower"`: 2 occurrences
- `"newest"`: 6 occurrences
- `"widest"`: 3 occurrences

```
Initial Tokenized State (with end-of-word marker '_'):
  5 x  l  o  w  _
  2 x  l  o  w  e  r  _
  6 x  n  e  w  e  s  t  _
  3 x  w  i  d  e  s  t  _

Iter 1: Pair ('e', 's') appears 6 + 3 = 9 times.
        (('s','t') and ('t','_') also appear 9 times: a three-way tie. This toy takes the
        pair it saw first; a real implementation needs a fixed tie-break rule too.)
        MERGE ('e', 's') -> 'es'
        Corpus: ... n e w es t _ | w i d es t _

Iter 2: Pair ('es', 't') appears 6 + 3 = 9 times.
        MERGE ('es', 't') -> 'est'
        Corpus: ... n e w est _ | w i d est _

Iter 3: Pair ('est', '_') appears 6 + 3 = 9 times.
        MERGE ('est', '_') -> 'est_'
        Now 'est_' is a single dedicated token representing superlative adjectives!

Iter 4: Pair ('l', 'o') appears 5 + 2 = 7 times.
        MERGE ('l', 'o') -> 'lo'
```

Through greedy statistical clustering, the algorithm happens to discover pieces that look like English morphemes (the suffix `-est`, the root `low`) without any grammar rules. That is a by-product of frequency, not a goal: on real data many pieces are not meaningful units.

---

## 3. Byte-Level BPE (BBPE) and Regex Pre-Tokenization

Character-level BPE has to decide what to do with characters it never saw. OpenAI's GPT-2 (2019) popularized **Byte-Level BPE (BBPE)**:
1. **Base Alphabet**: Starts with all **256 fundamental raw byte values** ($0x00$ to $0xFF$).
2. **Regex Pre-Tokenization**: Prevents characters from merging across punctuation or whitespace boundaries.

### The GPT-4 Pre-Tokenization Regex

Before BPE runs, `cl100k_base` (used by GPT-4 and GPT-3.5-turbo) uses a regular expression to partition text into isolated buckets. This is the pattern in `tiktoken` 0.14.0, read from `enc._pat_str` and matching [`tiktoken_ext/openai_public.py`](https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py); it needs the third-party `regex` module, because Python's `re` has no `\p{L}` character classes:

```python
# The GPT-4 / cl100k_base regex splitter
r"""'(?i:[sdmt]|ll|ve|re)|[^\r\n\p{L}\p{N}]?+\p{L}++|\p{N}{1,3}+| ?[^\s\p{L}\p{N}]++[\r\n]*+|\s++$|\s*[\r\n]|\s+(?!\S)|\s"""
```

- `'ve`, `'ll`, `'s`: Isolates contractions so `"they'll"` becomes `['they', "'ll"]` (checked with the pattern above).
- `\p{N}{1,3}`: Chunks numbers into groups of 1 to 3 digits (checked: `12345` becomes `123`, `45`), so a long number is always cut the same way from the left.
- `\p{L}+`: Groups continuous alphabet characters together, preventing punctuation from merging into words (`"hello!"` $\to$ `['hello', '!']`).

---

## 4. Worked Example: A Vocabulary File Updated Without Its Merge Rules

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A byte-level BPE tokenizer of the GPT-2 family ships as two files: a vocabulary (token string to ID) and a merge list (the ordered rules). Someone replaces one of the two files during a deployment and leaves the other one at the old version. The inference server loads both without complaint, because both are valid files.

**What you can compute without any real system.** The toy tokenizer from Section 5 shows the effect. It learned nine merge rules in a fixed order. Apply the *same rules* in the reverse order, and the same word is cut into different pieces:

| Word | Pieces with the rules in training order | Pieces with the same rules reversed |
| :--- | :--- | :--- |
| `lowest` | `low`, `est_` | `lo`, `w`, `es`, `t`, `_` |
| `widest` | `widest_` | `wi`, `d`, `es`, `t`, `_` |

(From the program's output in Section 5.) A rule can only fire once the pieces it joins exist, so rules applied before their ingredients do nothing, and the word is left in smaller pieces. The model was trained on the left column's IDs; the right column maps to different rows of the embedding table.

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Release step
    participant Store as Artifact store
    participant Server as Inference server

    Dev->>Store: Upload new vocabulary file
    Note over Dev: The matching merge file is not uploaded
    Store->>Server: New vocabulary + old merge file
    Note over Server: Both files load, but merges apply in the wrong order or not at all
    Server-->>Dev: No error, but different token IDs than the model was trained on
```

### What Went Wrong, and the Fix

- **The flaw**: the vocabulary and the merge list are one artifact. Changing one without the other produces a tokenizer that still runs but encodes differently from the one the model was trained with.
- **A check that does NOT catch it**: `decode(encode(text)) == text`. In the last column of the output above, `same text: True`, because decoding just joins the pieces back together whatever the order was. Do not rely on a round-trip test.
- **Checks that do**:
  1. Ship the tokenizer as one atomic file (the Hugging Face `tokenizer.json` format holds vocabulary and merges together) and record its hash with the model.
  2. Keep a small golden file of `(text, expected token IDs)` pairs produced by the reference tokenizer, and compare IDs in CI. Include rare words, numbers and non-English text.
---

## 5. Runnable Python Example: BPE Engine from Scratch

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it.

### Python (`bpe_from_scratch.py`)

```python
from collections import defaultdict, Counter
from typing import List, Dict, Tuple

class SimpleBPE:
    def __init__(self, target_vocab_size: int = 30):
        self.target_vocab_size = target_vocab_size
        self.merges: List[Tuple[str, str]] = []
        self.vocab: set = set()

    def get_stats(self, splits: List[List[str]]) -> Counter:
        """Counts adjacent pair frequencies across all words."""
        pairs = Counter()
        for word in splits:
            for i in range(len(word) - 1):
                pairs[(word[i], word[i + 1])] += 1
        return pairs

    def train(self, corpus: List[str]):
        # 1. Initialize words as split characters with end-of-word marker '_'
        splits = [list(word) + ["_"] for word in corpus]
        
        # Base vocabulary
        self.vocab = set(char for word in splits for char in word)

        while len(self.vocab) < self.target_vocab_size:
            pairs = self.get_stats(splits)
            if not pairs:
                break
                
            # Find most frequent pair
            best_pair, best_count = pairs.most_common(1)[0]
            if best_count < 2:
                break # Stop if no meaningful merges remain

            # Record merge rule
            self.merges.append(best_pair)
            merged_token = "".join(best_pair)
            self.vocab.add(merged_token)

            # Apply merge across entire training corpus
            new_splits = []
            for word in splits:
                i = 0
                new_word = []
                while i < len(word):
                    if i < len(word) - 1 and (word[i], word[i + 1]) == best_pair:
                        new_word.append(merged_token)
                        i += 2
                    else:
                        new_word.append(word[i])
                        i += 1
                new_splits.append(new_word)
            splits = new_splits

    def tokenize(self, word: str) -> List[str]:
        """Applies learned merge rules in exact chronological order."""
        tokens = list(word) + ["_"]
        
        for pair in self.merges:
            merged_str = "".join(pair)
            i = 0
            new_tokens = []
            while i < len(tokens):
                if i < len(tokens) - 1 and (tokens[i], tokens[i + 1]) == pair:
                    new_tokens.append(merged_str)
                    i += 2
                else:
                    new_tokens.append(tokens[i])
                    i += 1
            tokens = new_tokens
            
        return tokens

if __name__ == "__main__":
    train_corpus = ["low", "low", "lower", "newest", "newest", "widest", "widest", "widest"]
    bpe = SimpleBPE(target_vocab_size=20)
    bpe.train(train_corpus)

    print("=== TRAINED BPE MERGE RULES (IN ORDER) ===")
    for rank, (a, b) in enumerate(bpe.merges, 1):
        print(f"  Rank {rank:2d}: ('{a}', '{b}') -> '{a+b}'")

    print("\nTokenization at Inference:")
    for test_word in ["lowest", "newer"]:
        print(f"  '{test_word}' -> {bpe.tokenize(test_word)}")

    # Merge ORDER is part of the tokenizer. Same merge rules, applied in reverse order:
    shuffled = SimpleBPE()
    shuffled.merges = list(reversed(bpe.merges))
    print("\nSame rules, reversed order:")
    for test_word in ["lowest", "widest"]:
        right, wrong = bpe.tokenize(test_word), shuffled.tokenize(test_word)
        same_text = "".join(right) == "".join(wrong)
        print(f"  '{test_word}': right order {right} | reversed {wrong} | same text: {same_text}")
```

**Output:**

```text
=== TRAINED BPE MERGE RULES (IN ORDER) ===
  Rank  1: ('e', 's') -> 'es'
  Rank  2: ('es', 't') -> 'est'
  Rank  3: ('est', '_') -> 'est_'
  Rank  4: ('l', 'o') -> 'lo'
  Rank  5: ('lo', 'w') -> 'low'
  Rank  6: ('w', 'i') -> 'wi'
  Rank  7: ('wi', 'd') -> 'wid'
  Rank  8: ('wid', 'est_') -> 'widest_'
  Rank  9: ('low', '_') -> 'low_'

Tokenization at Inference:
  'lowest' -> ['low', 'est_']
  'newer' -> ['n', 'e', 'w', 'e', 'r', '_']

Same rules, reversed order:
  'lowest': right order ['low', 'est_'] | reversed ['lo', 'w', 'es', 't', '_'] | same text: True
  'widest': right order ['widest_'] | reversed ['wi', 'd', 'es', 't', '_'] | same text: True
```

`newer` stays in single characters because training stopped at the 20-entry vocabulary limit (11 base symbols plus 9 merges) before any rule for `ne` or `new` was learned; a real vocabulary has tens of thousands of merges.

---

## 6. Practical CLI Workflows

Count the learned merges inside OpenAI's `cl100k_base` tokenizer using Python:

```bash
python -c "
import tiktoken
enc = tiktoken.get_encoding('cl100k_base')

print(f'Tokenizer Name:          {enc.name}')
print(f'Reported n_vocab:        {enc.n_vocab:,} (highest ID + 1)')
print(f'Ordinary tokens:         {len(enc._mergeable_ranks):,}')
print(f'Single bytes:            {sum(1 for b in range(256) if bytes([b]) in enc._mergeable_ranks)}')
print(f'Learned merges:          {len(enc._mergeable_ranks) - 256:,}')
print(f'Special tokens:          {len(enc.special_tokens_set)}')
"
```

**Expected Output:**
```
Tokenizer Name:          cl100k_base
Reported n_vocab:        100,277 (highest ID + 1)
Ordinary tokens:         100,256
Single bytes:            256
Learned merges:          100,000
Special tokens:          5
```

So `cl100k_base` is the 256 single bytes plus **100,000 learned merges** (each learned merge adds one token), plus 5 special tokens. `n_vocab` is 100,277 because the special tokens sit at IDs 100257 to 100260 and 100276, leaving unused IDs between them. (`_mergeable_ranks` is a private `tiktoken` attribute; it may change.)

---

## 7. Operational Validation Checkpoints

Confirm your mastery of Byte-Pair Encoding algorithms.

<details>
<summary><b>Checkpoint 1: Why does BPE require an end-of-word marker (like `_` or `</w>`) during training?</b></summary>

**Stemming vs Free-Standing Disambiguation:**
Without an explicit boundary marker, the tokenizer cannot distinguish between the free-standing word *"est"* and the suffix *"-est"* in *"widest"*.
Appending `_` to the end of words allows BPE to learn:
- `'est_'`: Superlative suffix marking the end of a word.
- `'est'`: An internal character sequence appearing inside other words (e.g. *"estimate"*).
This prevents internal word segments from merging inappropriately into final words. (Byte-level BPE as in GPT-2 and `cl100k_base` does not use an end-of-word marker: it attaches the leading space to the next word instead, as Lesson 00 showed. The marker belongs to Sennrich-style BPE.)
</details>

<details>
<summary><b>Checkpoint 2: Is BPE guaranteed to find the mathematically optimal shortest tokenization of a sentence?</b></summary>

**The Greedy Limitation:**
**No.** BPE is a **greedy algorithm**: at each step, it merges whatever pair has the highest historical frequency in the training corpus.
Because it does not perform a global search (like dynamic programming or the Viterbi algorithm used in Unigram tokenization), BPE can occasionally make a local merge that prevents a much better, longer merge from occurring later in the string.
What BPE gains in return is simplicity: encoding is just "apply the rules in rank order", with no probabilistic model to evaluate.
</details>

<details>
<summary><b>Checkpoint 3: Explain the difference between character BPE and Byte-Level BPE (BBPE).</b></summary>

**The Base Alphabet Difference:**
- **Character BPE:** Base vocabulary consists of unique Unicode characters. If an unseen emoji or foreign character appears at inference time, it has no character entry in the base table and causes an `<UNK>` failure.
- **Byte-Level BPE (BBPE):** Base vocabulary consists of the **256 fundamental bytes** ($0x00$ to $0xFF$). Characters are decoded into UTF-8 bytes first. Because every digital character is a sequence of bytes, BBPE has zero out-of-vocabulary failures.
</details>

---

## Further Reading & Sources

- [Neural Machine Translation of Rare Words with Subword Units (Sennrich, Haddow, Birch)](https://arxiv.org/abs/1508.07909) - the paper that applied byte-pair encoding to word segmentation for neural models.
- [tiktoken: `openai_public.py`](https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py) - the definition of `cl100k_base`: its regex and its special tokens (IDs 100257 to 100260 and 100276).

---

## Next

Continue to **[04-building-a-bpe-tokenizer-from-scratch](../04-building-a-bpe-tokenizer-from-scratch/README.md)** to build a production-grade Byte-Level BPE tokenizer from scratch, complete with regex splitting, training routines, and persistence.
