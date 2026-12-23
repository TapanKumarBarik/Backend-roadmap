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
    participant Note as Input text
    participant Tok as Deterministic tokenizer
    participant Model as Model

    Note->>Tok: potassium
    Tok->>Model: pot, assium
    Note->>Tok: potasium (typo)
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

## Further Reading & Sources

- [Subword Regularization (Kudo, 2018)](https://arxiv.org/abs/1804.10959) - the unigram language model segmentation and sampling of multiple candidates; gains on translation, especially low-resource and out-of-domain.
- [BPE-Dropout (Provilkov, Emelianenko, Voita)](https://arxiv.org/abs/1910.13267) - the same idea for BPE.
- [Unigram tokenization (Hugging Face LLM course, chapter 6)](https://huggingface.co/learn/llm-course/chapter6/7) - the pruning loop, the 10 or 20 percent removal per round, keeping base characters, Viterbi.

---

## Next

Continue to **[07-comparing-tokenizers-across-models](../07-comparing-tokenizers-across-models/README.md)** to benchmark and compare tokenizers across model families.
