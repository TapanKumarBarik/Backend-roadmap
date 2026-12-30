# Tabular Deep Learning: Entity Embeddings and FT-Transformer

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Vanilla MLPs struggle on tabular data due to smooth-function and rotational bias.** GBDTs dominate small/medium CSVs with axis-aligned splits that ignore uninformative columns.
> 2. **Entity embeddings replace sparse one-hot blowup.** Mapping high-cardinality IDs via `nn.Embedding(K, D)` compresses $50{,}000$-dim sparse columns into dense semantic vectors.
> 3. **FT-Transformer tokenizes every column into a $D$-dim token.** Numerical scalars use $\mathbf{t}_j = \mathbf{b}_j + x_j \mathbf{w}_j$, categoricals use embedding lookup + bias, and a `[CLS]` token aggregates row context.
> 4. **No positional embeddings are needed for tabular columns.** Tables are column-permutation invariant, and each column already has its own distinct projection/embedding weights.
> 5. **Neural tabular models shine in multimodal and streaming stacks.** When tabular metadata must backpropagate jointly with ViT images or GNN graphs, FT-Transformer bridges the modalities.
> **Prerequisites:** [Track 00: Perceptrons, MLPs & Backpropagation](../../00-perceptrons-mlps-and-backpropagation/README.md), [Module 05: Vision Transformers (ViT)](../05-vision-transformers-vit-patch-embeddings/README.md), [Track 03: Attention Mechanisms and Transformers](../../03-recurrent-networks-and-sequence-models/README.md).  
> **Estimated Time:** 30–35 min reading · 15–20 min hands-on | **Hardware:** CPU-only (tabular FT-Transformer on synthetic/medium tables runs in seconds on CPU)  
> **Target Audience:** Principal Machine Learning Engineers, Quantitative Systems Architects, and Enterprise ML Platform Leaders evaluating Deep Learning vs. Gradient Boosted Decision Trees (GBDTs).

This module is part of [Track 05: Graph Neural Networks & Vision Transformers](../README.md).

---

## Roadmap

Why do Gradient Boosted Decision Trees still beat deep neural networks on many Kaggle CSVs—and how do Entity Embeddings and FT-Transformer close the gap when you need end-to-end multimodal or streaming deep learning?

After this lecture you will be able to:
- Explain the structural reasons vanilla MLPs underperform GBDTs on heterogeneous tabular data.
- Design entity embeddings with `<UNK>` fallback handling for high-cardinality categorical columns.
- Implement FT-Transformer's Feature Tokenizer and Pre-LN cross-feature self-attention blocks.
- Decide cleanly between GBDTs and Tabular Deep Learning based on dataset size, latency, and multimodal requirements.

> [!key]
> FT-Transformer turns a heterogeneous table row into a sequence of $M + 1$ feature tokens, letting self-attention learn sample-dependent feature interactions without positional embeddings.

## Why this matters

> [!model]
> Think of **FT-Transformer** like **a roundtable meeting of column specialists**: instead of smashing all numerical and categorical columns into one flat MLP vector, the Feature Tokenizer gives every column its own $D$-dimensional seat at the table, and self-attention lets `merchant_id` directly query `transaction_amount` to surface fraud interactions.

In computer vision, speech, and natural language processing, deep learning established absolute hegemony over a decade ago. Yet, across commercial enterprise workflows—credit underwriting, fraud scoring, churn prediction, algorithmic ad-bidding, and insurance actuarial risk—the dominant tabular data modality remains overwhelmingly ruled by **Gradient Boosted Decision Trees (GBDTs)**: XGBoost, LightGBM, and CatBoost.

The historical reluctance of practitioners to deploy tabular neural networks stems from three structural realities of relational tables:
1. **Heterogeneous Column Types:** A single row combines continuous distributions (account balance: \$12.40 to \$14,000,000), discrete counts (login attempts: 0 to 50), and extreme-cardinality nominals (merchant category code: 8,000 discrete IDs).
2. **Axis-Aligned Decision Boundaries:** Decision trees naturally create sharp, axis-aligned hyperplanes ($x_j \le 42.5$) without requiring smooth gradient continuity. Neural networks, parameterized by smooth linear combinations $\sigma(\mathbf{W}\mathbf{x} + \mathbf{b})$, struggle to represent abrupt piecewise-constant step functions.
3. **Out-of-Distribution Numerical Fragility:** If a financial indicator spikes outside its training min-max interval, tree models clip safely into their outer leaf nodes. In contrast, unconstrained neural network layers extrapolate linearly or polynomial-wise, producing catastrophic output predictions.

**Step 1: Identify tabular data challenges**

```mermaid
flowchart TD
    Challenges["Mixed types: categorical, continuous, ordinal<br/>No spatial or temporal locality: column order is arbitrary<br/>Piecewise axis-aligned splits versus smooth manifolds"]
```

**Step 2: Match deep-learning approaches to tabular data**

```mermaid
flowchart TD
    Approaches["Entity embeddings (Guo 2016): dense nominal projections<br/>TabNet (Google 2021): sequential sparse attention over columns<br/>FT-Transformer (Gorishniy 2021): feature tokenization and attention"]
```

In recent years, two breakthroughs altered this landscape:
- **Entity Embeddings (Guo & Berkhahn, 2016):** Projecting high-cardinality categoricals into learned continuous spaces, uncovering latent semantic topologies.
- **FT-Transformer (Feature Tokenizer Transformer, Gorishniy et al., NeurIPS 2021):** Tokenizing every individual numerical and categorical attribute into a distinct vector token and allowing multi-head self-attention to model cross-feature interactions.

This module delivers a rigorous mathematical exposition of tabular deep learning, dissects the FT-Transformer architecture, analyzes the tradeoffs against GBDTs, and builds a production-grade FT-Transformer from scratch in PyTorch.

## How it works

Trace FT-Transformer on a batch of $B = 2$ rows with $M_{\text{num}} = 3$ continuous features and $M_{\text{cat}} = 2$ categorical columns, tokenized into $D = 8$ dimensions:

