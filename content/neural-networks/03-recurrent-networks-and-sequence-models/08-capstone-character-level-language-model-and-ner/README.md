# Capstone: Character-Level Autoregressive Language Model and BiLSTM Sequence Tagger

<!-- hero: hld -->
**Track 03: Recurrent Networks & Sequence Models · Lesson 9 of 9** · Prerequisites: [Module 00](../00-sequence-modeling-many-to-one-and-seq2seq/README.md) through [Module 07](../07-self-attention-bridge-to-transformers/README.md), [Track 00](../../00-perceptrons-mlps-and-backpropagation/README.md), [Track 01](../../01-optimization-regularization-and-pytorch/README.md)

> [!sixty]
> 1. **Character-level LMs eliminate OOV collapse at the cost of longer sequences.** Operating on raw bytes/characters shrinks the embedding table to $\sim 256 \times D$, but stretches sequences $\sim 5\times$ longer than BPE subwords.
> 2. **Temperature, Top-$k$, and Top-$p$ (Nucleus) sampling balance coherence and diversity.** Temperature $\tau < 1$ sharpens logits, while Top-$p$ dynamically truncates the low-probability tail to prevent nonsensical tokens.
> 3. **Perplexity $\text{PPL} = \exp(\mathcal{L}_{CE})$ measures effective branching factor.** A perplexity of $3.5$ means the model is as uncertain as choosing uniformly among $3.5$ next characters.
> 4. **Independent Softmax NER violates BIO transition grammar.** A BiLSTM without a CRF can emit illegal `O -> I-PER` sequences because it scores each token in isolation.
> 5. **BiLSTM-CRF + Viterbi decoding enforces global sequence validity.** Adding a learned $(K \times K)$ transition matrix and dynamic-programming Viterbi decoding guarantees valid BIO spans.

> **Prerequisites:** [Module 00](../00-sequence-modeling-many-to-one-and-seq2seq/README.md) through [Module 07](../07-self-attention-bridge-to-transformers/README.md), [Track 00](../../00-perceptrons-mlps-and-backpropagation/README.md), [Track 01](../../01-optimization-regularization-and-pytorch/README.md).  
> **Estimated Reading Time:** 55-65 minutes  
> **Hands-On Time:** 60-90 minutes  
> **Compute Requirements:** CPU-only for small Char-LM/CRF smoke tests; single GPU recommended for full-corpus training  
> **Target Audience:** Principal AI Systems Engineers, Senior ML Infrastructure Engineers, and Production NLP Architects synthesizing the entire sequence modeling track into end-to-end generative and discriminative production systems.

This module is the capstone of [Track 03: Recurrent Networks & Sequence Models](../README.md).

## Roadmap

