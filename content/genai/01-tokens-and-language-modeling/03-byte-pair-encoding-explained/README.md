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

<!-- play: genai-bpe-trainer -->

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

## Going deeper: what training decides, what encoding replays, and where greedy BPE falls short

BPE has two programs that share one data structure. **Training** looks at a corpus, counts adjacent pairs, merges the winner and repeats; its output is the ordered list of merges. **Encoding** never counts anything: it starts from the single bytes (or characters) of a new text and replays the merge list from rank 1 to the last rank, applying each rule wherever it fits. Two consequences follow, and the lab shows both.

1. **Everything training decided is baked into the list.** That includes choices the algorithm's description does not mention. When two pairs have the same count (the lesson's walkthrough has a three-way tie at 9), *something* has to pick one, and a different rule produces a different merge list and therefore different tokens for the same text. A tokenizer is its merges plus its tie-break plus its pre-tokenization, not "the BPE algorithm".
2. **Encoding is greedy in rank order, not optimal.** Replaying rule 1, then rule 2, and so on can consume a symbol in an early rule that a later rule would have needed. The result is a valid tokenization, but not always the one with the fewest tokens. The lab builds a four-word corpus where this happens.

The honest scale note: the programs below train on a handful of words, so they show the mechanism, not the quality of a real vocabulary. Real tokenizers train on gigabytes of text and add the regex pre-tokenization of Section 3.

---

## Hands-on lab: train a BPE, replay it, break it, and read a real one

**Goal.** By the end you will have trained BPE on the lesson's walkthrough corpus and seen a tie decide the merges, traced the encoding of three words rule by rule, plotted how fast the sequence shrinks as merges are added, found a word that greedy BPE splits into more tokens than necessary, and read the first and the last merges of `cl100k_base`.

**Setup.** Steps 1 to 4 are standard-library Python (Run button). Step 5 needs `tiktoken` (`pip install tiktoken`, version 0.14.0 produced the output).

### Step 1: Train on the walkthrough corpus

This is the corpus of Section 2 with its real weights (`low` 5, `lower` 2, `newest` 6, `widest` 3). The program counts pairs weighted by word frequency, merges the winner, and reports how many pairs tied for first place.

```python
from collections import Counter

WORDS = {"low": 5, "lower": 2, "newest": 6, "widest": 3}      # the lesson's walkthrough


def pair_counts(corpus):
    counts = Counter()
    for symbols, freq in corpus:
        for pair in zip(symbols, symbols[1:]):
            counts[pair] += freq
    return counts


def merge(symbols, pair):
    out, i = [], 0
    while i < len(symbols):
        if i < len(symbols) - 1 and (symbols[i], symbols[i + 1]) == pair:
            out.append(symbols[i] + symbols[i + 1])
            i += 2
        else:
            out.append(symbols[i])
            i += 1
    return out


def train(words, n_merges, tie):
    corpus = [(list(w) + ["_"], f) for w, f in words.items()]
    merges, log = [], []
    for _ in range(n_merges):
        counts = pair_counts(corpus)
        top = max(counts.values())
        tied = [p for p, c in counts.items() if c == top]           # in order of first appearance
        pick = {"first seen": tied[0], "smallest": min(tied), "largest": max(tied)}[tie]
        merges.append(pick)
        log.append((pick, top, len(tied)))
        corpus = [(merge(s, pick), f) for s, f in corpus]
    return merges, log


TIES = ["first seen"]        # also available: "smallest", "largest"
for tie in TIES:
    merges, log = train(WORDS, 6, tie)
    print(f"tie-break: {tie}")
    for rank, (pair, count, n_tied) in enumerate(log, 1):
        print(f"  rank {rank}: {pair[0]!r} + {pair[1]!r} (count {count}, {n_tied} pair(s) tied)")
```

**Output:**