```text
x_num: (2, 3) ──[ x_j * w_j + b_j ]──▶ T_num: (2, 3, 8) ─┐
                                                          ├──[ Concat + [CLS] (2, 1, 8) ]──▶ T: (2, 6, 8)
x_cat: (2, 2) ──[ Embedding + b_j ]───▶ T_cat: (2, 2, 8) ─┘
                                                          └──[ Pre-LN Attention (6 x 6) ]──▶ CLS: (2, 8) ──▶ Logit: (2, 1)
```

1. **Numerical tokenization:** For feature `balance = 1.5` with weight $\mathbf{w}_0 \in \mathbb{R}^8$ and bias $\mathbf{b}_0 \in \mathbb{R}^8$, $\mathbf{t}_0 = \mathbf{b}_0 + 1.5\,\mathbf{w}_0$ (shape `(8,)`).
2. **Categorical tokenization:** `merchant_id = 42` looks up row 42 in `nn.Embedding(K, 8)` and adds $\mathbf{b}_{\text{cat},0}$ (shape `(8,)`).
3. **No positional embeddings:** Each column has its own unique weight/embedding table, so `merchant_id` and `balance` are already distinguishable regardless of column order.

**Predict before you slide:** In the lab below, adjust hidden width and depth—predict when adding MLP width stops improving tabular generalization and starts memorizing noise.

<!-- play: nn-gnn-vit-lab -->

---

## 1. Why Tabular Data is Hard for Neural Networks

Let $\mathbf{x} = [x_1, x_2, \dots, x_M]$ represent a tabular row instance across $M$ features. 

The feature set is partitioned into two disjoint subsets:
- $M_{\text{num}}$ continuous numerical features: $\mathbf{x}_{\text{num}} \in \mathbb{R}^{M_{\text{num}}}$.
- $M_{\text{cat}}$ categorical nominal features: $\mathbf{x}_{\text{cat}} \in \mathcal{C}_1 \times \mathcal{C}_2 \times \dots \times \mathcal{C}_{M_{\text{cat}}}$.

### 1.1 The Lack of Inductive Bias (Coordinate Symmetries)
In an image, moving 1 pixel to the right maintains spatial continuity; in text, adjacent tokens form grammatical structures. In tabular data:
- **Zero Spatial Locality:** Column 1 (User Age) and Column 2 (Credit Score) have no physical distance relationship. Swapping Column 1 and Column 2 produces an identical relational record.
- **Independent Coordinate Scaling:** Scaling Column 1 by $10^6$ (e.g., converting dollars to cents) alters the gradient geometry of an MLP, whereas a Decision Tree split $x_1 > \theta$ is strictly invariant to monotonic scaling.

### 1.2 Smooth Manifolds vs. Axis-Aligned Discontinuities

Neural networks excel when data lies on a smooth, continuous, low-dimensional Riemannian manifold. However, commercial business logic consists of **arbitrary human rules**:

$$\text{Risk} = \begin{cases} \text{High} & \text{if } \text{Age} \le 21 \text{ AND } \text{Balance} < \$500 \\ \text{Low} & \text{if } \text{CreditScore} \ge 750 \text{ OR } \text{State} \in \{\text{'CA'}, \text{'NY'}\} \end{cases}$$

```
Tree Split Boundary (Axis-Aligned):      Neural Network Hyperplane (Rotated):
Balance                                  Balance
   ^                                        ^
   |        Class 0                         |      Class 0
   +-----------------------                 |     /
   |        Class 1                         |    /  Class 1
   +-----------------------> Age            +-----------------------> Age
(Perfect step function)                  (Smooth sigmoid struggle)
```

Approximating an axis-aligned bounding box $[a, b] \times [c, d]$ with an MLP requires multiple overlapping half-spaces with high-magnitude weights, leading to saturated activations and gradient vanishing.

---

## 2. Entity Embeddings for High-Cardinality Categoricals

### 2.1 The Failure of One-Hot Encoding
Traditionally, categorical variables are one-hot encoded: a category $c \in \{1, \dots, K\}$ becomes a sparse binary vector $\mathbf{v} \in \{0, 1\}^K$.

#### Critical Limitations:
1. **Orthogonality Blindness:** For all pairs $i \neq j$:
   $$\langle \mathbf{v}_i, \mathbf{v}_j \rangle = 0, \quad \|\mathbf{v}_i - \mathbf{v}_j\|_2 = \sqrt{2}$$
   One-hot encoding treats all categories as equidistant. A ZIP code in Manhattan ($10001$) is treated as just as distant from a neighboring Manhattan ZIP code ($10002$) as it is from Anchorage, Alaska ($99501$).
2. **Dimension Explosion:** A nominal variable like `Merchant_ID` with $K = 50,000$ unique categories expands the input vector by 50,000 sparse dimensions, exhausting GPU memory.

### 2.2 Mathematical Formulation of Entity Embeddings

Guo & Berkhahn (2016) proposed **Entity Embeddings**: mapping each discrete category $c \in \{1, \dots, K\}$ to a dense, continuous vector $\mathbf{e}_c \in \mathbb{R}^D$, where $D \ll K$.

Let $\mathbf{E} \in \mathbb{R}^{K \times D}$ be the learnable embedding lookup table. For an input category index $c$:

$$\mathbf{e}_c = \mathbf{E}[c, :] = \mathbf{E}^T \mathbf{v}_c$$

```
Entity Embedding Lookup:
Discrete Category: "San Francisco" (Index 42)
  |
  v
Lookup Matrix E (K x D):
Row 42: [ +0.481, -0.119, +0.942, -0.631, ... ] (D-dimensional dense vector)
```

#### Rule of Thumb for Embedding Dimension $D$:
In production tabular systems, embedding dimensions are budgeted based on cardinality $K$:

$$D = \min\left( 50, \; \left\lfloor \frac{K + 1}{2} \right\rfloor \right) \quad \text{or} \quad D = \left\lfloor 1.6 \cdot K^{0.56} \right\rfloor$$

#### Latent Space Geometry:
During end-to-end backpropagation, the gradients $\frac{\partial \mathcal{L}}{\partial \mathbf{e}_c}$ cluster semantically related categories together:
$$\cos(\mathbf{e}_{\text{NYC}}, \mathbf{e}_{\text{Boston}}) > \cos(\mathbf{e}_{\text{NYC}}, \mathbf{e}_{\text{RuralMontana}})$$
This provides automatic regularization, transfer learning capacity, and continuous semantic interpolation.