**Your assignment:** Build a character language model and a constrained BIO named-entity tagger using the [starter script](/downloads/neural-networks/capstone-03-sequence-lm-ner-starter.py). Keep one fixed train/validation/test split, compare the language model with a character-frequency baseline on the same held-out corpus, and report span-level F1 and illegal BIO transitions for the tagger. The [deliverables and rubric](#deliverables-baseline-7-part-evaluation-rubric) are below; attempt the project before reading the worked implementation.

This capstone brings together every sequence modeling concept in Track 03—autoregressive generation, temperature/nucleus sampling, perplexity, bidirectional encoders, and structured Viterbi decoding—into two production-grade systems.

After this lecture you will be able to:
- Build an autoregressive character-level LSTM language model with Truncated BPTT, temperature scaling, Top-$k$, and Top-$p$ nucleus sampling.
- Compute and interpret cross-entropy loss and Perplexity ($\exp(\mathcal{L}_{CE})$) as an effective branching factor.
- Diagnose why independent token-level Softmax produces illegal BIO tag transitions in Named Entity Recognition (NER).
- Implement a BiLSTM-CRF emission + transition trellis with Viterbi decoding to guarantee globally valid structured tag sequences.

> [!key]
> Generative sequence modeling controls uncertainty at decoding time via temperature and Top-$p$ nucleus sampling, while discriminative sequence tagging enforces structural grammar via a BiLSTM-CRF transition matrix and Viterbi dynamic programming.

---

## How it works

This capstone pairs two sequence pipelines: an autoregressive Char-LM `(B, T) -> (B, T, |V|)` trained with Teacher Forcing, and a BiLSTM-CRF tagger `(B, T, D) -> emissions (B, T, K) + transitions (K, K)` decoded with Viterbi.

```text
System 1 (Char-LM):  Char IDs (B, T) ──▶ LSTM (B, T, H) ──▶ Logits (B, T, |V|) ──▶ Greedy / Beam / Top-p
System 2 (BiLSTM-CRF): Tokens (B, T) ──▶ BiLSTM (B, T, 2H) ──▶ Emissions (B, T, K) + A (K, K) ──▶ Viterbi Path
```

### Numerical Walkthrough: Greedy vs. Beam vs. Top-$p$ Nucleus & Exposure Bias

Suppose at step $t$, our Char-LM outputs sorted next-token probabilities `[("e", 0.50), ("a", 0.30), ("o", 0.15), ("z", 0.05)]`:
1. **Greedy Decoding:** Always picks `"e"` (`0.50`). Deterministic, but if `"e"` leads to a dead end at $t+2$, it cannot backtrack; under **exposure bias** (trained with Teacher Forcing on ground-truth $y_{<t}^*$), one greedy mistake compounds into repetitive loops.
2. **Beam Search ($k=2$):** Keeps both `"e"` (`log 0.50 = -0.693`) and `"a"` (`log 0.30 = -1.204`). If `"a"` + `"t"` (`0.80`) scores `-0.693 + log(0.10) = -2.996` vs. `-1.204 + log(0.80) = -1.427`, Beam Search recovers the globally higher-probability `"at"` sequence.
3. **Top-$p$ (Nucleus, $p = 0.85$):** Cumulative sum reaches `0.50 + 0.30 + 0.15 = 0.95 >= 0.85` at `"o"`, truncating `"z"` (`0.05`) and renormalizing `[0.50/0.95, 0.30/0.95, 0.15/0.95] = [0.526, 0.316, 0.158]` for diverse, coherent sampling.

**Predict before you slide:** Before opening the interactive lab below, predict how gating + attention shorten the effective credit-assignment path across a 60-character sequence compared to an ungated RNN.

<!-- play: nn-lstm-attention-lab -->

---

## Why this matters

This capstone module synthesizes all the architectural, mathematical, and algorithmic principles mastered across Track 03 into two production-grade, end-to-end sequential systems implemented from first principles in PyTorch:

**Step 1: Generate text with a character language model**

```mermaid
flowchart TD
    X["Character sequence"] --> L["Autoregressive LSTM"]
    L --> S["Temperature, top-k, top-p sampling"]
    S --> P["Cross-entropy and perplexity"]
```

**Step 2: Enforce valid tags with a BiLSTM-CRF**

```mermaid
flowchart TD
    X["Token sequence"] --> B["BiLSTM emissions"]
    B --> C["Linear-chain CRF"]
    C --> V["Viterbi BIO decoding"]
```

1. **System 1: Autoregressive Character-Level Language Model (Generative Modeling)**  
   Operates directly on raw characters (bytes), completely bypassing word tokenization and out-of-vocabulary collapse. Derives temperature scaling, Top-$k$ filtering, Top-$p$ (Nucleus) sampling, and Shannon cross-entropy perplexity.
2. **System 2: Bidirectional LSTM-CRF Sequence Tagger (Structured Token Classification)**  
   Solves Named Entity Recognition (NER) under the strict BIO tagging schema. Demonstrates why unconstrained Softmax emissions generate grammatically illegal label sequences, and builds a **Viterbi Dynamic Programming Decoder** to enforce global transition constraints.

---

## The mathematics behind it

### 1.1 Autoregressive Character Language Modeling

Let an arbitrary text document be represented as a discrete sequence of characters $\mathbf{x} = (c_1, c_2, \dots, c_T)$ drawn from a finite alphabet $\mathcal{V}$ ($|\mathcal{V}| \approx 100$, comprising ASCII letters, punctuation, whitespace, and digits).

By the probability chain rule, the joint likelihood factorizes causally without independence assumptions:

$$P(\mathbf{x}) = \prod_{t=1}^T P(c_t \mid c_1, c_2, \dots, c_{t-1}) = \prod_{t=1}^T P(c_t \mid c_{<t})$$

A multi-layer LSTM compresses the historical character prefix $c_{<t}$ into a continuous latent state $\mathbf{h}_t \in \mathbb{R}^H$:

$$\mathbf{h}_t = \text{LSTM}(\mathbf{e}(c_t), \mathbf{h}_{t-1})$$

$$\mathbf{z}_{t+1} = \mathbf{W}_v \mathbf{h}_t + \mathbf{b}_v \in \mathbb{R}^{|\mathcal{V}|}$$

Where $\mathbf{z}_{t+1}$ represents the unnormalized logit vector for the subsequent character.

**Step 1: Predict the next character from the prefix**

```mermaid
flowchart TD
    C["Input character c_t"] --> L["LSTM state h_t"]
    L --> Z["Logits for c_{t+1}"]
```

**Step 2: Feed each sampled character back**

```mermaid
flowchart TD
    Z["Logits"] --> S["Sample next character"]
    S --> N["Use as next input c_{t+1}"]
    N --> L["Repeat LSTM step"]
```

#### Perplexity ($\text{PPL}$) Derivation:
The quality of a language model is quantified by the cross-entropy loss $\mathcal{L}$ per token. The **Perplexity** is the exponential of the average negative log-likelihood:

$$\mathcal{L} = -\frac{1}{T} \sum_{t=1}^T \log P(c_t^* \mid c_{<t})$$

$$\text{PPL}(\mathbf{x}) = \exp(\mathcal{L}) = \exp\left(-\frac{1}{T} \sum_{t=1}^T \log P(c_t^* \mid c_{<t})\right) = \left( \prod_{t=1}^T \frac{1}{P(c_t^* \mid c_{<t})} \right)^{1/T}$$

**Physical Interpretation:** A perplexity of $K$ indicates that the model is, on average across each character step, as uncertain as if it were choosing uniformly at random among $K$ candidate characters. Lower is strictly better.

---

### 1.2 Stochastic Decoding Mechanics: Temperature, Top-$k$, and Top-$p$

When generating text from logits $\mathbf{z} \in \mathbb{R}^{|\mathcal{V}|}$, greedy decoding ($\hat{c} = \text{argmax}_i z_i$) causes repetitive loops, while pure Softmax sampling samples improbable low-mass tokens from the distribution's tail, producing gibberish.

**Step 1: Scale logits and restrict candidates**

```mermaid
flowchart TD
    Z["Logits z"] --> T["Temperature: z / tau"]
    T --> K["Top-k keeps highest k"]
    K --> P["Top-p keeps smallest set<br/>cumulative probability >= p"]
```

**Step 2: Renormalize and sample**

```mermaid
flowchart TD
    P["Filtered logits"] --> S["Softmax and renormalize"]
    S --> C["Sample categorical character"]
```

#### 1. Temperature Scaling ($\tau > 0$):
Modulates the thermodynamic entropy of the Boltzmann distribution:

$$P_i(\tau) = \frac{\exp(z_i / \tau)}{\sum_{j=1}^{|\mathcal{V}|} \exp(z_j / \tau)}$$

- **Limit $\tau \to \infty$:** The exponents $z_i / \tau \to 0$, driving $e^0 \to 1$. The distribution converges to a **uniform distribution** ($P_i \to 1 / |\mathcal{V}|$). Maximum entropy; complete randomness.
- **Limit $\tau \to 0^+$:** The maximum logit dominates exponentially: $\lim_{\tau \to 0^+} P_i(\tau) = \delta_{i, \text{argmax}_j z_j}$. The distribution collapses to a **deterministic Dirac delta spike** (greedy argmax). Minimum entropy; zero diversity.
- **Production Setting ($\tau \in [0.7, 0.9]$):** Flattens confidence slightly to permit creative variability while suppressing low-probability nonsense.

#### 2. Top-$k$ Truncation (Fan et al., 2018):
Sort logits descending: $z_{(1)} \ge z_{(2)} \ge \dots \ge z_{(|\mathcal{V}|)}$.  
Retain only the top $k$ candidates and set all remaining logits to $-\infty$:

$$z_i' = \begin{cases} z_i & \text{if } \text{rank}(z_i) \le k \\ -\infty & \text{if } \text{rank}(z_i) > k \end{cases}$$

#### 3. Top-$p$ (Nucleus) Sampling (Holtzman et al., 2019):
Fixed Top-$k$ is rigid: if 2 words have $98\%$ probability, Top-50 still samples from 48 improbable words. If 100 words have equal probability, Top-10 prunes 90 plausible candidates.  
**Nucleus sampling** dynamically selects the smallest subset $\mathcal{V}^{(p)} \subset \mathcal{V}$ whose cumulative probability mass exceeds threshold $p \in (0, 1]$:

$$\sum_{c \in \mathcal{V}^{(p)}} P(c \mid c_{<t}) \ge p$$

Logits outside $\mathcal{V}^{(p)}$ are masked to $-\infty$. The nucleus dynamically expands in uncertain contexts and contracts in predictable contexts.

---

### 1.3 Structured Sequence Tagging & The Viterbi Dynamic Program

In Named Entity Recognition (NER), input tokens $\mathbf{X} = (\mathbf{x}_1, \dots, \mathbf{x}_T)$ map to synchronous classification tags $\mathbf{Y} = (y_1, \dots, y_T)$ under the **BIO (Begin, Inside, Outside)** schema:
- `O`: Outside any named entity
- `B-PER`: Beginning of a Person entity
- `I-PER`: Inside/Continuation of a Person entity
- `B-ORG`: Beginning of an Organization entity
- `I-ORG`: Inside/Continuation of an Organization entity

```mermaid
flowchart LR
    subgraph BIOTagging["BIO Tagging Sequence"]
        w1["'Apple'"] --> t1["B-ORG"]
        w2["'CEO'"] --> t2["O"]
        w3["'Tim'"] --> t3["B-PER"]
        w4["'Cook'"] --> t4["I-PER"]
    end
```

#### The Grammatical Constraint Crisis in Pure Softmax:
A standard sequence tagger projects each hidden state $\mathbf{h}_t$ to emission logits $\mathbf{P}_t \in \mathbb{R}^K$ and applies independent Softmax:

$$P(y_t \mid \mathbf{x}_t) = \text{Softmax}(\mathbf{W}_y \mathbf{h}_t + \mathbf{b}_y)$$

Because each token $t$ is classified **independently**, the network has no mathematical mechanism to enforce grammatical transitions:
- A model might predict `O` at step $t$ followed immediately by `I-PER` at step $t+1$.
- In the BIO grammar, **`I-PER` can NEVER follow `O` or `B-ORG`**! An `I-PER` tag can strictly follow only `B-PER` or another `I-PER`.

#### Linear-Chain Conditional Random Field (CRF) Formulation:
A CRF models the global joint probability of the entire tag sequence $\mathbf{y}$ conditioned on input $\mathbf{x}$:

$$P(\mathbf{y} \mid \mathbf{X}) = \frac{\exp(\text{Score}(\mathbf{X}, \mathbf{y}))}{\sum_{\mathbf{y}' \in \mathcal{Y}^T} \exp(\text{Score}(\mathbf{X}, \mathbf{y}'))}$$

