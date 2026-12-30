# Dense Word Representations: Word2Vec, GloVe, and FastText

<!-- hero: hld -->
**Track 03: Recurrent Networks & Sequence Models · Lesson 5 of 9** · Prerequisites: [Module 00: Sequence Modeling Patterns](../00-sequence-modeling-many-to-one-and-seq2seq/README.md), [Track 00: Forward Pass as Matrix Multiplication](../../00-perceptrons-mlps-and-backpropagation/03-forward-pass-as-matrix-multiplication/README.md), [Track 01: Optimizers & SGD](../../01-optimization-regularization-and-pytorch/03-optimizers-sgd-momentum-rmsprop-adam-adamw/README.md)

> [!sixty]
> 1. **One-hot vectors destroy semantic geometry.** Every pair of distinct words is orthogonal ($\mathbf{e}_i^T \mathbf{e}_j = 0$), forcing neural networks to learn unrelated weights for *"hotel"* and *"motel"*.
> 2. **Word2Vec learns local context via Negative Sampling (SGNS).** Replacing the $|\mathcal{V}|$-way softmax denominator with $k$ binary contrastive negatives cuts per-step complexity from $\mathcal{O}(|\mathcal{V}|)$ to $\mathcal{O}(k)$.
> 3. **GloVe unifies global co-occurrence counts with log-bilinear regression.** Factorizing $\log X_{ij}$ with a Zipf-damped weighting $f(X_{ij})$ avoids scanning sliding windows repeatedly.
> 4. **FastText eliminates Out-of-Vocabulary (OOV) collapse via subword $n$-grams.** Representing each word as the sum of its character $n$-grams ($3 \le n \le 6$) lets models vectorize unseen typos and rare morphology.
> 5. **`nn.Embedding` is a zero-FLOP memory gather, not a matrix multiply.** Indexing row $i$ of $\mathbf{E} \in \mathbb{R}^{|\mathcal{V}| \times D}$ executes direct CUDA offset loads in $\mathcal{O}(B \cdot T \cdot D)$ memory bandwidth.

> **Prerequisites:** [Module 00: Sequence Modeling Patterns](../00-sequence-modeling-many-to-one-and-seq2seq/README.md), [Track 00: Forward Pass as Matrix Multiplication](../../00-perceptrons-mlps-and-backpropagation/03-forward-pass-as-matrix-multiplication/README.md), [Track 01: Optimizers & SGD](../../01-optimization-regularization-and-pytorch/03-optimizers-sgd-momentum-rmsprop-adam-adamw/README.md).  
> **Estimated Reading Time:** 50-60 minutes  
> **Hands-On Time:** 25-35 minutes  
> **Compute Requirements:** CPU-only (NumPy/PyTorch SGNS walkthroughs run in < 5 seconds)  
> **Target Audience:** Information retrieval engineers, NLP infrastructure architects, search/recommendation systems engineers, and ML researchers requiring deep mathematical foundations of distributed semantic spaces.

This module is part of [Track 03: Recurrent Networks & Sequence Models](../README.md).

## Roadmap

Discrete token IDs have no notion of similarity; dense embeddings map language into continuous metric spaces where semantic and syntactic relationships become vector geometry.

After this lecture you will be able to:
- Derive the Skip-Gram with Negative Sampling (SGNS) objective and explain why $P_n(w) \propto U(w)^{3/4}$ balances frequent and rare negatives.
- Formulate GloVe's weighted log-bilinear co-occurrence objective $\mathbf{w}_i^T \tilde{\mathbf{w}}_j + b_i + \tilde{b}_j = \log X_{ij}$.
- Implement FastText's boundary-padded subword $n$-gram hashing to prevent OOV zero-vector failures on typos and domain jargon.
- Explain why `nn.Embedding` is an $\mathcal{O}(1)$-FLOP indirect memory gather and how weight tying connects embeddings to output logits.

> [!key]
> Word2Vec (local predictive windows), GloVe (global co-occurrence factorization), and FastText (subword character $n$-grams) turn discrete symbols into continuous geometry—with subword representations essential to survive real-world OOV traffic.

---

## How it works

An embedding layer maps integer token IDs `(B, T)` to dense vectors `(B, T, D)` via an $O(1)$-FLOP row lookup into matrix $\mathbf{E} \in \mathbb{R}^{|\mathcal{V}| \times D}$, then Skip-Gram with Negative Sampling (SGNS) scores `(center, context)` pairs with a dot product and sigmoid.

```text
Token IDs (B, T) ──▶ Row Gather E[idx] ──▶ Embeddings (B, T, D) ──▶ Dot Product u_c · v_w ──▶ σ(score) ∈ (0, 1)
```

### Numerical Walkthrough: SGNS Positive vs. Negative Pair

Suppose $D = 3$, center word `"bank"` has embedding $\mathbf{v}_{\text{bank}} = [0.8, 0.4, -0.2]$ `(3,)`, positive context `"loan"` has $\mathbf{u}_{\text{loan}} = [0.9, 0.5, 0.1]$, and negative sample `"banana"` has $\mathbf{u}_{\text{banana}} = [-0.6, 0.2, 0.5]$:

1. **Positive score:** $s_+ = \mathbf{u}_{\text{loan}}^T \mathbf{v}_{\text{bank}} = (0.9)(0.8) + (0.5)(0.4) + (0.1)(-0.2) = 0.72 + 0.20 - 0.02 = 0.90$
   - Probability: $\sigma(0.90) \approx 0.7109 \implies$ loss $-\log(0.7109) \approx 0.341$
2. **Negative score:** $s_- = \mathbf{u}_{\text{banana}}^T \mathbf{v}_{\text{bank}} = (-0.6)(0.8) + (0.2)(0.4) + (0.5)(-0.2) = -0.48 + 0.08 - 0.10 = -0.50$
   - Probability of being noise: $\sigma(-(-0.50)) = \sigma(0.50) \approx 0.6225 \implies$ loss $-\log(0.6225) \approx 0.474$
3. **Total SGNS step loss:** $0.341 + 0.474 = 0.815$ (evaluated in $\mathcal{O}(k D)$ instead of $\mathcal{O}(|\mathcal{V}| D)$).

**Predict before you slide:** Before using the interactive lab below, predict how sequence length `T` affects gradient survival when feeding `(B, T, D)` embeddings into a vanilla recurrent layer versus a gated layer.

<!-- play: nn-rnn-gate-lab -->