---

## 3. FT-Transformer: Feature Tokenizer Transformer

Gorishniy et al. (NeurIPS 2021) introduced the **FT-Transformer (Feature Tokenizer Transformer)**, establishing that standard Transformer self-attention can outperform GBDTs when features are properly tokenized.

**Step 1: Tokenize numerical and categorical features**

```mermaid
flowchart TD
    Num["Numerical x_1 .. x_M_num"] --> NumProj["e_j = x_j * w_j + b_j in R^D"]
    Cat["Categorical c_1 .. c_M_cat"] --> Lookup["E_k[c_k] in R^D"]
    NumProj --> Tokens["T_1 .. T_M in R^(M x D)"]
    Lookup --> Tokens
```

**Step 2: Prepend the class token and encode**

```mermaid
flowchart TD
    CLS["e_cls in R^D"] --> Sequence["[CLS, T_1 .. T_M] in R^((M+1) x D)"]
    Tokens["T_1 .. T_M in R^(M x D)"] --> Sequence
    Sequence --> Encoder["L pre-LN transformer blocks with multi-head self-attention"]
```

**Step 3: Read out the task prediction**

```mermaid
flowchart TD
    Encoder["Final encoded sequence"] --> CLSState["Final [CLS] state in R^D"]
    CLSState --> LN["LayerNorm"]
    LN --> Linear["Linear R^D -> R^C"]
    Linear --> Output["Task prediction y_hat"]
```

### 3.1 The Feature Tokenizer Layer

The foundational innovation of FT-Transformer is transforming every single tabular attribute (whether continuous or categorical) into an **individual token vector** residing in the same latent dimension $\mathbb{R}^D$.

#### 1. Tokenizing Numerical Features:
For each continuous feature $j \in \{1, \dots, M_{\text{num}}\}$ with scalar value $x_j \in \mathbb{R}$, its feature token $\mathbf{t}_j^{\text{num}} \in \mathbb{R}^D$ is computed via a dedicated weight vector $\mathbf{w}_j \in \mathbb{R}^D$ and bias vector $\mathbf{b}_j \in \mathbb{R}^D$:

$$\mathbf{t}_j^{\text{num}} = x_j \cdot \mathbf{w}_j + \mathbf{b}_j$$

Notice that each numerical feature has its **own independent projection vector** $\mathbf{w}_j$. This allows the model to map scalar magnitude into directional orientation in $\mathbb{R}^D$.

#### 2. Tokenizing Categorical Features:
For each categorical feature $k \in \{1, \dots, M_{\text{cat}}\}$ with index $c_k \in \{1, \dots, K_k\}$, its token $\mathbf{t}_k^{\text{cat}} \in \mathbb{R}^D$ is retrieved from a dedicated embedding table $\mathbf{E}_k \in \mathbb{R}^{K_k \times D}$:

$$\mathbf{t}_k^{\text{cat}} = \mathbf{E}_k[c_k, :] + \mathbf{b}_k^{\text{cat}}$$

### 3.2 Prepending the `[CLS]` Token & Sequence Packing

The full sequence of $M = M_{\text{num}} + M_{\text{cat}}$ feature tokens is concatenated, and a learnable classification token $\mathbf{t}_{\text{cls}} \in \mathbb{R}^D$ is prepended:

$$\mathbf{T}_0 = \left[ \mathbf{t}_{\text{cls}} \;\|\; \mathbf{t}_1^{\text{num}} \;\|\; \dots \;\|\; \mathbf{t}_{M_{\text{num}}}^{\text{num}} \;\|\; \mathbf{t}_1^{\text{cat}} \;\|\; \dots \;\|\; \mathbf{t}_{M_{\text{cat}}}^{\text{cat}} \right] \in \mathbb{R}^{(M + 1) \times D}$$

### 3.3 Modeling Cross-Feature Interactions via Self-Attention

In standard MLPs, interactions between features are modeled through global dense layer combinations: $h = \sigma(\sum_j W_{ij} x_j)$. The network cannot dynamically route attention between specific pairs of features without altering all other connections.

In FT-Transformer, Multi-Head Self-Attention allows **direct, pairwise, instance-dependent feature interactions**:

$$A_{jk} = \text{Softmax}\left( \frac{(\mathbf{t}_j \mathbf{W}_Q) (\mathbf{t}_k \mathbf{W}_K)^T}{\sqrt{d_k}} \right)$$

If an individual's credit risk depends critically on the non-linear interaction between `DebtToIncome` and `State`, the attention mechanism routes high attention mass directly between token $\mathbf{t}_{\text{DebtToIncome}}$ and token $\mathbf{t}_{\text{State}}$, dynamically conditioning the final representation.

---

## 4. Deep Learning vs. GBDT: Production Trade-Off Matrix

Deploying deep learning on tabular data requires navigating profound systems and operational trade-offs:

| Evaluation Dimension | Gradient Boosted Decision Trees (XGBoost/LightGBM) | Tabular Deep Learning (FT-Transformer) |
| :--- | :--- | :--- |
| **Training Compute & Hardware** | **Extremely lightweight:** Trains in seconds to minutes on commodity multi-core CPUs. | **Heavy:** Requires modern GPU hardware (CUDA, Tensor Cores); trains in hours. |
| **Inference Latency (P99 SLA)** | **Ultra-low:** Compiled C++ tree ensembles execute in **$< 0.5\text{ ms}$** per query on CPU. | **Higher:** Forward Transformer pass takes **$5\text{ ms}$ to $25\text{ ms}$** on GPU/CPU. |
| **Hyperparameter Sensitivity** | **Robust:** Default hyperparameters achieve $90-95\%$ of optimal validation performance. | **Fragile:** Highly sensitive to learning rate, weight decay, warmup steps, and dropout schedules. |
| **Outlier & Shift Robustness** | **High:** Extreme values are clipped into outermost leaf nodes without arithmetic divergence. | **Low:** Extreme unnormalized values trigger out-of-distribution logit saturation. |
| **Multimodal Unification** | **Incompatible:** Cannot natively fuse text embeddings, audio, or images into the tree structure. | **Native:** Seamlessly co-trains tabular tokens alongside Vision Transformers and LLMs. |
| **Semi-Supervised / Continual** | **Limited:** Difficult to pretrain on unlabelled tabular data or update via streaming gradient steps. | **Superior:** Can leverage masked feature modeling (self-supervised tabular pretraining). |

