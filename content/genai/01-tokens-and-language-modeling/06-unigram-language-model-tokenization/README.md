# Unigram Language Model Tokenization

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Unigram Tokenization:**
> **Prune down, don't build up.** While BPE greedily merges characters upward until reaching vocabulary size $V$, the **Unigram Language Model** algorithm starts with a large pool of candidate substrings and iteratively **prunes the pieces whose removal hurts the corpus likelihood least**, re-estimating probabilities with Expectation-Maximization (EM). Because every token carries an explicit probability, it can score **multiple valid segmentations** of a word, which enables **Subword Regularization**: training on sampled segmentations so the model does not depend on one fixed cut.

---

## 1. Visual Mental Models: Pruning vs. Merging

The architectural distinction between BPE and Unigram LM is the direction of optimization:

**Step 1: BPE — Bottom-Up Greedy Growth**

```mermaid
flowchart TD
    B_Start["Base Vocab: 256 Bytes -> Count Pair Freqs"] --> B_Merge["Merge Highest Freq Pair -> Vocab +1 (Repeat until V=32k)"]
```

**Step 2: Unigram LM — Top-Down Probabilistic Pruning**

```mermaid
flowchart TD
    U_Start["Large seed vocab (frequent substrings + all characters) -> EM probabilities"] --> U_Prune["Compute loss impact -> drop a fraction (usually 10 or 20%) of the least useful (repeat until target size; characters are kept)"]
```

---

## 2. Dynamic Programming: Finding the Best Segmentation with Viterbi

Because a word can be sliced in many ways, Unigram LM treats tokenization as finding the **cheapest path through a graph** whose edges are vocabulary pieces and whose weights are negative log probabilities ($-\log P(x_i)$). For the toy vocabulary of Section 5 and the word `undoing`:

```mermaid
flowchart TD
    S0(["0: start"]) -->|"undoing: 3.912"| S7(["7: end"])
    S0 -->|"undo: 2.996"| S4["4"]
    S0 -->|"un: 2.303"| S2["2"]
    S2 -->|"doing: 2.526"| S7
    S2 -->|"do: 1.897"| S4
    S4 -->|"ing: 1.609"| S7
```

The four complete paths cost: `undoing` 3.912, `undo`+`ing` 4.605, `un`+`doing` 4.828, `un`+`do`+`ing` 5.809 (Section 5 prints them). The cheapest is the whole word, because its single probability (0.02) beats every product of smaller ones (for example $0.05 \times 0.20 = 0.01$).

$$\text{Optimal Segmentation } \mathbf{x}^* = \arg\max_{\mathbf{x} \in S(W)} \prod_{i=1}^m P(x_i) = \arg\min_{\mathbf{x} \in S(W)} \sum_{i=1}^m -\log P(x_i)$$

The **Viterbi algorithm** finds this without listing all segmentations: for each position it keeps only the cheapest way to get there, so the work is $O(N \cdot L)$ for a string of $N$ characters and a longest piece of $L$ characters. It is exact for the model: the best segmentation under the unigram probabilities, not necessarily the one with the fewest pieces.

---

## 3. Subword Regularization: Training with Stochastic Tokenization

A standard BPE or Viterbi tokenizer is **deterministic**: the same text always gives the same pieces. Taku Kudo's *Subword Regularization* ([arXiv:1804.10959](https://arxiv.org/abs/1804.10959), 2018) instead samples a segmentation during training, with probability proportional to the segmentation's probability raised to a power $\alpha$:

$$P(\mathbf{x} \mid W) = \frac{P(\mathbf{x})^{\alpha}}{\sum_{\mathbf{x}' \in S(W)} P(\mathbf{x}')^{\alpha}}$$

With the toy table of Section 5 and $\alpha = 0.5$ the program prints these chances for `undoing`:

```
  36.7%  ['undoing']
  25.9%  ['undo', 'ing']
  23.2%  ['un', 'doing']
  14.2%  ['un', 'do', 'ing']
```

A smaller $\alpha$ flattens the distribution (more variety); $\alpha = 1$ samples in proportion to the model's own probabilities. At inference time you use the single best Viterbi path. The paper reports consistent gains for translation, especially in low-resource and out-of-domain settings.

---

## 4. Worked Example: One Typo, a Different Token Sequence

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumption).** A model reads free-text notes in which people sometimes misspell long technical words. A deterministic tokenizer turns each spelling into exactly one token sequence, and the model only learns the sequences it sees during training. If a misspelling was rare in training, its token sequence is rare too.

**Measured, not assumed:** the same word, correct and with one `s` missing, through three real tokenizers (Llama-family 32,000-entry SentencePiece model, `cl100k_base`, and `bert-base-uncased` WordPiece, matched greedily against its real `vocab.txt`):