---

## Why this matters

Before neural networks can process human language, discrete lexical tokens must be mapped into continuous metric spaces $\mathbb{R}^d$. 

In early NLP pipelines, words were represented as **One-Hot Encoded Vectors** $\mathbf{e}_w \in \{0, 1\}^{|\mathcal{V}|}$. For a production vocabulary of $|\mathcal{V}| = 100,000$ words:
- Every word is represented by a 100,000-dimensional sparse vector containing a single 1.
- All word vectors are mutually orthogonal: $\mathbf{e}_i^T \mathbf{e}_j = 0$ for all $i \neq j$.
- The Euclidean distance between *"hotel"* and *"motel"* ($\sqrt{2}$) is mathematically identical to the distance between *"hotel"* and *"alligator"* ($\sqrt{2}$).

One-hot encoding destroys all semantic and syntactic geometry. It violates the **Distributional Hypothesis** formulated by linguist J.R. Firth (1957): *"You shall know a word by the company it keeps."*

**Step 1: Sparse and global representations**

```mermaid
flowchart TD
    O["One-hot<br/>sparse, no geometry"] --> L["LSA / SVD<br/>global counts"]
```

**Step 2: Dense word representations**

```mermaid
flowchart TD
    W["Word2Vec<br/>local window"] --> G["GloVe<br/>global counts plus local fit"]
    G --> F["FastText<br/>subword n-grams"]
```

Between 2013 and 2017, the deep learning community engineered three fundamental distributed representation algorithms:
1. **Word2Vec (Mikolov et al., 2013):** Local context prediction via contrastive log-bilinear scoring (CBOW and Skip-Gram with Negative Sampling).
2. **GloVe (Pennington, Socher, Manning, 2014):** Log-bilinear regression on global term co-occurrence ratios.
3. **FastText (Bojanowski, Grave, Joulin, Mikolov, 2017):** Bag-of-character $n$-grams solving morphologically rich vocabularies and Out-of-Vocabulary (OOV) tokens.

---

## The mathematics behind it

### 1.1 Skip-Gram Objective & The Softmax Bottleneck

Let a corpus be represented as a sequence of words $(w_1, w_2, \dots, w_T) \in \mathcal{V}^T$. The **Skip-Gram** architecture aims to maximize the average log probability of predicting context words within a sliding window of radius $c$ around center word $w_t$:

$$\mathcal{L}_{SG} = \frac{1}{T} \sum_{t=1}^T \sum_{-c \le j \le c, j \neq 0} \log P(w_{t+j} \mid w_t)$$

**Step 1: Look up a center-word embedding**

```mermaid
flowchart TD
    W["Center word w_t"] --> U["Input matrix U"]
    U --> E["Center vector u_wt"]
    E --> V["Context matrix V"]
```

**Step 2: Score surrounding context words**

```mermaid
flowchart TD
    V["Dot products with context vectors"] --> P["Predict w_t-2, w_t-1"]
    V --> N["Predict w_t+1, w_t+2"]
```

Every word $w \in \mathcal{V}$ is assigned two distinct representations:
- $\mathbf{u}_w \in \mathbb{R}^d$: Vector when $w$ acts as a **center word**.
- $\mathbf{v}_w \in \mathbb{R}^d$: Vector when $w$ acts as a **context word**.

Under the full multinomial Softmax formulation:

$$P(w_O \mid w_I) = \frac{\exp(\mathbf{v}_{w_O}^T \mathbf{u}_{w_I})}{\sum_{w=1}^{|\mathcal{V}|} \exp(\mathbf{v}_w^T \mathbf{u}_{w_I})}$$

#### The $\mathcal{O}(|\mathcal{V}|)$ Computational Barrier:
Calculating $\nabla_{\mathbf{u}, \mathbf{v}} \log P(w_O \mid w_I)$ requires computing the denominator sum across the entire vocabulary $\mathcal{V}$ for every single token update. For $|\mathcal{V}| = 1,000,000$, a single forward-backward pass requires evaluating $1,000,000$ vector dot products. This is computationally impossible for large corpora.

---

### 1.2 Skip-Gram with Negative Sampling (SGNS)

Mikolov et al. bypassed the full Softmax by reformulating word prediction as a collection of independent **binary logistic classifications** (Noise Contrastive Estimation variant).

For every true positive pair $(w, c)$ observed in the text, we sample $K$ "negative" noise words $(w, n_1), \dots, (w, n_K)$ from a unigram noise distribution $P_n(w)$. The objective function for a single center-context observation is:

$$\ell_{SGNS}(\mathbf{u}_w, \mathbf{v}_c) = \log \sigma(\mathbf{v}_c^T \mathbf{u}_w) + \sum_{k=1}^K \mathbb{E}_{n_k \sim P_n(w)} \left[ \log \sigma(-\mathbf{v}_{n_k}^T \mathbf{u}_w) \right]$$

Where $\sigma(z) = \frac{1}{1 + e^{-z}}$. Using the sigmoid identity $\sigma(-z) = 1 - \sigma(z)$:

$$\ell_{SGNS} = \log \sigma(\mathbf{v}_c^T \mathbf{u}_w) + \sum_{k=1}^K \log(1 - \sigma(\mathbf{v}_{n_k}^T \mathbf{u}_w))$$

#### Analytical Gradients for SGD:
Let $s_{pos} = \mathbf{v}_c^T \mathbf{u}_w$ and $s_{neg, k} = \mathbf{v}_{n_k}^T \mathbf{u}_w$. The partial derivatives evaluate cleanly:

$$\frac{\partial \ell}{\partial \mathbf{v}_c} = (1 - \sigma(s_{pos})) \mathbf{u}_w$$

$$\frac{\partial \ell}{\partial \mathbf{v}_{n_k}} = -\sigma(s_{neg, k}) \mathbf{u}_w$$

$$\frac{\partial \ell}{\partial \mathbf{u}_w} = (1 - \sigma(s_{pos})) \mathbf{v}_c - \sum_{k=1}^K \sigma(s_{neg, k}) \mathbf{v}_{n_k}$$

**Complexity Reduction:** Evaluating SGNS takes $\mathcal{O}(K \cdot d)$ time where $K \in [5, 20]$, completely eliminating the $\mathcal{O}(|\mathcal{V}|)$ bottleneck!

---

### 1.3 The 3/4 Power Exponent in Negative Sampling