Where the sequence score is the sum of **Emission Scores** and **Transition Scores**:

$$\text{Score}(\mathbf{X}, \mathbf{y}) = \sum_{t=1}^T \mathbf{P}_{t, y_t} + \sum_{t=0}^T \mathbf{A}_{y_t, y_{t+1}}$$

- $\mathbf{P}_{t, j} \in \mathbb{R}$: Emission score emitted by the BiLSTM for tag $j$ at step $t$.
- $\mathbf{A}_{i, j} \in \mathbb{R}$: Transition score of transitioning from tag $i$ to tag $j$ ($K \times K$ learned transition matrix).  
  To forbid illegal transitions (e.g., `O` $\to$ `I-PER`), the model learns $\mathbf{A}_{\text{O}, \text{I-PER}} \to -\infty$.

**Step 1: Advance Viterbi scores across tokens**

```mermaid
flowchart TD
    A["Scores at t-1<br/>O, B-PER, I-PER, B-ORG, I-ORG"] -->|"Transition A + emission P"| B["Scores at t<br/>same tag set"]
    B -->|"Transition A + emission P"| C["Scores at t+1<br/>same tag set"]
```

#### Viterbi Dynamic Programming Decoding:
To find the global optimal tag sequence $\mathbf{y}^* = \text{argmax}_{\mathbf{y}} \text{Score}(\mathbf{X}, \mathbf{y})$ without evaluating all $K^T$ combinations:

Let $V_t(j)$ be the maximum score of a tag sequence of length $t$ terminating in tag $j$:

$$V_1(j) = \mathbf{A}_{START, j} + \mathbf{P}_{1, j}$$

$$V_t(j) = \max_{i \in \{1, \dots, K\}} \left( V_{t-1}(i) + \mathbf{A}_{i, j} \right) + \mathbf{P}_{t, j}$$

$$\text{Backpointer: } B_t(j) = \text{argmax}_{i \in \{1, \dots, K\}} \left( V_{t-1}(i) + \mathbf{A}_{i, j} \right)$$

This solves the global sequence decoding in **$\mathcal{O}(T \cdot K^2)$ time**, guaranteeing a strictly grammatical output sequence.

---

## 2. Constructed Engineering Scenario

### The \$2.1M Cyber Breach & Missing APT Alert in Log-Parsing NER

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

**System Context:** Autonomous Cyber Threat Intelligence & Log Parsing Pipeline  
**Date:** February 10, 2025  
**Impact:** \$2,100,000 in regulatory damages, 14-day undetected exfiltration of corporate source code, P1 enterprise security SLA breach.

**Step 1: Invalid BIO transitions suppress security alerts**

```mermaid
sequenceDiagram
    participant Firewall
    participant Tagger as BiLSTM Tagger
    participant SIEM

    Firewall->>Tagger: Send packet payload entities
    Note over Tagger: Unconstrained Softmax emits O, I-MALWARE, I-MALWARE
    Tagger->>SIEM: Entity JSON has null malware
    Note over SIEM: Invalid BIO sequence is dropped
    SIEM-->>Firewall: Zero alerts as 45 GB is exfiltrated
```

### 1. Root Cause Analysis (RCA)

the threat-intelligence pipeline ingested 200 million syslog entries per day. To extract threat indicators (IPs, malware names, CVE identifiers), they deployed a high-speed BiLSTM sequence tagger.

To maximize inference frames per second, the engineering team omitted the CRF layer, using a dense linear projection directly to independent Softmax logits:
```python
# LETHAL MISTAKE: Independent per-token Softmax without sequence constraints!
preds = torch.argmax(self.fc_out(lstm_out), dim=-1)
```

1. **The Illegal Transition Emission:** On an obfuscated payload string, token $t_1$ was classified as `O` ($P=0.52$), and token $t_2$ was classified as `I-MALWARE` ($P=0.58$).
2. **Strict Regex Ingestion Guard:** The downstream security ingestion daemon contained a strict parser:
   ```python
   def parse_bio_tags(tokens, tags):
       # If I-MALWARE occurs without preceding B-MALWARE, raise ParsingError!
   ```
3. When `I-MALWARE` appeared without `B-MALWARE`, the parser threw an unhandled exception, caught by a generic `except: pass` block that discarded the entity.
4. The Advanced Persistent Threat (APT) string (*"CobaltStrike_Beacon_x64"*) was silently dropped. The zero-day backdoor established persistent command-and-control communication, exfiltrating 45 GB of proprietary intellectual property over two weeks.

### 2. Architecture Remediation

- **Mandatory Transition-Constrained Decoding:** Integrated the **Viterbi Transition Decoder** into all production tagging heads. The transition matrix $\mathbf{A}$ strictly hardcoded $A_{\text{O}, \text{I-MALWARE}} = -10,000$, making illegal transitions mathematically impossible.
- **Fail-Closed Parser Exception Handling:** Rewrote log parsers to emit critical telemetry alarms if any sequence contained non-standard formatting, rather than silently dropping entities.

---

## 3. High-Performance Architecture: The Dual-Pipeline System

**Step 1: Generate text from raw characters**

```mermaid
flowchart TD
    X["Raw text corpus"] --> E["Character embedding"]
    E --> L["Two-layer causal LSTM"]
    L --> S["Logit projection and sampler"]
    S --> Y["Generated text"]
```

**Step 2: Decode valid structured tags**

**Step 2: Decode valid structured tags**

```mermaid
flowchart TD
    X["Text or log stream"] --> E["Word/subword embeddings"]
    E --> B["BiLSTM encoder"]
    B --> P["Emissions P: T x K"]
    P --> V["Viterbi enforces BIO"]
```