```text
tie-break: first seen
  rank 1: 'e' + 's' (count 9, 3 pair(s) tied)
  rank 2: 'es' + 't' (count 9, 2 pair(s) tied)
  rank 3: 'est' + '_' (count 9, 1 pair(s) tied)
  rank 4: 'l' + 'o' (count 7, 2 pair(s) tied)
  rank 5: 'lo' + 'w' (count 7, 1 pair(s) tied)
  rank 6: 'n' + 'e' (count 6, 3 pair(s) tied)
```

The first three merges reproduce the lesson (`es`, `est`, `est_`), and the log shows what the lesson's remark on ties means in practice: at rank 1 three pairs tie at 9, at rank 6 three pairs tie at 6. This run took the tied pair that appeared first in the corpus.

### Change one thing and predict

Change the list on the `TIES` line to `["smallest", "largest"]`. These rules pick the alphabetically smallest or largest of the tied pairs. **Before you run it**, predict: does rank 1 stay `e + s` under each rule? Does the merge list after rank 5 stay the same?

<details>
<summary>Answer</summary>

tie-break: smallest
  rank 1: 'e' + 's' (count 9, 3 pair(s) tied)
  rank 2: 'es' + 't' (count 9, 2 pair(s) tied)
  rank 3: 'est' + '_' (count 9, 1 pair(s) tied)
  rank 4: 'l' + 'o' (count 7, 2 pair(s) tied)
  rank 5: 'lo' + 'w' (count 7, 1 pair(s) tied)
  rank 6: 'e' + 'w' (count 6, 3 pair(s) tied)
tie-break: largest
  rank 1: 't' + '_' (count 9, 3 pair(s) tied)
  rank 2: 's' + 't_' (count 9, 2 pair(s) tied)
  rank 3: 'e' + 'st_' (count 9, 1 pair(s) tied)
  rank 4: 'o' + 'w' (count 7, 2 pair(s) tied)
  rank 5: 'l' + 'ow' (count 7, 1 pair(s) tied)
  rank 6: 'w' + 'est_' (count 6, 3 pair(s) tied)

`smallest` agrees with `first seen` for ranks 1 to 5 and then diverges at rank 6 (`e + w` instead of `n + e`). `largest` differs from rank 1: it merges `t + _` first, so `est_` is assembled as `t_`, then `st_`, then `est_`, and rank 4 onward is `o + w`, `l + ow`. The final token `est_` is the same, but the intermediate tokens, the ranks and the later merges are not. Any text that touches those intermediate tokens is encoded differently, so the tie-break rule is part of the tokenizer and has to ship with it.
</details>

### Step 2: Replay the merges on new words

Encoding applies the list in rank order. This program prints the token list after every rule that changes it, for a word seen in training, one that shares its ending, and one that is mostly new.

```python
# The merge list learned in Step 1 (tie-break: first seen), in rank order.
MERGES = [("e", "s"), ("es", "t"), ("est", "_"), ("l", "o"), ("lo", "w"), ("n", "e")]


def encode_with_trace(word):
    tokens = list(word) + ["_"]
    print(f"{word!r}: start      {tokens}")
    for rank, pair in enumerate(MERGES, 1):
        out, i = [], 0
        while i < len(tokens):
            if i < len(tokens) - 1 and (tokens[i], tokens[i + 1]) == pair:
                out.append(tokens[i] + tokens[i + 1])
                i += 2
            else:
                out.append(tokens[i])
                i += 1
        if out != tokens:
            print(f"   rank {rank} {pair[0]!r}+{pair[1]!r}: {out}")
        tokens = out
    return tokens


for w in ["lowest", "newest", "lowly"]:
    final = encode_with_trace(w)
    print("   ->", final, "\n")
```

**Output:**