| Spelling | `bert-base-uncased` | Llama-family SentencePiece | `cl100k_base` |
| :--- | :--- | :--- | :--- |
| `potassium` | `potassium` (1 piece) | `▁pot` `ass` `ium` (3) | `pot` `assium` (2) |
| `potasium` | `pot` `##asi` `##um` (3) | `▁pot` `as` `ium` (3) | `pot` `as` `ium` (3) |

One missing letter changes the pieces in every tokenizer. In BERT's case, a word that was one known piece becomes three unrelated ones. The model must have learned, from other text, that these different sequences mean the same thing.

```mermaid
sequenceDiagram
    autonumber
    participant Txt as Input text
    participant Tok as Deterministic tokenizer
    participant Model as Model

    Txt->>Tok: potassium
    Tok->>Model: pot, assium
    Txt->>Tok: potasium (typo)
    Tok->>Model: pot, as, ium
    Note over Model: Same word, different input sequence
```

### What Went Wrong, and the Fix

- **The flaw**: nothing in a deterministic tokenizer connects two spellings (or two segmentations) of one word; the model has to learn it from data.
- **What subword regularization does**: it makes the tokenizer sample among *plausible segmentations of the same text* during training, so the model sees varied token sequences for one input. Kudo's paper ([arXiv:1804.10959](https://arxiv.org/abs/1804.10959)) reports consistent gains on translation, "especially in low-resource and out-of-domain settings". [BPE-dropout](https://arxiv.org/abs/1910.13267) gets a similar effect for BPE by randomly dropping merges, reporting up to 3 BLEU over standard BPE.
- **A limit worth knowing**: those results are about segmentation noise in translation. Misspellings are a related but different kind of noise, and this lesson does not claim a measured gain for any particular domain. Test on your own noisy text.
---

## 5. Runnable Python Example: Viterbi Unigram Tokenizer

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it.

### Python (`unigram_viterbi.py`)

```python
import math
from typing import Dict, List, Tuple


class UnigramTokenizer:
    def __init__(self, vocab_probs: Dict[str, float]):
        # Map token string -> negative log likelihood (-log P)
        self.vocab = {k: -math.log(p) for k, p in vocab_probs.items()}
        self.max_token_len = max(len(k) for k in self.vocab)

    def all_segmentations(self, text: str) -> List[Tuple[float, List[str]]]:
        """Every way to cut text into vocabulary pieces, with its total cost (-log probability). Brute force: fine for a short word."""
        if not text:
            return [(0.0, [])]
        found = []
        for j in range(1, min(self.max_token_len, len(text)) + 1):
            head = text[:j]
            if head in self.vocab:
                for cost, rest in self.all_segmentations(text[j:]):
                    found.append((cost + self.vocab[head], [head] + rest))
        return found

    def tokenize(self, text: str) -> List[str]:
        """Viterbi: the segmentation with the smallest total cost, found without trying them all."""
        n = len(text)
        # dp[i] = (cheapest cost of covering text[:i], where the last piece started)
        dp = [(float("inf"), -1)] * (n + 1)
        dp[0] = (0.0, 0)
        for i in range(n):
            if dp[i][0] == float("inf"):
                continue
            for j in range(i + 1, min(i + self.max_token_len + 1, n + 1)):
                piece = text[i:j]
                if piece in self.vocab:
                    cost = dp[i][0] + self.vocab[piece]
                    if cost < dp[j][0]:
                        dp[j] = (cost, i)
        if dp[n][0] == float("inf"):
            raise ValueError(f"Cannot tokenize text: '{text}' with current vocabulary.")
        tokens, cur = [], n
        while cur > 0:
            prev = dp[cur][1]
            tokens.append(text[prev:cur])
            cur = prev
        tokens.reverse()
        return tokens


if __name__ == "__main__":
    # Toy vocabulary with explicit probabilities (they need not sum to 1 in a toy)
    probabilities = {"un": 0.10, "do": 0.15, "undo": 0.05, "ing": 0.20, "doing": 0.08, "undoing": 0.02}
    tokenizer = UnigramTokenizer(probabilities)
    sample = "undoing"

    print("=== EVERY SEGMENTATION OF 'undoing', CHEAPEST FIRST ===")
    for cost, pieces in sorted(tokenizer.all_segmentations(sample)):
        print(f"  cost {cost:.3f}  probability {math.exp(-cost):.5f}  {pieces}")

    print("\n=== UNIGRAM VITERBI TOKENIZATION ===")
    print(f"Target Word: '{sample}'")
    print(f"Optimal Viterbi Segmentation: {tokenizer.tokenize(sample)}")

    # Sampling turns the same table into subword regularization: pick a segmentation with chance proportional to P^alpha.
    alpha = 0.5
    scored = tokenizer.all_segmentations(sample)
    weights = [math.exp(-cost * alpha) for cost, _ in scored]
    total = sum(weights)
    print(f"\n=== SAMPLING PROBABILITY WITH alpha = {alpha} ===")
    for (cost, pieces), w in sorted(zip(scored, weights)):
        print(f"  {w / total:5.1%}  {pieces}")
```