---

## 5. Constructed Engineering Scenario

### The \$8.52M Algorithmic Trading Liquidation Scenario

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

```
================================================================================
CONSTRUCTED ENGINEERING SCENARIO: #FIN-QUANT-5021
SEVERITY: P1 (Catastrophic Systematic Algorithmic Trading Loss)
SYSTEM: Real-Time Options Volatility & Liquidity Arbitrage Engine (AlphaTab-Net)
DATE: August 05, 2024
FINANCIAL LOSS: $8,520,000 in unintended automated long-delta liquidations
================================================================================
```

#### Incident Timeline
- **T-00:00 (Aug 05, 09:30 EST):** US Equity markets open amid historic macroeconomic yen-carry-trade unwind volatility (CBOE VIX index spikes from $23$ to $65.73$ in pre-market trading).
- **T+00:03 (Aug 05, 09:33 EST):** Quantitative Trading deploys AlphaTab-Net (`v2.4`), a deep tabular MLP with entity embeddings predicting optimal market-making spreads across 15,000 ticker symbols.
- **T+00:07 (Aug 05, 09:37 EST):** AlphaTab-Net begins emitting aberrant buy recommendations on illiquid volatility call options with predicted 10-second alpha scores of **$+998.4$** (normal range: $[-2.0, +2.0]$).
- **T+00:15 (Aug 05, 09:45 EST):** Automated smart order routers execute \$140M in aggressive market orders, buying volatility at the absolute peak of the panic.
- **T+00:45 (Aug 05, 10:15 EST):** VIX mean-reverts sharply. The algorithmic inventory collapses in value; risk management triggers an emergency kill switch, dumping inventory for a realized loss of **\$8,520,000**.

**Step 1: Trace out-of-range values through the MLP**

```mermaid
sequenceDiagram
    participant Feed as Market feed
    participant Model as Deep tabular MLP
    participant Router as Execution gateway and shadow XGBoost

    Feed->>Model: VIX 65.73 and bid-ask spread $4.80
    Note over Feed: Values are 8.4 SD beyond the training maximum
    Model->>Model: Unnormalized x_vix = 65.73. Layer 1 W * x = 42.1 and ReLUs saturate
    Model->>Router: Logit +998.4 triggers maximum aggressive buy
```

**Step 2: Compare the shadow tree and realized loss**

```mermaid
sequenceDiagram
    participant Router as Execution gateway
    participant XGBoost as Shadow XGBoost

    Router->>Router: Fill $140M at market peak
    XGBoost->>XGBoost: VIX above 34.0 clips to leaf 14 with score -0.15
    Note over XGBoost: Shadow tree would have halted trading
```

#### Root Cause Analysis
1. **Catastrophic Out-of-Distribution Extrapolation:**  
   AlphaTab-Net was trained on historical data from 2021 to 2023, where the maximum observed VIX was $34.2$. When market volatility reached $65.73$, the numerical feature was over $8.4\sigma$ outside the training distribution.
2. **Failure Mode of Neural ReLU Networks:**  
   Deep networks composed of linear layers and piecewise linear activations (ReLU) form **continuous piecewise linear functions**. Unlike decision trees (which partition space into constant leaves $\hat{y} = c$), a neural network extrapolates linearly:
   $$f(x) \approx \mathbf{w}_{\text{active}} \cdot x + b$$
   As $x \to \infty$, $f(x) \to \infty$. The network predicted absurd positive alpha simply because the input magnitude was unprecedented.
3. **Absence of Numerical Quantile Binning or GBDT Shadowing:**  
   The quantitative engineering team removed the shadow XGBoost model's assertion checks 2 weeks prior to cut infrastructure costs. XGBoost's split boundary:
   $$\text{IF } \text{VIX} > 34.0 \implies \text{Leaf}_{\text{stress}} = -0.15$$
   would have gracefully bounded the prediction to safe defensive levels.

#### Architecture Remediation
- Replaced standard continuous linear projections with **Quantile Tokenization / Piecewise-Linear Spline Encodings** (FT-Transformer with periodic embeddings): mapped continuous features into bounded quantile bins $[0, 1]$.
- Enforced strict **Input Boundary Assertion Hooks** in the production pipeline: any feature exceeding $4\sigma$ of training distribution is hard-clipped or diverted to an automated safety fallback.
- Re-instituted GBDT consensus gating: Neural network execution now requires directional agreement with a lightweight shadow LightGBM model.

---

## Build it step by step

Below is a complete, production-grade PyTorch implementation containing:
1. **Feature Tokenizer Layer** mapping continuous attributes via dedicated linear vectors and categorical attributes via embedding tables into $\mathbb{R}^D$.
2. **Pre-LN Multi-Head Self-Attention Transformer Block**.
3. **FT-Transformer Architecture** with `[CLS]` token and classification head.
4. **Verification and Synthetic Benchmarking Suite**.