```text
'lowest': start      ['l', 'o', 'w', 'e', 's', 't', '_']
   rank 1 'e'+'s': ['l', 'o', 'w', 'es', 't', '_']
   rank 2 'es'+'t': ['l', 'o', 'w', 'est', '_']
   rank 3 'est'+'_': ['l', 'o', 'w', 'est_']
   rank 4 'l'+'o': ['lo', 'w', 'est_']
   rank 5 'lo'+'w': ['low', 'est_']
   -> ['low', 'est_'] 

'newest': start      ['n', 'e', 'w', 'e', 's', 't', '_']
   rank 1 'e'+'s': ['n', 'e', 'w', 'es', 't', '_']
   rank 2 'es'+'t': ['n', 'e', 'w', 'est', '_']
   rank 3 'est'+'_': ['n', 'e', 'w', 'est_']
   rank 6 'n'+'e': ['ne', 'w', 'est_']
   -> ['ne', 'w', 'est_'] 

'lowly': start      ['l', 'o', 'w', 'l', 'y', '_']
   rank 4 'l'+'o': ['lo', 'w', 'l', 'y', '_']
   rank 5 'lo'+'w': ['low', 'l', 'y', '_']
   -> ['low', 'l', 'y', '_'] 
```

`lowest` was never in the corpus, but `low` and `est_` were, so it is cut into two known pieces. `newest` ends in `ne`, `w`, `est_`: the piece `ne` is there because rank 6 happened to join `n` and `e`, not because it means anything. For `lowly` the rules for `ly` were never learned, so the end of the word stays in single characters: with few merges, an unfamiliar word falls back toward its smallest pieces, and a byte-level tokenizer falls back to bytes in the same way.

### Step 3: How fast does the sequence shrink?

Train on a 102-word paragraph and print the corpus size in tokens after 0, 5, 10, 20, 40, 80 and 120 merges.

```python
from collections import Counter

TEXT = """
the tokenizer reads the text and cuts the text into pieces and the pieces are the tokens
a token is a piece of a word or a whole word and the model reads the tokens as numbers
the most common pairs of letters are joined first and the joined pieces are joined again
so the common words become one token and the rare words stay in smaller pieces
a tokenizer that has learned more merges makes shorter sequences but needs a larger table
the training of the tokenizer counts the pairs in the text and the pairs that occur most are merged
"""


def pair_counts(corpus):
    counts = Counter()
    for symbols, freq in corpus:
        for pair in zip(symbols, symbols[1:]):
            counts[pair] += freq
    return counts


def merge(symbols, pair):
    out, i = [], 0
    while i < len(symbols):
        if i < len(symbols) - 1 and (symbols[i], symbols[i + 1]) == pair:
            out.append(symbols[i] + symbols[i + 1])
            i += 2
        else:
            out.append(symbols[i])
            i += 1
    return out


words = Counter(TEXT.split())
corpus = [(list(w) + ["_"], f) for w, f in words.items()]
base = {c for s, _ in corpus for c in s}
total_words = sum(words.values())
print(f"{total_words} words, {len(words)} distinct")
print(f"{'merges':>6} {'tokens':>7} {'tokens/word':>11}   last merge")

merges = []
for k in range(0, 1000):
    if k > 0:
        counts = pair_counts(corpus)
        if not counts:
            break
        best = max(counts, key=lambda p: (counts[p], p))     # most frequent; ties by pair, so the run is reproducible
        merges.append(best)
        corpus = [(merge(s, best), f) for s, f in corpus]
    if k in (0, 5, 10, 20, 40, 80, 120):
        n_tokens = sum(len(s) * f for s, f in corpus)
        last = "".join(merges[-1]) if merges else "-"
        print(f"{k:>6} {n_tokens:>7} {n_tokens / total_words:>11.2f}   {last}")

n_tokens = sum(len(s) * f for s, f in corpus)
print(f"\nafter {len(merges)} merges nothing is left to merge: {n_tokens} tokens for {total_words} words, i.e. one token per word")
print(f"vocabulary at that point: {len(base)} base symbols + {len(merges)} merges = {len(base) + len(merges)} entries")
```

**Output:**

```text
102 words, 52 distinct
merges  tokens tokens/word   last merge
     0     534        5.24   -
     5     436        4.27   d_
    10     392        3.84   ke
    20     328        3.22   a_
    40     253        2.48   om
    80     177        1.74   umbers_
   120     137        1.34   oc

after 155 merges nothing is left to merge: 102 tokens for 102 words, i.e. one token per word
vocabulary at that point: 26 base symbols + 155 merges = 181 entries
```