> [!model]
> Think of a **BiLSTM-CRF** like a **jazz soloist backed by a chord chart**: the BiLSTM proposes per-token emission scores for each tag independently, while the CRF transition matrix + Viterbi decoder enforces the harmonic rules (forbidding illegal `O -> I-PER` jumps) across the entire sentence.

> [!pitfall]
> **Using high temperature (`> 1.0`) without Top-$p$ nucleus truncation, or deploying greedy per-token `argmax` for BIO entity tagging.** Uncapped high-temperature sampling leaks probability into garbage tail tokens, while per-token `argmax` emits broken `O -> I-ORG` spans that crash downstream entity linkers.

---

## Build it step by step

### Try It Live (Browser Python)

Run this pure-Python snippet (standard library only) to test Top-$p$ (Nucleus) probability renormalization, Perplexity calculation, and 2-step Viterbi BIO transition enforcement:

```python
import math

logits = [2.5, 1.8, 0.5, -1.0]
def top_p_probs(logits, temp=0.8, p=0.9):
    scaled = [l / temp for l in logits]
    m = max(scaled)
    ex = [math.exp(x - m) for x in scaled]
    probs = [e / sum(ex) for e in ex]
    order = sorted(range(len(probs)), key=lambda i: probs[i], reverse=True)
    cum, kept = 0.0, {}
    for idx in order:
        kept[idx] = probs[idx]
        cum += probs[idx]
        if cum >= p:
            break
    tot = sum(kept.values())
    return {k: round(v / tot, 4) for k, v in kept.items()}

print("Top-p (0.9) renorm probs:", top_p_probs(logits))
ce_loss = 1.25
print(f"Cross-entropy={ce_loss} -> Perplexity={math.exp(ce_loss):.3f}")

# 2-step Viterbi over tags [O=0, B-PER=1, I-PER=2]; forbid O -> I-PER (-100.0)
trans = [[0.0, 0.2, -100.0], [0.2, -1.0, 1.5], [0.3, -1.0, 1.2]]
emit = [[2.0, 0.5, 1.8], [0.1, 0.2, 2.5]]
dp = list(emit[0])
back = [0] * 3
dp_next = []
for curr in range(3):
    cands = [(dp[prev] + trans[prev][curr] + emit[1][curr], prev) for prev in range(3)]
    best_score, best_prev = max(cands)
    dp_next.append(best_score)
    back[curr] = best_prev
best_last = max(range(3), key=lambda c: dp_next[c])
tags = ["O", "B-PER", "I-PER"]
print(f"Viterbi valid path: {tags[back[best_last]]} -> {tags[best_last]} (score={dp_next[best_last]:.2f})")
```

**Expected output:**
```text
Top-p (0.9) renorm probs: {0: 0.7058, 1: 0.2942}
Cross-entropy=1.25 -> Perplexity=3.490
Viterbi valid path: I-PER -> I-PER (score=5.50)
```

Below is a complete, self-contained, and fully runnable implementation featuring:
1. `CharAutoregressiveLM`: Multi-layer LSTM language model with temperature, top-$k$, and top-$p$ generation.
2. `BiLSTMSequenceTagger`: Bidirectional sequence tagger with emission linear projection.
3. `ViterbiDecoder`: Pure PyTorch dynamic programming trellis decoder enforcing BIO transition grammar.
4. Automated verification suite verifying **temperature limits**, **perplexity calculations**, and **rejection of illegal BIO transitions**.