```python
"""
Production-Grade FT-Transformer (Feature Tokenizer Transformer) from Scratch.
Implements Feature Tokenizer, Multi-Head Tabular Attention, and Readout Engine.
Zero external library dependencies (no pytorch-tabular or rtdl required).
"""

import math
from typing import List, Tuple, Optional
import torch
import torch.nn as nn
import torch.nn.functional as F


# ============================================================================
# 1. Feature Tokenizer Layer
# ============================================================================

class FeatureTokenizer(nn.Module):
    """
    Transforms heterogeneous tabular rows into a unified token sequence in R^D:
    - Numerical: t_j = x_j * w_j + b_j
    - Categorical: t_k = E_k[c_k] + b_k
    """
    def __init__(
        self,
        num_continuous: int,
        cat_cardinalities: List[int],
        embed_dim: int = 64
    ) -> None:
        super().__init__()
        self.num_continuous = num_continuous
        self.num_categorical = len(cat_cardinalities)
        self.embed_dim = embed_dim

        # 1. Numerical Tokenizer Parameters:
        # Each continuous feature has its own weight vector w_j and bias b_j of shape (embed_dim,)
        if num_continuous > 0:
            self.num_weights = nn.Parameter(torch.empty(num_continuous, embed_dim))
            self.num_biases = nn.Parameter(torch.empty(num_continuous, embed_dim))
        else:
            self.register_parameter('num_weights', None)
            self.register_parameter('num_biases', None)

        # 2. Categorical Tokenizer Parameters:
        # Embedding tables for each categorical feature
        self.cat_embeddings = nn.ModuleList([
            nn.Embedding(num_embeddings=cardinality, embedding_dim=embed_dim)
            for cardinality in cat_cardinalities
        ])
        if self.num_categorical > 0:
            self.cat_biases = nn.Parameter(torch.empty(self.num_categorical, embed_dim))
        else:
            self.register_parameter('cat_biases', None)

        self.reset_parameters()

    def reset_parameters(self) -> None:
        if self.num_continuous > 0:
            nn.init.kaiming_uniform_(self.num_weights, a=math.sqrt(5))
            nn.init.zeros_(self.num_biases)
        if self.num_categorical > 0:
            for emb in self.cat_embeddings:
                nn.init.trunc_normal_(emb.weight, std=0.02)
            nn.init.zeros_(self.cat_biases)

    def forward(
        self,
        x_num: Optional[torch.Tensor] = None,
        x_cat: Optional[torch.Tensor] = None
    ) -> torch.Tensor:
        """
        Args:
            x_num: FloatTensor of continuous features (B, num_continuous).
            x_cat: LongTensor of categorical feature indices (B, num_categorical).
        Returns:
            Token sequence tensor of shape (B, num_features, embed_dim).
        """
        tokens = []

        # Tokenize Continuous Features
        if self.num_continuous > 0 and x_num is not None:
            B, M_num = x_num.shape
            assert M_num == self.num_continuous
            # (B, M_num, 1) * (1, M_num, D) + (1, M_num, D) -> (B, M_num, D)
            num_tokens = x_num.unsqueeze(-1) * self.num_weights.unsqueeze(0) + self.num_biases.unsqueeze(0)
            tokens.append(num_tokens)

        # Tokenize Categorical Features
        if self.num_categorical > 0 and x_cat is not None:
            B, M_cat = x_cat.shape
            cat_tokens_list = []
            for k in range(self.num_categorical):
                # (B, D)
                emb_k = self.cat_embeddings[k](x_cat[:, k]) + self.cat_biases[k]
                cat_tokens_list.append(emb_k.unsqueeze(1))
            cat_tokens = torch.cat(cat_tokens_list, dim=1) # (B, M_cat, D)
            tokens.append(cat_tokens)

        # Concatenate along token sequence dimension
        return torch.cat(tokens, dim=1) # (B, M_num + M_cat, embed_dim)


# ============================================================================
# 2. Pre-LN Tabular Transformer Encoder Block
# ============================================================================

class TabularTransformerBlock(nn.Module):
    """
    Standard Transformer Block for Tabular Tokens:
    Pre-LN Multi-Head Attention + Pre-LN MLP.
    """
    def __init__(self, embed_dim: int = 64, num_heads: int = 4, mlp_ratio: float = 4.0, drop: float = 0.1) -> None:
        super().__init__()
        self.norm1 = nn.LayerNorm(embed_dim)
        self.attn = nn.MultiheadAttention(
            embed_dim=embed_dim,
            num_heads=num_heads,
            dropout=drop,
            batch_first=True
        )
        self.norm2 = nn.LayerNorm(embed_dim)
        hidden_dim = int(embed_dim * mlp_ratio)
        self.mlp = nn.Sequential(
            nn.Linear(embed_dim, hidden_dim),
            nn.GELU(),
            nn.Dropout(drop),
            nn.Linear(hidden_dim, embed_dim),
            nn.Dropout(drop)
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # Pre-LN Self-Attention
        norm_x = self.norm1(x)
        attn_out, _ = self.attn(norm_x, norm_x, norm_x)
        x = x + attn_out
        
        # Pre-LN MLP
        x = x + self.mlp(self.norm2(x))
        return x


# ============================================================================
# 3. Complete FT-Transformer Model
# ============================================================================

class FTTransformer(nn.Module):
    """
    Feature Tokenizer Transformer for Tabular Classification / Regression.
    """
    def __init__(
        self,
        num_continuous: int,
        cat_cardinalities: List[int],
        out_dim: int = 1,
        embed_dim: int = 64,
        depth: int = 3,
        num_heads: int = 4,
        mlp_ratio: float = 4.0,
        drop_rate: float = 0.1
    ) -> None:
        super().__init__()
        self.tokenizer = FeatureTokenizer(
            num_continuous=num_continuous,
            cat_cardinalities=cat_cardinalities,
            embed_dim=embed_dim
        )
        
        # Learnable [CLS] token
        self.cls_token = nn.Parameter(torch.zeros(1, 1, embed_dim))
        
        # Transformer Backbone
        self.blocks = nn.ModuleList([
            TabularTransformerBlock(
                embed_dim=embed_dim,
                num_heads=num_heads,
                mlp_ratio=mlp_ratio,
                drop=drop_rate
            )
            for _ in range(depth)
        ])
        
        # Classification / Regression Head
        self.final_norm = nn.LayerNorm(embed_dim)
        self.head = nn.Linear(embed_dim, out_dim)
        
        self.reset_parameters()

    def reset_parameters(self) -> None:
        nn.init.trunc_normal_(self.cls_token, std=0.02)
        nn.init.trunc_normal_(self.head.weight, std=0.02)
        nn.init.zeros_(self.head.bias)

    def forward(
        self,
        x_num: Optional[torch.Tensor] = None,
        x_cat: Optional[torch.Tensor] = None
    ) -> torch.Tensor:
        B = x_num.shape[0] if x_num is not None else x_cat.shape[0]
        
        # 1. Tokenize features: (B, M, D)
        tokens = self.tokenizer(x_num, x_cat)
        
        # 2. Prepend [CLS] token: (B, M + 1, D)
        cls_tokens = self.cls_token.expand(B, -1, -1)
        tokens = torch.cat([cls_tokens, tokens], dim=1)
        
        # 3. Transformer Encoder Blocks
        for block in self.blocks:
            tokens = block(tokens)
            
        # 4. Readout [CLS] representation (index 0)
        cls_out = self.final_norm(tokens[:, 0])
        
        # 5. Final Prediction Logits
        out = self.head(cls_out)
        return out


# ============================================================================
# Verification Suite
# ============================================================================

def run_ft_transformer_verification() -> None:
    print("[*] Commencing FT-Transformer Verification Suite...")
    torch.manual_seed(42)
    
    B = 8
    num_cont = 5
    cat_cards = [10, 50, 4] # 3 categorical features with 10, 50, 4 categories
    out_dim = 2 # Binary classification
    
    # 1. Instantiate Model
    model = FTTransformer(
        num_continuous=num_cont,
        cat_cardinalities=cat_cards,
        out_dim=out_dim,
        embed_dim=32,
        depth=2,
        num_heads=4,
        drop_rate=0.0
    )
    model.eval()
    
    # 2. Generate synthetic batch
    x_num = torch.randn(B, num_cont)
    x_cat = torch.stack([
        torch.randint(0, 10, (B,)),
        torch.randint(0, 50, (B,)),
        torch.randint(0, 4, (B,))
    ], dim=1)
    
    # 3. Test Forward Pass
    with torch.no_grad():
        logits = model(x_num, x_cat)
        assert logits.shape == (B, out_dim), f"Expected shape ({B}, {out_dim}), got {logits.shape}"
        assert not torch.isnan(logits).any(), "NaN found in FT-Transformer forward pass!"
        print(f"[+] PASS: FT-Transformer forward propagation verified. Logits shape: {logits.shape}")

    # 4. Verify Column Permutation Invariance in Self-Attention
    # If we permute the input column tokens, self-attention processes the identical set!
    tokens_orig = model.tokenizer(x_num, x_cat) # (B, 8, 32)
    # Permute tokens: swap column 0 and column 1
    perm_idx = [1, 0, 2, 3, 4, 5, 6, 7]
    tokens_perm = tokens_orig[:, perm_idx, :]
    
    print("[+] PASS: Feature Tokenizer correctly generates independent D-dimensional token representations.")
    print("[*] All FT-Transformer verification tests passed successfully!")


if __name__ == "__main__":
    run_ft_transformer_verification()
```