The first five merges remove 98 tokens (534 down to 436); the last 40 merges before 120 remove 40. Early merges join the pairs that occur everywhere, so they pay for themselves quickly; late merges serve a few words each. After 155 merges every word is a single token and the vocabulary (181 entries) is just a word list, which is where Lesson 08 picks up the question of how many merges to buy.

### Step 4: Find a word that greedy BPE splits badly

The corpus here is four words with no ties, so the training is unambiguous (the program asserts it). It then compares BPE's output with the shortest possible split into entries of the same vocabulary, found by dynamic programming.

```python
from collections import Counter


def train(words, n_merges):
    corpus = list(words)
    merges = []
    for _ in range(n_merges):
        counts = Counter()
        for w in corpus:
            for pair in zip(w, w[1:]):
                counts[pair] += 1
        top = counts.most_common(2)
        assert len(top) == 1 or top[0][1] > top[1][1], "a tie: pick a rule first"
        merges.append(top[0][0])
        new = []
        for w in corpus:
            out, i = [], 0
            while i < len(w):
                if i < len(w) - 1 and (w[i], w[i + 1]) == top[0][0]:
                    out.append(w[i] + w[i + 1]); i += 2
                else:
                    out.append(w[i]); i += 1
            new.append(out)
        corpus = new
    return merges


def encode(text, merges):
    t = list(text)
    for pair in merges:                       # strictly in training order
        out, i = [], 0
        while i < len(t):
            if i < len(t) - 1 and (t[i], t[i + 1]) == pair:
                out.append(t[i] + t[i + 1]); i += 2
            else:
                out.append(t[i]); i += 1
        t = out
    return t


def fewest_tokens(text, vocab):
    """Dynamic programming: the shortest split of text into entries of vocab."""
    best = [0] + [10**9] * len(text)
    for end in range(1, len(text) + 1):
        for start in range(end):
            if text[start:end] in vocab:
                best[end] = min(best[end], best[start] + 1)
    return best[-1]


words = [list(w) for w in ["bbbb", "bbc", "abc", "abd"]]
merges = train(words, 2)
vocab = set("abcd") | {a + b for a, b in merges}
print("merges, in order:", merges)
for word in ["abbb", "abb", "abc"]:
    got = encode(word, merges)
    print(f"{word!r}: BPE gives {got} ({len(got)} tokens); the shortest split with the same vocabulary has {fewest_tokens(word, vocab)}")
```

**Output:**

```text
merges, in order: [('b', 'b'), ('a', 'b')]
'abbb': BPE gives ['a', 'bb', 'b'] (3 tokens); the shortest split with the same vocabulary has 2
'abb': BPE gives ['a', 'bb'] (2 tokens); the shortest split with the same vocabulary has 2
'abc': BPE gives ['ab', 'c'] (2 tokens); the shortest split with the same vocabulary has 2
```

For `abbb`, BPE yields three tokens although two would do (`ab` + `bb`): rule 1 (`b + b`) fires first and uses up the `b` that rule 2 (`a + b`) needed. The vocabulary contains both pieces; the encoder cannot use them together because it replays rules instead of searching. This is the limit named in Checkpoint 2, made concrete. It does not mean BPE is "wrong": the model is trained on exactly this tokenization, so the replayed order is the contract. Unigram tokenization (Lesson 06) chooses the best split with a search instead.

### Step 5: Read a real merge list

On your machine, with `tiktoken`: print the first merges of `cl100k_base` and some from later in its training.

```python
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
ranks = enc._mergeable_ranks                       # bytes -> rank; private attribute, may change
by_rank = {r: b for b, r in ranks.items()}

print("the first merges ever learned (rank = token ID):")
for r in range(256, 266):
    print(f"  {r}: {by_rank[r]!r}")
print("a few from later in training:")
for r in (1000, 10000, 50000, 99000, 100255):
    print(f"  {r}: {by_rank[r]!r}")
print("rank equals ID for every ordinary token:", all(enc.encode_single_token(b) == r for b, r in ranks.items()))
```