The noise words $n_k$ are drawn from a smoothed unigram distribution $P_n(w)$:

$$P_n(w) = \frac{f(w)^{3/4}}{\sum_{w' \in \mathcal{V}} f(w')^{3/4}}$$

Where $f(w)$ is the empirical unigram frequency of word $w$.

#### Why the Exponent $3/4 = 0.75$ is Critical:
In natural text, word frequency follows **Zipf's Law**: $f(r) \propto 1 / r$. A tiny fraction of stopwords (*"the", "is", "of"*) account for over $30\%$ of all tokens, while hundreds of thousands of domain-specific nouns appear fewer than 5 times.
- If exponent $\alpha = 1.0$: Negative samples are overwhelmingly dominated by stopwords (*"the", "a"*). Rare words are almost never sampled as negatives, meaning their embeddings never receive pushback gradients and drift arbitrarily.
- If exponent $\alpha = 0.0$: Sampling becomes uniform ($P_n(w) = 1 / |\mathcal{V}|$). Stopwords are drastically under-sampled relative to their true corpus prevalence.
- At $\alpha = 0.75$: The probability of selecting rare words is amplified by orders of magnitude while preserving stopword dominance.

```
Example Frequency Transformation:
Word "the" (freq = 0.9)  --> (0.9)^0.75 = 0.924  (Relative drop)
Word "quarry" (freq = 0.00001) --> (0.00001)^0.75 = 0.000178  (17.8x Boost!)
```

---

## 2. Global Vectors (GloVe): Matrix Factorization Meets Local Context

Word2Vec relies exclusively on local sliding windows, discarding global corpus co-occurrence statistics. Conversely, matrix factorization methods (LSA) utilize global counts but compute Euclidean distances on linear counts, poorly capturing non-linear semantic relations.

Pennington, Socher, and Manning (Stanford, 2014) resolved this with **GloVe (Global Vectors)**.

**Step 1: Compare co-occurrence probabilities**

```mermaid
flowchart TD
    X["Global counts X_ij"] --> P["Ratios P(k|i) / P(k|j)"]
```

**Step 2: Fit log counts with weighted least squares**

```mermaid
flowchart TD
    P["Probability ratio"] --> L["w_i^T w_k - w_j^T w_k = log ratio"]
    L --> J["Weighted least squares J"]
    J --> F["f(X) clamps frequent counts"]
```

### 2.1 Derivation from Co-Occurrence Ratios

Let $X_{i,j}$ be the number of times word $j$ appears in the context of word $i$. Let $X_i = \sum_k X_{i,k}$ be the total frequency of word $i$. The conditional probability is:

$$P_{i,k} = P(k \mid i) = \frac{X_{i,k}}{X_i}$$

Consider two probe words $i = \text{"ice"}$ and $j = \text{"steam"}$:
- For $k = \text{"solid"}$ (related to ice, unrelated to steam): $\frac{P(\text{solid} \mid \text{ice})}{P(\text{solid} \mid \text{steam})} \gg 1$.
- For $k = \text{"gas"}$ (unrelated to ice, related to steam): $\frac{P(\text{gas} \mid \text{ice})}{P(\text{gas} \mid \text{steam})} \ll 1$.
- For $k = \text{"water"}$ (related to both): $\frac{P(\text{water} \mid \text{ice})}{P(\text{water} \mid \text{steam})} \approx 1$.
- For $k = \text{"fashion"}$ (unrelated to both): $\frac{P(\text{fashion} \mid \text{ice})}{P(\text{fashion} \mid \text{steam})} \approx 1$.

The ratio $\frac{P_{i,k}}{P_{j,k}}$ isolates semantic differences cleanly. A vector model should satisfy:

$$F(\mathbf{w}_i, \mathbf{w}_j, \tilde{\mathbf{w}}_k) = \frac{P_{i,k}}{P_{j,k}}$$

By enforcing vector space homomorphism (differences in vector space should correspond to ratios in probability space):

$$F((\mathbf{w}_i - \mathbf{w}_j)^T \tilde{\mathbf{w}}_k) = \frac{P_{i,k}}{P_{j,k}}$$

Setting $F = \exp$:

$$\exp(\mathbf{w}_i^T \tilde{\mathbf{w}}_k - \mathbf{w}_j^T \tilde{\mathbf{w}}_k) = \frac{P_{i,k}}{P_{j,k}} \implies \mathbf{w}_i^T \tilde{\mathbf{w}}_k = \log P_{i,k} = \log X_{i,k} - \log X_i$$

Absorbing $\log X_i$ into an independent bias term $b_i$ and adding a symmetric context bias $\tilde{b}_k$:

$$\mathbf{w}_i^T \tilde{\mathbf{w}}_k + b_i + \tilde{b}_k = \log X_{i,k}$$

### 2.2 The GloVe Weighted Least Squares Objective

Fitting this relation naively via squared error fails because $\log(0) = -\infty$, and frequent co-occurrences would completely dominate rare pairs. GloVe defines a **Weighted Least Squares** objective:

$$J = \sum_{i, j=1}^{|\mathcal{V}|} f(X_{i,j}) \left( \mathbf{w}_i^T \tilde{\mathbf{w}}_j + b_i + \tilde{b}_j - \log X_{i,j} \right)^2$$

Where the weighting function $f(X)$ smoothly clamps frequent co-occurrences:

$$f(X) = \begin{cases} \left(\frac{X}{x_{max}}\right)^\alpha & \text{if } X < x_{max} \\ 1 & \text{if } X \ge x_{max} \end{cases}$$

Standard production hyperparameters: $x_{max} = 100$, $\alpha = 0.75$.

**Step 1: GloVe softly clamps co-occurrence weights**

```mermaid
flowchart TD
    A["X = 0<br/>f(X) = 0"] --> B["X = 50<br/>f(X) about 0.59"]
    B --> C["X >= 100<br/>f(X) = 1"]
```

---

## 3. FastText: Subword Character $n$-Grams

Both Word2Vec and GloVe treat words as atomic, indivisible entities. This introduces two fatal production flaws:
1. **Out-of-Vocabulary (OOV) Collapse:** If an inference query contains an unseen word (*"electrocardiographic"* or *"iPhone16"*), the model has no vector representation and must map to a zero-vector or `<UNK>`.
2. **Morphological Blindness:** In morphologically rich languages (German, Russian, Turkish, Arabic), words undergo heavy inflection and compounding. Word2Vec learns completely independent vectors for *"write"*, *"writes"*, *"writing"*, *"writer"*, sharing zero parameter updates across them!