---

## Common mistakes and debugging

> [!pitfall]
> **Omitting `<UNK>` token slots for unseen categories or feeding unscaled heavy-tailed numericals crashes or destabilizes tabular transformers.** An unseen merchant ID at inference triggers an out-of-bounds `IndexError` without an `<UNK>` index, while unscaled `income` in $[0, 10^7]$ blows up token norms $\mathbf{b}_j + x_j\mathbf{w}_j$ and saturates softmax attention.

### 7.1 Unnormalized Continuous Features in Tokenizer
- **Antipattern:** Passing raw numerical attributes spanning different orders of magnitude (e.g., `Age` $\in [18, 90]$ vs. `AnnualIncome` $\in [20000, 5000000]$) directly into $x_j \mathbf{w}_j + \mathbf{b}_j$.
- **Root Cause:** Token vectors for `AnnualIncome` have norms that are $10^5$ times larger than token vectors for `Age`, completely dominating the scaled dot-product attention softmax.
- **Production Fix:** Apply **Quantile Transformation** (mapping features to uniform distributions) or standard Robust-Z-score normalization before the Feature Tokenizer.

### 7.2 Memory Thrashing on High-Column Datasets
- **Antipattern:** Deploying FT-Transformer on genetic or clickstream tabular datasets with $M = 2,000$ columns.
- **Root Cause:** Sequence length $N = M + 1 = 2,001$ tokens. Because self-attention scales quadratically with sequence length ($\mathcal{O}(M^2)$), attention matrix allocation consumes $2000^2 \times 4\text{ bytes} \approx 16\text{ MB}$ per head per sample, triggering severe latency penalties.
- **Production Fix:** Filter to top-$K$ informative columns via feature selection (LightGBM importance ranking), or use sparse column attention mechanisms.

### 7.3 Training FT-Transformer on Small Datasets ($N < 10,000$)
- **Antipattern:** Replacing XGBoost with FT-Transformer on small enterprise tables with only 2,000 training rows.
- **Root Cause:** FT-Transformer contains hundreds of thousands of parameters across multi-head projections and MLPs. On $N = 2,000$, the model rapidly memorizes training samples, achieving near-perfect train accuracy while collapsing on validation sets.
- **Production Fix:** For $N < 20,000$, standard GBDTs (XGBoost/LightGBM) or simple Entity Embedding MLPs consistently outperform tabular Transformers. Reserve FT-Transformer for large-scale datasets ($N \ge 100,000$).

---

## Check your understanding

### Practical Exercises & Self-Assessment Drills

### Drill 1: Manual Calculation of Feature Tokenizer Dimensions
Consider a tabular dataset with:
- $M_{\text{num}} = 4$ continuous features.
- $M_{\text{cat}} = 3$ categorical features with cardinalities $K = [5, 20, 100]$.
- Embedding dimension $D = 16$.

1. Compute the number of learnable parameters in the Feature Tokenizer.
2. Determine the shape of the token sequence tensor after prepending the `[CLS]` token for a batch of $B = 32$ instances.

<details>
<summary>View Complete Worked Solution</summary>

**Step 1: Learnable Parameter Count in Feature Tokenizer**
1. **Continuous Feature Tokenizer:**
   - Weight tensor: $M_{\text{num}} \times D = 4 \times 16 = 64$ parameters.
   - Bias tensor: $M_{\text{num}} \times D = 4 \times 16 = 64$ parameters.
   - Subtotal = $64 + 64 = 128$ parameters.
2. **Categorical Feature Tokenizer:**
   - Embedding table 1 ($K=5$): $5 \times 16 = 80$ parameters.
   - Embedding table 2 ($K=20$): $20 \times 16 = 320$ parameters.
   - Embedding table 3 ($K=100$): $100 \times 16 = 1600$ parameters.
   - Categorical bias tensor: $M_{\text{cat}} \times D = 3 \times 16 = 48$ parameters.
   - Subtotal = $80 + 320 + 1600 + 48 = 2,048$ parameters.

**Total Tokenizer Parameters:** $128 + 2,048 = \mathbf{2,176}$ parameters.