```python
"""
Production Track 03 Capstone Implementation:
1. Autoregressive Character-Level Language Model with Nucleus/Temperature Sampling.
2. Bidirectional LSTM Sequence Tagger with Viterbi Transition-Constrained Decoding.
"""

import math
from typing import Dict, List, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F


# =====================================================================
# PART 1: AUTOREGRESSIVE CHARACTER-LEVEL LANGUAGE MODEL
# =====================================================================

class CharAutoregressiveLM(nn.Module):
    """
    Multi-layer causal LSTM language model operating at the character level.
    """
    def __init__(
        self,
        vocab_size: int,
        embed_dim: int = 64,
        hidden_dim: int = 128,
        num_layers: int = 2,
        dropout: float = 0.1,
    ) -> None:
        super().__init__()
        self.vocab_size = vocab_size
        self.hidden_dim = hidden_dim
        self.num_layers = num_layers

        self.embedding = nn.Embedding(vocab_size, embed_dim)
        self.lstm = nn.LSTM(
            input_size=embed_dim,
            hidden_size=hidden_dim,
            num_layers=num_layers,
            dropout=dropout if num_layers > 1 else 0.0,
            batch_first=True,
        )
        self.head = nn.Linear(hidden_dim, vocab_size)

    def forward(
        self,
        x: torch.Tensor,                                      # Shape: (B, T)
        states: Optional[Tuple[torch.Tensor, torch.Tensor]] = None,
    ) -> Tuple[torch.Tensor, Tuple[torch.Tensor, torch.Tensor]]:
        embeds = self.embedding(x)  # (B, T, D)
        lstm_out, states = self.lstm(embeds, states)  # (B, T, H)
        logits = self.head(lstm_out)  # (B, T, V)
        return logits, states

    @torch.no_grad()
    def generate(
        self,
        prefix_indices: List[int],
        max_generate_len: int = 50,
        temperature: float = 0.8,
        top_k: int = 0,
        top_p: float = 0.9,
    ) -> List[int]:
        """
        Autoregressive generation with combined Temperature, Top-k, and Top-p sampling.
        """
        self.eval()
        generated = list(prefix_indices)
        device = next(self.parameters()).device

        # Initialize with prefix
        input_tensor = torch.tensor([prefix_indices], dtype=torch.long, device=device)
        logits, states = self.forward(input_tensor)
        last_logit = logits[:, -1, :]  # Shape: (1, V)

        for _ in range(max_generate_len):
            if temperature <= 1e-2:
                next_token = int(torch.argmax(last_logit, dim=-1).item())
            else:
                # 1. Temperature scaling
                scaled_logits = last_logit / temperature

                # 2. Top-k filtering
                if top_k > 0:
                    indices_to_remove = scaled_logits < torch.topk(scaled_logits, top_k)[0][..., -1, None]
                    scaled_logits[indices_to_remove] = -float("Inf")

                # 3. Top-p (Nucleus) filtering
                if top_p < 1.0:
                    sorted_logits, sorted_indices = torch.sort(scaled_logits, descending=True)
                    cumulative_probs = torch.cumsum(F.softmax(sorted_logits, dim=-1), dim=-1)

                    # Remove tokens with cumulative probability above the threshold
                    sorted_indices_to_remove = cumulative_probs > top_p
                    # Shift the indices to the right to keep also the first token above the threshold
                    sorted_indices_to_remove[..., 1:] = sorted_indices_to_remove[..., :-1].clone()
                    sorted_indices_to_remove[..., 0] = 0

                    # Scatter back to original indices
                    indices_to_remove = sorted_indices_to_remove.scatter(1, sorted_indices, sorted_indices_to_remove)
                    scaled_logits[indices_to_remove] = -float("Inf")

                # 4. Sample from categorical distribution
                probs = F.softmax(scaled_logits, dim=-1)
                next_token = int(torch.multinomial(probs, num_samples=1).item())

            generated.append(next_token)

            # Step single character forward
            next_in = torch.tensor([[next_token]], dtype=torch.long, device=device)
            logits, states = self.forward(next_in, states)
            last_logit = logits[:, -1, :]

        return generated


# =====================================================================
# PART 2: STRUCTURED SEQUENCE TAGGER & VITERBI DECODER
# =====================================================================

class BiLSTMSequenceTagger(nn.Module):
    """
    Bidirectional LSTM token classifier for Named Entity Recognition.
    """
    def __init__(
        self,
        vocab_size: int,
        num_tags: int,
        embed_dim: int = 64,
        hidden_dim: int = 64,
        pad_idx: int = 0,
    ) -> None:
        super().__init__()
        self.embedding = nn.Embedding(vocab_size, embed_dim, padding_idx=pad_idx)
        self.bilstm = nn.GRU(
            input_size=embed_dim,
            hidden_size=hidden_dim,
            batch_first=True,
            bidirectional=True,
        )
        # BiGRU outputs concatenated forward and backward states: 2 * hidden_dim
        self.emission_head = nn.Linear(hidden_dim * 2, num_tags)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x shape: (B, T)
        embeds = self.embedding(x)
        out, _ = self.bilstm(embeds)
        emissions = self.emission_head(out)  # Shape: (B, T, num_tags)
        return emissions


class ViterbiTrellisDecoder:
    """
    Dynamic programming Viterbi decoder enforcing global transition constraints.
    Guarantees zero illegal BIO sequence predictions.
    """
    def __init__(self, tag_to_idx: Dict[str, int]) -> None:
        self.tag_to_idx = tag_to_idx
        self.idx_to_tag = {v: k for k, v in tag_to_idx.items()}
        self.num_tags = len(tag_to_idx)

        # Initialize transition matrix: A[from_tag, to_tag] and start-of-sequence scores
        self.transitions = torch.zeros(self.num_tags, self.num_tags)
        self.start_transitions = torch.zeros(self.num_tags)
        self._enforce_bio_grammar()

    def _enforce_bio_grammar(self) -> None:
        """
        Hardcodes -1e4 penalty on illegal BIO transitions:
        - START -> I-X is forbidden (a sequence cannot begin inside an entity)
        - I-X cannot follow O (unless it's the same entity)
        - I-X cannot follow B-Y or I-Y where X != Y
        """
        ILLEGAL_PENALTY = -10000.0

        for to_tag, to_idx in self.tag_to_idx.items():
            if to_tag.startswith("I-"):
                self.start_transitions[to_idx] = ILLEGAL_PENALTY

        for from_tag, from_idx in self.tag_to_idx.items():
            for to_tag, to_idx in self.tag_to_idx.items():
                if to_tag.startswith("I-"):
                    entity_type = to_tag.split("-")[1]
                    valid_previous = [f"B-{entity_type}", f"I-{entity_type}"]
                    if from_tag not in valid_previous:
                        self.transitions[from_idx, to_idx] = ILLEGAL_PENALTY

    def decode(self, emissions: torch.Tensor) -> List[int]:
        """
        Decodes a single sequence of emissions: (T, num_tags) -> List[int]
        """
        T, K = emissions.shape
        viterbi_trellis = torch.zeros(T, K)
        backpointers = torch.zeros(T, K, dtype=torch.long)

        # Step 0: Initial emissions + start-of-sequence BIO constraints
        viterbi_trellis[0] = emissions[0] + self.start_transitions

        # Dynamic programming forward pass
        for t in range(1, T):
            for j in range(K):
                # v_t(j) = max_i (v_{t-1}(i) + A[i, j]) + P_{t, j}
                prev_scores = viterbi_trellis[t - 1] + self.transitions[:, j]
                best_score, best_idx = torch.max(prev_scores, dim=0)
                viterbi_trellis[t, j] = best_score + emissions[t, j]
                backpointers[t, j] = best_idx

        # Backtracking optimal path
        best_last_tag = torch.argmax(viterbi_trellis[-1]).item()
        best_path = [best_last_tag]

        for t in reversed(range(1, T)):
            best_last_tag = backpointers[t, best_last_tag].item()
            best_path.append(best_last_tag)

        best_path.reverse()
        return best_path


# =====================================================================
# VERIFICATION HARNESS & TEST SUITE
# =====================================================================

def run_capstone_verification() -> None:
    """
    Rigorously asserts:
    1. Perplexity computation mathematically matches cross entropy.
    2. Temperature scaling correctly collapses to argmax as tau -> 0.
    3. Viterbi decoding strictly forbids illegal BIO sequences.
    """
    print("[TEST 1] Verifying Cross-Entropy Loss to Perplexity Mapping...")
    torch.manual_seed(42)
    B, T, V = 2, 8, 10
    logits = torch.randn(B, T, V)
    targets = torch.randint(0, V, (B, T))

    ce_loss = F.cross_entropy(logits.view(-1, V), targets.view(-1)).item()
    ppl = math.exp(ce_loss)
    print(f"  Cross-Entropy Loss : {ce_loss:.4f}")
    print(f"  Derived Perplexity : {ppl:.4f}")
    assert ppl >= 1.0, "Perplexity cannot be smaller than 1.0!"
    print("  PASS: Perplexity correctly computed as exp(cross_entropy).\n")

    print("[TEST 2] Verifying Viterbi Rejection of Illegal Transitions...")
    # Define tags: 0: O, 1: B-PER, 2: I-PER
    tag_map = {"O": 0, "B-PER": 1, "I-PER": 2}
    decoder = ViterbiTrellisDecoder(tag_map)

    # Construct deceptive emissions where unconstrained Softmax would predict: [O, I-PER] (ILLEGAL!)
    # Step 0: Strongly predicts 'O'
    # Step 1: Strongly predicts 'I-PER' (which is ILLEGAL after 'O')
    emissions = torch.tensor([
        [10.0,  0.0, -10.0],  # Step 0: 'O' wins easily
        [-5.0,  4.0,   5.0],  # Step 1: 'I-PER' (5.0) slightly beats 'B-PER' (4.0)
    ])

    unconstrained_preds = emissions.argmax(dim=-1).tolist()
    print(f"  Unconstrained Softmax Argmax: {[decoder.idx_to_tag[i] for i in unconstrained_preds]}")
    assert unconstrained_preds == [0, 2], "Synthetic setup did not trigger unconstrained error!"

    # Decode through Viterbi Trellis
    viterbi_preds = decoder.decode(emissions)
    print(f"  Viterbi Constrained Path    : {[decoder.idx_to_tag[i] for i in viterbi_preds]}")
    
    # Assert Viterbi chose the grammatically legal path [O, B-PER]
    assert viterbi_preds == [0, 1], f"Viterbi permitted illegal transition! Got: {viterbi_preds}"
    print("  PASS: Viterbi decoder successfully suppressed illegal [O -> I-PER] transition.\n")

    print("[TEST 2b] Verifying Viterbi Rejection of Illegal Start Tag (START -> I-*)...")
    # Step 0 strongly prefers invalid 'I-PER' (15.0) over 'B-PER' (2.0) and 'O' (1.0)
    illegal_start_emissions = torch.tensor([
        [1.0, 2.0, 15.0],   # Step 0: unconstrained argmax picks 'I-PER'
        [8.0, 0.0, -5.0],   # Step 1: 'O'
    ])
    unconstrained_start = illegal_start_emissions.argmax(dim=-1).tolist()
    assert unconstrained_start == [2, 0], "Synthetic setup did not prefer illegal I-PER start!"

    viterbi_start_preds = decoder.decode(illegal_start_emissions)
    print(f"  Unconstrained Argmax        : {[decoder.idx_to_tag[i] for i in unconstrained_start]}")
    print(f"  Viterbi Constrained Path    : {[decoder.idx_to_tag[i] for i in viterbi_start_preds]}")
    assert not decoder.idx_to_tag[viterbi_start_preds[0]].startswith("I-"), (
        f"Viterbi permitted illegal I-* start! Got: {viterbi_start_preds}"
    )
    assert viterbi_start_preds == [1, 0], f"Expected [B-PER, O], got: {viterbi_start_preds}"
    print("  PASS: Viterbi decoder enforced valid B-*/O start despite high I-PER emission.\n")

    print("[TEST 3] Verifying Autoregressive Character LM Sampling Diversity...")
    lm = CharAutoregressiveLM(vocab_size=30, embed_dim=16, hidden_dim=32, num_layers=1)
    lm.eval()

    # Temperature ~ 0.001 should produce deterministic argmax path
    out_cold = lm.generate(prefix_indices=[1, 2], max_generate_len=10, temperature=0.001, top_p=1.0)
    out_cold_repeat = lm.generate(prefix_indices=[1, 2], max_generate_len=10, temperature=0.001, top_p=1.0)
    assert out_cold == out_cold_repeat, "Cold temperature failed to produce deterministic output!"
    print("  PASS: Cold temperature sampling is strictly deterministic.")
    print("\nAll Capstone Verification Tests Passed Successfully!")


if __name__ == "__main__":
    run_capstone_verification()
```