Bojanowski et al. (Facebook AI Research, 2017) introduced **FastText**, representing every word as an accumulated sum of its **character $n$-grams**.

```
Word: "<where>" (n = 3)
Special boundary symbols '<' and '>' appended to preserve word beginnings/endings.

Character 3-grams:
["<wh", "whe", "her", "ere", "re>"]
Plus whole word token:
["<where>"]
```

Let $\mathcal{G}_w \subset \{1, \dots, G\}$ be the set of character $n$-grams appearing in word $w$. The complete representation $\mathbf{u}_w$ is the vector sum of its subword components:

$$\mathbf{u}_w = \sum_{g \in \mathcal{G}_w} \mathbf{z}_g$$

The scoring function between center word $w$ and context word $c$ becomes:

$$s(w, c) = \sum_{g \in \mathcal{G}_w} \mathbf{z}_g^T \mathbf{v}_c$$

#### The Subword Hashing Trick (Fowler-Noll-Vo / MurmurHash):
The set of all possible character 3-grams, 4-grams, 5-grams, and 6-grams exceeds tens of millions. FastText maps each string $n$-gram to a bounded hash table of size $K$ (typically $K = 2,000,000$) using hash functions:

$$\text{hash}(g) \pmod K$$

**Step 1: Extract and hash character n-grams**

```mermaid
flowchart TD
    W["Word: unbreakable"] --> N["Extract 3- to 6-grams"]
    N --> H["Hash modulo K<br/>K about 2,000,000"]
```

**Step 2: Sum subword vectors for any word**

```mermaid
flowchart TD
    H["Hashed n-gram IDs"] --> E["Embedding table<br/>K x 300"]
    E --> S["Sum z_g"]
    S --> U["Dense u_w<br/>including OOV words"]
```

If an unseen word arrives at inference time (*"unhappification"*), FastText extracts its subwords (*"un"*, *"happi"*, *"fication"*), retrieves their vectors from the hash table, and sums them. The resulting vector immediately lands in the correct semantic neighborhood!

---

## 4. Constructed Engineering Scenario

### The \$2.4M Peak-Traffic OOV Failure in E-Commerce Search

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

**System Context:** Tier-1 E-Commerce Marketplace  
**Date:** November 24, 2023 (Black Friday)  
**Impact:** \$2,400,000 in lost gross merchandise value (GMV), 340,000 empty or irrelevant search results, $18\%$ surge in search bounce rates.

**Step 1: OOV words collapse a search query**

```mermaid
sequenceDiagram
    participant Shopper
    participant Embedder as Word2Vec
    participant Search as KNN Search

    Shopper->>Embedder: Query includes Lululemon
    Note over Embedder: Missing token maps to zero vector
    Embedder->>Search: Search with zero vector
    Note over Search: Cosine similarity is undefined
    Search-->>Shopper: Irrelevant hardware results
    Note over Shopper: Abandons the cart
```

### 1. Root Cause Analysis (RCA)

the marketplace indexed 50 million catalog products using dense semantic retrieval powered by a pre-trained Word2Vec Skip-Gram model ($d = 300$). 
During Black Friday:
1. **The OOV Zero-Vector Fallback:** The embedding service was configured to return a zero vector $\mathbf{0} \in \mathbb{R}^{300}$ for any token missing from the static vocabulary table.
2. **Trending Brand Mismatch:** Several trending viral brand queries ("Lululemon", "Dyson Airwrap", "Stanley Cup 40oz") were not in the legacy vocabulary table extracted 18 months prior.
3. **Cosine Similarity Degeneracy:** Cosine similarity between query vector $\mathbf{q}$ and product vector $\mathbf{p}$ is:
   $$\cos(\mathbf{q}, \mathbf{p}) = \frac{\mathbf{q} \cdot \mathbf{p}}{\|\mathbf{q}\|_2 \|\mathbf{p}\|_2}$$
   When $\mathbf{q} = \mathbf{0}$, $\|\mathbf{q}\|_2 = 0$, causing division by zero. The C++ similarity kernel contained an `epsilon` fallback: $\frac{0}{0 + 1e-7} = 0.0$.
4. Consequently, all 50 million products scored exactly $0.0$ similarity. The KNN database engine fell back to its internal storage traversal order, returning random clearance industrial hardware (bolts, buckets, pipe fittings) for the day's highest-volume luxury apparel queries.

### 2. Architecture Remediation

- **Immediate Mitigation:** Deployed FastText subword embeddings to replace Word2Vec across all query encoders. Subword hashing guaranteed non-zero, semantically coherent vectors even for novel brand spellings.
- **Hybrid Lexical-Dense Search (BM25 + Dense):** Enforced reciprocal rank fusion (RRF) combining dense KNN retrieval with exact lexical BM25 matching. If a dense score collapsed, BM25 preserved brand query relevance.
- **Strict OOV Health Alerting:** Built continuous telemetry monitoring the percentage of query tokens triggering OOV fallbacks. Alert thresholds were set to trigger P1 incident pages if OOV queries exceeded $0.5\%$.

> [!model]
> Think of **dense embeddings** like plotting cities on a 2D map instead of numbering them `1..100,000`: once mapped to coordinates, proximity measures similarity (`cos(king, queen)`) and vector offsets encode analogies (`king - man + woman ≈ queen`).

> [!pitfall]
> **Serving closed-vocabulary Word2Vec or GloVe in production search/NLP without subword fallback or lexical hybrid retrieval.** A single novel brand name, typo, or SKU maps to `<UNK>` (or a zero vector), silently collapsing dense retrieval scores across entire product categories.

---

## Build it step by step

### Try It Live (Browser Python)

Run this pure-Python snippet (standard library only) to extract FastText boundary-padded subword $n$-grams and compute cosine similarity between dense embedding vectors:

```python
import math

def subword_ngrams(word, min_n=3, max_n=6):
    padded = f"<{word}>"
    grams = []
    for n in range(min_n, max_n + 1):
        for i in range(len(padded) - n + 1):
            grams.append(padded[i:i+n])
    return grams

grams = subword_ngrams("walking", 3, 5)
print(f"Subwords for walking (n=3..5, count={len(grams)}): {grams[:6]} ...")

def cosine(u, v):
    dot = sum(a * b for a, b in zip(u, v))
    nu = math.sqrt(sum(a * a for a in u))
    nv = math.sqrt(sum(b * b for b in v))
    return dot / (nu * nv)

v_king = [0.8, 0.6, 0.1]
v_queen = [0.78, 0.58, 0.25]
v_apple = [-0.4, 0.1, 0.9]
print(f"cos(king, queen)={cosine(v_king, v_queen):.4f}, cos(king, apple)={cosine(v_king, v_apple):.4f}")
```