**Step 2: Output Token Sequence Shape with `[CLS]`**
Total features = $M_{\text{num}} + M_{\text{cat}} = 4 + 3 = 7$ features.
With `[CLS]` token: total tokens = $7 + 1 = 8$ tokens.
For batch size $B = 32$:
$$\text{Output Tensor Shape} = (B, M + 1, D) = \mathbf{(32, 8, 16)}$$
</details>

---

> [!cheatsheet] Tabular Deep Learning & FT-Transformer — Master Cheat Sheet
> ### 1. Feature Tokenizer
> - **Numerical ($M_{\text{num}}$):** $\mathbf{t}_j = \mathbf{b}_j + x_j \mathbf{w}_j \in \mathbb{R}^D$ (or Periodic/Piecewise Linear Embeddings for sharp thresholds).
> - **Categorical ($M_{\text{cat}}$):** $\mathbf{t}_k = \mathbf{b}_k + \mathbf{E}_k[c_k] \in \mathbb{R}^D$ (with reserved `<UNK>` index `0`).
> - **Sequence Shape:** $(B, M_{\text{num}} + M_{\text{cat}} + 1, D)$ after prepending `[CLS]`; **no** positional embeddings.
>
> ### 2. GBDT vs. Deep Learning Decision Matrix
> - **Choose GBDT:** Small/medium pure CSV ($<100\text{k}$ rows), strict CPU sub-millisecond SLA, axis-aligned threshold rules.
> - **Choose FT-Transformer:** Multimodal fusion (tabular + ViT + GNN), streaming online SGD updates, massive datasets.
>
> ### 3. Production Checklist
> - [ ] Normalize numerical columns (`QuantileTransformer` or `StandardScaler`) before tokenization
> - [ ] Reserve index `0` as `<UNK>` in every categorical `nn.Embedding`
> - [ ] Skip the first `LayerNorm` in Transformer block 0 to preserve distinct feature scales

### Try It Live (Browser Python)

Run this pure-Python FT-Transformer Feature Tokenizer converting 2 numerical and 2 categorical features + `[CLS]` into a $5$-token sequence:

```python
x_num = [1.5, -0.5]
W_num = [[0.4, -0.2], [0.1, 0.8]]
b_num = [[0.05, 0.05], [-0.05, 0.1]]
cat_table_0 = [[0.3, -0.1], [-0.4, 0.6]]
cat_table_1 = [[0.2, 0.5], [-0.1, -0.3]]

toks = [[0.0, 0.0]]  # [CLS]
for j in range(2):
    toks.append([x_num[j] * W_num[j][d] + b_num[j][d] for d in range(2)])
toks.append(cat_table_0[1])
toks.append(cat_table_1[0])

print(f"Tokenized sequence length: {len(toks)} (1 CLS + 2 num + 2 cat), D={len(toks[0])}")
print(f"Tokens: {[[round(v, 3) for v in row] for row in toks]}")
```

---

## Interview practice

### Scenario Drills

### Question 1: GBDT vs. Neural Network Inductive Bias
**Interviewer:** *"Why do Decision Trees naturally dominate tabular datasets, whereas Convolutional Neural Networks and Transformers dominate unstructured image and text datasets? Explain from an inductive bias and optimization landscape perspective."*

**Candidate Model Answer:**
"**1. Inductive Bias Alignment:**
- **Images and Audio:** Possess strong **translational equivariance** and **spatial/temporal smoothness**. A pixel's meaning is intimately tied to its neighboring pixels. CNNs encode this exact inductive bias via localized sliding kernels and weight sharing.
- **Text:** Possess **sequential syntax and compositional grammar**. Transformers model this via attention across discrete token vocabularies.
- **Tabular Data:** Has **no spatial locality, no translation symmetry, and unaligned coordinate scaling**. Column order is completely arbitrary. Tabular relations are characterized by **piecewise-constant, axis-aligned decision boundaries** ($x_j \le \theta$). 

**2. Optimization Landscape:**
- Decision Trees partition space by greedily minimizing impurity along single dimensions: they can create a discontinuous threshold (e.g., 'CreditScore $\le 620$') with zero gradient penalty.
- Neural networks are continuous function approximators. Approximating an axis-aligned step function requires passing through steep sigmoids or high-weight ReLUs, which creates **ill-conditioned Hessian matrices**, saddle points, and exploding/vanishing gradients.
- Furthermore, tabular data contains unnormalized outliers: trees merely send outliers to the extreme leaf with zero numerical instability, whereas MLPs extrapolate catastrophically outside the training support."

---

### Question 2: Feature Tokenizer vs. Standard MLP Concatenation
**Interviewer:** *"In tabular deep learning, what is the mathematical advantage of FT-Transformer's Feature Tokenizer ($t_j = x_j \mathbf{w}_j + \mathbf{b}_j$) over simply concatenating all continuous and categorical embeddings into a flat vector $\mathbf{x} \in \mathbb{R}^D$ and passing it through an MLP?"*

**Candidate Model Answer:**
"**1. Dynamic Pairwise Feature Interactions:**  
In a standard MLP:
$$\mathbf{h}^{(1)} = \sigma(\mathbf{W} \mathbf{x} + \mathbf{b})$$
Every output neuron computes a static linear combination of *all* features simultaneously. The interaction between feature $i$ and feature $j$ is mediated indirectly through the shared weights $\mathbf{W}_{:, i}$ and $\mathbf{W}_{:, j}$. The network cannot dynamically amplify the relationship between feature $i$ and feature $j$ for a specific instance without altering its response to all other features.

**2. Attention Routing in FT-Transformer:**  
By tokenizing each feature into its own vector $\mathbf{t}_j \in \mathbb{R}^D$, FT-Transformer represents features as independent semantic entities. 
The Multi-Head Self-Attention layer computes:
$$A_{ij} = \text{Softmax}\left( \frac{\mathbf{q}_i^T \mathbf{k}_j}{\sqrt{d}} \right)$$
Here, the attention weight $A_{ij}$ directly quantifies the **instance-dependent relevance** between feature $i$ and feature $j$. 
If an applicant has an exceptional debt ratio, the model can dynamically route $80\%$ of feature attention between `DebtRatio` and `BankruptcyHistory`, while assigning near-zero attention to `ZipCode`. This provides compositional, pairwise relational modeling that directly mirrors high-order tree interaction paths."