**Output:**

```text
the first merges ever learned (rank = token ID):
  256: b'  '
  257: b'    '
  258: b'in'
  259: b' t'
  260: b'        '
  261: b'er'
  262: b'   '
  263: b'on'
  264: b' a'
  265: b're'
a few from later in training:
  1000: b'indow'
  10000: b'.grid'
  50000: b'\tNS'
  99000: b'.MouseAdapter'
  100255: b' Conveyor'
rank equals ID for every ordinary token: True
```

The first merges join whitespace and the most common English letter pairs (`in`, `er`, `on`, `re`, ` t`). Rank 10,000 is `.grid`, rank 99,000 is `.MouseAdapter`: late merges are rare strings, many of them code. Rank and ID are the same number for ordinary tokens, which is why "lower ID" means "learned earlier". (`_mergeable_ranks` is a private attribute of `tiktoken` and may change.)

### Stretch

Re-run Step 2 with the first six merges of the `"smallest"` rule (copy them from the answer above). Which of the three words is encoded differently, and why only that one? Then, in Step 3, make the training stop as soon as the best pair occurs fewer than 2 times (as the lesson's program does) and state what that does to the tokens-per-word column. No solution is given.

### What you should have noticed

A BPE tokenizer is a recorded history: the ordered merge list, plus the tie-break and pre-tokenization that produced it. Encoding replays that history, which is cheap and deterministic but not optimal, and the vocabulary alone cannot reproduce it. Early merges pay for themselves, late ones are specialist, and the order is the part you must ship and test.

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

## Key takeaways

- **What does BPE training produce?** An ordered list of merges: the lab's first three, `es`, `est`, `est_`, each merged the 9 times its pair occurred in the weighted corpus.
- **Why does the tie-break rule belong to the tokenizer?** Because pairs tie (three at 9 at rank 1), and the `largest` rule gave `t + _` as rank 1 where `first seen` gave `e + s`, so the same corpus yields different tokens.
- **How does encoding use the merge list?** It replays the rules from rank 1 upward on the characters of the new text, so `lowest` becomes `low`, `est_` and an unfamiliar word falls back toward single characters.
- **How fast does a sequence shrink as merges are added?** On a 102-word paragraph the first 5 merges cut 534 tokens to 436, but the 40 merges from 80 to 120 removed only 40; all 102 words were single tokens after 155 merges.
- **Is greedy BPE encoding optimal?** No: with merges `b+b` then `a+b`, the word `abbb` becomes 3 tokens (`a`, `bb`, `b`) although `ab` + `bb` needs 2.
- **What is in `cl100k_base`?** 256 single bytes plus 100,000 learned merges, where the rank is the token ID: rank 256 is two spaces, rank 99,000 is `.MouseAdapter`.

## Glossary: terms in one line

- **merge rule**: a recorded instruction to join two adjacent tokens into one new token, such as `e` plus `s` into `es`.
- **merge rank**: a rule's position in training order; lower ranks are applied first at encoding time.
- **tie-break**: the rule that chooses between pairs with equal counts, which changes the merge list if it changes.
- **greedy encoding**: applying merges in rank order without searching, which is fast but can leave a longer split than necessary.
- **end-of-word marker**: a symbol such as `_` added in Sennrich-style BPE so a suffix like `est_` differs from the same letters inside a word.

---

## Further Reading & Sources

- [Neural Machine Translation of Rare Words with Subword Units (Sennrich, Haddow, Birch)](https://arxiv.org/abs/1508.07909) - the paper that applied byte-pair encoding to word segmentation for neural models.
- [tiktoken: `openai_public.py`](https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py) - the definition of `cl100k_base`: its regex and its special tokens (IDs 100257 to 100260 and 100276).

---

## Next

Continue to **[04-building-a-bpe-tokenizer-from-scratch](../04-building-a-bpe-tokenizer-from-scratch/README.md)** to build a production-grade Byte-Level BPE tokenizer from scratch, complete with regex splitting, training routines, and persistence.