**Expected output:**
```text
Subwords for walking (n=3..5, count=18): ['<wa', 'wal', 'alk', 'lki', 'kin', 'ing'] ...
cos(king, queen)=0.9885, cos(king, apple)=-0.1709
```

Below is a complete, fully vectorised implementation of Word2Vec SGNS written from scratch in PyTorch, featuring:
1. Unigram noise distribution generation with $3/4$ power smoothing.
2. Efficient negative sampling buffer construction.
3. Contrastive log-bilinear forward pass with numerical stability protections.
4. Cosine similarity query engine for semantic analogy evaluation.

```python
"""
Production-Grade Skip-Gram with Negative Sampling (SGNS) from Scratch in PyTorch.
Features smoothed 3/4 unigram noise table, vectorized contrastive loss,
and cosine similarity evaluation harness.
"""

from typing import Dict, List, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F


# =====================================================================
# 1. NOISE DISTRIBUTION GENERATOR (3/4 POWER UNIGRAM TABLE)
# =====================================================================

class UnigramSampler:
    """
    Draws negative samples from a unigram distribution raised to the 0.75 power.
    Pre-computes a discrete alias or cumulative probability table for O(1) sampling.
    """
    def __init__(
        self,
        word_counts: torch.Tensor,
        power: float = 0.75,
    ) -> None:
        # word_counts shape: (V,)
        smoothed_counts = word_counts.float().pow(power)
        self.probs = smoothed_counts / smoothed_counts.sum()

    def sample(self, num_samples: int) -> torch.Tensor:
        """Samples indices according to smoothed multinomial distribution."""
        return torch.multinomial(self.probs, num_samples=num_samples, replacement=True)


# =====================================================================
# 2. VECTORIZED SGNS MODULE
# =====================================================================

class SkipGramNegativeSampling(nn.Module):
    """
    Skip-Gram architecture with Negative Sampling.
    Maintains separate center embeddings (U) and context embeddings (V).
    """
    def __init__(
        self,
        vocab_size: int,
        embed_dim: int,
    ) -> None:
        super().__init__()
        self.vocab_size = vocab_size
        self.embed_dim = embed_dim

        # Center word matrix U and Context word matrix V
        self.u_embeddings = nn.Embedding(vocab_size, embed_dim)
        self.v_embeddings = nn.Embedding(vocab_size, embed_dim)

        self.reset_parameters()

    def reset_parameters(self) -> None:
        # Uniform initialization bounded by 0.5 / embed_dim
        scale = 0.5 / self.embed_dim
        nn.init.uniform_(self.u_embeddings.weight, -scale, scale)
        nn.init.zeros_(self.v_embeddings.weight)

    def forward(
        self,
        center_words: torch.Tensor,    # Shape: (B,)
        pos_contexts: torch.Tensor,    # Shape: (B,)
        neg_contexts: torch.Tensor,    # Shape: (B, K)
    ) -> torch.Tensor:
        """
        Computes negative sampling loss for a batch:
        L = - [ log(sigmoid(v_pos^T u)) + sum_{k=1}^K log(sigmoid(-v_neg^T u)) ]
        """
        # u: (B, D)
        u = self.u_embeddings(center_words)
        
        # v_pos: (B, D)
        v_pos = self.v_embeddings(pos_contexts)
        
        # v_neg: (B, K, D)
        v_neg = self.v_embeddings(neg_contexts)

        # 1. Positive dot products: (B,)
        pos_dot = torch.sum(u * v_pos, dim=1)
        # Numerically stable log-sigmoid: F.logsigmoid(z) = log(1 / (1 + e^-z))
        pos_loss = F.logsigmoid(pos_dot)

        # 2. Negative dot products: (B, K)
        # (B, 1, D) x (B, D, K) -> (B, 1, K) -> (B, K)
        neg_dot = torch.bmm(v_neg, u.unsqueeze(2)).squeeze(2)
        # Log-sigmoid(-z):
        neg_loss = F.logsigmoid(-neg_dot).sum(dim=1)

        # Total contrastive loss (minimized via SGD)
        total_loss = -(pos_loss + neg_loss).mean()
        return total_loss

    def get_word_vector(self, word_idx: int) -> torch.Tensor:
        """Returns average of center and context embeddings for inference."""
        with torch.no_grad():
            u = self.u_embeddings.weight[word_idx]
            v = self.v_embeddings.weight[word_idx]
            return (u + v) / 2.0


# =====================================================================
# 3. SEMANTIC SIMILARITY & ANALOGY SEARCH ENGINE
# =====================================================================

class EmbeddingQueryEngine:
    """
    Evaluates nearest neighbors and semantic vector arithmetic (King - Man + Woman = Queen)
    using normalized cosine similarity.
    """
    def __init__(
        self,
        model: SkipGramNegativeSampling,
        vocab: Dict[str, int],
    ) -> None:
        self.model = model
        self.vocab = vocab
        self.inv_vocab = {idx: word for word, idx in vocab.items()}

        # Precompute normalized representation matrix: (V, D)
        with torch.no_grad():
            weights = (model.u_embeddings.weight + model.v_embeddings.weight) / 2.0
            norms = torch.norm(weights, p=2, dim=1, keepdim=True).clamp(min=1e-8)
            self.normalized_embeddings = weights / norms

    def most_similar(self, query_word: str, top_k: int = 5) -> List[Tuple[str, float]]:
        if query_word not in self.vocab:
            raise KeyError(f"Word '{query_word}' is out of vocabulary.")

        query_idx = self.vocab[query_word]
        query_vec = self.normalized_embeddings[query_idx].unsqueeze(0)  # (1, D)

        # Cosine similarity is simple matrix-vector dot product
        scores = torch.mm(query_vec, self.normalized_embeddings.T).squeeze(0)  # (V,)
        top_scores, top_indices = torch.topk(scores, k=top_k + 1)

        results = []
        for score, idx in zip(top_scores.tolist(), top_indices.tolist()):
            w = self.inv_vocab[idx]
            if w != query_word:  # Exclude the query word itself
                results.append((w, score))
            if len(results) == top_k:
                break
        return results


# =====================================================================
# 4. VERIFICATION SUITE & SMOKE TESTS
# =====================================================================

def verify_sgns() -> None:
    """
    Executes smoke test on synthetic vocabulary:
    1. Asserts loss decreases under gradient descent.
    2. Validates positive vs negative gradient properties.
    """
    print("[TEST 1] Verifying Word2Vec SGNS Gradient Optimization...")
    torch.manual_seed(42)
    vocab_size = 20
    embed_dim = 8
    num_neg = 3
    batch_size = 4

    model = SkipGramNegativeSampling(vocab_size, embed_dim)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.05)

    # Synthetic batch: center word 2 consistently appears with context word 5
    centers = torch.tensor([2, 2, 2, 2], dtype=torch.long)
    positives = torch.tensor([5, 5, 5, 5], dtype=torch.long)
    negatives = torch.tensor([[10, 11, 12], [13, 14, 15], [16, 17, 18], [1, 3, 4]], dtype=torch.long)

    # Train for 50 steps
    initial_loss = model(centers, positives, negatives).item()
    for _ in range(50):
        optimizer.zero_grad()
        loss = model(centers, positives, negatives)
        loss.backward()
        optimizer.step()

    final_loss = model(centers, positives, negatives).item()
    print(f"  Initial Contrastive Loss : {initial_loss:.4f}")
    print(f"  Final Contrastive Loss   : {final_loss:.4f}")
    assert final_loss < initial_loss * 0.5, "SGNS failed to optimize contrastive objective!"
    print("  PASS: Loss dropped by > 50% under contrastive gradient updates.\n")

    print("[TEST 2] Verifying Cosine Similarity Alignment...")
    vocab = {"apple": 0, "banana": 1, "car": 2, "truck": 3}
    toy_model = SkipGramNegativeSampling(vocab_size=4, embed_dim=4)
    
    # Manually configure embeddings: make 0 and 1 close, 2 and 3 close
    with torch.no_grad():
        toy_model.u_embeddings.weight[0] = torch.tensor([1.0, 0.0, 0.0, 0.0])
        toy_model.u_embeddings.weight[1] = torch.tensor([0.9, 0.1, 0.0, 0.0])
        toy_model.u_embeddings.weight[2] = torch.tensor([0.0, 0.0, 1.0, 0.0])
        toy_model.u_embeddings.weight[3] = torch.tensor([0.0, 0.0, 0.9, 0.1])
        toy_model.v_embeddings.weight.copy_(toy_model.u_embeddings.weight)

    engine = EmbeddingQueryEngine(toy_model, vocab)
    results = engine.most_similar("apple", top_k=1)
    print(f"  Nearest neighbor to 'apple': {results[0][0]} (Cosine: {results[0][1]:.4f})")
    assert results[0][0] == "banana", "Semantic nearest neighbor lookup failed!"
    print("  PASS: Cosine similarity correctly identified nearest semantic partner.")


if __name__ == "__main__":
    verify_sgns()
```