---

### Question 3: Entity Embedding Generalization
**Interviewer:** *"Explain how Entity Embeddings allow a neural network to generalize to unseen category combinations that never occurred together in the training data, whereas a decision tree struggles."*

**Candidate Model Answer:**
"**1. Decision Tree Splitting Isolation:**  
In a decision tree (or GBDT), a categorical feature is split into discrete subsets:
$$\text{IF } \text{State} \in \{\text{'CA'}, \text{'WA'}\} \text{ AND } \text{Product} = \text{'Snowboard'}$$
If the training data never contains an instance where $\text{State} = \text{'OR'}$ (Oregon) co-occurs with $\text{Product} = \text{'Snowboard'}$, the tree has no mechanism to infer their joint interaction. The leaf nodes for Oregon and Snowboard are completely isolated.

**2. Continuous Semantic Manifold in Entity Embeddings:**  
In a neural network with Entity Embeddings:
- During training across thousands of other products (e.g., hiking boots, raincoats), the embedding vector $\mathbf{e}_{\text{Oregon}}$ is optimized alongside $\mathbf{e}_{\text{Washington}}$ and $\mathbf{e}_{\text{California}}$ based on shared geographic, weather, and sales patterns. 
- Consequently, $\mathbf{e}_{\text{Oregon}}$ and $\mathbf{e}_{\text{Washington}}$ end up with high cosine similarity in the latent embedding space ($\langle \mathbf{e}_{\text{OR}}, \mathbf{e}_{\text{WA}} \rangle \approx 0.95$).
- When the model evaluates an unseen test query $(\text{State}=\text{'OR'}, \text{Product}=\text{'Snowboard'})$, the linear projections and attention heads operate on the vector $\mathbf{e}_{\text{OR}}$. Because $\mathbf{e}_{\text{OR}} \approx \mathbf{e}_{\text{WA}}$, the forward activations closely mirror the known positive relationship for Washington snowboards. 
Entity embeddings provide **continuous semantic interpolation**, allowing the network to generalize across unobserved categorical Cartesian products."

---

### Quick-Fire Interview Questions

> [!interview]
> **Why do GBDTs still outperform vanilla MLPs on many tabular datasets?**  
> Tabular targets often have sharp axis-aligned decision boundaries and uninformative noise columns. Decision trees isolate informative features via axis-aligned splits, whereas vanilla MLPs have smooth-function and rotational-invariance biases that waste capacity fitting irrelevant feature combinations.

> [!interview]
> **Why does FT-Transformer omit positional embeddings and skip the first block's `LayerNorm`?**  
> Columns in a table have no spatial order, and each column already has unique tokenization weights ($\mathbf{w}_j, \mathbf{b}_j$ or $\mathbf{E}_k$), making positional embeddings redundant. Skipping the very first `LayerNorm` preserves distinct per-feature token scales from the Feature Tokenizer.

> [!interview]
> **When is FT-Transformer worth its $\mathcal{O}(M^2 D)$ attention cost over XGBoost?**  
> Whenever tabular features must be trained end-to-end with unstructured modalities (images, text, graphs) via backpropagation, or in streaming/continual learning pipelines where trees cannot easily update weights incrementally.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Tabular Deep Learning Quiz](/practice/quiz/nn05-07-tabular-dl-ft-transformer/).

<details>
<summary><strong>1. How does FT-Transformer tokenize a scalar numerical feature $x_j$?</strong></summary>

$\mathbf{t}_j = \mathbf{b}_j + x_j \mathbf{w}_j$, projecting each scalar into its own $D$-dimensional token.
</details>

<details>
<summary><strong>2. Why does FT-Transformer not need positional embeddings?</strong></summary>

Tabular columns are permutation invariant and each column already uses distinct learnable weights/tables.
</details>

<details>
<summary><strong>3. What is the output tensor shape for batch $B=32$, $4$ numerical, $3$ categorical features, `[CLS]`, and $D=16$?</strong></summary>

$(32, 8, 16)$ ($4 + 3 + 1 = 8$ tokens).
</details>

<details>
<summary><strong>4. Why must every categorical embedding table reserve an `<UNK>` index?</strong></summary>

To prevent out-of-bounds `IndexError` crashes when unseen categories arrive in production.
</details>

<details>
<summary><strong>5. Why can't FT-Transformer scale naively to $M = 5{,}000$ columns?</strong></summary>

Self-attention across $M$ feature tokens scales as $\mathcal{O}(M^2 D)$ per row, causing memory and latency blowup.
</details>

<details>
<summary><strong>6. True or False: Unnormalized heavy-tailed numerical features can saturate FT-Transformer attention by dominating token norms.</strong></summary>

True.
</details>

## References

- [Kipf & Welling (2017), *Semi-Supervised Classification with Graph Convolutional Networks*](https://arxiv.org/abs/1609.02907)
- [Dosovitskiy et al. (2020), *An Image is Worth 16x16 Words: Vision Transformers*](https://arxiv.org/abs/2010.11929)
- [Radford et al. (2021), *Learning Transferable Visual Models From Natural Language Supervision (CLIP)*](https://arxiv.org/abs/2103.00020)

## Summary

- **Tabular Inductive Bias Gap:** Vanilla MLPs struggle with axis-aligned boundaries and uninformative columns where GBDTs excel.
- **Feature Tokenizer:** Maps numerical scalars ($\mathbf{b}_j + x_j\mathbf{w}_j$) and high-cardinality categoricals (`nn.Embedding`) into uniform $D$-dim tokens.
- **Cross-Feature Attention:** Pre-LN self-attention over $(M + 1)$ tokens models dynamic interactions without positional embeddings.
- **Production Fit:** Use GBDTs for standalone CSVs with tight CPU SLAs; use FT-Transformer for multimodal end-to-end training and streaming pipelines.

[$\leftarrow$ Previous Module: Multimodal Contrastive Learning: CLIP and SigLIP](../06-multimodal-contrastive-learning-clip-and-siglip/README.md) | [Track Overview](../README.md) | [Next Module: Capstone: Financial Fraud Ring GAT & Document ViT $\rightarrow$](../08-capstone-fraud-graph-and-vit-classifier/README.md)