**Output:**

```text
=== EVERY SEGMENTATION OF 'undoing', CHEAPEST FIRST ===
  cost 3.912  probability 0.02000  ['undoing']
  cost 4.605  probability 0.01000  ['undo', 'ing']
  cost 4.828  probability 0.00800  ['un', 'doing']
  cost 5.809  probability 0.00300  ['un', 'do', 'ing']

=== UNIGRAM VITERBI TOKENIZATION ===
Target Word: 'undoing'
Optimal Viterbi Segmentation: ['undoing']

=== SAMPLING PROBABILITY WITH alpha = 0.5 ===
  36.7%  ['undoing']
  25.9%  ['undo', 'ing']
  23.2%  ['un', 'doing']
  14.2%  ['un', 'do', 'ing']
```

The Viterbi result is the first line of the enumeration, as it must be.

---

## 6. Practical CLI Workflows

Train a tiny unigram model with the official `sentencepiece` library (`pip install sentencepiece`) and compare the best segmentation with sampled ones. The corpus is tiny on purpose, so the vocabulary cannot exceed 30 pieces (a larger `vocab_size` fails with "Vocabulary size too high"):

```bash
python -c "
import os, tempfile
import sentencepiece as spm

os.chdir(tempfile.mkdtemp())
words = 'unconditionally unconditional conditional condition conditions international national nation nations relationships relationship relation relations internationally nationally'
with open('toy_corpus.txt', 'w') as f:
    f.write((words + '\\n') * 41)
spm.SentencePieceTrainer.train(input='toy_corpus.txt', model_prefix='m', vocab_size=30, model_type='unigram', minloglevel=2)
sp = spm.SentencePieceProcessor(model_file='m.model')
text = 'unconditionally'
print('Viterbi (best):', sp.encode(text, out_type=str))
for rank, pieces in enumerate(sp.nbest_encode(text, nbest_size=3, out_type=str), 1):
    print(f'  n-best {rank}:', pieces)
seen = {tuple(sp.encode(text, out_type=str, enable_sampling=True, alpha=0.2, nbest_size=-1)) for _ in range(200)}
print('Different segmentations seen in 200 samples:', 'more than one' if len(seen) > 1 else 'only one')
"
```

**Expected Output:**
```
Viterbi (best): ['▁unconditional', 'ly']
  n-best 1: ['▁unconditional', 'ly']
  n-best 2: ['▁unconditional', 'l', 'y']
  n-best 3: ['▁', 'u', 'n', 'c', 'o', 'n', 'd', 'i', 't', 'i', 'o', 'n', 'al', 'ly']
Different segmentations seen in 200 samples: more than one
```

The n-best list is deterministic. The sampled segmentations are random, so only the yes/no summary is printed.

---

## Going deeper: the pruning loss, worked by hand

Checkpoint 3 says Unigram training drops the pieces whose removal hurts the corpus likelihood least. Here is that loop on a table small enough to do on paper; the lab runs the same arithmetic.

A word $W$ costs $\min_{\mathbf{x}} \sum_i -\log P(x_i)$ over its segmentations: the Viterbi cost. The corpus cost is the sum of word costs weighted by how often each word occurs. To decide whether a piece is worth keeping:

1. compute the corpus cost with the full table;
2. remove the piece, re-run Viterbi for every word, and compute the cost again;
3. the difference is the **loss** of removing that piece: how much more the corpus costs when it must be spelled with the pieces that remain.

A piece that the best segmentation never uses has loss 0 and is free to drop. A piece that many frequent words rely on has a large loss. A piece whose absence makes a word impossible to spell has infinite loss, which is why the real algorithm never removes single characters: every word must stay tokenizable. SentencePiece repeats this (with expected counts from the EM step instead of only the best path) and removes a fraction of the cheapest pieces per round until the vocabulary reaches the target size.

### Unigram and BPE trained on the same text: same size, different pieces

The toy runs show the mechanism. The question a practitioner asks is what the choice changes on real text, so here is the experiment at a size that runs in seconds: train a unigram model and a BPE model with SentencePiece on the same 225,000 characters (half of the 79 documents of the Python language reference that ships with Python as `pydoc_data.topics`), both at 1,000 pieces, and compare them on the other half. `sentencepiece` 0.2.3, one run on this machine; this is one small corpus of English documentation with code, so the percentages are an illustration of the tendencies, not a verdict on either algorithm.