---

## Interview practice

### Question 1: What is the exact mathematical justification for raising the unigram frequency distribution to the $0.75$ power in Word2Vec Negative Sampling?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
In natural language corpora, word frequencies exhibit power-law dynamics governed by Zipf's Law ($P(w) \propto 1 / \text{rank}^\alpha$). 

If negative samples were drawn directly from the true empirical distribution $P(w)$:
- Extremely frequent words (e.g., *"the"*, *"is"*, *"in"*) would account for the overwhelming majority of negative samples.
- Rare and moderately frequent words (e.g., *"trowel"*, *"hypotenuse"*) would virtually never be drawn as negatives.
- The objective function requires negative samples to push non-associated word vectors apart: $\sigma(-\mathbf{v}_n^T \mathbf{u}_w)$. If rare words never appear as negative samples, their vectors are never penalized for landing near unrelated concepts, leading to unconstrained vector drift.

**Mathematical Effect of $0.75$:**  
Let $f_1 = 0.9$ (stopword) and $f_2 = 10^{-6}$ (rare word). The raw frequency ratio is:
$$\frac{f_1}{f_2} = 900,000$$
Raising to the $0.75$ power:
$$\frac{f_1^{0.75}}{f_2^{0.75}} = \frac{0.924}{0.0000316} \approx 29,200$$
The relative probability of sampling the rare word as a negative is increased by a factor of $\approx 31\times$. The exponent $0.75$ was found empirically to achieve the ideal Pareto frontier between damping over-frequent stopwords and providing sufficient contrastive signal to properly shape the vector geometry of rare words.

</details>

---

### Question 2: Why do GloVe authors claim that modeling ratios of co-occurrence probabilities is superior to modeling raw co-occurrence counts?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Raw co-occurrence counts $X_{i,j}$ are heavily confounded by the baseline marginal frequencies of words $X_i$ and $X_j$. A high count $X_{i,j}$ could indicate a strong semantic link, or it could simply mean that word $j$ is a ubiquitous stopword like *"the"*.

Consider two words $i = \text{"ice"}$ and $j = \text{"steam"}$ with probe word $k$:
- If $k = \text{"water"}$, $X_{\text{ice}, \text{water}}$ and $X_{\text{steam}, \text{water}}$ are both large. Looking at raw counts does not indicate whether *"water"* differentiates the two concepts.
- If $k = \text{"solid"}$, $X_{\text{ice}, \text{solid}}$ is large while $X_{\text{steam}, \text{solid}}$ is small.

By examining the **ratio of conditional probabilities**:
$$\rho_{i,j,k} = \frac{P(k \mid i)}{P(k \mid j)} = \frac{X_{i,k} / X_i}{X_{j,k} / X_j}$$
The influence of generic non-informative background words cancels out ($\rho \approx 1$ for both *"water"* and *"fashion"*). Only words that are uniquely relevant to concept $i$ yield $\rho \gg 1$, and words uniquely relevant to concept $j$ yield $\rho \ll 1$. Fitting vector differences $\mathbf{w}_i - \mathbf{w}_j$ to the logarithm of this ratio guarantees that distance in vector space corresponds directly to discriminative thermodynamic properties rather than raw text volume.

</details>

---