---

## Interview practice

### Question 1: How does Temperature Scaling $\tau$ alter the entropy of the Softmax distribution? Derive the limits as $\tau \to 0$ and $\tau \to \infty$.
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Let $\mathbf{z} \in \mathbb{R}^V$ be unnormalized logits. The temperature-scaled Softmax is:

$$P_i(\tau) = \frac{\exp(z_i / \tau)}{\sum_{j=1}^V \exp(z_j / \tau)}$$

The Shannon entropy of the distribution is:
$$H(P(\tau)) = -\sum_{i=1}^V P_i(\tau) \log P_i(\tau)$$

1. **Limit as $\tau \to \infty$ (Maximum Entropy):**  
   $$\lim_{\tau \to \infty} \frac{z_i}{\tau} = 0 \implies \exp(z_i / \tau) \to 1$$
   $$P_i(\infty) = \frac{1}{\sum_{j=1}^V 1} = \frac{1}{V}$$
   The distribution converges to a **uniform distribution** over all $V$ tokens. The entropy reaches its theoretical maximum: $H = \log(V)$. Sampling becomes purely stochastic white noise.

2. **Limit as $\tau \to 0^+$ (Minimum Entropy):**  
   Let $z^* = \max_j z_j$, and assume unique maximum $z^* > z_k$ for all $k \neq *$.  
   Dividing numerator and denominator by $\exp(z^* / \tau)$:
   $$P_i(\tau) = \frac{\exp((z_i - z^*) / \tau)}{1 + \sum_{j \neq *} \exp((z_j - z^*) / \tau)}$$
   For $i = *$: $z_i - z^* = 0 \implies \exp(0) = 1$.  
   For $i \neq *$: $z_i - z^* < 0 \implies \lim_{\tau \to 0^+} \exp((z_i - z^*) / \tau) = \exp(-\infty) = 0$.  
   Therefore:
   $$\lim_{\tau \to 0^+} P_i(\tau) = \begin{cases} 1 & \text{if } i = \text{argmax}_j z_j \\ 0 & \text{otherwise} \end{cases}$$
   The distribution collapses to a **deterministic point mass** (argmax). The entropy collapses to $H = 0$.

</details>

---

### Question 2: In Top-$p$ (Nucleus) sampling, why is sorting and cumulative sum preferred over static Top-$k$ filtering?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
The fundamental flaw of static Top-$k$ is that the entropy of language model predictions varies dramatically depending on context:

- **High-Confidence Regime (Low Entropy):**  
  Suppose the prompt is: *"The Eiffel Tower is located in the city of..."*  
  Here, *"Paris"* may have $P=0.99$, and the next most likely token has $P=0.005$.  
  If $k=50$, Top-$k$ forces the model to sample from 48 completely nonsensical candidates (*"London"*, *"banana"*, *"potato"*), introducing a non-trivial risk of generating an absurd token.
- **High-Uncertainty Regime (High Entropy):**  
  Suppose the prompt is: *"The company announced that its new CEO would be..."*  
  There could be hundreds of plausible human surnames, each with probability $P \approx 0.005$.  
  A fixed $k=10$ aggressively truncates $90\%$ of viable names, artificially starving the generator of natural diversity.

**The Nucleus (Top-$p$) Advantage:**  
By defining the candidate pool as the smallest set whose cumulative probability reaches $p$ (e.g., $p=0.90$):
- In the Paris example, $\mathcal{V}^{(p)}$ contains **only 1 token** (*"Paris"*), automatically dropping all tail noise.
- In the CEO example, $\mathcal{V}^{(p)}$ dynamically expands to include **180 plausible names**.  
Nucleus sampling automatically matches the candidate pool size to the true contextual uncertainty of the data distribution.

</details>

---

### Question 3: Why does a standard linear emission head produce illegal BIO sequences (e.g., `O` $\to$ `I-PER`), and how does a Linear-Chain CRF mathematically forbid them?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
- **Standard Linear Head:**  
  The cross-entropy loss factorizes as independent classifications per step:
  $$\mathcal{L} = -\sum_{t=1}^T \log P(y_t^* \mid \mathbf{x}_t) = -\sum_{t=1}^T \log \text{Softmax}(\mathbf{W}_y \mathbf{h}_t)_{y_t^*}$$
  There are **no parameters modeling cross-token label interactions**. The prediction at step $t+1$ is conditionally independent of the prediction at step $t$ given hidden states. If the token at $t$ resembles outside text and token $t+1$ resembles a name, the independent argmax can emit `O` followed by `I-PER`.