```python
import os
import re
import tempfile
from collections import Counter

import sentencepiece as spm
from pydoc_data.topics import topics

MARK = chr(0x2581)                      # the space mark
names = sorted(topics)
train_text = "\n".join(topics[n] for i, n in enumerate(names) if i % 2 == 0)
test_text = "\n".join(topics[n] for i, n in enumerate(names) if i % 2 == 1)
work = tempfile.mkdtemp()
with open(os.path.join(work, "train.txt"), "w", encoding="utf-8") as f:
    f.write(train_text)

models = {}
for kind in ("unigram", "bpe"):
    prefix = os.path.join(work, kind)
    spm.SentencePieceTrainer.train(input=os.path.join(work, "train.txt"), model_prefix=prefix, vocab_size=1000,
                                   model_type=kind, character_coverage=1.0, minloglevel=2)
    models[kind] = spm.SentencePieceProcessor(model_file=prefix + ".model")

lines = [ln for ln in test_text.split("\n") if ln.strip()]
n_words = len(re.findall(r"\w+", test_text))
print(f"held-out text: {len(test_text.encode()):,} bytes, {n_words:,} words; both models have 1000 pieces")
for kind, m in models.items():
    n = sum(len(m.encode(ln)) for ln in lines)
    print(f"  {kind:8} {n:>7,} pieces = {n / n_words:.3f} pieces per word")


def pieces_of(m, w):
    """The pieces of one word, without the space mark."""
    return [p.replace(MARK, "") for p in m.encode(w, out_type=str) if p.replace(MARK, "")]


words = Counter(re.findall(r"[a-z]+", test_text.lower()))
seg = {k: {w: pieces_of(m, w) for w in words} for k, m in models.items()}
same = sum(seg["unigram"][w] == seg["bpe"][w] for w in words)
whole = {k: sum(len(seg[k][w]) == 1 for w in words) for k in seg}
print(f"{len(words):,} distinct words: kept whole by unigram {whole['unigram']:,}, by bpe {whole['bpe']:,}; "
      f"same segmentation in both {same:,} ({same / len(words):.0%})")

print()
print("unigram | bpe, longer words where they differ:")
shown = 0
for w, c in sorted(words.items(), key=lambda kv: -kv[1]):
    if len(w) >= 9 and seg["unigram"][w] != seg["bpe"][w]:
        print(f"  {w:14} {'+'.join(seg['unigram'][w]):28} | {'+'.join(seg['bpe'][w])}")
        shown += 1
        if shown == 6:
            break

print()
print("share of distinct words with the suffix as their own last piece:")
for suffix in ("ing", "ed", "ly", "er"):
    cand = [w for w in words if w.endswith(suffix) and len(w) >= len(suffix) + 3]
    row = [f"{k} {sum(len(seg[k][w]) > 1 and seg[k][w][-1] == suffix for w in cand) / len(cand):.0%}" for k in seg]
    print(f"  -{suffix:<5} ({len(cand):>3} words)  " + ",  ".join(row))

print()
uni = models["unigram"]
scored = sorted(((uni.get_score(i), uni.id_to_piece(i)) for i in range(3, uni.get_piece_size())), reverse=True)
print("unigram piece scores (log probability, higher = more probable):")
print("  most probable :", [(p, round(s, 2)) for s, p in scored[:5]])
print("  least probable:", [(p, round(s, 2)) for s, p in scored[-5:]])
print(f"  single characters among the 1000 pieces: {sum(len(uni.id_to_piece(i).replace(MARK, '')) == 1 for i in range(3, 1000))}")
```

**Output:**

```text
held-out text: 225,131 bytes, 31,137 words; both models have 1000 pieces
  unigram   69,326 pieces = 2.226 pieces per word
  bpe       69,793 pieces = 2.241 pieces per word
2,286 distinct words: kept whole by unigram 554, by bpe 260; same segmentation in both 516 (23%)

unigram | bpe, longer words where they differ:
  identifier     identifier                   | identifi+er
  evaluated      evaluated                    | evalu+ated
  otherwise      otherwise                    | other+wise
  operation      operation                    | oper+ation
  typeerror      type+er+r+or                 | type+er+ror
  equivalent     equivalen+t                  | equivalent

share of distinct words with the suffix as their own last piece:
  -ing   (157 words)  unigram 85%,  bpe 62%
  -ed    (253 words)  unigram 75%,  bpe 19%
  -ly    ( 82 words)  unigram 65%,  bpe 65%
  -er    ( 81 words)  unigram 47%,  bpe 20%

unigram piece scores (log probability, higher = more probable):
  most probable : [('▁', -3.08), ('s', -3.38), ('▁the', -3.48), ('.', -3.62), (',', -3.81)]
  least probable: [('“', -11.81), ('q', -11.81), ('°', -11.81), ('|', -11.81), ('Z', -11.81)]
  single characters among the 1000 pieces: 129
```