### Question 3: How does FastText solve the Out-of-Vocabulary (OOV) problem, and what are its memory tradeoffs compared to standard Word2Vec?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
- **Word2Vec Failure on OOV:** Word2Vec stores an atomic lookup table $\mathbf{E} \in \mathbb{R}^{|\mathcal{V}| \times D}$. If token $w \notin \mathcal{V}$, there is no entry in the matrix; the model returns an arbitrary default vector (e.g., zero vector) or throws an error.
- **FastText Solution:** FastText represents every word as the sum of its character $n$-grams:
  $$\mathbf{u}_w = \sum_{g \in \mathcal{G}_w} \mathbf{z}_g$$
  For an unseen word like *"unprecomputable"*, while the full word token is missing, its constituent subword $n$-grams (*"un"*, *"pre"*, *"comp"*, *"able"*) were observed in thousands of other vocabulary words during training. FastText aggregates these existing subword vectors, synthesizing a continuous representation whose position reflects its morphological composition.

**Memory Tradeoffs:**
- FastText uses the **Hashing Trick** to map millions of character $n$-grams to a fixed hash table of size $K$ (e.g., $K = 2 \times 10^6$ buckets).
- **VRAM / Storage Footprint:** A standard Word2Vec model on $500,000$ words with $D=300$ in FP32 requires $\approx 500,000 \times 300 \times 4 \approx 600\text{ MB}$. FastText requires storing both the vocabulary table and the 2,000,000-row hash table: $\approx 2.5 \times 10^6 \times 300 \times 4 \approx 3.0\text{ GB}$.
- FastText trades a $5\times$ increase in RAM footprint and slightly higher forward latency (accumulating 5-10 vectors per token) for complete immunity to OOV collapse.

</details>

---

### Question 4: What is the "Polysemy Dilemma" in static word embeddings (Word2Vec, GloVe, FastText), and why did it motivate contextualized representations (ELMo, BERT)?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Static word embeddings assign **one fixed vector per word token**: $\mathbf{w} \in \mathbb{R}^D$.  
Many words in natural language are **polysemous** (possessing multiple distinct meanings depending on context):
1. *"He deposited money in the **bank**."* (Financial institution)
2. *"They sat on the muddy river **bank**."* (Geographical shoreline)

In Word2Vec or GloVe, the single vector $\mathbf{v}_{\text{bank}}$ is forced to satisfy the objective across all occurrences in the corpus. Mathematically, $\mathbf{v}_{\text{bank}}$ converges to a linear superposition (weighted centroid) of both semantic concepts:
$$\mathbf{v}_{\text{bank}} \approx \alpha \mathbf{v}_{\text{finance}} + \beta \mathbf{v}_{\text{river}}$$
This degrades downstream precision: a search engine querying for river banks will retrieve financial reports because $\mathbf{v}_{\text{bank}}$ has non-zero cosine similarity with *"money"*, *"debt"*, and *"interest"*.

**Contextualized Supersession:**  
Contextualized architectures (ELMo, BERT, Transformers) do not look up static vectors. They process the entire sequence through stacked bidirectional recurrent or self-attention layers:
$$\mathbf{h}_t = \text{Encoder}(\mathbf{x}_1, \dots, \mathbf{x}_t, \dots, \mathbf{x}_T)$$
The vector for *"bank"* at position $t$ is a dynamic function of its surrounding context tokens, producing distinct vectors $\mathbf{h}_t^{(financial)} \neq \mathbf{h}_t^{(geographical)}$.

</details>

---

### Question 5: When implementing an embedding layer in hardware (CUDA / TensorRT), why is `nn.Embedding` implemented as an indirect memory gather rather than a matrix multiplication?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Mathematically, looking up token $i$ in an embedding table $\mathbf{E} \in \mathbb{R}^{V \times D}$ is equivalent to multiplying a 1-hot row vector $\mathbf{e}_i \in \mathbb{R}^{1 \times V}$ by $\mathbf{E}$:
$$\mathbf{y} = \mathbf{e}_i \mathbf{E}$$
However, executing this as a general matrix multiplication (GEMM) would be computationally catastrophic:
1. For batch size $B=128$, sequence length $T=128$, and $V=100,000$, the 1-hot tensor would require $128 \times 128 \times 100,000 \times 4 \text{ bytes} \approx 6.55 \text{ GB}$ of VRAM just to store zeros!
2. The GEMM would perform $B \cdot T \cdot V \cdot D \approx 128 \times 128 \times 100,000 \times 300 \approx 4.9 \times 10^{11}$ FLOPs, with $99.999\%$ of multiplications involving $0.0$.

**The Indirect Gather Implementation:**  
`nn.Embedding(V, D)` stores $\mathbf{E}$ as a contiguous 2D array. Given an integer index tensor $\mathbf{X} \in \mathbb{Z}^{B \times T}$:
The CUDA kernel calculates memory byte offsets directly:
$$\text{offset}(i) = X_{b, t} \times D \times \text{sizeof(float)}$$
CUDA threads execute an asynchronous parallel memory copy (`cudaMemcpyAsync` or direct global memory load `LDG`) to gather the $D$ floating-point values directly into output registers in $\mathcal{O}(B \cdot T \cdot D)$ time and zero FLOPs.

</details>

---

## Check your understanding

1. **Vector Analogy Evaluator:** Write a function that takes three word vectors $(\mathbf{a}, \mathbf{b}, \mathbf{c})$ and finds $\mathbf{d}^* = \text{argmax}_{\mathbf{w} \notin \{a,b,c\}} \cos(\mathbf{w}, \mathbf{b} - \mathbf{a} + \mathbf{c})$. Test on classical syntactic analogies (e.g., *"walk"* $\to$ *"walked"*, *"swim"* $\to$ ?).
2. **Subword N-Gram Extractor:** Implement FastText's subword extraction algorithm in pure Python. Given an input string, pad with boundary tokens `<` and `>`, extract all substrings of length $3 \le n \le 6$, and map them to bucket indices using Python's `hash()` modulo $2,000,000$.
3. **Zipfian Negative Sampler Benchmark:** Benchmark sampling latency between Python's `random.choices` versus PyTorch's vectorized `torch.multinomial` on a vocabulary of $|\mathcal{V}| = 100,000$. Verify that GPU tensor multinomial sampling is $> 100\times$ faster.

---

## Master Cheat Sheet