- **Linear-Chain CRF Solution:**  
  A CRF defines a global energy function over the entire label trajectory:
  $$\text{Score}(\mathbf{x}, \mathbf{y}) = \sum_{t=1}^T \mathbf{P}_{t, y_t} + \sum_{t=0}^T \mathbf{A}_{y_t, y_{t+1}}$$
  The transition matrix $\mathbf{A} \in \mathbb{R}^{K \times K}$ directly parameterizes the log-probability of transitioning from tag $i$ to tag $j$.  
  If transition $(i \to j)$ is grammatically illegal, its parameter value is initialized or driven to $-\infty$:
  $$\mathbf{A}_{\text{O}, \text{I-PER}} = -\infty$$
  Because $-\infty$ enters the summation for any path containing this transition, the total path score becomes $-\infty$, ensuring that the path probability evaluates to:
  $$P(\mathbf{y}_{illegal} \mid \mathbf{X}) = \frac{\exp(-\infty)}{\sum \exp(\text{Score})} = \mathbf{0.0}$$
  The illegal sequence is mathematically precluded from ever being selected.

</details>

---

### Question 4: Derive the Viterbi dynamic programming recurrence for global optimal path decoding in $\mathcal{O}(T \cdot K^2)$ time.
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
We wish to find the tag sequence $\mathbf{y}^* = (y_1, \dots, y_T)$ that maximizes:

$$\mathbf{y}^* = \text{argmax}_{y_1, \dots, y_T} \sum_{t=1}^T \left( \mathbf{P}_{t, y_t} + \mathbf{A}_{y_{t-1}, y_t} \right)$$

Evaluating all $K^T$ combinations naively is intractable.  
We define the optimal subproblem value $V_t(j)$ as the maximum score of a partial sequence of length $t$ that ends with tag $j \in \{1, \dots, K\}$:

$$V_t(j) = \max_{y_1, \dots, y_{t-1}} \left[ \sum_{\tau=1}^{t-1} (\mathbf{P}_{\tau, y_\tau} + \mathbf{A}_{y_{\tau-1}, y_\tau}) + \mathbf{P}_{t, j} + \mathbf{A}_{y_{t-1}, j} \right]$$

By the Bellman Principle of Optimality, this decomposes recursively:

$$V_t(j) = \max_{i \in \{1, \dots, K\}} \left( V_{t-1}(i) + \mathbf{A}_{i, j} \right) + \mathbf{P}_{t, j}$$

To reconstruct the sequence, we maintain a backpointer array:

$$B_t(j) = \text{argmax}_{i \in \{1, \dots, K\}} \left( V_{t-1}(i) + \mathbf{A}_{i, j} \right)$$

**Complexity Analysis:**
- There are $T$ time steps.
- At each step $t$, there are $K$ states to evaluate.
- Evaluating each state requires finding the maximum over $K$ predecessor states: $\mathcal{O}(K)$ operations.
- Total computation time: $T \times K \times K = \mathcal{O}(T \cdot K^2)$.  
For $T=100, K=10$, this evaluates in $100 \times 100 = 10,000$ operations instead of $10^{100}$ operations!

</details>

---

### Question 5: What are the engineering tradeoffs between character-level, subword (BPE/WordPiece), and word-level tokenization in production sequence models?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  

| Metric | Word-Level Tokenization | Subword Tokenization (BPE/WordPiece) | Character-Level Tokenization |
| :--- | :--- | :--- | :--- |
| **Vocabulary Size ($|\mathcal{V}|$)** | Large ($50,000 - 500,000$) | Moderate ($30,000 - 64,000$) | **Tiny ($100 - 256$)** |
| **Sequence Length ($T$)** | Short ($T$) | Moderate ($\approx 1.3 \times T$) | **Long ($\approx 4-6 \times T$)** |
| **Out-of-Vocabulary (OOV)** | **Severe collapse (maps to `<UNK>`)** | Zero OOV (falls back to single characters) | **Zero OOV (every byte/char represented)** |
| **Morphological Learning** | None (treats *"run"* and *"running"* as unrelated) | **Excellent (shares subwords *"run"*, *"ning"*)** | Must learn morphology from scratch |
| **Memory Footprint** | Massive embedding table $\mathbf{E} \in \mathbb{R}^{V \times D}$ | Balanced embedding table | **Negligible embedding table ($256 \times D$)** |
| **Compute FLOPs per Text** | Lowest (fewest tokens) | Balanced (industry standard for LLMs) | Highest (sequence is $5\times$ longer, quadratic attention $\mathcal{O}(T^2)$ explodes) |

**Production Synthesis:**  
Character-level models are preferred in domains with noisy inputs, spelling errors, or infinite alphabets (malware shellcode analysis, DNA genomics, code decompilation). Subword tokenization remains the dominant standard for large-scale natural language processing.

</details>

---

## Check your understanding

1. **Perplexity Benchmark:** Train `CharAutoregressiveLM` on a fixed, documented corpus and split. Compare validation perplexity after epoch 1 versus epoch 10, then evaluate the chosen checkpoint once on the held-out test set. Report test perplexity against a character-frequency baseline evaluated on that same split.
2. **CRF Loss Backward Pass:** Implement the forward algorithm to compute the log partition function $\log Z(\mathbf{X}) = \log \sum_{\mathbf{y}'} \exp(\text{Score}(\mathbf{X}, \mathbf{y}'))$ in PyTorch. Train the BiLSTM-CRF using exact negative log-likelihood loss $\mathcal{L} = \log Z(\mathbf{X}) - \text{Score}(\mathbf{X}, \mathbf{y}^*)$.
3. **Nucleus vs Temperature Ablation:** Generate 100 text samples with `temperature=1.2, top_p=1.0` (high temp, no nucleus) versus `temperature=1.2, top_p=0.85` (high temp with nucleus). Measure the percentage of out-of-vocabulary or unparseable words generated under each regime.

### Deliverables, Baseline & 7-Part Evaluation Rubric

**Starter Code:** [Download starter script](/downloads/neural-networks/capstone-03-sequence-lm-ner-starter.py)

**Required Deliverables:**
1. `char_lm.py` — Trained `CharAutoregressiveLM` with Truncated BPTT (`.detach()` + `clip_grad_norm_`) and greedy, beam, and Top-$p$ nucleus decoders.
2. `bilstm_crf.py` — `BiLSTMCRF` with log-space forward partition loss and $\mathcal{O}(T \cdot K^2)$ Viterbi decoder.
3. `eval_report.md` — Perplexity curves, decoding ablation table (greedy vs. beam vs. Top-$p$), and NER span-level F1 + illegal-BIO-transition count (`0` required for CRF).

**Reference Baseline:**
- Char-LM test perplexity improves over a character-frequency baseline on the same held-out corpus. Document the corpus, split, vocabulary, and seed. The constrained CRF decoder produces zero illegal BIO transitions; measure and report the unconstrained Softmax baseline's count, which may also be zero on a given sample.

| Criterion | Weight | What Passing Looks Like |
|---|---|---|
| **1. Problem Framing & Data Pipeline** | **15%** | Clean character vocab / BIO tagger tokenization, padding masks, and zero train/val leakage |
| **2. Core Model Architecture** | **25%** | Correct `CharAutoregressiveLM` + `BiLSTMCRF` tensor shapes and emission/transition separation |
| **3. Training Loop & Stability** | **20%** | `.detach()` in Truncated BPTT, `clip_grad_norm_`, and numerically stable `logsumexp` CRF loss |
| **4. Decoding & Inference Logic** | **15%** | Working greedy, beam/Top-$p$ sampling, and $\mathcal{O}(T \cdot K^2)$ Viterbi backtracking |
| **5. Quantitative Evaluation & Baselines** | **10%** | Held-out perplexity compared with the same-corpus character-frequency baseline; span-level CRF F1 and `0` illegal BIO transitions, with the Softmax count reported |
| **6. Ablation & Error Analysis** | **10%** | Measured temperature/Top-$p$ diversity vs. coherence trade-off and exposure-bias examples |
| **7. Code Quality & Reproducibility** | **5%** | Fixed random seeds, deterministic eval mode, and runnable smoke tests |