Read it from the top. The two models are almost equally efficient: 2.226 and 2.241 pieces per word on the held-out half, a difference of under 1%. So at equal vocabulary size neither wins on sequence length, which is the first thing most people expect to differ. What differs is where the cuts fall. Only 23% of the 2,286 distinct held-out words get the same segmentation in both models. The unigram model keeps 554 of them as one piece, against 260 for BPE, and it cuts `operation` as one piece where BPE cuts `oper` + `ation`. It does not always cut better: `equivalent` becomes `equivalen` + `t` in unigram and stays whole in BPE, and `typeerror` becomes four pieces in unigram, three in BPE.

The suffix table is the closest this experiment gets to the claim often made for unigram, that its pieces follow word structure. For words ending in `ing`, 85% of the unigram segmentations end in a piece `ing` against 62% for BPE; for `ed`, 75% against 19%; for `er`, 47% against 20%; for `ly` both models give 65%. That agrees in direction with [Bostrom and Durrett (2020)](https://arxiv.org/abs/2004.03720), whose abstract says the unigram method "recovers subword units that align more closely with morphology" and "matches or outperforms BPE" on downstream tasks in English and Japanese when used to pretrain identical masked language models. The measurement here is not their experiment: it is one tiny corpus, a crude suffix test (a word like `used` is counted as ending in `ed`) and no downstream task, so it shows the tendency on this text and proves nothing about large vocabularies.

The last block shows the property the lesson's toy table had by assumption: every piece in a trained unigram model carries a log probability (`get_score`), the most probable pieces are the space mark (-3.08), `s`, `▁the`, and the least probable ones are rare single characters at -11.81. Of the 1,000 pieces, 129 are single characters; they are the safety net that keeps every word tokenizable, and they stay even when they are very improbable, as the pruning loss explained above predicts (a character that is removed makes some word impossible to spell).

To see how much of this depends on size, rerun the program with `vocab_size` set to 300 and then to 3,000 and predict first: does the gap in whole-word counts between the two models grow or shrink as the vocabulary grows, and do the suffix shares move toward each other? The numbers above are the baseline to compare against; the output will tell you whether your intuition about the two algorithms holds on this text, which it may not.

---

## Hands-on lab: count segmentations, price a pruning, sample, and train a toy model

**Goal.** By the end you will have counted how fast the number of segmentations explodes while the Viterbi work stays linear, computed the pruning loss of each piece in the lesson's toy table, watched the sampling exponent $\alpha$ move probability between segmentations, and trained a real 30-piece unigram model with SentencePiece.

**Setup.** Steps 1 to 3 are standard-library Python (Run button). Step 4 needs `pip install sentencepiece` (version 0.2.3 produced the output).

### Step 1: How many ways to cut a string?

The vocabulary contains every string over `a` and `b` up to 4 characters long (30 pieces). The program counts the segmentations of strings of increasing length, and checks the dynamic-programming count against brute force on a short one.

```python
from functools import lru_cache
from itertools import product

ALPHABET = "ab"
MAX_LEN = 4
VOCAB = {"".join(p) for n in range(1, MAX_LEN + 1) for p in product(ALPHABET, repeat=n)}   # all strings up to 4 long


def count_segmentations(text):
    @lru_cache(None)
    def ways(i):
        if i == len(text):
            return 1
        return sum(ways(j) for j in range(i + 1, min(len(text), i + MAX_LEN) + 1) if text[i:j] in VOCAB)
    return ways(0)


def brute_force(text):
    if not text:
        return 1
    return sum(brute_force(text[j:]) for j in range(1, min(MAX_LEN, len(text)) + 1) if text[:j] in VOCAB)


assert brute_force("ab" * 6) == count_segmentations("ab" * 6)
print(f"vocabulary: {len(VOCAB)} pieces (every string over 'ab' up to {MAX_LEN} characters)")
print(f"{'length N':>8} {'segmentations':>20} {'Viterbi lookups (N x L)':>24}")
for n in (10, 20, 30, 40, 50):
    print(f"{n:>8} {count_segmentations('ab' * (n // 2)):>20,} {n * MAX_LEN:>24,}")
```

**Output:**

```text
vocabulary: 30 pieces (every string over 'ab' up to 4 characters)
length N        segmentations  Viterbi lookups (N x L)
      10                  401                       40
      20              283,953                       80
      30          201,061,985                      120
      40      142,368,356,257                      160
      50  100,808,458,960,497                      200
```

At length 50 there are about $10^{14}$ ways to cut the string, and Viterbi looks at no more than $50 \times 4 = 200$ candidate pieces. This is Checkpoint 2 with real numbers: each extra character multiplies the count by about 1.93 (from 40 to 50 characters it grows 708 times), while the work Viterbi does grows by a constant 4 lookups per character.

### Step 2: Price a pruning

The lesson's six-piece table, a small corpus (`undoing` 3 times, `undo` 6, `doing` 5, `ing` 10), and the loss of removing each piece.

```python
import math

PROBS = {"un": 0.10, "do": 0.15, "undo": 0.05, "ing": 0.20, "doing": 0.08, "undoing": 0.02}   # the lesson's table
CORPUS = {"undoing": 3, "undo": 6, "doing": 5, "ing": 10}                                      # word: how often


def best_cost(word, probs):
    """Cheapest total -log P over all segmentations (a short word, so a simple recursion is fine)."""
    if not word:
        return 0.0
    options = [best_cost(word[j:], probs) - math.log(probs[word[:j]])
               for j in range(1, len(word) + 1) if word[:j] in probs]
    return min(options) if options else math.inf


total = sum(f * best_cost(w, PROBS) for w, f in CORPUS.items())
print(f"corpus cost with the full table: {total:.3f}")
print(f"{'remove':>8} {'new cost':>9} {'loss':>7}")
rows = []
for piece in PROBS:
    smaller = {p: v for p, v in PROBS.items() if p != piece}
    cost = sum(f * best_cost(w, smaller) for w, f in CORPUS.items())
    rows.append((cost - total, piece, cost))
for loss, piece, cost in sorted(rows):
    shown = "inf" if math.isinf(cost) else f"{cost:.3f}"
    print(f"{piece:>8} {shown:>9} {('inf' if math.isinf(loss) else format(loss, '.3f')):>7}")
```

**Output:**

```text
corpus cost with the full table: 58.433
  remove  new cost    loss
      do    58.433   0.000
      un    58.433   0.000
 undoing    60.513   2.079
   doing    63.338   4.904
    undo    65.657   7.224
     ing       inf     inf
```

`do` and `un` have loss 0: the cheapest segmentation of every word in this corpus never uses them, so pruning them changes nothing. Removing `undoing` costs 2.079, which is 3 occurrences times the extra cost of spelling it `undo` + `ing` ($0.693$ each). Removing `undo` costs more (7.224): the 6 occurrences of the word `undo` must then be spelled `un` + `do`, at 4.200 instead of 2.996 each. Removing `ing` makes the word `ing` unspellable, so the loss is infinite: this is the toy version of "never remove the characters". A pruning round would drop `do` and `un` first.

### Change one thing and predict

Change the corpus: set `"doing": 5` to `"doing": 0` and predict which pieces become free to drop, and what the loss of `doing` is.

<details>
<summary>Answer</summary>

With no occurrences of `doing`, the piece `doing` is used by no word, so its loss is 0, as are `do` and `un`; the other pieces keep their losses (`undoing` still 2.079, `undo` and `ing` unchanged). The loss of a piece depends on the corpus: the same table prunes differently on different text, which is why tokenizers trained on different languages keep different pieces.
</details>

### Step 3: Sampling and the exponent $\alpha$

Draw 10,000 segmentations of `undoing` with probability proportional to $P(\mathbf{x})^\alpha$, for four values of $\alpha$.

```python
import math
import random
from collections import Counter

PROBS = {"un": 0.10, "do": 0.15, "undo": 0.05, "ing": 0.20, "doing": 0.08, "undoing": 0.02}


def segmentations(word):
    if not word:
        return [(1.0, [])]
    out = []
    for j in range(1, len(word) + 1):
        head = word[:j]
        if head in PROBS:
            out += [(PROBS[head] * p, [head] + rest) for p, rest in segmentations(word[j:])]
    return out


segs = segmentations("undoing")
rng = random.Random(7)
N = 10000
print(f"{'alpha':>5}  " + "  ".join(f"{'+'.join(s):>16}" for _, s in segs))
for alpha in (0.0, 0.5, 1.0, 2.0):
    weights = [p ** alpha for p, _ in segs]
    drawn = Counter(rng.choices(range(len(segs)), weights=weights, k=N))
    print(f"{alpha:>5}  " + "  ".join(f"{drawn[i] / N:>16.1%}" for i in range(len(segs))))
print()
print("exact shares at alpha = 0.5:", [f"{w / sum(p ** 0.5 for p, _ in segs):.1%}" for w in (p ** 0.5 for p, _ in segs)])
```

**Output:**

```text
alpha         un+do+ing          un+doing          undo+ing           undoing
  0.0             25.1%             25.2%             24.7%             25.0%
  0.5             14.2%             23.9%             25.7%             36.1%
  1.0              7.5%             19.2%             24.0%             49.3%
  2.0              1.4%             11.3%             16.7%             70.6%

exact shares at alpha = 0.5: ['14.2%', '23.2%', '25.9%', '36.7%']
```

At $\alpha = 0$ the four segmentations are equally likely (about 25% each). At $\alpha = 1$ the whole word wins about half the time (49.3%; the exact share is $0.02 / 0.041 = 48.8\%$), and at $\alpha = 2$ it wins about 70% (70.6% here). The row for $\alpha = 0.5$ matches the lesson's exact percentages (36.7, 25.9, 23.2, 14.2) within sampling noise of about one percentage point. Small $\alpha$ is more regularisation, large $\alpha$ is closer to the deterministic best path.

### Step 4: Train a real unigram model

On your machine: train a 30-piece model on the lesson's toy corpus, print what survived, and sample the same word at three values of $\alpha$.

```python
import os
import tempfile
from collections import Counter

import sentencepiece as spm

os.chdir(tempfile.mkdtemp())
words = ("unconditionally unconditional conditional condition conditions international national "
         "nation nations relationships relationship relation relations internationally nationally")
with open("toy_corpus.txt", "w") as f:
    f.write((words + "\n") * 41)
spm.SentencePieceTrainer.train(input="toy_corpus.txt", model_prefix="m", vocab_size=30, model_type="unigram", minloglevel=2)
sp = spm.SentencePieceProcessor(model_file="m.model")

pieces = [sp.id_to_piece(i) for i in range(sp.get_piece_size())]
print("vocabulary (30):", pieces)
text = "unconditionally"
print("best (Viterbi):", sp.encode(text, out_type=str))

spm.set_random_generator_seed(1)
for alpha in (0.05, 0.2, 1.0):
    seen = Counter(tuple(sp.encode(text, out_type=str, enable_sampling=True, alpha=alpha, nbest_size=-1)) for _ in range(1000))
    top, n = seen.most_common(1)[0]
    print(f"alpha {alpha:<4}: {len(seen):>3} different segmentations in 1000 samples; the most common ({n / 10:.1f}%) is {list(top)}")
```

**Output:**

```text
vocabulary (30): ['<unk>', '<s>', '</s>', 's', '▁condition', 'ly', '▁nation', '▁relationship', '▁unconditional', '▁international', '▁relation', '▁national', '▁nationally', '▁relations', 'u', 'p', 'h', 'y', 'd', 'c', 'r', 'e', 'l', '▁', 't', 'a', 'o', 'i', 'al', 'n']
best (Viterbi): ['▁unconditional', 'ly']
alpha 0.05:   6 different segmentations in 1000 samples; the most common (43.4%) is ['▁unconditional', 'ly']
alpha 0.2 :   3 different segmentations in 1000 samples; the most common (71.4%) is ['▁unconditional', 'ly']
alpha 1.0 :   2 different segmentations in 1000 samples; the most common (98.7%) is ['▁unconditional', 'ly']
```

Most of the 30 pieces are whole words (`▁condition`, `▁relationship`) because the corpus is tiny; the rest are single characters, which are never pruned, and a few real subwords (`ly`, `al`, `s`). The Viterbi segmentation of `unconditionally` is `▁unconditional` + `ly`. With $\alpha = 0.05$ the sampler produces several different segmentations and the best one only about 45% of the time; at $\alpha = 1.0$ it returns the best one nearly always. Sampling is random: your counts will differ slightly from these, but the order (more variety at small $\alpha$) will not.

### Stretch

Extend Step 2 into a full pruning loop: remove the lowest-loss piece (never a piece whose loss is infinite), recompute, and repeat until three pieces remain. Report the order in which pieces left and the corpus cost after each removal. No solution is given.

### What you should have noticed

Unigram tokenization turns "which pieces to keep" into arithmetic you can do on a table: price each piece by what the corpus would cost without it. Because every piece has a probability, the tokenizer knows more than one way to cut a word, which is what makes sampling possible. And because Viterbi is dynamic programming, knowing all the ways costs almost nothing.

---

## 7. Operational Validation Checkpoints

Confirm your understanding of the Unigram Language Model algorithm.

<details>
<summary><b>Checkpoint 1: Why can BPE NOT perform subword regularization out of the box?</b></summary>

**Algorithmic Rigidity:**
- **BPE:** A deterministic sequence of greedy merge rules. Given an input text string, rank 1 merges first, then rank 2. There is no probability attached to alternative segmentations, so there is nothing to sample from. (Regularization for BPE exists but needs an added trick: [BPE-dropout](https://arxiv.org/abs/1910.13267) randomly skips merges during training.)
- **Unigram LM:** Explicitly models a probability distribution over the entire set of possible segmentations $S(W)$. Because every piece has a probability, we can sample segmentations with a smoothing parameter ($\alpha$), which gives the model varied token sequences for the same text.
</details>

<details>
<summary><b>Checkpoint 2: What is the computational advantage of the Viterbi algorithm over brute-force string segmentation?</b></summary>

**Exponential vs Polynomial Scaling:**
- **Brute-Force:** A string of length $N$ can be cut into pieces in $2^{N-1}$ ways if every cut point is allowed ($O(2^N)$ combinatorial explosion); a vocabulary limits the legal ways, but the count still grows fast.
- **Viterbi Dynamic Programming:** Reuses previously computed shortest paths up to index $i$, reducing the search to **$O(N \cdot L)$** where $L$ is the maximum token length in the vocabulary. For a 50-character word and $L = 16$, that is at most $50 \times 16 = 800$ vocabulary lookups, against $2^{49} \approx 5.6 \times 10^{14}$ ways to cut it.
</details>

<details>
<summary><b>Checkpoint 3: How does the Unigram EM training loop decide which tokens to prune?</b></summary>

**Loss Impact Metric:**
1. Given current vocabulary $V$, compute the overall log-likelihood $\mathcal{L}$ of the training corpus.
2. For each candidate token $x_i$, compute how much the likelihood would drop ($\Delta \mathcal{L}_i$) if $x_i$ were completely removed from $V$ (forcing the corpus to use smaller subword pieces).
3. Sort tokens by $\Delta \mathcal{L}_i$. The tokens whose removal causes the **smallest degradation in corpus likelihood** are discarded: each round drops a fraction (the Hugging Face course says "usually 10 or 20" percent), and the base characters are never removed so every word stays tokenizable.
</details>

---

## Key takeaways

- **Which direction does Unigram training go?** Down: it starts from a large pool of substrings and drops the pieces whose removal costs the corpus likelihood least, while BPE builds up by merging.
- **How many ways can a string be cut, and what does Viterbi do about it?** For a 50-character string and pieces up to 4 characters there were about 100 trillion segmentations in the lab, yet Viterbi needs at most 200 lookups (N times L).
- **What is the pruning loss of a piece?** The extra corpus cost when it is removed: in the lab `do` and `un` cost 0.000, `undoing` 2.079, `undo` 7.224, and removing `ing` was infinite because the word `ing` became unspellable.
- **Why are single characters never pruned?** Removing one can make a word impossible to tokenize, an infinite loss, so every character stays.
- **What does the exponent alpha do in subword regularization?** At alpha 0 the four segmentations of `undoing` were about 25% each, at 1 the whole word took 49.3%, and at 2 it took 70.6%.
- **Why can BPE not sample segmentations out of the box?** It has one deterministic merge order and no probabilities, so a trick such as BPE-dropout (randomly skipping merges) is needed.
- **Does unigram beat BPE on sequence length at equal size?** Not on this text: both 1,000-piece models gave 2.23 to 2.24 pieces per word on held-out documentation, but only 23% of distinct words were cut the same way.
- **Does unigram cut at suffixes more often?** On the same experiment yes: `ed` was its own last piece in 75% of unigram segmentations against 19% for BPE, and `ing` in 85% against 62%; it is one small corpus, in line with the direction Bostrom and Durrett report.

## Glossary: terms in one line

- **Unigram language model**: a tokenizer that gives every piece a probability and scores a segmentation as the product of its pieces' probabilities.
- **Viterbi algorithm**: dynamic programming that finds the cheapest segmentation in time proportional to N times the longest piece.
- **pruning loss**: how much more the corpus costs when a piece is removed and its words are re-spelled with the remaining pieces.
- **subword regularization**: sampling a segmentation in training, with probability proportional to its probability to the power alpha, so the model sees varied cuts.
- **EM (expectation-maximization)**: the loop that alternates between segmenting the corpus with current probabilities and re-estimating the probabilities from the counts.
- **piece score**: the log probability a trained unigram model stores for a piece; sentencepiece exposes it as `get_score`.

---

## Further Reading & Sources

- [Subword Regularization (Kudo, 2018)](https://arxiv.org/abs/1804.10959) - the unigram language model segmentation and sampling of multiple candidates; gains on translation, especially low-resource and out-of-domain.
- [BPE-Dropout (Provilkov, Emelianenko, Voita)](https://arxiv.org/abs/1910.13267) - the same idea for BPE.
- [Unigram tokenization (Hugging Face LLM course, chapter 6)](https://huggingface.co/learn/llm-course/chapter6/7) - the pruning loop, the 10 or 20 percent removal per round, keeping base characters, Viterbi.

---

## Next

Continue to **[07-comparing-tokenizers-across-models](../07-comparing-tokenizers-across-models/README.md)** to benchmark and compare tokenizers across model families.