> [!cheatsheet] Word Embeddings (Word2Vec, GloVe, FastText) — Master Cheat Sheet
> ### 1. Three Core Paradigms
> - **Word2Vec (SGNS):** $\log \sigma(\mathbf{v}_{w_O}^T \mathbf{v}_{w_I}) + \sum_{i=1}^k \mathbb{E}_{w_i \sim P_n}[\log \sigma(-\mathbf{v}_{w_i}^T \mathbf{v}_{w_I})]$, noise $P_n(w) \propto U(w)^{3/4}$.
> - **GloVe:** Minimizes $\sum_{i,j} f(X_{ij})(\mathbf{w}_i^T \tilde{\mathbf{w}}_j + b_i + \tilde{b}_j - \log X_{ij})^2$ over nonzero co-occurrence pairs.
> - **FastText:** $\mathbf{v}_w = \sum_{g \in \mathcal{G}_w} \mathbf{z}_g$ over boundary-padded character $n$-grams ($3 \le n \le 6$).
>
> ### 2. Systems & Geometry
> - **Similarity:** Cosine similarity $\frac{\mathbf{u}^T \mathbf{v}}{\|\mathbf{u}\|_2 \|\mathbf{v}\|_2}$ isolates semantic direction from frequency-driven norm.
> - **Lookup Cost:** `nn.Embedding(V, D)` is an indirect memory gather ($\mathcal{O}(B \cdot T \cdot D)$ bandwidth, 0 GEMM FLOPs).
> - **Polysemy Limit:** Static embeddings assign one vector per word type (e.g., *"bank"*), motivating contextualized encoders.
>
> ### 3. Production Checklist
> - [ ] Subword tokenization (FastText/BPE) or BM25 hybrid fallback enabled to prevent OOV collapse.
> - [ ] OOV / `<UNK>` token rate monitored in production telemetry ($< 0.5\%$).
> - [ ] Negative sampling executed via vectorized `torch.multinomial` on GPU, not Python loops.

---

### Quick-Fire Interview Checks

> [!interview]
> Why does Word2Vec use Negative Sampling (SGNS) instead of the exact Softmax over the vocabulary?

<details><summary>What a strong answer covers</summary>

- Full Softmax requires summing $\exp(\mathbf{v}_{w'}^T \mathbf{v}_{w_I})$ over all $|\mathcal{V}|$ words ($10^5$–$10^6$) for every single context pair.
- SGNS replaces the $|\mathcal{V}|$-class problem with $1 + k$ binary logistic regressions ($k \approx 5\text{–}20$), cutting complexity from $\mathcal{O}(|\mathcal{V}|)$ to $\mathcal{O}(k)$ per update.

</details>

> [!interview]
> Why does Word2Vec raise unigram frequencies to the $3/4$ power in its negative sampling distribution?

<details><summary>What a strong answer covers</summary>

- Raw unigram $U(w)$ samples stop words (*"the"*, *"a"*) overwhelmingly often and starves rare words; uniform $U(w)^0$ samples rare noise too often.
- $U(w)^{0.75}$ boosts rare-word sampling probability while keeping common words frequent enough for stable contrastive updates.

</details>

> [!interview]
> How does FastText handle Out-of-Vocabulary (OOV) words, and why do static embeddings still fail on polysemy?

<details><summary>What a strong answer covers</summary>

- FastText decomposes words into boundary-padded character $n$-grams ($3 \le n \le 6$) hashed into buckets, so unseen spellings or typos still sum valid subword vectors.
- However, all static embeddings (Word2Vec, GloVe, FastText) map each word type to a single fixed vector, conflating distinct senses like *"river bank"* and *"bank account"*.

</details>

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Word Embeddings Quiz](/practice/quiz/nn03-04-word-embeddings-word2vec-glove/).

<details>
<summary><strong>1. What is the cosine similarity between any two distinct one-hot vectors?</strong></summary>

$0.0$, because every one-hot vector is mutually orthogonal to every other one-hot vector.
</details>

<details>
<summary><strong>2. What computational bottleneck does Negative Sampling (SGNS) solve in Word2Vec?</strong></summary>

Evaluating the normalization denominator $\sum_{w' \in \mathcal{V}} \exp(\mathbf{v}_{w'}^T \mathbf{v}_{w_I})$ over the entire vocabulary $|\mathcal{V}|$ at every training step.
</details>

<details>
<summary><strong>3. How does GloVe differ from Word2Vec in how it uses corpus statistics?</strong></summary>

Word2Vec streams local sliding windows via SGD, whereas GloVe aggregates a global word-word co-occurrence matrix $X_{ij}$ and fits weighted log-bilinear regression directly on nonzero entries.
</details>

<details>
<summary><strong>4. Why does FastText wrap words in boundary markers `<` and `>` before extracting $n$-grams?</strong></summary>

To distinguish prefixes and suffixes from identical substrings inside longer words (e.g., `<her` vs `her>` vs `there`).
</details>

<details>
<summary><strong>5. Why is `nn.Embedding` much faster than multiplying a one-hot matrix by $\mathbf{E}$?</strong></summary>

`nn.Embedding` performs direct pointer-offset memory gathers in $\mathcal{O}(B \cdot T \cdot D)$ bandwidth with zero wasted multiplications by zero.
</details>

<details>
<summary><strong>6. What is the fundamental limitation shared by Word2Vec, GloVe, and FastText?</strong></summary>

They are static (context-independent) lookup tables: a polysemous word like *"bank"* receives the exact same vector regardless of surrounding context.
</details>

---

## References

- [Hochreiter & Schmidhuber (1997), *Long Short-Term Memory*](https://www.bioinf.jku.at/publications/older/2604.pdf)
- [Bahdanau et al. (2015), *Neural Machine Translation by Jointly Learning to Align and Translate*](https://arxiv.org/abs/1409.0473)
- [Vaswani et al. (2017), *Attention Is All You Need*](https://arxiv.org/abs/1706.03762)

## Summary

- Dense embeddings replace orthogonal one-hot vectors with continuous $\mathbb{R}^d$ spaces where semantic similarity corresponds to vector geometry.
- Word2Vec's SGNS scales training to huge vocabularies via $k$ contrastive negatives drawn from $U(w)^{3/4}$, while GloVe directly factorizes global log co-occurrence counts.
- FastText sums hashed character $n$-grams ($3 \le n \le 6$) to handle rare morphology and OOV typos gracefully.
- `nn.Embedding` is a zero-FLOP indirect memory gather, and static embeddings' inability to disambiguate polysemy motivates contextualized sequence encoders.