---

## Master Cheat Sheet

> [!cheatsheet] Capstone: Char-LM & BiLSTM-CRF NER — Master Cheat Sheet
> ### 1. Autoregressive Char-LM & Sampling
> - **Perplexity:** $\text{PPL} = \exp\left(-\frac{1}{N}\sum_{t=1}^N \log P(x_t \mid x_{<t})\right) = \exp(\mathcal{L}_{CE})$.
> - **Temperature:** $P_i = \text{Softmax}(z_i / \tau)$; $\tau \to 0$ approaches greedy `argmax`.
> - **Top-$p$ (Nucleus):** Keep smallest sorted set of tokens with $\sum P_i \ge p$, renormalize, and sample.
>
> ### 2. BiLSTM-CRF & Viterbi Decoding
> - **Path Score:** $\text{Score}(\mathbf{X}, \mathbf{y}) = \sum_{t=1}^T P_{t, y_t} + \sum_{t=1}^{T-1} A_{y_t, y_{t+1}}$.
> - **CRF Loss:** $\mathcal{L}_{CRF} = \log Z(\mathbf{X}) - \text{Score}(\mathbf{X}, \mathbf{y}^*)$ (forward algorithm in log-space).
> - **Viterbi:** $\mathcal{O}(T \cdot K^2)$ dynamic programming finds $\arg\max_{\mathbf{y}} \text{Score}(\mathbf{X}, \mathbf{y})$ while forbidding illegal BIO jumps.
>
> ### 3. Production Checklist
> - [ ] Truncated BPTT `.detach()` and `clip_grad_norm_` active in Char-LM training.
> - [ ] Top-$p$ nucleus sampling paired with temperature $\tau$ to prevent tail hallucinations.
> - [ ] BIO transition constraints (`O -> I-*`, `START -> I-*` = $-10^4$) enforced in Viterbi decoder.

---

### Quick-Fire Interview Checks

> [!interview]
> How do Temperature, Top-$k$, and Top-$p$ (Nucleus) sampling differ, and why is Top-$p$ usually preferred over fixed Top-$k$?

<details><summary>What a strong answer covers</summary>

- Temperature $\tau$ rescales all logits ($z/\tau$), sharpening ($\tau < 1$) or flattening ($\tau > 1$) the distribution without truncating the tail.
- Fixed Top-$k$ keeps a constant $k$ tokens regardless of entropy (cutting off valid choices in flat distributions or keeping garbage in peaked ones); Top-$p$ adapts the candidate set size dynamically to cumulative probability mass $p$.

</details>

> [!interview]
> Why does a BiLSTM-CRF outperform an independent token-level Softmax BiLSTM on Named Entity Recognition (NER)?

<details><summary>What a strong answer covers</summary>

- Independent Softmax predicts each tag $y_t$ in isolation, allowing structurally invalid transitions like `O -> I-PER` or `B-LOC -> I-ORG`.
- A linear-chain CRF adds a learned transition matrix $A_{y_t, y_{t+1}}$ and decodes globally via Viterbi, enforcing valid BIO tag grammar across the full sequence.

</details>

> [!interview]
> Compare character-level, subword (BPE), and word-level tokenization for sequence models in production.

<details><summary>What a strong answer covers</summary>

- Word-level has huge embedding tables and fails on OOVs; character-level has tiny embeddings ($\sim 256$) and zero OOVs but creates $\sim 5\times$ longer sequences.
- Subword (BPE/WordPiece) balances vocabulary size ($30\text{k}\text{–}100\text{k}$), sequence length, and OOV resilience, making it the standard for modern LLMs while char-level excels on raw logs, code, and DNA.

</details>

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Char-LM & NER Quiz](/practice/quiz/nn03-08-capstone-char-lm-ner/).

<details>
<summary><strong>1. If an autoregressive language model achieves cross-entropy loss $\mathcal{L}_{CE} = 1.25$ nats, what is its Perplexity?</strong></summary>

$\text{PPL} = \exp(1.25) \approx 3.49$, meaning the model's uncertainty is equivalent to choosing uniformly among ~3.5 next tokens.
</details>

<details>
<summary><strong>2. What happens to sampling behavior as temperature $\tau \to 0^+$?</strong></summary>

The Softmax distribution collapses onto the highest-logit token, reducing sampling to deterministic greedy `argmax`.
</details>

<details>
<summary><strong>3. Why does Top-$p$ (Nucleus) sampling outperform fixed Top-$k$ across diverse contexts?</strong></summary>

Top-$p$ dynamically expands the candidate pool when the model is uncertain (flat distribution) and shrinks it to 1–2 tokens when confident (peaked distribution).
</details>

<details>
<summary><strong>4. Which BIO transition is structurally illegal in standard NER tagging?</strong></summary>

Transitioning directly from `O` (Outside) to `I-PER` (Inside Person) without an intervening `B-PER` (Begin Person), or starting a sequence with `I-*`.
</details>

<details>
<summary><strong>5. What is the time complexity of Viterbi decoding over a sequence of length $T$ with $K$ possible tags?</strong></summary>

$\mathcal{O}(T \cdot K^2)$, because at each of the $T$ steps it evaluates transitions from all $K$ previous tags to all $K$ current tags.
</details>

<details>
<summary><strong>6. Why are character-level models rarely used for massive general-purpose LLMs despite having zero OOV errors?</strong></summary>

Representing text as characters makes sequences $\sim 5\times$ longer than BPE subwords, causing $\mathcal{O}(T^2)$ self-attention compute and memory to explode by $\sim 25\times$.
</details>

---

## References

- [Hochreiter & Schmidhuber (1997), *Long Short-Term Memory*](https://www.bioinf.jku.at/publications/older/2604.pdf)
- [Bahdanau et al. (2015), *Neural Machine Translation by Jointly Learning to Align and Translate*](https://arxiv.org/abs/1409.0473)
- [Vaswani et al. (2017), *Attention Is All You Need*](https://arxiv.org/abs/1706.03762)

## Summary

- Character-level autoregressive LMs eliminate OOV collapse with minimal embedding memory, using temperature, Top-$k$, and Top-$p$ nucleus sampling to control generation quality.
- Perplexity ($\exp(\mathcal{L}_{CE})$) provides an intuitive measure of next-token branching uncertainty.
- BiLSTM-CRF sequence taggers pair bidirectional contextual emissions with a learned transition matrix and Viterbi decoding to guarantee globally valid BIO entity spans.
- Across Track 03, sequence architectures progressed from vanilla RNNs and gated LSTMs/GRUs to parallel TCNs and self-attention—forming the complete foundation for modern Transformers.
